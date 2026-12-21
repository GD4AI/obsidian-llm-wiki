import { Notice, TFile, type App } from 'obsidian';
import type { LLMWikiSettings, ReindexRunState } from '../types';
import { NOTICE_NORMAL } from '../constants';
import { getText } from '../core/i18n';
import { slugify } from '../core/slug';
import { isIngestableSource } from '../core/folder-scope';
import { makeUserIgnorePredicate } from '../core/user-ignore';
import { noteHasDrifted, pageBelongsToNote } from '../core/ingest-state';

export interface DriftedIngestHost {
  app: App;
  settings: LLMWikiSettings;
  requireLLMReady(): boolean;
  runBatchIngest(
    files: TFile[],
    jobIds: string[],
    sourceLabel: string,
    run?: ReindexRunState,
    options?: { skipExisting?: boolean },
  ): Promise<void>;
}

/**
 * Find previously ingested Markdown source notes whose body has drifted since the last ingest.
 *
 * Pure local hash comparison (zero LLM calls): reuses `pageBelongsToNote` and `noteHasDrifted`,
 * so unseen notes, unchanged notes, links-only path rewrites (#677), multi-source pages, and
 * pre-#164 hashless pages are all skipped cleanly.
 */
export async function scanDriftedSourceFiles(
  app: App,
  settings: LLMWikiSettings,
): Promise<TFile[]> {
  const isIgnored = makeUserIgnorePredicate(app.metadataCache);
  const preserveCase = settings.slugCase === 'preserve';
  const drifted: TFile[] = [];

  for (const file of app.vault.getMarkdownFiles()) {
    if (!isIngestableSource(file.path, '', true, settings.wikiFolder, app.vault.configDir, isIgnored)) continue;
    const slug = slugify(file.basename, preserveCase);
    const wikiPath = `${settings.wikiFolder}/sources/${slug}.md`;
    const pageFile = app.vault.getAbstractFileByPath(wikiPath);
    if (!(pageFile instanceof TFile)) continue;

    try {
      const pageContent = await app.vault.read(pageFile);
      if (!pageBelongsToNote(pageContent, file.path)) continue;
      const noteContent = await app.vault.read(file);
      if (noteHasDrifted(pageContent, noteContent)) {
        drifted.push(file);
      }
    } catch {
      // Skip unreadable pairs rather than aborting the whole scan.
    }
  }

  return drifted;
}

/**
 * Scan for drifted source notes (zero LLM calls) and re-ingest only those through the standard
 * batch ingest pipeline (#1194, origin Discussion #1154).
 */
export async function runReingestDriftedNotes(host: DriftedIngestHost): Promise<void> {
  const drifted = await scanDriftedSourceFiles(host.app, host.settings);
  if (drifted.length === 0) {
    new Notice(getText(host.settings.language, 'driftedIngestNone'), NOTICE_NORMAL);
    return;
  }
  if (!host.requireLLMReady()) return;

  const label = getText(host.settings.language, 'driftedIngestLabel')
    .replace('{count}', String(drifted.length));
  await host.runBatchIngest(drifted, [], label, undefined, { skipExisting: false });
}
