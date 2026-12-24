import { describe, expect, it, vi, beforeEach } from 'vitest';
import { Notice, TFile, type App } from 'obsidian';
import { hashBody } from '../../core/source-requirements';
import { linkReducedBody } from '../../core/ingest-state';
import { runReingestDriftedNotes, scanDriftedSourceFiles, type DriftedIngestHost } from '../../main-commands/drifted-ingest-commands';
import type { LLMWikiSettings, ReindexRunState } from '../../types';

const modalState = vi.hoisted(() => ({
  opts: null as null | {
    title: string;
    body: string;
    onChoice: (confirmed: boolean) => void;
  },
}));

vi.mock('../../ui/modals', () => ({
  ConfirmModal: class {
    constructor(_app: unknown, opts: { title: string; body: string; onChoice: (confirmed: boolean) => void }) {
      modalState.opts = opts;
    }
    open(): void {}
  },
}));

type NoticeWithInstances = typeof Notice & {
  instances: Array<{ message: string; hidden: boolean }>;
};

function makeFile(path: string): TFile {
  const name = path.split('/').pop() ?? path;
  const dot = name.lastIndexOf('.');
  return Object.assign(new TFile(), {
    path,
    name,
    basename: dot > 0 ? name.slice(0, dot) : name,
    extension: dot > 0 ? name.slice(dot + 1) : 'md',
  });
}

function makeSourcePage(notePath: string, body: string, opts?: { includeLinkHash?: boolean; multiSource?: boolean }): string {
  const lines = [
    '---',
    'type: source',
    opts?.multiSource
      ? `sources: ["[[${notePath}]]", "[[notes/other.md]]"]`
      : `source_file: "[[${notePath}]]"`,
    `contentHash: ${hashBody(body)}`,
  ];
  if (opts?.includeLinkHash) {
    lines.push(`linkHash: ${hashBody(linkReducedBody(body))}`);
  }
  lines.push('---', '', '# Source');
  return lines.join('\n');
}

function makeApp(vaultFiles: Record<string, string>): App {
  const tfiles = new Map<string, TFile>();
  for (const p of Object.keys(vaultFiles)) {
    tfiles.set(p, makeFile(p));
  }
  return {
    metadataCache: {
      isUserIgnored: () => false,
    },
    vault: {
      configDir: '.obsidian',
      getMarkdownFiles: () => [...tfiles.values()],
      getAbstractFileByPath: (p: string) => tfiles.get(p) ?? null,
      read: async (file: TFile) => vaultFiles[file.path] ?? '',
    },
  } as unknown as App;
}

