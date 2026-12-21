import { describe, expect, it, vi, beforeEach } from 'vitest';
import { Notice, TFile, type App } from 'obsidian';
import { hashBody } from '../../core/source-requirements';
import { linkReducedBody } from '../../core/ingest-state';
import { runReingestDriftedNotes, scanDriftedSourceFiles, type DriftedIngestHost } from '../../main-commands/drifted-ingest-commands';
import type { LLMWikiSettings } from '../../types';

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

describe('scanDriftedSourceFiles / runReingestDriftedNotes (#1194)', () => {
  const settings = { wikiFolder: 'wiki', slugCase: 'lower', language: 'en' } as unknown as LLMWikiSettings;

  beforeEach(() => {
    (Notice as NoticeWithInstances).instances.length = 0;
  });

  it('returns only edited single-source notes and skips unchanged, links-only, unseen, multi-source, and foreign pages', async () => {
    const editedOld = 'Original paragraph.';
    const editedNew = 'Updated paragraph with new facts.';
    const linksOld = 'See [[Alpha]] for details.';
    const linksNew = 'See [[folder/Alpha]] for details.';
    const unchanged = 'Same body.';

    const app = makeApp({
      'notes/edited.md': editedNew,
      'wiki/sources/edited.md': makeSourcePage('notes/edited.md', editedOld),
      'notes/unchanged.md': unchanged,
      'wiki/sources/unchanged.md': makeSourcePage('notes/unchanged.md', unchanged),
      'notes/links-only.md': linksNew,
      'wiki/sources/links-only.md': makeSourcePage('notes/links-only.md', linksOld, { includeLinkHash: true }),
      'notes/unseen.md': 'Never ingested.',
      'notes/multi.md': 'Changed body.',
      'wiki/sources/multi.md': makeSourcePage('notes/multi.md', 'Old body.', { multiSource: true }),
      'notes/foreign.md': 'Changed body.',
      'wiki/sources/foreign.md': makeSourcePage('other/foreign.md', 'Old body.'),
      'wiki/sources/ignored.md': 'Inside wikiFolder.',
    });

    const drifted = await scanDriftedSourceFiles(app, settings);
    expect(drifted.map(f => f.path)).toEqual(['notes/edited.md']);
  });

  it('shows a Notice and skips requireLLMReady and runBatchIngest when nothing drifted', async () => {
    const requireLLMReady = vi.fn().mockReturnValue(true);
    const runBatchIngest = vi.fn().mockResolvedValue(undefined);
    const host: DriftedIngestHost = {
      app: makeApp({
        'notes/clean.md': 'Body.',
        'wiki/sources/clean.md': makeSourcePage('notes/clean.md', 'Body.'),
      }),
      settings,
      requireLLMReady,
      runBatchIngest,
    };

    await runReingestDriftedNotes(host);

    expect(requireLLMReady).not.toHaveBeenCalled();
    expect(runBatchIngest).not.toHaveBeenCalled();
    expect((Notice as NoticeWithInstances).instances).toHaveLength(1);
    expect((Notice as NoticeWithInstances).instances[0].message).toContain('No updated');
  });

  it('re-ingests only drifted notes with skipExisting=false when LLM is ready', async () => {
    const requireLLMReady = vi.fn().mockReturnValue(true);
    const runBatchIngest = vi.fn().mockResolvedValue(undefined);
    const host: DriftedIngestHost = {
      app: makeApp({
        'notes/edited.md': 'New body.',
        'wiki/sources/edited.md': makeSourcePage('notes/edited.md', 'Old body.'),
        'notes/clean.md': 'Same body.',
        'wiki/sources/clean.md': makeSourcePage('notes/clean.md', 'Same body.'),
      }),
      settings,
      requireLLMReady,
      runBatchIngest,
    };

    await runReingestDriftedNotes(host);

    expect(requireLLMReady).toHaveBeenCalledTimes(1);
    expect(runBatchIngest).toHaveBeenCalledTimes(1);
    const [files, jobIds, label, run, options] = runBatchIngest.mock.calls[0];
    expect(files.map((f: TFile) => f.path)).toEqual(['notes/edited.md']);
    expect(jobIds).toEqual([]);
    expect(label).toContain('1');
    expect(run).toBeUndefined();
    expect(options).toEqual({ skipExisting: false });
  });
});
