// A batch collects the reports of its ingests by replacing the engine's done
// callback. It never put the plugin's own callback back, so after the first
// batch of a session every later single or watcher ingest reported into the
// finished batch's array: no report modal, the progress Notice never
// dismissed, the query graphs never invalidated.

import { describe, it, expect, vi } from 'vitest';
import { TFile } from 'obsidian';
import { ingestCommands, aggregateBatchIngestReports, type IngestHost } from '../../main-commands/ingest-commands';
import type { IngestReport } from '../../types';

const REPORT = { sourceFile: 'Notizen/A.md', createdPages: [], updatedPages: [], success: true } as unknown as IngestReport;

function host(pluginDone: (r: IngestReport) => void, alreadyIngested = false): { h: IngestHost; engine: { done: ((r: IngestReport) => void) | null } } {
  const engine = {
    done: pluginDone as ((r: IngestReport) => void) | null,
    wasCancelled: false,
    setDoneCallback(cb: ((r: IngestReport) => void) | null) { this.done = cb; },
    getDoneCallback() { return this.done; },
    createBatchContext: () => ({}),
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
