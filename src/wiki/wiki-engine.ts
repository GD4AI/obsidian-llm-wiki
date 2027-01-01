// Wiki Engine — Core Wiki ingestion and management logic.
// Orchestrates sub-modules: SourceAnalyzer, PageFactory, ConversationIngestor,
// LintFixer, ContradictionManager, and system-prompts.

import { App, TFile, TFolder, Notice, normalizePath } from 'obsidian';
import {
  LLMWikiSettings,
  LLMClient,
  SourceAnalysis,
  ContradictionInfo,
  PageMove,
  IngestReport,
  IngestStage,
  IngestOptions,
  ReindexRunState,
  BatchRequirementsContext,
  EngineContext,
  WikiPageRef,
  VALID_SOURCE_TAGS,
  DEFAULT_SOURCE_TAG,
  WriteIntent,
  FULL_WRITE_INTENT,
  LOG_WRITE_INTENT,
  RAW_WRITE_INTENT,
  STAMP_WRITE_INTENT,
  ConversionAssetsReport,
} from '../types';
import { PROMPTS } from '../prompts';
import { getText } from '../core/i18n';
import { applyPageGuard } from './page-write-guard';
import { buildRepetitionPenaltyHint } from '../core/repetition-penalty-hint';
import { formatTaskUsage, snapshotTaskUsage, taskUsageSince } from '../core/llm-task-usage';
import { TEXTS } from '../texts';
import { renderTemplate } from '../core/template-renderer';
import { slugify, filterRedundantAliases, resolveMinAliasLength } from '../core/slug';
import { wrapUntrustedBlock } from '../core/prompt-fence';
import { shapeRelatedLists, kindOf, nameKey } from '../core/related-shaping';
import { addCoCitationPage, buildCoCitationGraph, coCitationCandidates, type CoCitationGraph } from '../core/co-citation';
import { withAbortSignal } from '../core/llm-abort';
import { isInSourceScope } from '../core/folder-scope';
import { resolveSourceSlug } from '../core/source-slug';
import { assetFolderFor, assetFolderSegment, imageTargetsIn, persistConversionAssets, rewriteCachedAssetReferences } from '../core/conversion-assets';
import type { ConversionResult } from '../core/pdf-conversion-types';
import { parseFrontmatter, upsertFrontmatterField, mergeFrontmatterArrayField, replaceFrontmatterArrayField, extractBody, enforceFrontmatterConstraints } from '../core/frontmatter';
import { setGenerationComplete } from '../core/incomplete-page-cleaner';
import { convertPdfToMarkdown, UnsupportedProviderError, EncryptedPdfError } from './pdf-converter';
import { MineruPdfError, MINERU_PHASE_KEY } from '../platform/mineru-converter';
import { hashBody, checkContentRequirements } from '../core/source-requirements';
import { linkReducedBody } from '../core/ingest-state';
import { ingestModeOf, resolveGranularity } from '../core/granularity';
import { resolveModelForTask } from '../core/model-resolver';
import type { SourceRejection } from '../core/source-requirements';
// v1.25.1 Phase C-PR1: detectRateLimitFailures is invoked exclusively by runBatchedWithRetry (engine-internals/page-batch-runner.ts).
import { formatRateLimitNotice } from '../core/rate-limit';
import { extractSourceTags } from '../core/arrays';
import { buildVaultResolver } from '../core/related-link-corrector';
import { gateCandidates, applyCoverageThreshold, applyOutcomeTable, type StubCandidate } from '../core/candidate-gate';
import { buildStubIdentityResolver, createDissentStubs, stubPath } from './page-factory/stub-page';
import { selectDomains } from '../core/domain-axis'; // domain axis stages 3-5 (#568)
import { CanonicalIndex, type CanonicalNote } from '../core/canonical-index';
import {
  appendDeferredSourceSection,
  filterValidCanonicalFolders,
  formatCanonicalNoteLink,
  planCanonicalDeferrals,
  retargetDeferredRelatedLinks,
  type DeferredCandidate,
} from '../core/canonical-deferral';
import { activeVocabulary, activeVocabularyLists, domainVocabulary as domainVocabularyOf } from '../core/vocabulary';
import { getSourceLanguage, isCrossLanguage } from '../core/source-language';
import { cleanMarkdownResponse } from '../core/markdown';
import { stampSourcePageHead } from './source-page-head';
import { injectMentionsSection } from '../core/mentions-injector';
import { injectEmbeddedImageEvidenceSection } from '../core/embedded-image-evidence';
import { SchemaManager, SchemaTask } from '../schema/schema-manager';
import {
  buildSystemPrompt,
  getSectionLabels,
  getSourcePageHeadLabels,
  applySectionLabels,
} from './system-prompts';
import { WikiPageIndex } from './lint/get-existing-pages';
import { correctRelatedLinkPrefixes, repointFolderTypedLinks } from '../core/related-link-corrector';
import { fixDeadLink, DEAD_LINK_SOURCE_WRITE_INTENT, DEAD_LINK_STUB_WRITE_INTENT } from './lint/fix-dead-link';
import { fillEmptyPage } from './lint/fill-empty-page';
import { deleteEmptyStubs, type DeleteEmptyStubsResult } from './lint/delete-empty-stubs';
import { linkOrphanPage } from './lint/link-orphan';
import { mergeDuplicatePages } from './lint/merge-duplicates';
import { fixPollutedPage } from './lint/fix-polluted-page';
import { ContradictionManager } from './contradictions';
// v1.25.1 Phase C-PR1: buildLogHeader moved into LogWriter.
import { UNIVERSAL_LINK_CONSTRAINTS } from './prompts/constraints';
import { SourceAnalyzer } from './source-analyzer';
import { NOTICE_ABORT, NOTICE_RATE_LIMIT, NOTICE_NORMAL, NOTICE_SHORT, INGESTED_HASHES_TTL_MS, COMPATIBLE_SOURCE_EXTENSIONS, MINERU_API_TOKEN_SECRET_ID, MINERU_CONVERSION_EXTENSIONS, MINERU_MAX_PDF_MB, MINERU_MAX_PDF_PAGES, RELATED_BUDGET, CO_CITATION_SPECIFICITY, WIKI_SUBFOLDERS } from '../constants';
import { PageFactory } from './page-factory';
import { ConversationIngestor, ConversationOrchestration, formatConversation, ConversationHistory } from './conversation-ingest';
import { edgesForPage, type Graph } from '../core/build-graph';
import { runBatchedWithRetry } from './engine-internals/page-batch-runner';
import { GraphCache, type GraphPageLoader } from './engine-internals/graph-cache';
import { IndexGenerator } from './engine-internals/index-generator';
import { LogWriter } from './engine-internals/log-writer';
import { dedupPages, recordUpdatedPage } from './engine-internals/dedup-pages';
import { localDateStamp } from '../core/format';
import { generatePageText } from '../core/generation-ceiling';

/**
 * Issue #173 Symptom B: drop exact-string duplicates from a page-path list
 * while preserving first-occurrence order. Used to dedup `analysis.created_pages`
 * before assembling the IngestReport so a duplicate surface-form (e.g. two
 * "intelligent-xtraction-and-processing" entries from one batch) does not
 * inflate the report count or the "Created" listing.
 *
 * v1.25.1 Phase C-PR1: re-exported from engine-internals/dedup-pages.ts.
 * WikiEngine callers see no API change.
 */
export { dedupPages } from './engine-internals/dedup-pages';

/**
 * Walk the `error.cause` chain to find the deepest meaningful message.
 *
 * v1.25.0 PR3 follow-up #6 (Bug B, e2e 2026-07-17): Vercel AI SDK v6 wraps
 * provider rejections in `AI_APICallError`, whose top-level message reads
 * `"AI_APICallError: Failed to deserialize the JSON body into the target
 * type: messages[1]: unknown variant \`file\`, expected \`text\`"`. The
 * actual provider-level rejection phrase (in this case `unknown variant
 * \`file\`, expected \`text\``) lives in `error.cause.message`. Flattening
 * to top-level loses it; inspecting only `error.message` causes the
 * classifier to miss obvious PDF-shape errors and surface a raw
 * `errorIngestFailed` toast instead of the localized PDF guidance.
 *
 * Returns the deepest provider-level message we can find, falling back to
 * the top-level message when the chain is empty or generic. Hard cap on
 * depth (4) prevents cycle-induced hangs.
 */
export function inspectCauseChain(error: unknown): string {
  const seen = new Set<unknown>();
  let current: unknown = error;
  let deepest = errorToString(current);
  for (let i = 0; i < 4; i++) {
    if (!(current instanceof Error)) break;
    const next = (current as { cause?: unknown }).cause;
    if (next === undefined || next === null || seen.has(next)) break;
    seen.add(next);
    const nextMessage = errorToString(next);
    if (nextMessage) {
      deepest = nextMessage;
    }
    current = next;
  }
  return deepest;
}

function errorToString(value: unknown): string {
  if (value instanceof Error) return value.message;
  // Use the value's own primitive stringification (boolean / number),
  // but avoid the default Object.toString "useful only for debugging" path
  // for plain objects — ES2023 doesn't expose a clean gate here, so we
  // gate on typeof and return an empty string otherwise (callers
  // tolerate empty strings and will fall back to top-level message).
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
}

// v1.25.1 Phase C-PR1: setsEqual moved to engine-internals/graph-cache.ts
// (private to GraphCache). Removed from wiki-engine.ts to avoid duplicate export;
// no external callers — see git grep before this change.

// Issue #496: on a source page the Mentions section IS the payload, so its
// total budget is raised above the formatter's 500-char default — the same
// default that would otherwise ellipsize exactly what this route preserves.
// The 2,000 figure was a guess (#1054): on a 4.9 KB note it filled before
// 25 % of the note's values survived, so the verbatim-hit channel was
// starved of evidence. Raised to 3,000 by maintainer decision after the
// #1054 review sweep (2026-11-17) — quotes are dropped whole past the
// budget, never sliced.
const SOURCE_PAGE_MENTIONS_MAX_CHARS = 3000;

export class WikiEngine {
  private app: App;
  settings: LLMWikiSettings;
  private llmClient: LLMClient | null;
  private getLLMClient: () => LLMClient | null;
  private schemaManager: SchemaManager;
  private onFileWrite: ((path: string) => void) | null;
  /** Sink for the merge triage's contradictions during one ingestSource run; null outside of one. */
  private triageContradictions: ContradictionInfo[] | null = null;
  /**
   * Sink for the merge triage's contradictions during one conversation save.
   * Kept apart from `triageContradictions` (#1230): a conversation save and an
   * ingest can overlap, and each report must read only its own list.
   */
  private conversationContradictions: ContradictionInfo[] = [];
  /**
   * Which stage the current run is in (#1058 D2-8). Read when a run fails, so
   * the report names the step instead of only the provider's message. Cleared at
   * the start of every run and left unset on cancel: a cancelled run did not fail
   * in a stage.
   */
  private ingestStage: IngestStage | undefined;
  /**
   * Pages a classification decision moved during the current run (#677).
   *
   * `path-resolution.ts` reports the move through `EngineContext.onPageMoved`
   * because the rename happens below the page factory, and `updateLog` consumes
   * the list so the entry names the move. Cleared when consumed and again at the
   * end of the run, so a failed run cannot leave its moves on the next entry.
   */
  private pendingMoves: PageMove[] = [];
  private onProgress: ((message: string) => void) | null;
  private onDone: ((report: IngestReport) => void) | null;
  /**
   * #164: invoked when an interactive ingest hits a duplicate. Returns true to
   * re-ingest anyway, false to skip. Wired by main.ts to a confirmation modal;
   * left null for non-interactive (folder/watcher) ingest, which auto-skips.
   */
  onConfirmReingest: ((file: TFile, rejection: SourceRejection) => Promise<boolean>) | null = null;

  private contradictionManager: ContradictionManager;
  private sourceAnalyzer: SourceAnalyzer;
  private pageFactory: PageFactory;
  private conversationIngestor: ConversationIngestor;
  private ingestInFlight = false;
  private abortController: AbortController | null = null;
  private lintAbortController: AbortController | null = null;
  wasCancelled = false;
  private onIngestionStart: ((filename?: string) => void) | null = null;
  private onIngestionEnd: (() => void) | null = null;
  private onLintStart: (() => void) | null = null;
  private onLintEnd: (() => void) | null = null;
  private onStatusBarUpdate: ((text: string) => void) | null = null;
  // The wiki page index, held per file across calls. Replaces the 5-second TTL
  // snapshot that every write dropped whole (Issue #662).
  private pageIndex!: WikiPageIndex;
  private readonly INGESTED_HASHES_TTL_MS = INGESTED_HASHES_TTL_MS;
  // #164: ingested content-hash snapshot. This cache owns INGESTED_HASHES_TTL_MS
  // now, and is still invalidated on every write, so back-to-back single-file
  // ingests don't re-walk the vault.
  private ingestedHashesCache: Set<string> | null = null;
  private ingestedHashesCacheTime = 0;
  // v1.24.0 Bug A: shared graph cache for PPR — built lazily from loaded page
  // content, invalidated on every vault write via invalidatePageCaches.
  // v1.25.1 Phase C-PR1: extracted to engine-internals/graph-cache.ts;
  // WikiEngine keeps a private holder + facade methods for backward compat.
  private graphCache!: GraphCache;
  /**
   * Issue #729 Phase 1: the co-citation graph for the current ingest run.
   *
   * `graphCache` is invalidated on every vault write, so a per-note
   * `getOrBuildGraph` would read every wiki page body once per note — about 526,000
   * reads on the reference vault, the same class of regression #662 removed. Keyed
   * by **batch-context identity**, so a folder run builds the graph once and a
   * single-note run builds it once (there, one note *is* the run). A new batch is a
   * new object, so no invalidation hook is needed and no stale graph survives a run.
   *
   * Pages written *during* the run are deliberately absent: their Related links are
   * what this graph is used to compute, so including them would make the result
   * depend on the order pages happened to be written in.
   */
  private coCitationRun: { key: object; graph: CoCitationGraph; paths: Set<string> } | null = null;
  private activeCoCitationGraph: CoCitationGraph | null = null;
  // v1.25.1 Phase C-PR1: extracted to engine-internals/index-generator.ts.
  private indexGenerator!: IndexGenerator;
  // v1.25.1 Phase C-PR1: extracted to engine-internals/log-writer.ts.
  private logWriter!: LogWriter;
  /** Related names the current ingest could not answer, staged for the log
   *  entry that `updateLog` writes at the end of the run. Staged rather than
   *  threaded because the shaping happens deep in the ingest block and the log
   *  entry is written from a method that has no access to it. Cleared when it
   *  is consumed so a later run cannot inherit a stale list. */
  private pendingUnanswered: ReadonlyArray<{ on: string; name: string }> = [];
  /**
   * The cross-source names the run added, per page (#664, second half).
   *
   * Set by `shapeRelatedListsForRun` for the note being ingested, read when that
   * note's pages are written, and reset at the start of every shaping pass, so a
   * page never inherits another note's projection. The Map key is
   * `<kind>:<nameKey>` (`entities:x` / `concepts:x`) — an entity and a concept
   * may share a name.
   */
  private pendingProjected: ReadonlyMap<string, { entities: string[]; concepts: string[] }> = new Map();
  private ctx: EngineContext;
  /** SubtleCrypto from `activeWindow.crypto.subtle`. Used by PDF cache. */
  private subtle: SubtleCrypto | undefined;

