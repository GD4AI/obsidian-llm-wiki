import { describe, expect, it, vi } from 'vitest';
import {
  QUERY_IMAGE_BASE64_OVERHEAD,
  QUERY_IMAGE_TOKEN_ESTIMATE,
  QUERY_IMAGE_TRUST_BOUNDARY_CLAUSE,
  buildOutboundMultimodalMessages,
  collectQueryImageCandidates,
  createVisionCapabilityCache,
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

describe('query-images (#1172 Slice 2)', () => {
  it('restricts strictly to explicitly named image numbers and returns [] when absent', () => {
    const pages = [{ path: 'wiki/sources/paper.md', rawContent: SOURCE_PAGE, rank: 0 }];
    const hit = collectQueryImageCandidates(pages, {
      userQuery: 'Explain Figure 2 please',
      queryTerms: ['architecture'],
      resolveLink,
    });
    expect(hit.map(c => c.path)).toEqual(['wiki/assets/loss-curve.png']);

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
  });

  it('caps count by remaining tokens and applies conservative base64 byte ceiling', async () => {
    const pages = [
      { path: 'wiki/sources/paper.md', rawContent: SOURCE_PAGE, rank: 0 },
      { path: 'wiki/entities/pipeline.md', rawContent: ENTITY_PAGE, rank: 1 },
    ];
    const candidates = collectQueryImageCandidates(pages, {
      userQuery: 'diagram curve table',
      queryTerms: ['diagram', 'curve', 'table'],
      resolveLink,
    });
    expect(candidates).toHaveLength(3);

    const sizes: Record<string, number> = {
      'wiki/assets/arch.png': 1000,
      'wiki/assets/loss-curve.png': 2000,
      'wiki/assets/table.webp': 500,
    };
    const stat = vi.fn(async (path: string) => ({ size: sizes[path] ?? 0 }));

    // Remaining tokens fits only 2 images.
    const tokenCapped = await selectQueryImagesWithinBudget(candidates, stat, {
      remainingTokens: QUERY_IMAGE_TOKEN_ESTIMATE * 2 + 100,
    });
    expect(tokenCapped).toHaveLength(2);
    expect(tokenCapped[0].estimatedWireBytes).toBe(Math.ceil(1000 * QUERY_IMAGE_BASE64_OVERHEAD));

    // Byte ceiling skips loss-curve.png (2000 * 1.34 = 2680) and still picks table.webp (500 * 1.34 = 670).
    const byteCapped = await selectQueryImagesWithinBudget(candidates, stat, {
      remainingTokens: Infinity,
      maxBytes: 2100,
    });
    expect(byteCapped.map(i => i.path)).toEqual([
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
      },
    ]);

    expect(history[2].content).toBe('Show Fig 2');
    expect(Array.isArray(outbound[2].content)).toBe(true);
    const parts = outbound[2].content as Array<{ type: string; text?: string }>;
    expect(parts[0]).toEqual({ type: 'text', text: 'Show Fig 2' });
    expect(parts[1]).toEqual({ type: 'text', text: QUERY_IMAGE_TRUST_BOUNDARY_CLAUSE });
    expect(parts[2].text).toContain('Image 2');
    expect(parts[3].type).toBe('image');
  });

  it('caches vision rejection per provider and model pair', () => {
    const cache = createVisionCapabilityCache();
    expect(cache.isUnsupported('openai', 'gpt-4o')).toBe(false);
    cache.markUnsupported('Custom', 'llama-text');
    expect(cache.isUnsupported('custom', 'llama-text')).toBe(true);
    expect(cache.isUnsupported('other', 'llama-text')).toBe(false);
    cache.clear();
    expect(cache.isUnsupported('custom', 'llama-text')).toBe(false);
  });
});
