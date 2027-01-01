import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const notices = vi.hoisted(() => [] as string[]);
const noticeDurations = vi.hoisted(() => [] as (number | undefined)[]);
const requestUrlMock = vi.hoisted(() => vi.fn());

vi.mock('obsidian', () => {
  class TFile {
    path: string;
    basename: string;
    stat = { mtime: Date.now(), size: 10, ctime: Date.now() };
    constructor(path = '') {
      this.path = path;
      this.basename = path.split('/').pop()?.replace(/\.md$/, '') ?? path;
    }
  }
  class Notice {
    constructor(msg: string, duration?: number) {
      notices.push(msg);
      noticeDurations.push(duration);
    }
  }
  return {
    App: class {},
    TFile,
    TAbstractFile: class {},
    Notice,
    Plugin: class {},
    Platform: { isMobile: false, isDesktop: true },
    requestUrl: requestUrlMock,
  };
});

import { TFile, type App } from 'obsidian';
import { DEFAULT_SETTINGS, type LLMWikiSettings } from '../../types';
import { AutoMaintainManager, isTransientOrConnectionFailure } from '../../schema/auto-maintain';
import { OpenAICompatSdkClient } from '../../llm-sdk/openai-compat-sdk-client';
import { obsidianFetchBridge } from '../../platform/obsidian-fetch-bridge';
import type { WikiEngine } from '../../wiki/wiki-engine';
import { OFF_PEAK_DEFERRED_CAP } from '../../core/schedule-window';

function makeFile(path: string): TFile {
  const f = new TFile();
  f.path = path;
  f.basename = path.split('/').pop()?.replace(/\.md$/, '') ?? path;
  return f;
}

function makeHarness(
  files: Record<string, TFile>,
  overrides: Partial<LLMWikiSettings> = {},
  ingestImpl?: (file: TFile) => Promise<void>,
) {
  const settings: LLMWikiSettings = {
    ...DEFAULT_SETTINGS,
    autoWatchSources: true,
    scheduleEnabled: true,
    allowedUtcWindows: '04:00-06:00, 10:00-22:00',
    ...overrides,
  };
  const saved: Array<Record<string, unknown>> = [];
  const ingested: string[] = [];
  const wikiEngine = {
    createBatchContext: () => ({}),
    ingestSource: vi.fn(async (file: TFile) => {
      if (ingestImpl) await ingestImpl(file);
      ingested.push(file.path);
    }),
    getExistingWikiPages: vi.fn(async () => []),
  } as unknown as WikiEngine;
  const app = {
    vault: {
      getAbstractFileByPath: (p: string) => files[p] ?? null,
      getMarkdownFiles: () => Object.values(files),
      configDir: '.obsidian',
    },
    metadataCache: {},
    workspace: { onLayoutReady: (cb: () => void) => cb() },
  } as unknown as App;
  const plugin = {
    registerEvent: vi.fn(),
    registerInterval: vi.fn((id: number) => id),
    saveData: vi.fn(async (data: Record<string, unknown>) => {
      saved.push(data);
    }),
    llmClient: {} as never,
  };
  const mgr = new AutoMaintainManager(app, settings, wikiEngine, plugin);
  return { mgr, settings, saved, ingested, wikiEngine, plugin };
}

