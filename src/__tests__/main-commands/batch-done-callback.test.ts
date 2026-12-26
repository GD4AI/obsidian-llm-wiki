// A batch collects the reports of its ingests by replacing the engine's done
// callback. It never put the plugin's own callback back, so after the first
// batch of a session every later single or watcher ingest reported into the
// finished batch's array: no report modal, the progress Notice never
// dismissed, the query graphs never invalidated.

import { describe, it, expect, vi } from 'vitest';
import { TFile } from 'obsidian';
import { ingestCommands, aggregateBatchIngestReports, type IngestHost } from '../../main-commands/ingest-commands';
import { IngestQueue } from '../../core/ingest-queue';
import type { IngestReport } from '../../types';

const REPORT = { sourceFile: 'Notizen/A.md', createdPages: [], updatedPages: [], success: true } as unknown as IngestReport;

function host(pluginDone: (r: IngestReport) => void, alreadyIngested = false): { h: IngestHost; engine: { done: ((r: IngestReport) => void) | null } } {
  const engine = {
    done: pluginDone as ((r: IngestReport) => void) | null,
    wasCancelled: false,
    setDoneCallback(cb: ((r: IngestReport) => void) | null) { this.done = cb; },
    getDoneCallback() { return this.done; },
    createBatchContext: () => ({}),
    generateIndexFromEngine: vi.fn().mockResolvedValue(undefined),
    ingestSource: async () => { engine.done?.(REPORT); },
  };
  const h = {
    app: {},
    settings: { language: 'en' },
    wikiEngine: engine,
    ingestQueue: { enqueue: (fs: TFile[]) => fs.map(() => ''), start: vi.fn(), complete: vi.fn() },
    batchProgress: null,
    showProgressFor: vi.fn(),
    dismissProgress: vi.fn(),
    preparePdfCacheForBatchIngest: async () => {},
    isAlreadyIngested: async () => alreadyIngested,
  } as unknown as IngestHost;
  return { h, engine };
}

describe('runBatchIngest done callback', () => {
  it('gives the engine its previous done callback back', async () => {
    const pluginDone = vi.fn();
    const { h, engine } = host(pluginDone);
    const file = Object.assign(new TFile(), { path: 'Notizen/A.md', basename: 'A', extension: 'md' });

    await ingestCommands.runBatchIngest.call(h, [file], [], '1 file');
    expect(pluginDone).not.toHaveBeenCalled();

    engine.done?.(REPORT);
    expect(pluginDone).toHaveBeenCalledWith(REPORT);
  });

  it('dismisses progress when all files are already ingested (ingestCount === 0)', async () => {
    const pluginDone = vi.fn();
    const { h } = host(pluginDone, true);
    const file = Object.assign(new TFile(), { path: 'Notizen/A.md', basename: 'A', extension: 'md' });

    await ingestCommands.runBatchIngest.call(h, [file], [], '1 file');
    expect(h.dismissProgress).toHaveBeenCalledTimes(1);
  });
});

