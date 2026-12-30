// PR #3 split: PPR cascade seed-selection phase (Phase 2 of buildWikiContext).
// Extracted from query-engine.ts (1119-1173).
//
// v1.24.1 PATCH Phase 5.5.1: 5-stage seed selection pipeline.
//
//   Stage 1 (lex)            pure keyword match against title+aliases
//   Stage 1.5a (LLM keywords) when Stage 1 weak, LLM generates 5-10 keywords
//   Stage 1.5b (scan)        keywords substring scan all pageRefs
//   Stage FALLBACK (LLM KB)  when keyword scan finds NOTHING → pure LLM KB
//   Stage 3 (PPR)            always run PPR when wiki seeds exist
//
// Chip format (per user direction 2026-07-13):
//   - "Lex+PPR"   — Stage 1 strong, lex provided seeds → PPR expanded
//   - "LLM+PPR"   — Stage 1.5a→1.5b found wiki seeds → PPR expanded
//   - "LLM+KB"    — keyword scan found nothing → pure LLM knowledge base
//                    (no wiki sources, no PPR). UI must show verify-vault
//                    banner to remind user this answer is NOT wiki-backed.
//   - "Lex++PPR"  — Lex returned weak/non-strong hits, but LLM
//                    augmentation (keyword scan + legacy selector) found
//                    nothing; lex top-K used as last-resort seeds for PPR.
//
// Why Stage 1.5a→1.5b (vs the old "feed LLM 50 candidates" approach):
//   - Old: candidates = lex top-50 OR all pageRefs (slice 0..50 by wiki
//     INTERNAL order, missing the actual relevant page at line 1410 in
//     the user's vault). LLM with 50 random pageRefs returns seeds=[].
//   - New: LLM extracts CONCEPT NAMES (e.g. "对比学习", "Contrastive
//     Learning") from the user's natural-language question. Local
//     substring scan of ALL 2137 pageRefs with those keywords finds the
//     correct page in milliseconds (zero tokens). This works for i18n
//     queries where lex tokenization can't bridge the gap between
//     full-sentence phrasings and concept-name titles.
//
// Why a separate LLM KB fallback (vs always LLM-backed):
//   - When the wiki has nothing relevant (e.g. user asks about
//     "量子纠缠的本质" but the vault is a DeepSeek-focused wiki), we
//     should NOT pretend to have wiki sources. Stage FALLBACK returns
//     empty matches with pureLLM=true, and the chat LLM answers from
//     general knowledge with a UI banner reminding the user to verify.

import {
  pprCascade,
  lexMatchByTitleAndAliases,
  scorePagesByNeedles,
  tokenizeQuery,
  lexIsReliable,
  type PageRef,
  type PageMatch,
} from '../../../core/ppr-cascade';
import type { Graph } from '../../../core/build-graph';
import { selectSeedsWithLLM, type SeedLLMClient, type SeedSelectorSettings } from './seed-selector';
import { withAbortSignal } from '../../../core/llm-abort';
import type { TermIndexCache } from '../../../core/term-index-cache';
import { generateQueryKeywords } from './query-keywords';
import {
  RETRIEVAL_BUDGET,
  LEX_MATCH_MIN_COUNT,
  LEX_FALLBACK_TOP_K,
  QUERY_SEED_LLM_MAX_CANDIDATES,
} from '../../../constants';
import {
  segment,
  buildPageTerms,
  buildCorpusTerms,
  nameTierCoverage,
  LEX_COVERAGE_MIN,
  type WeightedTerm,
} from '../../../core/term-index';

export interface SeedSelectionResult {
  matches: PageMatch[];
  /**
   * Display label per user direction 2026-07-13:
   *   "Lex+PPR" | "LLM+PPR" | "LLM+KB" | "Lex++PPR"
   * Uses `+` separator (NOT `/` mix) so the user always knows which
   * stage contributed the seeds vs. the retrieval method.
   */
  armLabel: string;
  /** Whether LLM augmentation actually improved results. */
  llmAugmented: boolean;
  /**
   * v1.24.1 PATCH Phase 5.5.1: true when no wiki source was found
   * (Stage FALLBACK: pure LLM knowledge base). Caller should show a
   * verify-vault UI banner to remind the user this answer is NOT
   * wiki-backed.
   */
  pureLLM: boolean;
}

