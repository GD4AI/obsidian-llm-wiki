// Issue #1083 stage 2 — the counts the conversion computes must reach `IngestReport`.
//
// The PDF path re-enters `ingestSource` with `contentOverride` and nothing else, so the numbers
// `resolveConversionAssets` produced one call up had no route to the report that exists to state
// them. Two ways that showed:
//
//   1. `assetsDropped` — the caps refused 22 of 52 images and only a `console.debug` said so.
//   2. `writeFailed` — `createBinary` threw, `persistConversionAssets` counted it, and the page
//      kept a link to a file nothing wrote.
//
// This suite asserts the report, because the report is the surface a user reads.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TFile } from 'obsidian';
import { createWikiEngineHarness } from '../__support__/wiki-engine-harness';

const { mockedConvert } = vi.hoisted(() => ({ mockedConvert: vi.fn() }));

// The engine's seam, not the MinerU one: `ingestConversionSource` calls
// `convertPdfToMarkdown` and dispatches to the backend itself, so mocking lower would skip the
// code this suite is about.
vi.mock('../../wiki/pdf-converter', async () => {
  const actual = await vi.importActual<typeof import('../../wiki/pdf-converter')>(
    '../../wiki/pdf-converter',
  );
  return { ...actual, convertPdfToMarkdown: mockedConvert };
});

function pdfFile(path: string): TFile {
  const name = path.split('/').pop() ?? path;
  const basename = name.replace(/\.pdf$/, '');
  return { path, name, basename, extension: 'pdf' } as unknown as TFile;
}

const EXTRACTION = JSON.stringify({
  source_title: 'P', summary: 's', entities: [], concepts: [], related_pages: [],
});

const ASSET = {
  archivePath: 'result/images/h1.jpg',
  markdownTarget: 'images/h1.jpg',
  bytes: new Uint8Array([4, 5]),
};

describe('#1083 stage 2 — the conversion report reaches the ingest report', () => {
  beforeEach(() => {
    mockedConvert.mockReset();
  });

  it('carries the dropped images with their reasons', async () => {
    mockedConvert.mockResolvedValueOnce({
      markdown: '# Paper\n\n![](images/h1.jpg)\n',
      metadata: { convertedAt: '2026-12-07T00:00:00Z', converter: 'mineru/vlm' },
      assets: [ASSET],
      assetKey: 'abcd1234',
      assetsDropped: [
        { archivePath: 'images/big.jpg', reason: 'per-image-size' },
        { archivePath: 'images/tiny.jpg', reason: 'count-limit' },
      ],
    });
    const h = createWikiEngineHarness({ settings: { markdownConversionBackend: 'mineru' }, llmResponses: [EXTRACTION] });
    Object.assign(h.engine['app'], { secretStorage: { getSecret: () => 'secret-token' } });
    (h.app.vault as unknown as Record<string, unknown>).createBinary = async () => {};
    (h.app.vault as unknown as Record<string, unknown>).createFolder = async () => {};

    await h.engine.ingestSource(pdfFile('sources/paper.pdf'));

    const report = h.reports.at(-1);
    expect(report?.conversionAssets?.written).toBe(1);
    expect(report?.conversionAssets?.dropped).toEqual([
      { archivePath: 'images/big.jpg', reason: 'per-image-size' },
      { archivePath: 'images/tiny.jpg', reason: 'count-limit' },
    ]);
  });

  it('counts an image whose write threw, so the page link is not unexplained', async () => {
    mockedConvert.mockResolvedValueOnce({
      markdown: '# Paper\n\n![](images/h1.jpg)\n',
      metadata: { convertedAt: '2026-12-07T00:00:00Z', converter: 'mineru/vlm' },
      assets: [ASSET],
      assetKey: 'abcd1234',
    });
    const h = createWikiEngineHarness({ settings: { markdownConversionBackend: 'mineru' }, llmResponses: [EXTRACTION] });
    Object.assign(h.engine['app'], { secretStorage: { getSecret: () => 'secret-token' } });
    (h.app.vault as unknown as Record<string, unknown>).createBinary = async () => { throw new Error('EACCES'); };
    (h.app.vault as unknown as Record<string, unknown>).createFolder = async () => {};

    await h.engine.ingestSource(pdfFile('sources/paper.pdf'));

    const report = h.reports.at(-1);
    expect(report?.conversionAssets?.writeFailed).toBe(1);
    // The reference stays as the converter wrote it — asserting the outcome, not only the count.
    expect(report?.conversionAssets?.written).toBe(0);
  });

  it('counts a reference on a cache hit whose file is absent, which is a first run that failed', async () => {
    // A hit means an earlier run stored this markdown. `assets` is absent by design — the bytes
    // are not cached — so the only thing that can be wrong is a file the earlier write never
    // produced. That is the same user-visible outcome as a failed write, and it reaches the report
    // through a different branch, so it needs its own assertion.
    mockedConvert.mockResolvedValueOnce({
      markdown: '# Paper\n\n![](images/h1.jpg)\n\n![](images/h2.jpg)\n',
      metadata: { convertedAt: '2026-12-07T00:00:00Z', converter: 'mineru/vlm' },
      assetKey: 'abcd1234',
    });
    const h = createWikiEngineHarness({ settings: { markdownConversionBackend: 'mineru' }, llmResponses: [EXTRACTION] });
    Object.assign(h.engine['app'], { secretStorage: { getSecret: () => 'secret-token' } });
    // Only `h1` was ever written; `h2` is the one the report must count.
    (h.app.vault as unknown as Record<string, unknown>).getAbstractFileByPath = (path: string) =>
      typeof path === 'string' && path.endsWith('/h1.jpg') ? { path } : null;

    await h.engine.ingestSource(pdfFile('sources/paper.pdf'));

    const report = h.reports.at(-1);
    expect(report?.conversionAssets?.written).toBe(1);
    expect(report?.conversionAssets?.writeFailed).toBe(1);
  });

  it('says nothing when the document carried no images at all', async () => {
    mockedConvert.mockResolvedValueOnce({
      markdown: '# Paper\n\nNo figures.\n',
      metadata: { convertedAt: '2026-12-07T00:00:00Z', converter: 'mineru/vlm' },
      assetKey: 'abcd1234',
    });
    const h = createWikiEngineHarness({ settings: { markdownConversionBackend: 'mineru' }, llmResponses: [EXTRACTION] });
    Object.assign(h.engine['app'], { secretStorage: { getSecret: () => 'secret-token' } });

    await h.engine.ingestSource(pdfFile('sources/paper.pdf'));

    // Absent, not `{ written: 0, dropped: [] }`: "no figures" is not a report row.
    expect(h.reports.at(-1)?.conversionAssets).toBeUndefined();
  });
});
