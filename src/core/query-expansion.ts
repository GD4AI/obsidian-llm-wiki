// query-expansion.ts — two-stage Rocchio relevance feedback (Issue #729).
//
// Query-side only. The corpus is not rewritten, no page is created, and no
// external knowledge enters: every word added comes from the user's own notes.
//
// Rocchio (1971) says a ranking's neighbourhood already knows the topic's
// vocabulary. Read its distinctive words and put them in the query. One shot
// does that and stops. This does it twice, with a re-rank between.
//
// Why twice. The first neighbourhood is the topic's rim — the pages the query's
// own words already reached. Their vocabulary adds breadth and, on a query
// whose words and the answer's words are disjoint, mostly noise: measured on
// test8's strict layer, one shot is -0.040 r@10 against baseline. The re-rank
// pulls the query onto the topic; the second neighbourhood is then the topic's
// interior, and those words are the ones that bridge the gap. Two shots are
// +0.048 r@10 on average and positive in all four cells measured.
//
// The cost is two extra lexical rankings per query. Measured 2026-10-15 on
// 2,000 pages that is well under a millisecond each; the graph walk it feeds
// is orders of magnitude more expensive.

import { segment, buildPageTerms, buildCorpusTerms, buildInvertedIndex, bm25fScore, wordGrams, FIELD_ORDER, DEFAULT_FIELD_WEIGHTS, type PageTerms, type CorpusTerms, type InvertedIndex, type WeightedTerm } from './term-index';
import { contentSignature } from './term-index-cache';

/** The bare string of a query term, weighted or not. The inverted index, the
 *  pre-filter and the "already said" set all count occurrences, not weights. */
const termText = (t: string | WeightedTerm): string => (typeof t === 'string' ? t : t.term);

/** Normalize a plain string to weight 1 so callers that pass strings keep
 *  the same scoring behaviour as a weighted caller. */
const asWeightedTerm = (t: string | WeightedTerm): WeightedTerm =>
  (typeof t === 'string' ? { term: t, weight: 1 } : t);

export interface ExpansionPage {
  key: string;
  title: string;
  summary: string;
  text: string;
}

export interface ExpansionOptions {
  /** Neighbourhood size for the first pass. 5 is the measured optimum. */
  k1: number;
  /** Words taken from the first neighbourhood. 10 is the measured optimum. */
  m1: number;
  /** Neighbourhood size for the second pass. */
  k2: number;
  /** Words taken from the second neighbourhood. */
  m2: number;
}

/** The measured optimum on both vaults (2026-10-15 sweep, 8 settings). */
export const DEFAULT_EXPANSION: ExpansionOptions = { k1: 5, m1: 10, k2: 5, m2: 10 };

/**
 * Default weight for synthetic Rocchio expansion terms when conversation history
 * is present and the current question names a topic (#1246).
 */
export const DEFAULT_EXPANSION_WEIGHT = 0.6;

/**
 * Maximum total weight of synthetic Rocchio expansion terms relative to the
 * original query's total weight (#1255).
 *
 * Without this cap, a short query (e.g. a single title or rare body word)
 * receives up to 20 expansion terms at full per-term weight, drowning out the
 * user's own words. Long queries (such as bridge summaries) carry high original
 * mass and keep their expansion terms near full per-term weight.
 */
export const DEFAULT_EXPANSION_MASS_RATIO = 0.5;

function capExpansionMass(
  original: readonly WeightedTerm[],
  added: readonly WeightedTerm[],
  massRatio: number,
): { terms: WeightedTerm[]; wasCapped: boolean } {
  if (added.length === 0 || !Number.isFinite(massRatio) || massRatio < 0) {
    return { terms: [...added], wasCapped: false };
  }
  const origMass = original.reduce((s, t) => s + t.weight, 0);
  const expMass = added.reduce((s, t) => s + t.weight, 0);
  const cap = origMass * massRatio;
  if (expMass <= cap || expMass === 0) return { terms: [...added], wasCapped: false };
  const scale = cap / expMass;
  return {
    terms: added.map(t => ({ term: t.term, weight: t.weight * scale })),
    wasCapped: true,
  };
}

/**
 * Expansion weight on contentless follow-ups ("why is that", "为什么会这样？"),
 * strictly below `FOLLOWUP_HISTORY_WEIGHT` (1.0) so inferred words cannot drown
 * out the active topic (#1246).
 */