/**
 * Pure pipeline: 5-stage seed selection.
 * Does NOT mutate caller's `_graph` or `_lastRetrieval` (QueryView's job).
 */
export async function selectPprSeeds(
  query: string,
  pageRefs: PageRef[],
  graph: Graph | null | undefined,
  llmClient: SeedLLMClient | undefined,
  settings: SeedSelectorSettings,
  texts: Record<string, string>,
  onProgress?: (phase: string) => void,
  termIndex?: { cache: TermIndexCache; indexContent: string },
  /**
   * The words the USER wrote, when `query` has been expanded with words the
   * user did not write. The lexical scorer and the PPR seed derivation read
   * `query`; the LLM stages read this. See #855 review point 2.
   */
  llmQuery?: string,
  /**
   * The words the ESCALATION GATE reads, when `query` carries the expansion.
   * Defaults to `query`.
   *
   * The gate asks whether the query as written already names a page, and
   * `nameTierCoverage` is the NAME tier's share of the query's total IDF. The
   * expansion's words are harvested from page bodies, so they sit in no name
   * tier and can only lower the ratio — which pushes a query whose own words
   * matched a title into the paid LLM stage. Gate on the un-expanded text.
   * #855 review point 3. The history stays in it: a follow-up carries no
   * content words, so gating on the question alone would escalate every one.
   */
  gateQuery?: string,
  /** Query Stop signal so LLM seed augmentation aborts promptly (#1222). */
  abortSignal?: AbortSignal,
  /** Weighted expanded terms (#1228). See retrieval-plan.ts. */
  expandedTerms?: readonly (string | WeightedTerm)[],
  /**
   * Uncapped expanded terms populated only when `capExpansionMass` engaged
   * (#1255). Used to fill tail slots (10..19) without perturbing top-10.
   */
  uncappedExpandedTerms?: readonly (string | WeightedTerm)[],
): Promise<SeedSelectionResult> {
  if (abortSignal?.aborted) {
    throw new DOMException('Query cancelled by user', 'AbortError');
  }
  const activeClient = llmClient && abortSignal ? withAbortSignal(llmClient, () => abortSignal) : llmClient;
  onProgress?.(texts.queryPhaseSearching);

  const effectiveTopN = Math.max(1, Math.min(RETRIEVAL_BUDGET, pageRefs.length));

  // === Stage 1: lex match against title + aliases (NO summary) ===
  // One corpus table per query, shared by the lex scoring and the coverage
  // gate. Building it twice was the performance trap this layer has.
  //
  // Building it on every QUERY was the bigger one: 4.4 s per rebuild against
  // 21 ms to score from a prebuilt index on 2,864 pages. `termIndex` carries a
  // cache keyed on the wiki index file, so a session that reads the same index
  // builds once. A caller that omits it keeps the old behaviour.
  const { nameTierTerms, corpusTerms, fullTier } = buildSeedTermTables(pageRefs, termIndex);
  const lexHits = lexMatchByTitleAndAliases(query, pageRefs, {
    corpus: corpusTerms,
    pageTerms: nameTierTerms,
    ...(expandedTerms && expandedTerms.length > 0 ? { queryTerms: expandedTerms } : {}),
    ...(settings.legacyScorer ? { scorer: 'legacy' as const } : {}),
  });

  // The gate gets its OWN lexical pass over the un-expanded text. Reusing
  // `lexHits` would pair gate terms with the expansion's top hit, which is a
  // comparison between two different questions. One extra scoring pass from the
  // prebuilt name-tier tables, so this is a lookup and not a rebuild.
  const gateSource = gateQuery ?? query;
  const gateHits = gateSource === query
    ? lexHits
    : lexMatchByTitleAndAliases(gateSource, pageRefs, {
        corpus: corpusTerms,
        pageTerms: nameTierTerms,
        ...(settings.legacyScorer ? { scorer: 'legacy' as const } : {}),
      });
  const lexCount = gateHits.length;

  const tokens = tokenizeQuery(gateSource);
  const reliable = lexIsReliable(tokens);
  // The gate is a ratio now, not a score. `lexTopScore >= 5` was calibrated on
  // the title 3 / alias 2 weight table and its meaning left with that table —
  // measured, the LLM escalation gate fired 4 times where it must fire 0, and
  // 100 % of queries escalated on a real 174-page vault. Nothing reported it.
  // `nameTierCoverage` is the name tier's share of the query's total IDF: no
  // scale to drift against, and a matched rare term moves it more than a
  // matched stop word. See `term-index.ts`.
  const queryTerms = tokens.flatMap(t => segment(t));
  const topPageTerms = lexCount > 0
    ? buildPageTerms({ title: gateHits[0].page.title, aliases: gateHits[0].page.aliases, summary: '', text: '' })
    : null;
  const coverage = topPageTerms ? nameTierCoverage(queryTerms, topPageTerms, corpusTerms) : 0;
  console.debug(
    `[Stage 1] lex match: count=${lexCount} coverage=${coverage.toFixed(3)} ` +
    `threshold(coverage=${LEX_COVERAGE_MIN}, count=${LEX_MATCH_MIN_COUNT})`,
  );
  // Lex is "strong" — no LLM escalation — only when structural + reliable
  // BOTH pass. See select-seeds.ts history (Phase 5.5.0 escalation bug
  // fix) for the conjunction rationale.
  const lexStrong = coverage >= LEX_COVERAGE_MIN
    && lexCount >= LEX_MATCH_MIN_COUNT
    && reliable;
  const needsLLM = !lexStrong;

  // === Stage 1.5a: LLM generates 5-10 candidate keywords ===
  // Only when lex is weak AND we have an LLM client. The LLM extracts
  // concept names from the natural-language question, language-aware
  // (auto-detect, with English as universal fallback — see
  // query-keywords.ts for prompt design).
  let keywords: string[] = [];
  if (needsLLM && activeClient) {
    // The model sees the words the user wrote, not the expansion's. #855 r2.
    keywords = await generateQueryKeywords(llmQuery ?? query, activeClient, settings);
    console.debug(`[Stage 1.5a] generated ${keywords.length} keywords: ${JSON.stringify(keywords)}`);
  }

  // === Stage 1.5b: local substring scan with LLM-generated keywords ===
  // Scan ALL pageRefs (no slice cap) with the keywords. Each keyword
  // contributes +1 to a page's match score; pages with the most
  // keyword hits win. This is O(n) over ~2000 pages — milliseconds,
  // zero tokens. The previous design (slice 0..50 by wiki internal
  // order) silently dropped the relevant page (e.g. 对比学习 at
  // index line 1410, not in top 50).
  let keywordMatches: PageRef[] = [];
  if (keywords.length > 0) {
    keywordMatches = scanPageRefsByKeywords(pageRefs, keywords, {
      corpus: corpusTerms,
      pageTerms: nameTierTerms,
      ...(settings.legacyScorer ? { scorer: 'legacy' as const } : {}),
    });
    console.debug(
      `[Stage 1.5b] keyword scan: ${keywordMatches.length} matches ` +
      `(top: ${keywordMatches.slice(0, 3).map(p => p.path).join(', ')})`,
    );
  }

  // === Stage 1.5 (legacy path): LLM seed selector with candidate list ===
  // Kept for cases where keyword scan returns NOTHING but the LLM
  // could still disambiguate from a focused candidate set. The legacy
  // path's `selectSeedsWithLLM` reads (path, title, aliases) for up
  // to 50 candidates — when keyword scan returns hits, we feed those
  // as the focused candidate set.
  let llmSeeds: string[] = [];
  if (needsLLM && activeClient && keywords.length === 0) {
    // Only the legacy path runs when we have NO keywords (e.g. LLM
    // keyword generation failed). When keywords exist, the scan is
    // faster and more accurate.
    const lexTopForLLM = lexHits
      .slice(0, QUERY_SEED_LLM_MAX_CANDIDATES)
      .map(h => h.page);
    const candidates = lexTopForLLM.length > 0 ? lexTopForLLM : pageRefs;
    console.debug(`[Stage 1.5 legacy] LLM seed selector triggered (candidates=${candidates.length})`);
    // The model sees the words the user wrote, not the expansion's. #855 r2.
    llmSeeds = await selectSeedsWithLLM(llmQuery ?? query, candidates, activeClient, settings);
    console.debug(`[Stage 1.5 legacy] LLM returned ${llmSeeds.length} seeds`);
  }

  // === Decide chip + seeds ===
  let seeds: string[];
  let chip: string;
  let pureLLM = false;
  let llmAugmented = false;

  if (lexStrong) {
    // Stage 1 strong — no LLM call.
    seeds = lexHits.slice(0, LEX_FALLBACK_TOP_K).map(h => h.page.path);
    chip = 'Lex+PPR';
  } else if (keywordMatches.length > 0) {
    // Stage 1.5a→1.5b found wiki seeds via LLM-generated keywords.
    // Take top-LEX_FALLBACK_TOP_K by scan score.
    seeds = keywordMatches.slice(0, LEX_FALLBACK_TOP_K).map(p => p.path);
    chip = 'LLM+PPR';
    llmAugmented = true;
  } else if (llmSeeds.length > 0) {
    // Legacy Stage 1.5 (LLM seed selector) succeeded.
    seeds = llmSeeds;
    chip = 'LLM+PPR';
    llmAugmented = true;
  } else if (lexHits.length > 0) {
    // Lex had weak/non-strong hits, but LLM augmentation (keyword scan
    // + legacy selector) found nothing — use lex top-K as last-resort seeds.
    seeds = lexHits.slice(0, LEX_FALLBACK_TOP_K).map(h => h.page.path);
    chip = 'Lex++PPR';
  } else {
    // Stage FALLBACK: pure LLM KB (no wiki sources).
    seeds = [];
    chip = 'LLM+KB';
    pureLLM = true;
  }

  // === Stage 3: PPR expansion ===
  // Only runs when we have seeds. In pureLLM mode, skip PPR entirely —
  // we don't want random pageRefs[0] as a seed (the bug fixed in
  // Phase 5.5.0).
  const finalMatches = resolveStage3Matches({
    pureLLM, seeds, query, pageRefs, graph, settings, corpusTerms, nameTierTerms,
    fullTier, chip, effectiveTopN, expandedTerms, uncappedExpandedTerms,
  });

  const relevantPages = finalMatches.map(m => m.page.path);
  const pageNames = relevantPages.map(p => p.split('/').pop() || p).join(', ');
  const foundText = texts.queryPhaseFoundPages
    .replace('{count}', relevantPages.length.toString())
    .replace('{pages}', pageNames);
  onProgress?.(`${foundText} · ${chip}`);

  return { matches: finalMatches, armLabel: chip, llmAugmented, pureLLM };
}

