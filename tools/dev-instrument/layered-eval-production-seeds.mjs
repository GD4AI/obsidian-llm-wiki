// Production Stage 1 seed derivation for the layered eval (#1245 review).
//
// The tool once counted substring hits in the title and took three seeds. The
// query path ranks the name tier with BM25F and takes LEX_FALLBACK_TOP_K (five).
// The two seed lists differed, so even the corrected body/tables arms still
// measured a ranking the product does not run. One helper keeps the two
// properties (five seeds, BM25F) testable without booting selectPprSeeds.

import { lexMatchByTitleAndAliases } from '../../src/core/ppr-cascade.ts';
import { buildPageTerms, buildCorpusTerms } from '../../src/core/term-index.ts';
import { LEX_FALLBACK_TOP_K } from '../../src/constants.ts';

/** Build a selector from the same pages the tool ranks. */
export function createProductionSeedSelector(pages) {
  const seedPages = pages.map(p => ({
    path: p.key, title: p.title, aliases: p.aliases ?? [], summary: '', text: '',
  }));
  const seedTerms = seedPages.map(p => buildPageTerms({
    title: p.title, aliases: p.aliases, summary: '', text: '',
  }));
  const seedCorpus = buildCorpusTerms(seedTerms);
  return (queryTerms, { from = null, excludeAsker = false } = {}) =>
    lexMatchByTitleAndAliases(queryTerms.join(' '), seedPages, {
      corpus: seedCorpus, pageTerms: seedTerms,
    })
      .map(h => h.page.path)
      .filter(key => !excludeAsker || key !== from)
      .slice(0, LEX_FALLBACK_TOP_K);
}
