// Source Analyzer — iterative batch extraction of entities/concepts from source files.
// Extracted from WikiEngine.

import { Platform, TFile } from 'obsidian';
import {
  EngineContext,
  SourceAnalysis,
  EntityInfo,
  ConceptInfo,
  MentionWithProvenance,
  LLMFinishReason,
  LLMUsage,
  EmbeddedImageAnalysisReport,
  EmbeddedImageEvidence,
  LLMClient,
  MessageContentPart,
} from '../types';
import { PROMPTS } from '../prompts';
import type { ExtractionGranularity } from '../constants';
import { parseJsonResponse, parseJsonResult } from '../core/json';
import { wrapEvidenceForPrompt } from '../core/embedded-image-evidence';
import { startCeilingFor, rememberCeiling } from '../core/output-ceiling-cache';
import { isCrossLanguage, normalizeSourceLanguage, getWikiLanguageName } from '../core/source-language';
import { renderTemplate } from '../core/template-renderer';
import { computeExtractionBudget, resolveOutputCeiling } from '../core/output-budget';
import { buildIngestErrorHint } from './ingest-error-hint';
import { ceilingAfterRejection } from '../core/output-ceiling-probe';
import { matchExtractedToExisting } from '../core/index-search';
import { coerceToArray } from '../core/arrays';
import { buildDomainContext } from '../core/domain-axis'; // domain axis stages 3-5 (#568)
import { activeVocabulary, domainVocabulary } from '../core/vocabulary';
import { isBlankSource, extractBody } from '../core/frontmatter';
import { TOKENS_PER_ITEM_BUDGET, MAX_TOKENS_BATCH, TOKENS_LEMMA_CLASSIFY, TOKENS_TYPE_REPAIR, SOURCE_ANALYZER_RETRY_MULTIPLIER } from '../constants';
import { getGranularityInstruction } from './system-prompts';
import { resolveModelForTask } from '../core/model-resolver';
import { getText } from '../core/i18n';
import { calculateBatchLimits, adjustBatchSizeForResponse, getCustomTypeCaps } from '../core/batch-limits';
import { detectConvergence, checkCumulativeLimits, checkEmptyBatch, formatConvergenceStatus } from '../core/convergence-detector';
import { createEmptyAccumulation, mergeBatchResults, buildSourceAnalysis, calculateBatchStats } from '../core/batch-merger';
import { decideSourceLemma, isSourceLemmaOptOut } from '../core/source-lemma';
import { foldToVocabulary } from '../core/tag-vocab';
import { EmbeddedImageEvidenceSchema, SourceAnalysisLLMSchema, LemmaClassifyLLMSchema, TypeRepairLLMSchema } from '../llm-sdk/output-schemas';
import { callLlm } from '../core/llm-dispatch';
import { findRepetitionLoop, isSourceBorneLoop, REPETITION_LOOP_MIN_REPEATS } from '../core/repetition-loop';
import { discoverEmbeddedImages, gifFirstFrameToPng, packageEmbeddedImages, readEmbeddedImagePart, type EmbeddedImageCandidate } from '../core/embedded-image-resolver';

// ── Batch response normalization ─────────────────────────────────
// LLMs often return irregular JSON: omitted empty arrays, non-array truthy
// values (entities: true), or missing keys entirely. This module centralizes
// all input validation so the main extraction loop doesn't need scattered
// `|| []` fallbacks. Pure functions (no IO) — fully unit-testable.

export type BatchValidity = 'valid' | 'empty' | 'unusable';

/**
 * Issue #244 — auto-fill mentions_with_provenance from legacy
 * mentions_in_source when the LLM did not return the structured form.
 * This enables the page-factory to always use mentions_with_provenance
 * for programmatic Mentions writes, even when ingesting from older models
 * that only output the legacy string[] format.
 *
 * Manual-test fix: when we synthesize provenance from legacy, ALSO clear the
 * legacy `mentions_in_source` field so the LLM doesn't see both arrays in
 * the analysis log (and so downstream code that prefers the structured form
 * never accidentally falls back to a stale legacy array).
 *
 * Issue #679: every quote of a batch comes from the note being ingested, so
 * `source_path` is that note's path — set here, not copied by the model.
 * Downstream `m.source_path || defaultSourcePath` let a model copy win, and
 * measured copies were a typo, a control character for `α`, and a
 * translation of the file name. The same holds for `extracted_at`, which the
 * Mentions formatter sorts by, and `source_slug`: the prompt no longer asks
 * for either, and whatever a model still sends is replaced.
 */
function fillMentionsWithProvenance<T extends EntityInfo | ConceptInfo>(item: T, sourcePath: string): T {
  const now = new Date().toISOString();
  // If the LLM already returned structured provenance, keep its quotes
  // but clear the legacy field when both are present (avoids duplicate output).
  if (item.mentions_with_provenance?.length) {
    return {
      ...item,
      mentions_with_provenance: item.mentions_with_provenance.map(m => ({
        ...m,
        source_path: sourcePath,
        source_slug: '',
        extracted_at: now,
      })),
      ...(item.mentions_in_source?.length ? { mentions_in_source: undefined } : {}),
    };
  }
  // Otherwise, synthesize provenance from the legacy string[].
  const quotes = item.mentions_in_source?.filter(q => q?.trim()) ?? [];
  if (quotes.length === 0) return item;
  const provenance: MentionWithProvenance[] = quotes.map(quote => ({
    quote,
    source_path: sourcePath,
    source_slug: '',      // filled by page-factory at write time
    extracted_at: now,
  }));
  return { ...item, mentions_with_provenance: provenance, mentions_in_source: undefined };
}

// "Shadow source" guard (2026-09-15, live vault report): when the source note's
// own filename is a machine identifier (a dinox UUID like
// `01988c6e_86e9_7b79_83b5_c8c4b354fdc9`, an ob timestamp like `202511042307`),
// the LLM sometimes extracts the source DOCUMENT ITSELF as an entity and lifts
// the filename as its name. The result is an `entities/<uuid>.md` page whose
// body merely re-narrates the source summary — a shadow of the sources/ page.
// Names matching these machine shapes are never valid knowledge-item names, so
// we drop them at normalization time. Semantic filenames are NOT affected: when
// the source is `庆余年_8a53fa.md`, an extracted `庆余年` entity is legitimate
// and passes through untouched.
const MACHINE_UUID_RE = /^[0-9a-f]{8}[-_][0-9a-f]{4}[-_][0-9a-f]{4}[-_][0-9a-f]{4}[-_][0-9a-f]{12}$/i;
// Pure-digit timestamps: YYYYMMDDHHmm (12) or YYYYMMDDHHmmss (14). Shorter runs
// (years, counters) stay allowed — only the note-tool naming shapes are gated.
const MACHINE_TIMESTAMP_RE = /^\d{12}$|^\d{14}$/;
// Long pure-digit machine IDs (2026-09-18, live vault report): IM/voice-note
// message IDs (`1921147873752416344`, 19 digits) and snowflake-style keys slip
// past the 12/14-digit timestamp gate. Any run of >=13 digits — optionally with
// a `_`/`.` + hex hash tail — is never a valid knowledge-item name. Phone-sized
// runs (<=11 digits) and years stay allowed.
const MACHINE_LONG_DIGIT_ID_RE = /^\d{13,}(?:[_.][0-9a-f]{4,})?$/i;

export function isSourceSelfReference(name: string, sourcePath: string): boolean {
  const n = name?.trim() ?? '';
  if (!n) return false;
  // Machine-identifier shapes, regardless of what the source file is called.
  if (MACHINE_UUID_RE.test(n)) return true;
  if (MACHINE_TIMESTAMP_RE.test(n)) return true;
  if (MACHINE_LONG_DIGIT_ID_RE.test(n)) return true;
  // Verbatim copy of the source basename INCLUDING a plugin-style hash suffix
  // (`庆余年_8a53fa`) — a semantic name plus a 6+ hex-digit tail is never a
  // natural entity name, so an exact-basename match in that shape means the
  // model transcribed the filename. A bare semantic match (TNF-α from
  // TNF-α.md) is a legitimate topical entity and must survive.
  const base = (sourcePath.split('/').pop() || '').replace(/\.md$/i, '');
  if (base && n === base && /[_.][0-9a-f]{6,}$/i.test(n)) return true;
  return false;
}

export interface NormalizedBatch {
  entities: EntityInfo[];
  concepts: ConceptInfo[];
  sourceTitle: string | null;
  summary: string | null;
  relatedPages: string[];
  keyPoints: string[];
}

function isVisionInputRejected(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /(?:image|vision|multimodal|content[_ -]?type).{0,80}(?:unsupported|not supported|invalid|reject)/i.test(message)
    || /(?:unsupported|not supported|invalid|reject).{0,80}(?:image|vision|multimodal|content[_ -]?type)/i.test(message);
}

// Normalize a raw LLM batch response into a well-formed NormalizedBatch.
// Returns a validity flag so callers can distinguish:
//   'unusable' — both arrays absent/unfilled ⟹ abort first batch or skip
//   'empty'    — both arrays present but zero items ⟹ signal to stop iteration
//   'valid'    — at least one extractable item found ⟹ continue processing
export function normalizeBatchResponse(
  raw: Partial<SourceAnalysis> | null,
  sourcePath: string,
): { validity: BatchValidity; data: NormalizedBatch } {
  if (!raw) {
    return { validity: 'unusable', data: emptyBatch() };
  }

  const entities = coerceToArray<EntityInfo>(raw.entities)
    .filter(e => e?.name?.trim())
    .filter(e => !isSourceSelfReference(e.name, sourcePath))
    .map(e => fillMentionsWithProvenance(e, sourcePath));
  const concepts = coerceToArray<ConceptInfo>(raw.concepts)
    .filter(c => c?.name?.trim())
    .filter(c => !isSourceSelfReference(c.name, sourcePath))
    .map(c => fillMentionsWithProvenance(c, sourcePath));

  // Strip wiki-link formatting if LLM outputs [[path|name]] instead of plain name
  const relatedPages = coerceToArray<string>(raw.related_pages).map(p => {
    const match = String(p).match(/^\[\[(?:[^\]|]+\|)?([^\]]+)\]\]$/);
    return match ? match[1] : p;
  });

  const data: NormalizedBatch = {
    entities,
    concepts,
    sourceTitle: typeof raw.source_title === 'string' ? raw.source_title : null,
    summary: typeof raw.summary === 'string' ? raw.summary : null,
    relatedPages,
    keyPoints: coerceToArray<string>(raw.key_points),
  };

  if (entities.length === 0 && concepts.length === 0) {
    // Both absent at key level → truly unusable; both present but empty → empty signal
    const bothKeysAbsent = raw.entities === undefined && raw.concepts === undefined;
    return { validity: bothKeysAbsent ? 'unusable' : 'empty', data };
  }

  return { validity: 'valid', data };
}

function emptyBatch(): NormalizedBatch {
  return {
    entities: [],
    concepts: [],
    sourceTitle: null,
    summary: null,
    relatedPages: [],
    keyPoints: [],
  };
}

/**
 * How the extraction loop proceeds after a decision point.
 *
 * The loop has three kinds of exit and they are not interchangeable: a halved
 * retry discards this attempt and re-runs the same batch number, a stop keeps
 * what was accumulated, and an abort discards everything. A helper cannot
 * `continue` or `break` for its caller, so the decision travels back as one of
 * these four actions and the caller performs it in one place (#932).
 *
 * `rerun` is the only one that rewinds `batchNum`; the caller emits no progress
 * when it acts on it, because the retry is the same batch and announcing it
 * twice would count it twice.
 */
