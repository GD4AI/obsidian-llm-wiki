// #785 — the re-index run's own decisions, tested without a vault.
//
// Three rules decide what a user sees before and after the run:
//
// 1. which page class a page belongs to (`sources:` count, plus `reviewed`),
// 2. what the run will cost,
// 3. whether an already-recorded note is skipped (it is not, during a re-index).
//
// They are separated from the vault walk and from the batch loop because the
// rules are what a later change can get wrong; the Obsidian calls around them
// are mechanical.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  collectReindexSources,
  countPageClasses,
  estimateReindexTokens,
  readVaultPageClasses,
  reindexCommands,
  REINDEX_TOKENS_PER_SOURCE,
  type ReindexHost,
} from '../../main-commands/reindex-commands';
import type { App, TFile } from 'obsidian';
import { Notice } from 'obsidian';
import type { LLMWikiSettings } from '../../types';
import { shouldSkipAlreadyIngested } from '../../main-commands/ingest-commands';
import type { ReindexRunState } from '../../types';

const RUN: ReindexRunState = { replace: true, replaced: 0, merged: 0, skippedReviewed: 0 };

describe('re-index — page classes', () => {
  it('counts a page with no recorded origin as single', () => {
    // Nothing else contributed to it, so a rebuild loses nothing.
    expect(countPageClasses([{ originCount: 0, reviewed: false }]).single).toBe(1);
  });

  it('separates one origin from several, and counts reviewed in both halves', () => {
    const counts = countPageClasses([
      { originCount: 1, reviewed: false },
      { originCount: 1, reviewed: true },
      { originCount: 3, reviewed: false },
      { originCount: 2, reviewed: true },
    ]);
    // Reviewed is a third number, not a replacement for the other two: the
    // dialog needs "12 pages, 3 of which will be skipped", not "9 pages".
    expect(counts.single).toBe(2);
    expect(counts.shared).toBe(2);
    expect(counts.reviewed).toBe(2);
  });

  it('returns zeros for an empty wiki', () => {
    expect(countPageClasses([])).toEqual({ single: 0, shared: 0, reviewed: 0 });
  });
});

describe('re-index — cost estimate', () => {
  it('scales with the source count', () => {
    expect(estimateReindexTokens(0)).toBe(0);
    expect(estimateReindexTokens(200)).toBe(200 * REINDEX_TOKENS_PER_SOURCE);
  });
});

describe('re-index — the already-ingested skip', () => {
  it('skips a recorded note in an ordinary batch', () => {
    expect(shouldSkipAlreadyIngested(undefined, true)).toBe(true);
  });

  it('does not skip an unrecorded note in an ordinary batch', () => {
    expect(shouldSkipAlreadyIngested(undefined, false)).toBe(false);
  });

  it('never skips during a re-index, recorded or not', () => {
    // The recorded page is the one the run exists to rebuild: skipping it would
    // leave exactly the extraction the user is trying to replace.
    expect(shouldSkipAlreadyIngested(RUN, true)).toBe(false);
    expect(shouldSkipAlreadyIngested(RUN, false)).toBe(false);
  });
});

describe('re-index — which files count as sources', () => {
  const file = (path: string) => {
    const extension = path.split('.').pop()!;
    return { path, extension } as unknown as import('obsidian').TFile;
  };

  function host(paths: string[], ignored?: (path: string) => boolean) {
    const app = {
      vault: { getFiles: () => paths.map(file), configDir: '.obsidian' },
      metadataCache: ignored ? { isUserIgnored: ignored } : {},
    } as unknown as App;
    return { app, settings: { wikiFolder: 'wiki' } as unknown as LLMWikiSettings };
  }

  it('excludes the wiki the run is about to rebuild, and the plugin config folder', () => {
    // The answer to "why does this matter": a source list that included `wiki/`
    // would make the run ingest its own generated pages, and the next run would
    // ingest the pages that ingest wrote.
    const { app, settings } = host([
      'notes/Klotho.md',
      'notes/paper.pdf',
      'wiki/entities/Klotho.md',
      'wiki/sources/Klotho.md',
      '.obsidian/plugins/llm-wiki/data.md',
      'notes/photo.png',
    ]);
    expect(collectReindexSources(app, settings).map(f => f.path))
      .toEqual(['notes/Klotho.md', 'notes/paper.pdf']);
  });

  it("honours Obsidian's own excluded-files list", () => {
    const { app, settings } = host(
      ['notes/Klotho.md', 'archive/old.md'],
      path => path.startsWith('archive/'),
    );
    expect(collectReindexSources(app, settings).map(f => f.path)).toEqual(['notes/Klotho.md']);
  });

  it('includes MinerU conversion formats when markdownConversionBackend is mineru', () => {
    const { app } = host([
      'notes/Klotho.md',
      'notes/report.docx',
      'notes/photo.png',
      'wiki/entities/Klotho.md',
    ]);
    const mineruSettings = {
      wikiFolder: 'wiki',
      markdownConversionBackend: 'mineru',
    } as unknown as LLMWikiSettings;
    expect(collectReindexSources(app, mineruSettings).map(f => f.path))
      .toEqual(['notes/Klotho.md', 'notes/report.docx', 'notes/photo.png']);
  });
});

