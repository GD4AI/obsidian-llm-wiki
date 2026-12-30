import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const notices = vi.hoisted(() => [] as string[]);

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
    constructor(msg: string) {
      notices.push(msg);
    }
  }
  return { App: class {}, TFile, TAbstractFile: class {}, Notice, Plugin: class {} };
});

import { TFile, type App } from 'obsidian';
import { DEFAULT_SETTINGS, type LLMWikiSettings } from '../../types';
import { AutoMaintainManager } from '../../schema/auto-maintain';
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
      if (file.path === 'notes/bad.md') throw new Error('Invalid JSON response from model');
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

  it('does not auto-drain queued files when autoWatchSources is switched off (#1238)', async () => {
    vi.setSystemTime(Date.parse('2026-12-23T05:00:00Z'));
    const a = makeFile('notes/a.md');
    const h = makeHarness({ 'notes/a.md': a }, {
      autoWatchSources: false,
      scheduleEnabled: true,
    });
    h.mgr.queueFilesForOffPeak([a]);

    expect(await h.mgr.drainDeferredBatch()).toEqual({ success: 0, fail: 0, remaining: 1 });
    expect(h.ingested).toEqual([]);
  });
});