type BatchAction =
  | { kind: 'next' }
  | { kind: 'rerun' }
  | { kind: 'stop' }
  | { kind: 'abort' };

/**
 * Everything one analysis run carries between its batches (#932).
 *
 * These were locals of `analyzeSource`. They travel as one object because the batch
 * body mutates most of them: the retry budget, the ceiling a provider taught us, the
 * accumulation the post-loop report reads, and the two batch counters.
 *
 * The order inside a run is unchanged by the move. `effectiveCeiling` exists because a
 * provider whose real limit is below the assumed one answers with a 400 naming
 * max_tokens, and a 400 is not an answer — so the first batch learns the limit by
 * halving, at most twice, and the rest of the run uses what it learned (#904).
 * `ceilingProbes` is what bounds that loop.
 */
interface AnalysisRunState {
  file: TFile;
  content: string;
  sourceLang: ReturnType<typeof normalizeSourceLanguage>;
  limits: ReturnType<typeof calculateBatchLimits>;
  customTypeCaps: ReturnType<typeof getCustomTypeCaps>;
  retryCap: number;
  accumulation: ReturnType<typeof createEmptyAccumulation>;
  /** Filled by `preparePromptShell`, once the note text is final. */
  staticPrefix: string;
  suffixTemplate: string;
  granularityInstruction: string;
  currentBatchSize: number;
  batchSizeHalved: boolean;
  retryingBatch: boolean;
  placeholderRetried: boolean;
  effectiveCeiling: number;
  ceilingProbes: number;
  firstBatchData: NormalizedBatch | null;
  finalBatchNum: number;
}

export class SourceAnalyzer {
  constructor(private ctx: EngineContext) {}

  /**
   * The granularity this run resolved to.
   *
   * Three readers in this class charge or cap by granularity, and #1092 wired only
   * the prompt. Under `uniform` they all agreed by accident, because the resolver
   * returns the same field they were reading. Under `per-mode` they silently did
   * not: a user on `custom` 5 / 5 who switched the scope to `per-mode` got both rows
   * showing `standard`, the custom-limit rows hidden, and a folder ingest whose
   * prompt asked for standard depth while `applyCustomCaps` cut the result to five
   * entities — a run that succeeds while doing something the panel does not say
   * (@DocTpoint, post-merge review of #1092).
   *
   * `ctx.granularity` is set on entry by every path that writes pages —
   * `prepareIngestRun` for a file or folder run, `ingestConversation` and
   * `runExtractionOnly` for the two that do not go through it. It is **not** cleared
   * afterwards, so it keeps the last run's value for the rest of the session. An
   * earlier version of this comment said "undefined only outside a run", which is
   * wrong, and the wrongness was the defect: two paths inherited whatever ran before
   * them (@DocTpoint).
   *
   * The fallback therefore covers exactly one case — a caller that reached the
   * analyzer without stating a granularity, which is a programming error rather than
   * a run mode. It keeps the pre-#168 reading instead of inventing a value.
   */
  private resolvedGranularity(): ExtractionGranularity {
    return this.ctx.granularity ?? (this.ctx.settings.extractionGranularity || 'standard');
  }

  /**
   * Analyze a source file and produce a `SourceAnalysis` describing its
   * entities, concepts, and related pages.
   *
   * Options:
   * - `contentOverride`: when set, skip `vault.read(file)` and use this
   *   string as the source body. Used by the PDF branch to feed LLM-converted
   *   markdown without writing a sidecar file. Path-based operations
   *   (slug resolution, frontmatter inheritance) still use `file`.
   *
   * Returns null on blank content (defense-in-depth; the pre-ingest gate
   * normally rejects blank sources first).
   */
  /**
   * Build the run state for one note (#932).
   *
   * Pure work plus the two counters the retry policy needs. `preparePromptShell`
   * fills the prompt halves afterwards, once the note text (including any image
   * evidence) is final.
   */
  private prepareRunState(
    file: TFile,
    content: string,
    sourceLang: ReturnType<typeof normalizeSourceLanguage>,
  ): AnalysisRunState {
    // Calculate batch limits using pure functions (Phase 1)
    const plan = this.prepareExtraction(content);

    console.debug(`[Batch limits] Initial size: ${plan.limits.initialBatchSize}, Max batches: ${plan.limits.maxBatches}, Max total: ${plan.limits.maxTotalItems || 'none'}, baseMaxTokens: ${plan.baseMaxTokens}, retryCap: ${plan.retryCap}, ceiling: ${plan.outputCeiling}`);

    // Issue #912: reuse what an earlier note learned about this pair.
    return {
      file,
      content,
      sourceLang,
      limits: plan.limits,
      customTypeCaps: plan.customTypeCaps,
      retryCap: plan.retryCap,
      accumulation: createEmptyAccumulation(),
      staticPrefix: '',
      suffixTemplate: '',
      // The engine resolved this for the run: single-file and folder ingests can
      // now differ (#168).
      granularityInstruction: getGranularityInstruction(this.ctx.settings, this.ctx.granularity),
      currentBatchSize: plan.limits.initialBatchSize,
      batchSizeHalved: false,
      retryingBatch: false,
      placeholderRetried: false,
      effectiveCeiling: startCeilingFor(this.ctx.settings, plan.outputCeiling),
      ceilingProbes: 0,
      firstBatchData: null,
      finalBatchNum: 0,
    };
  }

  /**
   * Render the static prefix and the per-batch suffix once per run (#932).
   *
   * Issue #904: this pass fills the static prefix on purpose and stops at
   * `{{batch_context}}`; the per-batch pass fills the rest. Naming the deferred
   * fields keeps "not yet" from logging as "unknown", which is how three noise
   * lines per ingest came to hide the warnings that matter.
   */
  private preparePromptShell(state: AnalysisRunState, extractionContent: string): void {
    const templateUntouched = renderTemplate(PROMPTS.analyzeSource, {
      content: extractionContent,
      source_path: state.file.path,
      domain_context: buildDomainContext(
        domainVocabulary(this.ctx.app, this.ctx.settings),
      ),
    }, {
      defer: ['batch_context', 'granularity_instruction', 'batch_size'],
    });
    const batchMarker = '{{batch_context}}';
    const markerIdx = templateUntouched.indexOf(batchMarker);
    state.staticPrefix = templateUntouched.substring(0, markerIdx);
    state.suffixTemplate = templateUntouched.substring(markerIdx + batchMarker.length);
  }

  /**
   * Whether a halve-and-retry is still available for the current batch.
   *
   * Gates both the retry itself and the decision to skip JSON repair on a truncated
   * response — repair is the last salvage once halving is spent (Issue #305).
   */
  private canHalveBatch(state: AnalysisRunState): boolean {
    return !state.retryingBatch && state.currentBatchSize > state.limits.minBatchSize;
  }

  /**
   * Halve the batch and raise the budget, or say that the budget is spent (#305).
   *
   * Issue #305: the halving retry used to live only in the catch block, so it required
   * the provider call to *throw*. An OpenAI-compatible provider does not throw on
   * truncation — it returns HTTP 200 with a body that stops mid-token — so the batch
   * fell through to the parse-failure `break` and was dropped silently. It lives here
   * so the parse-failure path and the catch path share one implementation.
   *
   * S143: halving lowers only the item ceiling inside the prompt. A reasoning model
   * that spent the whole budget thinking never reached the items, so a smaller ceiling
   * cannot shorten the retry.
   *
   * #1003: this used to also raise the budget for the retry. It cannot, and the code
   * said so: `computeExtractionBudget` returns its `ceiling` argument unconditionally,
   * so both attempts declare the same number. #912 had already removed the narrow
   * first request that gave the raise something to do, so the flag was carrying a
   * difference no input could produce. Removed rather than left as a marker.
   */
  private halveBatchAndRetry(state: AnalysisRunState, batchLabel: string, cause: string): boolean {
    if (!this.canHalveBatch(state)) return false;
    state.currentBatchSize = Math.max(state.limits.minBatchSize, Math.floor(state.currentBatchSize * 0.5));
    console.warn(`${batchLabel} Truncation detected (${cause}), halving batch size to ${state.currentBatchSize} and raising max_tokens to ${state.retryCap} for the retry`);
    state.retryingBatch = true;
    return true;
  }

