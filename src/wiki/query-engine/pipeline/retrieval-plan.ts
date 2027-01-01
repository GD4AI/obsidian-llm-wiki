// retrieval-plan.ts — the one composition that turns a user message into the
// query the retrieval scores.
//
// WHY THIS FILE EXISTS
//
// Six times in one cycle a measurement described code the product does not run.
// `summary` was mapped two ways. The conversation-history evaluation built a
// different question. #843's cost model counted the scorer and not the build.
// The expansion A/B fed the expansion segmented terms while production fed it
// an uncut Chinese run, so the expansion returned its input verbatim and every
// number on it was void. A lexical A/B passed a third argument to a
// two-parameter function and compared two identical call paths. A fusion A/B
// compared against a score the tool invented.
//
// Five of those six were the same defect: the TOOL reimplemented a composition
// the PRODUCT owns, and nothing detected the drift. A test that calls the
// pieces cannot see it, because the pieces are fine — the wiring between them
// is what differs.
//
// The fix is structural. The composition lives here once. `QueryView` calls it.
// Every tool calls it. There is no second copy to drift, so the failure mode has
// nothing left to attach to.
//
// What this deliberately does NOT own: the gate's threshold, the fusion, the
// assembly budget, the seeds. Those belong to `selectPprSeeds`, and a tool that
// wants to measure one of them passes `expandedQuery: false` and gets the
// un-expanded query through the same pipeline rather than a private copy.

import {
  prepareRetrievalInputs,
  retrievalQueryTerms,
  DEFAULT_HISTORY_WEIGHT,
  FOLLOWUP_HISTORY_WEIGHT,
} from '../../../core/retrieval-query';
import {
  twoStageExpandWithUncapped,
  ExpansionTermsCache,
  DEFAULT_EXPANSION,
  DEFAULT_EXPANSION_WEIGHT,
  FOLLOWUP_EXPANSION_WEIGHT,
  SINGLE_QUERY_EXPANSION_WEIGHT,
  isContentlessFollowup,
  type ExpansionOptions,
} from '../../../core/query-expansion';
import type { PageRef } from '../../../core/ppr-cascade';
import type { TermIndexCache } from '../../../core/term-index-cache';
import type { WeightedTerm } from '../../../core/term-index';

/** The slice of a page the expansion's page model scores. */
export interface ExpansionPageView {
  key: string;
  title: string;
  /**
   * The first 200 characters of the BODY. This models the expansion-cache
   * fallback only: `QueryView` supplies `termIndexCache`, whose page table uses
   * the real summary from the index and the page aliases (#1264).
   *
   * This exact mapping was the disagreement once: the tool measured with
   * `body.slice(0, 200)` while production used `r.aliases[0] ?? ''`, which is
   * empty on most pages. Same function, two inputs, opposite conclusions. It is
   * a named function now so it has one definition.
   */
  summary: string;
  text: string;
}

/** How the pages look to the expansion's scorer. Pure, so it is testable. */
export function toExpansionPages(refs: readonly PageRef[]): ExpansionPageView[] {
  return refs.map(r => ({
    key: r.path,
    title: r.title,
    summary: (r.text ?? '').slice(0, 200),
    text: r.text ?? '',
  }));
}

export interface RetrievalPlanInput {
  /** What the user typed this turn. */
  current: string;
  history: ReadonlyArray<{ role: string; content: string }>;
  historyRounds: number;
  /** Page refs WITH bodies — `withBodies` output, the same array `selectPprSeeds` gets. */
  retrievalRefs: readonly PageRef[];
  /** The wiki index file's content. Part of the expansion cache's key. */
  indexContent: string;
  expansionCache: ExpansionTermsCache;
  /**
   * Optional shared term cache (#1227). When supplied, `planRetrieval` reuses
   * its `PageTerms[]` and `CorpusTerms` table instead of running a second
   * `buildPageTerms` pass inside `expansionCache`.
   */
  termIndexCache?: TermIndexCache;
  /**
   * Skip the Rocchio expansion. A tool measuring the expansion itself sets this
   * and gets the un-expanded query through the SAME pipeline, so the baseline
   * arm is the product minus one step rather than a parallel implementation.
   */
  expand?: boolean;
  opts?: ExpansionOptions;
  /**
   * Explicit weight for the history's words against the question's. When
   * omitted, `planRetrieval` uses `DEFAULT_HISTORY_WEIGHT` (0.45) on anchored
   * questions and promotes history to `FOLLOWUP_HISTORY_WEIGHT` (1.0) on
   * contentless follow-ups (#1246).
   */
  historyWeight?: number;
}