export const FOLLOWUP_EXPANSION_WEIGHT = 0.3;

/**
 * Expansion weight when there is no conversation history. Matches `main`'s
 * single-question behaviour so linked-page recall does not regress (#1246).
 */
export const SINGLE_QUERY_EXPANSION_WEIGHT = 1.0;

/**
 * Ratio threshold comparing the current question's strongest title/alias IDF
 * against the prior user turns'. Below this value, the question carries no
 * comparable topic anchor and is treated as a contentless follow-up (#1246).
 */
export const FOLLOWUP_NAME_IDF_RATIO = 0.5;

function maxNameTermIdf(text: string, nameTerms: ReadonlySet<string>, corpus: CorpusTerms): number {
  let maxIdf = 0;
  for (const term of segment(text)) {
    if (!nameTerms.has(term)) continue;
    const df = corpus.docFreq.get(term) ?? 0;
    if (df === 0) continue;
    const idf = Math.log((corpus.docCount - df + 0.5) / (df + 0.5) + 1);
    if (idf > maxIdf) maxIdf = idf;
  }
  return maxIdf;
}

/**
 * True when `current` lacks a title/alias term comparable in IDF to the recent
 * user turns (`maxNameIdf(current) < ratio * maxNameIdf(history)`).
 * Language-agnostic: ignores high-DF prose words like "is", "that", "什么".
 */
export function isContentlessFollowup(
  current: string,
  userTurns: readonly string[],
  nameTerms: ReadonlySet<string>,
  corpus: CorpusTerms,
  ratioThreshold: number = FOLLOWUP_NAME_IDF_RATIO,
): boolean {
  if (userTurns.length === 0 || nameTerms.size === 0) return false;
  const histIdf = maxNameTermIdf(userTurns.join(' '), nameTerms, corpus);
  if (histIdf <= 0) return false;
  const curIdf = maxNameTermIdf(current, nameTerms, corpus);
  return curIdf < ratioThreshold * histIdf;
}

export interface TwoStageExpandResult {
  /** Mass-capped expanded terms (preserves exact-match & rare-word head). */
  capped: WeightedTerm[];
  /** Uncapped expanded terms (preserves full linked-page tail recall). */
  uncapped: WeightedTerm[];
  /** True only when `capExpansionMass` actually scaled expansion terms down. */
  wasCapped: boolean;
}

/**
 * Same as {@link twoStageExpand}, also returning the uncapped expansion terms
 * when the mass cap engaged so retrieval can fill tail slots from the uncapped
 * channel without hurting exact-match or rare-word top-10 precision (#1255).
 */
export function twoStageExpandWithUncapped(
  queryTerms: readonly (string | WeightedTerm)[],
  pages: readonly ExpansionPage[],
  corpus: CorpusTerms,
  opts: ExpansionOptions = DEFAULT_EXPANSION,
  /**
   * Terms built once per index file and reused across queries. #855 review
   * point 4: `buildPageTerms` over every page with a body is the 4.4 s per
   * query that #843 measured and removed. A caller that rebuilds them here
   * on every keystroke reintroduces that cost.
   */
  prebuilt?: readonly PageTerms[],
  /**
   * Inverted index over `pts`. When given, the scorer visits only pages that
   * contain at least one query term — a page that contains none contributes
   * zero — and the ranking is identical. Without one, every page is visited.
   */
  index?: InvertedIndex,
  /**
   * Optional cheap pre-filter budget. When set and > 0, keeps only the top `n`
   * pages by raw query-term hit count before full BM25F scoring.
   */
  prefilterN?: number,
  expansionWeight: number = DEFAULT_EXPANSION_WEIGHT,
  massRatio: number = DEFAULT_EXPANSION_MASS_RATIO,
): TwoStageExpandResult {
  if (queryTerms.length === 0 || pages.length === 0) {
    const base = queryTerms.map(asWeightedTerm);
    return { capped: base, uncapped: base, wasCapped: false };
  }
  const pts: PageTerms[] = prebuilt ? [...prebuilt] : buildExpansionTerms(pages);
  const original = queryTerms.map(asWeightedTerm);

  const firstAdded: WeightedTerm[] = distinctive(pages, scoredIndices(queryTerms, pts, corpus, opts.k1, index, prefilterN), queryTerms, opts.m1, pts, corpus.docFreq)
    .map(term => ({ term, weight: expansionWeight }));
  const first: WeightedTerm[] = [...original, ...firstAdded];
  if (opts.k2 <= 0 || opts.m2 <= 0) {
    const res = capExpansionMass(original, firstAdded, massRatio);
    return { capped: [...original, ...res.terms], uncapped: first, wasCapped: res.wasCapped };
  }

  const reranked = scoredIndices(first, pts, corpus, opts.k2, index, prefilterN);
  const secondAdded: WeightedTerm[] = distinctive(pages, reranked, first, opts.m2, pts, corpus.docFreq)
    .map(term => ({ term, weight: expansionWeight }));
  const allAdded = [...firstAdded, ...secondAdded];
  const res = capExpansionMass(original, allAdded, massRatio);
  return {
    capped: [...original, ...res.terms],
    uncapped: [...original, ...allAdded],
    wasCapped: res.wasCapped,
  };
}