  /**
   * Run one extraction batch and say what the loop should do next (#932).
   *
   * Extracted from `analyzeSource`. The three loop-control statements it used to hold
   * (`batchNum--; continue;`, `return null`, `break`) became the `BatchAction` this
   * class already returns from `mergeLaterBatch`, `afterParseFailure` and
   * `afterBatchError` — so the caller owns the loop and this method owns the batch.
   */
  private async runBatchIteration(
    state: AnalysisRunState,
    batchNum: number,
    isFirstBatch: boolean,
    client: LLMClient,
  ): Promise<BatchAction> {
    const { prompt, finalPrompt } = this.buildExtractionPrompt({
      isFirstBatch, batchNum, accumulation: state.accumulation,
      currentBatchSize: state.currentBatchSize,
      staticPrefix: state.staticPrefix, suffixTemplate: state.suffixTemplate,
      granularityInstruction: state.granularityInstruction, sourceLang: state.sourceLang,
    });

    console.debug(`[Batch ${batchNum + 1}/${state.limits.maxBatches}] LLM call started (batch_size=${state.currentBatchSize})...`);
    console.debug(`[Batch ${batchNum + 1}] Prompt length:`, prompt.length);
    this.emitBatchProgress({ isFirstBatch, batchNum, limits: state.limits, accumulation: state.accumulation });

    try {
      const systemPrompt = await this.ctx.buildSystemPrompt('analyze');
      // Scale max_tokens with current batch size to avoid truncation.
      // Recomputed per attempt from `effectiveCeiling`, so a ceiling the
      // provider rejected is not sent again.
      const { batchMaxTokens, repairCap } = this.batchBudgets({
        currentBatchSize: state.currentBatchSize,
        effectiveCeiling: state.effectiveCeiling,
      });
      // v1.24.0 #208: route through resolveModelForTask so the debug
      // log reflects the ACTUAL model used (per-task override), not
      // the unified setting. Without this, e2e verification of
      // per-task routing would be impossible from console alone.
      const resolvedModel = resolveModelForTask(this.ctx.settings, 'ingest');
      console.debug(`[Batch ${batchNum + 1}] Provider:`, this.ctx.settings.provider, '| Model:', resolvedModel, '| Prompt:', finalPrompt.length, 'chars', '| max_tokens:', batchMaxTokens);
      // Issue #305: record why generation stopped. Clients that do not
      // report it leave this at 'unknown', which keeps pre-#305 behavior.
      // Held in an object rather than a bare `let` so control-flow analysis
      // does not narrow it to its initializer across the callback.
      const batchCall = this.buildExtractArgs({
        systemPrompt,
        finalPrompt,
        resolvedModel,
        batchMaxTokens,
        repairCap,
        staticPrefixLength: state.staticPrefix.length,
      });
      const finish = batchCall.finish;
      // Typed-output dispatch via the centralized helper in core/llm-dispatch:
      // prefer createMessageWithOutput on modern clients, fall back to
      // createMessage on legacy Anthropic / OpenAI / Codex. The returned
      // string is the wire text — Tier 1 / Tier 2 (output undefined) flows
      // through the existing parseJsonResponse path below.
      const response = await callLlm(client, batchCall.args);

      // Surface real token usage (Issue #305 follow-up): the model reports
      // prompt/completion tokens; logging them per batch turns truncation
      // tuning (batch size vs max_tokens vs context window) into a
      // measurement instead of a char-count guess.
      const usageStr = finish.usage
        ? ` | tokens in=${finish.usage.inputTokens ?? '?'} out=${finish.usage.outputTokens ?? '?'} (max_tokens=${batchMaxTokens})`
        : '';
      console.debug(`[Batch ${batchNum + 1}] Response length:`, response.length, usageStr);
      this.ctx.onProgress?.(
        getText(this.ctx.settings.language, 'ingestBatchProcessed')
          .replace('{current}', String(batchNum + 1))
      );

      // Issue #524: a degenerate repetition loop is the one signal that
      // tells a damaged batch from a short one. Under grammar-constrained
      // decoding the loop can end in `finish_reason: stop` with schema-valid
      // JSON around it — a handful of items, the loop inside a string — and
      // every guard below (empty-batch, halving on `length`, JSON repair)
      // accepts that as a successful batch. Treat it like truncation: halve
      // and retry while the budget allows; otherwise parse what arrived and
      // say so. The debug line carries finish reason and reasoning tokens
      // so a user can read the regime off the log (#524).
      const loop = findRepetitionLoop(response);
      const reasoningStr = finish.usage?.reasoningTokens !== undefined ? ` reasoning_tokens=${finish.usage.reasoningTokens}` : '';
      console.debug(`[Batch ${batchNum + 1}] finish=${finish.reason}${reasoningStr}${loop ? ` repetition_loop=${loop.length} chars (unit "${loop.unit}")` : ''}`);
      // #525 review: a note that repeats a phrase itself — a refrain, a
      // tabulated column, a quoted chorus — produces a faithful echo that
      // looks exactly like degeneracy here. Halving changes how many items
      // are asked for, never the note, so the retry is spent on a certainty
      // and the same batch is merged afterwards anyway. Check the note
      // before spending it.
      if (this.repetitionLoopAction(state, loop, `[Batch ${batchNum + 1}]`) === 'rerun') {
        return { kind: 'rerun' };
      }

      // Issue #305 follow-up: on a truncated response (finish_reason=length)
      // the JSON is *incomplete*, not malformed, and a syntax-repair pass
      // costs another retryCap-sized call re-hitting the same limit
      // (observed: a ~48k-token repair that itself truncates). Prefer
      // halve-and-retry, which re-runs the batch smaller.
      //
      // Only skip repair while that retry is actually available. Once the
      // halving budget is spent, repair becomes the last salvage: a truncated
      // batch is a prefix of complete items followed by one cut-off item, and
      // closing the brackets around the complete ones is exactly what the
      // repair prompt asks for. Without it the parse-failure path falls to
      // `return null` on a first batch — dropping the whole source rather
      // than the items that did arrive.
      //
      // Providers that report no finish reason keep 'unknown' and the repair
      // path regardless.
      const repairFn = this.buildRepairFn({
        client,
        skipRepair: finish.reason === 'length' && this.canHalveBatch(state),
        repairCap,
      });

      // v1.26.x PATCH follow-up (#443 LMStudio + Qwen3.5): use
      // parseJsonResult (not parseJsonResponse) so the parse FAILURE
      // REASON is available. A grammar-constrained reasoning model
      // emits `{"": ""}` — the placeholder gate rejects it with reason
      // 'thinking-block-only'. That is the one condition we retry
      // without halving. Malformed/empty/exception keep the legacy
      // paths below unchanged.
      const parseResult = await parseJsonResult(response, repairFn);
      const analysisData = parseResult.ok
        ? parseResult.value as Partial<SourceAnalysis>
        : null;
      const parseReason = parseResult.ok ? undefined : parseResult.reason;

      if (!analysisData) {
        const decision = this.afterParseFailure({
          batchLabel: `[Batch ${batchNum + 1}]`,
          isFirstBatch,
          placeholderRetried: state.placeholderRetried,
          parseReason,
          finishReason: finish.reason,
          halveAndRetry: cause => this.halveBatchAndRetry(state, `[Batch ${batchNum + 1}]`, cause),
        });
        state.placeholderRetried = decision.placeholderRetried;
        if (decision.action.kind === 'rerun') return { kind: 'rerun' };
        if (decision.action.kind === 'abort') return { kind: 'abort' };
        return { kind: 'stop' };
      }

      // Issue #305 follow-up: the one-retry-per-batch budget must reset once
      // a batch parses successfully. Otherwise the first halve anywhere
      // latches `retryingBatch` for the rest of the source, so a later
      // truncation can no longer halve (halveBatchAndRetry short-circuits)
      // and its batch is silently dropped — the source finalizes as
      // complete while missing that batch's items. Resetting here, on the
      // success path, gives each batch its own retry budget.
      state.retryingBatch = false;

      const { validity, data: norm } = normalizeBatchResponse(analysisData, state.file.path);

      if (isFirstBatch) {
        const first = this.absorbFirstBatch({
          validity, norm, analysisData, file: state.file,
          accumulation: state.accumulation, customTypeCaps: state.customTypeCaps,
          currentBatchSize: state.currentBatchSize,
        });
        state.firstBatchData = first.firstBatchData;
        if (first.action.kind === 'abort') return { kind: 'abort' };
      }

      if (validity === 'empty') {
        console.debug(`[Batch ${batchNum + 1}] LLM returned empty arrays, stopping iteration`);
        return { kind: 'stop' };
      }

      // Later batches: merge batch results using pure function (Phase 3)
      if (!isFirstBatch) {
        const outcome = this.mergeLaterBatch({
          accumulation: state.accumulation, norm, customTypeCaps: state.customTypeCaps, batchNum,
          responseLength: response.length,
          limits: state.limits, currentBatchSize: state.currentBatchSize,
          batchSizeHalved: state.batchSizeHalved,
        });
        state.currentBatchSize = outcome.currentBatchSize;
        state.batchSizeHalved = outcome.batchSizeHalved;
        if (outcome.action.kind === 'stop') return { kind: 'stop' };
      }

      state.finalBatchNum = batchNum + 1;
      return { kind: 'next' };

    } catch (error) {
      console.error(`[Batch ${batchNum + 1}] Call failed:`, error);
      const failure = this.afterBatchError({
        error,
        batchLabel: `[Batch ${batchNum + 1}]`,
        isFirstBatch,
        effectiveCeiling: state.effectiveCeiling,
        ceilingProbes: state.ceilingProbes,
        halveAndRetry: cause => this.halveBatchAndRetry(state, `[Batch ${batchNum + 1}]`, cause),
      });
      state.effectiveCeiling = failure.effectiveCeiling;
      state.ceilingProbes = failure.ceilingProbes;
      if (failure.action.kind === 'throw') throw failure.action.error;
      if (failure.action.kind === 'rerun') return { kind: 'rerun' };
      state.retryingBatch = false;
      console.warn(`[Batch ${batchNum + 1}] Non-first-round failure, keeping extracted items`);
      return { kind: 'stop' };
    }
  }

  /**
   * Treat a degenerate repetition loop as a damaged batch, and say whether to retry.
   *
   * #525 review: a note that repeats a phrase itself — a refrain, a tabulated column,
   * a quoted chorus — produces a faithful echo that looks exactly like degeneracy
   * here. Halving changes how many items are asked for, never the note, so the retry
   * would be spent on a certainty and the same batch merged afterwards anyway. The
   * note is checked before the budget is spent.
   */
  private repetitionLoopAction(
    state: AnalysisRunState,
    loop: ReturnType<typeof findRepetitionLoop>,
    batchLabel: string,
  ): 'rerun' | 'parse' {
    if (!loop) return 'parse';
    if (isSourceBorneLoop(loop, state.content)) {
      console.debug(`${batchLabel} Repetition loop mirrors the source note (unit "${loop.unit}" occurs there ${REPETITION_LOOP_MIN_REPEATS}+ times) — echo, not damage; no retry spent`);
      return 'parse';
    }
    console.warn(`${batchLabel} Repetition loop in response (${loop.length} chars repeating "${loop.unit}") — treating the batch as damaged (Issue #524)`);
    if (this.halveBatchAndRetry(state, batchLabel, 'repetition loop')) return 'rerun';
    console.warn(`${batchLabel} No retry budget left for the damaged batch; parsing what arrived`);
    return 'parse';
  }

