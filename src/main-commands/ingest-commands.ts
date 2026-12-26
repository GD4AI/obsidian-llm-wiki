/**
 * v1.25.1 Phase C-PR3: Ingest commands.
 *
 * Extracted from main.ts (lines 587-927). Covers the 5 ingest
 * entry points and the batch pipeline.
 *
 * Cross-mixin dependencies:
 *   - requireLLMReady()          → ConnectionCommandsHost
 *   - preparePdfCacheForBatchIngest()  → PdfCacheHost
 *   - showProgressFor / dismissProgress → core methods (main retains)
 *   - ingestQueue / batchProgress        → core fields (promoted to public)
 *
 * WARNING: batchProgress = { current: i+1, total: ingestCount } is
 * read by the status-bar callback (registered in command-registry).
 * The shared mutation across async boundaries is intentional.
 */

import { Notice, TFile } from 'obsidian';
import type { App } from 'obsidian';
import type { LLMWikiSettings, LLMClient, IngestReport, ReindexRunState } from '../types';
import type { WikiEngine } from '../wiki/wiki-engine';
import type { IngestQueue } from '../core/ingest-queue';
import type { BatchProgress } from '../core/status-bar';
import { TEXTS } from '../texts';
import { getText } from '../core/i18n';
import { slugify } from '../core/slug';
import { pageBelongsToNote } from '../core/ingest-state';
import { isIngestableSource } from '../core/folder-scope';
import { makeUserIgnorePredicate } from '../core/user-ignore';
import { COMPATIBLE_SOURCE_EXTENSIONS, NOTICE_NORMAL, NOTICE_ERROR } from '../constants';
import { FileSuggestModal, FolderSuggestModal, MultiFileSuggestModal, IngestReportModal } from '../ui/modals';
import { ProgressScope } from '../core/progress-notification';

export interface IngestHost {
  app: App;
  settings: LLMWikiSettings;
  llmClient: LLMClient | null;
  wikiEngine: WikiEngine;
  ingestQueue: IngestQueue;
  batchProgress: BatchProgress | null;
  requireLLMReady(): boolean;
  showProgressFor(scope: ProgressScope, msg: string): void;
  dismissProgress(): void;
  preparePdfCacheForBatchIngest(): Promise<void>;
  /** Self-references: co-members of this mixin. */
  runBatchIngest?(
    files: TFile[],
    jobIds: string[],
    sourceLabel: string,
    run?: ReindexRunState,
    options?: { skipExisting?: boolean },
  ): Promise<void>;
  isAlreadyIngested?(sourceFile: TFile): Promise<boolean>;
}

/**
 * Resolve queued job ids aligned positionally with `newFiles`.
 * When `enqueue()` skips files already pending from an earlier run, match
 * active queue jobs by path instead of relying on positional indices (#1206).
 */
function resolveBatchJobIds(
  ingestQueue: IngestQueue,
  newFiles: TFile[],
  jobIds: string[],
  alignedJobIds: string[],
): string[] {
  if (jobIds.length > 0) return alignedJobIds;
  const enqueuedIds = ingestQueue.enqueue(newFiles);
  if (typeof ingestQueue.getSnapshot !== 'function') return enqueuedIds;
  const activeIdByPath = new Map(
    ingestQueue.getSnapshot()
      .filter(j => j.status === 'pending' || j.status === 'running')
      .map(j => [j.file.path, j.id]),
  );
  return newFiles.map(f => activeIdByPath.get(f.path) ?? '');
}

/**
 * #785 — should this batch leave a note alone because the wiki already records it?
 *
 * `isAlreadyIngested` answers "does a page already name this note". During a
 * re-index that page is exactly the one the run exists to rebuild with the
 * current model, so the answer must not stop it. Exported so the rule can be
 * tested without a batch host.
 */
export function shouldSkipAlreadyIngested(
  run: ReindexRunState | undefined,
  alreadyIngested: boolean,
): boolean {
  return run === undefined && alreadyIngested;
}

/**
 * Split a batch into the notes to ingest and the ones the wiki already records.
 *
 * Extracted from `runBatchIngest` to keep that method inside the project's
 * max-lines-per-function budget; the job-id alignment is the only subtle part,
 * so it lives in one place.
 */
