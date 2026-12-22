import { Notice, TFile, type App } from 'obsidian';
import type { LLMWikiSettings, ReindexRunState } from '../types';
import { NOTICE_NORMAL } from '../constants';
import { getText } from '../core/i18n';
import type { BatchProgress } from '../core/status-bar';
import { originNoteRefs, parseFrontmatter } from '../core/frontmatter';
import { isIngestableSource } from '../core/folder-scope';
import { makeUserIgnorePredicate } from '../core/user-ignore';
import { scanSourceDrift, type ScannerPage } from '../wiki/lint/scanners';
import { ConfirmModal } from '../ui/modals';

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
    options?: { skipExisting?: boolean },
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
export async function scanDriftedSourceFiles(
  app: App,
  settings: LLMWikiSettings,
): Promise<TFile[]> {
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

  const issues = scanSourceDrift(pageMap, noteContents, settings.wikiFolder);
  const driftedByPath = new Map<string, TFile>();
  for (const issue of issues) {
    if (issue.kind !== 'edited') continue;
    const file = candidateNotes.get(issue.note);
    if (file) driftedByPath.set(file.path, file);
  }

  return [...driftedByPath.values()].sort((a, b) => a.path.localeCompare(b.path));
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

  const drifted = await scanDriftedSourceFiles(host.app, host.settings);
  if (drifted.length === 0) {
    new Notice(getText(host.settings.language, 'driftedIngestNone'), NOTICE_NORMAL);
    return;
  }

  const lang = host.settings.language;
  const label = getText(lang, 'driftedIngestLabel', { count: String(drifted.length) });
  new ConfirmModal(host.app, {
    title: getText(lang, 'cmdReingestDriftedNotes'),
    body: getText(lang, 'driftedIngestConfirmBody', { count: String(drifted.length) }),
    confirmText: getText(lang, 'reindexConfirmYes'),
    cancelText: getText(lang, 'reindexConfirmCancel'),
    onChoice: (confirmed) => {
      if (!confirmed) return;
      if (isIngestBusy(host)) {
        new Notice(getText(lang, 'ingestionStatusBar'), NOTICE_NORMAL);
        return;
      }
      const run: ReindexRunState = { replace: true, replaced: 0, merged: 0, skippedReviewed: 0 };
      void host.runBatchIngest(drifted, [], label, run, { skipExisting: false }).then(() => {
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
    },
  }).open();
}
