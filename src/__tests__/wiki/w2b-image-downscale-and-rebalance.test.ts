import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  downscaleImageBytesToLongEdge,
  readEmbeddedImagePart,
  type EmbeddedImageCandidate,
} from '../../core/embedded-image-resolver';
import { loadRelevantPagesForQueryWithPaths } from '../../wiki/query-engine/pipeline/load-pages';
import { MATCHED_PARAGRAPHS_TOTAL_CHARS } from '../../constants';

function makeCandidate(overrides?: Partial<EmbeddedImageCandidate>): EmbeddedImageCandidate {
  return {
    index: 1,
    path: 'attachments/fig1.png',
    mediaType: 'image/png',
    byteLength: 16,
    sourceOffset: 0,
    contextBefore: '',
    contextAfter: '',
    ...overrides,
  };
}

describe('Wave 2B (#1229) — image downscaling, single read, and matchedPerPage rebalance', () => {
  it('downscaleImageBytesToLongEdge gracefully returns original bytes in headless/no-canvas env', async () => {
    const raw = new Uint8Array([1, 2, 3, 4, 5]);
    const result = await downscaleImageBytesToLongEdge(raw, 'image/png', 1568);
    expect(result.bytes).toBe(raw);
    expect(result.mediaType).toBe('image/png');
  });

  it('readEmbeddedImagePart calls optional ctx.downscale and encodes its output', async () => {
    const original = new Uint8Array([10, 20, 30]);
    const downscaled = new Uint8Array([99, 100]);
    const downscale = vi.fn().mockResolvedValue({ bytes: downscaled, mediaType: 'image/jpeg' as const });

    const part = await readEmbeddedImagePart(makeCandidate(), {
      readBinary: vi.fn().mockResolvedValue(original),
      downscale,
      downscaleMaxLongEdge: 1568,
    });

    expect(downscale).toHaveBeenCalledWith(original, 'image/png', 1568);
    expect(part.mediaType).toBe('image/jpeg');
    expect(part.image).toBe(Buffer.from(downscaled).toString('base64'));
  });

  it('rebalances matchedPerPage across readable pages when some titles cannot be read', async () => {
    const longParagraph = 'alpha '.repeat(400).trim();
    const pageBody = `# Entity\n\n## Description\n\nShort summary.\n\n## Details\n\n${longParagraph}\n`;
    const halfBudget = Math.floor(MATCHED_PARAGRAPHS_TOTAL_CHARS / 2);

    const reader = {
      tryReadFile: vi.fn(async (p: string) => {
        if (p.endsWith('a.md') || p.endsWith('b.md')) return pageBody;
        return null;
      }),
    };

    const loaded = await loadRelevantPagesForQueryWithPaths(
      ['entities/a', 'entities/b', 'entities/missing-1', 'entities/missing-2', 'entities/missing-3', 'entities/missing-4'],
      'wiki',
      reader,
      { description: 'Description', definition: 'Definition' },
      ['alpha'],
    );

    expect(loaded).toHaveLength(2);
    // With 6 titles, pre-rebalance share would be floor(total / 6).
    // After rebalancing across the 2 readable pages, the extracted matched
    // section exceeds the 6-way share.
    const sixWayShare = Math.floor(MATCHED_PARAGRAPHS_TOTAL_CHARS / 6);
    expect(loaded[0].body.length).toBeGreaterThan(sixWayShare + 200);
    expect(loaded[0].body.length).toBeLessThanOrEqual(halfBudget + 400);
  });

  it('wires single binary prefetch and 1568px downscaling into QueryView.loadTurnImages', () => {
    const src = readFileSync(join(process.cwd(), 'src/ui/query/QueryView-class.ts'), 'utf8');
    expect(src).toContain('prefetchedBytes');
    expect(src).toContain('downscale: downscaleImageBytesToLongEdge');
    expect(src).toContain('downscaleMaxLongEdge: QUERY_IMAGE_LONG_EDGE_CAP');
  });
});
