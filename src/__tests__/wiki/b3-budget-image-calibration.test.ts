import { describe, it, expect } from 'vitest';
import { estimateTokens, estimateTokensUnbiased } from '../../core/context-budget';
import { packageEmbeddedImages, type EmbeddedImageCandidate } from '../../core/embedded-image-resolver';
import { extractMatchedParagraphs } from '../../core/section-extractor';

describe('B3 (#1229) — context budget, image wire cap, and matched-paragraph ranking', () => {
  it('computes lower unbiased p50 token estimates than conservative admission estimates', () => {
    const sample = '机器学习是一种通过数据训练模型的方法。Machine learning trains models on data.';
    expect(estimateTokensUnbiased(sample)).toBeLessThan(estimateTokens(sample));
    expect(estimateTokensUnbiased(sample)).toBeGreaterThan(0);
  });

  it('accounts for 1.34x base64 expansion inside packageEmbeddedImages', () => {
    const mk = (id: string, bytes: number): EmbeddedImageCandidate => ({
      index: Number(id),
      sourceOffset: 0,
      path: `assets/img-${id}.png`,
      mediaType: 'image/png',
      byteLength: bytes,
      contextBefore: '',
      contextAfter: '',
    });
    // Raw sum = 16 MB <= 20 MB, but 16 MB * 1.34 = 21.44 MB > 20 MB → must split into 2 packages.
    const pkgs = packageEmbeddedImages([mk('0', 8_000_000), mk('1', 8_000_000)], 20_000_000, 8);
    expect(pkgs).toHaveLength(2);
  });

  it('skips ## Related lists and prioritizes higher term-hit / ## Mentions paragraphs', () => {
    const body = [
      '## Description',
      'Intro summary about alpha.',
      '## Related Entities',
      '- [[alpha]]\n- [[beta]]\n- [[gamma]]',
      '## Details',
      'A short note mentioning alpha only once.',
      '## Mentions in Source',
      'Verbatim quote explaining alpha and beta together in depth.',
    ].join('\n\n');
    const out = extractMatchedParagraphs(body, ['alpha', 'beta'], 80, {
      summarySectionLabels: ['Description'],
    });
    expect(out).not.toContain('[[alpha]]');
    expect(out).toContain('Verbatim quote explaining alpha and beta');
  });
});
