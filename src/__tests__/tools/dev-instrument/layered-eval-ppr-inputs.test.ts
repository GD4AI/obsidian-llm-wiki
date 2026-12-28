// Regression test for the #1228 review: the layered eval PPR arms must use
// the same body text and BM25F tables as the production query path.

import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const SCRIPT = resolve(__dirname, '../../../../tools/dev-instrument/run-layered-eval.mjs');
const ESBUILD = resolve(__dirname, '../../../../node_modules/.bin/esbuild');

function runToolOnVault(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'layered-eval-'));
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

describe('run-layered-eval PPR inputs (#1228 review)', () => {
  it('lets the no-edge PPR arm find a body-only match from the production lexical channel', () => {
    const out = runToolOnVault({
      'concepts/alpha.md': '---\ntype: concept\n---\n# Alpha concept\n\nalpha unique bodyterm connection\n\nSee [[concepts/beta]].\n',
      'concepts/beta.md': '---\ntype: concept\n---\n# Beta concept\n\nbeta other summary\n\nunique bodyterm connection\n',
    });

    const all = out.split('── ALL (n=1) ──')[1]?.split('── CROSS-source')[0] ?? '';
    const pprLine = all.split('\n').find(line => line.trim().startsWith('ppr 0.30/10')) ?? '';
    expect(pprLine).not.toBe('');
    expect(pprLine).toMatch(/1\.000 \[1\.000,1\.000\] 1\.000 \[1\.000,1\.000\]/);
  });
});
