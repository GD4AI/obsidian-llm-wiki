import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const SCRIPT = resolve(__dirname, '../../../../tools/dev-instrument/run-related-cap-ranking.mjs');
const ESBUILD = resolve(__dirname, '../../../../node_modules/.bin/esbuild');

function runToolOnVault(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'related-cap-ranking-'));
  try {
    const bundle = join(dir, 'tool.mjs');
    execFileSync(ESBUILD, [SCRIPT, '--bundle', '--platform=node', '--format=esm', `--outfile=${bundle}`, '--log-level=error']);
    const vaultDir = join(dir, 'wiki');
    for (const [rel, content] of Object.entries(files)) {
      const full = join(vaultDir, rel);
      mkdirSync(resolve(full, '..'), { recursive: true });
      writeFileSync(full, content, 'utf8');
    }
    return execFileSync(process.execPath, [bundle, vaultDir], { encoding: 'utf8' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function makeEntity(sources: string[], body: string): string {
  return `---\ntype: entity\nsources: [${sources.map((s) => `"[[sources/${s}]]"`).join(', ')}]\n---\n${body}\n`;
}

describe('run-related-cap-ranking (#664)', () => {
  it('computes entry-weighted means and reports cross-source shares on over-ceiling pages', () => {
    // Minimal example from @DocTpoint's #664 review:
    // 1 page over ceiling (8), every kept entry shares exactly 1 target ([[concepts/shared]]).
    // Kept: 1 cross-source (cross-1) + 7 same-note (same-1..same-7).
    // Dropped: 1 same-note (drop-0, shares 0 targets so it ranks last).
    // Both kept means must be 1.00 (not 1.00 and 0.14).
    const sameNames = ['same-1', 'same-2', 'same-3', 'same-4', 'same-5', 'same-6', 'same-7'];
    const related = ['cross-1', ...sameNames, 'drop-0']
      .map((n) => `- [[entities/${n}]]`)
      .join('\n');

    const files: Record<string, string> = {
      'concepts/shared.md': '---\ntype: concept\nsources: ["[[sources/note-a]]"]\n---\nShared target.\n',
      'entities/subject.md': makeEntity(['note-a'], `See [[concepts/shared]].\n\n## Related Entities\n${related}`),
      'entities/cross-1.md': makeEntity(['note-b'], 'See [[concepts/shared]].'),
      'entities/drop-0.md': makeEntity(['note-a'], 'No shared target.'),
    };
    for (const name of sameNames) {
      files[`entities/${name}.md`] = makeEntity(['note-a'], 'See [[concepts/shared]].');
    }

    const out = runToolOnVault(files);
    expect(out).toContain('mean shared-target count, cross-source entries kept (n=1): 1.00');
    expect(out).toContain('mean shared-target count, same-note entries kept (n=7):    1.00');
    expect(out).toContain('cross-source share on over-ceiling pages: 1 / 9 (11.1 %)');
    expect(out).toContain('cross-source share among dropped entries: 0 / 1 (0.0 %)');
  });

  it('keeps kept + dropped equal to total when a page contains duplicate Related links', () => {
    const related = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'h']
      .map((n) => `- [[entities/${n}]]`)
      .join('\n');
    const files: Record<string, string> = {
      'entities/subject.md': makeEntity(['note-a'], `## Related Entities\n${related}`),
    };
    for (const name of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']) {
      files[`entities/${name}.md`] = makeEntity(['note-a'], 'Target.');
    }

    const out = runToolOnVault(files);
    expect(out).toContain('entries a cap would remove: 1');
    expect(out).toContain('mean shared-target count, same-note entries kept (n=8):    0.00');
    expect(out).toContain('cross-source share on over-ceiling pages: 0 / 9 (0.0 %)');
  });
});