  constructor(
    app: App,
    settings: LLMWikiSettings,
    getLLMClient: () => LLMClient | null,
    schemaManager: SchemaManager,
    onFileWrite?: (path: string) => void,
    onProgress?: (message: string) => void,
    onDone?: (report: IngestReport) => void,
    subtle?: SubtleCrypto
  ) {
    this.app = app;
    this.settings = settings;
    this.llmClient = null;
    this.getLLMClient = getLLMClient;
    this.schemaManager = schemaManager;
    this.onFileWrite = onFileWrite || null;
    this.onProgress = onProgress || null;
    this.onDone = onDone || null;
    this.subtle = subtle;

    const ctx: EngineContext = {
      app: this.app,
      settings: this.settings,
      // #646: the engine's cancel rides on every model call.
      getClient: () => {
        const client = this.getLLMClient();
        return client ? withAbortSignal(client, () => this.abortController?.signal) : client;
      },
      createOrUpdateFile: (p, c) => this.createOrUpdateFile(p, c),
      deleteFile: p => this.deleteFile(p),
      tryReadFile: p => this.tryReadFile(p),
      buildSystemPrompt: task =>
        buildSystemPrompt(this.settings, t => this.schemaManager.getSchemaContext(t as SchemaTask), task, activeVocabularyLists(this.app, this.settings)),
      getSectionLabels: () => getSectionLabels(this.settings),
      getExistingWikiPages: () => this.getExistingWikiPages(),
      getCoCitationGraph: () => this.activeCoCitationGraph ?? undefined,
      getSchemaContext: t => this.schemaManager.getSchemaContext(t as SchemaTask),
      getAbortSignal: () => this.abortController?.signal,
      ...(this.subtle ? { subtle: this.subtle } : {}),
      onFileWrite: path => this.onFileWrite?.(path),
      onContradiction: c => this.triageContradictions?.push(c),
      onPageMoved: move => this.pendingMoves.push(move),
      onProgress: msg => this.notifyProgress(msg),
      onDone: report => this.onDone?.(report),
    };

    this.ctx = ctx;

    this.contradictionManager = new ContradictionManager(ctx);
    this.sourceAnalyzer = new SourceAnalyzer(ctx);
    this.pageFactory = new PageFactory(ctx);

    // The conversation's page factory reports into its own list, while the
    // rest of the context stays shared and reads current settings (#1230).
    const conversationCtx = Object.create(ctx) as EngineContext;
    conversationCtx.onContradiction = c => this.conversationContradictions.push(c);

    const orch: ConversationOrchestration = {
      ensureWikiStructure: () => this.ensureWikiStructure(),
      apiDelay: ms => this.apiDelay(ms),
      generateIndex: () => this.generateIndexFromEngine(),
      updateLog: (op, analysis, contradictions) => this.updateLog(op, analysis, contradictions),
      getContradictions: () => [...this.conversationContradictions],
    };
    this.conversationIngestor = new ConversationIngestor(ctx, new PageFactory(conversationCtx), orch);

    // v1.25.1 Phase C-PR1: PPR graph cache (extracted from inline state in
    // WikiEngine). Loader resolves path-keyed reads with vault normalization.
    const graphLoader: GraphPageLoader = async (allPaths) => {
      // v1.24.1 PATCH Phase 5.5.0 hotfix fix: `allPaths` is in wiki-index format
      // (`entities/Foo`, `concepts/Bar`) — relative to the wiki folder, with NO
      // `wiki/` prefix and NO `.md` suffix. `tryReadFile` expects full vault paths
      // (`wiki/entities/Foo.md`), so normalize before reading.
      // #1227: cap concurrent vault reads to prevent EMFILE/IPC storms on large vaults.
      const wikiPrefix = this.settings.wikiFolder + '/';
      const paths = [...allPaths];
      const out: Array<{ path: string; content: string }> = [];
      const CONCURRENCY = 24;
      for (let i = 0; i < paths.length; i += CONCURRENCY) {
        const chunk = paths.slice(i, i + CONCURRENCY);
        const loaded = await Promise.all(
          chunk.map(async (path) => {
            const vaultPath = path.startsWith(wikiPrefix)
              ? path
              : `${wikiPrefix}${path}`;
            const fullPath = vaultPath.endsWith('.md') ? vaultPath : `${vaultPath}.md`;
            const content = await this.tryReadFile(fullPath);
            return { path, content: content ?? '' };
          }),
        );
        out.push(...loaded);
      }
      return out;
    };
    this.graphCache = new GraphCache({
      wikiFolder: this.settings.wikiFolder,
      loadPages: graphLoader,
      getFingerprint: (allPaths: Set<string>) => {
        const prefix = `${this.settings.wikiFolder}/`;
        const parts: string[] = [];
        for (const path of Array.from(allPaths).sort()) {
          const vaultPath = path.startsWith(prefix) ? path : `${prefix}${path}`;
          const fullPath = vaultPath.endsWith('.md') ? vaultPath : `${vaultPath}.md`;
          const file = this.app.vault.getAbstractFileByPath(fullPath);
          if (file instanceof TFile) {
            parts.push(`${path}:${file.stat.mtime}:${file.stat.size}`);
          } else {
            parts.push(`${path}:missing`);
          }
        }
        return parts.join('|');
      },
    });
    // The wiki folder is read through a closure: `updateSettings` can change it,
    // and the index must follow the current one rather than the one at construction.
    this.pageIndex = new WikiPageIndex(this.app, () => this.settings.wikiFolder);

    // v1.25.1 Phase C-PR1: index generator (extracted from inline state in
    // WikiEngine). Reads from app.vault via injected closures; never holds App.
    this.indexGenerator = new IndexGenerator({
      wikiFolder: this.settings.wikiFolder,
      wikiLanguage: this.settings.wikiLanguage ?? '',
      readFile: (file: TFile) => this.app.vault.read(file),
      writeFile: (path: string, content: string) => this.createOrUpdateFile(path, content),
    });

    // v1.25.1 Phase C-PR1: log writer (extracted from inline state in WikiEngine).
    // Reads/writes the wiki log.md via injected closures (tryReadFile/createOrUpdateFile).
    this.logWriter = new LogWriter({
      wikiFolder: this.settings.wikiFolder,
      wikiLanguage: this.settings.wikiLanguage ?? '',
      // Issue #793: the command palette is registered from the INTERFACE
      // language, so the header quotes the command as it is registered there.
      // With `language: en` and `wikiLanguage: de` the palette shows "View
      // operation history", and a header that quoted the German name would
      // point at a command the user cannot run.
      commandName: (TEXTS[this.settings.language] || TEXTS.en).cmdViewHistory,
      readFile: (path: string) => this.tryReadFile(path),
      // #603 slice 2: the log declares its intent instead of inheriting the
      // full gate. `guard: false` — see `LOG_WRITE_INTENT`: the path-prefix
      // repair turns this journal's correct page links into dead links.
      writeFile: async (path: string, content: string) => {
        await this.writeFileWithIntent(path, content, LOG_WRITE_INTENT);
      },
    });
  }

  setFileWriteCallback(cb: (path: string) => void): void {
    this.onFileWrite = cb;
  }

  setProgressCallback(cb: ((message: string) => void) | null): void {
    this.onProgress = cb;
  }

  getProgressCallback(): ((message: string) => void) | null {
    return this.onProgress;
  }

  setStatusBarUpdateCallback(cb: ((text: string) => void) | null): void {
    this.onStatusBarUpdate = cb;
  }

  updateStatusBar(text: string): void {
    this.onStatusBarUpdate?.(text);
  }

  private notifyProgress(msg: string): void {
    this.onProgress?.(msg);
    this.updateStatusBar(msg);
  }

  /**
   * True iff the path falls inside the wiki's content folders (entities/concepts/sources).
   * Other files inside `wiki/` (log.md, schema/, index.md) are NOT content pages
   * and must not be stamped with `generation_complete` — that frontmatter marker
   * only applies to actual wiki entity/concept/source pages (Issue #170).
   */
  private isInWikiContentFolder(path: string, wikiFolder: string): boolean {
    return path.startsWith(`${wikiFolder}/entities/`) ||
           path.startsWith(`${wikiFolder}/concepts/`) ||
           path.startsWith(`${wikiFolder}/sources/`);
  }

  /**
   * Issue #170: stamp `generation_complete: true` on a wiki page after a
   * successful write. The pre-ingest requirement that pages carry this flag
   * is implicit — if it's missing, the page is treated as legacy (preserved).
   * This is best-effort: if re-read fails we just leave the file as-is; the
   * startup self-scan will catch any incomplete pages.
   */
  private markPageComplete(path: string): void {
    void (async () => {
      try {
        const current = await this.tryReadFile(path);
        if (!current) return;
        const flipped = setGenerationComplete(current, true);
        if (flipped === current) return;
        // #603 slice 3: was `this.app.vault.process(file, () => flipped)`.
        // The callback discarded its `data` argument and returned a value computed
        // from an earlier read, so this never had `process`'s atomicity to lose —
        // it only lacked what `rawWrite` adds: the three-attempt retry and the
        // NFC/NFD "already exists" recovery for the path.
        //
        // `STAMP_WRITE_INTENT` is `create: false`, and that is the point. The
        // pre-split form resolved a `TFile` first and did nothing when it was
        // gone, so it could only update. `rawWrite` also creates. This function
        // is deliberately un-awaited, so it races the cancel cleanup that deletes
        // the very page it is stamping — and a stamp that can create writes the
        // page back with `generation_complete: true`, which is the state #582/#583
        // exist to prevent and which would make every later trigger skip the
        // source. Update-only, as before.
        await this.rawWrite(path, flipped, STAMP_WRITE_INTENT);
      } catch (e) {
        console.warn(`[wiki-engine] markPageComplete failed for ${path}:`, e);
      }
    })();
  }

  setDoneCallback(cb: ((report: IngestReport) => void) | null): void {
    this.onDone = cb;
  }

  getDoneCallback(): ((report: IngestReport) => void) | null {
    return this.onDone;
  }

  setIngestionCallbacks(onStart: ((filename?: string) => void) | null, onEnd: (() => void) | null): void {
    this.onIngestionStart = onStart;
    this.onIngestionEnd = onEnd;
  }

  setLintCallbacks(onStart: (() => void) | null, onEnd: (() => void) | null): void {
    this.onLintStart = onStart;
    this.onLintEnd = onEnd;
  }

  cancelIngestion(): void {
    if (this.abortController) {
      this.abortController.abort();
      const msg = getText(this.settings.language, 'ingestionCancelling');
      new Notice(msg, NOTICE_ABORT);
      this.onProgress?.(msg);
      console.debug('Ingestion cancellation requested');
    }
  }

  isIngesting(): boolean {
    return this.abortController !== null;
  }

  startLintOperation(): AbortSignal {
    this.lintAbortController = new AbortController();
    this.onLintStart?.();
    return this.lintAbortController.signal;
  }

  cancelLint(): void {
    if (this.lintAbortController) {
      this.lintAbortController.abort();
      const msg = getText(this.settings.language, 'ingestionCancelling');
      new Notice(msg, NOTICE_ABORT);
      console.debug('[lint] cancellation requested');
    }
  }

  isLintRunning(): boolean {
    return this.lintAbortController !== null;
  }

  endLintOperation(): void {
    if (this.lintAbortController === null) return;
    this.lintAbortController = null;
    this.onLintEnd?.();
  }

  private checkCancelled(kind: WriteIntent['cancel']): void {
    if (kind === 'none') return;
    const controller = kind === 'lint' ? this.lintAbortController : this.abortController;
    if (controller?.signal.aborted) {
      throw new DOMException('Ingestion cancelled by user', 'AbortError');
    }
  }

  // Proxy for lint-controller to access LintFixer methods without exposing the class
  async fixPollutedPage(oldPath: string, newBasename: string): Promise<string> {
    return fixPollutedPage(this.ctx, oldPath, newBasename);
  }

  /** Issue #137: get the current LLM client. All consumers (page-factory,
   * source-analyzer, conversation-ingestor, contradictions) get their client
   * via this getter, which forwards through the shared closure `() => this.llmClient`
   * that main.ts updates via `initializeLLMClient()`.
   * Issue #703: wrapped with withAbortSignal like the ctx getter — without
   * it the source-page generation call never receives the ingest abort
   * signal and cancelIngestion() cannot abort it. */
  private get client(): LLMClient {
    const c = this.getLLMClient();
    if (!c) throw new Error('LLM Client not initialized');
    return withAbortSignal(c, () => this.abortController?.signal);
  }

  private applySectionLabels(prompt: string): string {
    return applySectionLabels(prompt, this.settings);
  }

  /**
   * Apply new settings. Returns `true` iff `wikiFolder` changed (and the
   * path-keyed caches were therefore dropped). The return value lets
   * `main.saveSettings()` act on the same condition in one pass without
   * exposing the cache-invalidation knob.
   */
  updateSettings(settings: LLMWikiSettings): boolean {
    // Compare BEFORE assigning so a same-folder update doesn't drop the cache.
    const wikiFolderChanged = settings.wikiFolder !== this.settings.wikiFolder;
    this.settings = settings;
    this.ctx.settings = settings;
    if (wikiFolderChanged) {
      this.invalidatePageCaches();
    }
    return wikiFolderChanged;
  }

  /**
   * Build a shared dedup context for a folder/batch ingest run (#164). The
   * `ingested` snapshot reads content hashes from source-page frontmatter via the
   * (cached) metadata cache — no disk reads. Pass the same context to every
   * ingestSource call in the batch so within-batch duplicates are caught too.
   */
  createBatchContext(): BatchRequirementsContext {
    return { seen: new Set<string>(), ingested: this.buildIngestedHashes() };
  }

  /**
   * Content hashes already present in the wiki, read from source-page
   * frontmatter. Held for INGESTED_HASHES_TTL_MS and invalidated on every
   * file write (via invalidatePageCaches), so a fresh ingest is always seen on
   * the next call while back-to-back rejected/skip checks reuse one snapshot.
   * The returned set is read-only to callers (only `seen` is mutated per batch).
   */
  private buildIngestedHashes(): Set<string> {
    const now = Date.now();
    if (this.ingestedHashesCache && (now - this.ingestedHashesCacheTime) < this.INGESTED_HASHES_TTL_MS) {
      return this.ingestedHashesCache;
    }
    const hashes = new Set<string>();
    const prefix = normalizePath(`${this.settings.wikiFolder}/sources`) + '/';
    for (const f of this.app.vault.getMarkdownFiles()) {
      if (!f.path.startsWith(prefix)) continue;
      const fm = this.app.metadataCache.getFileCache(f)?.frontmatter as { contentHash?: unknown } | undefined;
      if (typeof fm?.contentHash === 'string' && fm.contentHash) hashes.add(fm.contentHash);
    }
    this.ingestedHashesCache = hashes;
    this.ingestedHashesCacheTime = Date.now();
    return hashes;
  }

  /**
   * Invalidate the write-dependent caches. Called after every vault write/delete.
   *
   * `path` is the page that changed, when the caller knows it: the index then
   * drops that one entry instead of everything. Without it — the wiki folder
   * itself changed — the whole index goes.
   */
  private invalidatePageCaches(path?: string): void {
    if (path === undefined) {
      this.pageIndex.clear();
      this.coCitationRun = null;
      this.activeCoCitationGraph = null;
    } else {
      this.pageIndex.invalidate(path);
    }
    this.ingestedHashesCache = null;
    this.graphCache.invalidate();
  }

  /**
   * v1.24.0 Bug A: public graph invalidation. Idempotent; drops the engine-level
   * PPR graph cache so the next query rebuilds it from current vault content.
   * Called by main.ts onIngestDoneDispatch across every open QueryView leaf.
   *
   * v1.25.1 Phase C-PR1: facade over GraphCache.invalidate().
   */
  invalidateGraph(): void {
    this.graphCache.invalidate();
    this.coCitationRun = null;
    this.activeCoCitationGraph = null;
  }

  /**
   * Run the source analyzer against a single source file and return the result.
   *
   * Exposed publicly for the headless ingest CLI (`tools/llm-wiki-cli/`)
   * so it can run the same extraction path as a real ingest without having to
   * reach into the engine's private `sourceAnalyzer` field via cast. The CLI
   * is the only caller; plugin code reaches the analyzer through
   * `ingestSource` as before.
   */
  async runExtractionOnly(file: TFile): Promise<SourceAnalysis | null> {
    // The headless CLI never goes through `prepareIngestRun`, so it inherited nothing
    // good and nothing bad: `ctx.granularity` was whatever the last run left, or
    // undefined. Under `per-mode` that meant it extracted by the raw
    // `extractionGranularity` while `getGranularityFixLimits` already fell back to
    // `resolveGranularity(settings, 'single')` — two answers to one question
    // (@DocTpoint). One file, one pass: resolve as `single`.
    this.ctx.granularity = resolveGranularity(this.settings, 'single');
    return this.sourceAnalyzer.analyzeSource(file);
  }

  /**
   * v1.24.0: expose buildSystemPrompt so lint phases can compose their
   * `system` prompt through the shared composer (language directive + schema
   * context + active tag vocabulary) — exactly like EngineContext and the
   * fix-runners. Lint phases call this instead of raw getSchemaContext.
   */
  async buildSystemPrompt(task: SchemaTask): Promise<string | undefined> {
    return buildSystemPrompt(this.settings, t => this.schemaManager.getSchemaContext(t as SchemaTask), task, activeVocabularyLists(this.app, this.settings));
  }

  /**
   * v1.24.0 Bug A: shared graph builder for PPR. Returns a cached Graph when
   * the requested path set is unchanged, otherwise rebuilds by reading every
   * path in `allPaths` from the vault.
   *
   * v1.25.1 Phase C-PR1: facade over GraphCache.getOrBuild().
   */
  async getOrBuildGraph(allPaths: Set<string>): Promise<Graph> {
    return this.graphCache.getOrBuild(allPaths);
  }

  /**
   * Page bodies from the graph cache's last load, keyed by path. The answer
   * path's lexical channel reads `PageRef.text`; the prose is loaded here to
   * build the graph and would otherwise be discarded. Empty before the first
   * `getOrBuildGraph`.
   */
  getPageBodies(): ReadonlyMap<string, string> {
    return this.graphCache.getPageBodies();
  }

  /**
   * Issue #729 Phase 1 — the co-citation graph for this ingest run, built once.
   *
   * `key` is the batch context when there is one: the same object across every
   * `ingestSource` in a folder run, so the graph is built once for the run. A
   * single-note ingest passes `undefined` and rebuilds — which is once per run, and
   * the run is one note.
   */
  private async getCoCitationGraph(key: object | undefined, allPaths: Set<string>): Promise<CoCitationGraph> {
    if (key !== undefined && this.coCitationRun?.key === key) {
      this.activeCoCitationGraph = this.coCitationRun.graph;
      return this.coCitationRun.graph;
    }
    const built = buildCoCitationGraph(await this.getOrBuildGraph(allPaths));
    if (key !== undefined) this.coCitationRun = { key, graph: built, paths: new Set(allPaths) };
    this.activeCoCitationGraph = built;
    return built;
  }

  /**
   * Issue #1018 — let the run's cached co-citation graph follow a wiki write.
   *
   * The graph is built once per run (see `coCitationRun`), which is what keeps the
   * cost at O(vault) instead of O(notes × vault). A frozen graph would mean a
   * rebuild projects nothing: the first note sees an empty vault and every later
   * note sees a graph without the pages the run has written.
   *
   * So each written wiki page contributes its outgoing edges, computed by the same
   * `edgesForPage` the full build uses. Cost is O(links) for the page.
   *
   * The order dependence this introduces is not new: every other relation on the
   * write path already depends on the vault as it stood at write time. A page
   * written earlier cannot name a page written later, in the note-grounded list or
   * in the sibling rule either. What this removes is the one part that froze the
   * vault at the run's first note.
   *
   * A no-op when there is no run graph (a single-note ingest passes `undefined` as
   * the key and rebuilds per note, where one note *is* the run).
   */
  private recordCoCitationWrite(path: string, content: string): void {
    const run = this.coCitationRun;
    if (!run) return;
    if (!this.isInWikiContentFolder(path, this.settings.wikiFolder)) return;
    const prefix = this.settings.wikiFolder + '/';
    if (!path.startsWith(prefix) || !path.endsWith('.md')) return;
    const rel = path.slice(prefix.length).replace(/\.md$/, '');
    run.paths.add(rel);
    addCoCitationPage(run.graph, rel, edgesForPage(content, rel, run.paths, this.settings.wikiFolder));
  }

  /**
   * Pre-ingest requirements gate (#164). Hard rejects: empty/whitespace/
   * frontmatter-only body, and incompatible file type. Uniqueness: content-hash
   * duplicates (within the batch and already in the wiki). Returns the first
   * failing reason, or null to proceed. On proceed, records the hash in the batch
   * so a later identical file in the same run is caught.
   */
  async checkRequirements(file: TFile, content: string, batch?: BatchRequirementsContext): Promise<SourceRejection | null> {
    const contentRejection = checkContentRequirements({
      extension: file.extension,
      content,
      allowedExtensions: COMPATIBLE_SOURCE_EXTENSIONS,
    });
    if (contentRejection) return contentRejection;

    const hash = hashBody(extractBody(content));
    if (batch?.seen.has(hash)) return { reason: 'duplicate', detail: 'duplicate of another file in this batch' };
    const ingested = batch?.ingested ?? this.buildIngestedHashes();
    if (ingested.has(hash)) return { reason: 'duplicate', detail: 'content already ingested' };

    batch?.seen.add(hash);
    return null;
  }