function makeHost(
  app: App,
  settings: LLMWikiSettings,
  overrides?: Partial<DriftedIngestHost>,
): DriftedIngestHost {
  return {
    app,
    settings,
    wikiEngine: { isIngesting: () => false, wasCancelled: false },
    batchProgress: null,
    requireLLMReady: vi.fn().mockReturnValue(true),
    runBatchIngest: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe('scanDriftedSourceFiles / runReingestDriftedNotes (#1194)', () => {
  const settings = { wikiFolder: 'wiki', slugCase: 'lower', language: 'en' } as unknown as LLMWikiSettings;

  beforeEach(() => {
    (Notice as NoticeWithInstances).instances.length = 0;
    modalState.opts = null;
  });

  it('finds fingerprinted source pages and sources: list pages, while skipping unchanged, links-only, unseen, and foreign pages', async () => {
    const editedOld = 'Original paragraph.';
    const editedNew = 'Updated paragraph with new facts.';
    const linksOld = 'See [[Alpha]] for details.';
    const linksNew = 'See [[folder/Alpha]] for details.';
    const unchanged = 'Same body.';

    const app = makeApp({
      'notes/edited.md': editedNew,
      'wiki/sources/edited_abc12345.md': makeSourcePage('notes/edited.md', editedOld),
      'notes/unchanged.md': unchanged,
      'wiki/sources/unchanged_def67890.md': makeSourcePage('notes/unchanged.md', unchanged),
      'notes/links-only.md': linksNew,
      'wiki/sources/links-only_11112222.md': makeSourcePage('notes/links-only.md', linksOld, { includeLinkHash: true }),
      'notes/unseen.md': 'Never ingested.',
      'notes/multi.md': 'Changed body.',
      'wiki/sources/multi_33334444.md': makeSourcePage('notes/multi.md', 'Old body.', { multiSource: true }),
      'notes/foreign.md': 'Changed body.',
      'wiki/sources/foreign_55556666.md': makeSourcePage('other/foreign.md', 'Old body.'),
      'wiki/sources/ignored.md': 'Inside wikiFolder.',
    });

    const drifted = await scanDriftedSourceFiles(app, settings);
    expect(drifted.map(f => f.path)).toEqual(['notes/edited.md', 'notes/multi.md']);
  });

  it('stops immediately when an ingest is already running', async () => {
    const runBatchIngest = vi.fn().mockResolvedValue(undefined);
    const host = makeHost(
      makeApp({
        'notes/edited.md': 'New body.',
        'wiki/sources/edited_abc12345.md': makeSourcePage('notes/edited.md', 'Old body.'),
      }),
      settings,
      {
        wikiEngine: { isIngesting: () => true, wasCancelled: false },
        runBatchIngest,
      },
    );

    await runReingestDriftedNotes(host);

    expect(modalState.opts).toBeNull();
    expect(runBatchIngest).not.toHaveBeenCalled();
    expect((Notice as NoticeWithInstances).instances).toHaveLength(1);
  });

  it('shows a Notice and skips ConfirmModal and runBatchIngest when nothing drifted', async () => {
    const runBatchIngest = vi.fn().mockResolvedValue(undefined);
    const host = makeHost(
      makeApp({
        'notes/clean.md': 'Body.',
        'wiki/sources/clean_abc12345.md': makeSourcePage('notes/clean.md', 'Body.'),
      }),
      settings,
      { runBatchIngest },
    );

    await runReingestDriftedNotes(host);

    expect(modalState.opts).toBeNull();
    expect(runBatchIngest).not.toHaveBeenCalled();
    expect((Notice as NoticeWithInstances).instances).toHaveLength(1);
    expect((Notice as NoticeWithInstances).instances[0].message).toContain('No updated');
  });

  it('confirms the drifted count before running replace-mode re-ingest with skipExisting=false', async () => {
    const runBatchIngest = vi.fn().mockImplementation(async (
      _files: TFile[],
      _jobIds: string[],
      _label: string,
      run?: ReindexRunState,
    ) => {
      if (run) {
        run.replaced = 1;
        run.merged = 2;
        run.skippedReviewed = 1;
      }
    });
    const host = makeHost(
      makeApp({
        'notes/edited.md': 'New body.',
        'wiki/sources/edited_abc12345.md': makeSourcePage('notes/edited.md', 'Old body.'),
        'notes/clean.md': 'Same body.',
        'wiki/sources/clean_def67890.md': makeSourcePage('notes/clean.md', 'Same body.'),
      }),
      settings,
      { runBatchIngest },
    );

    await runReingestDriftedNotes(host);

    expect(modalState.opts).not.toBeNull();
    expect(modalState.opts?.body).toContain('1');
    expect(runBatchIngest).not.toHaveBeenCalled();

    // Declining confirmation makes zero model calls.
    modalState.opts?.onChoice(false);
    expect(runBatchIngest).not.toHaveBeenCalled();

    // Confirming starts replace-mode re-ingest and emits summary Notice.
    modalState.opts?.onChoice(true);
    await Promise.resolve();
    await Promise.resolve();

    expect(runBatchIngest).toHaveBeenCalledTimes(1);
    const [files, jobIds, label, run, options] = runBatchIngest.mock.calls[0];
    expect(files.map((f: TFile) => f.path)).toEqual(['notes/edited.md']);
    expect(jobIds).toEqual([]);
    expect(label).toContain('1');
    expect(run).toEqual({ replace: true, replaced: 1, merged: 2, skippedReviewed: 1 });
    expect(options).toEqual({
      skipExisting: false,
      sourceSlugByPath: new Map([['notes/edited.md', 'edited_abc12345']]),
    });
    expect((Notice as NoticeWithInstances).instances.some(n => n.message.includes('1') && n.message.includes('2'))).toBe(true);
  });

  it('passes existing source page slugs for moved notes and pre-#155 short names (#1195 re-review)', async () => {
    const runBatchIngest = vi.fn().mockResolvedValue(undefined);
    const host = makeHost(
      makeApp({
        'archive/Alpha.md': 'New moved body.',
        'wiki/sources/Alpha_f013b7.md': makeSourcePage('archive/Alpha.md', 'Old moved body.'),
        'notes/Beta.md': 'New short-name body.',
        'wiki/sources/Beta.md': makeSourcePage('notes/Beta.md', 'Old short-name body.'),
      }),
      settings,
      { runBatchIngest },
    );

    await runReingestDriftedNotes(host);
    modalState.opts?.onChoice(true);
    await Promise.resolve();
    await Promise.resolve();

    expect(runBatchIngest).toHaveBeenCalledTimes(1);
    const [files, , , , options] = runBatchIngest.mock.calls[0];
    expect(files.map((f: TFile) => f.path)).toEqual(['archive/Alpha.md', 'notes/Beta.md']);
    expect(options).toEqual({
      skipExisting: false,
      sourceSlugByPath: new Map([
        ['archive/Alpha.md', 'Alpha_f013b7'],
        ['notes/Beta.md', 'Beta'],
      ]),
    });
  });

  it('skips a note when another source page for it already matches the current hash (#1195)', async () => {
    const app = makeApp({
      'notes/Alpha.md': 'current body v2',
      'notes/Gamma.md': 'current body v3',
      'wiki/sources/Alpha.md': makeSourcePage('notes/Alpha.md', 'stale body v1'),
      'wiki/sources/Alpha_f013b7.md': makeSourcePage('notes/Alpha.md', 'current body v2'),
      'wiki/sources/Gamma.md': makeSourcePage('notes/Gamma.md', 'stale body v1'),
      'wiki/sources/Gamma_99aaaa.md': makeSourcePage('notes/Gamma.md', 'stale body v2'),
    });
    const drifted = await scanDriftedSourceFiles(app, settings);
    expect(drifted.map(f => f.path)).toEqual(['notes/Gamma.md']);
  });
});
