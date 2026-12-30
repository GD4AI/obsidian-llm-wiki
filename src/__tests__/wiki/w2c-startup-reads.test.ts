import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { TFile } from 'obsidian';
import { normalizeSourcesInFolder } from '../../core/sources-normalizer';

function makeFile(path: string): TFile {
  return { path, basename: path.split('/').pop()?.replace(/\.md$/, '') ?? path } as TFile;
}

describe('Startup read-storm reduction (#1227)', () => {
  it('normalizeSourcesInFolder prefers cachedRead, batches reads <= 24, and only processes polluted files', async () => {
    const files = Array.from({ length: 30 }, (_, i) => makeFile(`wiki/entities/p${i}.md`));
    const pollutedPath = 'wiki/entities/p5.md';
    let inFlight = 0;
    let maxInFlight = 0;

    const contents = new Map<string, string>();
    const read = vi.fn(async () => 'clean body');
    const cachedRead = vi.fn(async (f: TFile) => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await Promise.resolve();
      inFlight -= 1;
      const body = f.path === pollutedPath
        ? '---\nsources:\n  - "[[sources/Foo.md]]"\n---\n\nBody.\n'
        : '---\nsources:\n  - "[[sources/Clean]]"\n---\n\nBody.\n';
      contents.set(f.path, body);
      return body;
    });
    const process = vi.fn(async (f: TFile, fn: (d: string) => string) => {
      const next = fn(contents.get(f.path) ?? '');
      contents.set(f.path, next);
      return next;
    });

    const res = await normalizeSourcesInFolder(
      { vault: { getMarkdownFiles: () => files, read, cachedRead, process } },
      'wiki',
      false,
    );

    expect(read).not.toHaveBeenCalled();
    expect(cachedRead).toHaveBeenCalledTimes(30);
    expect(maxInFlight).toBeLessThanOrEqual(24);
    expect(process).toHaveBeenCalledTimes(1);
    expect(res.filesCleaned).toBe(1);
    expect(res.entriesCleaned).toBe(1);
    expect(contents.get(pollutedPath)).toContain('[[sources/Foo]]');
  });

  it('normalizeSourcesInFolder preserves concurrent user edits passed into vault.process()', async () => {
    const f1 = makeFile('wiki/entities/first.md');
    const f2 = makeFile('wiki/entities/second.md');
    const live = new Map<string, string>([
      [f1.path, '---\nsources:\n  - "[[sources/One.md]]"\n---\n\nFirst body.\n'],
      [f2.path, '---\nsources:\n  - "[[sources/Two.md]]"\n---\n\nSecond body.\n'],
    ]);
    const cachedRead = vi.fn(async (f: TFile) => live.get(f.path) ?? '');
    const process = vi.fn(async (f: TFile, fn: (d: string) => string) => {
      if (f.path === f1.path) {
        // User edits f2 while f1 is being processed.
        live.set(f2.path, '---\nsources:\n  - "[[sources/Two.md]]"\n---\n\nSecond body.\nUser added sentence.\n');
      }
      const next = fn(live.get(f.path) ?? '');
      live.set(f.path, next);
      return next;
    });

    const res = await normalizeSourcesInFolder(
      { vault: { getMarkdownFiles: () => [f1, f2], read: cachedRead, cachedRead, process } },
      'wiki',
      false,
    );

    expect(res.filesCleaned).toBe(2);
    expect(live.get(f2.path)).toContain('User added sentence.');
    expect(live.get(f2.path)).toContain('[[sources/Two]]');
    expect(live.get(f2.path)).not.toContain('[[sources/Two.md]]');
  });

  it('auto-maintain Phase 4 filters welcome pages via metadataCache without disk reads', () => {
    const src = readFileSync(join(process.cwd(), 'src/schema/auto-maintain.ts'), 'utf8');
    const phase4 = src.split('// ---- Phase 4: Health summary')[1]?.split('// ---- Phase 4.5:')[0] ?? '';
    expect(phase4).toContain('isIndexableWikiPath');
    expect(phase4).toContain('getFileCache(f)?.frontmatter?.type !== \'welcome\'');
    expect(phase4).toContain('getAbstractFileByPath(indexPath)');
    expect(phase4).not.toContain('getExistingWikiPages()');
    expect(phase4).not.toContain('tryReadFile(indexPath)');
  });
});