  /**
   * Map a rejection reason to its localized Notice key.
   *
   * v1.25.0 PR2 redo: PDF provider-unsupported rejections route through
   * `sourceRejectedPdfUnsupported` (restored in 10 locales). Without this
   * mapping, users would see the generic "empty content" Notice for a PDF
   * their provider can't handle — the dedicated i18n key would be orphaned.
   */
  private rejectionNoticeKey(reason: SourceRejection['reason']): 'sourceRejectedEmpty' | 'sourceRejectedType' | 'sourceRejectedDuplicate' | 'sourceRejectedPdfUnsupported' | 'mineruPageLimitRejected' | 'mineruSizeLimitRejected' {
    if (reason === 'incompatible-type') return 'sourceRejectedType';
    if (reason === 'duplicate') return 'sourceRejectedDuplicate';
    if (reason === 'unsupported-pdf') return 'sourceRejectedPdfUnsupported';
    if (reason === 'mineru-page-limit') return 'mineruPageLimitRejected';
    if (reason === 'mineru-size-limit') return 'mineruSizeLimitRejected';
    return 'sourceRejectedEmpty';
  }

  /**
   * Release the ingest lifecycle: drop the shared controller and fire the end
   * hook, which is what takes the status bar down.
   *
   * Extracted in #688. The requirements gate's skip returns above the method's
   * main `try`, so the teardown that lives there never ran for a skipped file.
   * The visible half was a status bar stuck on "extracting…" until restart; the
   * half nobody reported is worse — `abortController` stayed non-null, and the
   * guard at the top of `ingestSource` only builds a controller and calls
   * `onIngestionStart` when it finds none. So every later file in the same
   * batch inherited the skipped file's controller: no fresh signal to cancel,
   * no start hook, and `wasCancelled` never reset.
   */
  private endIngestion(): void {
    if (this.abortController === null) return;
    this.abortController = null;
    this.onIngestionEnd?.();
  }

  /** Log + (interactive only) notify + report a gate skip without creating any pages. */
  private reportSkip(file: TFile, rejection: SourceRejection, opts?: IngestOptions): void {
    console.warn(`[Ingest skipped] ${file.path}: ${rejection.reason}${rejection.detail ? ` — ${rejection.detail}` : ''}`);
    // Interactive (single-file) ingest shows a Notice; folder/watcher stay quiet
    // (the batch summary / console covers them) to avoid Notice spam.
    if (opts?.interactive) {
      // {filename} is always available; rejection.params supplies extras
      // (e.g. the MinerU limit behind `{limit}`) so new rejections don't
      // need per-key plumbing here.
      const params: Record<string, string> = { filename: file.basename, ...rejection.params };
      const msg = getText(this.settings.language, this.rejectionNoticeKey(rejection.reason))
        .replace(/\{(\w+)\}/g, (match, key: string) => params[key] ?? match);
      new Notice(msg, NOTICE_NORMAL);
    }
    this.onDone?.({
      sourceFile: file.path,
      createdPages: [],
      updatedPages: [],
      entitiesCreated: 0,
      conceptsCreated: 0,
      failedItems: [],
      contradictionsFound: 0,
      success: true,
      skipped: true,
      rejectedFiles: [{ path: file.path, reason: rejection.reason, detail: rejection.detail }],
      elapsedSeconds: 0,
      // v1.22.6 #204: Propagate trigger so completion can route UI.
      trigger: opts?.trigger,
    });
  }

  /**
   * v1.25.0 PR3 follow-up #2 (P1 #3): best-effort classifier for LLM
   * errors that look like "this endpoint rejected the PDF binary".
   *
   * We don't try to be exhaustive (providers use different phrasings for
   * "I don't support PDFs": 400, 415, "file part", "mediaType", etc.).
   * The intent is to route the obvious cases — "rejected PDF", file part
   * media-type errors, or "PDF input not supported" — to the localized
   * `sourceRejectedPdfUnsupported` Notice, while transient network errors
   * and generic 5xx still bubble up to the outer ingest error path.
   */
  private isPdfRelatedLlmError(message: string): boolean {
    const lower = message.toLowerCase();
    // v1.25.0 PR3 follow-up #3 (P2): tightened — require BOTH a rejection verb
    // AND a PDF/media marker. Pre-fix version substring-matched on 'pdf' alone,
    // which misclassified 413 size-limit errors, internal 'pdf_data'
    // null-derefs, and other PDF-adjacent strings as "provider doesn't
    // support PDF", misleading users into disabling `forcePdfSupport` for
    // non-PDF issues.
    //
    // v1.25.0 PR3 follow-up #6 (Bug B, e2e 2026-07-17): added `unknown` and
    // `expected` to catch Rust-serde-style schema-reject messages from
    // OpenAI-compatible runtimes ("unknown variant `file`, expected `text`"),
    // which is the dominant shape when the LLM endpoint does not implement
    // the multipart file content schema (Ollama, vLLM, GLM, etc.).
    const hasRejectionVerb =
      lower.includes('reject') ||
      lower.includes('not support') ||
      lower.includes('unsupported') ||
      lower.includes('invalid') ||
      lower.includes('not allowed') ||
      lower.includes('unknown') ||
      lower.includes('expected');
    // v1.25.0 PR3 follow-up #6 (Bug B, e2e 2026-07-17): `file_part`,
    // `mediatype`, and the multi-word content-part phrases are still
    // preferred when present, but a single-word `file` marker is also
    // accepted as long as the rejection verb set fires. This covers the
    // dominant OpenAI-compat-Rust serde schema reject:
    //   "messages[1]: unknown variant `file`, expected `text`"
    // which has neither "pdf" nor "mediatype" — it's pure schema-tier.
    // The verb set (rejection token) is the primary gate; the marker just
    // narrows the search.
    const hasPdfMarker =
      lower.includes('pdf') ||
      lower.includes('application/pdf') ||
      lower.includes('file part') ||
      lower.includes('file_part') ||
      lower.includes('media type') ||
      lower.includes('mediatype') ||
      lower.includes('variant') ||
      lower.includes('schema') ||
      /\bfile\b/.test(lower);
    return hasRejectionVerb && hasPdfMarker;
  }

  /**
   * v1.25.0 PR2 redo + PR3: PDF ingest branch.
   *
   * Converts the PDF binary to Markdown via the configured LLM provider's
   * native PDF support (or `forcePdfSupport` for compatible providers), then
   * re-enters `ingestSource` with the converted markdown threaded via
   * `IngestOptions.contentOverride`.
   *
   * Artifact policy: the cache (`.obsidian/plugins/karpathywiki/pdf-cache/`) is
   * always the source of truth. When the user opts in via `writePdfMarkdownToVault`,
   * the converted markdown is also written to `<dir>/<basename>.pdf.md` next to
   * the source PDF. Otherwise (default, cache-only) no sidecar is written — the
   * vault contains no implementation artifacts from PDF ingestion.
   *
   * Errors are caught and surfaced via the standard `reportSkip` path so
   * the user sees a localized Notice rather than an unhandled exception.
   */
  private async ingestConversionSource(file: TFile, opts?: IngestOptions): Promise<void> {
    // Surface progress so the user knows the PDF is being read + converted.
    // A single Notice is shown, and the progress callback is updated so batch
    // ingest can reflect it in its progress bar. The main progress bar is
    // reserved for stage updates from the inner ingestSource run.
    //
    // v1.25.11 PATCH #169: the status bar carries a fine-grained stage label
    // ("Reading PDF") sandwiched between the filename and the always-visible
    // cancel affordance. ADD-only emission — the Notice still fires, the
    // onProgress callback still updates, just the status bar is now
    // informative instead of generic.
    const lang = this.settings.language;
    const pdfMsg = getText(lang, 'pdfReadingInProgress').replace('{filename}', file.basename);
    new Notice(pdfMsg, NOTICE_NORMAL);
    this.onProgress?.(pdfMsg);
    // v1.25.11 PATCH #169: the 3 PDF stages (reading / converting /
    // sidecar) all share the same status-bar composition — filename +
    // localized stage + base cancel-affordance label. Capturing the
    // invariant parts in a closure keeps the call sites one-liners.
    // The `keyof typeof TEXTS.en` constraint ensures callers can only pass
    // real i18n keys, so a stage that has no copy is a compile error rather
    // than a blank status bar.
    const setPdfStage = (stageKey: keyof typeof TEXTS.en) =>
      // B2 (v1.26.3 PATCH, DocT CR): emit RAW segments (filename · stage),
      // NOT a buildIngestStatusBarText result. command-registry routes the
      // update through composeStatusBarUpdate, which appends the always-
      // visible base label ("Ingesting... click to cancel") — pre-fix this
      // emitter already embedded that label, so every PDF stage showed the
      // cancel affordance twice ("… · Ingesting… · Ingesting…"). Composition
      // now happens in exactly one place.
      this.updateStatusBar([file.basename, getText(lang, stageKey)].join(' · '));
    setPdfStage('pdfStageReading');

    let conversionResult;
    // Altitude #3: completion-signal driven by wall-clock duration, not by
    // backend identity. Below the threshold (cached hit, fast native read)
    // the path is silent; above it (MinerU's upload+wait, or a long native
    // PDF through Anthropic Vision), the user gets a Toast. Captured here
    // so the elapsed time survives the catch — a thrown conversion still
    // tells the user how long the failed attempt ran.
    const conversionStartedAt = Date.now();
    try {
      conversionResult = await convertPdfToMarkdown(this.pdfConversionContext(file, lang));
    } catch (error) {
      if (error instanceof UnsupportedProviderError) {
        this.reportSkip(file, { reason: 'unsupported-pdf', detail: error.message }, opts);
        return;
      }
      if (error instanceof EncryptedPdfError) {
        this.reportSkip(file, { reason: 'unsupported-pdf', detail: error.message }, opts);
        return;
      }
      if (error instanceof MineruPdfError && (error.code === 'page-limit' || error.code === 'size-limit')) {
        // Coded MinerU limit rejections (server-side page cap, client-side
        // size cap) are expected source rejections, not runtime failures —
        // route them through the standard skip pipeline: localized Notice
        // (interactive), console.warn with the raw server message, onDone
        // report so folder batches count them and continue. Auth errors
        // (`code === 'auth'`) and uncoded MineruPdfErrors (HTTP failures,
        // timeouts, invalid URLs) keep the throw semantics below.
        const isPageLimit = error.code === 'page-limit';
        this.reportSkip(file, {
          reason: isPageLimit ? 'mineru-page-limit' : 'mineru-size-limit',
          detail: error.message,
          params: { limit: String(isPageLimit ? MINERU_MAX_PDF_PAGES : MINERU_MAX_PDF_MB) },
        }, opts);
        return;
      }
      if (error instanceof MineruPdfError) {
        if (error.code === 'auth') {
          // A 401 is the one MinerU failure whose cause is configuration, not this
          // file, and whose fix lives in a browser tab. The thrown error already
          // names the expiry; this puts the same sentence where the user looks —
          // the Notice — because the generic ingest toast shows only the status.
          new Notice(getText(this.settings.language, 'mineruTokenExpired'), NOTICE_NORMAL);
        }
        throw error;
      }
      // v1.25.0 PR3 follow-up #2 (P1 #3): LLM errors during PDF conversion
      // surface via the localized `sourceRejectedPdfUnsupported` Notice so the
      // user sees actionable guidance ("toggle Force PDF Support or switch
      // provider") rather than a generic ingest-error toast. The user opted
      // into a PDF-capable flow; an LLM-side rejection of the PDF binary is
      // a rejection of the source, not an unexpected runtime error.
      //
      // We still re-throw non-PDF-shaped errors (e.g. vault adapter IO
      // failures, abort signals) so the outer ingestSource can apply its
      // standard retry / log semantics.
      //
      // v1.25.0 PR3 follow-up #6 (Bug B, e2e 2026-07-17): Vercel AI SDK v6
      // wraps provider rejections in `AI_APICallError` whose top-level
      // message is `"AI_APICallError: Failed to deserialize the JSON body
      // into the target type: messages[1]: unknown variant \`file\`,
      // expected \`text\`"`. The actual provider-level rejection phrase is
      // in `error.cause.message`. inspectCauseChain() walks the chain to
      // find the deepest provider-level message; classifier then runs on
      // that. The verb set is also extended with `unknown` to capture
      // Rust-serde-style schema reject messages ("unknown variant X,
      // expected Y") which are the dominant shape from OpenAI-compatible
      // runtimes (Ollama, vLLM, etc.).
      const message = inspectCauseChain(error);
      if (this.isPdfRelatedLlmError(message)) {
        this.reportSkip(file, { reason: 'unsupported-pdf', detail: message }, opts);
        return;
      }
      throw error;
    }

    // v1.25.11 PATCH #169: status-bar mirror for the conversion stage.
    // The LLM call inside convertPdfToMarkdown doesn't have direct hooks;
    // this is fired as soon as it returns. Sidecar write below fires the
    // next stage. ADD-only emission — every prior onProgress / Notice
    // call is preserved.
    setPdfStage('pdfStageConverting');

    // v1.25.0 PR3: optional sidecar write. When the user opts in via
    // `writePdfMarkdownToVault`, persist the converted markdown next to the
    // source PDF (`<dir>/<basename>.pdf.md`). Default off → cache-only; the
    // `.obsidian` cache remains the only artifact. The write happens before
    // re-entering the standard ingest path so the sidecar reflects the exact
    // markdown fed to the analysis pipeline.
    //
    // We deliberately write via the vault adapter directly rather than
    // `createOrUpdateFile` because: (a) the sidecar is a plain copy of
    // LLM-converted markdown — no pollution detection needed; (b) writing
    // through createOrUpdateFile would fire onFileWrite + invalidatePageCaches,
    // which could trigger auto-ingest cascades if the source folder is watched.
    //
    // Efficiency #4: `sidecarPath` is computed ONLY inside the gated block.
    // The previous follow-up hoisted it out so the MinerU Notice could
    // reference it unconditionally — but the Notice only had a path to
    // print when writePdfMarkdownToVault was on, so the unconditional
    // compute was pure waste. Native short reads (cache hit, fast
    // provider) never paid the normalizePath cost.
    let sidecarPath = '';
    // Issue #1083 stage 1: the converter returns the images it carried, and they
    // are persisted here rather than inside it — the converter holds no engine and
    // a failed write must not fail a conversion that already cost an upload. The
    // returned markdown is what everything downstream sees, including the sidecar
    // and the ingest run, so a reference is rewritten exactly once.
    const { markdown: convertedMarkdown, report: conversionAssets } = await this.resolveConversionAssets(file, conversionResult);

    if (this.settings.writePdfMarkdownToVault === true) {
      const dir = file.parent?.path ?? '';
      const rawPath = dir ? `${dir}/${file.basename}.pdf.md` : `${file.basename}.pdf.md`;
      sidecarPath = normalizePath(rawPath);
      // v1.25.11 PATCH #169: sidecar-write stage mirror. Fires only when
      // the user has opted in via writePdfMarkdownToVault. ADD-only
      // emission — the vault write itself is unchanged.
      setPdfStage('pdfStageSidecar');
      // #603 slice 2: the prose bypass above is now declared rather than implied.
      // The sidecar takes `rawWrite` alone — the retry and path resolution every
      // write wants, without the guard (it is a plain copy of LLM-converted
      // markdown) and without the notification that could cascade into
      // auto-ingest. Routing it through the same helper also means the NFC/NFD
      // "already exists" recovery now applies here.
      await this.writeFileWithIntent(sidecarPath, convertedMarkdown, RAW_WRITE_INTENT);
    }

    // Altitude #3: duration-driven completion Notice. Below NOTICE_SHORT
    // (cached hit, fast native read) the path is silent; above it
    // (MinerU's upload+wait, or a long native PDF through Anthropic Vision)
    // the user gets a Toast that names the saved sidecar when
    // writePdfMarkdownToVault is on. Backend-agnostic — no longer gated
    // on `markdownConversionBackend === 'mineru'`. Reuses NOTICE_SHORT
    // (3s) as the trigger threshold: it matches the display duration by
    // convention (long-running conversions get a short-duration notice
    // so the user sees the result and moves on).
    const conversionElapsedMs = Date.now() - conversionStartedAt;
    if (conversionElapsedMs > NOTICE_SHORT) {
      const msgKey = sidecarPath !== ''
        ? 'markdownConversionCompleteSaved'
        : 'markdownConversionComplete';
      const tmpl = getText(this.settings.language, msgKey);
      const msg = tmpl
        .replace('{path}', sidecarPath)
        .replace('{filename}', file.basename);
      new Notice(msg, NOTICE_NORMAL);
    }

    // Re-enter the standard ingest path with the converted markdown as a
    // virtual source body. The pipeline (analyzeSource → summary → entities
    // → concepts → related → index) runs unchanged — contentOverride flows
    // through IngestOptions into analyzeSource/createSummaryPage.
    return this.runIngestSource(file, { ...opts, contentOverride: convertedMarkdown, conversionAssets });
  }

  /**
   * Persist the images a conversion carried, and return the markdown to ingest.
   *
   * Extracted from `ingestConversionSource` when the two defect fixes below pushed
   * it past the 120-line budget. Both fixes are about what an *existing* vault
   * looks like, which is why they are one decision rather than two:
   *
   * - **A cache hit carries no `assets`.** The byte payload is deliberately not
   *   cached, and the cache key hashes the PDF's *content* while the asset folder is
   *   named by the source *path* — so a stored entry cannot carry a path. A hit still
   *   has its files in the vault, because a hit is only possible after a miss; what
   *   is missing is the rewrite.
   * - **Paths that already exist raise.** Obsidian refuses `createFolder` on an
   *   existing folder and `createBinary` on an existing file. Both refusals mean
   *   "already in place". Counting them as failures lost every image on a re-ingest
   *   while the first run's file sat in the vault, unreferenced.
   */
  /**
   * The arguments one PDF conversion needs.
   *
   * Extracted so the recovery conversion (#1083) is the *same* request as the first one. A copy that
   * forgot the AbortSignal or the resolved model would convert a file the user cancelled, or bill a
   * different model — both silent.
   */
  private pdfConversionContext(
    file: TFile,
    lang: string,
  ): Parameters<typeof convertPdfToMarkdown>[0] {
    return {
      app: this.app,
      // Narrow to the converter's settings shape so the provider gate
      // sees `forcePdfSupport` (typed, not `as never`).
      settings: {
        provider: this.settings.provider,
        apiKey: this.settings.apiKey,
        baseUrl: this.settings.baseUrl,
        model: this.settings.model,
        forcePdfSupport: this.settings.forcePdfSupport,
        markdownConversionBackend: this.settings.markdownConversionBackend,
      },
      ...(this.settings.markdownConversionBackend === 'mineru'
        ? { mineruApiToken: this.app.secretStorage.getSecret(MINERU_API_TOKEN_SECRET_ID) ?? '' }
        : {}),
      onMineruPhase: phase => {
        const key = MINERU_PHASE_KEY[phase];
        this.notifyProgress(getText(lang, key).replace('{filename}', file.basename));
      },
      pdfFile: file,
      llmClient: this.getLLMClient() as never,
      resolveModelForTask: (settings, task) =>
        resolveModelForTask(this.settings, task as 'ingest' | 'lint' | 'query'),
      ...(this.subtle ? { subtle: this.subtle } : {}),
      // v1.25.0 PR3 follow-up #8 (Bug D): thread the engine's
      // AbortSignal through to the LLM call. When the user clicks
      // the status bar during PDF conversion, cancelIngestion()
      // flips this signal aborted; AI SDK v6 propagates it to the
      // underlying HTTP request and returns early. Pre-fix the
      // signal was ignored and the LLM call ran to completion even
      // after the user clicked cancel.
      ...(this.abortController ? { abortSignal: this.abortController.signal } : {}),
    };
  }