/**
 * Expand `queryTerms` with the distinctive words of its own neighbourhood,
 * twice. The original terms stay first and in order, so a caller that treats
 * the head of the list as the user's intent still reads the user's intent.
 *
 * Returns the input unchanged when there is no neighbourhood to read — an
 * empty corpus or a query matching nothing. A `k2` of 0 gives a one-shot call.
 *
 * The result is a WEIGHTED term list. A caller that joins it into a string and
 * re-tokenizes loses the history weight and any one-character term; pass the
 * list straight to the BM25F scorer instead (#1228).
 */
export function twoStageExpand(
  queryTerms: readonly (string | WeightedTerm)[],
  pages: readonly ExpansionPage[],
  corpus: CorpusTerms,
  opts: ExpansionOptions = DEFAULT_EXPANSION,
  prebuilt?: readonly PageTerms[],
  index?: InvertedIndex,
  prefilterN?: number,
  expansionWeight: number = DEFAULT_EXPANSION_WEIGHT,
  massRatio: number = DEFAULT_EXPANSION_MASS_RATIO,
): WeightedTerm[] {
  return twoStageExpandWithUncapped(
    queryTerms,
    pages,
    corpus,
    opts,
    prebuilt,
    index,
    prefilterN,
    expansionWeight,
    massRatio,
  ).capped;
}

/**
 * Build the per-page term tables `twoStageExpand` scores against. Cache the
 * result keyed on the index file: the terms change only when the pages change,
 * and rebuilding them per query is the cost #855 review point 4 is about.
 */
export function buildExpansionTerms(pages: readonly ExpansionPage[]): PageTerms[] {
  return pages.map(p => buildPageTerms({
    title: p.title,
    aliases: [],
    summary: p.summary,
    text: p.text,
  }));
}

/**
 * Per-session cache of the expansion tables.
 *
 * The key signs the bodies as well as the index file, and its comment used to
 * claim it was "keyed on the same signature the term-index cache uses" while
 * signing only the index. @DocTpoint's second review (#855) named the gap: a
 * prose edit leaves `index.md` untouched — it happens on every prose edit — so
 * the expansion tables stayed stale for the rest of the session while the
 * name-tier tables beside them were rebuilt correctly. `contentSignature` is
 * the same function `TermIndexCache` uses, so the two cannot drift again.
 *
 * #855 review point 4: `buildPageTerms` over every page with a body is 4.4 s
 * per query on 2,864 pages. #843 removed that cost from the seed scorer. The
 * expansion must not reintroduce it.
 */
export class ExpansionTermsCache {
  private key = '';
  private terms: PageTerms[] = [];
  private corpus: CorpusTerms | null = null;
  private index: InvertedIndex | null = null;
  private nameTerms: Set<string> = new Set();
  private aliasKey = '';
  private aliasTerms: Set<string> = new Set();
  private _buildCount = 0;

