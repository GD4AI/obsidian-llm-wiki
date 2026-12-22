import { describe, expect, it, vi } from 'vitest';
import {
  QUERY_IMAGE_BASE64_OVERHEAD,
  QUERY_IMAGE_MIN_TOKENS,
  QUERY_IMAGE_TOKEN_FALLBACK,
  QUERY_IMAGE_TRUST_BOUNDARY_CLAUSE,
  buildOutboundMultimodalMessages,
  collectQueryImageCandidates,
  createImageTokenCalibrator,
  createVisionCapabilityCache,
  estimateImageTokensFromDimensions,
  parseImageDimensions,
  selectQueryImagesWithinBudget,
} from '../../core/query-images';
import type { LLMMessage } from '../../types';

const SOURCE_PAGE = `---
type: source
---
# Paper

<!-- embedded-image-evidence:start -->
## Embedded Image Evidence (2)

### Image 1

![[wiki/assets/arch.png]]

System architecture diagram showing retrieval pipeline.

### Image 2

![[wiki/assets/loss-curve.png]]

Training loss curve across 10 epochs.
<!-- embedded-image-evidence:end -->`;

const ENTITY_PAGE = `---
type: entity
---
# Retrieval Pipeline

<!-- entity-figures:start -->
## Figures

![[wiki/assets/arch.png]]
Architecture diagram duplicate from entity page.

![[wiki/assets/table.webp]]
Benchmark latency table comparing models.
<!-- entity-figures:end -->`;

const resolveLink = (target: string) => (target.startsWith('http') ? null : target);

function makePngHeader(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width, false);
  view.setUint32(20, height, false);
  return bytes;
}

