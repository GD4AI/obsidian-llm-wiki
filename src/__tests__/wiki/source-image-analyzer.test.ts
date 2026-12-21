import { describe, it, expect, vi } from 'vitest';
import { analyzeEmbeddedImages, isVisionInputRejected } from '../../wiki/source-image-analyzer';
import type { EngineContext, LLMClient } from '../../types';

function makeContext(overrides: {
  files?: Record<string, ArrayBuffer>;
  statSizes?: Record<string, number>;
  settings?: Record<string, unknown>;
  onProgress?: (msg: string) => void;
} = {}): EngineContext {
  const files = overrides.files ?? {};
  const statSizes = overrides.statSizes ?? {};
  return {
    app: {
      metadataCache: {
        getFirstLinkpathDest: (target: string) => (target in files || target in statSizes ? { path: target } : null),
      },
      vault: {
        adapter: {
          stat: async (path: string) => (path in statSizes ? { size: statSizes[path], type: 'file', ctime: 0, mtime: 0 } : null),
          readBinary: async (path: string) => {
            if (!(path in files)) throw new Error(`missing: ${path}`);
            return files[path];
          },
        },
      },
    },
    settings: {
      language: 'en',
      model: 'vision-model',
      saveEmbeddedImageEvidence: true,
      ...(overrides.settings ?? {}),
    },
    buildSystemPrompt: async () => 'sys',
    onProgress: overrides.onProgress,
  } as unknown as EngineContext;
}

describe('isVisionInputRejected', () => {
  it('matches provider errors rejecting image/vision/multimodal input in either word order', () => {
    expect(isVisionInputRejected(new Error('Image input is not supported by this model'))).toBe(true);
    expect(isVisionInputRejected(new Error('Unsupported content_type: image_url'))).toBe(true);
    expect(isVisionInputRejected('multimodal requests are invalid')).toBe(true);
  });

  it('ignores unrelated failures', () => {
    expect(isVisionInputRejected(new Error('rate limit exceeded'))).toBe(false);
    expect(isVisionInputRejected(new Error('max_tokens must be <= 4096'))).toBe(false);
  });
});

describe('analyzeEmbeddedImages', () => {
  it('returns empty evidence when no images are embedded', async () => {
    const createMessage = vi.fn();
    const client = { createMessage } as unknown as LLMClient;
    const result = await analyzeEmbeddedImages(makeContext(), 'plain markdown note', 'sources/a.md', client);
    expect(result.evidence).toBe('');
    expect(result.report.discovered).toBe(0);
    expect(result.report.evidenceSaved).toBe(false);
    expect(createMessage).not.toHaveBeenCalled();
  });

  it('formats analyzed entries with ### Image N headers sorted by index and ignores invalid/duplicate indexes', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const pngBytes = new Uint8Array([137, 80, 78, 71]).buffer;
      const createMessage = vi.fn().mockResolvedValue(JSON.stringify({
        images: [
          { index: 2, description: 'Second chart shows rising latency.' },
          { index: 99, description: 'Out of package index.' },
          { index: 1, visible_text: 'Accuracy 94%', description: 'First bar chart.' },
          { index: 1, description: 'Duplicate entry ignored.' },
        ],
      }));
      const client = { createMessage } as unknown as LLMClient;
      const ctx = makeContext({
        files: { 'a.png': pngBytes, 'b.png': pngBytes },
        statSizes: { 'a.png': 4, 'b.png': 4 },
      });

      const result = await analyzeEmbeddedImages(ctx, '![[a.png]]\n\n![[b.png]]', 'sources/note.md', client);
      expect(result.report.analyzed).toBe(2);
      expect(result.report.sent).toBe(2);
      expect(result.evidence).toBe(
        '### Image 1\nVisible text: Accuracy 94%\nDescription: First bar chart.\n\n### Image 2\nDescription: Second chart shows rising latency.',
      );
      expect(warnSpy).toHaveBeenCalledTimes(1);
    } finally {
      warnSpy.mockRestore();
    }
  });

  it('degrades gracefully when the provider rejects vision input', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const onProgress = vi.fn();
    try {
      const pngBytes = new Uint8Array([137, 80, 78, 71]).buffer;
      const createMessage = vi.fn().mockRejectedValue(new Error('image input is unsupported'));
      const client = { createMessage } as unknown as LLMClient;
      const ctx = makeContext({
        files: { 'a.png': pngBytes },
        statSizes: { 'a.png': 4 },
        onProgress,
      });

      const result = await analyzeEmbeddedImages(ctx, '![[a.png]]', 'sources/note.md', client);
      expect(result.evidence).toBe('');
      expect(result.report.failedPackages).toBe(1);
      expect(result.report.evidence[0].status).toBe('failed');
      expect(result.report.evidence[0].reason).toBe('vision-input-rejected');
      expect(onProgress).toHaveBeenCalledTimes(1);
    } finally {
      warnSpy.mockRestore();
    }
  });

  it('marks unreadable images as skipped without failing the run', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const createMessage = vi.fn();
      const client = { createMessage } as unknown as LLMClient;
      const ctx = makeContext({
        files: {},
        statSizes: { 'gone.png': 4 },
      });

      const result = await analyzeEmbeddedImages(ctx, '![[gone.png]]', 'sources/note.md', client);
      expect(result.report.skipped).toEqual([{ path: 'gone.png', reason: 'missing' }]);
      expect(result.report.evidence[0].status).toBe('skipped');
      expect(result.report.packages).toBe(0);
      expect(createMessage).not.toHaveBeenCalled();
    } finally {
      warnSpy.mockRestore();
    }
  });
});