  /**
   * The image references in `markdown` whose bytes are actually in `folder`.
   *
   * Both halves of the asset path ask this question — the probe before rewriting a reference, and the
   * write path before trusting its own writes — and asking it in two places is how the two answers
   * drift apart (@DocTpoint, fourth round on #1098).
   */
  private presentAssetTargets(markdown: string, folder: string): Set<string> {
    const present = new Set<string>();
    for (const target of imageTargetsIn(markdown)) {
      const name = target.split('/').pop() ?? target;
      // `getAbstractFileByPath` is synchronous in the Obsidian API, unlike the adapter.
      if (this.app.vault.getAbstractFileByPath(`${folder}/${name}`) !== null) present.add(target);
    }
    return present;
  }

  /**
   * A conversion for a hit whose referenced images are all absent, or `null` when nothing is missing.
   *
   * Deleting `wiki/assets/<hash>/` is recoverable: the source PDF is intact and MinerU still holds
   * the archive, and the cache stores no bytes, so another conversion is the only way back. Answered
   * here because only the caller can see the vault. `null` means there is nothing to recover —
   * either the document references no images, or every one of them is present.
   */
  private async recoverDeletedAssets(
    file: TFile,
    conversionResult: ConversionResult,
    folder: string,
  ): Promise<ConversionResult | null> {
    // No "does the markdown reference an image" check here: the caller returns before this point when
    // it does not, so a copy of that guard would be unreachable code that reads like protection.
    if (this.presentAssetTargets(conversionResult.markdown, folder).size > 0) return null;
    console.warn(
      `[conversion-assets] ${file.path}: the cached markdown references images that are not in `
      + `${folder}; converting again to recover them`,
    );
    return convertPdfToMarkdown({
      ...this.pdfConversionContext(file, this.settings.language),
      forceReconvert: true,
    });
  }

  private async resolveConversionAssets(
    file: TFile,
    conversionResult: ConversionResult,
  ): Promise<{ markdown: string; report: ConversionAssetsReport }> {
    // The folder segment is the **content** hash alone — no basename, no path slug.
    // Any path-derived part breaks the same way: `resolveSourceSlug` fingerprints the
    // full path, so a move took a new folder, and the basename is path-derived too, so
    // a rename did as well. The cache key is content, so only a content-derived folder
    // agrees with it by construction (@DocTpoint, third and fourth rounds on #1098).
    const folder = assetFolderFor(
      this.settings.wikiFolder,
      assetFolderSegment(conversionResult.assetKey ?? 'unknown'),
    );
    const assets = conversionResult.assets;
    if (assets === undefined || assets.length === 0) {
      // A cache hit. The stored markdown is the raw `full.md` and still says
      // `images/<hash>.jpg`, so the references need rewriting — but **only for files
      // that are actually there**.
      //
      // The hit path cannot assume they are. A first run whose `createBinary` failed,
      // or which wrote into the fallback folder, stored its cache entry all the same,
      // so a hit derives the content folder and finds nothing. Rewriting then produces
      // exactly the defect this issue exists for: a reference that looks resolved and
      // points at nothing (@DocTpoint, fourth round). The probe is the same one the
      // write path uses, so both halves answer "is the bytes there" the same way.
      if (!/images\//.test(conversionResult.markdown)) {
        return { markdown: conversionResult.markdown, report: { written: 0, dropped: [] } };
      }
      // The files may be gone even though the markdown survived: the cache stores no bytes, so a
      // hit cannot prove them. Deleting the folder is recoverable, and converting again is the only
      // way back — see `recoverDeletedAssets`.
      const recovered = await this.recoverDeletedAssets(file, conversionResult, folder);
      if (recovered !== null && recovered.assets !== undefined && recovered.assets.length > 0) {
        return this.resolveConversionAssets(file, recovered);
      }
      const present = this.presentAssetTargets(conversionResult.markdown, folder);
      if (present.size === 0) {
        // Recovery ran and still carried nothing. Retrying on every ingest would pay an upload each
        // time, so this answer is final: the converter's references stay and the log names it.
        console.warn(
          `[conversion-assets] ${file.path}: referenced images could not be recovered; `
          + 'their references were left as the converter wrote them',
        );
      }
      // A hit means a previous run wrote these bytes, so nothing is dropped here — but the
      // references that are *not* present are, because that is the first-run-write-failed case.
      const absent = imageTargetsIn(conversionResult.markdown).filter(t => !present.has(t));
      return {
        markdown: rewriteCachedAssetReferences(conversionResult.markdown, folder, present),
        report: { written: present.size, dropped: [], writeFailed: absent.length },
      };
    }

    const persisted = await persistConversionAssets(
      conversionResult.markdown,
      assets,
      folder,
      {
        // `vault.createBinary`, not `vault.adapter.writeBinary`: the adapter sits below
        // Obsidian's event layer, so nothing would learn the file exists and a later
        // `getFirstLinkpathDest` in the same session could still answer null — the
        // resolver lives on `metadataCache`. #603 slice 3 reached the same conclusion.
        writeBinary: async (path, bytes) => {
          await this.app.vault.createBinary(path, bytes.slice().buffer);
        },
        ensureFolder: async path => {
          await this.app.vault.createFolder(path);
        },
      },
      `${this.settings.wikiFolder}/assets`,
      async path => this.app.vault.getAbstractFileByPath(path) !== null,
    );
    const dropped = conversionResult.assetsDropped ?? [];
    console.debug(
      `[conversion-assets] ${persisted.written} written, ${persisted.failed} failed, ${dropped.length} dropped`,
    );
    if (persisted.failed > 0) {
      console.warn(
        `[conversion-assets] ${persisted.failed} of ${assets.length} images could not be written; `
        + 'their references were left as the converter wrote them',
      );
    }
    return {
      markdown: persisted.markdown,
      report: {
        written: persisted.written,
        dropped: [...dropped],
        ...(persisted.failed > 0 ? { writeFailed: persisted.failed } : {}),
      },
    };
  }

  async ingestSource(file: TFile, opts?: IngestOptions) {
    // #1221: serialize top-level ingest calls so concurrent callers cannot
    // overwrite singleton per-run fields or null out abortController mid-flight.
    if (this.ingestInFlight) {
      console.warn(`[WikiEngine] Skipping concurrent ingestSource(${file.path}) while another ingest is running`);
      return;
    }
    this.ingestInFlight = true;
    try {
      return await this.runIngestSource(file, opts);
    } finally {
      this.ingestInFlight = false;
      this.endIngestion();
    }
  }

  private async runIngestSource(file: TFile, opts?: IngestOptions): Promise<void> {
    console.debug('=== Ingestion started ===');
    console.debug('Source file:', file.path);
    if (opts?.contentOverride !== undefined) {
      console.debug('Content override length:', opts.contentOverride.length);
    }

    // v1.25.0 PR3 follow-up #7 + #8 (Bug C + D, e2e 2026-07-17): cancellation
    // setup + status bar entry MUST happen BEFORE the PDF early-return at
    // :745 — the PDF branch (ingestPdfSource) is an early return that
    // would skip every line below, including the AbortController +
    // onIngestionStart that users need to (a) see which file is currently
    // being converted and (b) cancel a long LLM call without killing
    // Obsidian. Pre-fix, the status bar stayed on the initial "LLM wiki"
    // placeholder forever and the click-to-cancel button was a no-op.
    //
    // v1.25.0 PR3 follow-up #8 (Bug D, e2e 2026-07-17): once `convertPdfToMarkdown`
    // finishes, `ingestPdfSource` re-enters `ingestSource` with `contentOverride`
    // set (line 727) — so this setup block runs TWICE per PDF ingest. Without
    // the guard below, the second invocation would overwrite `this.abortController`
    // with a fresh controller whose `signal` is NOT aborted, even if the user
    // clicked the status bar to cancel during PDF conversion. The fresh
    // controller also overwrites any in-flight cancellation signal.
    //
    // Guard: only initialize the controller if none exists yet. This keeps
    // the *original* abort signal live for both PDF and re-entered text
    // flows, so a single cancel-click propagates through both stages.
    // `onIngestionStart` is idempotent at the main.ts callback level (it
    // simply sets status bar text), so we still re-emit it for visual
    // refresh — that doesn't grow any state.
    if (this.abortController === null) {
      this.wasCancelled = false;
      this.abortController = new AbortController();
      this.onIngestionStart?.(file.basename);
    }

    if (await this.maybeRunConversion(file, opts)) return;
    const run = await this.prepareIngestRun(file, opts);
    if (!run) return;
    const { fileContent, totalStartTime, llmUsageAtStart } = run;

    const failedItems: Array<{ type: 'entity' | 'concept'; name: string; reason: string }> = [];
    let analysis: SourceAnalysis | null = null;
    // The merge triage records the run's contradictions (item-level and
    // page-level). Collect them here so the log entry and the report count
    // what was actually recorded.
    const triageContradictions: ContradictionInfo[] = [];
    this.triageContradictions = triageContradictions;
    // Path of the summary page written in Stage 2, tracked outside the try so
    // the cancellation path can remove it — see the AbortError branch below.
    let summaryPagePath: string | null = null;
    let previousSummaryContent: string | null = null;

    try {
      await this.ensureWikiStructure();

      const analysisPhase = await this.analyzeSourcePhase(file, opts);
      analysis = analysisPhase.analysis;
      const analysisTime = analysisPhase.elapsedMs;

      // Issue #514: a candidate the source only mentions gets no page. Decided
      // from the text before any page is planned — a name the note never says,
      // or says only in parentheses / enumerations / short list items, gets no
      // page and no further call; its mentions in the other candidates'
      // related_* lists go with it so the gate never manufactures a dead link.
      // Thresholds in code (candidate-gate.ts). Opt-in: it changes which pages
      // an ingest writes. Keyed on the wiki language (the names' language); a
      // note that declares a different `language:` carries translated names
      // and is not gated; a wiki language without a profile is reported, not
      // silently skipped — the user turned this on.
      const rawSource = opts?.contentOverride ?? await this.app.vault.read(file);
      const wikiLang = this.settings.wikiLanguage || 'en';
      const sourceLang = getSourceLanguage(file, this.app);
      const translated = sourceLang !== null && isCrossLanguage(sourceLang, wikiLang);

      const { stubPlan, tableApplied } = await this.applyCandidateGates({
        analysis,
        rawSource,
        file,
        wikiLang,
        translated,
      });
      const domainVocabulary = await this.applyDomainAxis({
        analysis,
        rawSource,
        file,
        tableApplied,
        stubPlan,
      });
      const deferred = this.applyCanonicalDeferral({ analysis, file, preserveCase: this.settings.slugCase === 'preserve', stubPlan });
      await this.shapeRelatedListsForRun({ analysis, file, stubPlan, domainVocabulary, batchCtx: opts?.batchCtx, sourceSlugOverride: opts?.sourceSlugOverride, deferred });
      const plan = await this.planPageSet({ analysis, file, stubPlan, sourceSlugOverride: opts?.sourceSlugOverride });
      const { totalSteps, plannedPaths, preserveCase, sourceSlug } = plan;
      let step = plan.step;
      await this.createDissentStubsPhase({ analysis, file, stubPlan, preserveCase, sourceSlug });
      // Stage 2: Summary Page Generation (contentOverride flows through opts)
      const summary = await this.writeSummaryPhase(file, analysis, plannedPaths, sourceSlug, opts, deferred);
      summaryPagePath = summary.path;
      previousSummaryContent = summary.previous;
      const summaryTime = summary.elapsedMs;

      const pageGen = await this.generateItemPages({
        analysis,
        file,
        sourceSlug,
        totalSteps,
        step,
        failedItems,
        reindex: opts?.reindex,
      });
      step = pageGen.stepAfter;
      const related = await this.updateRelatedPagesPhase({ analysis, file, sourceSlug, totalSteps, step, reindex: opts?.reindex });
      step = related.stepAfter;
      // Stage 5: Contradiction Recording
      // Stage 4.5: re-point folder-typed links on every page this run wrote.
      // A page written early in the run links to a sibling that does not
      // exist yet; the write-time corrector then trusts the extraction's
      // folder, and the sibling may land in the other one (the folder is
      // decided at dedup, #589). Only now does the vault know. Measured:
      // 35 of 314 folder-wrong links sat in Related sections of pages
      // whose target was born in the same run.
      const repointStart = Date.now();
      await this.repointLinksAfterRun([...analysis.created_pages, ...analysis.updated_pages]);
      console.debug(`[Time] Link re-point pass: ${Date.now() - repointStart}ms`);

      // Stage 6: Index & Log Update
      const indexStart = Date.now();
      step++;
      this.onProgress?.(
        getText(this.settings.language, 'ingestGeneratingIndex')
          .replace('{step}', String(step))
          .replace('{totalSteps}', String(totalSteps))
      );
      if (!opts?.deferIndex) await this.generateIndexFromEngine();
      // Compute total elapsed wall time + source bytes BEFORE updateLog so the
      // log entry can record both (issue #122 v3.1: ingest history needs timing).
      const totalTime = Date.now() - totalStartTime;
      const sourceSize = fileContent?.length ?? 0;
      await this.updateLog('ingest', analysis, triageContradictions, {
        durationSec: Math.round(totalTime / 1000),
        model: this.settings.model,
        sourceBytes: sourceSize,
        ...(analysis.embedded_image_analysis ? { embeddedImageAnalysis: analysis.embedded_image_analysis } : {}),
      });
      const indexTime = Date.now() - indexStart;
      console.debug(`[Time] Index Index & log update: ${indexTime}ms`);

      this.reportIngestSuccess({
        file,
        analysis,
        failedItems,
        triageContradictions,
        trigger: opts?.trigger,
        ...(opts?.conversionAssets ? { conversionAssets: opts.conversionAssets } : {}),
        llmUsageAtStart,
        totalTime,
        analysisTime,
        summaryTime,
        pageGen,
        relatedElapsed: related.elapsedMs,
        indexTime,
      });

    } catch (error) {
      await this.handleIngestFailure({
        file,
        opts,
        analysis,
        failedItems,
        triageContradictions,
        summaryPagePath,
        previousSummaryContent,
        totalStartTime,
        error,
      });
    } finally {
      this.triageContradictions = null;
      this.pendingMoves = [];
      this.endIngestion();
    }
  }

  /**
   * The candidate gate (#514) and its dissent table (S135).
   *
   * Moved out of `ingestSource` by #932 with its own comments: the block only
   * reads the extraction and a vault page list, and answers with the plan.
   */
  private async applyCandidateGates(args: {
    analysis: SourceAnalysis;
    rawSource: string;
    file: TFile;
    wikiLang: string;
    translated: boolean;
  }): Promise<{ stubPlan: StubCandidate[]; tableApplied: boolean }> {
    const { analysis, rawSource, file, wikiLang, translated } = args;
    // S135 outcome table: with `gateDissentStubs` on, the two gate halves
    // stop running in series (each with a veto) and become one decision
    // table — agreement keeps or drops as before, dissent births a stub
    // from the extraction's own summary (no LLM call). Requires the #514
    // opt-in, because the table needs the position verdict that setting
    // opts into; cross-language notes are not gated, same as below. The
    // full-page set is identical to the serial path's keep set (measured
    // over 1,153 items, three runs) — the table only converts drops.
    let stubPlan: StubCandidate[] = [];
    let tableApplied = false;
    if (
      this.settings.gateDissentStubs === true &&
      this.settings.skipMentionOnlyCandidates === true &&
      !translated
    ) {
      const pages = await this.getExistingWikiPages();
      const table = applyOutcomeTable(
        analysis,
        extractBody(rawSource),
        wikiLang,
        buildStubIdentityResolver(pages, this.settings.wikiFolder),
      );
      // `!table.applied` (no language profile) falls through to the serial
      // path, which reports the missing profile itself.
      if (table.applied) {
        tableApplied = true;
        const total = analysis.entities.length + analysis.concepts.length;
        if (table.dropped.length > 0) {
          const list = table.dropped.map(d => `${d.name} (${d.kind}, ${d.verdict})`).join('; ');
          console.warn(`[candidate-gate] ${file.path}: dropped ${table.dropped.length} of ${total} candidates — ${list}`);
          this.onProgress?.(`Candidate gate: ${table.dropped.length} dropped — ${list}`);
        }
        if (table.existing.length > 0) {
          const list = table.existing.map(d => `${d.name} (${d.kind}, ${d.cell})`).join('; ');
          console.debug(`[candidate-gate] ${file.path}: ${table.existing.length} dissent name(s) an existing page answers — ${list}`);
        }
        if (table.stubs.length > 0) {
          const list = table.stubs.map(s => `${s.item.name} (${s.kind}, ${s.cell})`).join('; ');
          console.warn(`[candidate-gate] ${file.path}: ${table.stubs.length} dissent stub(s) planned — ${list}`);
          this.onProgress?.(`Candidate gate: ${table.stubs.length} stub(s) from dissent — ${list}`);
        }
        analysis.entities = table.entities;
        analysis.concepts = table.concepts;
        stubPlan = table.stubs;
      }
    }

    if (!tableApplied && this.settings.skipMentionOnlyCandidates === true) {
      if (!translated) {
        // A dropped name the vault already has a page for keeps its edge:
        // the gate judges whether this note earns the page, not whether a
        // page another note earned may be linked. Same resolver as the
        // related-link corrector, so "known" means the same thing at both
        // ends of the pipeline.
        const resolve = buildVaultResolver({ wikiFolder: this.settings.wikiFolder, pages: await this.getExistingWikiPages() });
        const gated = gateCandidates(
          analysis,
          extractBody(rawSource),
          wikiLang,
          name => resolve(name) !== undefined,
        );
        if (!gated.applied) {
          console.debug(`[candidate-gate] ${file.path}: no language profile for "${wikiLang}" — gate not applied`);
          this.onProgress?.(`Candidate gate: no language profile for "${wikiLang}" — not applied`);
        } else if (gated.dropped.length > 0) {
          const list = gated.dropped.map(d => `${d.name} (${d.kind}, ${d.verdict})`).join('; ');
          const kept = gated.linkedAnyway.length > 0 ? ` — linked anyway (existing page): ${gated.linkedAnyway.join('; ')}` : '';
          console.warn(`[candidate-gate] ${file.path}: dropped ${gated.dropped.length} of ${analysis.entities.length + analysis.concepts.length} candidates — ${list}${kept}`);
          this.onProgress?.(`Candidate gate: ${gated.dropped.length} dropped — ${list}${kept}`);
          analysis.entities = gated.entities;
          analysis.concepts = gated.concepts;
        }
      }
    }

    return { stubPlan, tableApplied };
  }

