import { NOTICE_SHORT, NOTICE_WATCHER } from '../constants';
// Auto Maintain Manager - File watcher, periodic lint, startup quick fixes

import { App, EventRef, TAbstractFile, TFile, Notice, Plugin } from 'obsidian';
import { LLMWikiSettings } from '../types';
import { WikiEngine } from '../wiki/wiki-engine';
import { isIndexableWikiPath } from '../wiki/lint/get-existing-pages';
import { TEXTS } from '../texts';

const NOTE_SCOPED_HTTP_CODES = new Set([400, 413, 422]);

export function isTransientOrConnectionFailure(error: unknown): boolean {
  // Fail-safe inversion (#1250 review): only a failure clearly scoped to this
  // note counts against its retry cap. Walk both `lastError` (AI SDK RetryError)
  // and `cause` (source-analyzer / obsidianFetchBridge wrappers), stopping the
  // batch for offline, DNS, reset, timeout, 429, 5xx, and any unknown errors.
  let current: unknown = error;
  const seen = new Set<unknown>();
  for (let depth = 0; current && depth < 8; depth += 1) {
    if (seen.has(current)) break;
    seen.add(current);
    const rec = current as {
      statusCode?: unknown;
      status?: unknown;
      message?: unknown;
      lastError?: unknown;
      cause?: unknown;
    };
    const code = typeof rec.statusCode === 'number' ? rec.statusCode : rec.status;
    if (typeof code === 'number' && NOTE_SCOPED_HTTP_CODES.has(code)) return false;
    if (typeof rec.message === 'string' && /^Source analysis failed for\b/i.test(rec.message)) return false;
    current = rec.lastError ?? rec.cause;
  }
  return true;
}
import { normalizeSourcesInFolder } from '../core/sources-normalizer';
import { findIncompletePages, cleanIncompletePages } from '../core/incomplete-page-cleaner';
import { needsLogHeaderMigration, migrateLogHeader } from '../core/log-header';
import { ensureWelcomeNote, type EnsureResult, type VaultAdapter } from '../core/ensure-welcome-note';
import { getWelcomeFileName } from '../core/i18n';
import { resolveModelForTask } from '../core/model-resolver';
import { isLocalNoKeyProvider } from '../core/local-no-key-provider';
import { resolveProviderApiKey } from '../llm-sdk/provider-api-key-resolver';
import type { LLMClient } from '../types';
import { isIngestableSource } from '../core/folder-scope';
import { makeUserIgnorePredicate } from '../core/user-ignore';
import { localDateStamp } from '../core/format';
import { persistedSettings } from '../types/settings';
import {
  OFF_PEAK_DEFERRED_CAP,
  formatUtcClock,
  isInAllowedWindow,
  isWithinDailyCap,
  nextAllowedWindowStart,
  parseUtcWindows,
  resolveDailyCount,
  utcDateStamp,
} from '../core/schedule-window';

/**
 * Issue #957 — the periodic lint period for a setting value, in milliseconds.
 *
 * `monthly` is 2,592,000,000. That value cannot be a timer delay: the HTML timer spec converts a delay
 * to a signed 32-bit integer, so it wraps negative and is clamped to 0, and the callback then runs as
 * fast as the event loop allows. With no watched folders configured, `hasSourceFilesChanged()` returns
 * true, so every one of those ticks started a full vault lint — a reported renderer OOM on a 313k-file
 * vault, ~85 s after launch.
 *
 * A switch rather than a lookup table: the return type is honestly `number | undefined`, so the caller's
 * guard is real code instead of a check the compiler can prove dead. `default` is how a value from a
 * hand-edited `data.json`, or from a newer version that was then downgraded, is caught and reported.
 */
function periodicLintPeriodMs(mode: LLMWikiSettings['periodicLint']): number | undefined {
  switch (mode) {
    case 'daily':
      return 24 * 60 * 60 * 1000;
    case 'weekly':
      return 7 * 24 * 60 * 60 * 1000;
    case 'monthly':
      return 30 * 24 * 60 * 60 * 1000;
    default:
      return undefined;
  }
}

/**
 * The delay actually handed to `setInterval`, which must stay inside 2^31 − 1 ms.
 *
 * One hour is short enough to hold every period above and long enough that the check costs nothing.
 * Each tick compares `Date.now()` against the period instead of trusting the timer to represent it.
 */
const PERIODIC_LINT_TICK_MS = 60 * 60 * 1000;
/** Tick cadence for draining deferred off-peak files (#295). */
const OFF_PEAK_TICK_MS = 5 * 60 * 1000;

export interface OffPeakStatus {
  pendingCount: number;
  waitingForWindow: boolean;
  nextAllowedAt: number | null;
  spentToday: number;
  dailyCap: number;
  errors: string[];
  pausedByCancel?: boolean;
}

export interface AutoMaintainPluginHost {
  registerEvent: Plugin['registerEvent'];
  registerInterval: Plugin['registerInterval'];
  saveData: Plugin['saveData'];
  readonly llmClient?: LLMClient | null;
}

export class AutoMaintainManager {
  private app: App;
  settings: LLMWikiSettings;
  private wikiEngine: WikiEngine;
  private plugin: AutoMaintainPluginHost;

  // Watcher state
  private debounceTimer: number | null = null;
  private pendingFiles: Map<string, TFile> = new Map();
  private recentWrites: Set<string> = new Set();
  private firstChangeTimestamp = 0;
  private readonly MAX_DEBOUNCE_MS = 60000; // Hard cap to prevent indefinite delay

  // Periodic lint state
  private lintIntervalId: number | null = null;
  private lastLintTimestamp = 0;
  private lintCallback: (() => Promise<void>) | null = null;
  /** Start of the current period, compared against `Date.now()` on every tick. */
  private periodicLintBaseline = 0;
  /** True while a scheduled lint is still running, so ticks cannot stack. */
  private lintInFlight = false;

  // Whether watchers are currently active
  private watching = false;
  private watchSetupPending = false;
  private watchEventRefs: Array<{ source: 'vault' | 'metadataCache'; ref: EventRef }> = [];
  private batchInFlight = false;
  private activeTimers: Set<number> = new Set();
  private startupTimer: number | null = null;
  private startupResolve: ((cancelled: boolean) => void) | null = null;
  private lintScheduled = false;

  // Off-peak scheduling state (#295, #1238)
  private static readonly OFF_PEAK_MAX_FILE_RETRIES = 3;
  private offPeakIntervalId: number | null = null;
  private offPeakScheduled = false;
  private deferredInFlight = false;
  private deferredPausedByCancel = false;
  private deferredPaths: Set<string> = new Set();
  private manualDeferredPaths: Set<string> = new Set();
  private deferredFailures: Map<string, number> = new Map();
  private offPeakStatusCallback: ((status: OffPeakStatus) => void) | null = null;

