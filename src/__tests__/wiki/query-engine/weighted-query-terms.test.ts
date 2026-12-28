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

  it('keeps the history weight and the expanded term count consistent', () => {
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

    expect(plan.expandedTerms.slice(0, inputs.expansionTerms.length)).toEqual(inputs.expansionTerms);
    expect(plan.expandedTerms.map(t => t.term).join(' ')).toBe(plan.expandedQuery);
    expect(plan.expandedTerms.length).toBe(inputs.expansionTerms.length + plan.addedTerms);
    expect(plan.expandedTerms.some(t => t.weight === 0.3)).toBe(true);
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
});