  /**
   * The domain axis (#568) stages 3 and 5.
   *
   * Moved out of `ingestSource` by #932 with its own comments: it reads the
   * extraction and the vault's tag vocabulary, and answers with the vocabulary
   * the later phase shapes related lists against.
   */
  private async applyDomainAxis(args: {
    analysis: SourceAnalysis;
    rawSource: string;
    file: TFile;
    tableApplied: boolean;
    stubPlan: StubCandidate[];
  }): Promise<string[]> {
    const { analysis, rawSource, file, tableApplied, stubPlan } = args;
    // domain axis stage 3 (#568): the semantic half follows on the
    // survivors — the extraction reported per candidate how the source treats
    // it (`coverage`), the threshold in candidate-gate.ts says what is enough;
    // a missing value keeps the candidate. Then the per-item domain subset
    // is validated against the vault's tag vocabulary: a value no note
    // carries is dropped (logged), not written. Runs regardless of the #521
    // opt-in — the deterministic gate is upstream's setting, this half is
    // the local domain-axis design. Under the outcome table the threshold
    // has already been folded into the routing, so only the domain
    // validation runs — over the survivors AND the planned stubs, whose
    // frontmatter carries the same validated subset.
    let domainVocabulary: string[];
    {
      if (!tableApplied) {
        // #620 parity: a dropped name the vault already has a page for keeps
        // its edge in the survivors' related_* lists. Without the predicate
        // behaviour is unchanged. (The author's own link markup is folded
        // into applyCoverageThreshold's own sourceText path — see candidate-gate.ts.)
        const coverageResolve = buildVaultResolver({ wikiFolder: this.settings.wikiFolder, pages: await this.getExistingWikiPages() });
        const covered = applyCoverageThreshold(
          analysis,
          extractBody(rawSource),
          name => coverageResolve(name) !== undefined,
        );
        if (covered.dropped.length > 0) {
          const list = covered.dropped.map(d => `${d.name} (${d.kind}, ${d.verdict})`).join('; ');
          const kept = covered.linkedAnyway.length > 0 ? ` — linked anyway (existing page): ${covered.linkedAnyway.join('; ')}` : '';
          console.warn(`[candidate-gate] ${file.path}: dropped ${covered.dropped.length} of ${analysis.entities.length + analysis.concepts.length} candidates — ${list}${kept}`);
          this.onProgress?.(`Candidate gate: ${covered.dropped.length} dropped — ${list}${kept}`);
          analysis.entities = covered.entities;
          analysis.concepts = covered.concepts;
        }
      }
      // Stage 5 (#568): validation accepts exactly what the prompt offered —
      // the one vocabulary of vocabulary.ts (settings list + note tags + page
      // tags). A value outside it is dropped, not written.
      domainVocabulary = domainVocabularyOf(this.app, this.settings);
      for (const item of [...analysis.entities, ...analysis.concepts, ...stubPlan.map(s => s.item)]) {
        const selection = selectDomains(item.domains, domainVocabulary);
        if (selection.rejected.length > 0) {
          console.debug(`[domain-axis] ${file.path}: "${item.name}" — dropped ${selection.rejected.length} value(s) the vocabulary does not carry: ${selection.rejected.join(', ')}`);
        }
        if (selection.kept.length > 0) item.domains = selection.kept;
        else delete item.domains;
      }
    }

    return domainVocabulary;
  }

  /**
   * Sibling edges, related-name resolution and the unanswered count.
   *
   * Moved out of `ingestSource` by #932 with its own comments: deterministic,
   * no model call, and it writes only `analysis` plus the count the report
   * reads back.
   */
  private async shapeRelatedListsForRun(args: {
    analysis: SourceAnalysis;
    file: TFile;
    stubPlan: StubCandidate[];
    domainVocabulary: string[];
    batchCtx: object | undefined;
    sourceSlugOverride?: string;
    deferred: readonly DeferredCandidate[];
  }): Promise<void> {
    const { analysis, file, stubPlan, domainVocabulary, batchCtx, sourceSlugOverride, deferred } = args;
    const deferredLinks = deferred.length > 0
      ? new Set(deferred.map(d => formatCanonicalNoteLink(d.notePath)))
      : undefined;
    // Reset first: a note whose page set is written without a shaping pass must not
    // inherit the projection of the note before it (#664).
    this.pendingProjected = new Map();
    // Every page born from this note links its siblings, a related name
    // the vault answers is written under the page's own title and kind,
    // and a name nothing answers stays as written and is counted.
    // Deterministic, no model call; see core/related-shaping.ts.
    {
      const pages = await this.getExistingWikiPages();
      const resolvePath = buildVaultResolver({ wikiFolder: this.settings.wikiFolder, pages });
      const prefix = this.settings.wikiFolder + '/';
      const relOf = (path: string) => path.slice(prefix.length).replace(/\.md$/, '');
      const titleByRel = new Map(pages.map(p => [relOf(p.path), p.title]));
      const folders = (this.settings.watchedFolders ?? []).map(w => w.trim()).filter(Boolean);
      const configDir = this.app.vault.configDir;
      const noteTitles = folders.length === 0 ? [] : this.app.vault.getMarkdownFiles()
        // Issue #872 — this list answers "which note names already exist?", not
        // "which files may be ingested?". A file the user excluded from
        // ingestion is still a note in the vault, and a link to it is still a
        // true link, so the exclusion list must not remove it here. The
        // function that answers the ingest question is a different one
        // (`isIngestableSource`), and it consults the exclusion list.
        .filter(f => folders.some(w => isInSourceScope(f.path, w, false, this.settings.wikiFolder, configDir)))
        .map(f => f.basename);
      // Issue #729 Phase 1 (M0): the model-independent floor. Candidates come from
      // the vault's own link structure via the graph `build-graph` already produces,
      // so the write-time edges and the query path's PPR graph share one builder and
      // cannot drift. Built once per run — see coCitationRun for why that matters.
      const relByKey = new Map<string, string>();
      for (const p of pages) {
        const rel = relOf(p.path);
        const key = nameKey(titleByRel.get(rel) ?? '');
        if (key && !relByKey.has(key)) relByKey.set(key, rel);
      }
      const coCitation = await this.getCoCitationGraph(
        batchCtx,
        new Set(pages.map(p => relOf(p.path))),
      );
      const crossSourceCap = RELATED_BUDGET[this.ctx.granularity ?? this.settings.extractionGranularity].crossSource;
      const shaped = shapeRelatedLists(analysis, {
        resolve: name => {
          const rel = resolvePath(name);
          if (!rel) return undefined;
          return { title: titleByRel.get(rel) ?? name, kind: kindOf(rel) };
        },
        willExist: [...noteTitles, ...stubPlan.map(s => s.item.name)],
        ...(deferredLinks?.size ? { deferredLinks } : {}),
        vocabulary: domainVocabulary,
        granularity: this.ctx.granularity ?? this.settings.extractionGranularity,
        candidates: (self, exclude, placed) => {
          // `self` arrives as a name and the projection works in graph paths, so
          // this is the one place the two spaces meet.
          //
          // The subject's own links come from `placed`, not from the graph: the page
          // is written after this runs, so on a rebuild — where every page is new —
          // the graph has no entry for it and the projection would find nothing
          // (#1018). `resolvePath` is the same resolver the note-grounded names use,
          // so a name that resolves to no page contributes no target either way.
          const selfRel = resolvePath(self);
          const selfTargets = placed
            .map(name => resolvePath(name))
            .filter((rel): rel is string => rel !== undefined);
          if (!selfRel && selfTargets.length === 0) return [];
          const skip = new Set<string>();
          for (const k of exclude) {
            const rel = relByKey.get(k);
            if (rel) skip.add(rel);
          }
          // The page is written after this runs, so the graph has no entry for
          // it; its source rel is the one fact the caller knows that the graph
          // cannot. The shaper was about to offer same-note candidates on a
          // first-time page (re-ingest) — hand it the rel (#1017).
          const sourceRel = `sources/${sourceSlugOverride || resolveSourceSlug(file.path, {
            preserveCase: this.settings.slugCase === 'preserve',
          })}`;
          return coCitationCandidates(selfRel ?? self, coCitation, {
            exclude: skip,
            limit: crossSourceCap,
            selfTargets,
            selfSources: new Set([sourceRel]),
            // #1028, step 2: a hub is not evidence. One specific shared target is
            // enough, which is why this replaces the count floor rather than adding
            // to it — see `CoCitationOptions.specificity`.
            specificity: CO_CITATION_SPECIFICITY,
          })
            .map(rel => titleByRel.get(rel) ?? rel);
        },
      });
      analysis.entities = shaped.entities;
      analysis.concepts = shaped.concepts;
      this.pendingUnanswered = shaped.unanswered;
      this.pendingProjected = shaped.projected;
      if (shaped.unanswered.length > 0 || shaped.siblings > 0 || shaped.tags.length > 0 || shaped.crossSource > 0) {
        const list = shaped.unanswered.map(d => `${d.name} (on ${d.on})`).join('; ');
        const tagList = shaped.tags.map(d => `${d.name} (on ${d.on})`).join('; ');
        console.debug(`[related-shape] ${file.path}: ${shaped.siblings} sibling edge(s) added; ${shaped.crossSource} cross-source edge(s) added; ${shaped.unanswered.length} related name(s) nothing answers yet${list ? ` — ${list}` : ''}; ${shaped.tags.length} tag value(s) dropped${tagList ? ` — ${tagList}` : ''}`);
        this.onProgress?.(`Related lists: ${shaped.siblings} sibling edges, ${shaped.crossSource} cross-source edges, ${shaped.unanswered.length} unanswered names, ${shaped.tags.length} tag values dropped`);
      }
    }
  }

  /**
   * Stage 3: the entity and concept pages.
   *
   * Moved out of `ingestSource` by #932 with its own comments. The runner owns
   * the retry and the rate-limit handling; this method owns the task list, the
   * progress text, and the failures the report lists.
   */
  private async generateItemPages(args: {
    analysis: SourceAnalysis;
    file: TFile;
    sourceSlug: string;
    totalSteps: number;
    step: number;
    failedItems: Array<{ type: 'entity' | 'concept'; name: string; reason: string }>;
    /** #785 — absent outside a re-index run. */
    reindex?: ReindexRunState;
  }): Promise<{ count: number; elapsedMs: number; concurrency: number; stepAfter: number }> {
    const { analysis, file, sourceSlug, totalSteps, failedItems, reindex } = args;
    let step = args.step;
    // Stage 3: Entity/Concept Page Generation
    // v1.25.1 Phase C-PR1: retry + rate-limit template extracted to
    // engine-internals/page-batch-runner.ts (eliminates ~60% duplication
    // with Stage 4 and makes the retry path unit-testable).
    const pageGenStart = Date.now();

    const concurrency = this.settings.pageGenerationConcurrency ?? 1;
    const batchDelay = this.settings.batchDelayMs ?? 300;

    if (concurrency > 1) {
      console.debug(`[Parallel] concurrency: ${concurrency}, batch delay: ${batchDelay}ms, total tasks: ${analysis.entities.length + analysis.concepts.length}`);
    } else {
      console.debug(`[Serial] generating pages sequentially, total tasks: ${analysis.entities.length + analysis.concepts.length}`);
    }

    const pageGenTasks = [
      ...analysis.entities.map((e, i) => ({
        id: `entity:${e.name}`,
        payload: { type: 'entity' as const, name: e.name, index: i },
      })),
      ...analysis.concepts.map((c, i) => ({
        id: `concept:${c.name}`,
        payload: { type: 'concept' as const, name: c.name, index: i },
      })),
    ];

    const pageGenResult = await runBatchedWithRetry<typeof pageGenTasks[number]['payload']>({
      tasks: pageGenTasks,
      concurrency,
      batchDelayMs: batchDelay,
      checkCancelled: () => this.checkCancelled('ingest'),
      apiDelay: (ms: number) => this.apiDelay(ms),
      onRetry: () => {
        // A run that dies inside a retry is in 'retry', not in the stage that
        // queued it (#1058 D2-8).
        this.ingestStage = 'retry';
      },
      onProgress: (_id) => {
        step++;
        const task = pageGenTasks[step - 1]?.payload;
        if (task) {
          this.onProgress?.(
            getText(this.settings.language, 'ingestCreatingItem')
              .replace('{step}', String(step))
              .replace('{totalSteps}', String(totalSteps))
              .replace('{type}', getText(
                this.settings.language,
                task.type === 'entity' ? 'ingestItemTypeEntity' : 'ingestItemTypeConcept'
              ))
              .replace('{name}', task.name)
          );
        }
      },
      execute: async (task) => {
        this.ingestStage = task.type === 'entity' ? 'entity' : 'concept';
        if (task.type === 'entity') {
          const entity = analysis.entities[task.index];
          try {
            const entityResult = await this.pageFactory.createOrUpdateEntityPage(entity, analysis, file, [], sourceSlug, this.pendingProjected.get(`entities:${nameKey(entity.name)}`), reindex);
            if (entityResult.path) {
              if (entityResult.created) analysis.created_pages.push(entityResult.path);
              else recordUpdatedPage(analysis, entityResult.path);
            }
            return { success: true as const };
          } catch (error) {
            const reason = error instanceof Error ? error.message : String(error);
            console.error(`Entity "${entity.name}" failed:`, reason);
            return { success: false as const, failureReason: reason };
          }
        }
        const concept = analysis.concepts[task.index];
        try {
          const conceptResult = await this.pageFactory.createOrUpdateConceptPage(concept, analysis, file, [], sourceSlug, this.pendingProjected.get(`concepts:${nameKey(concept.name)}`), reindex);
          if (conceptResult.path) {
            if (conceptResult.created) analysis.created_pages.push(conceptResult.path);
            else recordUpdatedPage(analysis, conceptResult.path);
          }
          return { success: true as const };
        } catch (error) {
          const reason = error instanceof Error ? error.message : String(error);
          console.error(`Concept "${concept.name}" failed:`, reason);
          return { success: false as const, failureReason: reason };
        }
      },
    });

    // Sync state out of the runner result (runner doesn't own our analysis state).
    const count = pageGenResult.succeeded + pageGenResult.failed.length;
    for (const f of pageGenResult.failed) {
      const isEntity = f.id.startsWith('entity:');
      failedItems.push({
        type: isEntity ? 'entity' : 'concept',
        name: f.id.split(':')[1] ?? f.id,
        reason: f.reason,
      });
    }
    if (pageGenResult.rateLimitInfo) {
      console.warn(
        `[Rate Limit] Page generation: ${pageGenResult.rateLimitInfo.count} item(s) failed with 429, ` +
        `suggested concurrency=${pageGenResult.rateLimitInfo.suggestedConcurrency}, ` +
        `delay=${pageGenResult.rateLimitInfo.suggestedDelay}ms`
      );
      new Notice(
        formatRateLimitNotice(pageGenResult.rateLimitInfo, this.settings.language),
        NOTICE_RATE_LIMIT
      );
    }
    const elapsedMs = Date.now() - pageGenStart;
    console.debug(`[Time] Page generation phase complete: ${elapsedMs}ms (avg ${count > 0 ? Math.round(elapsedMs / count) : 0}ms/page)`);

    return { count, elapsedMs, concurrency, stepAfter: step };
  }

  /**
   * Stage 4: the related-page updates, on the same runner as Stage 3.
   *
   * Moved out of `ingestSource` by #932 with its own comments. Its progress
   * text is numbered from the caller's `step`, so the phase is told where it
   * starts.
   */
  private async updateRelatedPagesPhase(args: {
    analysis: SourceAnalysis;
    file: TFile;
    sourceSlug: string;
    totalSteps: number;
    step: number;
    /** #785 — absent outside a re-index run. */
    reindex?: ReindexRunState;
  }): Promise<{ elapsedMs: number; stepAfter: number }> {
    this.ingestStage = 'save';
    const { analysis, file, sourceSlug, totalSteps, reindex } = args;
    let step = args.step;
    // Stage 4: Related Pages Update (same runner, different execute fn)
    const relatedStart = Date.now();
    const relatedConcurrency = this.settings.pageGenerationConcurrency ?? 1;
    const relatedDelay = this.settings.batchDelayMs ?? 300;

    const relatedTasks = analysis.related_pages.map((name, idx) => ({
      id: `related:${name}`,
      payload: { name, index: idx, stepNum: step + idx + 1 },
    }));

    const relatedResult = await runBatchedWithRetry<typeof relatedTasks[number]['payload']>({
      tasks: relatedTasks,
      concurrency: relatedConcurrency,
      batchDelayMs: relatedDelay,
      checkCancelled: () => this.checkCancelled('ingest'),
      apiDelay: (ms: number) => this.apiDelay(ms),
      onProgress: (id) => {
        const task = relatedTasks.find(t => t.id === id);
        if (task) {
          this.onProgress?.(
            getText(this.settings.language, 'ingestUpdating')
              .replace('{step}', String(task.payload.stepNum))
              .replace('{totalSteps}', String(totalSteps))
              .replace('{name}', task.payload.name)
          );
        }
      },
      execute: async (task) => {
        try {
          const updatedPath = await this.pageFactory.updateRelatedPage(task.name, analysis, file, sourceSlug, reindex);
          if (updatedPath) {
            recordUpdatedPage(analysis, updatedPath);
          }
          return { success: true as const };
        } catch (error) {
          const reason = error instanceof Error ? error.message : String(error);
          console.error(`Related page "${task.name}" update failed:`, reason);
          return { success: false as const, failureReason: reason };
        }
      },
    });

    const relatedCount = relatedResult.succeeded;
    const relatedTotal = relatedTasks.length;
    const relatedTime = Date.now() - relatedStart;
    const relatedModeLabel = relatedConcurrency > 1 ? `parallel(concurrency:${relatedConcurrency})` : 'serial';
    console.debug(
      `[Time] Related page update phase complete: ${relatedTime}ms ` +
      `(${relatedModeLabel}, ${relatedCount}/${relatedTotal} pages succeeded)`
    );
    step += relatedTotal;

    if (relatedResult.rateLimitInfo) {
      console.warn(
        `[Rate Limit] Related pages update: ${relatedResult.rateLimitInfo.count} item(s) failed with 429, ` +
        `suggested concurrency=${relatedResult.rateLimitInfo.suggestedConcurrency}, ` +
        `delay=${relatedResult.rateLimitInfo.suggestedDelay}ms`
      );
      new Notice(
        formatRateLimitNotice(relatedResult.rateLimitInfo, this.settings.language),
        NOTICE_RATE_LIMIT
      );
    }

    return { elapsedMs: relatedTime, stepAfter: step };
  }