  /**
   * Build once per key. A repeat call with the same key returns the cached
   * tables.
   *
   * @param key the caller's own cache key. The bodies are signed on top of it,
   * so a caller that passes the index content cannot serve stale tables.
   * @param aliasLists optional per-page aliases used only to enrich `nameTerms`
   * for contentless follow-up detection (#1246). Does not alter `terms`/`corpus`.
   */
  get(
    key: string,
    pages: readonly ExpansionPage[],
    aliasLists?: ReadonlyArray<readonly string[]>,
  ): { terms: PageTerms[]; corpus: CorpusTerms; index: InvertedIndex; nameTerms: ReadonlySet<string> } {
    const signed = `${key}:${contentSignature(key, pages)}`;
    if (this.key !== signed || this.terms.length === 0) {
      this.terms = buildExpansionTerms(pages);
      this.corpus = buildCorpusTerms(this.terms);
      this.index = buildInvertedIndex(this.terms);
      const nt = new Set<string>();
      for (const pt of this.terms) {
        for (const t of pt.fields.title.tf.keys()) nt.add(t);
      }
      this.nameTerms = nt;
      this.aliasKey = '';
      this.aliasTerms = nt;
      this.key = signed;
      this._buildCount += 1;
    }
    if (aliasLists && aliasLists.length > 0) {
      const nextAliasKey = aliasLists.map(list => list.join('\u0000')).join('\u0001');
      if (nextAliasKey !== this.aliasKey) {
        const merged = new Set<string>(this.nameTerms);
        for (const list of aliasLists) {
          for (const alias of list) {
            for (const t of segment(alias)) merged.add(t);
          }
        }
        this.aliasTerms = merged;
        this.aliasKey = nextAliasKey;
      }
    }
    return {
      terms: this.terms,
      corpus: this.corpus as CorpusTerms,
      index: this.index as InvertedIndex,
      nameTerms: aliasLists ? this.aliasTerms : this.nameTerms,
    };
  }

  /** Exposed for tests that want to prove a rebuild happened. */
  get buildCount(): number {
    return this._buildCount;
  }
}

/**
 * NOTE: `expandQueryForRetrieval` used to live here and called itself "the
 * one-call entry point". It was removed rather than fixed.
 *
 * It had two problems. It was dead — zero production callers, and its own tests
 * were its only consumer. And it called `tokenizeQuery(query)` and handed the
 * result straight to `twoStageExpand`, which is the exact defect that voided
 * every expansion number this project had: `tokenizeQuery` keeps a Chinese run
 * as one token, the scorer's tables are keyed by `segment`, so the expansion
 * returned its input verbatim on a Chinese query.
 *
 * A second entry point is a second thing to drift. The real one-call entry point
 * is `planRetrieval` in `wiki/query-engine/pipeline/retrieval-plan.ts`, which
 * every tool and `QueryView` share, and which segments.
 */

/** Indices whose score is above zero, in rank order. A page that scores zero
 *  shares no term with the query, so its vocabulary is not this query's
 *  vocabulary and reading it would add noise. */
function scoredIndices(terms: readonly (string | WeightedTerm)[], pts: PageTerms[], corpus: CorpusTerms, k: number, index?: InvertedIndex, prefilterN?: number): number[] {
  // The inverted index and the pre-filter count TERM OCCURRENCES, so they read
  // the bare strings. Only `bm25fScore` understands a weight.
  const plain = terms.map(termText);
  const candidates = prefilterN && prefilterN > 0
    ? prefilterIndices(plain, pts, prefilterN)
    : candidateIndices(plain, pts.length, index);
  return candidates
    .map(j => ({ j, score: bm25fScore(terms, pts[j], corpus, DEFAULT_FIELD_WEIGHTS) }))
    .filter(e => e.score > 0)
    .sort((a, b) => (b.score - a.score) || (a.j < b.j ? -1 : 1))
    .slice(0, k)
    .map(e => e.j);
}

/**
 * The cheap pre-filter: keep the top `n` pages by how many query terms they
 * carry. No IDF, no field weights, no length normalisation — just a count.
 *
 * Returns every page when `n <= 0` or `n >= pages.length`, so a caller that
 * passes no budget gets the full scan. A page that matches nothing is dropped
 * rather than filling the budget with pages that would score zero.
 */
export function prefilterIndices(terms: readonly string[], pts: readonly PageTerms[], n: number): number[] {
  if (n <= 0 || n >= pts.length) return Array.from({ length: pts.length }, (_, i) => i);
  const counts: Array<{ j: number; count: number }> = [];
  for (let j = 0; j < pts.length; j += 1) {
    let count = 0;
    for (const t of terms) {
      if (ptHasTerm(pts[j], t)) count += 1;
    }
    if (count > 0) counts.push({ j, count });
  }
  counts.sort((a, b) => (b.count - a.count) || (a.j < b.j ? -1 : 1));
  return counts.slice(0, n).map(e => e.j);
}

