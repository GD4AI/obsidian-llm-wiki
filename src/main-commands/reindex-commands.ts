// #785 — re-index every source through the current model and settings.
//
// The request behind this command: "I started with a budget model, the pages show
// its gaps, and switching models changes nothing because a page keeps the
// extraction that wrote it." A normal ingest of the same note merges into the old
// page, and merging integrates, so the weaker model's sentences survive.
//
// What this command changes is the **write**, not the read: a page one source owns
// is rebuilt, a page several sources wrote is merged, and a `reviewed: true` page
// is left alone. The rule lives in `page-factory/merge-page.ts`; this module owns
// the run — which sources, what it will cost, and what happened.

import { Notice, TFile } from 'obsidian';
import type { App } from 'obsidian';
import type { LLMWikiSettings, ReindexRunState } from '../types';
import type { BatchProgress } from '../core/status-bar';
import { TEXTS } from '../texts';
import { getText } from '../core/i18n';
import { originNoteRefs } from '../core/frontmatter';
import { isIngestableSource } from '../core/folder-scope';
import { makeUserIgnorePredicate } from '../core/user-ignore';
import { COMPATIBLE_SOURCE_EXTENSIONS, MINERU_CONVERSION_EXTENSIONS, NOTICE_NORMAL } from '../constants';
import { ConfirmModal } from '../ui/modals';

/**
 * Per-source token estimate the confirmation quotes.
 *
 * The issue's own range is 1–3K per source (prompt plus extraction). The midpoint
 * is used rather than the top, because a confirmation that overstates looks like a
 * reason not to run and one that understates gets ignored after the first run.
 */
export const REINDEX_TOKENS_PER_SOURCE = 2000;

export interface ReindexHost {
  app: App;
  settings: LLMWikiSettings;
  wikiEngine: { isIngesting(): boolean; wasCancelled: boolean };
  batchProgress: BatchProgress | null;
  requireLLMReady(): boolean;
  /** Self-references: co-members of this mixin. */
  runBatchIngest?(files: TFile[], jobIds: string[], sourceLabel: string, run?: ReindexRunState): Promise<void>;
  runReindex?(files: TFile[]): Promise<void>;
}

/** What the vault holds today, by page class. Facts about the vault, not predictions. */
export interface VaultPageClasses {
  /** One origin in `sources:` — the pages a re-index rebuilds. */
  single: number;
  /** Several origins — merged, never replaced. */
  shared: number;
  /** `reviewed: true` — hand-verified, left untouched by a re-index. */
  reviewed: number;
}

/**
 * Count pages by origin count and review state.
 *
 * Pure, and separate from the vault walk, because the counting rule is the thing
 * worth pinning: a page with zero recorded origins is counted as single, since
 * nothing else contributed to it.
 */
export function countPageClasses(
  entries: ReadonlyArray<{ originCount: number; reviewed: boolean }>,
): VaultPageClasses {
  const counts: VaultPageClasses = { single: 0, shared: 0, reviewed: 0 };
  for (const entry of entries) {
    if (entry.reviewed) counts.reviewed++;
    if (entry.originCount <= 1) counts.single++;
    else counts.shared++;
  }
  return counts;
}

/** The confirmation's cost line. Rounded to a whole number of tokens. */
export function estimateReindexTokens(sourceCount: number): number {
  return sourceCount * REINDEX_TOKENS_PER_SOURCE;
}

/**
 * Every ingestable source in the vault.
 *
 * The wiki folder, the plugin's config folder and Obsidian's own "Excluded files"
 * list are all filtered out by `isIngestableSource`, so the run cannot ingest the
 * pages it is about to rebuild.
 */
export function collectReindexSources(app: App, settings: LLMWikiSettings): TFile[] {
  const isUserIgnored = makeUserIgnorePredicate(app.metadataCache);
  const allowedExts: readonly string[] = settings.markdownConversionBackend === 'mineru'
    ? [...COMPATIBLE_SOURCE_EXTENSIONS, ...MINERU_CONVERSION_EXTENSIONS]
    : COMPATIBLE_SOURCE_EXTENSIONS;
  return app.vault.getFiles()
    .filter(file => allowedExts.includes(file.extension.toLowerCase()))
    .filter(file => isIngestableSource(
      file.path,
      '',
      true,
      settings.wikiFolder,
      app.vault.configDir,
      isUserIgnored,
    ));
}

/**
 * Read the two page classes out of the wiki.
 *
 * `metadataCache` rather than `vault.read`: the frontmatter is already parsed and
 * cached, and a confirmation dialog must not read two thousand files to draw.
 */
export function readVaultPageClasses(app: App, settings: LLMWikiSettings): VaultPageClasses {
  const roots = [`${settings.wikiFolder}/entities/`, `${settings.wikiFolder}/concepts/`];
  const entries = app.vault.getMarkdownFiles()
    .filter(file => roots.some(root => file.path.startsWith(root)))
    .map(file => {
      const fm = app.metadataCache.getFileCache(file)?.frontmatter;
      return {
        originCount: fm ? originNoteRefs(fm).length : 0,
        reviewed: fm?.reviewed === true,
      };
    });
  return countPageClasses(entries);
}

function isIngestBusy(host: ReindexHost): boolean {
  return host.wikiEngine.isIngesting() || host.batchProgress !== null;
}

export interface ReindexMethods {
  startReindex(): void;
  runReindex(files: TFile[]): Promise<void>;
}

export const reindexCommands = {
  startReindex(this: ReindexHost): void {
    if (!this.requireLLMReady()) return;
    if (isIngestBusy(this)) {
      new Notice(getText(this.settings.language, 'ingestionStatusBar'), NOTICE_NORMAL);
      return;
    }

    const t = TEXTS[this.settings.language];
    const files = collectReindexSources(this.app, this.settings);
    if (files.length === 0) {
      new Notice(t.reindexNothing, NOTICE_NORMAL);
      return;
    }
    const classes = readVaultPageClasses(this.app, this.settings);
    const tokens = estimateReindexTokens(files.length);

    new ConfirmModal(this.app, {
      title: t.reindexConfirmTitle,
      // The split between rebuilt and merged is **not** quoted here. Which pages a
      // source touches is decided by its extraction, which has not run yet, so a
      // per-run number would be a guess. What is quoted is the cost and the vault's
      // current shape; the run's own counts arrive in the summary.
      body: t.reindexConfirmBody
        .replace('{sources}', String(files.length))
        .replace('{tokens}', tokens.toLocaleString())
        .replace('{single}', String(classes.single))
        .replace('{shared}', String(classes.shared))
        .replace('{reviewed}', String(classes.reviewed)),
      confirmText: t.reindexConfirmYes,
      cancelText: t.reindexConfirmCancel,
      onChoice: confirmed => {
        if (!confirmed) return;
        void this.runReindex?.(files);
      },
    }).open();
  },

  async runReindex(this: ReindexHost, files: TFile[]): Promise<void> {
    if (isIngestBusy(this)) {
      new Notice(getText(this.settings.language, 'ingestionStatusBar'), NOTICE_NORMAL);
      return;
    }
    const t = TEXTS[this.settings.language];
    const run: ReindexRunState = { replace: true, replaced: 0, merged: 0, skippedReviewed: 0 };
    await this.runBatchIngest!(files, [], getText(this.settings.language, 'reindexLabel'), run);
    if (this.wikiEngine.wasCancelled) return;
    new Notice(
      t.reindexSummary
        .replace('{replaced}', String(run.replaced))
        .replace('{merged}', String(run.merged))
        .replace('{skipped}', String(run.skippedReviewed)),
      12000,
    );
  },
};