  /**
   * The console summary and the completion report for a successful run.
   *
   * Moved out of `ingestSource` by #932. Two facts are worth naming because
   * they are easy to lose here: the page counts dedup first (#173 Symptom B),
   * and the per-step LLM table is summed per call, so concurrent steps overlap
   * rather than partition the total.
   */
  private reportIngestSuccess(args: {
    file: TFile;
    analysis: SourceAnalysis;
    failedItems: Array<{ type: 'entity' | 'concept'; name: string; reason: string }>;
    triageContradictions: ContradictionInfo[];
    trigger: 'auto' | 'manual' | undefined;
    llmUsageAtStart: ReturnType<typeof snapshotTaskUsage>;
    totalTime: number;
    analysisTime: number;
    summaryTime: number;
    pageGen: { count: number; elapsedMs: number; concurrency: number };
    relatedElapsed: number;
    indexTime: number;
    /** What the conversion behind this run did with its images (#1083 stage 2). */
    conversionAssets?: ConversionAssetsReport;
  }): void {
    const {
      file, analysis, failedItems, triageContradictions, trigger, llmUsageAtStart,
      totalTime, analysisTime, summaryTime, pageGen, relatedElapsed, indexTime, conversionAssets,
    } = args;
    const updated = analysis.updated_pages.length;
    // Issue #173 Symptom B: dedup before counting/listing — a duplicated
    // surface-form (e.g. the LLM emitting the same path twice) must not
    // inflate the report count or the "Created" listing.
    const dedupedCreatedPages = dedupPages(analysis.created_pages);
    const entitiesCreated = dedupedCreatedPages.filter(p => p.includes('/entities/')).length;
    const conceptsCreated = dedupedCreatedPages.filter(p => p.includes('/concepts/')).length;
    const modeLabel = (this.settings.pageGenerationConcurrency ?? 1) > 1 ? `parallel(concurrency:${this.settings.pageGenerationConcurrency})` : 'serial';
    // totalTime was computed above; do not redeclare here.

    console.debug('=== Ingestion complete ===');
    console.debug(`Ingestion complete [${modeLabel}]: Created ${dedupedCreatedPages.length} pages (${entitiesCreated} entities + ${conceptsCreated} concepts), Updated ${updated} pages`);
    console.debug(`[Total time] ${totalTime}ms (${Math.round(totalTime/1000)}s)`);
    console.debug('[Phase breakdown]:');
    console.debug(`  - Source analysis: ${analysisTime}ms`);
    console.debug(`  - Summary page generation: ${summaryTime}ms`);
    console.debug(`  - Page gen (${pageGen.concurrency}concurrency): ${pageGen.elapsedMs}ms`);
    console.debug(`  - Related page update: ${relatedElapsed}ms`);
    console.debug(`  - Index & log: ${indexTime}ms`);
    // Inside the phases, per step. Page generation is the phase this exists
    // for: one interval above, four steps below it — path resolution's dedup
    // call, the page write, the merge triage and the body merge.
    const llmByTask = formatTaskUsage(taskUsageSince(llmUsageAtStart));
    if (llmByTask.length > 0) {
      console.debug('[LLM time by step] (summed per call; concurrent steps overlap)');
      for (const line of llmByTask) console.debug(line);
    }

    this.onDone?.({
      sourceFile: file.path,
      createdPages: dedupedCreatedPages,
      updatedPages: analysis.updated_pages,
      entitiesCreated,
      conceptsCreated,
      failedItems,
      contradictionsFound: triageContradictions.length,
      success: true,
      elapsedSeconds: Math.round(totalTime / 1000),
      ...(analysis.embedded_image_analysis ? { embeddedImageAnalysis: analysis.embedded_image_analysis } : {}),
      // An empty `dropped` and no failed write is a document with no images, or a backend that
      // produces none: say nothing rather than claim "0 of 0". Anything refused by the caps or
      // lost to a failed write is a gap between what the PDF held and what the vault has.
      ...(conversionAssets && (conversionAssets.dropped.length > 0 || (conversionAssets.writeFailed ?? 0) > 0)
        ? { conversionAssets }
        : {}),
      // v1.22.6 #204: Propagate trigger so completion can route UI.
      trigger,
    });
  }

  private async writeSummaryPhase(
    file: TFile,
    analysis: SourceAnalysis,
    plannedPaths: string[],
    sourceSlug: string,
    opts?: IngestOptions,
    deferred: readonly DeferredCandidate[] = [],
  ): Promise<{ path: string; previous: string | null; elapsedMs: number }> {
    const previous = opts?.reindex
      ? await this.tryReadFile(`${this.settings.wikiFolder}/sources/${sourceSlug}.md`)
      : null;
    const start = Date.now();
    const path = await this.createSummaryPage(file, analysis, plannedPaths, sourceSlug, opts?.contentOverride, deferred);
    const elapsedMs = Date.now() - start;
    console.debug(`[Time] Summary page generation: ${elapsedMs}ms`);
    analysis.created_pages.push(path);
    return { path, previous, elapsedMs };
  }

  /**
   * What a failed or cancelled run leaves behind.
   *
   * Moved out of `ingestSource` by #932 with its own comments. Two exits share
   * one entry point: a cancel reports a partial success and returns, any other
   * error reports and re-throws so the caller's retry and log semantics apply.
   */
  private async handleIngestFailure(args: {
    file: TFile;
    opts: IngestOptions | undefined;
    analysis: SourceAnalysis | null;
    failedItems: Array<{ type: 'entity' | 'concept'; name: string; reason: string }>;
    triageContradictions: ContradictionInfo[];
    summaryPagePath: string | null;
    previousSummaryContent?: string | null;
    totalStartTime: number;
    error: unknown;
  }): Promise<void> {
    const { file, opts, analysis, failedItems, triageContradictions, summaryPagePath, previousSummaryContent = null, totalStartTime, error } = args;
    // A move is a durable change to the vault. The success path writes the moves
    // into the ingest log; this failure path writes no log entry — enumerate the
    // moves here so a failed run cannot leave the user with a renamed page and a
    // log that says nothing (#677).
    if (this.pendingMoves.length > 0) {
      console.warn(
        `Ingest failed for ${file.path}; ${this.pendingMoves.length} page(s) were moved during the run: ` +
        this.pendingMoves.map(m => `${m.from} → ${m.to} (${m.classification})`).join('; '),
      );
    }
    const createdPages = dedupPages(analysis?.created_pages || []);

    if (error instanceof DOMException && error.name === 'AbortError') {
      this.wasCancelled = true;
      console.debug('=== Ingestion cancelled by user ===');

      // A cancelled ingest must not read as a completed one: the summary
      // page doubles as the completion marker (isAlreadyIngested checks its
      // existence), so leaving it behind freezes the half-finished ingest as
      // done and every later trigger skips the source. Trash it — the next
      // trigger then re-ingests cleanly. Content pages stay: a re-ingest
      // merges them additively.
      if (summaryPagePath) {
        try {
          if (previousSummaryContent !== null) {
            const existing = this.app.vault.getAbstractFileByPath(summaryPagePath);
            if (existing instanceof TFile) {
              await this.app.vault.process(existing, () => previousSummaryContent);
              this.invalidatePageCaches(summaryPagePath);
            } else {
              await this.app.vault.create(summaryPagePath, previousSummaryContent);
            }
            console.debug('Cancelled re-ingest: restored previous summary page:', summaryPagePath);
          } else {
            await this.deleteFile(summaryPagePath);
            console.debug('Cancelled ingest: removed summary page so the source re-ingests:', summaryPagePath);
          }
        } catch (cleanupError) {
          console.warn('Cancelled ingest: could not restore/remove summary page:', summaryPagePath, cleanupError);
        }
      }
      const reportedCreated = createdPages.filter(p => p !== summaryPagePath);

      new Notice(getText(this.settings.language, 'ingestionCancelled'), NOTICE_NORMAL);
      this.onDone?.({
        sourceFile: file.path,
        createdPages: reportedCreated,
        updatedPages: analysis?.updated_pages || [],
        entitiesCreated: reportedCreated.filter(p => p.includes('/entities/')).length,
        conceptsCreated: reportedCreated.filter(p => p.includes('/concepts/')).length,
        failedItems,
        contradictionsFound: triageContradictions.length,
        success: false,
        cancelled: true,
        errorMessage: 'Cancelled by user',
        elapsedSeconds: Math.round((Date.now() - totalStartTime) / 1000),
        // v1.22.6 #204: Propagate trigger so completion can route UI.
        trigger: opts?.trigger,
      });
      return;
    }

    console.error('=== Ingestion failed ===');
    console.error('Error:', error);
    const errorMsg = error instanceof Error ? error.message : String(error);

    this.onDone?.({
      sourceFile: file.path,
      createdPages,
      updatedPages: analysis?.updated_pages || [],
      entitiesCreated: createdPages.filter(p => p.includes('/entities/')).length,
      conceptsCreated: createdPages.filter(p => p.includes('/concepts/')).length,
      failedItems,
      contradictionsFound: triageContradictions.length,
      success: false,
      errorMessage: errorMsg,
      failedStage: this.ingestStage,
      elapsedSeconds: Math.round((Date.now() - totalStartTime) / 1000),
      // v1.22.6 #204: Propagate trigger so completion can route UI.
      trigger: opts?.trigger,
    });
    throw error;
  }

  /**
   * The markdown-conversion branch, and the routing that decides to enter it.
   *
   * Moved out of `ingestSource` by #932 with its own comments. Answers true
   * when this call already handled the ingest, so the caller returns.
   */
  private async maybeRunConversion(file: TFile, opts: IngestOptions | undefined): Promise<boolean> {
    // v1.25.0 PR2 redo + Altitude #1/#2 (v1.27.0 MINOR #404 follow-up):
    // markdown-conversion ingest path. The configured backend (provider's
    // native PDF handling or MinerU's online API) transcribes the source
    // file to markdown, the result is cached by content hash, then the
    // standard ingest path re-runs with the markdown as a virtual body
    // (contentOverride). No sidecar file is written by this branch — the
    // `.obsidian` cache is the sole persistent artifact unless the user
    // has explicitly opted in via `writePdfMarkdownToVault`.
    //
    // Routing:
    // - Native backend: PDF only (Anthropic Vision / OpenAI Vision's
    //   PDF handling is the established scope; their image / Office
    //   input surfaces are not exercised by this branch).
    // - MinerU backend: PDF + images (png/jpg/jpeg/jp2/webp/gif/bmp) +
    //   Office docs (doc/docx/ppt/pptx/xls/xlsx). Per the MinerU API
    //   docs, the Precise parser accepts the full set; the routing
    //   check below uses MINERU_CONVERSION_EXTENSIONS.
    //
    // Guard: only dispatch to the conversion branch when the caller has
    // NOT already provided a converted body — otherwise this would recurse
    // forever (the conversion result is fed back as contentOverride and
    // `ingestConversionSource` re-enters this method).
    if (!opts?.contentOverride) {
      const ext = file.extension.toLowerCase();
      const needsMineruConversion = this.settings.markdownConversionBackend === 'mineru'
        && (MINERU_CONVERSION_EXTENSIONS as readonly string[]).includes(ext);
      const isPdf = ext === 'pdf';
      if (needsMineruConversion || isPdf) {
        try {
          await this.ingestConversionSource(file, opts);
          return true;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          this.wasCancelled = true;
          new Notice(getText(this.settings.language, 'ingestionCancelled'), NOTICE_NORMAL);
          return true;
        }
        throw error;
      } finally {
        // Successful conversion re-enters this method and clears the shared
        // controller in the main finally block. Pre-conversion exits do not.
        if (this.abortController !== null) this.endIngestion();
      }
      }
    }