  constructor(
    app: App,
    settings: LLMWikiSettings,
    wikiEngine: WikiEngine,
    plugin: AutoMaintainPluginHost,
    lintCallback?: () => Promise<void>
  ) {
    this.app = app;
    this.settings = settings;
    this.wikiEngine = wikiEngine;
    this.plugin = plugin;
    this.lintCallback = lintCallback || null;
    for (const p of (settings.scheduledDeferredPaths ?? []).slice(0, OFF_PEAK_DEFERRED_CAP)) {
      if (typeof p === 'string' && p.trim()) this.deferredPaths.add(p.trim());
    }
    for (const p of (settings.scheduledManualDeferredPaths ?? []).slice(0, OFF_PEAK_DEFERRED_CAP)) {
      const trimmed = typeof p === 'string' ? p.trim() : '';
      if (trimmed && this.deferredPaths.has(trimmed)) this.manualDeferredPaths.add(trimmed);
    }
  }

  setOffPeakStatusCallback(cb: ((status: OffPeakStatus) => void) | null): void {
    this.offPeakStatusCallback = cb;
    if (cb) cb(this.getOffPeakStatus());
  }

  // === File Watcher ===

  // Listen to four event types to cover all file-creation scenarios:
  // - vault.on('create')  → new files within Obsidian (Cmd+N, right-click→New)
  // - vault.on('rename')  → files MOVED into watched folder (drag in file explorer)
  // - vault.on('modify')  → content changes in watched files
  // - metadataCache.on('resolved') → external drag-drop, copy-paste from OS
  // workspace.onLayoutReady prevents startup noise from existing files.
  isWatching(): boolean {
    return this.watching || this.watchSetupPending;
  }

  private scheduleTrackedTimer(fn: () => void, ms: number): void {
    const id = window.setTimeout(() => {
      this.activeTimers.delete(id);
      fn();
    }, ms);
    this.activeTimers.add(id);
  }

  private clearTrackedTimers(): void {
    for (const id of this.activeTimers) {
      window.clearTimeout(id);
    }
    this.activeTimers.clear();
    if (this.startupTimer !== null) {
      window.clearTimeout(this.startupTimer);
      this.startupTimer = null;
    }
  }

  startWatching(): void {
    if (this.watching || this.watchSetupPending) return;
    this.watchSetupPending = true;

    this.app.workspace.onLayoutReady(() => {
      if (!this.watchSetupPending || this.watching) return;

      const createRef = this.app.vault.on('create', (file: TAbstractFile) => {
        this.onFileChanged(file);
      });
      const renameRef = this.app.vault.on('rename', (file: TAbstractFile, _oldPath: string) => {
        this.onFileChanged(file);
      });
      const modifyRef = this.app.vault.on('modify', (file: TAbstractFile) => {
        this.onFileChanged(file);
      });
      const resolvedRef = this.app.metadataCache.on('resolved', ((file: TFile) => {
        this.onFileChanged(file);
      }) as unknown as () => void);

      this.watchEventRefs = [
        { source: 'vault', ref: createRef },
        { source: 'vault', ref: renameRef },
        { source: 'vault', ref: modifyRef },
        { source: 'metadataCache', ref: resolvedRef },
      ];
      for (const entry of this.watchEventRefs) {
        this.plugin.registerEvent(entry.ref);
      }

      this.watchSetupPending = false;
      this.watching = true;
      console.debug('AutoMaintain: File watcher started (create+rename+modify+resolved)');
      const texts = TEXTS[this.settings.language];
      new Notice(texts.watcherActiveNotice, NOTICE_WATCHER);
    });
  }

  stopWatching(): void {
    // Actively unregister all 4 listeners so toggling or restarting never leaks (#1221).
    for (const entry of this.watchEventRefs) {
      if (entry.source === 'vault') {
        this.app.vault.offref?.(entry.ref);
      } else {
        this.app.metadataCache.offref?.(entry.ref);
      }
    }
    this.watchEventRefs = [];
    this.clearDebounce();
    this.pendingFiles.clear();
    this.watching = false;
    this.watchSetupPending = false;
    console.debug('AutoMaintain: File watcher stopped');
  }

  // Check if a path falls within any watched folder
  // Issue #505 — the watched-folder picker is the same FolderSuggestModal
  // the ingest command uses, so the vault root is offered and stored as `/`.
  // The previous hand-rolled comparison asked `path.startsWith('/')`, which no
  // Obsidian vault path satisfies: the entry was displayed but matched nothing.
  //
  // Delegating to the shared rule fixes that and brings the picker's own
  // exclusion along, which the root case needs — otherwise a repaired root
  // would watch `wiki/` and feed the plugin its own generated pages (#502).
  private isWatched(path: string): boolean {
    if (this.settings.watchedFolders.length === 0) return false;
    // Issue #872 — the watcher is the automatic path, and it was the one path
    // that did not consult Obsidian's "Excluded files" list. The manual folder
    // ingest asked Obsidian; the watcher did not, so a file the user had
    // excluded was ingested anyway as soon as the change came from the
    // watcher. The predicate is created once per call and asked per path; it
    // holds no state, and a missing API yields "nothing is excluded".
    const isUserIgnored = makeUserIgnorePredicate(this.app.metadataCache);
    return this.settings.watchedFolders.some(folder => {
      const trimmed = folder.replace(/\/+$/, '');
      return isIngestableSource(
        path,
        trimmed,
        trimmed.length === 0,
        this.settings.wikiFolder,
        this.app.vault.configDir,
        isUserIgnored,
      );
    });
  }

  // Avoid re-processing on repeated metadataCache events for the same file version
  private lastSeenPaths: Set<string> = new Set();

  private onFileChanged(file: TAbstractFile): void {
    // metadataCache may fire with undefined during plugin load/unload lifecycle
    if (!file) return;
    if (!this.watching) return;

    console.debug(`[AutoMaintain] event: ${file.path}, TFile: ${file instanceof TFile}`);

    if (!(file instanceof TFile)) return;
    if (!file.path.endsWith('.md')) return;

    if (!this.isWatched(file.path)) {
      console.debug(`[AutoMaintain] SKIP: ${file.path} (not watched). Watched: ${JSON.stringify(this.settings.watchedFolders)}`);
      return;
    }

    if (this.recentWrites.has(file.path)) {
      console.debug(`[AutoMaintain] SKIP: ${file.path} (recent write)`);
      return;
    }

    // metadataCache may re-fire for the same file version; dedupe by mtime
    const mtime = file.stat?.mtime || 0;
    const fileKey = `${file.path}::${mtime}`;
    if (this.lastSeenPaths.has(fileKey)) {
      console.debug(`[AutoMaintain] SKIP: ${file.path} (same mtime already seen)`);
      return;
    }
    this.lastSeenPaths.add(fileKey);
    this.scheduleTrackedTimer(() => { this.lastSeenPaths.delete(fileKey); }, 600000);

    console.debug(`[AutoMaintain] DETECTED: ${file.path}, pending: ${this.pendingFiles.size + 1}`);

    // Add to pending batch
    this.pendingFiles.set(file.path, file);

    // Track first change for max-debounce cap
    if (this.firstChangeTimestamp === 0) {
      this.firstChangeTimestamp = Date.now();
    }

    // Calculate delay with max-debounce hard cap
    const elapsed = Date.now() - this.firstChangeTimestamp;
    const delay = Math.max(0, Math.min(
      this.settings.autoWatchDebounceMs,
      this.MAX_DEBOUNCE_MS - elapsed
    ));

    // Reset debounce timer
    if (this.debounceTimer !== null) {
      window.clearTimeout(this.debounceTimer);
    }

    if (delay <= 0) {
      // Max wait exceeded, process immediately
      void this.processBatch();
    } else {
      this.debounceTimer = window.setTimeout(
        () => { void this.processBatch(); },
        delay
      );
    }
  }

