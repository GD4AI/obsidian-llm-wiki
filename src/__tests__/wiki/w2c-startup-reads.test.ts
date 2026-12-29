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

    const read = vi.fn(async () => 'clean body');
    const cachedRead = vi.fn(async (f: TFile) => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await Promise.resolve();
      inFlight -= 1;
      if (f.path === pollutedPath) {
        return '---\nsources:\n  - "[[sources/Foo.md]]"\n---\n\nBody.\n';
      }
      return '---\nsources:\n  - "[[sources/Clean]]"\n---\n\nBody.\n';
    });
    const process = vi.fn(async (_f: TFile, fn: (d: string) => string) => fn(''));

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
  });

  it('auto-maintain Phase 4 counts pages and checks index.md via metadata without disk reads', () => {
    const src = readFileSync(join(process.cwd(), 'src/schema/auto-maintain.ts'), 'utf8');
    const phase4 = src.split('// ---- Phase 4: Health summary')[1]?.split('// ---- Phase 4.5:')[0] ?? '';
    expect(phase4).toContain('isIndexableWikiPath');
    expect(phase4).toContain('getAbstractFileByPath(indexPath)');
    expect(phase4).not.toContain('getExistingWikiPages()');
    expect(phase4).not.toContain('tryReadFile(indexPath)');
  });
});
