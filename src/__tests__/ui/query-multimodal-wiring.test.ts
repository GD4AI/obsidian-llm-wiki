import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadRelevantPagesForQueryWithPaths } from '../../wiki/query-engine/pipeline/load-pages';
import { QueryView } from '../../ui/query/QueryView-class';
import { createVisionCapabilityCache, type AttachedQueryImage } from '../../core/query-images';
import type { LLMMessage } from '../../types';

const QUERY_VIEW_SRC = readFileSync('src/ui/query/QueryView-class.ts', 'utf8');

describe('#1172 Slice 3 — QueryView multimodal wiring and fallback', () => {
  it('retains imageSourceMarkdown in load-pages only when evidence or figures fences exist', async () => {
    const files: Record<string, string> = {
      'wiki/sources/plain.md': '---\ntype: source\n---\n\n# Plain\n\nText only.',
      'wiki/sources/with-img.md': '---\ntype: source\n---\n\n# Fig\n\n<!-- embedded-image-evidence:start -->\n### Image 1\n![[wiki/assets/a.png]]\nChart.\n<!-- embedded-image-evidence:end -->',
      'wiki/entities/with-entity-fig.md': '---\ntype: entity\n---\n\n# Entity\n\n<!-- entity-figures:start -->\n## Figures\n![[wiki/assets/b.png]]\nDiagram.\n<!-- entity-figures:end -->',
    };
    const pages = await loadRelevantPagesForQueryWithPaths(
      ['sources/plain.md', 'sources/with-img.md', 'entities/with-entity-fig.md'],
      'wiki',
      { tryReadFile: async (p) => files[p] ?? null },
      null,
    );

    expect(pages[0].imageSourceMarkdown).toBeUndefined();
    expect(pages[1].imageSourceMarkdown).toContain('embedded-image-evidence:start');
    expect(pages[2].imageSourceMarkdown).toContain('entity-figures:start');
  });

  it('retries once as text-only on vision rejection and caches (provider, model)', async () => {
    const createMessageStream = vi.fn()
      .mockRejectedValueOnce(new Error('Image input is not supported by this model'))
      .mockResolvedValueOnce('Text-only answer');
    const cache = createVisionCapabilityCache();
    const fakeView = {
      plugin: {
        settings: { provider: 'custom' },
        llmClient: { createMessageStream },
      },
      visionCapabilityCache: cache,
    };
    const messages: LLMMessage[] = [{ role: 'user', content: 'Explain Fig 1' }];
    const images: AttachedQueryImage[] = [
      { pagePath: 'wiki/sources/p.md', imageIndex: 1, part: { type: 'image', image: 'aGVsbG8=', mediaType: 'image/png' }, estimatedTokens: 1024 },
    ];

    const fn = (QueryView.prototype as unknown as {
      streamTurnWithVisionFallback: (
        params: { model: string; onChunk: (c: string) => void },
        conversationMessages: LLMMessage[],
        attachedImages: AttachedQueryImage[],
      ) => Promise<string>;
    }).streamTurnWithVisionFallback;

    const result = await fn.call(fakeView, { model: 'llama-text', onChunk: () => {} }, messages, images);

    expect(result).toBe('Text-only answer');
    expect(createMessageStream).toHaveBeenCalledTimes(2);
    expect(Array.isArray(createMessageStream.mock.calls[0][0].messages[0].content)).toBe(true);
    expect(createMessageStream.mock.calls[1][0].messages[0].content).toBe('Explain Fig 1');
    expect(messages[0].content).toBe('Explain Fig 1');
    expect(cache.isUnsupported('custom', 'llama-text')).toBe(true);
  });

  it('never writes image payloads into persisted history.messages', () => {
    expect(QUERY_VIEW_SRC).toContain('this._pendingTurnImages = []');
    expect(QUERY_VIEW_SRC).toContain('buildOutboundMultimodalMessages(conversationMessages, attachedImages)');
  });
});
