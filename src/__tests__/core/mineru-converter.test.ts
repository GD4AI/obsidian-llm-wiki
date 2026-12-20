import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { zipSync } from 'fflate';

const requestUrlMock = vi.hoisted(() => vi.fn());
const cacheStore = vi.hoisted(() => new Map<string, { markdown: string; metadata: { convertedAt: string; converter: string } }>());

vi.mock('obsidian', () => ({ requestUrl: requestUrlMock }));

vi.mock('../../core/pdf-cache', async () => {
  const actual = await vi.importActual<typeof import('../../core/pdf-cache')>('../../core/pdf-cache');
  return {
    ...actual,
    sha256Bytes: vi.fn(async () => 'source-hash'),
    hashCacheKey: vi.fn(async (key: string) => key),
    createPdfCache: () => ({
      get: async (key: string) => cacheStore.get(key) ?? null,
      set: async (key: string, value: { markdown: string; metadata: { convertedAt: string; converter: string } }) => {
        cacheStore.set(key, value);
      },
    }),
  };
});

import { convertPdfToMarkdown } from '../../wiki/pdf-converter';
import { MineruPdfError, convertPdfWithMineru, extractMineruArchive, extractMineruMarkdown } from '../../platform/mineru-converter';
import { CONVERSION_ASSET_MAX_BYTES, CONVERSION_ASSET_MAX_COUNT, CONVERSION_ASSET_TOTAL_MAX_BYTES } from '../../constants';

function context(overrides: Record<string, unknown> = {}) {
  return {
    app: { vault: { adapter: { readBinary: vi.fn(async () => new Uint8Array([1, 2, 3])) } } } as never,
    settings: { provider: 'anthropic', apiKey: '', model: '', markdownConversionBackend: 'mineru' as const },
    mineruApiToken: 'token',
    pdfFile: { path: 'paper.pdf', name: 'paper.pdf' } as never,
    llmClient: { createMessage: vi.fn() },
    resolveModelForTask: vi.fn(),
    subtle: {} as SubtleCrypto,
    ...overrides,
  };
}

function mockLeaseAndUpload(): void {
  requestUrlMock
    .mockResolvedValueOnce({ status: 200, json: { code: 0, data: { batch_id: 'task-1', file_urls: ['https://upload.example'] } } })
    .mockResolvedValueOnce({ status: 200, json: {} });
}

