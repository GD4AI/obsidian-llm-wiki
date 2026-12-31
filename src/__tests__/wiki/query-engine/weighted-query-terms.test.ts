// #1228 — the production plan must carry the weighted terms, and the seed
// selection must score them. A string-only round trip loses the history
// weight and drops one-character terms.

import { describe, expect, it } from 'vitest';
import { planRetrieval } from '../../../wiki/query-engine/pipeline/retrieval-plan';
import { ExpansionTermsCache, DEFAULT_EXPANSION } from '../../../core/query-expansion';
import { prepareRetrievalInputs } from '../../../core/retrieval-query';
import { TermIndexCache } from '../../../core/term-index-cache';
import { selectPprSeeds } from '../../../wiki/query-engine/pipeline/select-seeds';
import type { WeightedTerm } from '../../../core/term-index';
import type { PageRef } from '../../../core/ppr-cascade';
import type { Graph } from '../../../core/build-graph';
import { pagesWithDistinctVocabularies } from '../../__support__/expansion-fixtures';

const TEXTS = {
  queryPhaseSearching: 'Searching...',
  queryPhaseFoundPages: 'Found {count}: {pages}',
};

function graphOf(paths: string[]): Graph {
  return { nodes: paths, edges: new Map(paths.map(p => [p, [] as string[]])) };
}