beforeEach(() => {
  notices.length = 0;
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('AutoMaintainManager allowed-window scheduling (#295)', () => {
  it('defers files outside allowed UTC windows and drains them once inside', async () => {
    vi.setSystemTime(Date.parse('2026-12-23T02:00:00Z')); // outside allowed windows
    const a = makeFile('notes/a.md');
    const b = makeFile('notes/b.md');
    const h = makeHarness({ 'notes/a.md': a, 'notes/b.md': b });

    h.mgr.queueFilesForOffPeak([a, b]);
    expect(h.mgr.getOffPeakStatus().pendingCount).toBe(2);
    expect(h.mgr.getOffPeakStatus().waitingForWindow).toBe(true);

    const blockedRes = await h.mgr.drainDeferredBatch();
    expect(blockedRes).toEqual({ success: 0, fail: 0, remaining: 2 });
    expect(h.ingested).toEqual([]);

    vi.setSystemTime(Date.parse('2026-12-23T04:05:00Z')); // inside 04:00-06:00
    const allowedRes = await h.mgr.drainDeferredBatch();
    expect(allowedRes).toEqual({ success: 2, fail: 0, remaining: 0 });
    expect(h.ingested).toEqual(['notes/a.md', 'notes/b.md']);
    expect(h.settings.scheduledFilesRunToday).toBe(2);
    expect(h.settings.scheduledRunUtcDate).toBe('2026-12-23');
    expect(h.settings.scheduledDeferredPaths).toEqual([]);
  });

  it('stops starting new files when leaving an allowed window mid-batch without aborting in-flight', async () => {
    vi.setSystemTime(Date.parse('2026-12-23T05:59:00Z')); // inside 04:00-06:00
    const a = makeFile('notes/a.md');
    const b = makeFile('notes/b.md');
    const h = makeHarness({ 'notes/a.md': a, 'notes/b.md': b }, {}, async () => {
      // Simulate clock leaving 04:00-06:00 while note A runs.
      vi.setSystemTime(Date.parse('2026-12-23T06:01:00Z'));
    });

    h.mgr.queueFilesForOffPeak([a, b]);
    const res = await h.mgr.drainDeferredBatch();
    expect(res).toEqual({ success: 1, fail: 0, remaining: 1 });
    expect(h.ingested).toEqual(['notes/a.md']);
    expect(h.settings.scheduledDeferredPaths).toEqual(['notes/b.md']);
  });

  it('enforces maxScheduledFilesPerDay and resets on UTC day rollover', async () => {
    vi.setSystemTime(Date.parse('2026-12-23T05:00:00Z'));
    const files = {
      'notes/a.md': makeFile('notes/a.md'),
      'notes/b.md': makeFile('notes/b.md'),
    };
    const h = makeHarness(files, { maxScheduledFilesPerDay: 1 });
    h.mgr.queueFilesForOffPeak(Object.values(files));

    expect(await h.mgr.drainDeferredBatch()).toEqual({ success: 1, fail: 0, remaining: 1 });
    expect(await h.mgr.drainDeferredBatch()).toEqual({ success: 0, fail: 0, remaining: 1 });

    vi.setSystemTime(Date.parse('2026-12-24T05:00:00Z'));
    expect(await h.mgr.drainDeferredBatch()).toEqual({ success: 1, fail: 0, remaining: 0 });
  });

  it('allows runDeferredNow() to bypass blocked window and daily cap', async () => {
    vi.setSystemTime(Date.parse('2026-12-23T02:00:00Z')); // blocked
    const a = makeFile('notes/a.md');
    const h = makeHarness({ 'notes/a.md': a }, {
      maxScheduledFilesPerDay: 1,
      scheduledRunUtcDate: '2026-12-23',
      scheduledFilesRunToday: 1,
    });
    h.mgr.queueFilesForOffPeak([a]);

    await h.mgr.runDeferredNow();
    expect(h.ingested).toEqual(['notes/a.md']);
    expect(h.mgr.getOffPeakStatus().pendingCount).toBe(0);
  });

  it('drops deleted files cleanly and caps queue size at 500', async () => {
    vi.setSystemTime(Date.parse('2026-12-23T05:00:00Z'));
    const h = makeHarness({}, { scheduledDeferredPaths: ['notes/deleted.md'] });
    expect(await h.mgr.drainDeferredBatch()).toEqual({ success: 0, fail: 0, remaining: 0 });

    const many = Array.from({ length: OFF_PEAK_DEFERRED_CAP + 20 }, (_, i) => makeFile(`notes/f-${i}.md`));
    const res = h.mgr.queueFilesForOffPeak(many);
    expect(res).toEqual({ added: OFF_PEAK_DEFERRED_CAP, capped: 20 });
    expect(h.mgr.getOffPeakStatus().pendingCount).toBe(OFF_PEAK_DEFERRED_CAP);
  });

  it('skips periodicLint tick when scheduleGatePeriodicLint is on and outside allowed UTC window', async () => {
    vi.setSystemTime(Date.parse('2026-12-23T02:00:00Z')); // outside allowed window
    const lintCallback = vi.fn(async () => {});
    const settings: LLMWikiSettings = {
      ...DEFAULT_SETTINGS,
      periodicLint: 'daily',
      lastPeriodicLintAt: Date.parse('2026-12-21T00:00:00Z'),
      scheduleEnabled: true,
      scheduleGatePeriodicLint: true,
      allowedUtcWindows: '04:00-08:00',
    };
    const app = {
      vault: { getMarkdownFiles: () => [], getAbstractFileByPath: () => null, configDir: '.obsidian' },
      metadataCache: {},
      workspace: { onLayoutReady: (cb: () => void) => cb() },
    } as unknown as App;
    const plugin = {
      registerEvent: vi.fn(),
      registerInterval: vi.fn((id: number) => id),
      saveData: vi.fn(async () => {}),
      llmClient: {} as never,
    };
    const mgr = new AutoMaintainManager(app, settings, { createBatchContext: () => ({}) } as unknown as WikiEngine, plugin, lintCallback);
    await (mgr as unknown as { periodicLintTick(p: number): Promise<void> }).periodicLintTick(24 * 60 * 60 * 1000);
    expect(lintCallback).not.toHaveBeenCalled();

    vi.setSystemTime(Date.parse('2026-12-23T04:05:00Z')); // allowed
    await (mgr as unknown as { periodicLintTick(p: number): Promise<void> }).periodicLintTick(24 * 60 * 60 * 1000);
    expect(lintCallback).toHaveBeenCalledTimes(1);
  });

  it('routes watcher processBatch through cap, counting, and window-end checks inside an allowed window (#1203)', async () => {
    vi.setSystemTime(Date.parse('2026-12-23T04:05:00Z')); // allowed
    const files: Record<string, TFile> = {};
    for (let i = 0; i < 10; i++) files[`notes/f-${i}.md`] = makeFile(`notes/f-${i}.md`);
    const h = makeHarness(files, {
      autoWatchSources: true,
      autoWatchMode: 'auto',
      watchedFolders: ['notes'],
      maxScheduledFilesPerDay: 3,
    });
    const pending = (h.mgr as unknown as { pendingFiles: Map<string, TFile> }).pendingFiles;
    for (const f of Object.values(files)) pending.set(f.path, f);

    await (h.mgr as unknown as { processBatch(): Promise<void> }).processBatch();
    expect(h.ingested).toHaveLength(3);
    expect(h.settings.scheduledFilesRunToday).toBe(3);
    expect(h.mgr.getOffPeakStatus().pendingCount).toBe(7);
  });

  it('resets daily counter on UTC day rollover inside persistOffPeakState (#1203)', async () => {
    vi.setSystemTime(Date.parse('2026-12-23T05:00:00Z'));
    const a = makeFile('notes/a.md');
    const b = makeFile('notes/b.md');
    const h = makeHarness({ 'notes/a.md': a, 'notes/b.md': b }, {
      maxScheduledFilesPerDay: 1,
      scheduledRunUtcDate: '2026-12-23',
      scheduledFilesRunToday: 1,
    });

    // Next UTC day: queuing must reset yesterday's count rather than carrying it into today.
    vi.setSystemTime(Date.parse('2026-12-24T05:00:00Z'));
    h.mgr.queueFilesForOffPeak([a]);
    await Promise.resolve();
    expect(h.settings.scheduledRunUtcDate).toBe('2026-12-24');
    expect(h.settings.scheduledFilesRunToday).toBe(0);
    expect(await h.mgr.drainDeferredBatch()).toEqual({ success: 1, fail: 0, remaining: 0 });
  });

  it('stops draining remaining notes and does not re-queue a failed note when cleared mid-run (#1262)', async () => {
    vi.setSystemTime(Date.parse('2026-12-23T05:00:00Z'));
    const files = ['notes/1.md', 'notes/2.md', 'notes/3.md', 'notes/4.md'].map(makeFile);
    const fileMap = Object.fromEntries(files.map(f => [f.path, f]));
    const ingestedOk: string[] = [];
    const hOk = makeHarness(fileMap, {}, async (file) => {
      ingestedOk.push(file.path);
      if (file.path === 'notes/1.md') hOk.mgr.clearDeferredQueue();
    });
    hOk.mgr.queueFilesForOffPeak(files);
    await hOk.mgr.drainDeferredBatch();
    expect(ingestedOk).toEqual(['notes/1.md']);
    expect(hOk.mgr.getDeferredPaths()).toEqual([]);

    const ingestedFail: string[] = [];
    const hFail = makeHarness(fileMap, {}, async (file) => {
      ingestedFail.push(file.path);
      if (file.path === 'notes/1.md') {
        hFail.mgr.clearDeferredQueue();
        throw Object.assign(new Error('Bad request'), { statusCode: 400 });
      }
    });
    hFail.mgr.queueFilesForOffPeak(files);
    await hFail.mgr.drainDeferredBatch();
    expect(ingestedFail).toEqual(['notes/1.md']);
    expect(hFail.mgr.getDeferredPaths()).toEqual([]);
  });

  it('does not pause an emptied queue when the cleared run is then cancelled (#1262 follow-up)', async () => {
    vi.setSystemTime(Date.parse('2026-12-23T05:00:00Z'));
    const a = makeFile('notes/1.md');
    const b = makeFile('notes/2.md');
    let shouldCancel = true;
    const h = makeHarness({ 'notes/1.md': a, 'notes/2.md': b }, {}, async () => {
      h.mgr.clearDeferredQueue();
      (h.wikiEngine as { wasCancelled?: boolean }).wasCancelled = shouldCancel;
    });
    h.mgr.queueFilesForOffPeak([a, b]);

    expect(await h.mgr.drainDeferredBatch()).toEqual({ success: 0, fail: 0, remaining: 0 });
    expect(h.mgr.getOffPeakStatus().pausedByCancel).toBe(false);
    expect(notices.some(n => n.includes('paused after cancel'))).toBe(false);

    shouldCancel = false;
    (h.wikiEngine as { wasCancelled?: boolean }).wasCancelled = false;
    h.mgr.queueFilesForOffPeak([b]);
    h.ingested.length = 0;
    expect(await h.mgr.drainDeferredBatch()).toEqual({ success: 1, fail: 0, remaining: 0 });
    expect(h.ingested).toEqual(['notes/2.md']);
  });

  it('keeps failed files queued and stops the drain after a connection error (#1203)', async () => {
    vi.setSystemTime(Date.parse('2026-12-23T05:00:00Z'));
    const a = makeFile('notes/a.md');
    const b = makeFile('notes/b.md');
    const h = makeHarness({ 'notes/a.md': a, 'notes/b.md': b }, {}, async () => {
      throw new Error('Failed to connect to API: ECONNREFUSED');
    });
    h.mgr.queueFilesForOffPeak([a, b]);

    const res = await h.mgr.drainDeferredBatch();
    expect(res).toEqual({ success: 0, fail: 1, remaining: 2 });
    expect(h.settings.scheduledFilesRunToday).toBe(0);
    expect(h.settings.scheduledDeferredPaths).toEqual(['notes/a.md', 'notes/b.md']);
  });

  it('stops the entire drain batch when wikiEngine.wasCancelled is set (#1203)', async () => {
    vi.setSystemTime(Date.parse('2026-12-23T05:00:00Z'));
    const a = makeFile('notes/a.md');
    const b = makeFile('notes/b.md');
    const h = makeHarness({ 'notes/a.md': a, 'notes/b.md': b }, {}, async () => {
      (h.wikiEngine as { wasCancelled?: boolean }).wasCancelled = true;
    });
    h.mgr.queueFilesForOffPeak([a, b]);

    const res = await h.mgr.drainDeferredBatch();
    expect(res).toEqual({ success: 0, fail: 0, remaining: 2 });
    expect(h.settings.scheduledFilesRunToday).toBe(0);
  });

  it('skips draining while another ingest is running (#1203)', async () => {
    vi.setSystemTime(Date.parse('2026-12-23T05:00:00Z'));
    const a = makeFile('notes/a.md');
    const h = makeHarness({ 'notes/a.md': a });
    (h.wikiEngine as { isIngesting?: () => boolean }).isIngesting = () => true;
    h.mgr.queueFilesForOffPeak([a]);

    expect(await h.mgr.drainDeferredBatch()).toEqual({ success: 0, fail: 0, remaining: 1 });
  });

  it('counts non-transient failures toward the daily cap and drops a note after 3 failures (#1238)', async () => {
    vi.setSystemTime(Date.parse('2026-12-23T05:00:00Z'));
    const bad = makeFile('notes/bad.md');
    const good = makeFile('notes/good.md');
    const h = makeHarness({ 'notes/bad.md': bad, 'notes/good.md': good }, {
      maxScheduledFilesPerDay: 5,
    }, async (file) => {
      if (file.path === 'notes/bad.md') {
        throw Object.assign(new Error('Context length exceeded'), { statusCode: 400 });
      }
    });
    h.mgr.queueFilesForOffPeak([bad, good]);

    expect(await h.mgr.drainDeferredBatch()).toEqual({ success: 1, fail: 1, remaining: 1 });
    expect(h.settings.scheduledFilesRunToday).toBe(2);

    expect(await h.mgr.drainDeferredBatch()).toEqual({ success: 0, fail: 1, remaining: 1 });
    expect(h.settings.scheduledFilesRunToday).toBe(3);

    expect(await h.mgr.drainDeferredBatch()).toEqual({ success: 0, fail: 1, remaining: 0 });
    expect(h.settings.scheduledFilesRunToday).toBe(4);
    expect(h.settings.scheduledDeferredPaths).toEqual([]);
    expect(notices.some(n => n.includes('notes/bad.md'))).toBe(true);
  });

  it('pauses automatic draining after a cancelled run until runDeferredNow() is called (#1238)', async () => {
    vi.setSystemTime(Date.parse('2026-12-23T05:00:00Z'));
    const a = makeFile('notes/a.md');
    const b = makeFile('notes/b.md');
    let shouldCancel = true;
    const h = makeHarness({ 'notes/a.md': a, 'notes/b.md': b }, {}, async () => {
      (h.wikiEngine as { wasCancelled?: boolean }).wasCancelled = shouldCancel;
    });
    h.mgr.queueFilesForOffPeak([a, b]);

    expect(await h.mgr.drainDeferredBatch()).toEqual({ success: 0, fail: 0, remaining: 2 });
    shouldCancel = false;
    (h.wikiEngine as { wasCancelled?: boolean }).wasCancelled = false;

    // Next automatic tick must NOT restart the cancelled queue.
    const callsAfterCancel = (h.wikiEngine.ingestSource as ReturnType<typeof vi.fn>).mock.calls.length;
    expect(await h.mgr.drainDeferredBatch()).toEqual({ success: 0, fail: 0, remaining: 2 });
    expect((h.wikiEngine.ingestSource as ReturnType<typeof vi.fn>).mock.calls.length).toBe(callsAfterCancel);

    // Explicit user trigger resumes draining.
    h.ingested.length = 0;
    await h.mgr.runDeferredNow();
    expect(h.ingested).toEqual(['notes/a.md', 'notes/b.md']);
  });

  it('does not auto-drain auto-watched files when autoWatchSources is off, but still drains manually queued files (#1238)', async () => {
    vi.setSystemTime(Date.parse('2026-12-23T05:00:00Z'));
    const watched = makeFile('notes/watched.md');
    const manual = makeFile('notes/manual.md');
    const h = makeHarness({ 'notes/watched.md': watched, 'notes/manual.md': manual }, {
      autoWatchSources: false,
      scheduleEnabled: true,
    });
    h.mgr.queueFilesForOffPeak([watched]);
    h.mgr.queueFilesForOffPeak([manual], { manual: true });

    expect(await h.mgr.drainDeferredBatch()).toEqual({ success: 1, fail: 0, remaining: 1 });
    expect(h.ingested).toEqual(['notes/manual.md']);
    expect(h.settings.scheduledDeferredPaths).toEqual(['notes/watched.md']);
    expect(h.settings.scheduledManualDeferredPaths).toEqual([]);
  });

  it('fails safe by keeping waiting notes on offline, RetryError 429/5xx, and unknown errors (#1238)', async () => {
    const parseErr = new Error(
      'Source analysis failed for "bad.md". Check the developer console (Ctrl+Shift+I) for network or API errors.',
    );
    const wrapped400 = new Error(
      'Failed to connect to deepseek API (model: deepseek-chat): status 400: context length exceeded.',
      { cause: Object.assign(new Error('status 400: context length exceeded'), { statusCode: 400 }) },
    );
    const wrapped413 = new Error('Wrapped', { cause: Object.assign(new Error('payload too large'), { statusCode: 413 }) });
    const wrapped422 = new Error('Wrapped', { cause: Object.assign(new Error('unprocessable'), { status: 422 }) });
    const offlineMiddle = new Error('Failed to connect to lmstudio API: failed', {
      cause: new Error('obsidianFetchBridge network error: net::ERR_INTERNET_DISCONNECTED', {
        cause: new Error('net::ERR_INTERNET_DISCONNECTED'),
      }),
    });
    const refused = new Error('obsidianFetchBridge network error: net::ERR_CONNECTION_REFUSED', {
      cause: new Error('net::ERR_CONNECTION_REFUSED'),
    });
    const retryError = (code: number) => new Error('Failed to connect to provider API', {
      cause: Object.assign(new Error('Failed after 3 attempts'), {
        lastError: Object.assign(new Error('Retryable failure'), { statusCode: code }),
      }),
    });
    const wrapped402 = new Error(
      'Failed to connect to deepseek API (model: deepseek-chat): insufficient balance.',
      { cause: Object.assign(new Error('insufficient balance'), { statusCode: 402 }) },
    );

    expect(isTransientOrConnectionFailure(parseErr)).toBe(false);
    expect(isTransientOrConnectionFailure(wrapped400)).toBe(false);
    expect(isTransientOrConnectionFailure(wrapped413)).toBe(false);
    expect(isTransientOrConnectionFailure(wrapped422)).toBe(false);

    expect(isTransientOrConnectionFailure(offlineMiddle)).toBe(true);
    expect(isTransientOrConnectionFailure(refused)).toBe(true);
    for (const code of [401, 402, 404, 429, 500, 502, 503, 529]) {
      expect(isTransientOrConnectionFailure(retryError(code))).toBe(true);
    }
    expect(isTransientOrConnectionFailure(wrapped402)).toBe(true);
    expect(isTransientOrConnectionFailure(new Error('Unrecognized transient failure'))).toBe(true);

    // End-to-end with real wrapped 400: drops after 3 attempts and lets the good note finish.
    vi.setSystemTime(Date.parse('2026-12-23T05:00:00Z'));
    noticeDurations.length = 0;
    const bad = makeFile('notes/bad-400.md');
    const good = makeFile('notes/good-400.md');
    const h = makeHarness({ 'notes/bad-400.md': bad, 'notes/good-400.md': good }, {
      language: 'zh',
      maxScheduledFilesPerDay: 5,
    }, async (file) => {
      if (file.path === 'notes/bad-400.md') throw wrapped400;
    });
    h.mgr.queueFilesForOffPeak([bad, good]);

    expect(await h.mgr.drainDeferredBatch()).toEqual({ success: 1, fail: 1, remaining: 1 });
    expect(await h.mgr.drainDeferredBatch()).toEqual({ success: 0, fail: 1, remaining: 1 });
    expect(await h.mgr.drainDeferredBatch()).toEqual({ success: 0, fail: 1, remaining: 0 });
    expect(h.ingested).toEqual(['notes/good-400.md']);
    expect(notices.some(n => n.includes('连续失败 3 次已移出队列：notes/bad-400.md'))).toBe(true);
    expect(noticeDurations.some(d => d === 15000)).toBe(true);

    // Real OpenAICompatSdkClient + obsidianFetchBridge when requestUrl fails offline: keeps all 3 notes.
    requestUrlMock.mockReset();
    requestUrlMock.mockRejectedValue(new Error('net::ERR_INTERNET_DISCONNECTED'));
    const realClient = new OpenAICompatSdkClient({
      apiKey: 'not-needed',
      baseURL: 'http://localhost:1234/v1',
      provider: 'lmstudio',
      fetch: obsidianFetchBridge,
    });
    const n1 = makeFile('notes/off1.md');
    const n2 = makeFile('notes/off2.md');
    const n3 = makeFile('notes/off3.md');
    const hOff = makeHarness({ 'notes/off1.md': n1, 'notes/off2.md': n2, 'notes/off3.md': n3 }, {}, async () => {
      try {
        await realClient.createMessage({
          model: 'local-model',
          max_tokens: 64,
          messages: [{ role: 'user', content: 'hi' }],
        });
      } catch (err) {
        throw new Error(`Failed to connect to lmstudio API (model: local-model): ${String(err)}`, { cause: err });
      }
    });
    hOff.mgr.queueFilesForOffPeak([n1, n2, n3]);
    expect(await hOff.mgr.drainDeferredBatch()).toEqual({ success: 0, fail: 1, remaining: 3 });
    expect(hOff.settings.scheduledDeferredPaths).toEqual(['notes/off1.md', 'notes/off2.md', 'notes/off3.md']);
  });

  it('rotates a failing note to the back so good notes finish across daily restarts (#1238)', async () => {
    vi.setSystemTime(Date.parse('2026-12-23T05:00:00Z'));
    const bad1 = makeFile('notes/bad1.md');
    const bad2 = makeFile('notes/bad2.md');
    const good1 = makeFile('notes/good1.md');
    const good2 = makeFile('notes/good2.md');
    const files = {
      'notes/bad1.md': bad1,
      'notes/bad2.md': bad2,
      'notes/good1.md': good1,
      'notes/good2.md': good2,
    };
    const h1 = makeHarness(files, { maxScheduledFilesPerDay: 2 }, async (file) => {
      if (file.path.startsWith('notes/bad')) {
        throw new Error('Source analysis failed for "' + file.basename + '". Check the developer console for network or API errors.');
      }
    });
    h1.mgr.queueFilesForOffPeak([bad1, bad2, good1, good2]);
    expect(await h1.mgr.drainDeferredBatch()).toEqual({ success: 0, fail: 2, remaining: 4 });
    expect(h1.settings.scheduledDeferredPaths).toEqual([
      'notes/good1.md', 'notes/good2.md', 'notes/bad1.md', 'notes/bad2.md',
    ]);

    // Simulate next-day restart with a fresh AutoMaintainManager (in-memory failure counts cleared).
    vi.setSystemTime(Date.parse('2026-12-24T05:00:00Z'));
    const h2 = makeHarness(files, {
      maxScheduledFilesPerDay: 2,
      scheduledDeferredPaths: h1.settings.scheduledDeferredPaths,
      scheduledRunUtcDate: h1.settings.scheduledRunUtcDate,
      scheduledFilesRunToday: h1.settings.scheduledFilesRunToday,
    }, async (file) => {
      if (file.path.startsWith('notes/bad')) throw new Error('Source analysis failed for "' + file.basename + '".');
    });
    expect(await h2.mgr.drainDeferredBatch()).toEqual({ success: 2, fail: 0, remaining: 2 });
    expect(h2.ingested).toEqual(['notes/good1.md', 'notes/good2.md']);
  });

  it('exposes pausedByCancel in getOffPeakStatus() and emits a resume notice (#1238)', async () => {
    vi.setSystemTime(Date.parse('2026-12-23T05:00:00Z'));
    const a = makeFile('notes/a-pause.md');
    let shouldCancel = true;
    const h = makeHarness({ 'notes/a-pause.md': a }, {}, async () => {
      (h.wikiEngine as { wasCancelled?: boolean }).wasCancelled = shouldCancel;
    });
    h.mgr.queueFilesForOffPeak([a]);
    expect(h.mgr.getOffPeakStatus().pausedByCancel).toBe(false);

    await h.mgr.drainDeferredBatch();
    expect(h.mgr.getOffPeakStatus().pausedByCancel).toBe(true);
    expect(notices.some(n => n.includes('Run queued scheduled ingest now'))).toBe(true);

    shouldCancel = false;
    (h.wikiEngine as { wasCancelled?: boolean }).wasCancelled = false;
    await h.mgr.runDeferredNow();
    expect(h.mgr.getOffPeakStatus().pausedByCancel).toBe(false);
  });
});