/**
 * Stage 1.5b: scan all pageRefs' title + aliases with the LLM-generated
 * keywords. Returns pages sorted by match score (most keyword hits
 * first). Pure function — no IO, no LLM.
 *
 * Uses the same {@link scorePagesByNeedles} primitive as Stage 1 (lex):
 * substring match over LLM-generated concept names instead of
 * tokenized query words. This is what makes the 5-stage pipeline work
 * for queries like "什么叫对比学习？" where Stage 1 tokenization can't
 * bridge full-sentence phrasing to concept-name titles.
 */
function buildSeedTermTables(
  pageRefs: PageRef[],
  termIndex?: { cache: TermIndexCache; indexContent: string },
) {
  const nameTier = termIndex ? termIndex.cache.getNameTier(termIndex.indexContent, pageRefs) : null;
  const nameTierTerms = nameTier
    ? nameTier.pageTerms
    : pageRefs.map(p => buildPageTerms({
        title: p.title, aliases: p.aliases, summary: '', text: '',
      }));
  const corpusTerms = nameTier ? nameTier.corpus : buildCorpusTerms(nameTierTerms);
  const fullTier = termIndex ? termIndex.cache.getFull(termIndex.indexContent, pageRefs) : null;
  return { nameTierTerms, corpusTerms, fullTier };
}

