// #1098 / #1083 — deleting a content-addressed asset folder must not strand the page.
//
// The vault is where image bytes live; the cache deliberately stores only `assetKey` (bytes would
// double the disk cost and blow the single-entry cap). So a cache hit cannot prove the files exist —
// it derives the folder and probes.
//
// The first version of that probe answered "rewrite only what exists" and stopped there. Reported
// from a real E2E run: the user deleted `wiki/assets/<hash>/`, re-ingested the same PDF, and every
// reference stayed as `images/2366xxxxx.jpg` — a page pointing at files that are not there, forever,
// because the hit path never asked the converter again. Deleting a *derived* artefact is recoverable
// (the source PDF is intact and MinerU still holds the archive), and treating it as unrecoverable was
// a caching decision made in the conversion layer where it does not belong.
//
// The fix: a hit whose referenced images are all absent is not a hit, it is a **missing asset set** —
// invalidate and convert once. One retry, not a loop: if the fresh conversion still carries nothing,
// the page keeps the converter's own references and says so.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TFile } from 'obsidian';
import { createWikiEngineHarness } from '../__support__/wiki-engine-harness';

const { mockedConvert } = vi.hoisted(() => ({ mockedConvert: vi.fn() }));

vi.mock('../../wiki/pdf-converter', async () => {
  const actual = await vi.importActual<typeof import('../../wiki/pdf-converter')>(
    '../../wiki/pdf-converter',
  );
  return { ...actual, convertPdfToMarkdown: mockedConvert };
});

function pdfFile(path: string): TFile {
  const name = path.split('/').pop() ?? path;
  return {
    path,
    name,
    basename: name.replace(/\.pdf$/, ''),
    extension: 'pdf',
    stat: { size: 1024 },
  } as unknown as TFile;
}

const EXTRACTION = JSON.stringify({
  source_title: 'P', summary: 's', entities: [], concepts: [], related_pages: [],
});

const ASSET = {
  archivePath: 'result/images/h1.jpg',
  markdownTarget: 'images/h1.jpg',
  bytes: new Uint8Array([4, 5]),
};

const HIT = {
  markdown: '# Paper\n\n![](images/h1.jpg)\n',
  metadata: { convertedAt: '2026-12-07T00:00:00Z', converter: 'mineru/vlm' },
  assetKey: 'abcd1234',
};

function secret(h: ReturnType<typeof createWikiEngineHarness>) {
  Object.assign(h.engine['app'], { secretStorage: { getSecret: () => 'secret-token' } });
}

