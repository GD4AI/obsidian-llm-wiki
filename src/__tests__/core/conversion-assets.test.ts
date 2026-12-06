// Issue #1083 stage 1 — the images a conversion carried have to reach the vault,
// and the markdown has to point at where they landed.
//
// The reported symptom was three numbers: 30 discovered, 0 sent, 0 analysed, with
// every image `missing`. Two things had to be wrong for that. The archive filter
// kept only `full.md`, and — the part no test caught — nothing ever wrote the image
// files, so the references in the markdown resolved to nothing. These tests cover
// the second half: what gets written, where, and what happens when a write fails.

import { describe, expect, it } from 'vitest';
import {
  assetFolderFor,
  markdownReferencesAsset,
  persistConversionAssets,
  rewriteAssetReferences,
} from '../../core/conversion-assets';
import type { ConversionAsset } from '../../core/pdf-conversion-types';

function asset(name: string, bytes = 8): ConversionAsset {
  // `markdownTarget` is the archive-relative path, because that is the string the
  // markdown carries — `images/<hash>.jpg`, not `<hash>.jpg`.
  return {
    archivePath: `images/${name}`,
    markdownTarget: `images/${name}`,
    bytes: new Uint8Array(bytes).fill(7),
  };
}

/** Records what was written, and can be told to fail a specific path. */
function io(failPaths: string[] = []) {
  const written: Array<{ path: string; size: number }> = [];
  const folders: string[] = [];
  return {
    written,
    folders,
    ctx: {
      writeBinary: async (path: string, bytes: Uint8Array) => {
        if (failPaths.includes(path)) throw new Error('write refused');
        written.push({ path, size: bytes.byteLength });
      },
      ensureFolder: async (path: string) => { folders.push(path); },
    },
  };
}

describe('assetFolderFor', () => {
  it('puts the images inside the wiki folder, under the source slug', () => {
    expect(assetFolderFor('wiki', 'paper-2024-a1b2c3')).toBe('wiki/assets/paper-2024-a1b2c3');
  });

  it('follows a renamed wiki folder', () => {
    expect(assetFolderFor('notes/wiki', 'paper')).toBe('notes/wiki/assets/paper');
  });
});

describe('rewriteAssetReferences', () => {
  it('rewrites the markdown form', () => {
    const out = rewriteAssetReferences(
      'Text\n\n![](images/a.jpg)\n',
      new Map([['images/a.jpg', 'wiki/assets/s/a.jpg']]),
    );
    expect(out).toContain('![](wiki/assets/s/a.jpg)');
    expect(out).not.toContain('images/a.jpg');
  });

  it('rewrites the Obsidian embed form, with and without a size hint', () => {
    const md = '![[images/a.jpg]]\n\n![[images/a.jpg|300]]\n';
    const out = rewriteAssetReferences(md, new Map([['images/a.jpg', 'wiki/assets/s/a.jpg']]));
    expect(out).toContain('![[wiki/assets/s/a.jpg]]');
    expect(out).toContain('![[wiki/assets/s/a.jpg|300]]');
  });

  it('leaves a reference it was not told about alone', () => {
    const md = '![](images/keep.jpg) ![](images/replace.jpg)';
    const out = rewriteAssetReferences(md, new Map([['images/replace.jpg', 'wiki/assets/s/replace.jpg']]));
    expect(out).toContain('![](images/keep.jpg)');
    expect(out).toContain('![](wiki/assets/s/replace.jpg)');
  });

  it('returns the input unchanged when there is nothing to rewrite', () => {
    const md = '![](images/a.jpg)';
    expect(rewriteAssetReferences(md, new Map())).toBe(md);
  });
});

describe('persistConversionAssets — the happy path', () => {
  it('writes each image into the source asset folder and rewrites the markdown', async () => {
    const recorder = io();
    const md = 'Opener\n\n![](images/a.jpg)\n\n![](images/b.jpg)\n';
    const result = await persistConversionAssets(
      md,
      [asset('a.jpg'), asset('b.jpg')],
      'wiki/assets/slug',
      recorder.ctx,
    );

    expect(result.written).toBe(2);
    expect(result.failed).toBe(0);
    expect(recorder.written.map(w => w.path)).toEqual([
      'wiki/assets/slug/a.jpg',
      'wiki/assets/slug/b.jpg',
    ]);
    expect(result.markdown).toContain('![](wiki/assets/slug/a.jpg)');
    expect(result.markdown).toContain('![](wiki/assets/slug/b.jpg)');
    expect(result.markdown).not.toContain('![](images/a.jpg)');
  });

  it('creates the folder once, not once per image', async () => {
    const recorder = io();
    await persistConversionAssets('', [asset('a.jpg'), asset('b.jpg'), asset('c.jpg')], 'wiki/assets/s', recorder.ctx);
    expect(recorder.folders).toEqual(['wiki/assets/s']);
  });

  it('does nothing at all when the conversion carried no images', async () => {
    const recorder = io();
    const result = await persistConversionAssets('![](images/a.jpg)', [], 'wiki/assets/s', recorder.ctx);
    expect(result.written).toBe(0);
    expect(result.markdown).toBe('![](images/a.jpg)');
    expect(recorder.written).toHaveLength(0);
    expect(recorder.folders).toHaveLength(0);
  });
});

describe('persistConversionAssets — a write that fails', () => {
  it('counts the failure, reports it, and leaves that reference alone', async () => {
    const recorder = io(['wiki/assets/s/b.jpg']);
    const md = '![](images/a.jpg) ![](images/b.jpg)';
    const result = await persistConversionAssets(
      md,
      [asset('a.jpg'), asset('b.jpg')],
      'wiki/assets/s',
      recorder.ctx,
    );

    expect(result.written).toBe(1);
    expect(result.failed).toBe(1);
    // The written one points at the vault; the failed one keeps the converter's
    // reference, so the page keeps a link and the report says what failed. A
    // rewrite here would turn a write failure into a silently dead link.
    expect(result.markdown).toContain('![](wiki/assets/s/a.jpg)');
    expect(result.markdown).toContain('![](images/b.jpg)');
  });

  it('does not throw when every write fails', async () => {
    const recorder = io(['wiki/assets/s/a.jpg', 'wiki/assets/s/b.jpg']);
    const result = await persistConversionAssets(
      '![](images/a.jpg)',
      [asset('a.jpg'), asset('b.jpg')],
      'wiki/assets/s',
      recorder.ctx,
    );
    expect(result.failed).toBe(2);
    expect(result.written).toBe(0);
  });

  it('falls back to a second folder when the source folder cannot be created', async () => {
    const written: string[] = [];
    const result = await persistConversionAssets(
      '![](images/a.jpg)',
      [asset('a.jpg')],
      'wiki/assets/deep/slug',
      {
        writeBinary: async path => { written.push(path); },
        ensureFolder: async path => {
          if (path === 'wiki/assets/deep/slug') throw new Error('cannot create nested folder');
        },
      },
      'wiki/assets',
    );
    // The image still lands somewhere a page can point at — the fallback beats
    // losing it because one mkdir refused.
    expect(result.written).toBe(1);
    expect(written).toEqual(['wiki/assets/a.jpg']);
  });
});

describe('markdownReferencesAsset', () => {
  it('is true when the markdown names the file', () => {
    expect(markdownReferencesAsset('![](images/abc123.jpg)', asset('abc123.jpg'))).toBe(true);
  });

  it('is false when the archive carried an image the document never uses', () => {
    expect(markdownReferencesAsset('no images here', asset('abc123.jpg'))).toBe(false);
  });
});