describe('RetrievalPlan carries the weighted expanded terms', () => {
  const refs: PageRef[] = pagesWithDistinctVocabularies.map(p => ({
    path: p.key, title: p.title, aliases: [], summary: p.summary, text: p.text,
  }));

  it('caps single-question expansion total mass at 0.5x original mass (#1246, #1255)', () => {
    const plan = planRetrieval({
      current: 'alpha-one',
      history: [],
      historyRounds: 5,
      retrievalRefs: refs,
      indexContent: 'fixture-index-single',
      expansionCache: new ExpansionTermsCache(),
      opts: DEFAULT_EXPANSION,
    });
    expect(plan.addedTerms).toBeGreaterThan(0);
    const orig = plan.expandedTerms.slice(0, plan.expandedTerms.length - plan.addedTerms);
    const added = plan.expandedTerms.slice(plan.expandedTerms.length - plan.addedTerms);
    const origMass = orig.reduce((s, t) => s + t.weight, 0);
    const addedMass = added.reduce((s, t) => s + t.weight, 0);
    expect(added.every(t => t.weight > 0 && t.weight <= 1.0)).toBe(true);
    expect(addedMass).toBeLessThanOrEqual(origMass * 0.5 + 1e-9);
  });

  it('keeps the history weight (0.45) and caps expansion mass on anchored multi-turn queries', () => {
    const history = [{ role: 'user', content: 'omega' }];
    const inputs = prepareRetrievalInputs('alpha-one', history, 5);
    const plan = planRetrieval({
      current: 'alpha-one',
      history,
      historyRounds: 5,
      retrievalRefs: refs,
      indexContent: 'fixture-index',
      expansionCache: new ExpansionTermsCache(),
      opts: DEFAULT_EXPANSION,
    });

    const orig = plan.expandedTerms.slice(0, inputs.expansionTerms.length);
    const added = plan.expandedTerms.slice(inputs.expansionTerms.length);
    const origMass = orig.reduce((s, t) => s + t.weight, 0);
    const addedMass = added.reduce((s, t) => s + t.weight, 0);
    expect(orig).toEqual(inputs.expansionTerms);
    expect(plan.expandedTerms.map(t => t.term).join(' ')).toBe(plan.expandedQuery);
    expect(plan.expandedTerms.length).toBe(inputs.expansionTerms.length + plan.addedTerms);
    expect(plan.expandedTerms.some(t => t.weight === 0.45)).toBe(true);
    expect(added.every(t => t.weight > 0 && t.weight <= 0.6)).toBe(true);
    expect(addedMass).toBeLessThanOrEqual(origMass * 0.5 + 1e-9);
  });

  it('keeps a page with a unique rare body word ranked #1 despite noisy common-word expansion (#1255)', async () => {
    const noiseWords = Array.from({ length: 12 }, (_, i) => `distractorterm${i}`).join(' ');
    const pages: PageRef[] = [
      { path: 'target', title: 'Overview Note', aliases: [], summary: '', text: `what is this rareneedle ${noiseWords}` },
      ...Array.from({ length: 6 }, (_, i) => ({
        path: `noise-${i}`,
        title: `Topic ${i}`,
        aliases: [],
        summary: '',
        text: `what is this ${noiseWords}`,
      })),
    ];
    const plan = planRetrieval({
      current: 'What is rareneedle?',
      history: [],
      historyRounds: 0,
      retrievalRefs: pages,
      indexContent: 'rare-1255-idx',
      expansionCache: new ExpansionTermsCache(),
      opts: DEFAULT_EXPANSION,
    });
    const res = await selectPprSeeds(
      plan.expandedQuery, pages, graphOf(pages.map(p => p.path)),
      undefined, { model: 'm' }, TEXTS, undefined,
      { cache: new TermIndexCache(), indexContent: 'rare-1255-idx' },
      plan.llmQuery, plan.gateQuery, undefined, plan.expandedTerms,
    );
    expect(res.matches.map(m => m.page.path)).toContain('target');
    expect(res.matches[0].page.path).toBe('target');
  });

  it('ranks the topic above a page that only matches expansion words', async () => {
    const pages: PageRef[] = [
      { path: 'topic', title: 'alpha', aliases: [], summary: '', text: 'alpha mechanism detail' },
      { path: 'drift', title: 'mechanism detail', aliases: [], summary: '', text: 'unrelated words' },
      ...['one', 'two', 'three', 'four', 'five', 'six'].map(n => ({ path: n, title: `page ${n}`, aliases: [], summary: '', text: `other content ${n}` })),
    ];
    const plan = planRetrieval({
      current: 'why is that',
      history: [{ role: 'user', content: 'alpha' }],
      historyRounds: 5,
      retrievalRefs: pages,
      indexContent: 'drift-idx',
      expansionCache: new ExpansionTermsCache(),
      opts: DEFAULT_EXPANSION,
    });
    const res = await selectPprSeeds(
      plan.retrievalQuery, pages, graphOf(pages.map(p => p.path)),
      undefined, { model: 'm' }, TEXTS, undefined,
      { cache: new TermIndexCache(), indexContent: 'drift-idx' },
      undefined, undefined, undefined, plan.expandedTerms,
    );
    const order = res.matches.map(m => m.page.path);
    expect(order).toContain('drift');
    expect(order.indexOf('topic')).toBeLessThan(order.indexOf('drift'));
  });

  it('keeps a multi-term topic page #1 when a follow-up contains a common title word (#1246)', async () => {
    const pages: PageRef[] = [
      { path: 'topic', title: 'alpha beta', aliases: [], summary: '', text: 'alpha beta overview' },
      { path: 'praxis-1', title: 'praxis one', aliases: [], summary: '', text: 'detail one' },
      { path: 'praxis-2', title: 'praxis two', aliases: [], summary: '', text: 'detail two' },
      { path: 'praxis-3', title: 'praxis three', aliases: [], summary: '', text: 'detail three' },
      { path: 'praxis-4', title: 'praxis four', aliases: [], summary: '', text: 'detail four' },
      ...Array.from({ length: 16 }, (_, i) => ({
        path: `other-${i}`,
        title: `concept ${i}`,
        aliases: [],
        summary: '',
        text: `unrelated content ${i}`,
      })),
    ];
    const history = [{ role: 'user', content: 'alpha beta' }];
    const plan = planRetrieval({
      current: 'what does that mean in praxis',
      history,
      historyRounds: 5,
      retrievalRefs: pages,
      indexContent: 'common-word-fu-idx',
      expansionCache: new ExpansionTermsCache(),
      opts: DEFAULT_EXPANSION,
    });
    const topicTerms = plan.expandedTerms.filter(t => t.term === 'alpha' || t.term === 'beta');
    expect(topicTerms.length).toBe(2);
    // Common title word "praxis" classifies the turn as anchored (0.45) instead of contentless (1.0).
    expect(topicTerms.every(t => t.weight === 0.45)).toBe(true);
    const res = await selectPprSeeds(
      plan.retrievalQuery, pages, graphOf(pages.map(p => p.path)),
      undefined, { model: 'm' }, TEXTS, undefined,
      { cache: new TermIndexCache(), indexContent: 'common-word-fu-idx' },
      undefined, undefined, undefined, plan.expandedTerms,
    );
    const at030 = planRetrieval({
      current: 'what does that mean in praxis',
      history,
      historyRounds: 5,
      retrievalRefs: pages,
      indexContent: 'common-word-fu-idx',
      expansionCache: new ExpansionTermsCache(),
      opts: DEFAULT_EXPANSION,
      historyWeight: 0.3,
    });
    const res030 = await selectPprSeeds(
      at030.retrievalQuery, pages, graphOf(pages.map(p => p.path)),
      undefined, { model: 'm' }, TEXTS, undefined,
      { cache: new TermIndexCache(), indexContent: 'common-word-fu-idx' },
      undefined, undefined, undefined, at030.expandedTerms,
    );
    const order = res.matches.map(m => m.page.path);
    const order030 = res030.matches.map(m => m.page.path);
    expect(order[0]).toBe('topic');
    expect(order030[0]).not.toBe('topic');
    expect(order.indexOf('topic')).toBeLessThan(order030.indexOf('topic'));
  });

  it('favors the new topic on a topic change and keeps history at 0.45', async () => {
    const followUpPages: PageRef[] = [
      { path: 'topic-a', title: 'alpha', aliases: [], summary: 'alpha topic', text: 'alpha unique mechanism detail' },
      { path: 'topic-b', title: 'beta', aliases: [], summary: 'beta topic', text: 'beta separate domain concept' },
      { path: 'other', title: 'gamma', aliases: [], summary: 'gamma filler', text: 'gamma unrelated filler words' },
    ];
    const switchPlan = planRetrieval({
      current: 'beta',
      history: [
        { role: 'user', content: 'alpha' },
        { role: 'user', content: 'alpha' },
      ],
      historyRounds: 5,
      retrievalRefs: followUpPages,
      indexContent: 'switch-idx',
      expansionCache: new ExpansionTermsCache(),
      opts: DEFAULT_EXPANSION,
    });
    const alphaTerms = switchPlan.expandedTerms.filter(t => t.term === 'alpha');
    expect(alphaTerms.length).toBeGreaterThan(0);
    expect(alphaTerms.every(t => t.weight === 0.45)).toBe(true);
    const switchRes = await selectPprSeeds(
      switchPlan.retrievalQuery, followUpPages, graphOf(followUpPages.map(p => p.path)),
      undefined, { model: 'm' }, TEXTS, undefined,
      { cache: new TermIndexCache(), indexContent: 'switch-idx' },
      undefined, undefined, undefined, switchPlan.expandedTerms,
    );
    expect(switchRes.matches[0].page.path).toBe('topic-b');
  });
});

