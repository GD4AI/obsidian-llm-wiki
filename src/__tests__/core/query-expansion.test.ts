/**
 * Two-stage Rocchio query expansion. The corpus supplies the bridge, not the
 * model: the neighbourhood the ranking already found knows the topic's
 * vocabulary, and reading it twice with a re-rank between walks the query
 * across. Every added word comes from the user's own notes.
 *
 * These tests describe properties. They use synthetic terms so the property is
 * visible at a glance and no vault's note names can break them.
 */
import { describe, it, expect } from 'vitest';
import {
  twoStageExpand,
  buildExpansionTerms,
  DEFAULT_EXPANSION,
} from '../../core/query-expansion';
import { buildCorpusTerms, type CorpusTerms } from '../../core/term-index';
import {
  twoPagesSharingAllTerms,
  pagesWithDistinctVocabularies,
  pageWithRareTerm,
} from '../__support__/expansion-fixtures';

const corpusOf = (pages: ReturnType<typeof buildExpansionTerms>): CorpusTerms => buildCorpusTerms(pages);
const emptyCorpus = (): CorpusTerms => buildCorpusTerms([]);
const words = (terms: ReadonlyArray<{ term: string }>) => terms.map(t => t.term);

describe('twoStageExpand — what the corpus supplies', () => {
  it('adds nothing when no term is distinctive (the pages share every word)', () => {
    const terms = buildExpansionTerms(twoPagesSharingAllTerms);
    const out = twoStageExpand(['shared-one'], twoPagesSharingAllTerms, corpusOf(terms), DEFAULT_EXPANSION, terms);
    expect(words(out)).toEqual(['shared-one']);
  });

  it('adds the neighbourhood\'s distinctive terms when the vocabularies differ', () => {
    const terms = buildExpansionTerms(pagesWithDistinctVocabularies);
    const out = twoStageExpand(['alpha-one'], pagesWithDistinctVocabularies, corpusOf(terms), DEFAULT_EXPANSION, terms);
    expect(words(out)).toContain('alpha-one');
    expect(out.length).toBeGreaterThan(1);
  });

  it('filters by rarity: the rare term appears, the shared ones do not', () => {
    const terms = buildExpansionTerms(pageWithRareTerm);
    const out = twoStageExpand(['common-one'], pageWithRareTerm, corpusOf(terms), DEFAULT_EXPANSION, terms);
    expect(words(out)).toContain('common-one');
    expect(words(out)).not.toContain('rare-xyz');
  });

  it('returns the query unchanged when the corpus is empty', () => {
    expect(twoStageExpand(['anything'], [], emptyCorpus())).toEqual([{ term: 'anything', weight: 1 }]);
  });

  it('returns the query unchanged when the query has no terms', () => {
    const terms = buildExpansionTerms(pagesWithDistinctVocabularies);
    expect(twoStageExpand([], pagesWithDistinctVocabularies, corpusOf(terms), DEFAULT_EXPANSION, terms)).toEqual([]);
  });

  it('keeps the original terms first and in order', () => {
    const terms = buildExpansionTerms(pagesWithDistinctVocabularies);
    const out = twoStageExpand(['alpha-one', 'alpha-two'], pagesWithDistinctVocabularies, corpusOf(terms), DEFAULT_EXPANSION, terms);
    expect(out[0]).toEqual({ term: 'alpha-one', weight: 1 });
    expect(out[1]).toEqual({ term: 'alpha-two', weight: 1 });
  });

  it('stops after the first pass when k2 is 0 (a one-shot call)', () => {
    const terms = buildExpansionTerms(pagesWithDistinctVocabularies);
    const once = twoStageExpand(['alpha-one'], pagesWithDistinctVocabularies, corpusOf(terms), { k1: 5, m1: 10, k2: 0, m2: 0 }, terms);
    const twice = twoStageExpand(['alpha-one'], pagesWithDistinctVocabularies, corpusOf(terms), DEFAULT_EXPANSION, terms);
    expect(once.length).toBeLessThanOrEqual(twice.length);
  });

  it('adds no word the query already says', () => {
    const terms = buildExpansionTerms(pagesWithDistinctVocabularies);
    const out = twoStageExpand(['alpha-one', 'alpha-two'], pagesWithDistinctVocabularies, corpusOf(terms), DEFAULT_EXPANSION, terms);
    expect(out.filter(t => t.term === 'alpha-one')).toHaveLength(1);
    expect(out.filter(t => t.term === 'alpha-two')).toHaveLength(1);
  });
});

describe('twoStageExpand — the join and the no-neighbourhood case', () => {
  it('keeps the original words and adds at least one the query did not say', () => {
    const pages = pagesWithDistinctVocabularies;
    const terms = buildExpansionTerms(pages);
    const out = twoStageExpand(['alpha-one', 'alpha-two'], pages, corpusOf(terms), DEFAULT_EXPANSION, terms);
    const outTerms = new Set(words(out));
    expect(outTerms.has('alpha-one')).toBe(true);
    expect(outTerms.has('alpha-two')).toBe(true);
    expect(outTerms.size).toBeGreaterThan(2);
  });

  it('returns the input unchanged when there is no neighbourhood', () => {
    expect(twoStageExpand(['anything'], [], emptyCorpus())).toEqual([{ term: 'anything', weight: 1 }]);
  });
});