  markRecentWrite(path: string): void {
    this.recentWrites.add(path);
    // Auto-expire after 120 seconds (covers slow LLM responses)
    this.scheduleTrackedTimer(() => {
      this.recentWrites.delete(path);
    }, 120000);
  }

  // Register a write that auto-maintain should not re-trigger on.
  // Called externally (e.g. from wiki-engine callbacks) for files
  // created outside the watcher→ingest flow (like ingestConversation).
  watchWrite(path: string): void {
    if (this.isWatched(path)) {
      this.markRecentWrite(path);
    }
  }

  private async processBatch(): Promise<void> {
    this.debounceTimer = null;
    this.firstChangeTimestamp = 0;
    const files = Array.from(this.pendingFiles.values());
    this.pendingFiles.clear();

    if (files.length === 0) return;

    const sourceFiles = files.filter(f => this.isWatched(f.path));
    if (sourceFiles.length === 0) return;

    // #1221: serialize auto-watch batches against manual/batch/auto ingests.
    if (this.batchInFlight || this.wikiEngine.isIngesting?.()) {
      for (const file of sourceFiles) {
        this.pendingFiles.set(file.path, file);
      }
      if (this.watching && this.debounceTimer === null) {
        const retryDelay = Math.max(200, Math.min(this.settings.autoWatchDebounceMs, 2000));
        this.debounceTimer = window.setTimeout(() => { void this.processBatch(); }, retryDelay);
      }
      return;
    }

    const texts = TEXTS[this.settings.language];

    if (this.settings.autoWatchMode === 'notify') {
      new Notice(
        texts.watchIngestNotice
          .replace('{count}', String(sourceFiles.length))
          // The palette name comes from the command table, not from the
          // message: the notice used to hardcode a translation of a command
          // that does not exist ("Ingest Sources" against the real "Ingest
          // from folder"), so every locale named a command nobody could run.
          .replace('{command}', texts.cmdIngestFolder),
        8000
      );
    } else {
      if (this.settings.scheduleEnabled) {
        const status = this.getOffPeakStatus();
        if (status.errors.length === 0) {
          if (!this.shouldDeferAutoIngest(sourceFiles, texts)) {
            this.queueFilesForOffPeak(sourceFiles);
            await this.drainDeferredBatch();
          }
          return;
        }
        new Notice(texts.offPeakInvalidWindowsNotice, 8000);
      }
      new Notice(texts.autoIngestRunning.replace('{count}', String(sourceFiles.length)), NOTICE_SHORT);

      let successCount = 0;
      let failCount = 0;

      this.batchInFlight = true;
      try {
        // #164: shared dedup context for this watcher batch — mirrors the folder
        // ingest in main.ts. Catches identical content across files in one run and
        // builds the ingested-hash snapshot once instead of per file.
        const batchCtx = this.wikiEngine.createBatchContext();

        for (const file of sourceFiles) {
          try {
            this.markRecentWrite(file.path);
            await this.wikiEngine.ingestSource(file, { batchCtx, trigger: 'auto' });
            successCount++;
          } catch (error) {
            console.error(`Auto-ingest failed for ${file.path}:`, error);
            failCount++;
          }
        }
      } finally {
        this.batchInFlight = false;
      }

      new Notice(
        texts.autoIngestComplete
          .replace('{success}', String(successCount))
          .replace('{fail}', String(failCount)),
        failCount > 0 ? 8000 : 5000
      );
    }
  }

