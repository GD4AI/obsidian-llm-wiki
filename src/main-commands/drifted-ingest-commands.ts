import { Notice, TFile, type App } from 'obsidian';
import type { LLMWikiSettings, ReindexRunState } from '../types';
import { NOTICE_NORMAL } from '../constants';
import { getText } from '../core/i18n';
import type { BatchProgress } from '../core/status-bar';
import { extractBody, originNoteRefs, parseFrontmatter } from '../core/frontmatter';
import { hashBody } from '../core/source-requirements';
import { isIngestableSource } from '../core/folder-scope';
import { makeUserIgnorePredicate } from '../core/user-ignore';
import { scanSourceDrift, type ScannerPage } from '../wiki/lint/scanners';
import { ConfirmModal } from '../ui/modals';

export interface DriftedSourceEntry {
  file: TFile;
  sourceSlug: string;
}

export interface DriftedIngestHost {
  app: App;
  settings: LLMWikiSettings;
  wikiEngine: { isIngesting(): boolean; wasCancelled: boolean };
  batchProgress: BatchProgress | null;
  requireLLMReady(): boolean;
  runBatchIngest(
    files: TFile[],
    jobIds: string[],
    sourceLabel: string,
    run?: ReindexRunState,
    options?: { skipExisting?: boolean; sourceSlugByPath?: Map<string, string> },
  ): Promise<void>;
}

function isIngestBusy(host: DriftedIngestHost): boolean {
  return host.wikiEngine.isIngesting() || host.batchProgress !== null;
}

/**
 * Find previously ingested Markdown source notes whose body has drifted since the last ingest.
 *
 * Pure local hash comparison (zero LLM calls): starts from `${wikiFolder}/sources/` and reuses
 * `scanSourceDrift`, so fingerprinted source filenames (`name_<fingerprint>.md`, #155) and pages
 * carrying a `sources:` list are both handled accurately, while unchanged, links-only (#677),
 * unseen, and pre-#164 hashless pages are skipped cleanly.
 */
export async function scanDriftedSourceEntries(
  app: App,
  settings: LLMWikiSettings,
): Promise<DriftedSourceEntry[]> {
  const isIgnored = makeUserIgnorePredicate(app.metadataCache);
  const sourcesPrefix = `${settings.wikiFolder}/sources/`;
  const pageMap = new Map<string, ScannerPage>();
  const candidateNotes = new Map<string, TFile>();

  for (const pageFile of app.vault.getMarkdownFiles()) {
    if (!pageFile.path.startsWith(sourcesPrefix)) continue;
    try {
      const content = await app.vault.read(pageFile);
      const fm = parseFrontmatter(content);
      if (!fm) continue;
      pageMap.set(pageFile.path, { path: pageFile.path, basename: pageFile.basename, content });
      for (const notePath of originNoteRefs(fm)) {
        if (candidateNotes.has(notePath)) continue;
        if (!isIngestableSource(notePath, '', true, settings.wikiFolder, app.vault.configDir, isIgnored)) continue;
        const noteFile = app.vault.getAbstractFileByPath(notePath);
        if (noteFile instanceof TFile) {
          candidateNotes.set(notePath, noteFile);
        }
      }
    } catch {
      // Skip unreadable source pages rather than aborting the whole scan.
    }
  }

  const noteContents = new Map<string, string>();
  for (const [notePath, noteFile] of candidateNotes) {
    try {
      noteContents.set(notePath, await app.vault.read(noteFile));
    } catch {
      // Skip unreadable notes rather than aborting the whole scan.
    }
  }

  const upToDateNotes = new Set<string>();
  for (const page of pageMap.values()) {
    const fm = parseFrontmatter(page.content);
    const storedHash = fm?.contentHash;
    if (typeof storedHash !== 'string' || !storedHash || !fm) continue;
    for (const notePath of originNoteRefs(fm)) {
      const noteContent = noteContents.get(notePath);
      if (noteContent === undefined) continue;
      if (hashBody(extractBody(noteContent)) === storedHash) {
        upToDateNotes.add(notePath);
      }
    }
  }

  const issues = scanSourceDrift(pageMap, noteContents, settings.wikiFolder)
    .filter(issue => issue.kind === 'edited')
    .sort((a, b) => a.sourcePage.localeCompare(b.sourcePage));
  const driftedByPath = new Map<string, DriftedSourceEntry>();
  for (const issue of issues) {
    if (upToDateNotes.has(issue.note)) continue;
    const file = candidateNotes.get(issue.note);
    if (!file || driftedByPath.has(file.path)) continue;
    const sourceSlug = issue.sourcePage.startsWith(sourcesPrefix)
      ? issue.sourcePage.slice(sourcesPrefix.length).replace(/\.md$/i, '')
      : '';
    driftedByPath.set(file.path, { file, sourceSlug });
  }

  return [...driftedByPath.values()].sort((a, b) => a.file.path.localeCompare(b.file.path));
}