    return false;
  }

  /**
   * Read the body, apply the #164 requirements gate, and arm the run.
   *
   * Moved out of `ingestSource` by #932 with its own comments. Answers null
   * when the source is skipped, in which case the skip has already been
   * reported and torn down.
   */
  private async prepareIngestRun(
    file: TFile,
    opts: IngestOptions | undefined,
  ): Promise<{ fileContent: string; totalStartTime: number; llmUsageAtStart: ReturnType<typeof snapshotTaskUsage> } | null> {
    // A new run starts unlabelled; a stage marks itself when it begins.
    this.ingestStage = undefined;
    // #164 pre-ingest requirements gate. Empty/type are hard skips; a duplicate
    // auto-skips, except interactive ingest prompts first.
    //
    // #688: this gate no longer runs "BEFORE any cancellation/UI setup" — the
    // controller and the start hook were moved above it in v1.25.0, because the
    // PDF branch needs them. A skip here therefore has something to tear down,
    // and the return below sits above the main `try`, so it must do it itself.
    const fileContent = opts?.contentOverride ?? await this.app.vault.read(file);
    const rejection = opts?.forceReingest ? null : await this.checkRequirements(file, fileContent, opts?.batchCtx);
    if (rejection) {
      const confirmed = rejection.reason === 'duplicate' && opts?.interactive && this.onConfirmReingest
        ? await this.onConfirmReingest(file, rejection)
        : false;
      if (!confirmed) {
        this.reportSkip(file, rejection, opts);
        this.endIngestion();
        return null;
      }
    }

    const totalStartTime = Date.now();
    const llmUsageAtStart = snapshotTaskUsage();
    // Resolved once per run, so every reader charges the same granularity (#168).
    // A batch context is what a folder or file-list ingest has; a single file is
    // the command that hands one path to `ingestSource`.
    this.ctx.granularity = resolveGranularity(this.settings, ingestModeOf(opts?.batchCtx));

    // Setup cancellation support
    // v1.25.0 PR3 follow-up #7 (Bug C): AbortController / onIngestionStart
    // already initialized above (line ~700, before PDF dispatch) so the
    // status bar is correct and cancellation is wired for both PDF and
    // text flows. We intentionally do NOT re-create the AbortController
    // here — it would create a race window where cancelIngestion() could
    // abort the *previous* instance instead of the current one.

    // Long-source warning: large files trigger iterative batch extraction
    // (multiple LLM passes), which takes significantly longer than small files.
    const LONG_SOURCE_LINE_THRESHOLD = 1000;
    const lineCount = fileContent.split('\n').length;
    if (lineCount > LONG_SOURCE_LINE_THRESHOLD) {
      const sizeKB = Math.round(fileContent.length / 1024);
      new Notice(
        getText(this.settings.language, 'longSourceNotice')
          .replace('{filename}', file.basename)
          .replace('{lines}', String(lineCount))
          .replace('{size}', sizeKB >= 1024 ? `${(sizeKB / 1024).toFixed(1)}MB` : `${sizeKB}KB`),
        NOTICE_NORMAL
      );
      console.debug(`[Long Source] ${file.basename}: ${lineCount} lines, ${sizeKB}KB — long ingestion expected`);
    }

    this.onProgress?.(
      getText(this.settings.language, 'ingestAnalyzing').replace('{filename}', file.basename)
    );

    return { fileContent, totalStartTime, llmUsageAtStart };
  }

  /**
   * The step total, the planned page paths, and the canonical source slug.
   *
   * Moved out of `ingestSource` by #932 with its own comments. The paths are
   * planned before any write so the summary page's links land on canonical
   * paths, and the slug is derived once so every page of the run agrees.
   */
  private async planPageSet(args: {
    analysis: SourceAnalysis;
    file: TFile;
    stubPlan: StubCandidate[];
    sourceSlugOverride?: string;
  }): Promise<{ totalSteps: number; step: number; plannedPaths: string[]; preserveCase: boolean; sourceSlug: string }> {
    const { analysis, file, stubPlan, sourceSlugOverride } = args;
    const totalSteps = 1 + analysis.entities.length + analysis.concepts.length + analysis.related_pages.length + 2;
    const step = 1;

    const plannedPaths: string[] = [];
    const preserveCase = this.settings.slugCase === 'preserve';
    for (const entity of analysis.entities) {
      plannedPaths.push(normalizePath(`${this.settings.wikiFolder}/entities/${slugify(entity.name, preserveCase)}.md`));
    }
    for (const concept of analysis.concepts) {
      plannedPaths.push(normalizePath(`${this.settings.wikiFolder}/concepts/${slugify(concept.name, preserveCase)}.md`));
    }
    // S135: stub pages will exist too — planned like any page, so links
    // the summary makes to their names land on the canonical path.
    for (const stub of stubPlan) {
      plannedPaths.push(stubPath({ wikiFolder: this.settings.wikiFolder, preserveCase, normalizePath }, stub));
    }

    this.onProgress?.(
      getText(this.settings.language, 'ingestCreatingSummary')
        .replace('{step}', String(step))
        .replace('{totalSteps}', String(totalSteps))
    );
    await this.apiDelay();

    // Issue #155: derive the source slug (<basename>-<path fingerprint>) ONCE,
    // before any page is written, so the summary page, entity/concept backlinks,
    // and related pages all reference the same canonical [[sources/<slug>]].
    // Drifted-note re-ingest (#1194) overrides this with the scanned page's
    // existing slug so moved notes and pre-#155 short pages update in place.
    const sourceSlug = sourceSlugOverride || resolveSourceSlug(file.path, { preserveCase });

    return { totalSteps, step, plannedPaths, preserveCase, sourceSlug };
  }

  /**
   * Stage 1: the extraction, and the failure message when it comes back empty.
   *
   * Moved out of `ingestSource` by #932 with its own comments. A null answer is
   * an error, not a skip: the message names the console and, when the user
   * opted into a custom repetition penalty, the likely cause.
   */
  private async analyzeSourcePhase(
    file: TFile,
    opts: IngestOptions | undefined,
  ): Promise<{ analysis: SourceAnalysis; elapsedMs: number }> {
    // Stage 1: Source Analysis (contentOverride flows via opts)
    this.ingestStage = 'analyze';
    const analysisStart = Date.now();
    const analysis = await this.sourceAnalyzer.analyzeSource(file, {
      ...(opts?.contentOverride !== undefined ? { contentOverride: opts.contentOverride } : {}),
    });
    if (!analysis) {
      // When the user opted into a custom repetitionPenalty, append the
      // localized hint so the failure names the likely cause (see
      // repetition-penalty-hint.ts for the E2E rationale).
      throw new Error(
        `Source analysis failed for "${file.basename}". Check the developer console (Ctrl+Shift+I) for network or API errors. If you see SSL/network errors, verify your provider URL and network connection.` +
        buildRepetitionPenaltyHint(
          this.settings.language,
          this.settings.repetitionPenalty,
          this.settings.provider,
        ),
      );
    }
    const elapsedMs = Date.now() - analysisStart;
    console.debug(`[Time] Source analysis phase: ${elapsedMs}ms`);
    console.debug('Analysis result:', JSON.stringify(analysis, null, 2));

    this.checkCancelled('ingest');

    return { analysis, elapsedMs };
  }

  /**
   * S135: write the dissent stubs before any generation.
   *
   * Moved out of `ingestSource` by #932 with its own comments. Deterministic
   * writes, no model call, and a path that already exists is a slug collision
   * that is skipped rather than overwritten.
   */
  /**
   * #326 Track B — the notes the user nominated as canonical, as an index.
   *
   * Empty when `canonicalEntityFolders` is unset, which is every user who never opened the
   * setting. The index is built per run rather than cached: a folder list changes on the order of
   * days, but the *contents* change whenever the user edits a note, and a stale index would defer
   * to a note that no longer exists. `getMarkdownFiles` is an in-memory enumeration and the
   * frontmatter read is a metadata-cache lookup, so the cost is proportional to the nominated
   * folders rather than to the vault.
   */
  private buildCanonicalIndex(): CanonicalIndex {
    const rawFolders = this.settings.canonicalEntityFolders ?? [];
    if (rawFolders.length === 0) return CanonicalIndex.build([]);
    const { valid, rejected } = filterValidCanonicalFolders(rawFolders, this.settings.wikiFolder);
    if (rejected.length > 0) {
      console.warn(`[canonical] ignoring folder(s) overlapping wikiFolder "${this.settings.wikiFolder}": ${rejected.join(', ')}`);
    }
    const prefixes = valid.map((f) => `${f}/`);
    if (prefixes.length === 0) return CanonicalIndex.build([]);
    const notes: CanonicalNote[] = [];
    for (const f of this.app.vault.getMarkdownFiles()) {
      if (!prefixes.some((p) => f.path.startsWith(p))) continue;
      const fm = this.app.metadataCache.getFileCache(f)?.frontmatter as { aliases?: unknown } | undefined;
      const aliases = Array.isArray(fm?.aliases)
        ? fm.aliases.filter((a): a is string => typeof a === 'string' && a.trim().length > 0)
        : undefined;
      notes.push({
        path: normalizePath(f.path),
        name: f.basename,
        ...(aliases === undefined ? {} : { aliases }),
      });
    }
    return CanonicalIndex.build(notes);
  }

  /**
   * #326 Track B — defer candidates claimed by a user-owned note without writing stubs or
   * modifying either the user's note or any already-existing wiki page.
   */
  private applyCanonicalDeferral(args: {
    analysis: SourceAnalysis;
    file: TFile;
    preserveCase: boolean;
    stubPlan: StubCandidate[];
  }): DeferredCandidate[] {
    const { analysis, file, preserveCase, stubPlan } = args;
    const index = this.buildCanonicalIndex();
    if (index.isEmpty) return [];

    const sourcePath = normalizePath(file.path);
    const findExistingWikiPath = (name: string, kind: 'entity' | 'concept'): string | null => {
      const folder = kind === 'entity' ? WIKI_SUBFOLDERS.entities : WIKI_SUBFOLDERS.concepts;
      const candidatePath = normalizePath(`${this.settings.wikiFolder}/${folder}/${slugify(name, preserveCase)}.md`);
      return this.app.vault.getAbstractFileByPath(candidatePath) ? candidatePath : null;
    };

    const plan = planCanonicalDeferrals(analysis, index, {
      excludePaths: [sourcePath],
      findExistingWikiPath,
    });
    const deferred: DeferredCandidate[] = [...plan.deferred];
    const keptExisting: DeferredCandidate[] = [...plan.keptExisting];
    const claimedKeys = new Set(deferred.map(d => index.lookup(d.name).matchedKey ?? d.name));

    // Dissent stubs planned before deferral must obey the same canonical rule
    // so no stub page is written beside a user-owned note (#1104 review finding 2).
    if (stubPlan.length > 0) {
      const remaining: StubCandidate[] = [];
      for (const stub of stubPlan) {
        const lookup = index.lookup(stub.item.name);
        if (lookup.notePath === null || lookup.notePath === sourcePath) {
          remaining.push(stub);
          continue;
        }
        const key = lookup.matchedKey ?? stub.item.name;
        if (!claimedKeys.has(key)) {
          claimedKeys.add(key);
          const existingWikiPath = findExistingWikiPath(stub.item.name, stub.kind) ?? undefined;
          const entry: DeferredCandidate = {
            name: stub.item.name,
            kind: stub.kind,
            notePath: lookup.notePath,
            item: stub.item,
            ...(existingWikiPath ? { existingWikiPath } : {}),
          };
          deferred.push(entry);
          if (existingWikiPath) keptExisting.push(entry);
        }
      }
      stubPlan.splice(0, stubPlan.length, ...remaining);
    }

    if (plan.collisions.size > 0) this.reportCanonicalCollisions(plan.collisions);
    if (deferred.length === 0) return [];

    analysis.entities = plan.entities;
    analysis.concepts = plan.concepts;
    retargetDeferredRelatedLinks(analysis, deferred);

    if (keptExisting.length > 0) {
      const kept = keptExisting.map((d) => `${d.existingWikiPath} (deferred to ${d.notePath})`).join('; ');
      console.warn(`[canonical] ${file.path}: left existing wiki page(s) untouched — ${kept}`);
      this.onProgress?.(`Left ${keptExisting.length} existing wiki page(s) untouched; deferred to your notes.`);
    }

    const list = deferred.map((d) => `${d.name} -> ${d.notePath}`).join('; ');
    console.debug(`[canonical] ${file.path}: ${deferred.length} candidate(s) deferred to your own notes — ${list}`);
    return deferred;
  }

  private reportCanonicalCollisions(collisions: ReadonlyMap<string, readonly string[]>): void {
    if (collisions.size === 0) return;
    for (const [key, paths] of collisions) {
      console.warn(`[canonical] two nominated notes claim "${key}": ${paths.join(', ')} — the first path wins`);
    }
    this.onProgress?.(getText(this.settings.language, 'canonicalFoldersCollision')
      .replace('{{key}}', [...collisions.keys()][0])
      .replace('{{paths}}', [...collisions.values()][0].join(', ')));
  }

  private async createDissentStubsPhase(args: {
    analysis: SourceAnalysis;
    file: TFile;
    stubPlan: StubCandidate[];
    preserveCase: boolean;
    sourceSlug: string;
  }): Promise<void> {
    const { analysis, file, stubPlan, preserveCase, sourceSlug } = args;
    // S135: birth the dissent stubs — deterministic writes, no LLM call,
    // before any generation so every page produced this run can already
    // link to them. A path that exists is a slug collision and is skipped,
    // never overwritten (identity was resolved against titles + aliases).
    if (stubPlan.length > 0) {
      const stubResult = await createDissentStubs(
        {
          wikiFolder: this.settings.wikiFolder,
          preserveCase,
          normalizePath,
          fileExists: (p) => this.app.vault.getAbstractFileByPath(p) !== null,
          createOrUpdateFile: (p, c) => this.createOrUpdateFile(p, c),
          // S142: the stub's identity tag faces the same list every other
          // identity writer's tags do (create/merge/related) — the full
          // vocabulary, not the domains view: `item.type` is an identity
          // value and may be a flat settings term.
          vocabulary: activeVocabulary(this.app, this.settings),
        },
        stubPlan,
        sourceSlug,
      );
      analysis.created_pages.push(...stubResult.created);
      if (stubResult.skipped.length > 0) {
        console.warn(`[candidate-gate] ${file.path}: ${stubResult.skipped.length} stub(s) skipped (slug already occupied) — ${stubResult.skipped.join('; ')}`);
      }
      if (stubResult.created.length > 0) {
        console.debug(`[candidate-gate] ${file.path}: ${stubResult.created.length} dissent stub(s) written — ${stubResult.created.join('; ')}`);
      }
    }
  }

  private async apiDelay(ms?: number): Promise<void> {
    await new Promise(resolve => window.setTimeout(resolve, ms || 300));
  }

  async ensureWikiStructure() {
    const folders = [
      normalizePath(this.settings.wikiFolder),
      normalizePath(`${this.settings.wikiFolder}/entities`),
      normalizePath(`${this.settings.wikiFolder}/concepts`),
      normalizePath(`${this.settings.wikiFolder}/sources`)
    ];
    for (const folder of folders) {
      try {
        await this.app.vault.createFolder(folder);
        console.debug('Creating folder:', folder);
      } catch {
        // Folder already exists
      }
    }

    await this.schemaManager.ensureSchemaExists();
  }

  /**
   * End-of-run link pass. Deterministic, no model: every folder-typed link on
   * the pages this run wrote is resolved against the pages this run wrote —
   * that is the whole class. A target that existed before the run was
   * resolvable at write time already; only a sibling born later in the same
   * run was not, so the index is built from the run's own pages (title from
   * the file name, aliases from the frontmatter), one read per page, and
   * never from a vault-wide scan. Pages that come out byte-identical are not
   * rewritten, and a `reviewed: true` page is not touched at all — its body
   * is locked for every writer (K: reviewed = hands off), this pass included;
   * it still lends its title and aliases to the index. A failure on one page
   * is logged and never fails the ingest or the pass for the other pages —
   * the pages are already on disk.
   */
  async repointLinksAfterRun(pagePaths: string[]): Promise<{ pages: number; links: number }> {
    const paths = [...new Set(pagePaths)].filter(p => p.endsWith('.md'));
    const result = { pages: 0, links: 0 };
    if (paths.length === 0) return result;
    const contents = new Map<string, string>();
    for (const path of paths) {
      try {
        const content = await this.tryReadFile(path);
        if (content) contents.set(path, content);
      } catch (error) {
        console.warn(`[link-repoint] could not read ${path}, left as written:`, error);
      }
    }
    const runIndex = {
      wikiFolder: this.settings.wikiFolder,
      pages: [...contents].map(([path, content]) => {
        const fm = parseFrontmatter(content);
        return {
          path,
          title: (path.split('/').pop() ?? path).replace(/\.md$/, ''),
          aliases: Array.isArray(fm?.aliases) ? fm.aliases : undefined,
        };
      }),
    };
    for (const [path, content] of contents) {
      if (parseFrontmatter(content)?.reviewed === true) continue;
      const { content: repointed, moved } = repointFolderTypedLinks(content, runIndex);
      if (moved === 0 || repointed === content) continue;
      try {
        await this.createOrUpdateFile(path, repointed);
        result.pages++;
        result.links += moved;
      } catch (error) {
        console.warn(`[link-repoint] could not write ${path}, left as written:`, error);
      }
    }
    if (result.links > 0) {
      console.debug(`[link-repoint] ${result.links} link(s) on ${result.pages} page(s) re-pointed to where the target landed`);
    }
    return result;
  }

  async createSummaryPage(
    file: TFile,
    analysis: SourceAnalysis,
    plannedPaths: string[] = [],
    sourceSlug?: string,
    contentOverride?: string,
    deferred: readonly DeferredCandidate[] = [],
  ): Promise<string> {
    this.ingestStage = 'summary';
    const preserveCase = this.settings.slugCase === 'preserve';
    const slug = sourceSlug ?? slugify(file.basename, preserveCase);
    const path = normalizePath(`${this.settings.wikiFolder}/sources/${slug}.md`);
    // PDF branch: use the LLM-converted markdown instead of reading raw PDF
    // bytes (which would be garbage text). Text branch: unchanged.
    const content = contentOverride ?? await this.app.vault.read(file);

    // Issue #114: if the source page already exists with manually-set tags,
    // preserve them — re-ingesting a note must not overwrite corrections.
    // Priority: existing source-page tags > source-note tags > default. A
    // hand-set nested tag is part of the vocabulary by construction (the
    // harvest reads `sources/` pages), so it passes the gate below; a flat
    // value outside the form list is not a legal source-page tag anywhere.
    const existingSource = await this.tryReadFile(path);
    const existingFm = existingSource ? parseFrontmatter(existingSource) : null;
    const existingTags = Array.isArray(existingFm?.tags) && existingFm.tags.length > 0
      ? existingFm.tags
      : null;

    // Issue #90 / one vocabulary: the source page's `tags:` carries two axes.
    // The form values come from the closed VALID_SOURCE_TAGS list (inherited
    // from the note when it names any, else the default). The domain axis is
    // the `Group/Value` view of the vocabulary — not the flat identity types
    // (`theory`, `person`), which belong to entity and concept pages and are
    // exactly what the model wrote here instead of `other`. The note's own
    // domain tags are the seed; the model may add domain values that describe
    // the summary, and the constraints pass below drops everything else — the
    // model never mints a term.
    const vocabulary = domainVocabularyOf(this.app, this.settings);
    const noteTags = extractSourceTags(content);
    const formTags = noteTags.filter(t => (VALID_SOURCE_TAGS as readonly string[]).includes(t));
    const noteDomains = selectDomains(noteTags, vocabulary).kept;
    const tagsValue = existingTags
      ? existingTags.join(', ')
      : [...(formTags.length > 0 ? formTags : [DEFAULT_SOURCE_TAG]), ...noteDomains].join(', ');

    const wikiPagesList = plannedPaths.length > 0
      ? plannedPaths.map(p => {
          const relPath = p.replace(this.settings.wikiFolder + '/', '').replace('.md', '');
          const name = relPath.split('/').pop() || relPath;
          return `- [[${relPath}|${name}]]`;
        })
      : [
          ...analysis.entities.map(e => `- [[entities/${slugify(e.name, preserveCase)}|${e.name}]]`),
          ...analysis.concepts.map(c => `- [[concepts/${slugify(c.name, preserveCase)}|${c.name}]]`),
        ];
    const deferredLinks = deferred.map(d => `- ${formatCanonicalNoteLink(d.notePath)}`);
    const createdPagesList = [...wikiPagesList, ...deferredLinks].join('\n');

    const ingestDate = localDateStamp();
    const prompt = renderTemplate(PROMPTS.generateSummaryPage, {
      source_title: analysis.source_title,
      // The window starts at the body: the note's frontmatter carries the very
      // tags the seed above already decided about, and shown raw it was copied
      // back into `tags:` verbatim (4 of 5 vocabulary violations on one vault).
      content: wrapUntrustedBlock('source-document', extractBody(content).substring(0, 500)),
      analysis: JSON.stringify(analysis),
      created_pages_list: createdPagesList || '(none)',
      date: ingestDate,
      tags: tagsValue,
      constraints: UNIVERSAL_LINK_CONSTRAINTS,
    });

    const finalPrompt = this.applySectionLabels(prompt);

    const pageContent = await generatePageText(this.client, this.settings, {
      task: 'source-page',
      model: resolveModelForTask(this.settings, 'ingest'),
      system: (await this.buildSystemPrompt('summary')) ?? '',
      prompt: finalPrompt,
    });

    // The same gate the entity and concept pages pass, for the same reason:
    // the model writes this frontmatter, and until here nothing checked it —
    // `theory` and copied note tags reached disk. Form values stay legal next
    // to the vocabulary; `created:` of a re-ingested page is preserved.
    const cleanedContent = enforceFrontmatterConstraints(cleanMarkdownResponse(pageContent), 'source', this.settings, {
      pagePath: path,
      preserveCreated: typeof existingFm?.created === 'string' ? existingFm.created : undefined,
      domainVocabulary: vocabulary,
    });
    // #164: stamp a content fingerprint so future ingests can detect duplicates.
    // Injected programmatically — the LLM can't be trusted to emit it.
    let finalContent = upsertFrontmatterField(cleanedContent, 'contentHash', hashBody(extractBody(content)));
    // #677: the second fingerprint. `contentHash` answers "did the body change";
    // `linkHash` answers "did anything but link paths change". A folder move rewrites
    // inbound links through Obsidian, so without it every note that linked the moved
    // page reads as edited.
    finalContent = upsertFrontmatterField(finalContent, 'linkHash', hashBody(linkReducedBody(extractBody(content))));
    // #679: `source_file` is the canonical owner (`originNoteRefs`), read by the
    // ingest skip and the drift scan — the same kind of field as `contentHash`.
    // The model copied it from the template; a copy came back misspelled.
    finalContent = upsertFrontmatterField(finalContent, 'source_file', `"[[${file.path}]]"`);
    // The page head — H1 and Source section — from the title, the note path
    // and the date the code knows; the model's copies of them came back wrong.
    finalContent = stampSourcePageHead(
      finalContent,
      { title: analysis.source_title, sourcePath: file.path, date: ingestDate },
      getSourcePageHeadLabels(this.settings),
    );

    // Issue #185: append the source note's curated frontmatter `aliases:`
    // to the generated `sources/<slug>` page. Merged inline (BEFORE the
    // write) so the page lands complete on disk in one `createOrUpdateFile`
    // call — no partial-write window. Downstream `fix-dead-link`
    // (slugify-normalized cross-page alias match at lint/scanners.ts:150 +
    // fix-dead-link.ts:237) consumes this pool to retarget dead links
    // written with inflection variants — a German "Exekutiven Funktionen"
    // link in body text resolves to the canonical page via this alias.
    //
    // `mergeFrontmatterArrayField` short-circuits when the additions are
    // already present (frontmatter.ts:211), so the `!==` check below is
    // purely an observability gate.
    if (analysis.source_note_aliases?.length) {
      const withAliases = mergeFrontmatterArrayField(finalContent, 'aliases', analysis.source_note_aliases);
      if (withAliases !== finalContent) {
        console.debug(
          `[Issue #185] Propagated ${analysis.source_note_aliases.length} alias(es) to ${path}`
        );
        finalContent = withAliases;
      }
    }

    // The alias floor the other two writers of this field already apply.
    // `resolveMinAliasLength` exists so all of them resolve the same floor
    // from the same place. The constraints pass above has already applied it
    // to the model's list; the curated note aliases merge on top of that, so
    // the finished list is checked here once more — filtering either input
    // alone leaves the other unchecked.
    //
    // Rewrites the block only when something is actually dropped: a page
    // whose aliases already pass keeps the bytes the model wrote.
    const writtenAliases = parseFrontmatter(finalContent)?.aliases;
    if (Array.isArray(writtenAliases)) {
      const kept = filterRedundantAliases(
        path,
        writtenAliases,
        undefined,
        resolveMinAliasLength(this.settings),
      );
      if (kept.length !== writtenAliases.length) {
        console.debug(
          `[aliases] dropped ${writtenAliases.length - kept.length} alias(es) below the floor or redundant with the page name on ${path}`
        );
        finalContent = replaceFrontmatterArrayField(finalContent, 'aliases', kept);
      }
    }

    // Issue #496 (Cause 2): the source page's Mentions section comes from
    // what extraction already captured over the FULL source text — not from
    // a model that only ever saw content.substring(0, 500). Same programmatic
    // route as entity pages (#244); with nothing captured the injector also
    // strips any section the model wrote itself, because a quote built from
    // a 500-character window is fabrication, not provenance. The budget is
    // raised: on a source page the quotes ARE the payload, and the default
    // 500-char section cap would ellipsize exactly what this route exists
    // to preserve.
    finalContent = injectMentionsSection(
      finalContent,
      analysis.mentions_in_source ?? [],
      file.path,
      {
        sectionLabel: getSectionLabels(this.settings).mentions_in_source,
        maxChars: SOURCE_PAGE_MENTIONS_MAX_CHARS,
      },
    );
    finalContent = injectEmbeddedImageEvidenceSection(
      finalContent,
      this.settings.saveEmbeddedImageEvidence ? analysis.embedded_image_analysis : undefined,
      getSectionLabels(this.settings).embedded_image_evidence,
    );

    // Stage 4 (#568): the source page no longer mirrors the note's tags into
    // a `domains:` field — one field, and the note itself carries the tags
    // one click away; the mirror only duplicated every tag-pane hit.
    // `tags:` stays the plugin's format axis (#90/#114).

    // The source page was the one writer without the link corrector: 212 of
    // 314 folder-wrong links measured on a 3,025-page vault stood in its Key
    // Entities / Key Concepts / Core Content sections. Same pass as the
    // entity and concept pages — the typed lists come from the analysis, the
    // two Key sections play the role of the Related sections, and every
    // folder-typed link elsewhere on the page is checked against the vault.
    {
      const labels = getSectionLabels(this.settings);
      finalContent = correctRelatedLinkPrefixes(
        finalContent,
        analysis.entities.map(e => e.name),
        analysis.concepts.map(c => c.name),
        labels.key_entities,
        labels.key_concepts,
        { wikiFolder: this.settings.wikiFolder, pages: await this.getExistingWikiPages() },
      );
    }
    // #326 Track B: preserve deferred subjects' links and extraction summaries on the source page
    // after link prefix correction so user-note vault paths are never rewritten into wikiFolder.
    finalContent = appendDeferredSourceSection(finalContent, deferred);

    await this.createOrUpdateFile(path, finalContent);
    return path;
  }

  /**
   * How a write reached its result (Issue #603).
   *
   * `recovered` is a separate case because the two recovery paths — the
   * NFC/NFD "already exists" fallback and the exhausted-retries scan — do **not**
   * stamp the page complete, while the two ordinary paths do. That asymmetry is
   * preserved deliberately: this slice changes no behaviour, and encoding the
   * outcome in a return value makes the difference checkable instead of hidden in
   * two early `return`s. Whether the recovery paths should stamp is a slice-3
   * decision, not one to make silently here.
   *
   * `absent` is the `create: false` outcome: the file was gone and the intent did
   * not permit writing it back. It is not an error and not a recovery — nothing
   * happened, on purpose. Named here because `writeFileWithIntent` returns early
   * on it: the layers after the write are consequences of a write.
   */
  private static readonly RECOVERED = 'recovered' as const;

  /**
   * The `create: false` outcome: the file was gone and the intent did not permit
   * writing it back. Not an error and not a recovery — nothing happened, on
   * purpose.
   *
   * Both `create: false` intents can produce it: the stamp (`STAMP_WRITE_INTENT`)
   * and the lint fixers' write (`LINT_WRITE_INTENT`). The lint fixers are the
   * likelier of the two, because their window contains an LLM call.
   */
  private static readonly ABSENT = 'absent' as const;

  /**
   * The compatibility entry point. Every existing caller already gets the full
   * gate — `writeFileWithIntent` with `FULL_WRITE_INTENT` — so this shorthand
   * changes nothing. New callers that want a subset should name it (Issue #603).
   */
  async createOrUpdateFile(path: string, content: string): Promise<void> {
    await this.writeFileWithIntent(path, content, FULL_WRITE_INTENT);
  }

  /**
   * The write gate, with the layers a caller actually wants.
   *
   * Order is unchanged from the single-method form: cancel check, guard, write,
   * page completion, notification. Only the composition is new.
   *
   * Public since #603 slice 3: the lint fixers reach it through
   * `LintContext.wikiEngine`, which every lint phase already carries, so the
   * declared-intent entry needs no new interface member anywhere. The `intent`
   * parameter is required — an optional one would let a call site stay silent,
   * and silence is what let the bypasses in #603 go unnoticed.
   *
   * Returns whether content was written, including a recovered write. A missing
   * target with `create: false` returns false so lint fixers do not count a page
   * that disappeared during their LLM call as fixed (#763). Write errors and
   * cancellation still reject; callers that do not need the result can use the
   * void compatibility entry point, `createOrUpdateFile`.
   */
  async writeFileWithIntent(
    path: string,
    content: string,
    intent: WriteIntent
  ): Promise<boolean> {
    // #646: a cancelled ingest stops at the next page write. The abort signal
    // reaches the model call only since the same fix; before, every call ran
    // to its end and the cancel was honoured at three checkpoints per ingest.
    // A stop pressed during a merge went unnoticed for minutes, and closing
    // Obsidian inside that window skipped #583's cleanup — the summary page
    // stayed, stamped complete, and every later trigger skipped the source.
    // Outside an ingest there is no controller and this is a no-op.
    //
    // The controller is named by the intent, not assumed. The engine holds two
    // — this one for an ingest and `lintAbortController` for a lint run — and
    // they can overlap, because `lint-wiki` is registered without an
    // `isIngesting()` guard. Reading the ingest controller here made the lint
    // fixers' writes stop on the ingest's cancel button and ignore their own.
    this.checkCancelled(intent.cancel);
    console.debug('createOrUpdateFile:', path);

    const isWikiContentPage = this.isInWikiContentFolder(path, this.settings.wikiFolder);

    if (intent.guard) {
      const guarded = applyPageGuard(content, {
        wikiFolder: this.settings.wikiFolder,
        preserveCase: this.settings.slugCase === 'preserve',
        isWikiContentPage,
      });
      content = guarded.content;
      // The messages are unchanged from the pre-split form: the guard reports
      // what it corrected, the engine still says it, so the console looks
      // identical.
      if (guarded.corrections.displayNamePollution) {
        console.warn(
          `createOrUpdateFile: detected display-name pollution in ${path}, auto-correcting`
        );
      }
      if (guarded.corrections.pathPrefixPollution) {
        console.warn(
          `createOrUpdateFile: detected path-prefix pollution in ${path}, auto-correcting`
        );
      }
      if (guarded.corrections.sourcesEntries > 0) {
        console.warn(`createOrUpdateFile: normalized polluted sources field in ${path}`);
      }
    }

    const outcome = await this.rawWrite(path, content, intent);

    // `absent` means nothing was written: the file was gone and this intent may
    // not create it. The two layers below are consequences of a write, so they
    // must not run for one that did not happen — `notify` would fire
    // `onFileWrite` and invalidate caches for an unwritten path, and `guard`
    // would spawn a completion stamp for a page that is not there. Unreachable
    // today (no intent pairs `create: false` with either flag), which is exactly
    // why the next `create: false` intent is where it would have bitten.
    if (outcome === WikiEngine.ABSENT) return false;

    if (intent.guard && outcome !== WikiEngine.RECOVERED && isWikiContentPage) {
      this.markPageComplete(path);
    }
    if (intent.notify) {
      this.onFileWrite?.(path);
      this.invalidatePageCaches(path);
      // #1018: the run's co-citation graph follows the write. Deliberately after
      // `invalidatePageCaches`, which drops the *other* caches, not this one.
      this.recordCoCitationWrite(path, content);
    }
    return true;
  }

  /**
   * Concern 3 of the old gate: retry, path resolution, create-or-update.
   *
   * Deliberately knows nothing about wiki pages, pollution or notification — that
   * is what makes it usable by the PDF sidecar, whose comment at `:845-851` is the
   * original evidence that one gate for every write was the wrong shape.
   */
  private async rawWrite(path: string, content: string, intent: WriteIntent): Promise<string> {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const file = this.app.vault.getAbstractFileByPath(path);
        if (file instanceof TFile) {
          console.debug(`Attempt ${attempt + 1}: File exists, updating:`, path);
          await this.app.vault.process(file, () => content);
          console.debug('Update success:', path);
          return 'updated';
        }

        // getAbstractFileByPath returned null — could be an NFC/NFD normalization
        // mismatch on macOS where the file exists but with a different Unicode form.
        // Try resolveFileInVault (walks parent directory, no full vault scan) first,
        // rather than guessing vault.create() will succeed.
        if (attempt === 0) {
          const resolved = this.resolveFileInVault(path);
          if (resolved instanceof TFile) {
            console.debug('createOrUpdateFile: resolved via directory scan:', path);
            await this.app.vault.process(resolved, () => content);
            console.debug('Update success (resolved path):', path);
            return 'updated';
          }
        }

        if (!intent.create) {
          // Update-only intent. The NFC/NFD scan above already looked, so the file
          // is genuinely gone and creating it would bring it back — see
          // `STAMP_WRITE_INTENT` for why that is a correctness requirement rather
          // than a preference. Stop here instead of retrying: no attempt of this
          // loop may create, so none of them would differ.
          console.debug('rawWrite: file absent and this intent may not create it:', path);
          return 'absent';
        }

        // File genuinely does not appear to exist — attempt to create it.
        console.debug(`Attempt ${attempt + 1}: File not found, creating:`, path);
        await this.app.vault.create(path, content);
        console.debug('Create success:', path);
        return 'created';
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        console.error(`Attempt ${attempt + 1} failed:`, errorMsg);

        if (errorMsg.includes('File already exists') || errorMsg.includes('already exists')) {
          // macOS Unicode normalization: getAbstractFileByPath returned null
          // but vault.create detected the file (NFC vs NFD mismatch).
          // Fall back to parent-directory listing to resolve the actual TFile.
          let resolved = this.resolveFileInVault(path);
          if (!resolved) {
            const normalized = path.normalize();
            const allFiles = this.app.vault.getMarkdownFiles();
            resolved = allFiles.find(f => f.path.normalize() === normalized) || null;
            if (resolved) console.debug('Retry found file via full scan:', path);
          }
          if (resolved instanceof TFile) {
            await this.app.vault.process(resolved, () => content);
            console.debug('Update succeeded after file resolution:', path);
            return 'recovered';
          }
          console.debug('File exists anomaly, retrying after 100ms:', path);
          await new Promise(resolve => window.setTimeout(resolve, 100));
          continue;
        } else {
          console.error('Unhandled error:', path, error);
          throw error;
        }
      }
    }

    // Final fallback: try directory listing + full markdown scan
    console.debug('3attempts exhausted, searching directory listing:', path);
    let file = this.resolveFileInVault(path);
    if (!file) {
      // Belt-and-suspenders: scan getMarkdownFiles() (same source of truth as lint)
      const normalized = path.normalize();
      const allFiles = this.app.vault.getMarkdownFiles();
      file = allFiles.find(f => f.path.normalize() === normalized) || null;
      if (file) console.debug('createOrUpdateFile: resolved via full scan:', path);
    }
    if (file) {
      await this.app.vault.process(file, () => content);
      console.debug('Final update succeeded:', path);
      return 'recovered';
    } else {
      // Issue #172: localize via getText, never hardcode CJK in source.
      throw new Error(
        getText(this.settings.language, 'fileWriteFailed').replace('{path}', path)
      );
    }
  }

  async deleteFile(path: string): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(path);
    if (file instanceof TFile) {
      await this.app.fileManager.trashFile(file);
      this.invalidatePageCaches(path);
      console.debug('deleteFile:', path);
    }
  }

  /** Resolve a vault path to TFile by listing parent directory children.
   *  macOS APFS stores filenames in NFD; JavaScript strings are NFC.
   *  When getAbstractFileByPath can't find a file that vault.create
   *  detected as existing, this fallback resolves the mismatch.
   *  Uses Unicode normalization so Chinese filenames compare correctly. */
  private resolveFileInVault(path: string): TFile | null {
    const lastSep = path.lastIndexOf('/');
    if (lastSep === -1) return null;
    const dirPath = path.substring(0, lastSep);
    const baseName = path.substring(lastSep + 1).normalize();

    const dir = this.app.vault.getAbstractFileByPath(dirPath);
    if (dir && dir instanceof TFolder) {
      for (const child of dir.children) {
        if (child instanceof TFile && child.name.normalize() === baseName) {
          return child;
        }
      }
    }
    return null;
  }

  async tryReadFile(path: string): Promise<string | null> {
    // Resolve the file using all available strategies.
    // On macOS APFS, filenames are stored in NFD while JavaScript uses NFC,
    // so getAbstractFileByPath may miss files with non-ASCII names.
    let file: TFile | null = null;

    try {
      const direct = this.app.vault.getAbstractFileByPath(path);
      if (direct instanceof TFile) file = direct;
    } catch {
      // getAbstractFileByPath can throw on malformed paths; ignore and try fallbacks
    }

    if (!file) {
      file = this.resolveFileInVault(path);
    }

    if (!file) {
      const normalized = path.normalize();
      const allFiles = this.app.vault.getMarkdownFiles();
      const matched = allFiles.find(f => f.path.normalize() === normalized);
      if (matched) {
        console.debug('tryReadFile: resolved via full scan:', path);
        file = matched;
      }
    }

    if (!file) {
      console.debug('tryReadFile: all lookups failed for:', path);
      return null;
    }

    // vault.read() exceptions are NOT caught — a file that exists but can't
    // be read is a real error, not a "file not found" condition.
    return await this.app.vault.read(file);
  }

  async regenerateDefaultSchema(): Promise<void> {
    await this.schemaManager.regenerateDefaultSchema();
  }

  // ---- Lint-fix delegation ----

  getExistingWikiPages(): Promise<WikiPageRef[]> {
    return this.pageIndex.pages();
  }

  /**
   * Bind lint-fixer delegates to `lintAbortController` instead of the ingest
   * `abortController` so cancelling ingest never aborts lint fixes and
   * cancelling lint aborts in-flight fixer calls (#1222).
   */
  private lintFixContext(): EngineContext {
    return {
      ...this.ctx,
      getClient: () => {
        const client = this.getLLMClient();
        return client ? withAbortSignal(client, () => this.lintAbortController?.signal) : client;
      },
      getAbortSignal: () => this.lintAbortController?.signal,
    };
  }

  async fixDeadLink(sourcePath: string, targetName: string): Promise<string> {
    return fixDeadLink({
      ...this.lintFixContext(),
      createOrUpdateFile: async (path, content) => {
        // Source corrections must not recreate deleted pages. Stubs may create
        // pages, but neither write may report success when the gate declines it.
        const written = await this.writeFileWithIntent(path, content, path === sourcePath
          ? DEAD_LINK_SOURCE_WRITE_INTENT
          : DEAD_LINK_STUB_WRITE_INTENT);
        if (!written) throw new Error(`Dead-link write declined: ${path}`);
      },
    }, sourcePath, targetName);
  }

  async fillEmptyPage(pagePath: string, existingContent?: string): Promise<string> {
    return fillEmptyPage(this.lintFixContext(), pagePath, existingContent);
  }

  // Issue #103: delete empty stubs without running full lint pipeline
  async deleteEmptyStubs(wikiFolder: string): Promise<DeleteEmptyStubsResult> {
    return deleteEmptyStubs(this.lintFixContext(), wikiFolder);
  }

  async linkOrphanPage(orphanPath: string): Promise<string[]> {
    return linkOrphanPage(this.lintFixContext(), orphanPath);
  }

  // ---- Contradiction delegation ----

  async getOpenContradictions(): Promise<Array<{ path: string; status: string; claim: string; sourcePage: string }>> {
    return this.contradictionManager.getOpenContradictions();
  }

  // ---- Conversation ingestion delegation ----

  async ingestConversation(history: ConversationHistory): Promise<IngestReport> {
    this.conversationContradictions = [];
    return this.conversationIngestor.ingestConversation(history);
  }

  formatConversation(history: ConversationHistory): string {
    return formatConversation(history);
  }

  // ---- Index generation ----
  // v1.25.1 Phase C-PR1: extracted to engine-internals/index-generator.ts.
  // WikiEngine keeps facade methods so existing callers (lint phases,
  // conversation-ingest orchestrator, main.ts command) see no change.

  async generateIndexFromEngine() {
    this.ingestStage = 'index';
    await this.ensureWikiStructure();

    // v1.25.1 Phase C-PR1.8 (Efficiency #2): one getMarkdownFiles() call
    // + 3 prefix filters (was 3 separate calls — each rebuilds the vault
    // file index). On a 5K-page vault this saves ~30-150ms per regen.
    const prefix = `${this.settings.wikiFolder}/`;
    const allWikiPages = this.app.vault.getMarkdownFiles().filter(f => f.path.startsWith(prefix));
    const entities = allWikiPages.filter(f => f.path.startsWith(`${prefix}entities/`));
    const concepts = allWikiPages.filter(f => f.path.startsWith(`${prefix}concepts/`));
    const sources = allWikiPages.filter(f => f.path.startsWith(`${prefix}sources/`));

    const totalPages = entities.length + concepts.length + sources.length;
    if (totalPages === 0) {
      await this.indexGenerator.generateEmptyIndex();
      return;
    }
    await this.indexGenerator.generateFlatIndex(entities, concepts, sources);
  }

  async getPageSummary(file: TFile): Promise<string> {
    return this.indexGenerator.getPageSummary(file);
  }

  async getPageAliases(file: TFile): Promise<string[]> {
    return this.indexGenerator.getPageAliases(file);
  }

  async updateLog(
    operation: string,
    analysis: SourceAnalysis,
    contradictions: ContradictionInfo[],
    metrics?: { durationSec?: number; model?: string; sourceBytes?: number },
  ) {
    // Consume, not read: a later run must not inherit a stale list.
    const staged = this.pendingUnanswered;
    this.pendingUnanswered = [];
    const moves = this.pendingMoves;
    this.pendingMoves = [];
    return this.logWriter.appendIngest(operation, analysis, contradictions, metrics, staged, moves);
  }

  /** Append a lint-fix entry to the operation log. */
  async logLintFix(operation: string, details: string): Promise<void> {
    return this.logWriter.appendLintFix(operation, details);
  }

  /** Merge a duplicate source page into a target page. */
  async mergeDuplicatePages(targetPath: string, sourcePath: string): Promise<string> {
    return mergeDuplicatePages(this.lintFixContext(), targetPath, sourcePath);
  }
}