function ptHasTerm(pt: PageTerms, term: string): boolean {
  for (const field of FIELD_ORDER) {
    if (pt.fields[field].tf.has(term)) return true;
  }
  return false;
}

/**
 * The page indices worth scoring. With an index, the union of the pages that
 * contain at least one query term. Without one, every page.
 */
function candidateIndices(terms: readonly string[], pageCount: number, index?: InvertedIndex): number[] {
  if (!index) return Array.from({ length: pageCount }, (_, i) => i);
  const out = new Set<number>();
  for (const t of terms) {
    const direct = index.termToPages.get(t);
    if (direct) for (const p of direct) out.add(p);
    // The scorer falls back to character trigrams for a term the corpus has
    // never seen (`bm25fScore`'s `df === 0` branch). The candidate set must
    // follow the same rule or a page the scorer would match through its grams
    // is skipped and the ranking changes. `wordGrams` is the scorer's own
    // function, so the two cannot drift.
    if (!direct || direct.length === 0) {
      for (const g of wordGrams(t)) {
        const pages = index.termToPages.get(g);
        if (pages) for (const p of pages) out.add(p);
      }
    }
  }
  return [...out].sort((a, b) => a - b);
}

/**
 * The words these pages carry that the query does not say, ordered by how
 * rare they are across the corpus. Rarity is the whole filter: a word every
 * page uses tells us nothing about which page this query wants, and a word
 * only the neighbourhood uses is the topic's own vocabulary.
 */
function distinctive(
  pages: readonly ExpansionPage[],
  indices: readonly number[],
  queryTerms: readonly (string | WeightedTerm)[],
  topM: number,
  /** The per-page term tables. When given, the function reads the segmented
   *  terms from them instead of re-segmenting every page — that was 2,148
   *  `segment()` calls per query on a 358-page corpus. */
  pts?: readonly PageTerms[],
  /** The corpus's own document-frequency table. Preferred over rebuilding it. */
  corpusDocFreq?: ReadonlyMap<string, number>,
): string[] {
  if (topM <= 0 || indices.length === 0) return [];
  const said = new Set(queryTerms.map(termText));
  // Words of one page, deduplicated. With `pts` this is the keys of the four
  // field tf maps; without it, the page is segmented on the spot (the old
  // behaviour, kept for callers that have no tables).
  const wordsOf = (j: number): Set<string> => {
    if (pts && pts[j]) {
      const out = new Set<string>();
      for (const field of FIELD_ORDER) {
        for (const w of pts[j].fields[field].tf.keys()) out.add(w);
      }
      return out;
    }
    const p = pages[j];
    return new Set([...segment(p.title), ...segment(p.summary), ...segment(p.text)]);
  };
  // The corpus already carries `docFreq`. Rebuilding it here by iterating
  // every page's words is O(pages x words) per call, twice per query — the
  // reviewer's measurement on 2,864 pages put this step at 3.3 s of the 3.4 s
  // `twoStageExpand` was taking. Reading the table is O(1).
  const df: ReadonlyMap<string, number> = corpusDocFreq ?? (() => {
    const m = new Map<string, number>();
    for (let j = 0; j < pages.length; j += 1) {
      for (const w of wordsOf(j)) m.set(w, (m.get(w) ?? 0) + 1);
    }
    return m;
  })();
  const N = pages.length || 1;
  const scores = new Map<string, number>();
  for (const j of indices) {
    if (!pages[j]) continue;
    const words = wordsOf(j);
    for (const w of words) {
      if (said.has(w)) continue;
      const termDf = df.get(w) ?? 0;
      // #1228: suppress hapax legomena (typos/unique URLs) on non-tiny corpora.
      if (N >= 10 && termDf < 2) continue;
      const idf = Math.log(N / (termDf + 1));
      if (idf <= 0) continue;
      scores.set(w, (scores.get(w) ?? 0) + idf);
    }
  }
  return [...scores.entries()]
    .sort((a, b) => (b[1] - a[1]) || (a[0] < b[0] ? -1 : 1))
    .slice(0, topM)
    .map(([w]) => w);
}