export async function scanDriftedSourceFiles(
  app: App,
  settings: LLMWikiSettings,
): Promise<TFile[]> {
  return (await scanDriftedSourceEntries(app, settings)).map(entry => entry.file);
}

/**
 * Scan for drifted source notes (zero LLM calls), confirm the count with the user, and rebuild
 * only those notes using `replace: true` (#785) so outdated statements do not survive (#1194,
 * origin Discussion #1154).
 */
export async function runReingestDriftedNotes(host: DriftedIngestHost): Promise<void> {
  if (!host.requireLLMReady()) return;
  if (isIngestBusy(host)) {
    new Notice(getText(host.settings.language, 'ingestionStatusBar'), NOTICE_NORMAL);
    return;
  }

  const entries = await scanDriftedSourceEntries(host.app, host.settings);
  if (entries.length === 0) {
    new Notice(getText(host.settings.language, 'driftedIngestNone'), NOTICE_NORMAL);
    return;
  }

  const drifted = entries.map(entry => entry.file);
  const sourceSlugByPath = new Map<string, string>();
  for (const entry of entries) {
    if (entry.sourceSlug) sourceSlugByPath.set(entry.file.path, entry.sourceSlug);
  }

  const lang = host.settings.language;
  const label = getText(lang, 'driftedIngestLabel', { count: String(drifted.length) });
  const runForSelection = (selectedPaths: string[] | null) => {
    if (selectedPaths === null || selectedPaths.length === 0) return;
    if (isIngestBusy(host)) {
      new Notice(getText(lang, 'ingestionStatusBar'), NOTICE_NORMAL);
      return;
    }
    const allowed = new Set(selectedPaths);
    const selectedFiles = drifted.filter(f => allowed.has(f.path));
    if (selectedFiles.length === 0) return;
    const selectedSlugs = new Map<string, string>();
    for (const f of selectedFiles) {
      const slug = sourceSlugByPath.get(f.path);
      if (slug) selectedSlugs.set(f.path, slug);
    }
    const run: ReindexRunState = { replace: true, replaced: 0, merged: 0, skippedReviewed: 0 };
    const options = selectedSlugs.size > 0
      ? { skipExisting: false, sourceSlugByPath: selectedSlugs }
      : { skipExisting: false };
    const runLabel = getText(lang, 'driftedIngestLabel', { count: String(selectedFiles.length) });
    void host.runBatchIngest(selectedFiles, [], runLabel, run, options).then(() => {
      if (host.wikiEngine.wasCancelled) return;
      new Notice(
        getText(lang, 'reindexSummary', {
          replaced: String(run.replaced),
          merged: String(run.merged),
          skipped: String(run.skippedReviewed),
        }),
        12000,
      );
    });
  };
  new ConfirmModal(host.app, {
    title: getText(lang, 'cmdReingestDriftedNotes'),
    body: getText(lang, 'driftedIngestConfirmBody', { count: String(drifted.length) }),
    confirmText: getText(lang, 'reindexConfirmYes'),
    cancelText: getText(lang, 'reindexConfirmCancel'),
    items: drifted.map(f => ({ id: f.path, label: f.path, checked: true })),
    selectAllText: getText(lang, 'multiFileSelectAll'),
    deselectAllText: getText(lang, 'multiFileDeselectAll'),
    onChoice: (confirmed) => {
      runForSelection(confirmed ? drifted.map(f => f.path) : null);
    },
    onSelectChoice: (selectedIds) => {
      runForSelection(selectedIds);
    },
  }).open();
  void label;
}