export interface RetrievalPlan {
  /** History + question. What the scorer and the walk read before expansion. */
  retrievalQuery: string;
  /** History + question + the expansion's words, joined for logs and string APIs. */
  expandedQuery: string;
  /**
   * The same expanded query as WEIGHTED terms (#1228). Pass this to the
   * scorers. `expandedQuery` is for logs and callers that still need a string;
   * joining and re-tokenizing loses the history weight and one-character terms.
   */
  expandedTerms: WeightedTerm[];
  /**
   * Uncapped expanded terms populated ONLY when `capExpansionMass` scaled the
   * expansion down (#1255). Passed to `selectPprSeeds` so tail slots (10..19)
   * can recover linked pages without perturbing the mass-capped top-10 head.
   */
  uncappedExpandedTerms?: WeightedTerm[];
  /** The question as typed. What the LLM stages read. */
  llmQuery: string;
  /** History + question, un-expanded. What the escalation gate reads. */
  gateQuery: string;
  /** Segmented terms of `expandedQuery` — what the matched-paragraph matcher uses. */
  matchTerms: string[];
  /** How many words the expansion added. Zero means it is a no-op on this query. */
  addedTerms: number;
}

export function planRetrieval(input: RetrievalPlanInput): RetrievalPlan {
  if (input.expand === false) {
    const { retrievalQuery, expansionTerms, llmQuery, gateQuery } = prepareRetrievalInputs(
      input.current,
      input.history,
      input.historyRounds,
      input.historyWeight,
    );
    const matchTerms = retrievalQueryTerms(retrievalQuery);
    return {
      retrievalQuery,
      expandedQuery: retrievalQuery,
      expandedTerms: expansionTerms,
      llmQuery,
      gateQuery,
      matchTerms,
      addedTerms: 0,
    };
  }

  const pages = toExpansionPages(input.retrievalRefs);
  const aliasLists = input.history.length > 0 && input.historyRounds > 0 && input.historyWeight === undefined
    ? input.retrievalRefs.map(r => r.aliases ?? [])
    : undefined;
  const { terms, corpus, index, nameTerms } = input.termIndexCache
    ? (() => {
        const shared = input.termIndexCache.getFullWithIndex(input.indexContent, input.retrievalRefs);
        return {
          terms: shared.pageTerms,
          corpus: shared.corpus,
          index: shared.index,
          nameTerms: shared.nameTerms,
        };
      })()
    : input.expansionCache.get(input.indexContent, pages, aliasLists);

  // Extract the active prior user turns using the same window as
  // `buildWeightedRetrievalQuery` so follow-up detection and weighting agree.
  const userTurns: string[] = [];
  if (input.historyRounds > 0 && input.history.length > 0) {
    for (const m of input.history) {
      if (m.role !== 'user') continue;
      const t = (m.content ?? '').trim();
      if (t) userTurns.push(t);
    }
  }
  const recentTurns = userTurns.slice(-Math.max(0, input.historyRounds));

  let effectiveHistoryWeight: number;
  let expansionWeight: number;
  if (recentTurns.length === 0) {
    effectiveHistoryWeight = input.historyWeight ?? DEFAULT_HISTORY_WEIGHT;
    expansionWeight = SINGLE_QUERY_EXPANSION_WEIGHT;
  } else if (input.historyWeight !== undefined) {
    effectiveHistoryWeight = input.historyWeight;
    expansionWeight = DEFAULT_EXPANSION_WEIGHT;
  } else if (isContentlessFollowup(input.current, recentTurns, nameTerms, corpus)) {
    effectiveHistoryWeight = FOLLOWUP_HISTORY_WEIGHT;
    expansionWeight = FOLLOWUP_EXPANSION_WEIGHT;
  } else {
    effectiveHistoryWeight = DEFAULT_HISTORY_WEIGHT;
    expansionWeight = DEFAULT_EXPANSION_WEIGHT;
  }

  const { retrievalQuery, expansionTerms, llmQuery, gateQuery } = prepareRetrievalInputs(
    input.current,
    input.history,
    input.historyRounds,
    effectiveHistoryWeight,
  );
  const expandedRes = twoStageExpandWithUncapped(
    // Segmented and weighted. `tokenizeQuery` keeps a Chinese run as one token
    // and `bm25fScore` looks terms up in a table built by `segment`, so an
    // uncut run matches nothing — the expansion returned its input verbatim on
    // exactly the Chinese vaults it was measured on.
    expansionTerms,
    pages,
    corpus,
    input.opts ?? DEFAULT_EXPANSION,
    terms,
    index,
    undefined,
    expansionWeight,
  );
  const expanded = expandedRes.capped;
  const expandedQuery = expanded.map(t => t.term).join(' ');

  return {
    retrievalQuery,
    expandedQuery,
    expandedTerms: expanded,
    ...(expandedRes.wasCapped ? { uncappedExpandedTerms: expandedRes.uncapped } : {}),
    llmQuery,
    gateQuery,
    matchTerms: retrievalQueryTerms(expandedQuery),
    addedTerms: expanded.length - expansionTerms.length,
  };
}