  private clearDebounce(): void {
    if (this.debounceTimer !== null) {
      window.clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    this.firstChangeTimestamp = 0;
  }

  // === Periodic Lint ===

  schedulePeriodicLint(): void {
    if (this.lintScheduled) return;
    if (this.settings.periodicLint === 'off') return;

    const period = periodicLintPeriodMs(this.settings.periodicLint);
    if (period === undefined) {
      console.warn(
        `AutoMaintain: unknown periodicLint value "${String(this.settings.periodicLint)}", periodic lint disabled`
      );
      return;
    }

    // Issue #961: the clock measures time since the last periodic run, not time
    // since this call. `main.ts` re-arms on every settings save, and resetting
    // here is what made a `monthly` gate unreachable for anyone who saved twice
    // a month. Seeded once, then advanced only by a run.
    if (this.periodicLintBaseline === 0) {
      this.periodicLintBaseline = this.settings.lastPeriodicLintAt || Date.now();
    }
    this.lintIntervalId = this.plugin.registerInterval(
      window.setInterval(() => {
        void (async () => {
          try {
            await this.periodicLintTick(period);
          } catch (error) {
            console.error('Scheduled lint failed:', error);
          }
        })();
      }, PERIODIC_LINT_TICK_MS)
    );

    this.lintScheduled = true;
    console.debug(`AutoMaintain: Periodic lint scheduled (${this.settings.periodicLint})`);
  }

  /**
   * One timer tick. The period is compared here instead of being handed to `setInterval`, because a
   * monthly period cannot be expressed as a timer delay — see `PERIODIC_LINT_TICK_MS`.
   *
   * The in-flight guard is the second half of Issue #957: without it a lint that outlives its period
   * starts a second copy of itself, and on a large vault the two of them exhaust the heap.
   */
  private async periodicLintTick(period: number): Promise<void> {
    if (this.lintInFlight) return;
    if (Date.now() - this.periodicLintBaseline < period) return;
    if (this.isPeriodicLintBlockedByOffPeak(Date.now())) {
      console.debug('AutoMaintain: Periodic lint skipped during blocked UTC peak window');
      return;
    }

    this.lintInFlight = true;
    try {
      console.debug('AutoMaintain: Periodic lint tick...');
      await this.runLint();
    } finally {
      this.lintInFlight = false;
      this.periodicLintBaseline = Date.now();
      await this.persistPeriodicLintClock();
    }
  }

  /**
   * Write the run to settings so the next session starts where this one ended
   * (Issue #961). Best-effort on purpose: a failed write must not throw out of a
   * timer callback, and the in-memory baseline has already moved, so the run
   * itself is not lost for this session.
   */
  private async persistPeriodicLintClock(): Promise<void> {
    this.settings.lastPeriodicLintAt = this.periodicLintBaseline;
    try {
      // `saveData`, not `plugin.saveSettings()`: the plugin method also rebuilds
      // the LLM client, re-syncs the schema manager and may invalidate query
      // graphs. A clock tick must write one field and touch nothing else.
      await this.plugin.saveData(persistedSettings(this.settings));
    } catch (error) {
      console.warn('AutoMaintain: could not persist the periodic lint clock:', error);
    }
  }

  clearPeriodicLint(): void {
    if (this.lintIntervalId !== null) {
      window.clearInterval(this.lintIntervalId);
      this.lintIntervalId = null;
    }
    this.lintScheduled = false;
    console.debug('AutoMaintain: Periodic lint cleared');
  }

  private async runLint(): Promise<void> {
    // Check if any source files have changed since last lint
    const hasChanges = this.hasSourceFilesChanged();
    if (!hasChanges && this.lastLintTimestamp > 0) {
      console.debug('AutoMaintain: No source changes since last lint, skipping');
      return;
    }

    const texts = TEXTS[this.settings.language];
    new Notice(texts.scheduledLintRunning, NOTICE_SHORT);
    this.lastLintTimestamp = Date.now();

    if (this.lintCallback) {
      await this.lintCallback();
    } else {
      // Fallback: lightweight page count if no callback provided
      const pages = await this.wikiEngine.getExistingWikiPages();
      const entities = pages.filter(p => p.path.includes('/entities/')).length;
      const concepts = pages.filter(p => p.path.includes('/concepts/')).length;
      const sources = pages.filter(p => p.path.includes('/sources/')).length;

      new Notice(
        texts.wikiLintStats
          .replace('{pages}', String(pages.length))
          .replace('{entities}', String(entities))
          .replace('{concepts}', String(concepts))
          .replace('{sources}', String(sources)),
        5000
      );
    }
  }

  private hasSourceFilesChanged(): boolean {
    if (this.settings.watchedFolders.length === 0) return true; // no folders configured, always run
    const allFiles = this.app.vault.getMarkdownFiles();
    const sourceFiles = allFiles.filter(f => this.isWatched(f.path));

    for (const file of sourceFiles) {
      if (file.stat.mtime > this.lastLintTimestamp) {
        return true;
      }
    }
    return false;
  }

  // === Startup Quick Fixes ===
  // Runs low-level programmatic fixes on plugin load:
  // - Sources field normalize (Issue #81)
  // - Wiki folder structure verify
  // All operations are read-only unless a file actually needs fixing.

  private waitForStartupSettle(): Promise<boolean> {
    return new Promise<boolean>(resolve => {
      this.startupTimer = window.setTimeout(() => {
        this.startupTimer = null;
        this.startupResolve = null;
        resolve(false);
      }, 3000);
      this.startupResolve = resolve;
    });
  }

  async runStartupCheck(): Promise<void> {
    // Wait for vault to settle after startup (cancellable via stop()).
    if (await this.waitForStartupSettle()) return;

    const texts = TEXTS[this.settings.language];
    console.debug('[QuickFixes] ===== Startup quick fixes START =====');
    console.debug(`[QuickFixes] Settings: wikiFolder="${this.settings.wikiFolder}", startupCheck=${this.settings.startupCheck}, language=${this.settings.language}`);

    // ---- Phase 0 (v1.23.0): First-run Welcome note ----
    // Two-stage design so the startup-check summary Notice is NOT
    // blocked by the Welcome note's LLM translation:
    //   Stage 0a (sync): decide tier + whether Welcome is needed.
    //                    Returns the decision without any I/O.
    //   Stage 0b (fire-and-forget): if a Welcome is needed, kick off
    //                    the actual creation asynchronously. The
    //                    startup-check summary Notice (Phase 5) only
    //                    reports the Stage 0a decision; a separate
    //                    Notice fires when Stage 0b completes.
    let welcomeNeeded = false;
    try {
      // assessWelcomeNeed is SYNC (no I/O beyond a markdown file listing,
      // no LLM call). It returns the tier decision; the actual Welcome
      // creation is fire-and-forget below.
      const decision = this.assessWelcomeNeed();
      welcomeNeeded = decision.shouldCreate;
      console.debug(`[QuickFixes] Phase 0a: Welcome note ${welcomeNeeded ? 'will be created' : 'skipped'} (tier=${decision.tier})`);
      if (decision.shouldCreate) {
        // Fire-and-forget. The user gets a separate Notice when
        // the async creation completes; the startup-check summary
        // below is not blocked.
        void this.createWelcomeNoteAsync(decision);
      }
    } catch (e) {
      console.warn('[QuickFixes] Phase 0 failed:', e);
    }

    // ---- Phase 1: Wiki structure check ----
    const wikiFolder = this.settings.wikiFolder;
    const requiredFolders = [
      `${wikiFolder}/entities`,
      `${wikiFolder}/concepts`,
      `${wikiFolder}/sources`,
      `${wikiFolder}/schema`,
    ];
    let structureOk = true;
    const missingFolders: string[] = [];
    for (const folder of requiredFolders) {
      const folderObj = this.app.vault.getAbstractFileByPath(folder);
      if (!folderObj) {
        structureOk = false;
        missingFolders.push(folder);
      }
    }
    // Phase 0 (onboarding) just ran ensureWelcomeNote — if it created
    // the wikiFolder + entities/ subfolder for a fresh-vault Tier B,
    // Phase 1 should now see entities/ present. Otherwise the
    // "missingFolders" report is a true signal to the user.
    console.debug(`[QuickFixes] Phase 1: Wiki structure ${structureOk ? 'OK' : 'INCOMPLETE'}` +
      (missingFolders.length > 0 ? `, missing: ${missingFolders.join(', ')}` : ''));

    // ---- Phase 2: Sources field normalize (Issue #81) ----
    // Scans only files in wikiFolder, only writes files that need fixing.
    // Module-function shape matches Phase 3 (findIncompletePages /
    // cleanIncompletePages in src/core/incomplete-page-cleaner.ts).
    const sourcesPreserveCase = this.settings.slugCase === 'preserve';
    const { filesCleaned: sourcesFilesCleaned, entriesCleaned: sourcesEntriesCleaned } =
      await normalizeSourcesInFolder(this.app, wikiFolder, sourcesPreserveCase);

    // ---- Phase 3: Incomplete-page cleanup (Issue #170) ----
    // Scan wiki/{entities,concepts,sources} for pages whose `generation_complete`
    // flag is stuck at `false` (interrupted ingest, partial write). Archive them
    // so the user can recover from .trash if needed. Pages WITHOUT the field
    // are treated as legacy (preserved) — never wipe existing wikis on upgrade.
    let incompleteFilesScanned: number;
    let incompleteFilesArchived = 0;
    try {
      const incomplete = await findIncompletePages(this.app, wikiFolder);
      incompleteFilesScanned = incomplete.length;
      if (incomplete.length > 0) {
        incompleteFilesArchived = await cleanIncompletePages(this.app, incomplete);
        console.debug(`[QuickFixes] Phase 3: ${incompleteFilesScanned} incomplete pages found, ${incompleteFilesArchived} archived`);
      } else {
        console.debug('[QuickFixes] Phase 3: no incomplete pages found');
      }
    } catch (e) {
      console.warn('[QuickFixes] Phase 3 failed:', e);
    }

    // ---- Phase 4: Health summary (zero disk reads — metadata only, #1227) ----
    const wikiFiles = this.app.vault
      .getMarkdownFiles()
      .filter(f =>
        isIndexableWikiPath(f.path, wikiFolder)
        && this.app.metadataCache?.getFileCache(f)?.frontmatter?.type !== 'welcome',
      );
    const entities = wikiFiles.filter(f => f.path.includes('/entities/')).length;
    const concepts = wikiFiles.filter(f => f.path.includes('/concepts/')).length;
    const sources = wikiFiles.filter(f => f.path.includes('/sources/')).length;

    const indexPath = `${wikiFolder}/index.md`;
    const hasIndex = this.app.vault.getAbstractFileByPath(indexPath) !== null;
    const indexStatus = hasIndex ? '' : ' — index.md missing';
    console.debug(`[QuickFixes] Phase 4: Wiki health — ${wikiFiles.length} pages (entities=${entities}, concepts=${concepts}, sources=${sources})${indexStatus}`);

    // ---- Phase 4.5: log.md old-format auto-migration (v1.22.2) ----
    // Non-destructive: replaces the legacy single-line header with the
    // new multi-line header (which now points to Operation History Panel).
    // All existing ## [date time] entries are preserved.
    try {
      const logPath = `${wikiFolder}/log.md`;
      const existingLog = await this.wikiEngine.tryReadFile(logPath);
      // Issue #793: two languages, not one. The header is written in the wiki's
      // content language, because that is the language of the file; the command
      // name comes from the interface language, because that is the language
      // the command palette is registered in. `log-writer.ts:127` already splits
      // them. A migration that did not would rewrite every engine-written header
      // back into the interface language — and with #876's freshness check it
      // would do so on every startup, not once.
      const headerLang = this.settings.wikiLanguage ?? '';
      const commandName = (TEXTS[this.settings.language] || TEXTS.en).cmdViewHistory;
      if (existingLog && needsLogHeaderMigration(existingLog, headerLang, commandName)) {
        const migrated = migrateLogHeader(existingLog, headerLang, commandName);
        if (migrated !== null && migrated !== existingLog) {
          await this.wikiEngine.createOrUpdateFile(logPath, migrated);
          console.debug(`[QuickFixes] Phase 4.5: log.md header migrated to v1.22.2 format`);
        }
      }
    } catch (e) {
      console.warn('[QuickFixes] Phase 4.5 failed:', e);
    }

    // ---- Phase 5: Build notice ----
    //
    // v1.26.4 UX: for a healthy wiki, the notice is compact — title +
    // page-count summary + disable hint. The per-check detail lines
    // (Wiki structure / Sources normalized / incomplete pages) are
    // ONLY added when that check actually needed fixing, so a routine
    // morning startup isn't 6 lines of "everything is fine".
    const structureLabel = structureOk
      ? texts.startupCheckStructureOk
      : texts.startupCheckStructureMissing;
    const sourcesLabel = sourcesFilesCleaned > 0
      ? texts.startupCheckSourcesCleaned
          .replace('{files}', String(sourcesFilesCleaned))
          .replace('{entries}', String(sourcesEntriesCleaned))
      : texts.startupCheckSourcesClean;
    const incompleteLabel = incompleteFilesArchived > 0
      ? texts.startupCheckIncompleteArchived
          .replace('{count}', String(incompleteFilesArchived))
      : texts.startupCheckIncompleteClean;

    // welcomeNeeded reflects Phase 0a's decision (sync, before any
    // LLM call). The actual file write happens asynchronously in
    // createWelcomeNoteAsync(); a separate Notice is shown when it
    // finishes. We surface the decision here so the user sees that
    // onboarding is in progress, not the path.
    const lines: string[] = [texts.startupCheckTitle];

    // Detail lines only when the check needed fixing (not "all good").
    if (!structureOk) {
      lines.push(`${texts.startupCheckStructureLabel}: ${structureLabel}`);
    }
    if (sourcesFilesCleaned > 0) {
      lines.push(`${texts.startupCheckSourcesLabel}: ${sourcesLabel}`);
    }
    if (incompleteFilesArchived > 0) {
      lines.push(incompleteLabel);
    }
    if (welcomeNeeded) {
      lines.push(texts.startupCheckWelcomePending ?? 'Welcome note: generating in background (you will get a Notice when it finishes).');
    }
    lines.push(texts.startupCheckSummary
      .replace('{pages}', String(wikiFiles.length))
      .replace('{entities}', String(entities))
      .replace('{concepts}', String(concepts))
      .replace('{sources}', String(sources)));
    lines.push(texts.startupCheckDisableHint);

    const summary = lines.join('\n');

    console.debug('[QuickFixes] Notice payload:\n' + summary.split('\n').map(l => '  ' + l).join('\n'));
    console.debug('[QuickFixes] ===== Startup quick fixes COMPLETE =====');

    // v1.23.0 follow-up: QuickFixes always runs (the old `startupCheck`
    // toggle is now permanently on). The user-facing control is now
    // `startupCheckNoticeLevel` — 'visible' shows the summary Notice
    // (existing behavior), 'silent' only logs to console + records an
    // entry for the Operation History Panel (added below when implemented).
    if (this.settings.startupCheckNoticeLevel === 'visible') {
      new Notice(summary, 10000);  // 10s — give user time to read
    } else {
      console.debug('[QuickFixes] Notice suppressed by startupCheckNoticeLevel=silent');
    }
  }

  // === Phase 0: Onboarding Welcome Note (v1.23.0) ===

  /**
   * Phase 0a of runStartupCheck. **SYNC — returns a decision without
   * any I/O or LLM call.** The caller uses this to decide whether
   * to launch the async creation path; the startup-check summary
   * Notice is built from this synchronous decision and is therefore
   * not blocked by Welcome's LLM translation.
   *
   * Pure local logic: probes the vault via listMarkdown (fast
   * filesystem walk) and looks at whether an llmClient is wired up
   * to decide the tier. The full ensure-welcome-note pipeline runs
   * in createWelcomeNoteAsync().
   */
  private assessWelcomeNeed(): { shouldCreate: boolean; tier: 'A-empty-vault' | 'B-existing-vault' | 'C-existing-wiki' } {
    const wikiFolder = this.settings.wikiFolder || 'wiki';
    const llmClient = this.plugin.llmClient ?? null;
    // Quick vault probe (no I/O beyond a markdown file listing).
    const allMd = this.app.vault.getMarkdownFiles().map(f => ({
      path: f.path, title: f.basename, size: f.stat?.size ?? 0,
    }));
    const wikiPages = allMd.filter(c => c.path.startsWith(`${wikiFolder}/`));
    const hasWikiFolder = wikiPages.length > 0;
    const wikiPageCount = wikiPages.length;
    const vaultMdCount = allMd.length;

    // Mirror tier-detection logic (the "lite" version — no LLM call
    // involved, so we can run it sync).
    let tier: 'A-empty-vault' | 'B-existing-vault' | 'C-existing-wiki';
    let shouldCreate: boolean;
    if (vaultMdCount === 0) {
      tier = 'A-empty-vault';
      shouldCreate = !!llmClient;  // Tier A creates Welcome when LLM is on (D8 + v1.23.0 follow-up)
    } else if (hasWikiFolder && wikiPageCount > 0) {
      tier = 'C-existing-wiki';
      shouldCreate = false;
    } else {
      tier = 'B-existing-vault';
      shouldCreate = true;
    }
    return { shouldCreate, tier };
  }

  /**
   * Phase 0b of runStartupCheck. **Fire-and-forget** — call sites
   * discard the returned Promise. The LLM translation can take
   * 5-15 seconds on a thinking-capable model, and the startup-check
   * summary Notice must not be blocked.
   *
   * Posts a separate Notice on completion (success OR failure) so
   * the user sees the outcome without having to wait for the
   * summary Notice.
   */
  private async createWelcomeNoteAsync(decision: { tier: string }): Promise<void> {
    console.debug(`[QuickFixes] Phase 0b: starting async Welcome creation (tier=${decision.tier})`);
    // Fire a "generating" Notice so the user knows the work is in
    // progress (vs. silently failing). Use NOTICE_NORMAL (5s) so it
    // doesn't conflict with the startup-check summary Notice.
    const generatingMsg = TEXTS[this.settings.language].welcomeNoteGenerating
      ?? 'Welcome note: generating in background...';
    new Notice(generatingMsg, 5000);

    try {
      const result = await this.runOnboardingPhase();
      console.debug(`[QuickFixes] Phase 0b: runOnboardingPhase returned. welcomeNotePath=${result.welcomeNotePath ?? 'NONE'}, tier=${result.tier}, shouldCreateWelcomeNote=${result.action.shouldCreateWelcomeNote}, localizeResult.localized=${result.localizeResult?.localized ?? 'n/a'}, localizeResult.error=${result.localizeResult?.error ?? 'n/a'}`);
      if (result.welcomeNotePath) {
        const okMsg = TEXTS[this.settings.language].welcomeNoteRecreated
          ?.replace('{path}', result.welcomeNotePath)
          ?? `Welcome note created at ${result.welcomeNotePath}`;
        new Notice(okMsg, 5000);
      } else {
        const noMsg = TEXTS[this.settings.language].welcomeNoteNotRecreated
          ?? 'Welcome note was not created. Check LLM configuration.';
        new Notice(noMsg, 5000);
      }
    } catch (e) {
      console.error('[QuickFixes] Phase 0b (async Welcome) failed:', e);
      const errMsg = TEXTS[this.settings.language].welcomeNoteGenerationFailed
        ? TEXTS[this.settings.language].welcomeNoteGenerationFailed.replace('{error}', e instanceof Error ? e.message : String(e))
        : `Welcome note generation failed: ${e instanceof Error ? e.message : String(e)}`;
      new Notice(errMsg, 5000);
    }
  }

  /**
   * Full ensure-welcome-note pipeline. Used by both createWelcomeNoteAsync
   * (background) and the recreateWelcomeNote command-palette entry
   * (user-initiated). forceRecreate=true bypasses the Tier C short-circuit (#268).
   */
  private async runOnboardingPhase(forceRecreate = false): Promise<EnsureResult> {
    const vault = this.makeVaultAdapter();
    const llmClient = this.plugin.llmClient ?? null;
    return ensureWelcomeNote({
      vault,
      settings: {
        wikiFolder: this.settings.wikiFolder || 'wiki',
        createWelcomeNote: this.settings.createWelcomeNote,
      },
      targetLanguage: this.settings.wikiLanguage || 'en',
      createdAt: localDateStamp(),
      // smokeTestProbe wraps the sync probe in a resolved Promise so
      // the ensure-welcome-note signature is satisfied.
      smokeTestProbe: async () => this.probeLlm(),
      llmClient: llmClient ?? undefined,
      model: resolveModelForTask(this.settings, 'ingest'),
      forceRecreate,
    });
  }

  /**
   * v1.23.0 Phase 5.1.5 → followup: command-palette entry to delete and
   * re-create the Welcome note with current vault state + LLM config.
   * Used when the user changes wikiFolder or wants a freshly-localized
   * copy.
   */
  async recreateWelcomeNote(): Promise<void> {
    const wikiFolder = this.settings.wikiFolder || 'wiki';
    const wikiLanguage = this.settings.wikiLanguage || 'en';
    // Delete BOTH the legacy "Welcome.md" (pre-i18n installs) and the
    // localized filename, so the Recreate command works regardless of
    // which one the user already has.
    const candidates = [
      `${wikiFolder}/${getWelcomeFileName(wikiLanguage)}.md`,
      `${wikiFolder}/Welcome.md`,  // legacy pre-i18n fallback
    ];
    for (const p of candidates) {
      const existing = this.app.vault.getAbstractFileByPath(p);
      if (existing && existing instanceof TFile) {
        try {
          await this.app.fileManager.trashFile(existing);
        } catch (e) {
          console.error(`Failed to delete existing Welcome note at ${p}:`, e);
          new Notice(
            `${TEXTS[this.settings.language].operationFailed ?? 'Operation failed: '}` +
              (e instanceof Error ? e.message : String(e)),
            0
          );
          return;
        }
      }
    }
    const result = await this.runOnboardingPhase(true);
    if (result.welcomeNotePath) {
      // Show a 5s auto-dismissing confirmation (NOT 0 — that would be
      // sticky). Use NOTICE_NORMAL for transient feedback.
      new Notice(
        `${TEXTS[this.settings.language].welcomeNoteRecreated?.replace('{path}', result.welcomeNotePath) ?? `Welcome note recreated at ${result.welcomeNotePath}`}`,
        5000
      );
    } else {
      new Notice(
        TEXTS[this.settings.language].welcomeNoteNotRecreated ??
          'Welcome note was not recreated. Check LLM configuration.',
        5000
      );
    }
  }

  /**
   * Build a VaultAdapter over the real Obsidian vault. Captures the
   * vault at call-time so vault changes during plugin lifetime are
   * reflected.
   */
  private makeVaultAdapter(): VaultAdapter {
    return {
      exists: async (path: string): Promise<boolean> => {
        return this.app.vault.getAbstractFileByPath(path) !== null;
      },
      getMarkdownFiles: async (): Promise<string[]> => {
        return this.app.vault.getMarkdownFiles().map(f => f.path);
      },
      create: async (path: string, content: string): Promise<void> => {
        const folder = path.includes('/') ? path.substring(0, path.lastIndexOf('/')) : '';
        if (folder && !this.app.vault.getAbstractFileByPath(folder)) {
          await this.app.vault.createFolder(folder);
        }
        await this.app.vault.create(path, content);
      },
    };
  }

  /**
   * Local-only LLM configuration probe for the Welcome note's
   * "Configuration Test" section. PURE-LOCAL — does NOT send a real
   * LLM request. We check that the configuration fields are
   * populated; the actual LLM reachability is verified the first time
   * the user runs an ingest / query / lint (which uses the same
   * llmClient that the Welcome translation would use).
   *
   * Why no real call:
   *   1. Avoids burning tokens on every onload just to show a "✅ OK"
   *      indicator. The user's real business call (ingest) is the
   *      proof of life.
   *   2. Thinking-capable models can return empty content for tiny
   *      `max_tokens: 1` probes, which produces a misleading
   *      "⚠️ Failed" even when the user's setup is correct.
   *   3. Keeps the probe independent of LLMClient interface quirks
   *      (no need to invent a max_tokens / enableThinking value).
   *
   * Returns the provider/model name on success, or a structured
   * error message naming the missing field on failure. Never throws
   * — ensure-welcome-note wraps this with try/catch anyway, but
   * defensive-by-default is cheaper.
   */
  private probeLlm(): { ok: boolean; provider?: string; model?: string; error?: string } {
    const llmClient = this.plugin.llmClient ?? null;
    if (!llmClient) {
      return { ok: false, error: 'LLM client not configured. Open Settings → LLM Provider.' };
    }
    // ollama / lmstudio accept empty API key (same gate as initializeLLMClient)
    if (!resolveProviderApiKey(
      { apiKey: this.settings.apiKey, providerApiKeySecretId: this.settings.providerApiKeySecretId },
      this.app.secretStorage,
    ) && !isLocalNoKeyProvider(this.settings.provider)) {
      return { ok: false, error: 'API key not configured.' };
    }
    if (!this.settings.model) {
      return { ok: false, error: 'Model not selected.' };
    }
    return {
      ok: true,
      provider: this.settings.provider,
      model: resolveModelForTask(this.settings, 'ingest'),
    };
  }

  // === Full Stop ===

  // === Off-Peak Scheduling (#295) ===

  private getParsedOffPeakWindows(): ReturnType<typeof parseUtcWindows> {
    return parseUtcWindows(this.settings.allowedUtcWindows ?? '');
  }

  private isPeriodicLintBlockedByOffPeak(nowMs: number): boolean {
    if (!this.settings.scheduleEnabled || !this.settings.scheduleGatePeriodicLint) return false;
    const { windows, errors } = this.getParsedOffPeakWindows();
    if (errors.length > 0 || windows.length === 0) return false;
    return !isInAllowedWindow(nowMs, windows);
  }

  getOffPeakStatus(nowMs = Date.now()): OffPeakStatus {
    const { windows, errors } = this.getParsedOffPeakWindows();
    const waitingForWindow = this.settings.scheduleEnabled === true
      && errors.length === 0
      && !isInAllowedWindow(nowMs, windows);
    const nextAllowedAt = errors.length > 0 ? null : nextAllowedWindowStart(nowMs, windows);
    const spentToday = resolveDailyCount(
      this.settings.scheduledRunUtcDate,
      this.settings.scheduledFilesRunToday,
      nowMs,
    );
    return {
      pendingCount: this.deferredPaths.size,
      waitingForWindow,
      nextAllowedAt,
      spentToday,
      dailyCap: this.settings.maxScheduledFilesPerDay ?? 0,
      errors,
      pausedByCancel: this.deferredPausedByCancel,
    };
  }

  private emitOffPeakStatus(): void {
    this.offPeakStatusCallback?.(this.getOffPeakStatus());
  }

  private async persistOffPeakState(nowMs = Date.now()): Promise<void> {
    const resolvedCount = resolveDailyCount(
      this.settings.scheduledRunUtcDate,
      this.settings.scheduledFilesRunToday,
      nowMs,
    );
    this.settings.scheduledDeferredPaths = [...this.deferredPaths].slice(0, OFF_PEAK_DEFERRED_CAP);
    this.settings.scheduledManualDeferredPaths = [...this.manualDeferredPaths]
      .filter(p => this.deferredPaths.has(p))
      .slice(0, OFF_PEAK_DEFERRED_CAP);
    this.settings.scheduledRunUtcDate = utcDateStamp(nowMs);
    this.settings.scheduledFilesRunToday = resolvedCount;
    try {
      await this.plugin.saveData(persistedSettings(this.settings));
    } catch (error) {
      console.warn('AutoMaintain: could not persist off-peak scheduler state:', error);
    }
    this.emitOffPeakStatus();
  }

  private shouldDeferAutoIngest(
    sourceFiles: TFile[],
    texts: {
      offPeakInvalidWindowsNotice: string;
      offPeakDeferredNoWindowNotice: string;
      offPeakDeferredNotice: string;
    },
  ): boolean {
    if (!this.settings.scheduleEnabled) return false;
    const nowMs = Date.now();
    const status = this.getOffPeakStatus(nowMs);
    if (status.errors.length > 0) {
      new Notice(texts.offPeakInvalidWindowsNotice, 8000);
      return false;
    }
    const overCap = !isWithinDailyCap(status.spentToday, status.dailyCap);
    if (!status.waitingForWindow && !overCap && !this.deferredPausedByCancel) return false;

    const { added } = this.queueFilesForOffPeak(sourceFiles);
    const nextText = status.nextAllowedAt !== null
      ? formatUtcClock(status.nextAllowedAt)
      : '—';
    const langTexts = TEXTS[this.settings.language];
    const notice = this.deferredPausedByCancel
      ? langTexts.offPeakPausedNotice
          .replace('{count}', String(this.deferredPaths.size))
          .replace('{command}', langTexts.cmdRunDeferredOffPeakNow)
      : status.nextAllowedAt === null
        ? texts.offPeakDeferredNoWindowNotice.replace('{count}', String(this.deferredPaths.size))
        : texts.offPeakDeferredNotice
            .replace('{count}', String(added || sourceFiles.length))
            .replace('{time}', nextText);
    new Notice(notice, 12000);
    return true;
  }

  queueFilesForOffPeak(
    files: TFile[],
    options: { manual?: boolean } = {},
  ): { added: number; capped: number } {
    let added = 0;
    let capped = 0;
    for (const file of files) {
      if (this.deferredPaths.has(file.path)) {
        if (options.manual) this.manualDeferredPaths.add(file.path);
        continue;
      }
      if (this.deferredPaths.size >= OFF_PEAK_DEFERRED_CAP) {
        capped++;
        continue;
      }
      this.deferredPaths.add(file.path);
      if (options.manual) this.manualDeferredPaths.add(file.path);
      added++;
    }
    void this.persistOffPeakState();
    return { added, capped };
  }

  scheduleOffPeakDrain(): void {
    if (this.offPeakScheduled) return;
    if (!this.settings.scheduleEnabled) return;
    this.offPeakIntervalId = this.plugin.registerInterval(
      window.setInterval(() => {
        void this.drainDeferredBatch().catch((error) => {
          console.error('Off-peak drain tick failed:', error);
        });
      }, OFF_PEAK_TICK_MS),
    );
    this.offPeakScheduled = true;
    this.emitOffPeakStatus();
  }

  clearOffPeakScheduler(): void {
    if (this.offPeakIntervalId !== null) {
      window.clearInterval(this.offPeakIntervalId);
      this.offPeakIntervalId = null;
    }
    this.offPeakScheduled = false;
    this.emitOffPeakStatus();
  }

  getDeferredPaths(): string[] {
    return [...this.deferredPaths];
  }

  clearDeferredQueue(): number {
    const cleared = this.deferredPaths.size;
    if (cleared === 0 && !this.deferredPausedByCancel) return 0;
    this.deferredPaths.clear();
    this.manualDeferredPaths.clear();
    this.deferredFailures.clear();
    this.deferredPausedByCancel = false;
    void this.persistOffPeakState();
    return cleared;
  }

  async runDeferredNow(): Promise<void> {
    if (this.deferredPaths.size === 0) {
      new Notice(TEXTS[this.settings.language].offPeakQueueEmptyNotice, NOTICE_SHORT);
      return;
    }
    this.deferredPausedByCancel = false;
    this.deferredFailures.clear();
    await this.drainDeferredBatch({ ignoreWindow: true, ignoreCap: true });
  }

  async drainDeferredBatch(
    options: { ignoreWindow?: boolean; ignoreCap?: boolean } = {},
  ): Promise<{ success: number; fail: number; remaining: number }> {
    if (
      this.deferredInFlight
      || this.deferredPaths.size === 0
      || !this.plugin.llmClient
      || this.wikiEngine.isIngesting?.()
    ) {
      return { success: 0, fail: 0, remaining: this.deferredPaths.size };
    }
    if (
      !options.ignoreWindow
      && (
        !this.settings.scheduleEnabled
        || this.deferredPausedByCancel
        || (!this.settings.autoWatchSources && this.manualDeferredPaths.size === 0)
      )
    ) {
      this.emitOffPeakStatus();
      return { success: 0, fail: 0, remaining: this.deferredPaths.size };
    }
    const { windows, errors } = this.getParsedOffPeakWindows();
    if (!options.ignoreWindow && (errors.length > 0 || !isInAllowedWindow(Date.now(), windows))) {
      this.emitOffPeakStatus();
      return { success: 0, fail: 0, remaining: this.deferredPaths.size };
    }

    const dailyCap = this.settings.maxScheduledFilesPerDay ?? 0;
    this.deferredInFlight = true;
    let success = 0;
    let fail = 0;
    const droppedPaths: string[] = [];
    try {
      const batchCtx = this.wikiEngine.createBatchContext();
      const snapshot = [...this.deferredPaths];
      for (const path of snapshot) {
        // Cleared while an earlier note was running (#1262).
        if (!this.deferredPaths.has(path)) continue;
        const nowMs = Date.now();
        if (!options.ignoreWindow && !isInAllowedWindow(nowMs, windows)) break;
        if (!options.ignoreWindow && !this.settings.autoWatchSources && !this.manualDeferredPaths.has(path)) {
          continue;
        }
        const spent = resolveDailyCount(this.settings.scheduledRunUtcDate, this.settings.scheduledFilesRunToday, nowMs);
        if (!options.ignoreCap && !isWithinDailyCap(spent, dailyCap)) break;

        const target = this.app.vault.getAbstractFileByPath(path);
        if (!(target instanceof TFile)) {
          this.deferredPaths.delete(path);
          this.manualDeferredPaths.delete(path);
          this.deferredFailures.delete(path);
          continue;
        }
        try {
          this.markRecentWrite(target.path);
          await this.wikiEngine.ingestSource(target, { batchCtx, trigger: 'auto' });
          if (this.wikiEngine.wasCancelled) {
            // Nothing is left to pause when the queue was cleared mid-run
            // (#1262 follow-up). The next queued note must run normally.
            if (this.deferredPaths.size === 0) break;
            this.deferredPausedByCancel = true;
            const langTexts = TEXTS[this.settings.language];
            new Notice(
              langTexts.offPeakPausedNotice
                .replace('{count}', String(this.deferredPaths.size))
                .replace('{command}', langTexts.cmdRunDeferredOffPeakNow),
              12000,
            );
            break;
          }
          success++;
          this.deferredPaths.delete(path);
          this.manualDeferredPaths.delete(path);
          this.deferredFailures.delete(path);
          this.settings.scheduledRunUtcDate = utcDateStamp(nowMs);
          this.settings.scheduledFilesRunToday = spent + 1;
          await this.persistOffPeakState(nowMs);
        } catch (error) {
          console.error(`Off-peak ingest failed for ${path}:`, error);
          fail++;
          if (isTransientOrConnectionFailure(error)) {
            break;
          }
          // Cleared while this note was running — do not re-queue it (#1262).
          if (!this.deferredPaths.has(path)) {
            await this.persistOffPeakState(nowMs);
            continue;
          }
          this.recordDeferredFailure(path, nowMs, spent, droppedPaths);
          await this.persistOffPeakState(nowMs);
        }
      }
      await this.persistOffPeakState();
    } finally {
      this.deferredInFlight = false;
      this.emitOffPeakStatus();
    }

    const remaining = this.deferredPaths.size;
    if (success > 0 || fail > 0) {
      const langTexts = TEXTS[this.settings.language];
      const droppedSuffix = droppedPaths.length > 0
        ? ` ${langTexts.offPeakDroppedSuffix
            .replace('{max}', String(AutoMaintainManager.OFF_PEAK_MAX_FILE_RETRIES))
            .replace('{paths}', droppedPaths.join(', '))}`
        : '';
      new Notice(
        langTexts.offPeakDrainSummaryNotice
          .replace('{success}', String(success))
          .replace('{fail}', String(fail))
          .replace('{remaining}', String(remaining))
          + droppedSuffix,
        droppedPaths.length > 0 ? 15000 : 8000,
      );
    }
    return { success, fail, remaining };
  }

  private recordDeferredFailure(
    path: string,
    nowMs: number,
    spent: number,
    droppedPaths: string[],
  ): void {
    // Count non-transient attempts toward the daily cap, move failed notes
    // to the back of the queue so good notes behind them are not starved
    // across restarts, and drop after repeated failures (#1238).
    this.settings.scheduledRunUtcDate = utcDateStamp(nowMs);
    this.settings.scheduledFilesRunToday = spent + 1;
    const attempts = (this.deferredFailures.get(path) ?? 0) + 1;
    if (attempts >= AutoMaintainManager.OFF_PEAK_MAX_FILE_RETRIES) {
      this.deferredPaths.delete(path);
      this.manualDeferredPaths.delete(path);
      this.deferredFailures.delete(path);
      droppedPaths.push(path);
    } else {
      this.deferredFailures.set(path, attempts);
      this.deferredPaths.delete(path);
      this.deferredPaths.add(path);
    }
  }

  stop(): void {
    this.stopWatching();
    this.clearPeriodicLint();
    this.clearOffPeakScheduler();
    this.clearDebounce();
    this.clearTrackedTimers();
    if (this.startupResolve) {
      const resolve = this.startupResolve;
      this.startupResolve = null;
      resolve(true);
    }
    this.pendingFiles.clear();
  }
}
