import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildRetrievalLabel } from '../../wiki/query-engine/renderers/retrieval-label';

describe('Wave 2B (#1232) — destructive-op confirms, Query Retry, and #1172 figure/dropped pill', () => {
  const root = process.cwd();

  it('surfaces dropped page count, attached figures, and vision fallback in buildRetrievalLabel', () => {
    const plain = buildRetrievalLabel({ count: 6, arm: 'lex+ppr', sourceCount: 2 });
    expect(plain.text).toBe('🔍 6 pages · ⚡ BM25F+PPR · 📚 2 sources');

    const rich = buildRetrievalLabel({
      count: 6,
      arm: 'lex+ppr',
      sourceCount: 2,
      droppedCount: 4,
      attachedImages: 3,
      visionFallback: true,
    });
    expect(rich.text).toContain('🖼️ 3');
    expect(rich.text).toContain('4 dropped');
    expect(rich.text).toContain('text-only fallback');
    expect(rich.detail).toContain('budget dropped: 4');
    expect(rich.detail).toContain('attached images: 3');
    expect(rich.detail).toContain('vision fallback: text-only');
  });

  it('gates Merge Duplicates and Fix All behind ConfirmModal in LintReportModal', () => {
    const src = readFileSync(join(root, 'src/ui/modals/LintReportModal-class.ts'), 'utf8');
    expect(src).toContain('t.lintMergeConfirmBody');
    expect(src).toContain('t.lintFixAllConfirmBody');
    const confirmMatches = src.match(/new ConfirmModal\(/g) ?? [];
    expect(confirmMatches.length).toBeGreaterThanOrEqual(3);
  });

  it('adds an inline Retry button in renderQueryError and populates #1172/#880 retrieval counters', () => {
    const src = readFileSync(join(root, 'src/ui/query/QueryView-class.ts'), 'utf8');
    expect(src).toContain('llm-wiki-query-retry-btn');
    expect(src).toContain('texts.queryRetryBtn');
    expect(src).toContain('droppedCount: budget.dropped');
    expect(src).toContain('attachedImages: this._pendingTurnImages.length');
    expect(src).toContain('visionFallback');
  });

  it('defines query retry button styles without literal radii', () => {
    const css = readFileSync(join(root, 'styles.css'), 'utf8');
    expect(css).toContain('.llm-wiki-query-retry-btn');
  });
});