describe('runBatchIngest per-row cancel wiring (#1159)', () => {
  it('skips a queued job that was removed before its turn started', async () => {
    const queue = new IngestQueue();
    const fileA = Object.assign(new TFile(), { path: 'Notes/A.md', basename: 'A', extension: 'md' });
    const fileB = Object.assign(new TFile(), { path: 'Notes/B.md', basename: 'B', extension: 'md' });
    const ids = queue.enqueue([fileA, fileB]);
    const ingested: string[] = [];

    const engine = {
      done: null as ((r: IngestReport) => void) | null,
      wasCancelled: false,
      setDoneCallback(cb: ((r: IngestReport) => void) | null) { this.done = cb; },
      getDoneCallback() { return this.done; },
      createBatchContext: () => ({}),
      generateIndexFromEngine: vi.fn().mockResolvedValue(undefined),
      cancelIngestion: vi.fn(),
      ingestSource: async (f: TFile) => {
        ingested.push(f.path);
        // Simulate user cancelling job B while job A is running.
        if (f === fileA) queue.remove(ids[1]);
        engine.done?.({ ...REPORT, sourceFile: f.path });
      },
    };
    const h = {
      app: {},
      settings: { language: 'en' },
      wikiEngine: engine,
      ingestQueue: queue,
      batchProgress: null,
      showProgressFor: vi.fn(),
      dismissProgress: vi.fn(),
      preparePdfCacheForBatchIngest: async () => {},
      isAlreadyIngested: async () => false,
    } as unknown as IngestHost;

    await ingestCommands.runBatchIngest.call(h, [fileA, fileB], ids, '2 files');
    expect(ingested).toEqual(['Notes/A.md']);
  });

  it('aborts the active engine call when the running job is removed, then continues uncancelled siblings', async () => {
    const queue = new IngestQueue();
    const fileA = Object.assign(new TFile(), { path: 'Notes/A.md', basename: 'A', extension: 'md' });
    const fileB = Object.assign(new TFile(), { path: 'Notes/B.md', basename: 'B', extension: 'md' });
    const ids = queue.enqueue([fileA, fileB]);
    const ingested: string[] = [];

    const engine = {
      done: null as ((r: IngestReport) => void) | null,
      wasCancelled: false,
      setDoneCallback(cb: ((r: IngestReport) => void) | null) { this.done = cb; },
      getDoneCallback() { return this.done; },
      createBatchContext: () => ({}),
      generateIndexFromEngine: vi.fn().mockResolvedValue(undefined),
      cancelIngestion: vi.fn(() => { engine.wasCancelled = true; }),
      ingestSource: async (f: TFile) => {
        ingested.push(f.path);
        if (f === fileA) {
          engine.wasCancelled = false;
          queue.remove(ids[0]);
        } else {
          engine.wasCancelled = false;
          engine.done?.({ ...REPORT, sourceFile: f.path });
        }
      },
    };
    const h = {
      app: {},
      settings: { language: 'en' },
      wikiEngine: engine,
      ingestQueue: queue,
      batchProgress: null,
      showProgressFor: vi.fn(),
      dismissProgress: vi.fn(),
      preparePdfCacheForBatchIngest: async () => {},
      isAlreadyIngested: async () => false,
    } as unknown as IngestHost;

    await ingestCommands.runBatchIngest.call(h, [fileA, fileB], ids, '2 files');
    expect(engine.cancelIngestion).toHaveBeenCalledTimes(1);
    expect(ingested).toEqual(['Notes/A.md', 'Notes/B.md']);
  });

  it('stops the whole batch when cancelled outside the queue (status bar)', async () => {
    const queue = new IngestQueue();
    const fileA = Object.assign(new TFile(), { path: 'Notes/A.md', basename: 'A', extension: 'md' });
    const fileB = Object.assign(new TFile(), { path: 'Notes/B.md', basename: 'B', extension: 'md' });
    const ids = queue.enqueue([fileA, fileB]);
    const ingested: string[] = [];

    const engine = {
      done: null as ((r: IngestReport) => void) | null,
      wasCancelled: false,
      setDoneCallback(cb: ((r: IngestReport) => void) | null) { this.done = cb; },
      getDoneCallback() { return this.done; },
      createBatchContext: () => ({}),
      cancelIngestion: vi.fn(),
      ingestSource: async (f: TFile) => {
        ingested.push(f.path);
        engine.wasCancelled = true;
      },
    };
    const h = {
      app: {},
      settings: { language: 'en' },
      wikiEngine: engine,
      ingestQueue: queue,
      batchProgress: null,
      showProgressFor: vi.fn(),
      dismissProgress: vi.fn(),
      preparePdfCacheForBatchIngest: async () => {},
      isAlreadyIngested: async () => false,
    } as unknown as IngestHost;

    await ingestCommands.runBatchIngest.call(h, [fileA, fileB], ids, '2 files');
    expect(ingested).toEqual(['Notes/A.md']);
    expect(queue.getSnapshot().filter(j => j.status === 'pending')).toEqual([]);
  });

  it('aligns job ids by path when enqueue skips an already-pending file (#1206)', async () => {
    const queue = new IngestQueue();
    const fileB = Object.assign(new TFile(), { path: 'Notes/B.md', basename: 'B', extension: 'md' });
    const fileD = Object.assign(new TFile(), { path: 'Notes/D.md', basename: 'D', extension: 'md' });
    const fileE = Object.assign(new TFile(), { path: 'Notes/E.md', basename: 'E', extension: 'md' });
    // Pre-existing pending job for B (simulates a prior run before cleanup).
    queue.enqueue([fileB]);
    const ingested: string[] = [];

    const engine = {
      done: null as ((r: IngestReport) => void) | null,
      wasCancelled: false,
      setDoneCallback(cb: ((r: IngestReport) => void) | null) { this.done = cb; },
      getDoneCallback() { return this.done; },
      createBatchContext: () => ({}),
      generateIndexFromEngine: vi.fn().mockResolvedValue(undefined),
      cancelIngestion: vi.fn(),
      ingestSource: async (f: TFile) => {
        ingested.push(f.path);
        if (f === fileB) {
          const jobE = queue.getSnapshot().find(j => j.file.path === 'Notes/E.md');
          if (jobE) queue.remove(jobE.id);
        }
        engine.done?.({ ...REPORT, sourceFile: f.path });
      },
    };
    const h = {
      app: {},
      settings: { language: 'en' },
      wikiEngine: engine,
      ingestQueue: queue,
      batchProgress: null,
      showProgressFor: vi.fn(),
      dismissProgress: vi.fn(),
      preparePdfCacheForBatchIngest: async () => {},
      isAlreadyIngested: async () => false,
    } as unknown as IngestHost;

    await ingestCommands.runBatchIngest.call(h, [fileB, fileD, fileE], [], '3 files');
    // Cancelling E must skip E, not D.
    expect(ingested).toEqual(['Notes/B.md', 'Notes/D.md']);
  });
});