function resolveStage3Matches(args: {
  pureLLM: boolean;
  seeds: string[];
  query: string;
  pageRefs: PageRef[];
  graph: Graph | null | undefined;
  settings: SeedSelectorSettings;
  corpusTerms: ReturnType<typeof buildCorpusTerms>;
  nameTierTerms: readonly ReturnType<typeof buildPageTerms>[];
  fullTier: ReturnType<TermIndexCache['getFull']> | null;
  chip: string;
  effectiveTopN: number;
  expandedTerms?: readonly (string | WeightedTerm)[];
  uncappedExpandedTerms?: readonly (string | WeightedTerm)[];
}): PageMatch[] {
  const { pureLLM, seeds, query, pageRefs, graph, settings, fullTier, effectiveTopN, expandedTerms, uncappedExpandedTerms } = args;
  if (pureLLM || seeds.length === 0) return [];
  const primaryMatches = pprCascade(query, pageRefs, {
    graph: graph ?? undefined,
    topN: effectiveTopN,
    seeds,
    // #855 fix 5. Carry the answer path's BM25F tables into the cascade so
    // its lexical channel stops falling back to the weight table. Sourced
    // from the same prebuilt cache Stage 1 reads, so this is not a second
    // build per query. Honor settings.legacyScorer (#1224).
    ...(fullTier && !settings.legacyScorer ? { tables: { terms: fullTier.pageTerms, corpus: fullTier.corpus } } : {}),
    ...(expandedTerms && expandedTerms.length > 0 ? { queryTerms: expandedTerms } : {}),
  });
  if (!uncappedExpandedTerms || uncappedExpandedTerms.length === 0 || effectiveTopN <= 1) {
    return primaryMatches;
  }
  return appendUncappedTail(primaryMatches, { ...args, uncappedExpandedTerms });
}