describe('extractMineruMarkdown', () => {
  beforeEach(() => {
    requestUrlMock.mockReset();
    cacheStore.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('extracts the single full.md document from a MinerU result', () => {
    const archive = zipSync({
      'result/full.md': new TextEncoder().encode('# Parsed PDF\n'),
      'result/unused.png': new Uint8Array([1, 2, 3]),
    });

    expect(extractMineruMarkdown(archive)).toBe('# Parsed PDF\n');
  });

  it('rejects archives without exactly one full.md document', () => {
    expect(() => extractMineruMarkdown(zipSync({ 'result/page.md': new Uint8Array() })))
      .toThrow(/exactly one full\.md/);
  });

  it('rejects archives with duplicate full.md documents', () => {
    const archive = zipSync({
      'first/full.md': new Uint8Array(),
      'second/full.md': new Uint8Array(10 * 1024 * 1024 + 1),
    });

    expect(() => extractMineruMarkdown(archive)).toThrow(/exactly one full\.md/);
  });

  it('rejects invalid UTF-8 in full.md', () => {
    const archive = zipSync({ 'result/full.md': new Uint8Array([0xff]) });

    expect(() => extractMineruMarkdown(archive)).toThrow(/valid UTF-8/);
  });

  it('rejects full.md larger than the cache single-entry limit', () => {
    const archive = zipSync({
      'result/full.md': new Uint8Array(10 * 1024 * 1024 + 1),
    });

    expect(() => extractMineruMarkdown(archive)).toThrow(/full\.md exceeds/);
  });

  it('rejects archives with too many entries without extracting them', () => {
    const files: Record<string, Uint8Array> = {};
    for (let i = 0; i <= 10_000; i++) files[`result/${i}.txt`] = new Uint8Array();

    expect(() => extractMineruMarkdown(zipSync(files))).toThrow(/too many files/);
  });

  it('dispatches through the public converter with VLM and never invokes the LLM', async () => {
    const pdfBuffer = new Uint8Array([1, 2, 3]).buffer;
    const archive = zipSync({ 'result/full.md': new TextEncoder().encode('# From MinerU') });
    requestUrlMock
      .mockResolvedValueOnce({ status: 200, json: { code: 0, data: { batch_id: 'task-1', file_urls: ['https://upload.example'] } } })
      .mockResolvedValueOnce({ status: 200, json: {} })
      .mockResolvedValueOnce({ status: 200, json: { code: 0, data: { extract_result: [{ state: 'done', full_zip_url: 'https://download.example' }] } } })
      .mockResolvedValueOnce({ status: 200, arrayBuffer: archive.buffer });

    const phases = vi.fn();
    const ctx = context({
      app: { vault: { adapter: { readBinary: vi.fn(async () => pdfBuffer) } } },
      onMineruPhase: phases,
    });
    const result = await convertPdfToMarkdown(ctx);

    expect(result.markdown).toBe('# From MinerU');
    expect(ctx.llmClient.createMessage).not.toHaveBeenCalled();
    expect(requestUrlMock).toHaveBeenCalledTimes(4);
    expect(requestUrlMock.mock.calls[0][0]).toMatchObject({ method: 'POST' });
    const createRequest = requestUrlMock.mock.calls[0]?.[0] as { body: string };
    const createBody = JSON.parse(createRequest.body) as { model_version?: unknown };
    expect(createBody.model_version).toBe('vlm');
    const uploadRequest = requestUrlMock.mock.calls[1]?.[0] as { method?: string; body?: unknown };
    expect(uploadRequest.method).toBe('PUT');
    expect(uploadRequest.body).toBe(pdfBuffer);
    expect((phases.mock.calls as Array<[string]>).map(([phase]) => phase)).toEqual(['uploading', 'waiting', 'downloading']);
    // #1083: the cache key gained `:assets:v1`. Entries written before the asset
    // stage carry a markdown that references images the cache never held, so
    // serving one would reproduce the reported symptom exactly.
    expect([...cacheStore.keys()]).toEqual(['source-hash:mineru:vlm:assets:v1']);
  });

  it('returns a cache hit without making network or LLM requests', async () => {
    cacheStore.set('source-hash:mineru:vlm:assets:v1', {
      markdown: '# Cached',
      metadata: { convertedAt: '2026-08-03T00:00:00Z', converter: 'mineru/vlm' },
    });
    const ctx = context();

    const result = await convertPdfWithMineru(ctx);

    expect(result.markdown).toBe('# Cached');
    expect(requestUrlMock).not.toHaveBeenCalled();
    expect(ctx.llmClient.createMessage).not.toHaveBeenCalled();
  });

  it('rejects an oversized PDF before reading it into memory', async () => {
    const readBinary = vi.fn();
    const ctx = context({
      app: { vault: { adapter: { readBinary } } },
      pdfFile: { path: 'large.pdf', name: 'large.pdf', stat: { size: 200 * 1024 * 1024 + 1 } },
    });

    await expect(convertPdfWithMineru(ctx)).rejects.toThrow(/up to 200 MB/);
    expect(readBinary).not.toHaveBeenCalled();
  });

  it('rejects non-HTTPS upload URLs before sending the PDF', async () => {
    requestUrlMock.mockResolvedValueOnce({
      status: 200,
      json: { code: 0, data: { batch_id: 'task-1', file_urls: ['http://upload.example'] } },
    });

    await expect(convertPdfWithMineru(context())).rejects.toThrow(/HTTPS/);
    expect(requestUrlMock).toHaveBeenCalledTimes(1);
  });

  it('surfaces MinerU authentication failures', async () => {
    requestUrlMock.mockResolvedValueOnce({ status: 401, json: {} });

    await expect(convertPdfWithMineru(context())).rejects.toThrow(/HTTP 401/);
  });

  it('codes a 401 as an authentication failure, so the caller can say why', async () => {
    // MinerU tokens are issued with an expiry (about 90 days). A 401 is by far the
    // most likely shape of "it worked last month", and the raw status alone does
    // not tell the user to renew it.
    requestUrlMock.mockResolvedValueOnce({ status: 401, json: {} });

    const error = await convertPdfWithMineru(context()).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(MineruPdfError);
    expect((error as MineruPdfError).code).toBe('auth');
    expect((error as Error).message).toMatch(/expired/i);
    expect((error as Error).message).toMatch(/90/);
  });

  it('codes a 403 the same way, because a revoked token answers with it', async () => {
    requestUrlMock.mockResolvedValueOnce({ status: 403, json: {} });

    const error = await convertPdfWithMineru(context()).catch((e: unknown) => e);
    expect((error as MineruPdfError).code).toBe('auth');
  });

  it('leaves a 500 uncoded, so it is still a runtime failure', async () => {
    requestUrlMock.mockResolvedValueOnce({ status: 500, json: {} });

    const error = await convertPdfWithMineru(context()).catch((e: unknown) => e);
    expect((error as MineruPdfError).code).toBeUndefined();
  });

  it('surfaces a failed MinerU conversion task', async () => {
    mockLeaseAndUpload();
    requestUrlMock.mockResolvedValueOnce({
      status: 200,
      json: { code: 0, data: { extract_result: [{ state: 'failed', err_msg: 'quota exceeded' }] } },
    });

    await expect(convertPdfWithMineru(context())).rejects.toThrow(/quota exceeded/);
  });

  it('codes a server-side page-limit failure for localized display', async () => {
    mockLeaseAndUpload();
    requestUrlMock.mockResolvedValueOnce({
      status: 200,
      json: {
        code: 0,
        data: {
          extract_result: [{
            state: 'failed',
            err_msg: 'number of pages exceeds limit (200 pages), please split the file and try again',
          }],
        },
      },
    });

    const error = await convertPdfWithMineru(context()).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(MineruPdfError);
    expect((error as MineruPdfError).code).toBe('page-limit');
  });

  it('leaves unknown server-side failures uncoded (raw pass-through)', async () => {
    mockLeaseAndUpload();
    requestUrlMock.mockResolvedValueOnce({
      status: 200,
      json: { code: 0, data: { extract_result: [{ state: 'failed', err_msg: 'quota exceeded' }] } },
    });

    const error = await convertPdfWithMineru(context()).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(MineruPdfError);
    expect((error as MineruPdfError).code).toBeUndefined();
  });

  it('codes the client-side size rejection for localized display', async () => {
    const ctx = context({
      pdfFile: { path: 'large.pdf', name: 'large.pdf', stat: { size: 200 * 1024 * 1024 + 1 } },
    });

    const error = await convertPdfWithMineru(ctx).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(MineruPdfError);
    expect((error as MineruPdfError).code).toBe('size-limit');
  });

  it('fails fast on an unknown MinerU task state', async () => {
    mockLeaseAndUpload();
    requestUrlMock.mockResolvedValueOnce({
      status: 200,
      json: { code: 0, data: { extract_result: [{ state: 'mystery' }] } },
    });

    await expect(convertPdfWithMineru(context())).rejects.toThrow(/invalid task status/);
    expect(requestUrlMock).toHaveBeenCalledTimes(3);
  });

  it('rejects unsafe result URLs before downloading', async () => {
    mockLeaseAndUpload();
    requestUrlMock.mockResolvedValueOnce({
      status: 200,
      json: { code: 0, data: { extract_result: [{ state: 'done', full_zip_url: 'https://127.0.0.1/result.zip' }] } },
    });

    await expect(convertPdfWithMineru(context())).rejects.toThrow(/safe HTTPS/);
    expect(requestUrlMock).toHaveBeenCalledTimes(3);
  });

  it('rejects reserved IPv4 and IPv6 literal result hosts before downloading', async () => {
    const hosts = [
      ['0', '0', '0', '0'].join('.'),
      ['100', '64', '0', '1'].join('.'),
      '[::1]',
      `[::ffff:${['127', '0', '0', '1'].join('.')}]`,
      '[fe80::1]',
      '[fd00::1]',
    ];
    for (const host of hosts) {
      requestUrlMock.mockReset();
      mockLeaseAndUpload();
      requestUrlMock.mockResolvedValueOnce({
        status: 200,
        json: { code: 0, data: { extract_result: [{ state: 'done', full_zip_url: `https://${host}/result.zip` }] } },
      });

      await expect(convertPdfWithMineru(context())).rejects.toThrow(/safe HTTPS/);
      expect(requestUrlMock).toHaveBeenCalledTimes(3);
    }
  });

  it('wraps malformed JSON responses from MinerU in MineruPdfError', async () => {
    requestUrlMock.mockResolvedValueOnce({
      status: 200,
      get json() {
        throw new SyntaxError('Unexpected token');
      },
    });

    await expect(convertPdfWithMineru(context())).rejects.toThrow(MineruPdfError);
  });

  it('returns promptly with AbortError when a request is still pending', async () => {
    const controller = new AbortController();
    requestUrlMock.mockReturnValueOnce(new Promise(() => undefined));
    const conversion = convertPdfWithMineru(context({ abortSignal: controller.signal }));
    await vi.waitFor(() => expect(requestUrlMock).toHaveBeenCalledTimes(1));

    controller.abort();
    const result: unknown = await Promise.race([
      conversion.then<unknown, unknown>(() => 'resolved', (error: unknown) => error),
      new Promise(resolve => window.setTimeout(() => resolve('still-pending'), 50)),
    ]);

    expect(result).toMatchObject({ name: 'AbortError' });
  });

  it('times out while a MinerU request remains pending', async () => {
    vi.useFakeTimers();
    requestUrlMock.mockReturnValueOnce(new Promise(() => undefined));
    const conversion = convertPdfWithMineru(context());
    for (let i = 0; i < 5; i++) await Promise.resolve();
    expect(requestUrlMock).toHaveBeenCalledTimes(1);
    const rejection = expect(conversion).rejects.toThrow(/timed out after 30 minutes/);

    await vi.advanceTimersByTimeAsync(30 * 60 * 1000);

    await rejection;
  });
});

/**
 * Issue #1083 stage 1 — the archive filter used to keep `full.md` alone.
 *
 * The user's report was 30 images discovered, 0 sent, 0 analysed, all `missing`.
 * The markdown referenced `images/<hash>.jpg` and the archive held those files, but
 * the filter dropped every one of them, so nothing existed for the reference to
 * resolve to.
 */
describe('extractMineruArchive — images', () => {
  const encoder = new TextEncoder();

  function archive(files: Record<string, Uint8Array | string>): Uint8Array {
    const zipped: Record<string, Uint8Array> = {};
    for (const [path, value] of Object.entries(files)) {
      zipped[path] = typeof value === 'string' ? encoder.encode(value) : value;
    }
    return zipSync(zipped);
  }

  it('carries the images the markdown references, with their archive path', () => {
    const zip = archive({
      'result/full.md': '# Paper\n\n![](images/abc.jpg)\n',
      'result/images/abc.jpg': new Uint8Array([1, 2, 3]),
    });
    const extracted = extractMineruArchive(zip);
    expect(extracted.assets).toHaveLength(1);
    expect(extracted.assets[0].archivePath).toBe('result/images/abc.jpg');
    // The rewrite target must be the string the markdown actually contains, which is
    // relative to `full.md` — so the `result/` prefix is stripped, not kept.
    expect(extracted.assets[0].markdownTarget).toBe('images/abc.jpg');
    expect(extracted.assetsDropped).toHaveLength(0);
  });

  it('does not carry an image the markdown never uses', () => {
    const zip = archive({
      'result/full.md': '# Paper with no images\n',
      'result/images/unused.jpg': new Uint8Array([1]),
    });
    const extracted = extractMineruArchive(zip);
    expect(extracted.assets).toHaveLength(0);
    // Not counted as dropped either: the user was not expecting it, so reporting
    // it as a loss would be a false negative in the report.
    expect(extracted.assetsDropped).toHaveLength(0);
  });

  it('drops an over-large image with a reason rather than carrying it', () => {
    const huge = new Uint8Array(CONVERSION_ASSET_MAX_BYTES + 1);
    const zip = archive({
      'result/full.md': '![](images/huge.png)',
      'result/images/huge.png': huge,
    });
    const extracted = extractMineruArchive(zip);
    expect(extracted.assets).toHaveLength(0);
    expect(extracted.assetsDropped).toEqual([
      { archivePath: 'result/images/huge.png', reason: 'per-image-size' },
    ]);
  });

  it('stops at the count ceiling and says so per image', () => {
    const files: Record<string, Uint8Array | string> = {};
    let markdown = '';
    for (let i = 0; i < CONVERSION_ASSET_MAX_COUNT + 3; i++) {
      files[`result/images/i${i}.jpg`] = new Uint8Array([i % 256]);
      markdown += `![](images/i${i}.jpg)\n`;
    }
    files['result/full.md'] = markdown;
    const extracted = extractMineruArchive(archive(files));
    expect(extracted.assets).toHaveLength(CONVERSION_ASSET_MAX_COUNT);
    expect(extracted.assetsDropped).toHaveLength(3);
    expect(extracted.assetsDropped.every(d => d.reason === 'count-limit')).toBe(true);
  });

  it('stops at the document ceiling, with the per-image ceiling untouched', () => {
    // The two ceilings have to be tested separately or one hides the other. Each
    // image here is comfortably under the per-image cap, so `per-image-size` cannot
    // fire; only the running total can stop the carry.
    const each = 4 * 1024 * 1024;
    expect(each).toBeLessThan(CONVERSION_ASSET_MAX_BYTES);
    const perDocument = Math.ceil(CONVERSION_ASSET_TOTAL_MAX_BYTES / each) + 1;
    expect(perDocument).toBeLessThanOrEqual(CONVERSION_ASSET_MAX_COUNT);
    const files: Record<string, Uint8Array | string> = {};
    let markdown = '';
    for (let i = 0; i < perDocument; i++) {
      files[`result/images/d${i}.jpg`] = new Uint8Array(each);
      markdown += `![](images/d${i}.jpg)\n`;
    }
    files['result/full.md'] = markdown;
    const extracted = extractMineruArchive(archive(files));
    // The images that fit are carried, the rest are dropped for the document reason.
    expect(extracted.assets.length).toBeGreaterThan(0);
    expect(extracted.assets.length).toBeLessThan(perDocument);
    expect(extracted.assetsDropped).toHaveLength(perDocument - extracted.assets.length);
    expect(extracted.assetsDropped.every(d => d.reason === 'document-size')).toBe(true);
  });

  it('still returns the markdown when the archive carries no images at all', () => {
    const extracted = extractMineruArchive(archive({ 'result/full.md': '# Plain' }));
    expect(extracted.markdown).toBe('# Plain');
    expect(extracted.assets).toHaveLength(0);
    expect(extracted.assetsDropped).toHaveLength(0);
  });

  it('does not count unreferenced oversized or post-limit images in assetsDropped', () => {
    const files: Record<string, Uint8Array | string> = {
      'result/images/unused-huge.png': new Uint8Array(CONVERSION_ASSET_MAX_BYTES + 1),
    };
    let markdown = '';
    for (let i = 0; i < CONVERSION_ASSET_MAX_COUNT; i++) {
      files[`result/images/used-${i}.jpg`] = new Uint8Array([1]);
      markdown += `![](images/used-${i}.jpg)\n`;
    }
    files['result/images/unused-extra.jpg'] = new Uint8Array([2]);
    files['result/full.md'] = markdown;

    const extracted = extractMineruArchive(archive(files));
    expect(extracted.assets).toHaveLength(CONVERSION_ASSET_MAX_COUNT);
    expect(extracted.assetsDropped).toEqual([]);
  });

  it('skips inflating unreferenced and oversized images up front', () => {
    const payload = new Uint8Array(64).map((_, i) => i % 7);
    const oversized = new Uint8Array(CONVERSION_ASSET_MAX_BYTES + 1);
    const raw = zipSync({
      'result/full.md': encoder.encode('![](images/huge.png)'),
      'result/images/unused.png': [payload, { level: 6 }],
      'result/images/huge.png': [oversized, { level: 1 }],
    });
    const marker = encoder.encode('result/images/unused.png');
    const pos = raw.findIndex((_, i) => marker.every((b, j) => raw[i + j] === b));
    expect(pos).toBeGreaterThan(-1);
    raw[pos + marker.length] = raw[pos + marker.length] ^ 0xff;
    raw[pos + marker.length + 1] = raw[pos + marker.length + 1] ^ 0xff;

    const extracted = extractMineruArchive(raw);
    expect(extracted.assets).toEqual([]);
    expect(extracted.assetsDropped).toEqual([
      { archivePath: 'result/images/huge.png', reason: 'per-image-size' },
    ]);
  });
});