async function partitionUnseen(
  host: IngestHost,
  files: TFile[],
  jobIds: string[],
  run: ReindexRunState | undefined,
  skipExisting = true,
): Promise<{ newFiles: TFile[]; alignedJobIds: string[]; skippedCount: number }> {
  const newFiles: TFile[] = [];
  const alignedJobIds: string[] = [];
  let skippedCount = 0;
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    if (skipExisting && shouldSkipAlreadyIngested(run, await host.isAlreadyIngested!(file))) {
      skippedCount++;
      continue;
    }
    newFiles.push(file);
    alignedJobIds.push(jobIds[i] ?? '');
  }
  return { newFiles, alignedJobIds, skippedCount };
}

export interface IngestMethods {
  selectSourceToIngest(): void;
  ingestActiveFile(): void;
  selectFolderToIngest(): void;
  selectMultipleFilesToIngest(): void;
  runBatchIngest(
    files: TFile[],
    jobIds: string[],
    sourceLabel: string,
    run?: ReindexRunState,
    options?: { skipExisting?: boolean; sourceSlugByPath?: Map<string, string> },
  ): Promise<void>;
}

export const ingestCommands = {
  async isAlreadyIngested(this: IngestHost, sourceFile: TFile): Promise<boolean> {
    const slug = slugify(sourceFile.basename, this.settings.slugCase === 'preserve');
    const wikiPath = `${this.settings.wikiFolder}/sources/${slug}.md`;

    try {
      const file = this.app.vault.getAbstractFileByPath(wikiPath);
      if (!(file instanceof TFile)) return false;

      try {
        const content = await this.app.vault.read(file);
        // Ownership: the page found by slug belongs to this note only if
        // the note is one of its recorded origins. Reading `sources:`
        // alone never established that — it holds `[[sources/X]]` links
        // by contract, so the note path being searched for is the one
        // shape it cannot contain, and every multi-source page read as
        // "not ingested". `pageBelongsToNote` holds that decision; the
        // file picker (#598) displays the same answer and must not
        // reimplement it.
        return pageBelongsToNote(content, sourceFile.path);
      } catch {
        return true;
      }
    } catch {
      return false;
    }
  },

  selectSourceToIngest(this: IngestHost): void {
    if (!this.requireLLMReady()) return;
    if (!this.llmClient) {
      new Notice(TEXTS[this.settings.language].errorNoApiKey);
      return;
    }

    new FileSuggestModal(this.app, this.settings.wikiFolder, (file: TFile) => {
      // B2.5 follow-up (v1.26.3 PATCH): 'Ingesting: <file>' was hardcoded
      // English — route through getText so the Toast honors the locale.
      this.showProgressFor(ProgressScope.IngestManual,
        getText(this.settings.language, 'ingestSingleFileStart').replace('{filename}', file.basename));
      this.wikiEngine.ingestSource(file, { interactive: true }).catch(e => {
        console.error('Single ingest failed:', e);
        const errMsg = e instanceof Error ? e.message : String(e);
        new Notice(TEXTS[this.settings.language].errorIngestFailed + errMsg, NOTICE_ERROR);
        this.dismissProgress();
      });
    }).open();
  },

  ingestActiveFile(this: IngestHost): void {
    if (!this.requireLLMReady()) return;
    if (!this.llmClient) {
      new Notice(TEXTS[this.settings.language].errorNoApiKey);
      return;
    }

    const activeFile = this.app.workspace.getActiveFile();
    if (!activeFile) {
      new Notice(getText(this.settings.language, 'noActiveFile'), NOTICE_NORMAL);
      return;
    }

    this.showProgressFor(ProgressScope.IngestManual,
      getText(this.settings.language, 'ingestSingleFileStart').replace('{filename}', activeFile.basename));
    this.wikiEngine.ingestSource(activeFile, { interactive: true }).catch(e => {
      console.error('Ingest active file failed:', e);
      const errMsg = e instanceof Error ? e.message : String(e);
      new Notice(TEXTS[this.settings.language].errorIngestFailed + errMsg, NOTICE_ERROR);
      this.dismissProgress();
    });
  },

  selectFolderToIngest(this: IngestHost): void {
    if (!this.requireLLMReady()) return;
    if (!this.llmClient) {
      new Notice(TEXTS[this.settings.language].errorNoApiKey);
      return;
    }

    new FolderSuggestModal(this.app, this.settings.wikiFolder, (folder) => {
      const allowedExts: readonly string[] = COMPATIBLE_SOURCE_EXTENSIONS;
      // v1.25.10 PATCH Issue #364 (consolidated with DocTpoint PR #370):
      // scope on the folder boundary, not on a bare string prefix. The
      // helper enforces a path-separator boundary and treats the vault
      // root as a wildcard ancestor. See core/folder-scope.ts for the
      // three cases a bare startsWith leaks (sibling-folder-with-prefix,
      // file-sitting-beside-the-folder, the folder itself).
      // Issue #503: honour Obsidian's own "Excluded files" list (Settings → Files and
      // links). Only the folder path consults it — the two explicit file pickers
      // deliberately do not, because a file the user selected by hand is a decision
      // rather than something to filter.
      const isUserIgnored = makeUserIgnorePredicate(this.app.metadataCache);
      const files = this.app.vault.getFiles()
        .filter(f => allowedExts.includes(f.extension.toLowerCase()))
        .filter(f => isIngestableSource(
          f.path,
          folder.path,
          folder.isRoot(),
          this.settings.wikiFolder,
          this.app.vault.configDir,
          isUserIgnored,
        ));

      if (files.length === 0) {
        const msg = TEXTS[this.settings.language].selectFolderNoMdFiles.replace('{path}', folder.path);
        new Notice(msg);
        return;
      }

      const sourceLabel = getText(this.settings.language, 'batchSourceFolder')
        .replace('{count}', String(files.length))
        .replace('{folder}', folder.path);
      void this.runBatchIngest!(files, [], sourceLabel);
    }).open();
  },

  selectMultipleFilesToIngest(this: IngestHost): void {
    if (!this.requireLLMReady()) return;
    if (!this.llmClient) {
      new Notice(TEXTS[this.settings.language].errorNoApiKey);
      return;
    }

    new MultiFileSuggestModal(
      this.app,
      this.settings,
      this.ingestQueue,
      (ids: string[], files: TFile[]) => {
        if (files.length === 0 || ids.length === 0) return;
        const sourceLabel = getText(this.settings.language, 'batchSourceManual')
          .replace('{count}', String(files.length));
        void this.runBatchIngest!(files, ids, sourceLabel);
      },
    ).open();
  },

  async runBatchIngest(
    this: IngestHost,
    files: TFile[],
    jobIds: string[],
    sourceLabel: string,
    run?: ReindexRunState,
    options?: { skipExisting?: boolean; sourceSlugByPath?: Map<string, string> },
  ): Promise<void> {
    void this.preparePdfCacheForBatchIngest();

    this.showProgressFor(ProgressScope.IngestManual,
      getText(this.settings.language, 'ingestCheckingExisting'));
    const { newFiles, alignedJobIds, skippedCount } = await partitionUnseen(
      this,
      files,
      jobIds,
      run,
      options?.skipExisting ?? true,
    );

    const totalFiles = files.length;
    const ingestCount = newFiles.length;

    if (skippedCount > 0) {
      const texts = TEXTS[this.settings.language];
      new Notice(
        texts.batchIngestSkipNotice
          .replace('{skipped}', String(skippedCount))
          .replace('{total}', String(totalFiles))
          .replace('{new}', String(ingestCount)),
        6000
      );
    }

    if (ingestCount === 0) {
      this.dismissProgress();
      const texts = TEXTS[this.settings.language];
      new Notice(texts.batchIngestAllIngested.replace('{total}', String(totalFiles)), NOTICE_NORMAL);
      return;
    }

    const reports: IngestReport[] = [];

    // The batch borrows the done callback to collect its reports and gives it
    // back afterwards; kept, every later single or watcher ingest of the
    // session reported into this array — no report, the Notice never closed.
    const previousDone = this.wikiEngine.getDoneCallback();
    this.wikiEngine.setDoneCallback((report: IngestReport) => {
      reports.push(report);
    });

    const texts = TEXTS[this.settings.language];
    this.showProgressFor(ProgressScope.IngestManual, texts.batchIngestStarting
      .replace('{count}', String(ingestCount))
      .replace('{folder}', sourceLabel));

    const batchCtx = this.wikiEngine.createBatchContext();

    const resolvedJobIds = resolveBatchJobIds(this.ingestQueue, newFiles, jobIds, alignedJobIds);

    for (let i = 0; i < newFiles.length; i++) {
      const file = newFiles[i];
      const jobId = resolvedJobIds[i];
      const job = jobId && typeof this.ingestQueue.getSnapshot === 'function'
        ? this.ingestQueue.getSnapshot().find(j => j.id === jobId)
        : undefined;
      if (jobId && typeof this.ingestQueue.getSnapshot === 'function' && !job) {
        continue;
      }
      const onAbort = job ? () => { this.wikiEngine.cancelIngestion(); } : null;

      try {
        if (jobId) {
          this.ingestQueue.start(jobId);
        }
        if (job && onAbort) {
          job.abortController.signal.addEventListener('abort', onAbort, { once: true });
        }
        this.batchProgress = { current: i + 1, total: ingestCount };
        this.showProgressFor(ProgressScope.IngestManual, `[${i + 1}/${ingestCount}] ${file.basename}`);
        const sourceSlugOverride = options?.sourceSlugByPath?.get(file.path);
        await this.wikiEngine.ingestSource(file, {
          batchCtx,
          deferIndex: true,
          ...(run ? { reindex: run } : {}),
          ...(sourceSlugOverride ? { sourceSlugOverride } : {}),
        });
        const removedByQueue = job?.abortController.signal.aborted === true;
        if (this.wikiEngine.wasCancelled && !removedByQueue) {
          if (jobId) this.ingestQueue.complete(jobId, false, 'Cancelled by user');
          for (const remainingId of resolvedJobIds.slice(i + 1)) {
            if (remainingId) this.ingestQueue.remove(remainingId);
          }
          break;
        }
        if (removedByQueue) continue;
        if (jobId) this.ingestQueue.complete(jobId, true);
      } catch (error) {
        console.error(`(${i + 1}/${ingestCount}) ingestion failed: ${file.path}`, error);
        const errMsg = error instanceof Error ? error.message : String(error);
        new Notice(texts.errorIngestFailed + file.basename + ': ' + errMsg, NOTICE_ERROR);
        if (jobId) this.ingestQueue.complete(jobId, false, errMsg);
        if (!reports.some(r => r.sourceFile === file.path && !r.success)) {
          reports.push({
            sourceFile: file.path,
            createdPages: [],
            updatedPages: [],
            entitiesCreated: 0,
            conceptsCreated: 0,
            failedItems: [],
            contradictionsFound: 0,
            success: false,
            errorMessage: errMsg,
          });
        }
      } finally {
        if (job && onAbort) {
          job.abortController.signal.removeEventListener('abort', onAbort);
        }
      }
    }

    if (reports.some(r => r.success)) await this.wikiEngine.generateIndexFromEngine().catch(e => { console.error('batch index flush failed:', e); });

    this.wikiEngine.setDoneCallback(previousDone);
    this.batchProgress = null;
    this.dismissProgress();

    if (reports.length > 0) {
      const aggregated = aggregateBatchIngestReports(reports, {
        sourceLabel,
        skippedFiles: skippedCount,
        totalFilesInFolder: totalFiles,
      });

      new IngestReportModal(this.app, aggregated, this.settings.language).open();
    } else {
      const texts2 = TEXTS[this.settings.language];
      new Notice(texts2.batchIngestComplete
        .replace('{success}', '0')
        .replace('{total}', String(ingestCount))
        .replace('{fail}', String(ingestCount)), 10000);
    }
  },
};

