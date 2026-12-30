// #1228 — weighted query terms must reach BM25F without a round trip
// through a string. The old path joined terms with spaces and re-tokenized:
// the history weight vanished, and one-character terms were dropped by
// tokenizeQuery's length floor.

import { describe, expect, it } from 'vitest';
import { buildCorpusTerms, buildPageTerms, type WeightedTerm } from '../../core/term-index';
import { twoStageExpand, buildExpansionTerms, DEFAULT_EXPANSION, DEFAULT_EXPANSION_WEIGHT, DEFAULT_EXPANSION_MASS_RATIO, isContentlessFollowup } from '../../core/query-expansion';
import { lexMatch, lexMatchByTitleAndAliases, pprCascade, type PageRef } from '../../core/ppr-cascade';
import { pagesWithDistinctVocabularies } from '../__support__/expansion-fixtures';

const weighted = (terms: WeightedTerm[]) => terms;

describe('twoStageExpand returns weighted terms', () => {
  it('keeps the input weight, enforces the expansion mass cap (#1255), and honors expansionWeight', () => {
    const terms = buildExpansionTerms(pagesWithDistinctVocabularies);
    const corpus = buildCorpusTerms(terms);
    const out = twoStageExpand(
      [{ term: 'alpha-one', weight: 0.3 }],
      pagesWithDistinctVocabularies,
      corpus,
      DEFAULT_EXPANSION,
      terms,
    );
    const added = out.slice(1);
    const addedMass = added.reduce((s, t) => s + t.weight, 0);
    expect(out[0]).toEqual({ term: 'alpha-one', weight: 0.3 });
    expect(added.length).toBeGreaterThan(0);
    expect(added.every(t => t.weight > 0 && t.weight <= DEFAULT_EXPANSION_WEIGHT)).toBe(true);
    expect(addedMass).toBeLessThanOrEqual(0.3 * DEFAULT_EXPANSION_MASS_RATIO + 1e-9);
  });

  it('respects an explicit expansionWeight override (and Infinity massRatio disables the cap)', () => {
    const terms = buildExpansionTerms(pagesWithDistinctVocabularies);
    const corpus = buildCorpusTerms(terms);
    const out = twoStageExpand(
      [{ term: 'alpha-one', weight: 1 }],
      pagesWithDistinctVocabularies,
      corpus,
      DEFAULT_EXPANSION,
      terms,
      undefined,
      undefined,
      0.3,
      Infinity,
    );
    expect(out.length).toBeGreaterThan(1);
    expect(out.slice(1).every(t => t.weight === 0.3)).toBe(true);
  });

  it('detects contentless follow-ups by title/alias IDF ratio', () => {
    const terms = buildExpansionTerms(pagesWithDistinctVocabularies);
    const corpus = buildCorpusTerms(terms);
    const nameTerms = new Set<string>();
    for (const pt of terms) for (const t of pt.fields.title.tf.keys()) nameTerms.add(t);
    expect(isContentlessFollowup('why is that', ['alpha-one'], nameTerms, corpus)).toBe(true);
    expect(isContentlessFollowup('beta-two', ['alpha-one'], nameTerms, corpus)).toBe(false);
    expect(isContentlessFollowup('why is that', [], nameTerms, corpus)).toBe(false);
  });

  it('returns a normalized weighted list when the corpus is empty', () => {
    const empty = buildCorpusTerms([]);
    expect(twoStageExpand(['anything'], [], empty)).toEqual([{ term: 'anything', weight: 1 }]);
  });
});

describe('weighted query terms reach the BM25F scorers', () => {
  const pages: PageRef[] = [
    { path: 'a-banana', title: 'banana', aliases: [], summary: '', text: '' },
    { path: 'b-apple', title: 'apple', aliases: [], summary: '', text: '' },
  ];
  const terms = pages.map(p => buildPageTerms({
    title: p.title, aliases: p.aliases, summary: p.summary ?? '', text: p.text ?? '',
  }));
  const corpus = buildCorpusTerms(terms);
  const queryTerms = weighted([{ term: 'apple', weight: 1 }, { term: 'banana', weight: 0.3 }]);

  it('lexMatchByTitleAndAliases uses the weight, not a string re-tokenization', () => {
    const unweighted = lexMatchByTitleAndAliases('apple banana', pages, { corpus, pageTerms: terms });
    expect(unweighted[0].page.path).toBe('a-banana');

    const weightedHits = lexMatchByTitleAndAliases('apple banana', pages, {
      corpus, pageTerms: terms, queryTerms,
    });
    expect(weightedHits[0].page.path).toBe('b-apple');
  });

  it('lexMatch passes the weight to bm25fScore', () => {
    const unweighted = lexMatch('apple banana', pages, { terms, corpus });
    expect(unweighted[0].path).toBe('a-banana');

    const weightedHits = lexMatch('apple banana', pages, { terms, corpus }, queryTerms);
    expect(weightedHits[0].path).toBe('b-apple');
  });

  it('pprCascade passes the weighted terms to its lexical channel', () => {
    const unweighted = pprCascade('apple banana', pages, { tables: { terms, corpus } });
    expect(unweighted[0].page.path).toBe('a-banana');

    const weightedHits = pprCascade('apple banana', pages, {
      tables: { terms, corpus }, queryTerms,
    });
    expect(weightedHits[0].page.path).toBe('b-apple');
  });

  it('one-character terms survive when the weighted list is passed', () => {
    const pagesX: PageRef[] = [
      { path: 'x-page', title: 'x', aliases: [], summary: '', text: '' },
      { path: 'y-page', title: 'y', aliases: [], summary: '', text: '' },
    ];
    const termsX = pagesX.map(p => buildPageTerms({
      title: p.title, aliases: p.aliases, summary: '', text: '',
    }));
    const corpusX = buildCorpusTerms(termsX);
    const xTerms = weighted([{ term: 'x', weight: 1 }]);

    // The string path drops a one-character token at tokenizeQuery.
    expect(lexMatch('x', pagesX, { terms: termsX, corpus: corpusX })).toEqual([]);
    expect(lexMatch('x', pagesX, { terms: termsX, corpus: corpusX }, xTerms).map(p => p.path))
      .toEqual(['x-page']);
    expect(lexMatchByTitleAndAliases('x', pagesX, {
      pageTerms: termsX, corpus: corpusX, queryTerms: xTerms,
    }).map(h => h.page.path)).toEqual(['x-page']);
  });
});