function appendUncappedTail(
  primaryMatches: PageMatch[],
  args: {
    query: string;
    pageRefs: PageRef[];
    graph: Graph | null | undefined;
    settings: SeedSelectorSettings;
    corpusTerms: ReturnType<typeof buildCorpusTerms>;
    nameTierTerms: readonly ReturnType<typeof buildPageTerms>[];
    fullTier: ReturnType<TermIndexCache['getFull']> | null;
    seeds: string[];
    chip: string;
    effectiveTopN: number;
    uncappedExpandedTerms: readonly (string | WeightedTerm)[];
  },
): PageMatch[] {
  const { query, pageRefs, graph, settings, corpusTerms, nameTierTerms, fullTier, seeds, chip, effectiveTopN, uncappedExpandedTerms } = args;
  // When the mass cap shrank expansion terms (#1255), keep the entire capped
  // top-10 head untouched (exact matches & rare words stay pinned) and fill
  // tail slots (10..19) with unseen pages from the uncapped expansion pass.
  // Reuses the same prebuilt tables and graph; zero extra LLM calls.
  const tailSeeds = chip === 'LLM+PPR'
    ? seeds
    : lexMatchByTitleAndAliases(query, pageRefs, {
        corpus: corpusTerms,
        pageTerms: nameTierTerms,
        queryTerms: uncappedExpandedTerms,
        ...(settings.legacyScorer ? { scorer: 'legacy' as const } : {}),
      }).slice(0, LEX_FALLBACK_TOP_K).map(h => h.page.path);
  if (tailSeeds.length === 0) return primaryMatches;
  const tailMatches = pprCascade(query, pageRefs, {
    graph: graph ?? undefined,
    topN: effectiveTopN,
    seeds: tailSeeds,
    ...(fullTier && !settings.legacyScorer ? { tables: { terms: fullTier.pageTerms, corpus: fullTier.corpus } } : {}),
    queryTerms: uncappedExpandedTerms,
  });
  const headCount = Math.min(10, Math.floor(effectiveTopN / 2));
  return unionHeadAndTail(primaryMatches, tailMatches, headCount, effectiveTopN);
}

function unionHeadAndTail(
  head: readonly PageMatch[],
  tail: readonly PageMatch[],
  headCount: number,
  total: number,
): PageMatch[] {
  const out: PageMatch[] = [];
  const seen = new Set<string>();
  const push = (m: PageMatch): void => {
    if (out.length >= total || seen.has(m.page.path)) return;
    seen.add(m.page.path);
    out.push(m);
  };
  for (let i = 0; i < Math.min(headCount, head.length); i += 1) push(head[i]);
  for (const m of tail) push(m);
  for (let i = headCount; i < head.length; i += 1) push(head[i]);
  return out;
}

function scanPageRefsByKeywords(
  pageRefs: PageRef[],
  keywords: string[],
  options: { corpus?: ReturnType<typeof buildCorpusTerms>; pageTerms?: readonly ReturnType<typeof buildPageTerms>[]; scorer?: 'bm25f' | 'legacy' } = {},
): PageRef[] {
  const keywordsLower = keywords.map(k => k.toLowerCase());
  return scorePagesByNeedles(pageRefs, keywordsLower, options).map(s => s.page);
}