describe('selectPprSeeds scores the weighted expanded terms', () => {
  const pages: PageRef[] = [
    { path: 'a-banana', title: 'banana', aliases: [], summary: '', text: '' },
    { path: 'b-apple', title: 'apple', aliases: [], summary: '', text: '' },
  ];

  async function run(query: string, expandedTerms?: readonly WeightedTerm[]) {
    return selectPprSeeds(
      query,
      pages,
      graphOf(pages.map(p => p.path)),
      undefined,
      { model: 'm' },
      TEXTS,
      undefined,
      { cache: new TermIndexCache(), indexContent: 'fixture-index' },
      undefined,
      undefined,
      undefined,
      expandedTerms,
    );
  }

  it('reorders the answer path when the history word is down-weighted', async () => {
    const unweighted = await run('apple banana');
    expect(unweighted.matches[0].page.path).toBe('a-banana');

    const weighted = await run('apple banana', [
      { term: 'apple', weight: 1 },
      { term: 'banana', weight: 0.3 },
    ]);
    expect(weighted.matches[0].page.path).toBe('b-apple');
  });

  it('finds a one-character term when the weighted list carries it', async () => {
    const pagesX: PageRef[] = [
      { path: 'x-page', title: 'x', aliases: [], summary: '', text: '' },
      { path: 'y-page', title: 'y', aliases: [], summary: '', text: '' },
    ];
    const res = await selectPprSeeds(
      'x', pagesX, graphOf(pagesX.map(p => p.path)), undefined, { model: 'm' }, TEXTS,
      undefined,
      { cache: new TermIndexCache(), indexContent: 'fixture-index' },
      undefined, undefined, undefined,
      [{ term: 'x', weight: 1 }],
    );
    expect(res.matches.map(m => m.page.path)).toContain('x-page');
  });

  it('keeps the capped top-10 unchanged and fills tail slots from uncapped expansion (#1255)', async () => {
    // 22 pages: `exact` owns title "xyzzy", `near-0..9` share `xyzzy` in body,
    // and `linked-bridge` owns only the synthetic expansion terms `epistemic`
    // and `manifold` (zero match on the original query).
    const synthPages: PageRef[] = [
      { path: 'exact', title: 'xyzzy', aliases: [], summary: 'xyzzy', text: 'xyzzy core epistemic manifold note' },
      ...Array.from({ length: 10 }, (_, i) => ({
        path: `near-${i}`,
        title: `near ${i}`,
        aliases: [],
        summary: `near ${i}`,
        text: `xyzzy detail ${i} unrelatedword${i}`,
      })),
      ...Array.from({ length: 10 }, (_, i) => ({
        path: `filler-${i}`,
        title: `filler ${i}`,
        aliases: [],
        summary: `filler ${i}`,
        text: `filler alpha${i} beta${i} gamma${i}`,
      })),
      {
        path: 'linked-bridge',
        title: 'epistemic manifold',
        aliases: [],
        summary: 'epistemic manifold',
        text: 'epistemic manifold synthesis note',
      },
    ];
    const expCache = new ExpansionTermsCache();
    const termCache = new TermIndexCache();
    const plan = planRetrieval({
      current: 'xyzzy',
      history: [],
      historyRounds: 0,
      retrievalRefs: synthPages,
      indexContent: 'union-tail-idx',
      expansionCache: expCache,
      opts: DEFAULT_EXPANSION,
    });
    expect(plan.uncappedExpandedTerms).toBeDefined();

    const g = graphOf(synthPages.map(p => p.path));
    const cappedOnly = await selectPprSeeds(
      plan.expandedQuery, synthPages, g, undefined, { model: 'm' }, TEXTS,
      undefined, { cache: termCache, indexContent: 'union-tail-idx' },
      plan.llmQuery, plan.gateQuery, undefined, plan.expandedTerms,
    );
    const withUnion = await selectPprSeeds(
      plan.expandedQuery, synthPages, g, undefined, { model: 'm' }, TEXTS,
      undefined, { cache: termCache, indexContent: 'union-tail-idx' },
      plan.llmQuery, plan.gateQuery, undefined, plan.expandedTerms,
      plan.uncappedExpandedTerms,
    );

    expect(withUnion.matches.length).toBeGreaterThan(10);
    // Entire capped top-10 stays identical (exact match pinned at #1).
    expect(withUnion.matches.slice(0, 10).map(m => m.page.path))
      .toEqual(cappedOnly.matches.slice(0, 10).map(m => m.page.path));
    expect(withUnion.matches[0].page.path).toBe('exact');
    // Uncapped tail recovers the bridge page inside slots 10..19.
    expect(withUnion.matches.map(m => m.page.path)).toContain('linked-bridge');
  });
});