describe('query-images (#1172)', () => {
  it('parses image dimensions from headers and scales estimates by pixel area', () => {
    const png = makePngHeader(1024, 768);
    expect(parseImageDimensions(png, 'image/png')).toEqual({ width: 1024, height: 768 });

    const gif = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x90, 0x01, 0x2c, 0x01]);
    expect(parseImageDimensions(gif, 'image/gif')).toEqual({ width: 400, height: 300 });

    expect(estimateImageTokensFromDimensions(400, 300)).toBe(QUERY_IMAGE_MIN_TOKENS);
    expect(estimateImageTokensFromDimensions(1024, 768)).toBe(Math.ceil(1024 / 28) * Math.ceil(768 / 28));
    expect(estimateImageTokensFromDimensions(3000, 2000)).toBe(Math.ceil(1568 / 28) * Math.ceil(1045 / 28));
    expect(parseImageDimensions(new Uint8Array([1, 2, 3]), 'image/png')).toBeNull();
  });

  it('calibrates visual token estimates from runtime usage.inputTokens via clamped EMA', () => {
    const calibrator = createImageTokenCalibrator();
    const dims = { width: 1024, height: 1024 };
    const baseline = calibrator.estimate('openai', 'gpt-6.3-astra', dims);
    expect(baseline).toBe(Math.ceil(1024 / 28) * Math.ceil(1024 / 28));
    expect(calibrator.estimate('openai', 'gpt-6.3-astra', null)).toBe(QUERY_IMAGE_TOKEN_FALLBACK);

    // Observed image tokens are 0.5x of baseline -> multiplier updates to 0.5.
    calibrator.record('openai', 'gpt-6.3-astra', {
      actualInputTokens: 2000 + Math.round(baseline * 0.5),
      estimatedTextTokens: 2000,
      estimatedImageTokens: baseline,
      attachedImageCount: 1,
    });
    expect(calibrator.getMultiplier('openai', 'gpt-6.3-astra')).toBeCloseTo(0.5, 2);
    expect(calibrator.estimate('openai', 'gpt-6.3-astra', dims)).toBeCloseTo(baseline * 0.5, -1);
    expect(calibrator.getMultiplier('anthropic', 'claude-opus-5-5')).toBe(1);
  });

  it('restricts strictly to explicitly named image numbers, marks isExplicitRequest, and returns [] when absent', () => {
    const pages = [{ path: 'wiki/sources/paper.md', rawContent: SOURCE_PAGE, rank: 0 }];
    const hit = collectQueryImageCandidates(pages, {
      userQuery: 'Explain Figure 2 please',
      queryTerms: ['architecture'],
      resolveLink,
    });
    expect(hit.map(c => c.path)).toEqual(['wiki/assets/loss-curve.png']);
    expect(hit[0].isExplicitRequest).toBe(true);

    const miss = collectQueryImageCandidates(pages, {
      userQuery: 'What does 图 9 show?',
      queryTerms: ['architecture'],
      resolveLink,
    });
    expect(miss).toEqual([]);
  });

  it('matches queryTerms across source evidence and entity figures, deduplicating by path', () => {
    const pages = [
      { path: 'wiki/sources/paper.md', rawContent: SOURCE_PAGE, rank: 0 },
      { path: 'wiki/entities/pipeline.md', rawContent: ENTITY_PAGE, rank: 1 },
    ];
    const results = collectQueryImageCandidates(pages, {
      userQuery: 'Compare architecture latency',
      queryTerms: ['architecture', 'latency'],
      resolveLink,
    });
    expect(results.map(c => c.path)).toEqual([
      'wiki/assets/arch.png',
      'wiki/assets/table.webp',
    ]);
    expect(results[0].source).toBe('embedded-image-evidence');
    expect(results[0].isExplicitRequest).toBe(false);
  });

  it('caps selection by token budget, per-image estimate, and conservative base64 byte ceiling', async () => {
    const pages = [
      { path: 'wiki/sources/paper.md', rawContent: SOURCE_PAGE, rank: 0 },
      { path: 'wiki/entities/pipeline.md', rawContent: ENTITY_PAGE, rank: 1 },
    ];
    const candidates = collectQueryImageCandidates(pages, {
      userQuery: 'diagram curve table',
      queryTerms: ['diagram', 'curve', 'table'],
      resolveLink,
    });
    const sizes: Record<string, number> = {
      'wiki/assets/arch.png': 1000,
      'wiki/assets/loss-curve.png': 2000,
      'wiki/assets/table.webp': 500,
    };
    const stat = vi.fn(async (path: string) => ({ size: sizes[path] ?? 0 }));

    const tokenCapped = await selectQueryImagesWithinBudget(candidates, stat, {
      tokenBudget: 1500,
      estimateTokensForCandidate: (c) => (c.path.endsWith('loss-curve.png') ? 1200 : 700),
    });
    expect(tokenCapped.selected.map(i => i.path)).toEqual([
      'wiki/assets/arch.png',
      'wiki/assets/table.webp',
    ]);
    expect(tokenCapped.totalEstimatedTokens).toBe(1400);
    expect(tokenCapped.selected[0].estimatedWireBytes).toBe(Math.ceil(1000 * QUERY_IMAGE_BASE64_OVERHEAD));

    const byteCapped = await selectQueryImagesWithinBudget(candidates, stat, {
      tokenBudget: Infinity,
      maxBytes: 2100,
    });
    expect(byteCapped.selected.map(i => i.path)).toEqual([
      'wiki/assets/arch.png',
      'wiki/assets/table.webp',
    ]);
  });

  it('appends trust-boundary clause and images only to a copy of the last user message', () => {
    const history: LLMMessage[] = [
      { role: 'user', content: 'First' },
      { role: 'assistant', content: 'Answer' },
      { role: 'user', content: 'Show Fig 2' },
    ];
    const outbound = buildOutboundMultimodalMessages(history, [
      {
        pagePath: 'wiki/sources/paper.md',
        imageIndex: 2,
        part: { type: 'image', image: 'aGVsbG8=', mediaType: 'image/png' },
        estimatedTokens: 1036,
      },
    ]);

    expect(history[2].content).toBe('Show Fig 2');
    const parts = outbound[2].content as Array<{ type: string; text?: string }>;
    expect(parts[0]).toEqual({ type: 'text', text: 'Show Fig 2' });
    expect(parts[1]).toEqual({ type: 'text', text: QUERY_IMAGE_TRUST_BOUNDARY_CLAUSE });
    expect(parts[2].text).toContain('Image 2');
    expect(parts[3].type).toBe('image');
  });

  it('caches vision rejection per provider and model pair', () => {
    const cache = createVisionCapabilityCache();
    expect(cache.isUnsupported('openai', 'gpt-6.3-astra')).toBe(false);
    cache.markUnsupported('Custom', 'llama-text');
    expect(cache.isUnsupported('custom', 'llama-text')).toBe(true);
    expect(cache.isUnsupported('other', 'llama-text')).toBe(false);
    cache.clear();
    expect(cache.isUnsupported('custom', 'llama-text')).toBe(false);
  });
});
