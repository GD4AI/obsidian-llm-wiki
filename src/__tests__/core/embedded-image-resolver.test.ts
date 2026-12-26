import { describe, expect, it } from 'vitest';
import { discoverEmbeddedImages, packageEmbeddedImages, readEmbeddedImagePart } from '../../core/embedded-image-resolver';

describe('embedded image resolver', () => {
  it('discovers Obsidian and Markdown embeds in document order without a note-wide count limit', async () => {
    const result = await discoverEmbeddedImages({
      markdown: Array.from({ length: 11 }, (_, index) => `![[assets/${index}.png]]`).join('\n'),
      sourcePath: 'notes/source.md',
      resolveLink: target => target,
      stat: async () => ({ size: 1 }),
    });
    expect(result.candidates).toHaveLength(11);
    expect(result.candidates.map(image => image.index)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });

  it('captures the nearest non-empty Markdown paragraphs around an embed', async () => {
    const result = await discoverEmbeddedImages({
      markdown: 'Before caption.\n\n![[assets/chart.png]]\n\nAfter caption.',
      sourcePath: 'notes/source.md',
      resolveLink: target => target,
      stat: async () => ({ size: 1 }),
    });
    expect(result.candidates[0]).toMatchObject({
      contextBefore: 'Before caption.',
      contextAfter: 'After caption.',
    });
  });

  it('skips standalone author handles and removes trailing handles from nearby context', async () => {
    const result = await discoverEmbeddedImages({
      markdown: 'Useful preceding caption.\n\n@only_author\n\n![[assets/chart.png]]\n\nUseful following caption @next_author',
      sourcePath: 'notes/source.md',
      resolveLink: target => target,
      stat: async () => ({ size: 1 }),
    });
    expect(result.candidates[0]).toMatchObject({
      contextBefore: 'Useful preceding caption.',
      contextAfter: 'Useful following caption',
    });
  });

  it('preserves ordinary text containing an at sign', async () => {
    const result = await discoverEmbeddedImages({
      markdown: 'Contact person@example.com\n\n![[assets/chart.png]]',
      sourcePath: 'notes/source.md',
      resolveLink: target => target,
      stat: async () => ({ size: 1 }),
    });
    expect(result.candidates[0].contextBefore).toBe('Contact person@example.com');
  });

  it('clips a long neighboring paragraph to the context limit', async () => {
    const before = 'a'.repeat(600);
    const result = await discoverEmbeddedImages({
      markdown: `${before}\n\n![chart](assets/chart.png)`,
      sourcePath: 'notes/source.md',
      resolveLink: target => target,
      stat: async () => ({ size: 1 }),
    });
    expect(result.candidates[0].contextBefore).toHaveLength(500);
  });

  it('skips remote, missing, unsupported, duplicate, and oversized embeds', async () => {
    const result = await discoverEmbeddedImages({
      markdown: '![[ok.webp]] ![[ok.webp]] ![[missing.png]] ![](https://example.com/a.png) ![[large.bmp]] ![[note.pdf]]',
      sourcePath: 'notes/source.md',
      maxBytes: 3,
      resolveLink: target => ({ 'ok.webp': 'ok.webp', 'large.bmp': 'large.bmp', 'note.pdf': 'note.pdf' })[target] ?? null,
      stat: async path => ({ size: path === 'large.bmp' ? 4 : 1 }),
    });
    expect(result.candidates).toHaveLength(1);
    expect(result.skipped.map(item => item.reason)).toEqual(['duplicate', 'missing', 'remote', 'oversized', 'unsupported']);
  });

  it('packages images at the 1.34x base64 wire-byte boundary while preserving order (#1229)', () => {
    const images = [1, 2, 3].map(index => ({ index, path: `${index}.png`, mediaType: 'image/png' as const, byteLength: 10, sourceOffset: index, contextBefore: '', contextAfter: '' }));
    // ceil(10 * 1.34) = 14 wire bytes each: 2 images = 28 <= 28, 3 = 42 > 28.
    expect(packageEmbeddedImages(images, 28).map(group => group.map(image => image.index))).toEqual([[1, 2], [3]]);
    expect(packageEmbeddedImages(images, 20).map(group => group.map(image => image.index))).toEqual([[1], [2], [3]]);
  });

  it('splits packages at eight images without imposing a note-wide limit', () => {
    const images = Array.from({ length: 17 }, (_, offset) => ({
      index: offset + 1, path: `${offset + 1}.png`, mediaType: 'image/png' as const, byteLength: 1,
      sourceOffset: offset, contextBefore: '', contextAfter: '',
    }));
    expect(packageEmbeddedImages(images).map(group => group.map(image => image.index))).toEqual([
      [1, 2, 3, 4, 5, 6, 7, 8], [9, 10, 11, 12, 13, 14, 15, 16], [17],
    ]);
  });

  it('encodes regular images and converts GIFs to a first-frame PNG', async () => {
    const png = await readEmbeddedImagePart({ index: 1, path: 'a.png', mediaType: 'image/png', byteLength: 4, sourceOffset: 0, contextBefore: '', contextAfter: '' }, { readBinary: async () => new Uint8Array([0, 1, 2, 3]) });
    const gif = await readEmbeddedImagePart({ index: 2, path: 'a.gif', mediaType: 'image/gif', byteLength: 4, sourceOffset: 0, contextBefore: '', contextAfter: '' }, { readBinary: async () => new Uint8Array([4]), gifFirstFrame: async () => new Uint8Array([5]) });
    expect(png).toEqual({ type: 'image', image: 'AAECAw==', mediaType: 'image/png' });
    expect(gif).toEqual({ type: 'image', image: 'BQ==', mediaType: 'image/png' });
  });
});