describe('re-index — readVaultPageClasses parity with originNoteRefs', () => {
  it('ignores blank entries in sources (counts as single, matching mergePage)', () => {
    const f1 = { path: 'wiki/entities/a.md' } as unknown as TFile;
    const app = {
      vault: { getMarkdownFiles: () => [f1] },
      metadataCache: {
        getFileCache: () => ({ frontmatter: { sources: ['[[sources/one]]', '   '], reviewed: false } }),
      },
    } as unknown as App;
    const settings = { wikiFolder: 'wiki' } as unknown as LLMWikiSettings;

    expect(readVaultPageClasses(app, settings)).toEqual({ single: 1, shared: 0, reviewed: 0 });
  });

  it('counts legacy source_file alongside sources (counts as shared, matching mergePage)', () => {
    const f2 = { path: 'wiki/concepts/b.md' } as unknown as TFile;
    const app = {
      vault: { getMarkdownFiles: () => [f2] },
      metadataCache: {
        getFileCache: () => ({
          frontmatter: { source_file: '[[sources/one]]', sources: ['[[sources/two]]'], reviewed: true },
        }),
      },
    } as unknown as App;
    const settings = { wikiFolder: 'wiki' } as unknown as LLMWikiSettings;

    expect(readVaultPageClasses(app, settings)).toEqual({ single: 0, shared: 1, reviewed: 1 });
  });
});

describe('re-index — busy guard and cancellation handling', () => {
  const notices = () => (Notice as unknown as { instances: Array<{ message: string }> }).instances;

  beforeEach(() => {
    notices().length = 0;
  });

  function makeHost(opts: { isIngesting?: boolean; batchActive?: boolean; cancelled?: boolean }) {
    const runBatchIngest = vi.fn(async () => {});
    const host: ReindexHost = {
      app: {
        vault: { getFiles: () => [], getMarkdownFiles: () => [], configDir: '.obsidian' },
        metadataCache: {},
      } as unknown as App,
      settings: { wikiFolder: 'wiki', language: 'en' } as unknown as LLMWikiSettings,
      wikiEngine: {
        isIngesting: () => opts.isIngesting ?? false,
        wasCancelled: opts.cancelled ?? false,
      },
      batchProgress: opts.batchActive ? { current: 1, total: 3 } : null,
      requireLLMReady: () => true,
      runBatchIngest,
    };
    return { host, runBatchIngest };
  }

  it('refuses to start a re-index while another ingest is already running', async () => {
    const { host, runBatchIngest } = makeHost({ isIngesting: true });
    const dummy = { path: 'notes/a.md', extension: 'md' } as unknown as TFile;

    reindexCommands.startReindex.call(host);
    await reindexCommands.runReindex.call(host, [dummy]);

    expect(runBatchIngest).not.toHaveBeenCalled();
    expect(notices().length).toBeGreaterThanOrEqual(1);
    expect(notices().some(n => n.message.includes('Wiki rebuild finished'))).toBe(false);
  });

  it('suppresses the finished summary notice when the re-index run was cancelled', async () => {
    const { host, runBatchIngest } = makeHost({ cancelled: true });
    const dummy = { path: 'notes/a.md', extension: 'md' } as unknown as TFile;

    await reindexCommands.runReindex.call(host, [dummy]);

    expect(runBatchIngest).toHaveBeenCalledTimes(1);
    expect(notices().some(n => n.message.includes('Wiki rebuild finished'))).toBe(false);
  });
});