export interface BatchAggregationOptions {
  readonly sourceLabel: string;
  readonly skippedFiles: number;
  readonly totalFilesInFolder: number;
}

/**
 * Pure aggregation for batch/rebuild ingest reports (#1155).
 * Preserves per-file failures, `errorMessage`, `failedStage`, and `conversionAssets`
 * so a failed batch never renders `❌ Failed` with `Failed: 0` and no explanation.
 */
export function aggregateBatchIngestReports(
  reports: readonly IngestReport[],
  opts: BatchAggregationOptions,
): IngestReport {
  const allCreated = [...new Set(reports.flatMap(r => r.createdPages))];
  const allUpdated = [...new Set(reports.flatMap(r => r.updatedPages))];
  const totalEntities = reports.reduce((sum, r) => sum + r.entitiesCreated, 0);
  const totalConcepts = reports.reduce((sum, r) => sum + r.conceptsCreated, 0);
  const totalContradictions = reports.reduce((sum, r) => sum + r.contradictionsFound, 0);
  const totalElapsed = reports.reduce((sum, r) => sum + (r.elapsedSeconds || 0), 0);
  const allFailedItems = reports.flatMap(r => r.failedItems);
  const allRejectedFiles = reports.flatMap(r => r.rejectedFiles || []);
  const cancelled = reports.some(r => r.cancelled === true);
  const failedReports = reports.filter(r => !r.success && !r.cancelled);
  const allSuccess = !cancelled && failedReports.length === 0;

  const failedSources = failedReports.map(r => ({
    path: r.sourceFile,
    reason: r.errorMessage?.trim() ?? '',
    ...(r.failedStage ? { stage: r.failedStage } : {}),
  }));

  const firstFailed = failedReports[0];
  const firstReason = failedSources.find(s => s.reason.length > 0)?.reason;
  const cancelledMessage = cancelled
    ? reports.find(r => r.cancelled && r.errorMessage?.trim())?.errorMessage?.trim()
    : undefined;
  const errorMessage = firstReason ?? cancelledMessage;
  const failedStage = failedReports.length === 1 ? firstFailed?.failedStage : undefined;

  const assetReports = reports
    .map(r => r.conversionAssets)
    .filter((a): a is NonNullable<IngestReport['conversionAssets']> => a !== undefined);
  const conversionAssets = assetReports.length > 0 ? {
    written: assetReports.reduce((sum, a) => sum + a.written, 0),
    dropped: assetReports.flatMap(a => a.dropped),
    ...(assetReports.some(a => (a.writeFailed ?? 0) > 0)
      ? { writeFailed: assetReports.reduce((sum, a) => sum + (a.writeFailed ?? 0), 0) }
      : {}),
  } : undefined;

  const imageReports = reports
    .map(r => r.embeddedImageAnalysis)
    .filter((r): r is NonNullable<typeof r> => r !== undefined);
  const embeddedImageAnalysis = imageReports.length > 0 ? {
    discovered: imageReports.reduce((sum, r) => sum + r.discovered, 0),
    queued: imageReports.reduce((sum, r) => sum + r.queued, 0),
    sent: imageReports.reduce((sum, r) => sum + r.sent, 0),
    analyzed: imageReports.reduce((sum, r) => sum + r.analyzed, 0),
    packages: imageReports.reduce((sum, r) => sum + r.packages, 0),
    convertedGifs: imageReports.reduce((sum, r) => sum + r.convertedGifs, 0),
    failedPackages: imageReports.reduce((sum, r) => sum + r.failedPackages, 0),
    skipped: imageReports.flatMap(r => r.skipped),
    evidence: imageReports.flatMap(r => r.evidence),
    evidenceSaved: imageReports.some(r => r.evidenceSaved),
  } : undefined;

  return {
    sourceFile: opts.sourceLabel,
    isBatch: true,
    createdPages: allCreated,
    updatedPages: allUpdated,
    entitiesCreated: totalEntities,
    conceptsCreated: totalConcepts,
    failedItems: allFailedItems,
    ...(failedSources.length > 0 ? { failedSources } : {}),
    contradictionsFound: totalContradictions,
    success: allSuccess,
    ...(cancelled ? { cancelled: true } : {}),
    ...(errorMessage !== undefined ? { errorMessage } : {}),
    ...(failedStage !== undefined ? { failedStage } : {}),
    elapsedSeconds: totalElapsed,
    skippedFiles: opts.skippedFiles,
    totalFilesInFolder: opts.totalFilesInFolder,
    rejectedFiles: allRejectedFiles,
    ...(conversionAssets ? { conversionAssets } : {}),
    ...(embeddedImageAnalysis ? { embeddedImageAnalysis } : {}),
  };
}