describe('#1083 — a hit whose images are gone converts again', () => {
  beforeEach(() => {
    mockedConvert.mockReset();
  });

  it('converts a second time instead of keeping a reference to a deleted file', async () => {
    // First call: a hit, and the folder the user deleted. Second: the recovery conversion.
    mockedConvert.mockResolvedValueOnce(HIT).mockResolvedValueOnce({
      markdown: '# Paper\n\n![](images/h1.jpg)\n',
      metadata: HIT.metadata,
      assetKey: 'abcd1234',
      assets: [ASSET],
    });
    const h = createWikiEngineHarness({ llmResponses: [EXTRACTION] });
    secret(h);
    (h.app.vault as unknown as Record<string, unknown>).createBinary = async () => {};
    (h.app.vault as unknown as Record<string, unknown>).createFolder = async () => {};
    // Nothing under the derived folder — the user removed `<hash>/`, `wiki/assets/` is intact.
    (h.app.vault as unknown as Record<string, unknown>).getAbstractFileByPath = () => null;

    await h.engine.ingestSource(pdfFile('sources/paper.pdf'));

    expect(mockedConvert).toHaveBeenCalledTimes(2);
    const prompts = h.llmRequests.map(r => JSON.stringify(r)).join('\n');
    expect(prompts).toContain('wiki/assets/');
    expect(prompts).not.toContain('![](images/h1.jpg)');
  });

  it('does not convert again when every referenced image is present', async () => {
    // The ordinary second ingest. A hit plus files on disk is the common path and must stay one call.
    mockedConvert.mockResolvedValueOnce(HIT);
    const h = createWikiEngineHarness({ llmResponses: [EXTRACTION] });
    secret(h);
    (h.app.vault as unknown as Record<string, unknown>).getAbstractFileByPath = (path: string) =>
      typeof path === 'string' && path.endsWith('/h1.jpg') ? { path } : null;

    await h.engine.ingestSource(pdfFile('sources/paper.pdf'));

    expect(mockedConvert).toHaveBeenCalledTimes(1);
  });

  it('keeps the original references and warns when the recovery conversion carries nothing', async () => {
    // MinerU really did return no images this time. Retrying forever would pay an upload per ingest,
    // so the second answer is final: keep the converter's references and name the problem in the log.
    mockedConvert
      .mockResolvedValueOnce(HIT)
      .mockResolvedValueOnce({ markdown: HIT.markdown, metadata: HIT.metadata, assetKey: 'abcd1234' });
    const h = createWikiEngineHarness({ llmResponses: [EXTRACTION] });
    secret(h);
    (h.app.vault as unknown as Record<string, unknown>).getAbstractFileByPath = () => null;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    await h.engine.ingestSource(pdfFile('sources/paper.pdf'));

    expect(mockedConvert).toHaveBeenCalledTimes(2);
    expect(warn.mock.calls.map(c => String(c[0])).join('\n')).toContain('could not be recovered');
    warn.mockRestore();
    // The page must still exist and still carry the converter's own reference, not a dangling rewrite.
    const sidecar = h.files.get('sources/paper.pdf.md') ?? '';
    expect(h.files.size).toBeGreaterThan(0);
    expect(sidecar === '' || sidecar.includes('h1.jpg')).toBe(true);
  });

  it('does not recover when the document references no images at all', async () => {
    mockedConvert.mockResolvedValueOnce({
      markdown: '# Paper\n\nNo figures.\n',
      metadata: HIT.metadata,
      assetKey: 'abcd1234',
    });
    const h = createWikiEngineHarness({ llmResponses: [EXTRACTION] });
    secret(h);
    // Every path resolves, so "the folder is empty" cannot be what decides this: the *markdown*
    // references no image, and that is the only reason to skip the recovery conversion.
    (h.app.vault as unknown as Record<string, unknown>).getAbstractFileByPath = (path: string) =>
      typeof path === 'string' ? { path } : null;

    await h.engine.ingestSource(pdfFile('sources/paper.pdf'));

    // Without the reference check, "no targets present" would read as "assets lost" and convert
    // every text-only PDF twice — a second MinerU upload for a document that never had images.
    expect(mockedConvert).toHaveBeenCalledTimes(1);
  });
});

describe('#1083 — the converter honours `forceReconvert`', () => {
  // The engine can only ask: the cache key is derived *inside* the converter, so this flag is the
  // whole contract between them. A converter that ignores it makes the engine convert twice and
  // still receive the same stale entry — the reported symptom, unchanged.
  //
  // Asserted on `cache.get` rather than on the outcome: with no network in the runner a conversion
  // that does run rejects for its own reasons, and that rejection would mask a skipped read.
  it('skips the cache read only when asked to convert again', async () => {
    const { convertPdfWithMineru } = await import('../../platform/mineru-converter');
    const pdfCache = await import('../../core/pdf-cache');

    const run = async (forceReconvert: boolean) => {
      const cache = { get: vi.fn(async () => null), set: vi.fn(async () => {}) };
      const spy = vi.spyOn(pdfCache, 'createPdfCache').mockReturnValue(cache as never);
      try {
        await convertPdfWithMineru({
          // The converter reads the file and hashes it before touching the cache, so these two are
          // load-bearing: without them the function throws above the line under test.
          app: {
            vault: { adapter: { readBinary: async () => new Uint8Array([1, 2, 3]).buffer } },
          } as never,
          settings: { provider: 'p', apiKey: 'k', model: 'm', markdownConversionBackend: 'mineru' },
          mineruApiToken: 'token',
          pdfFile: pdfFile('sources/paper.pdf'),
          llmClient: {} as never,
          resolveModelForTask: () => 'm',
          forceReconvert,
          subtle: globalThis.crypto.subtle,
        } as never).catch(() => undefined);
      } finally {
        spy.mockRestore();
      }
      return cache.get;
    };

    // Both directions in one test, so neither can pass by the other's absence.
    expect(await run(true)).not.toHaveBeenCalled();
    expect(await run(false)).toHaveBeenCalledTimes(1);
  });
});