  async analyzeSource(file: TFile, opts?: { contentOverride?: string }): Promise<SourceAnalysis | null> {
    console.debug('=== Source analysis started ===');
    console.debug('File:', file.path);
    if (opts?.contentOverride !== undefined) {
      console.debug('Using contentOverride (virtual body), length:', opts.contentOverride.length);
    }

    const content = opts?.contentOverride ?? await this.ctx.app.vault.read(file);
    console.debug('File content length:', content.length);

    // #164 defense-in-depth: a blank source (empty / whitespace / frontmatter-only)
    // makes small/local models hallucinate entities to satisfy the JSON schema.
    // Never send a blank prompt to the LLM. The ingest gate normally rejects these
    // first; this guards any other/future caller of analyzeSource.
    if (isBlankSource(content)) {
      console.debug('[Source analysis] blank body — skipping LLM call, returning null');
      return null;
    }

    const { sourceNoteAliases, sourceNoteTags, sourceLang, sourceLemmaOptOut } = this.readNoteMetadata(file);

    console.debug('Existing Wiki pages count: — delayed until post-extraction matching');

    const state = this.prepareRunState(file, content, sourceLang);

    // Issue #85 v6 / #328 Phase 1 follow-up: user-layer tag-vocab removed
    // (system layer append once, see comments at the injection site below).
    //
    // Issue #482 stage 1: extraction carries no vault-side payload. The slug
    // catalog that used to sit at the top of this prompt (#116) was ~91% of it
    // on a mature vault, grew without bound, and duplicated work the later
    // stages already do per item — `PageFactory.resolvePagePath` resolves
    // identity against ranked same-type candidates, and related_pages is
    // matched programmatically from the extracted names after extraction.
    // Extraction is reading, not linking: the prompt is now instructions plus
    // the note, so its prefix is identical for every note and per-note cost is
    // a function of the note instead of the vault.
    //
    // The note's vault path travels as context — for a note without an H1 its
    // file name is the only title the model sees. The model no longer copies
    // it into each quote; `fillMentionsWithProvenance` sets it (#679).
    // domain axis stage 3 (#568): the vault's tag vocabulary is the
    // allowed list for the per-item `domains` subset. Rendered into the static
    // prefix (before {{batch_context}}); the block is the same for every note,
    // so the prefix cache holds across notes. Empty when no note carries tags.
    const client = this.ctx.getClient();
    if (!client) throw new Error('LLM client not initialized');

    const imageAnalysis = this.ctx.settings.analyzeEmbeddedImages === true
      ? await this.analyzeEmbeddedImages(content, file.path, client)
      : undefined;
    const extractionContent = imageAnalysis?.evidence
      ? wrapEvidenceForPrompt(content, `## Embedded Image Visual Evidence\n${imageAnalysis.evidence}`)
      : content;

    this.preparePromptShell(state, extractionContent);

    for (let batchNum = 0; batchNum < state.limits.maxBatches; batchNum++) {
      const action = await this.runBatchIteration(state, batchNum, batchNum === 0, client);
      if (action.kind === 'abort') return null;
      if (action.kind === 'rerun') {
        batchNum--;
        continue;
      }
      if (action.kind === 'stop') break;
    }

    if (!state.firstBatchData
      && state.accumulation.entities.length === 0
      && state.accumulation.concepts.length === 0) {
      return null;
    }

    // ── Programmatic related_pages matching ──────────────────────────
    // After extraction, match extracted names against existing wiki pages
    // using slug + alias matching (same logic as resolvePagePath Fast path 2).
    // Replaces the old approach of embedding ~200K chars of page list in prompt.
    await this.matchRelatedPages(state.accumulation);

    // Hard-cap accumulation to the configured custom limits (#120).
    // The prompt instruction is a soft hint the LLM may exceed; the
    // convergence detector only stops further batches. This slice ensures
    // the user's limit is actually honoured regardless of LLM behaviour.
    this.applyCustomCaps(state.accumulation);

    // A note's title is its own: its H1 on the first body line (the #592 rule
    // `getExistingWikiPages` uses) or its file name. The prompt shows the
    // model the note path, and for notes without an H1 it returned that path
    // as the title (21 of 105 measured, `Notizen/Carrageenan.md`). Only a PDF
    // keeps the title the model read off the document.
    const noteTitle = file.extension?.toLowerCase() === 'pdf'
      ? null
      : extractBody(content).match(/^#\s+(.+?)(?:\n|$)/)?.[1].trim() || file.basename;

    // Build final SourceAnalysis using pure function (Phase 3)
    const analysis = this.buildAnalysisFrom({
      accumulation: state.accumulation,
      firstBatchData: state.firstBatchData,
      file, noteTitle, sourceNoteAliases, imageAnalysis,
    });

    // patch 16 — lemma guarantee. The extraction prompt asks what a text
    // mentions, never what it is about, so the note's own topic is regularly
    // absent from both lists: the page a reader looks for first is the one
    // that does not get written. Runs after accumulation so it sees the final
    // lists, and fails safe — any doubt leaves the analysis untouched.
    await this.ensureSourceLemma(analysis, file.basename, sourceNoteAliases, sourceNoteTags, sourceLemmaOptOut);

    // Issue #527 — the vocabulary is a prompt hint and the schema enforces
    // nothing, so about one item in ten arrives with a type the active
    // vocabulary does not admit. Resolve that here, while the source's own
    // words are still at hand, instead of letting the page be born as a lint
    // violation that retag later decides from the page's own prose.
    await this.repairTypesAgainstVocabulary(analysis);

    console.debug('=== Iterative extraction complete ===');
    console.debug('  - Total batches:', state.finalBatchNum);
    console.debug('  - Entities count:', state.accumulation.entities.length);
    console.debug('  - Concepts count:', state.accumulation.concepts.length);
    console.debug('  - Deduplicated names:', state.accumulation.extractedNames.size);

    return analysis;
  }

  /**
   * Merge one later batch into the accumulation and decide whether to go on.
   *
   * The three stop checks run in this order and none of them is a shortcut for
   * another: an empty batch says the source is mined out, convergence says the
   * next round is unlikely to yield, and the cumulative check says the user's
   * cap is reached. Each logs its own reason through a pure formatter, so the
   * log text is unchanged.
   *
   * Returns the batch size and the halved flag because this function owns both
   * adjustments; the caller writes them back, so there is still one place that
   * holds the loop state.
   *
   * Extracted from `analyzeSource` by #932. The `break`s became a `stop` action
   * so the caller can perform them (#932's decision protocol).
   */
  private mergeLaterBatch(args: {
    accumulation: ReturnType<typeof createEmptyAccumulation>;
    norm: NormalizedBatch;
    customTypeCaps: ReturnType<typeof getCustomTypeCaps>;
    batchNum: number;
    responseLength: number;
    limits: ReturnType<typeof calculateBatchLimits>;
    currentBatchSize: number;
    batchSizeHalved: boolean;
  }): { action: BatchAction; currentBatchSize: number; batchSizeHalved: boolean } {
    const { accumulation, norm, customTypeCaps, batchNum, responseLength, limits } = args;
    let { currentBatchSize, batchSizeHalved } = args;

    const mergeResult = mergeBatchResults(accumulation, norm, customTypeCaps);
    accumulation.entities = mergeResult.allEntities;
    accumulation.concepts = mergeResult.allConcepts;
    accumulation.extractedNames = mergeResult.extractedNames;

    // Batch statistics logging for later batches
    const rawTotal = norm.entities.length + norm.concepts.length;
    const newTotal = mergeResult.newEntities.length + mergeResult.newConcepts.length;
    const statsMsg = calculateBatchStats(batchNum + 1, {
      entities: mergeResult.newEntities.length,
      concepts: mergeResult.newConcepts.length
    }, {
      entities: accumulation.entities.length,
      concepts: accumulation.concepts.length
    });
    console.debug(statsMsg);

    // Adjust batch size for long responses (Phase 1)
    currentBatchSize = adjustBatchSizeForResponse(currentBatchSize, responseLength, limits.responseFullnessThreshold);

    const next = { action: { kind: 'next' } as BatchAction, currentBatchSize, batchSizeHalved };

    // Check empty batch (Phase 2)
    const emptyCheck = checkEmptyBatch(rawTotal, newTotal);
    if (emptyCheck.shouldStop) {
      console.debug(`[Batch ${batchNum + 1}] ${emptyCheck.reason}, stopping`);
      return { ...next, action: { kind: 'stop' } };
    }

    // Convergence detection (Phase 2)
    const convergence = detectConvergence(rawTotal, currentBatchSize, batchSizeHalved, limits.minBatchSize);
    if (convergence.shouldStop) {
      console.debug(formatConvergenceStatus(batchNum + 1, convergence));
      return { ...next, action: { kind: 'stop' } };
    }
    if (convergence.newBatchSizeHalved) {
      batchSizeHalved = true;
      currentBatchSize = convergence.newBatchSize;
    }

    // Cumulative limits check (Phase 2)
    const cumulativeCheck = checkCumulativeLimits(accumulation.entities.length, accumulation.concepts.length, {
      customEntityCap: customTypeCaps.entityCap,
      customConceptCap: customTypeCaps.conceptCap,
      maxTotalItems: limits.maxTotalItems
    });
    if (cumulativeCheck.shouldStop) {
      console.debug(`[Batch ${batchNum + 1}] ${cumulativeCheck.reason}, stopping`);
      return { ...next, action: { kind: 'stop' } };
    }

    return { action: { kind: 'next' }, currentBatchSize, batchSizeHalved };
  }

  /**
   * Match the extracted names against the existing wiki pages.
   *
   * Slug and alias matching, the same logic `resolvePagePath` uses on its fast
   * path. A failure here is logged and swallowed: related pages are a
   * convenience, and losing them must not lose the extraction that just cost the
   * user tokens.
   *
   * Mutates `accumulation.relatedPages`, which the caller still reads afterwards.
   * Extracted from `analyzeSource` by #932.
   */
  private async matchRelatedPages(accumulation: ReturnType<typeof createEmptyAccumulation>): Promise<void> {
    const allExtractedNames = [
      ...accumulation.entities.map(e => e.name),
      ...accumulation.concepts.map(c => c.name),
    ];
    if (allExtractedNames.length === 0) return;
    try {
      const existingPages = await this.ctx.getExistingWikiPages();
      accumulation.relatedPages = matchExtractedToExisting(allExtractedNames, existingPages);
      console.debug('[Related pages] Programmatic matching:', accumulation.relatedPages.length, 'pages matched');
    } catch (err) {
      console.warn('[Related pages] Programmatic matching failed:', err);
    }
  }

  /**
   * Slice the accumulation down to the user's custom limits (#120).
   *
   * The prompt instruction is a soft hint the LLM may exceed, and the
   * convergence detector only stops further batches — neither honours the
   * setting. This is the one place that does.
   *
   * Extracted from `analyzeSource` by #932.
   */
  private applyCustomCaps(accumulation: ReturnType<typeof createEmptyAccumulation>): void {
    if (this.resolvedGranularity() !== 'custom') return;
    const eCap = this.ctx.settings.customEntityLimit ?? 5;
    const cCap = this.ctx.settings.customConceptLimit ?? 5;
    if (accumulation.entities.length > eCap) accumulation.entities = accumulation.entities.slice(0, eCap);
    if (accumulation.concepts.length > cCap) accumulation.concepts = accumulation.concepts.slice(0, cCap);
  }

  /**
   * Assemble the final `SourceAnalysis` from what the batches accumulated.
   *
   * The title arrives from the caller because a note's title is its own (#592),
   * and a PDF keeps the one the model read off the document. The image report
   * rides along when the setting asked for it.
   *
   * Extracted from `analyzeSource` by #932.
   */
  private buildAnalysisFrom(args: {
    accumulation: ReturnType<typeof createEmptyAccumulation>;
    firstBatchData: NormalizedBatch | null;
    file: TFile;
    noteTitle: string | null;
    sourceNoteAliases: string[];
    imageAnalysis?: { report: EmbeddedImageAnalysisReport };
  }): SourceAnalysis {
    const { accumulation, firstBatchData, file, noteTitle, sourceNoteAliases, imageAnalysis } = args;
    // Build final SourceAnalysis using pure function (Phase 3)
    const analysis = buildSourceAnalysis(
      file.path,
      file.basename,
      accumulation,
      firstBatchData ? {
        sourceTitle: noteTitle ?? firstBatchData.sourceTitle,
        summary: firstBatchData.summary
      } : undefined,
      // Issue #185: forward curated source-note aliases so the
      // generated sources/<slug> page can carry them.
      sourceNoteAliases
    );
    if (imageAnalysis) analysis.embedded_image_analysis = imageAnalysis.report;
    return analysis;
  }

  /**
   * What to do when one batch call threw.
   *
   * Three answers in this order, and the order is the contract. First a ceiling
   * probe, because a provider that rejected `max_tokens` has not failed — it has
   * told us its limit, and the same batch can run again with it. Then the first
   * batch, which has no accumulated items to fall back on, so it throws with a
   * classified hint instead. Then halving, which only answers truncation.
   *
   * Returns the ceiling bookkeeping because this function owns the probe count;
   * the caller writes both back, so there is still one place that holds the loop
   * state. The thrown error is built here and thrown by the caller, which is how
   * a helper returns `throw` through the batch protocol.
   *
   * Extracted from `analyzeSource` by #932 (#970, #904).
   */
  private afterBatchError(args: {
    error: unknown;
    batchLabel: string;
    isFirstBatch: boolean;
    effectiveCeiling: number;
    ceilingProbes: number;
    halveAndRetry: (cause: string) => boolean;
  }): {
    action: BatchAction | { kind: 'throw'; error: Error };
    effectiveCeiling: number;
    ceilingProbes: number;
  } {
    const { error, batchLabel, isFirstBatch, halveAndRetry } = args;
    let { effectiveCeiling, ceilingProbes } = args;
    const errMsg = error instanceof Error ? error.message : String(error);

    // Issue #904 learned the real output limit instead of assuming it.
    // Issue #970: the rejection can land on any batch, not only the first.
    // Gating this on `isFirstBatch` sent a later rejection to the batch
    // halving below, which answers a different question — and taught
    // nothing, so every note paid the probe again.
    const nextCeiling = ceilingAfterRejection(effectiveCeiling, ceilingProbes, errMsg);
    if (nextCeiling !== null) {
      ceilingProbes++;
      effectiveCeiling = rememberCeiling(this.ctx.settings, nextCeiling);
      console.debug(
        `${batchLabel} Provider rejected max_tokens; retrying with ceiling ${effectiveCeiling}`,
      );
      return { action: { kind: 'rerun' }, effectiveCeiling, ceilingProbes };
    }

    if (isFirstBatch) {
      const providerName = this.ctx.settings.provider;
      const modelName = this.ctx.settings.model;

      // Classify error by message content for targeted user guidance.
      // Issue #904 removed the inline chain: it tested `includes('token')`
      // before anything else, and the reasoning guard's message contains
      // "output tokens", so the user was told the file was too large for
      // the context window. The ordering lives in ingest-error-hint.ts
      // where it can be tested without building a client.
      const userHint = buildIngestErrorHint(errMsg, error, {
        provider: providerName,
        model: modelName,
        // Read here, not inside the hint builder: that module stays pure, and
        // #980's advice only names the 60-second limit on the platform that has it.
        isMobile: Platform.isMobile,
        // #980: the hint names the setting only when the setting is the cause, so
        // it has to know which value the user chose.
        streamIngest: this.ctx.settings.streamIngest,
        // The hint is shown in a Notice, so it is user-visible text and follows
        // the UI language like every other string.
        language: this.ctx.settings.language,
      });

      return {
        action: {
          kind: 'throw',
          error: new Error(
            `Failed to connect to ${providerName} API (model: ${modelName}): ${errMsg}. ${userHint}`,
            { cause: error },
          ),
        },
        effectiveCeiling,
        ceilingProbes,
      };
    }

    const isTruncation = errMsg.toLowerCase().includes('truncated') || errMsg.toLowerCase().includes('max_tokens');
    if (isTruncation && halveAndRetry('provider error')) {
      return { action: { kind: 'rerun' }, effectiveCeiling, ceilingProbes };
    }

    return { action: { kind: 'stop' }, effectiveCeiling, ceilingProbes };
  }

  /**
   * The two token budgets one batch attempt declares.
   *
   * `batchMaxTokens` pays for the answer; `repairCap` pays for the JSON-repair
   * call, which cannot emit more than the provider accepts whatever the parent
   * call declared.
   *
   * Both come out as `effectiveCeiling`, and that is not a coincidence to be
   * tidied away: `computeExtractionBudget` currently returns its `ceiling` for
   * every input, so the item-need term cannot lower the request. #1003 removed a
   * retry-only escalation flag that was layered on top of this for exactly that
   * reason — it could not change the number. If `computeExtractionBudget` ever
   * starts narrowing again, the two attempts stop being equal and a retry needs a
   * way to ask for more; the truncation-retry test asserts they are equal today.
   *
   * Pure. Recomputed per attempt from `effectiveCeiling`, so a ceiling the
   * provider rejected is not sent again. Extracted from `analyzeSource` by #932.
   */
  private batchBudgets(args: {
    currentBatchSize: number;
    effectiveCeiling: number;
  }): { batchMaxTokens: number; repairCap: number } {
    const { currentBatchSize, effectiveCeiling } = args;
    const batchAnswerNeed = currentBatchSize * TOKENS_PER_ITEM_BUDGET;
    const batchMaxTokens = computeExtractionBudget({
      taskNeed: batchAnswerNeed,
      ceiling: effectiveCeiling,
    });
    const repairCap = Math.min(
      Math.max(batchAnswerNeed, MAX_TOKENS_BATCH) * SOURCE_ANALYZER_RETRY_MULTIPLIER,
      effectiveCeiling,
    );
    return { batchMaxTokens, repairCap };
  }

  /**
   * The arguments for one extraction call, and the holder the `onFinish`
   * callback writes its verdict into.
   *
   * The holder leaves this function so the caller can read the finish reason
   * after the await. It stays an object rather than a bare `let` because
   * control-flow analysis would otherwise narrow it to its initializer across
   * the callback — the #305 comment records what that cost.
   *
   * Extracted from `analyzeSource` by #932 with its own comments. The thinking
   * setting is still sent in the disable direction only, matching every other
   * call site.
   */
  private buildExtractArgs(args: {
    systemPrompt: string | undefined;
    finalPrompt: string;
    resolvedModel: string;
    batchMaxTokens: number;
    repairCap: number;
    staticPrefixLength: number;
  }): { args: Parameters<typeof callLlm>[1]; finish: { reason: LLMFinishReason; usage?: LLMUsage } } {
    const { systemPrompt, finalPrompt, resolvedModel, batchMaxTokens, repairCap, staticPrefixLength } = args;
    const finish: { reason: LLMFinishReason; usage?: LLMUsage } = { reason: 'unknown' };
    const callArgs = {
      task: 'extract' as const,
      model: resolvedModel,
      max_tokens: batchMaxTokens,
      system: systemPrompt,
      messages: [{ role: 'user' as const, content: finalPrompt }],
      response_format: { type: 'json_object' as const, schema: SourceAnalysisLLMSchema },
      cacheBreakpoint: staticPrefixLength,
      maxTokensPerCall: repairCap,
      ...(this.ctx.settings.disableThinking === true ? { enableThinking: false } : {}),
      onFinish: (meta: { finishReason: LLMFinishReason; usage?: LLMUsage }) => {
        finish.reason = meta.finishReason;
        finish.usage = meta.usage;
      },
    };
    return { args: callArgs, finish };
  }

  /**
   * What to do with a batch whose JSON did not parse.
   *
   * The order of the three checks is the contract, so it lives here rather than
   * in the loop: truncation first, because a truncated response is incomplete
   * rather than malformed and the repair callback cannot restore content that
   * was never emitted; the placeholder gate second, once per source and only on
   * the first batch; and the give-up path last, which aborts on the first batch
   * and stops on any later one.
   *
   * Extracted from `analyzeSource` by #932 with its own comments. The halving
   * itself still happens through the caller's closure, so the retry budget
   * keeps its single owner.
   */
  private afterParseFailure(args: {
    batchLabel: string;
    isFirstBatch: boolean;
    placeholderRetried: boolean;
    parseReason: string | undefined;
    finishReason: LLMFinishReason;
    halveAndRetry: (cause: string) => boolean;
  }): { action: BatchAction; placeholderRetried: boolean } {
    const { batchLabel, isFirstBatch, parseReason, finishReason, halveAndRetry } = args;
    let placeholderRetried = args.placeholderRetried;

    // Issue #305: a truncated response is not malformed JSON, it is
    // *incomplete* JSON — the repair callback above cannot restore
    // content that was never emitted, and it re-hits the same limit
    // trying. When the provider tells us it ran out of tokens, halve
    // the batch and re-run instead of dropping it. Applies to the
    // first batch too: the alternative there is `return null`, i.e.
    // the whole ingest fails, so one bounded retry is strictly
    // better. `retryingBatch` and `minBatchSize` bound it to a single
    // extra attempt.
    if (finishReason === 'length' && halveAndRetry('finish_reason=length')) {
      return { action: { kind: 'rerun' }, placeholderRetried };
    }

    // v1.26.x PATCH follow-up (#443 LMStudio + Qwen3.5): the placeholder gate
    // (`{"": ""}` grammar-constrained artifact) returns reason
    // 'thinking-block-only' with finish.reason='stop'. A complete JSON is
    // sometimes emitted on a second generation pass (observed on LMStudio +
    // Qwen3.5). Give the first batch ONE retry without halving before giving up
    // — but ONLY for the placeholder-gate condition, NOT for malformed/empty
    // (those keep the #305 "no retry on non-truncation" contract). Later
    // batches skip this — by then the model is clearly misbehaving and retrying
    // every batch would multiply LLM calls (Gate 4 network regression).
    if (isFirstBatch && !placeholderRetried && parseReason === 'thinking-block-only') {
      placeholderRetried = true;
      console.warn(`${batchLabel} Placeholder response (placeholder gate), retrying once without halving`);
      return { action: { kind: 'rerun' }, placeholderRetried };
    }

    console.error(`${batchLabel} JSON parse failed, skipping batch`);
    return {
      action: isFirstBatch ? { kind: 'abort' } : { kind: 'stop' },
      placeholderRetried,
    };
  }

  /**
   * The sizes and budgets one extraction run starts from.
   *
   * Kept together because they answer one question — how much to ask for — and
   * because the ceiling rule has to be read as a whole to be changed safely:
   * one ceiling pays for reasoning and the answer together, so sizing it from
   * the answer alone fails on any model that thinks. While reasoning is
   * possible the request declares the model's own ceiling and lets the model
   * stop early: a ceiling that is too high costs nothing when unused, one that
   * is too low costs the whole batch. See `core/output-budget.ts`.
   *
   * Retry escalation may grow the budget, but never past the ceiling — a
   * declared value above the model's limit is a 400, which is the failure that
   * change exists to remove.
   *
   * Pure except for the `startCeilingFor` cache read the caller performs, so the
   * mutable `effectiveCeiling` stays with the loop. Extracted from
   * `analyzeSource` by #932 (#904, #912).
   */
  private prepareExtraction(content: string): {
    limits: ReturnType<typeof calculateBatchLimits>;
    customTypeCaps: ReturnType<typeof getCustomTypeCaps>;
    outputCeiling: number;
    baseMaxTokens: number;
    retryCap: number;
  } {
    const granularity = this.resolvedGranularity();
    const limits = calculateBatchLimits(content.length, granularity, {
      entityCap: this.ctx.settings.customEntityLimit,
      conceptCap: this.ctx.settings.customConceptLimit
    });
    const customTypeCaps = getCustomTypeCaps(granularity, this.ctx.settings);
    const outputCeiling = resolveOutputCeiling(this.ctx.settings);
    const baseMaxTokens = computeExtractionBudget({
      taskNeed: limits.initialBatchSize * TOKENS_PER_ITEM_BUDGET,
      ceiling: outputCeiling,
    });
    const retryCap = Math.min(baseMaxTokens * SOURCE_ANALYZER_RETRY_MULTIPLIER, outputCeiling);
    return { limits, customTypeCaps, outputCeiling, baseMaxTokens, retryCap };
  }

  /**
   * Announce which round of extraction is starting.
   *
   * The first round and the later ones say different things, and the later ones
   * carry the running counts because that is the only progress the user sees
   * while a long note is being read. Extracted from `analyzeSource` by #932; the
   * call site and its position in the loop are unchanged.
   */
  private emitBatchProgress(args: {
    isFirstBatch: boolean;
    batchNum: number;
    limits: ReturnType<typeof calculateBatchLimits>;
    accumulation: ReturnType<typeof createEmptyAccumulation>;
  }): void {
    const { isFirstBatch, batchNum, limits, accumulation } = args;
    if (isFirstBatch) {
      this.ctx.onProgress?.(
        getText(this.ctx.settings.language, 'ingestBatchInitial')
          .replace('{total}', String(limits.maxBatches))
      );
      return;
    }
    this.ctx.onProgress?.(
      getText(this.ctx.settings.language, 'ingestBatchProgress')
        .replace('{current}', String(batchNum + 1))
        .replace('{total}', String(limits.maxBatches))
        .replace('{entities}', String(accumulation.entities.length))
        .replace('{concepts}', String(accumulation.concepts.length))
    );
  }

  /**
   * Take the first batch, which is the only one allowed to abort the source.
   *
   * Round one is the batch whose yield says most about the response regime, so it
   * logs its item counts even though the later ones log theirs through
   * `calculateBatchStats` (#524). It is also the batch that decides whether the
   * source is usable at all: no entities and no concepts in round one means there
   * is nothing to build pages from, and the caller returns null rather than
   * finalising an empty source.
   *
   * Returns the batch data because the caller keeps it for the final assembly, and
   * an action because a helper cannot return for its caller. Extracted from
   * `analyzeSource` by #932.
   */
  private absorbFirstBatch(args: {
    validity: string;
    norm: NormalizedBatch;
    analysisData: Partial<SourceAnalysis> | null;
    file: TFile;
    accumulation: ReturnType<typeof createEmptyAccumulation>;
    customTypeCaps: ReturnType<typeof getCustomTypeCaps>;
    currentBatchSize: number;
  }): { action: BatchAction; firstBatchData: NormalizedBatch | null } {
    const { validity, norm, analysisData, file, accumulation, customTypeCaps, currentBatchSize } = args;

    if (validity === 'unusable') {
      console.error('❌ Round 1 unusable — no entities or concepts:', {
        entities: !!analysisData?.entities,
        concepts: !!analysisData?.concepts
      });
      return { action: { kind: 'abort' }, firstBatchData: null };
    }
    if (!norm.sourceTitle) {
      console.debug('Round 1 missing source_title, falling back to filename:', file.basename);
    }
    console.debug(`[Batch 1] items: entities=${norm.entities.length} concepts=${norm.concepts.length} (batch_size=${currentBatchSize})`);
    accumulation.relatedPages = norm.relatedPages;
    accumulation.keyPoints = norm.keyPoints;

    // First batch: immediately merge entities/concepts into accumulation
    const firstMergeResult = mergeBatchResults(accumulation, norm, customTypeCaps);
    accumulation.entities = firstMergeResult.allEntities;
    accumulation.concepts = firstMergeResult.allConcepts;
    accumulation.extractedNames = firstMergeResult.extractedNames;

    return { action: { kind: 'next' }, firstBatchData: norm };
  }

  /**
   * The JSON-repair callback for one batch, or `undefined` when repair should not
   * be attempted.
   *
   * Repair is the last salvage, not the first: on a truncated response the JSON is
   * incomplete rather than malformed, and a repair pass re-hits the same limit.
   * While a halve-and-retry is still available it is the better answer, so repair
   * is skipped and the caller retries smaller. Providers that report no finish
   * reason keep the repair path regardless.
   *
   * The thinking policy here is deliberately NOT the parent call's, and the
   * comment that records why travels with the code: a controlled pair on LM
   * Studio / gemma-4-12b showed that disabling reasoning on the repair call
   * returns structurally valid JSON with wrong content. Extracted from
   * `analyzeSource` by #932 (#305, #443).
   */
  private buildRepairFn(args: {
    client: LLMClient;
    skipRepair: boolean;
    repairCap: number;
  }): ((malformedJson: string) => Promise<string>) | undefined {
    const { client, skipRepair, repairCap } = args;
    if (skipRepair) return undefined;
    return async (malformedJson: string) => {
      const repairPrompt = `Fix the following malformed JSON. Only fix JSON syntax errors (unescaped quotes, trailing commas, missing brackets). Do NOT change any values or content. Output ONLY the fixed JSON, no other text.\n\n${malformedJson}`;
      const repairArgs = {
        task: 'extract-retry' as const,
        model: resolveModelForTask(this.ctx.settings, 'ingest'),
        max_tokens: repairCap, // Repair may need full output if original was truncated at the ceiling
        system: await this.ctx.buildSystemPrompt('analyze'),
        messages: [{ role: 'user' as const, content: repairPrompt }],
        response_format: { type: 'json_object' as const, schema: SourceAnalysisLLMSchema },
        maxTokensPerCall: repairCap,
        // v1.26.0 Batch 7 follow-up (DocTpoint measurement, PR #411
        // review 2026-08-05 05:38 UTC): eucher's finding that the
        // repair callback did not propagate `disableThinking` is
        // true at the surface, but the fix is NOT to mirror the
        // parent call's setting. DocTpoint's controlled pair on
        // LM Studio / gemma-4-12b showed that disabling reasoning
        // on the repair call produces structurally valid JSON with
        // wrong content (concepts duplicated into entities;
        // `concepts` set to null; key fields dropped) — silent
        // data corruption. Repair needs reasoning budget to
        // understand broken-JSON semantics, not just string-level
        // bracket fixing. The opposite direction (complementary
        // append at 600-token cap) IS reasoning-burnt (Issue
        // #403) and should disable. The per-call policy is:
        //   - parent analysis call → `disableThinking` honors
        //   - repair call → always allow reasoning (default
        //     model behavior; no flag passed means SDK picks)
        //   - short-cap append call → `disableThinking` honors
        // The setting is not propagated uniformly. Tracked as a
        // v1.26.x PATCH item: introduce a per-call-type
        // `thinkingPolicy` enum so the user can express "no
        // reasoning for short-budget calls, full reasoning for
        // repair".
      };
      // Same typed-output dispatch as the parent call, via the centralized
      // core/llm-dispatch helper. parseJsonResponse only needs the
      // string back, so either branch returns the same shape.
      return callLlm(client, repairArgs);
    };
  }

  /**
   * The three frontmatter values the extraction prompt depends on, read once.
   *
   * Extracted from `analyzeSource` by #932. The comments that explain each
   * axis travel with the code; only the read moved.
   */
  private readNoteMetadata(file: TFile): {
    sourceNoteAliases: string[];
    sourceNoteTags: string[];
    sourceLang: ReturnType<typeof normalizeSourceLanguage>;
    sourceLemmaOptOut: boolean;
  } {
    // Issue #185: source note's frontmatter `aliases:` are appended to
    // the generated `sources/<slug>` page (consumed there by
    // `fix-dead-link`'s slugify-normalized cross-page alias match).
    const noteFm = this.ctx.app.metadataCache
      .getFileCache(file)?.frontmatter as { aliases?: unknown; language?: unknown; tags?: unknown; sourceLemma?: unknown } | undefined;
    const rawNoteAliases = noteFm?.aliases;
    const sourceNoteAliases: string[] = Array.isArray(rawNoteAliases)
      ? rawNoteAliases.filter((a): a is string => typeof a === 'string')
      : [];
    // domain axis stage 3 (#568): the note's own tags are the domain proposal
    // for the note's own lemma. Extracted items get their `domains` subset
    // from the model; the lemma candidate is added after extraction and never
    // passes through that prompt, so without this it is the one page class
    // born domainless. The note's tags describe the note's subject — which is
    // exactly what the lemma page is — and they are in the harvested
    // vocabulary by construction; the engine-side `selectDomains` validation
    // still runs over them like over any model answer.
    const rawNoteTags = noteFm?.tags;
    const sourceNoteTags: string[] = Array.isArray(rawNoteTags)
      ? rawNoteTags.filter((t): t is string => typeof t === 'string')
      : [];
    // Source note's frontmatter `language:` lets us skip the translation
    // instruction when the source is already in the wiki's language (e.g. a
    // Russian source in a Russian wiki -- translating verbatim quotes into the
    // same language is wasteful and bloats the JSON). Absent -> legacy behavior.
    // Reuse the frontmatter value already fetched above instead of a second
    // metadataCache call.
    const sourceLang = normalizeSourceLanguage(noteFm?.language);
    // Issue #787: the note's own opt-out. Read from the same frontmatter cache
    // entry as the three above rather than a second metadataCache call.
    const sourceLemmaOptOut = isSourceLemmaOptOut(noteFm?.sourceLemma);
    return { sourceNoteAliases, sourceNoteTags, sourceLang, sourceLemmaOptOut };
  }

  /**
   * The prompt for one extraction round: which round this is, what has
   * already been extracted, and the two language instructions.
   *
   * Pure. Extracted from `analyzeSource` by #932 with its own comments; the
   * caller still emits progress, so no observable side effect moved here.
   */
  private buildExtractionPrompt(args: {
    isFirstBatch: boolean;
    batchNum: number;
    accumulation: ReturnType<typeof createEmptyAccumulation>;
    currentBatchSize: number;
    staticPrefix: string;
    suffixTemplate: string;
    granularityInstruction: string;
    sourceLang: ReturnType<typeof normalizeSourceLanguage>;
  }): { prompt: string; finalPrompt: string } {
    const { isFirstBatch, batchNum, accumulation, currentBatchSize,
      staticPrefix, suffixTemplate, granularityInstruction, sourceLang } = args;
    let batchContext: string;
    if (isFirstBatch) {
      batchContext = 'This is the first extraction round. Extract the most important entities and concepts from the source.';
    } else {
      // Build already-extracted context with names and aliases to inform later rounds.
      // This prevents the LLM from re-extracting duplicates (especially useful for
      // small models that cannot reliably remember their own previous output).
      const ctxLines: string[] = [];
      for (const e of accumulation.entities) {
        const line = e.aliases?.length
          ? `${e.name} (aliases: ${e.aliases.join(', ')})`
          : e.name;
        ctxLines.push(line);
      }
      for (const c of accumulation.concepts) {
        const line = c.aliases?.length
          ? `${c.name} (aliases: ${c.aliases.join(', ')})`
          : c.name;
        ctxLines.push(line);
      }
      const alreadyExtracted = ctxLines.length > 0
        ? `\n\nAlready extracted from this source:\n  [${ctxLines.join('; ')}]\n  (including abbreviations, synonyms, and translations of these names)\nDo NOT extract them again. If a candidate name is equivalent to any of the above — including their aliases — skip it.`
        : '';
      batchContext = `This is round ${batchNum + 1} of extraction. Extract the next batch of most important entities and concepts from the remaining content. If no more items are worth extracting, return empty arrays [] for entities and concepts.${alreadyExtracted}`;
    }

    const prompt = renderTemplate(staticPrefix + batchContext + suffixTemplate, {
      granularity_instruction: granularityInstruction,
      batch_size: String(currentBatchSize),
    });

    const wikiLang = this.ctx.settings.wikiLanguage || 'en';
    const wikiLangName = getWikiLanguageName(wikiLang);
    const langHint = `\n\nCRITICAL LANGUAGE REQUIREMENT: Summaries, descriptions, source_title, and key_points in your JSON output MUST be written in ${wikiLangName}. HOWEVER: entity names and concept names MUST be preserved in their original source language -- NEVER translate names. mentions_in_source MUST be verbatim quotes from the source (preserve original language).`;
    // Issue #244 (manual test fix): when the user's wiki language differs
    // from English, instruct the LLM to ALSO emit a 'translation' field
    // alongside each quote in mentions_with_provenance. The downstream
    // formatter renders: "<verbatim>" (<translation>) -- [[path|display]].
    // When source and wiki languages match, skip the translation field.
    // When the source's own language matches the wiki language, translating
    // its verbatim quotes back into the same language is meaningless (and
    // bloats the JSON to the point of truncation). Prefer the explicit
    // frontmatter `language:` signal; fall back to the legacy `!== 'en'`
    // proxy only when the source is untagged, so cross-language wikis keep
    // their translation behavior unchanged.
    const crossLanguage = isCrossLanguage(sourceLang, wikiLang);
    const translationHint = crossLanguage
      ? `\n\nTRANSLATION (cross-language wikis): For each entry in mentions_with_provenance, ALSO add a 'translation' field containing a ${wikiLangName} translation of the quote text. The 'quote' field MUST stay verbatim in the source's original language; the translation goes in a separate 'translation' field. Example: {"quote": "Machine learning is fun", "translation": "机器学习很有趣"}`
      : '';
    // #328 Phase 1 follow-up: user-layer tag-vocab removed — system layer (buildSystemPrompt) always injects once.
    const finalPrompt = prompt + langHint + translationHint;
    return { prompt, finalPrompt };
  }

  private async analyzeEmbeddedImages(markdown: string, sourcePath: string, client: LLMClient): Promise<{ evidence: string; report: EmbeddedImageAnalysisReport }> {
    const discovery = await discoverEmbeddedImages({
      markdown,
      sourcePath,
      resolveLink: (target, path) => this.ctx.app.metadataCache.getFirstLinkpathDest(target, path)?.path ?? null,
      stat: path => this.ctx.app.vault.adapter.stat(path),
    });
    const report: EmbeddedImageAnalysisReport = {
      discovered: discovery.discovered,
      queued: discovery.candidates.length,
      sent: 0,
      analyzed: 0,
      packages: 0,
      convertedGifs: 0,
      failedPackages: 0,
      skipped: [...discovery.skipped],
      evidence: discovery.candidates.map(image => ({
        index: image.index,
        path: image.path,
        contextBefore: image.contextBefore,
        contextAfter: image.contextAfter,
        status: 'no-evidence',
      })),
      evidenceSaved: this.ctx.settings.saveEmbeddedImageEvidence === true && discovery.discovered > 0,
    };
    const evidence: Array<{ index: number; text: string }> = [];
    const evidenceByIndex = new Map<number, EmbeddedImageEvidence>(report.evidence.map(item => [item.index, item]));
    const packages = packageEmbeddedImages(discovery.candidates);
    const model = resolveModelForTask(this.ctx.settings, 'ingest');
    const system = await this.ctx.buildSystemPrompt('analyze');

    for (let packageIndex = 0; packageIndex < packages.length; packageIndex++) {
      const abortSignal = this.ctx.getAbortSignal?.();
      if (abortSignal?.aborted) abortSignal.throwIfAborted();
      const imagePackage = packages[packageIndex];
      const byteLength = imagePackage.reduce((total, image) => total + image.byteLength, 0);
      const parts = await this.readPackageParts({ imagePackage, report, evidenceByIndex });
      if (parts.length === 0) continue;
      report.packages++;
      report.sent += parts.length;
      console.debug(`[embedded-images] package ${packageIndex + 1}/${packages.length}: ${parts.length} image(s), ${byteLength} bytes`);
      await this.analyzePackage({
        client,
        model,
        system,
        abortSignal,
        parts,
        evidence,
        report,
        evidenceByIndex,
        packageIndex,
        packagesTotal: packages.length,
      });
    }

    const formattedEvidence = evidence.sort((a, b) => a.index - b.index).map(item => `### Image ${item.index}\n${item.text}`).join('\n\n');
    console.debug('[embedded-images] complete:', report);
    return { evidence: formattedEvidence, report };
  }

  /**
   * The vision call, with the ceiling probe the extraction path already has.
   *
   * `#904` learned the provider's real output limit instead of assuming it, and the batch loop below
   * spends up to two recursions doing exactly that (`afterBatchError` → `ceilingAfterRejection`).
   * The vision call declared its ceiling too, so it can be rejected the same way — and until this
   * existed it had no answer for that: a provider with a lower limit than the setting failed the
   * whole ingest, after the PDF had been converted and its images written.
   *
   * One rerun, not a loop: two packages can each spend their own probe, but a single call that was
   * told its limit twice is telling us something the ceiling cache already records.
   */
  private async callVision(
    args: {
      client: LLMClient;
      model: string;
      system: string | undefined;
      abortSignal: AbortSignal | undefined;
      visionContent: MessageContentPart[];
    },
  ): Promise<string> {
    const { client, model, system, abortSignal, visionContent } = args;
    const request = (ceiling: number) => client.createMessage({
      task: 'embedded-image-analysis',
      model,
      // Issue #904 / #1083 stage 2: the ceiling is the setting, not a literal. `3000` was a guess at
      // what the ANSWER needs, and a reasoning model spends the whole guess on reasoning — measured:
      // 2,995 of 3,000, then `assertNotReasoningOnly` throws and the ingest fails AFTER the PDF was
      // converted and its images written. `#904` forbids exactly this subtraction: a declared
      // ceiling costs nothing when it is not used, a small one costs the whole turn.
      max_tokens: ceiling,
      ...(system ? { system } : {}),
      messages: [{ role: 'user', content: visionContent }],
      response_format: { type: 'json_object' },
      ...(abortSignal ? { abortSignal } : {}),
      ...(this.ctx.settings.disableThinking === true ? { enableThinking: false } : {}),
    });
    const first = resolveOutputCeiling(this.ctx.settings);
    try {
      return await request(first);
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      const next = ceilingAfterRejection(first, 0, errMsg);
      if (next === null) throw error;
      // Shared with the batch loop, so a limit learned here seeds the extraction call too.
      rememberCeiling(this.ctx.settings, next);
      console.debug(`[embedded-images] provider rejected max_tokens; retrying with ceiling ${next}`);
      return request(next);
    }
  }

  /**
   * One vision call, and the bookkeeping its answer needs.
   *
   * Moved out of `analyzeEmbeddedImages` by #932. Three answers are possible and
   * each has its own tail: an index the package never sent, an index the model
   * returned twice, and an index with evidence. A rejection of the image input
   * itself is not a failure of the run — the text ingest continues.
   */
  private async analyzePackage(args: {
    client: LLMClient;
    model: string;
    system: string | undefined;
    abortSignal: AbortSignal | undefined;
    parts: Array<{ image: EmbeddedImageCandidate; part: MessageContentPart }>;
    evidence: Array<{ index: number; text: string }>;
    report: EmbeddedImageAnalysisReport;
    evidenceByIndex: Map<number, EmbeddedImageEvidence>;
    packageIndex: number;
    packagesTotal: number;
  }): Promise<void> {
    const { client, model, system, abortSignal, parts, evidence, report, evidenceByIndex, packageIndex } = args;
    const packagesTotal = args.packagesTotal;
    const visionContent = this.buildVisionContent(parts);
    try {
      const response = await this.callVision({ client, model, system, abortSignal, visionContent });
      const parsed = EmbeddedImageEvidenceSchema.safeParse(await parseJsonResponse(response));
      if (!parsed.success) throw new Error('Embedded image analysis returned an invalid images array');
      const packageIndexes = new Set(parts.map(({ image }) => image.index));
      const returnedIndexes = new Set<number>();
      const duplicateIndexes = new Set<number>();
      const invalidIndexes = new Set<number>();
      const analyzedIndexes = new Set<number>();
      for (const item of parsed.data.images) {
        if (!packageIndexes.has(item.index)) {
          invalidIndexes.add(item.index);
          continue;
        }
        if (returnedIndexes.has(item.index)) {
          duplicateIndexes.add(item.index);
          continue;
        }
        returnedIndexes.add(item.index);
        const visibleText = (item.visible_text ?? '').trim();
        const description = (item.description ?? '').trim();
        const beforeRelevance = (item.before_relevance ?? '').trim();
        const afterRelevance = (item.after_relevance ?? '').trim();
        const contextInterpretation = (item.context_interpretation ?? '').trim();
        if (visibleText || description) {
          evidence.push({ index: item.index, text: [visibleText && `Visible text: ${visibleText}`, description && `Description: ${description}`, contextInterpretation && `Context interpretation: ${contextInterpretation}`].filter(Boolean).join('\n') });
          const audit = evidenceByIndex.get(item.index);
          if (audit) {
            audit.status = 'analyzed';
            audit.visibleText = visibleText || undefined;
            audit.description = description || undefined;
            audit.beforeRelevance = beforeRelevance || undefined;
            audit.afterRelevance = afterRelevance || undefined;
            audit.contextInterpretation = contextInterpretation || undefined;
          }
          analyzedIndexes.add(item.index);
        }
      }
      report.analyzed += analyzedIndexes.size;
      const missingIndexes = [...packageIndexes].filter(index => !returnedIndexes.has(index));
      console.debug(`[embedded-images] package ${packageIndex + 1}/${packagesTotal} response: ${returnedIndexes.size}/${parts.length} record(s), ${analyzedIndexes.size} with evidence, ${missingIndexes.length} missing`);
      if (duplicateIndexes.size > 0 || invalidIndexes.size > 0) {
        console.warn('[embedded-images] ignored invalid response indexes:', {
          duplicates: [...duplicateIndexes], invalid: [...invalidIndexes],
        });
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') throw error;
      if (!isVisionInputRejected(error)) throw error;
      report.failedPackages++;
      for (const { image } of parts) {
        const audit = evidenceByIndex.get(image.index);
        if (audit) {
          audit.status = 'failed';
          audit.reason = 'vision-input-rejected';
        }
      }
      console.warn('[embedded-images] provider rejected image input; text ingestion will continue:', error);
      this.ctx.onProgress?.(getText(this.ctx.settings.language, 'embeddedImagesVisionUnsupported'));
    }
  }

  /**
   * Read every image of one package, and record the ones that cannot be read.
   *
   * Moved out of `analyzeEmbeddedImages` by #932. A failed read is not a failed
   * package: the image is skipped, audited, and the rest still go to the model.
   */
  private async readPackageParts(args: {
    imagePackage: EmbeddedImageCandidate[];
    report: EmbeddedImageAnalysisReport;
    evidenceByIndex: Map<number, EmbeddedImageEvidence>;
  }): Promise<Array<{ image: EmbeddedImageCandidate; part: MessageContentPart }>> {
    const { imagePackage, report, evidenceByIndex } = args;
    const parts = [];
    for (const image of imagePackage) {
      try {
        const part = await readEmbeddedImagePart(image, {
          readBinary: path => this.ctx.app.vault.adapter.readBinary(path),
          gifFirstFrame: gifFirstFrameToPng,
        });
        if (image.mediaType === 'image/gif') report.convertedGifs++;
        parts.push({ image, part });
      } catch (error) {
        report.skipped.push({ path: image.path, reason: image.mediaType === 'image/gif' ? 'gif-decode-failed' : 'missing' });
        const audit = evidenceByIndex.get(image.index);
        if (audit) {
          audit.status = 'skipped';
          audit.reason = image.mediaType === 'image/gif' ? 'gif-decode-failed' : 'missing';
        }
        console.warn('[embedded-images] unable to read image:', image.path, error);
      }
    }
    return parts;
  }

  /**
   * Interleave each image with a text label that names its index and context.
   *
   * Moved out of `analyzeEmbeddedImages` by #932. The label is what lets the
   * model answer per index, so the wording is load-bearing rather than
   * decoration.
   */
  private buildVisionContent(
    parts: Array<{ image: EmbeddedImageCandidate; part: MessageContentPart }>,
  ): MessageContentPart[] {
    const visionContent: MessageContentPart[] = [{ type: 'text', text: PROMPTS.analyzeEmbeddedImages }];
    for (const { image, part } of parts) {
      visionContent.push({
        type: 'text',
        text: [
          `Image ${image.index}`,
          `Path: ${image.path}`,
          `Text before image: ${image.contextBefore || '(none)'}`,
          `Text after image: ${image.contextAfter || '(none)'}`,
          `The image content block immediately following this text is Image ${image.index}.`,
        ].join('\n'),
      }, part);
    }
    return visionContent;
  }

  /**
   * patch 16 — add the source note's own lemma as a candidate when the
   * extraction missed it.
   *
   * The *whether* is decided deterministically (`decideSourceLemma`). Only the
   * type choice needs the model, and it is a classification into a two-element
   * set rather than a generation. Every failure path is a no-op: a node that
   * is not created costs nothing, a wrongly created one is permanent.
   *
   * The candidate is named after the *file*, because that is what inbound
   * links in the vault point at; the analyzer's own `source_title` is folded
   * into the match keys only, so a differing model title can suppress the
   * addition but never rename the page.
   */
  private async ensureSourceLemma(
    analysis: SourceAnalysis,
    fileBasename: string,
    sourceNoteAliases: string[],
    sourceNoteTags: string[],
    sourceLemmaOptOut: boolean,
  ): Promise<void> {
    const decision = decideSourceLemma({
      sourceTitle: fileBasename,
      sourceAliases: sourceNoteAliases,
      sourceLemmaOptOut,
      entities: analysis.entities,
      concepts: analysis.concepts,
    });

    // Issue #787: an exhaustive switch, on purpose. A member that no case
    // handles is the only one left in `decision` after the switch, so
    // `decision.name` below fails to compile (TS2339) — the compiler, not a
    // test, is what catches a member somebody forgot. Note that this covers
    // `tsc`/Gate 1 only: Vitest strips types, so a test-only run would miss it.
    switch (decision.action) {
      case 'opted-out':
        console.debug(`[Lemma guarantee] no action for "${fileBasename}" (sourceLemma: false)`);
        return;
      case 'skip':
        console.debug(`[Lemma guarantee] no action for "${fileBasename}" (${decision.reason})`);
        return;
      case 'add':
        break;
    }

    // The source summary is what the page would be generated from. Without it
    // there is nothing to write, so adding the candidate would only produce an
    // empty page that the stub cleaner deletes again.
    const summary = (analysis.summary || '').trim();
    if (summary.length === 0) {
      console.debug(`[Lemma guarantee] no action for "${fileBasename}" (no source summary)`);
      return;
    }

    // Honour the user's custom granularity cap (#120, #367 P0-1). The
    // extraction-phase cap slice at :602-607 already trimmed the lists;
    // re-checking here avoids both exceeding the cap and a wasted LLM call
    // on a candidate that would be immediately discarded.
    const targetIsEntity = await this.classifyLemmaType(decision.name, summary);
    if (!targetIsEntity) {
      console.debug(`[Lemma guarantee] no action for "${fileBasename}" (type undecided)`);
      return;
    }
    const capHit = this.exceedsCustomCap(analysis, targetIsEntity);
    if (capHit) {
      console.debug(`[Lemma guarantee] no action for "${fileBasename}" (custom granularity cap reached)`);
      return;
    }

    const candidate = {
      name: decision.name,
      type: this.firstActiveTag(targetIsEntity) as 'other',
      summary,
      mentions_in_source: [],
      // The note's tags are the lemma's domain proposal (see the read site);
      // engine-side validation prunes them like any model answer.
      ...(sourceNoteTags.length > 0 ? { domains: sourceNoteTags } : {}),
    };
    if (targetIsEntity === 'entity') {
      analysis.entities.push(candidate);
    } else {
      analysis.concepts.push({ ...candidate, related_concepts: [] });
    }
    console.debug(`[Lemma guarantee] added missing lemma "${decision.name}" as ${targetIsEntity}`);
  }

  /**
   * True when the lemma addition would exceed the user's configured custom
   * granularity cap for the target list. Returns false in default mode.
   */
  private exceedsCustomCap(analysis: SourceAnalysis, target: 'entity' | 'concept'): boolean {
    if (this.resolvedGranularity() !== 'custom') return false;
    const cap = target === 'entity'
      ? (this.ctx.settings.customEntityLimit ?? 5)
      : (this.ctx.settings.customConceptLimit ?? 5);
    const list = target === 'entity' ? analysis.entities : analysis.concepts;
    return list.length >= cap;
  }

  /**
   * Pick a `type` value that survives `scanTagViolations` (`wiki/lint/scanners.ts:384`).
   * In custom tag-vocabulary mode `getActive*Tags` returns the user's CSV without
   * the built-in `'other'` literal; using `'other'` hard-coded therefore
   * manufactures a lint violation on the very page this feature just created.
   * The first active tag is always safe (and a sensible default — the page is
   * about the note's own subject, so any user-curated subtype applies).
   */
  private firstActiveTag(target: 'entity' | 'concept'): string {
    const tags = activeVocabulary(this.ctx.app, this.ctx.settings, target);
    return tags[0] ?? 'other';
  }

  /**
   * Issue #527 — bring every extracted `type` into the active vocabulary.
   *
   * Measured on a 34-term custom vocabulary (1 555 extraction responses):
   * 88 % of items arrive with a vocabulary term, 10 % with the built-in
   * taxonomy the model knows from training (`person`, `theory`, `method` —
   * the prompt told it not to), 2 % with a near-miss spelling. Downstream the
   * value becomes `tags: [...]` on the new page, `enforceFrontmatterConstraints`
   * keeps it, `scanTagViolations` reports it, and `runRetagViolations` — hand
   * triggered — decides the final tag from 400 characters of the page's own
   * prose. The source's summary, which is what the type was extracted from,
   * never reaches that decision.
   *
   * Two steps, both fail-safe. A deterministic fold (case, diacritics) first;
   * for what the fold cannot place, one short call with the item's own summary
   * and the vocabulary — the retag question, asked at intake with the source's
   * words. Any doubt (parse failure, answer outside the vocabulary, call error)
   * leaves the item as extracted, which is exactly today's behaviour.
   */
  private async repairTypesAgainstVocabulary(analysis: SourceAnalysis): Promise<void> {
    const entityVocab = activeVocabulary(this.ctx.app, this.ctx.settings, 'entity');
    const conceptVocab = activeVocabulary(this.ctx.app, this.ctx.settings, 'concept');
    // The literal unions on EntityInfo/ConceptInfo predate custom
    // vocabularies; writing a vocabulary term through a string-typed view is
    // what the lemma path does too (`as 'other'` at firstActiveTag's call).
    type Typed = { name: string; type: string; summary: string };
    const work: Array<{ item: Typed; kind: 'entity' | 'concept'; vocab: string[] }> = [
      ...analysis.entities.map(e => ({ item: e, kind: 'entity' as const, vocab: entityVocab })),
      ...analysis.concepts.map(c => ({ item: c, kind: 'concept' as const, vocab: conceptVocab })),
    ];
    const pending: typeof work = [];
    for (const w of work) {
      const raw = typeof w.item.type === 'string' ? w.item.type : '';
      if (w.vocab.includes(raw)) continue;
      const folded = foldToVocabulary(raw, w.vocab);
      if (folded) {
        console.debug(`[Type repair] "${w.item.name}": ${raw} → ${folded} (fold)`);
        w.item.type = folded;
        continue;
      }
      pending.push(w);
    }
    if (pending.length === 0) return;
    await Promise.all(pending.map(async w => {
      const raw = typeof w.item.type === 'string' ? w.item.type : '';
      const repaired = await this.askTypeFromVocabulary(w.kind, w.item.name, raw, w.item.summary, w.vocab);
      if (repaired) {
        console.debug(`[Type repair] "${w.item.name}": ${raw} → ${repaired} (model)`);
        w.item.type = repaired;
      } else {
        console.debug(`[Type repair] "${w.item.name}": kept "${raw}" (no vocabulary answer)`);
      }
    }));
  }

  /**
   * One short call: which term of the active vocabulary fits this item? Null
   * on any doubt — the caller then keeps the extracted value. Mirrors
   * `classifyLemmaType` below in shape (typed-output path, same budget).
   */
  private async askTypeFromVocabulary(
    kind: 'entity' | 'concept',
    name: string,
    extractedType: string,
    summary: string,
    vocab: readonly string[],
  ): Promise<string | null> {
    const client = this.ctx.getClient();
    if (!client) return null;

    const prompt = `The extraction gave the ${kind} "${name}" the type "${extractedType}", which is not in the active tag vocabulary.

Summary of the source describing it:
${summary}

Allowed types (pick exactly one): ${vocab.join(', ')}

Respond with this JSON object and nothing else: {"type": "<one of the allowed types>"}`;

    const system = await this.ctx.buildSystemPrompt('analyze');
    try {
      const repairArgs = {
        task: 'type-repair' as const,
        model: resolveModelForTask(this.ctx.settings, 'ingest'),
        max_tokens: TOKENS_TYPE_REPAIR,
        system,
        messages: [{ role: 'user' as const, content: prompt }],
        response_format: { type: 'json_object' as const, schema: TypeRepairLLMSchema },
        ...(this.ctx.settings.disableThinking ? { enableThinking: false } : {}),
      };
      const response = await callLlm(client, repairArgs);
      const parsed = (await parseJsonResponse(response, undefined, { silentOnEmpty: true })) as { type?: unknown } | null;
      const answer = typeof parsed?.type === 'string' ? foldToVocabulary(parsed.type, vocab) : null;
      if (answer) return answer;
      console.debug(`[Type repair] unusable answer for "${name}": ${JSON.stringify(parsed)}`);
      return null;
    } catch (err) {
      // A user cancellation reaches here as an AbortError now that
      // createMessage rejects on abort (#703) — let it propagate so the
      // engine's cancelled branch, not the provider-failure path, owns it.
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      console.warn('[Type repair] call failed:', err);
      return null;
    }
  }

  /**
   * Classify the missing lemma as entity or concept. Returns null on any
   * doubt — an unreadable answer, an unknown label, or a failed call — so the
   * caller skips instead of guessing a folder.
   *
   * `buildSystemPrompt('analyze')` runs outside the try: it is *our* code,
   * and a TypeError there is a programming error, not a model failure. Logging
   * the two cases distinctly keeps the skip reason truthful.
   */
  private async classifyLemmaType(name: string, summary: string): Promise<'entity' | 'concept' | null> {
    const client = this.ctx.getClient();
    if (!client) return null;

    const prompt = `A wiki page must be created for "${name}". Decide which kind it is.

entity  — a thing that exists: a substance, gene, protein, organism, product, person, organization, place.
concept — a thing that is the case: a process, mechanism, method, theory, condition, field of study.

Summary of the source describing it:
${summary}

Respond with this JSON object and nothing else: {"kind": "entity"} or {"kind": "concept"}`;

    const system = await this.ctx.buildSystemPrompt('analyze');
    try {
      // v1.26.3 PATCH Issue #443 expanded scope: typed-output path.
      // Prefer createMessageWithOutput on modern clients; falls back to
      // createMessage on legacy Anthropic / OpenAI / Codex. The schema
      // forces `{"kind": "entity|concept"}` on the wire as Tier 0
      // json_schema — LMStudio accepts, no parse-error fallback to English.
      const lemmaArgs = {
        task: 'lemma-classify' as const,
        model: resolveModelForTask(this.ctx.settings, 'ingest'),
        max_tokens: TOKENS_LEMMA_CLASSIFY,
        system,
        messages: [{ role: 'user' as const, content: prompt }],
        response_format: { type: 'json_object' as const, schema: LemmaClassifyLLMSchema },
        ...(this.ctx.settings.disableThinking ? { enableThinking: false } : {}),
      };
      const response = await callLlm(client, lemmaArgs);
      const parsed = (await parseJsonResponse(response, undefined, { silentOnEmpty: true })) as { kind?: unknown } | null;
      const kind = typeof parsed?.kind === 'string' ? parsed.kind.trim().toLowerCase() : '';
      if (kind === 'entity' || kind === 'concept') return kind;
      console.debug(`[Lemma guarantee] unusable type answer: ${JSON.stringify(parsed)}`);
      return null;
    } catch (err) {
      // Same as the type-repair catch above: an AbortError is a user
      // cancellation, not a provider failure — rethrow it.
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      console.warn('[Lemma guarantee] type classification call failed:', err);
      return null;
    }
  }
}