describe('aggregateBatchIngestReports (#1155)', () => {
  it('marks isBatch true and preserves per-file failure reasons, failedStage, and conversionAssets', () => {
    const ok: IngestReport = {
      sourceFile: 'Notes/Good.md',
      createdPages: ['wiki/entities/A.md'],
      updatedPages: [],
      entitiesCreated: 1,
      conceptsCreated: 0,
      failedItems: [],
      contradictionsFound: 0,
      success: true,
      elapsedSeconds: 4,
      conversionAssets: {
        written: 2,
        dropped: [{ archivePath: 'images/a.png', reason: 'count-limit' }],
        writeFailed: 1,
      },
    };
    const bad: IngestReport = {
      sourceFile: 'Notes/Bad.pdf',
      createdPages: [],
      updatedPages: [],
      entitiesCreated: 0,
      conceptsCreated: 0,
      failedItems: [],
      contradictionsFound: 0,
      success: false,
      errorMessage: 'HTTP 429 rate limited',
      failedStage: 'analyze',
      elapsedSeconds: 2,
      conversionAssets: {
        written: 1,
        dropped: [{ archivePath: 'images/b.png', reason: 'per-image-size' }],
      },
    };

    const agg = aggregateBatchIngestReports([ok, bad], {
      sourceLabel: '2 files from Notes',
      skippedFiles: 0,
      totalFilesInFolder: 2,
    });

    expect(agg.isBatch).toBe(true);
    expect(agg.success).toBe(false);
    expect(agg.errorMessage).toContain('HTTP 429 rate limited');
    expect(agg.failedStage).toBe('analyze');
    expect(agg.failedSources).toEqual([
      { path: 'Notes/Bad.pdf', reason: 'HTTP 429 rate limited', stage: 'analyze' },
    ]);
    expect(agg.conversionAssets).toEqual({
      written: 3,
      dropped: [
        { archivePath: 'images/a.png', reason: 'count-limit' },
        { archivePath: 'images/b.png', reason: 'per-image-size' },
      ],
      writeFailed: 1,
    });
  });

  it('propagates cancelled batches without polluting failedSources and avoids hardcoded English on multi-file failures (#1155)', () => {
    const base: IngestReport = {
      sourceFile: 'Notes/A.md',
      createdPages: [],
      updatedPages: [],
      entitiesCreated: 0,
      conceptsCreated: 0,
      failedItems: [],
      contradictionsFound: 0,
      success: false,
    };

    const cancelledBatch = aggregateBatchIngestReports(
      [{ ...base, sourceFile: 'Notes/Cancel.md', cancelled: true, errorMessage: '已取消' }],
      { sourceLabel: '1 file', skippedFiles: 0, totalFilesInFolder: 1 },
    );
    expect(cancelledBatch.cancelled).toBe(true);
    expect(cancelledBatch.success).toBe(false);
    expect(cancelledBatch.failedSources).toBeUndefined();
    expect(cancelledBatch.errorMessage).toBe('已取消');

    const multiFail = aggregateBatchIngestReports(
      [
        { ...base, sourceFile: 'Notes/One.md', errorMessage: 'Rate limit', failedStage: 'analyze', rejectedFiles: [{ path: 'Notes/Skip.md', reason: 'duplicate' }] },
        { ...base, sourceFile: 'Notes/Two.md', errorMessage: '', failedStage: 'entity' },
      ],
      { sourceLabel: '2 files', skippedFiles: 0, totalFilesInFolder: 2 },
    );
    expect(multiFail.success).toBe(false);
    expect(multiFail.errorMessage).toBe('Rate limit');
    expect(multiFail.failedStage).toBeUndefined();
    expect(multiFail.failedSources).toEqual([
      { path: 'Notes/One.md', reason: 'Rate limit', stage: 'analyze' },
      { path: 'Notes/Two.md', reason: '', stage: 'entity' },
    ]);
    expect(multiFail.rejectedFiles).toEqual([{ path: 'Notes/Skip.md', reason: 'duplicate' }]);
  });
});
