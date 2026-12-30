import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { selectEmbeddedImageEvidenceForQuery } from '../../core/embedded-image-evidence';

describe('#1241 explicit figure preservation & #1242 dev-instrument parity', () => {
  it('never truncates the first explicitly requested figure block even when it exceeds maxMatchedChars (#1241)', () => {
    const longRole = 'This figure demonstrates the primary ablation result across all three benchmarks. '.repeat(6).trim();
    const raw = [
      '# Concept',
      '',
      '<!-- embedded-image-evidence:start -->',
      '### Image 1',
      'short unrelated diagram',
      '',
      '### Image 4',
      longRole,
      '<!-- embedded-image-evidence:end -->',
    ].join('\n');

    const res = selectEmbeddedImageEvidenceForQuery(raw, {
      userQuery: 'Explain Figure 4 in detail',
      maxMatchedChars: 120,
    });

    expect(res.matched).toContain('### Image 4');
    expect(res.matched).toContain(longRole);
    expect(res.matched).not.toContain('…');
  });

  it('passes body text and BM25F tables to pprCascade in run-eval-set, run-ppr-grid, and run-source-page-value (#1242)', () => {
    const root = process.cwd();
    const evalSet = readFileSync(join(root, 'tools/dev-instrument/run-eval-set.mjs'), 'utf8');
    expect(evalSet).toContain('tables: pprTables');
    expect(evalSet).toContain('text: p.body');

    const grid = readFileSync(join(root, 'tools/dev-instrument/run-ppr-grid.mjs'), 'utf8');
    expect(grid).toContain('body: bodyOf(text)');
    expect(grid).toContain('tables: pprTables');
    expect(grid).toContain('text: p.body');

    const spv = readFileSync(join(root, 'tools/dev-instrument/run-source-page-value.mjs'), 'utf8');
    expect(spv).toContain('tables: allTables');
    expect(spv).toContain('tables: noSourceTables');
  });
});
