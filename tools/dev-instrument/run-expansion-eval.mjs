#!/usr/bin/env npx tsx
/**
 * run-expansion-eval.mjs — does the two-stage Rocchio expansion earn its cost,
 * measured through the code that ships?
 *
 * The previous version of this tool had its own `rank()`: `bm25fScore` over all
 * fields, `pprCascade` with no seeds, and the two fused by hand. That is not
 * the query path. @DocTpoint's second review (#855, point 5) named it, and the
 * history here is worth reading before changing anything in this file:
 *
 *   - The question construction, not the mechanism, produced one "null result".
 *   - `--exclude-asker` was parsed and then ignored (`loadVault(dir, false)`
 *     with a filter that was `p => true` in both branches), so every figure it
 *     printed was link-following wearing retrieval's coat.
 *   - The expansion was fed segmented bigrams while production fed it
 *     `tokenizeQuery(retrievalQuery)`, which keeps a CJK run as ONE token. The
 *     scorer's tables are keyed by `segment`, so the uncut run matched nothing
 *     and `twoStageExpand` returned its input verbatim. Every number the
 *     expansion had was measured against an input the plugin never produces.
 *
 * None of that is reimplemented here. Both arms go through:
 *
 *   planRetrieval(...)   the ONE composition — three query strings, the
 *                        expansion, the page term mapping. `QueryView` calls it.
 *   selectPprSeeds(...)  the production entry, seeds, gate, fusion and
 *                        assembly included.
 *
 * Arm A passes `expand: false`, which is the product minus one step — not a
 * parallel baseline. Arm B is the product. There is no third code path in this
 * file to drift, which is the only reason its numbers are worth quoting.
 *
 * Usage:
 *   npx tsx run-expansion-eval.mjs <vaultDir> [options]
 *
 * Options:
 *   --out <file>        also write the report to a file
 *   --exclude-asker     drop the asking page (default ON; --no-exclude-asker to turn off)
 *   --limit <n>         sample n questions EVENLY across the set (see below)
 *   --layer <ALL|CROSS> report one layer
 *   --index <path>      use this index.md instead of the vault's own
 *
 * `--limit` samples EVENLY, by stride, not the first n. Taking the first n in
 * page order is order-biased and it is a trap this project has already been
 * caught by twice: the +0.182 reading against +0.011 was a first-200 subsample,
 * and I made the same mistake again on the 2,141-page production vault, where
 * the first pages are entities whose index summary is a type label and the
 * measured r@10 read 0.007 — the sampling's fault, not the retrieval's.
 *
 * The tool prints the stride it used, because a sample you cannot see the shape
 * of is not a sample.
 *
 * `--index` exists because a vault's committed `index.md` can be STALE —
 * generated before a generator change landed. test8's is: it has no `source:`
 * marker on any line, so `PageRef.sourceSlug` is `undefined` everywhere, the
 * CROSS layer has zero questions, and every cross-source figure quoted for it is
 * `n=0`. Regenerate with `run-regenerate-index.mjs` and pass the result here.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parseIndexForPages } from '../../src/core/index-search.ts';
import { buildGraphFromContent } from '../../src/core/build-graph.ts';
import { withBodies } from '../../src/wiki/query-engine/pipeline/read-index.ts';
import { selectPprSeeds } from '../../src/wiki/query-engine/pipeline/select-seeds.ts';
import { planRetrieval } from '../../src/wiki/query-engine/pipeline/retrieval-plan.ts';
import { TermIndexCache } from '../../src/core/term-index-cache.ts';
import { ExpansionTermsCache, DEFAULT_EXPANSION } from '../../src/core/query-expansion.ts';
import { EN_TEXTS } from '../../src/texts/en.ts';
import { segment } from '../../src/core/term-index.ts';
import { makeSeededRng } from '../../src/core/monte-carlo-ppr.ts';
import { RETRIEVAL_BUDGET } from '../../src/constants.ts';

const args = process.argv.slice(2);
const dir = args.find(a => !a.startsWith('--'));if (!dir) {
  console.error('usage: run-expansion-eval.mjs <vaultDir> [--out f] [--limit n] [--layer ALL|CROSS] [--no-exclude-asker]');
  process.exit(1);
}
const flag = (name, dflt) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : dflt;
};
const EXCLUDE_ASKER = !args.includes('--no-exclude-asker');
const LAYER = flag('layer', 'ALL');
const OUT = flag('out', null);
const INDEX_OVERRIDE = flag('index', null);
const LIMIT = Number(flag('limit', null)) || 0;
const BOOTSTRAP = Number(flag('bootstrap', 2000)) || 0;

// Production loading. The wiki index carries the page list and a one-line
// description per page; the bodies come from the files, as `withBodies` does.
const indexPath = INDEX_OVERRIDE ?? join(dir, 'index.md');
const indexContent = existsSync(indexPath) ? readFileSync(indexPath, 'utf8') : '';
const pageRefs = parseIndexForPages(indexContent);
const allPaths = new Set(pageRefs.map(p => p.path));
const bodies = new Map();
const loaded = [];
for (const ref of pageRefs) {
  const f = join(dir, `${ref.path}.md`);
  if (!existsSync(f)) continue;
  const c = readFileSync(f, 'utf8');
  bodies.set(ref.path, c);
  loaded.push({ path: ref.path, content: c });
}
const graph = buildGraphFromContent(loaded, allPaths, '');
const refs = withBodies(pageRefs, bodies);
const byPath = new Map(refs.map(p => [p.path, p]));

// Questions from the production graph's own edges, so the question and the
// measured path resolve links the same way. `(asker -> truth)` where the
// truth's vocabulary is mostly absent from the asker's.
const all = [];
for (const [askerPath, targets] of graph.edges) {
  const a = byPath.get(askerPath);
  if (!a) continue;
  for (const truthPath of targets) {
    const b = byPath.get(truthPath);
    if (!b || b === a) continue;
    const bTerms = new Set(segment(`${b.title} ${b.summary ?? ''}`));
    if (bTerms.size === 0) continue;
    const aTerms = new Set(segment(`${a.title} ${a.summary ?? ''}`));
    if ([...bTerms].filter(t => aTerms.has(t)).length / bTerms.size > 0.67) continue;
    const query = [...segment(a.summary ?? '')].filter(t => !bTerms.has(t)).join(' ');
    if (!query) continue;
    all.push({
      query,
      truthPath,
      askerPath,
      // TRUE cross-source requires BOTH sides to carry a slug AND for the two to
      // differ. `a.sourceSlug !== b.sourceSlug` alone is not enough: where one
      // side is unmarked its slug is `undefined`, `undefined !== 'some-source'`
      // is true, and the pair is counted as cross-source when what actually
      // differs is "has a marker" against "has none".
      //
      // That is not a hypothetical. On the 2,141-page production vault only 537
      // of 2,141 pages carry a marker (25 %), so the loose rule would have
      // filled the CROSS layer with pairs that were never cross-source, and the
      // expansion's cross-source delta would have been measuring marker
      // presence. Measured before the fix, the three test vaults carried enough
      // unmarked pages to contaminate their CROSS figures too.
      cross: a.sourceSlug !== undefined && b.sourceSlug !== undefined && a.sourceSlug !== b.sourceSlug,
      // Kept for the self-check: a pair the LOOSE rule would have called
      // cross-source. `undefined !== 'slug'` is true, so one unmarked side is
      // enough to inflate the layer.
      crossLoose: a.sourceSlug !== b.sourceSlug,
    });
  }
}
// `[...all]` and not `all`: the sampling below truncates in place, and aliasing
// would make the printed "available questions" count the SAMPLED count. A wrong
// denominator is a number someone will quote.
const questions = LAYER === 'CROSS' ? all.filter(q => q.cross) : [...all];
const falseCross = all.filter(q => q.crossLoose && !q.cross).length;
// EVENLY, not the first n. See the header: taking the head of the list in page
// order is how a 0.007 was reported for a 2,141-page vault whose first pages are
// type-label entities.
const stride = LIMIT > 0 && LIMIT < questions.length ? Math.floor(questions.length / LIMIT) : 1;
// `[...questions]`, not `questions`: the truncation below empties the source
// array, and when `stride === 1` the "sampled" list WAS that same array. The
// alias made every run without `--limit` sample from an array it had already
// emptied, so it reported zero questions and said "the graph carries no
// resolvable (asker -> truth) pair" — a tool defect described as a data
// defect, which is the failure mode this repository has a rule about. Copy
// first, then truncate.
const sampled = stride > 1 ? questions.filter((_, i) => i % stride === 0).slice(0, LIMIT) : [...questions];
questions.length = 0;
questions.push(...sampled);

const say = console.log;
say(`vault=${basename(dir)} pages=${refs.length} nodes=${graph.nodes.length} questions=${questions.length} budget=${RETRIEVAL_BUDGET} excludeAsker=${EXCLUDE_ASKER} layer=${LAYER} index=${INDEX_OVERRIDE ? basename(INDEX_OVERRIDE) : 'vault index.md'}`);
if (stride > 1) {
  say(`sampled evenly from ${all.length} available questions, stride=${stride} (NOT the first ${LIMIT})`);
}
// The CROSS layer is only populated by the `source:` marker on index lines. Say
// so rather than reporting an empty layer as a score.
const indexedSources = new Set(pageRefs.map(p => p.sourceSlug).filter(s => s !== undefined));
if (indexedSources.size === 0) {
  say(`NOTE: no page carries a sourceSlug (no \`source:\` marker on any index line), so CROSS is empty and any cross-source figure here is meaningless. Regenerate with run-regenerate-index.mjs and pass --index.`);
} else {
  say(`sourceSlugs: ${indexedSources.size} distinct across ${pageRefs.filter(p => p.sourceSlug !== undefined).length} of ${pageRefs.length} pages`);
}
if (questions.length === 0) {
  // Say which of the two it was. The previous version could not: an empty
  // sample and an empty graph both landed here, and its message blamed the
  // graph.
  say(all.length === 0
    ? 'No questions: the graph carries no resolvable (asker -> truth) pair.'
    : `No questions in the sample: ${all.length} were available and the sampling returned none (limit=${LIMIT}).`);
  process.exit(all.length === 0 ? 0 : 2);
}
if (falseCross > 0) {
  say(`false cross-source pairs excluded: ${falseCross} — one side carries no source marker, and undefined !== slug would have counted the pair as cross-source.`);
}

const termCache = new TermIndexCache();
const expansionCache = new ExpansionTermsCache();
const tally = () => ({ ALL: [0, 0], CROSS: [0, 0] });
// The per-question hits, kept so the delta can carry an interval.
//
// The two arms are PAIRED: the same question is asked with and without the
// expansion, on the same pages. Resampling the two arms independently would
// throw that pairing away and answer a different question — "what would two
// independent samples of questions look like" instead of "how much does the
// expansion move THIS set of questions". The paired bootstrap resamples the
// QUESTIONS and keeps each question's two hits together.
const perQuestion = [];
const score = (t, q, ranked) => {
  const hit = ranked.indexOf(q.truthPath) >= 0 && ranked.indexOf(q.truthPath) < 10;
  t.ALL[1] += 1;
  if (hit) t.ALL[0] += 1;
  if (q.cross) {
    t.CROSS[1] += 1;
    if (hit) t.CROSS[0] += 1;
  }
};
const r10 = (t, layer) => (t[layer][1] === 0 ? 'n/a' : (t[layer][0] / t[layer][1]).toFixed(3));const row = (label, t) => `  ${label} r@10 ALL = ${r10(t, 'ALL')} (n=${t.ALL[1]})   CROSS = ${r10(t, 'CROSS')} (n=${t.CROSS[1]})`;

/**
 * The paired bootstrap interval for the r@10 delta.
 *
 * A delta without an interval is a claim the reader has to trust. The
 * production vault's delta is +0.030 on 400 sampled questions, and whether
 * that is a real effect or the sampling noise of one vault is exactly the
 * question an interval answers.
 *
 * The seed is fixed, so two runs report the same interval.
 */
function pairedBootstrapCI(entries, iterations, seedText) {
  if (!iterations || entries.length === 0) return null;
  const rng = makeSeededRng(seedText);
  const n = entries.length;
  const stats = [];
  for (let it = 0; it < iterations; it++) {
    let aHit = 0, bHit = 0;
    for (let i = 0; i < n; i++) {
      const e = entries[Math.floor(rng() * n)];
      if (e.a) aHit++;
      if (e.b) bHit++;
    }
    stats.push((bHit - aHit) / n);
  }
  stats.sort((x, y) => x - y);
  const q = (p) => stats[Math.min(stats.length - 1, Math.max(0, Math.floor(stats.length * p)))];
  return { lo: q(0.025), hi: q(0.975), crossesZero: q(0.025) <= 0 && q(0.975) >= 0 };
}

const lines = [];
const emit = line => { say(line); lines.push(line); };

const A = tally();
const B = tally();
let addedTotal = 0;
let addedMin = Infinity;
let noop = 0;
const t0 = Date.now();

for (const q of questions) {
  const use = EXCLUDE_ASKER ? refs.filter(p => p.path !== q.askerPath) : refs;
  const common = {
    current: q.query,
    history: [],
    historyRounds: 5,
    retrievalRefs: use,
    indexContent,
    expansionCache,
    opts: DEFAULT_EXPANSION,
  };
  const planA = planRetrieval({ ...common, termIndexCache: termCache, expand: false });
  const planB = planRetrieval({ ...common, termIndexCache: termCache, expand: true });

  // The self-check that matters: if the expansion adds nothing, this run is
  // measuring nothing and the numbers below are the baseline twice.
  addedTotal += planB.addedTerms;
  if (planB.addedTerms < addedMin) addedMin = planB.addedTerms;
  if (planB.expandedQuery === planB.retrievalQuery) noop += 1;

  const arm = async plan => (await selectPprSeeds(
    plan.expandedQuery,
    use,
    graph,
    undefined,
    { model: 'm' },
    EN_TEXTS,
    undefined,
    { cache: termCache, indexContent },
    plan.llmQuery,
    plan.gateQuery,
    undefined,
    plan.expandedTerms,
    plan.uncappedExpandedTerms,
  )).matches.map(m => m.page.path);

  const aRanked = await arm(planA);
  const bRanked = await arm(planB);
  score(A, q, aRanked);
  score(B, q, bRanked);
  // The paired record: the same question, both arms, kept together.
  const hitOf = ranked => ranked.indexOf(q.truthPath) >= 0 && ranked.indexOf(q.truthPath) < 10;
  perQuestion.push({ cross: !!q.cross, a: hitOf(aRanked), b: hitOf(bRanked) });
}

emit('\n=== EXPANSION: product minus one step (A) vs the product (B) ===');
emit(row('A no expansion', A));
emit(row('B expansion   ', B));
const dAll = A.ALL[1] ? ((B.ALL[0] - A.ALL[0]) / A.ALL[1]).toFixed(3) : 'n/a';
const dCross = A.CROSS[1] ? ((B.CROSS[0] - A.CROSS[0]) / A.CROSS[1]).toFixed(3) : 'n/a';
emit(`  delta ALL = ${dAll}   CROSS = ${dCross}`);

// The paired interval on the delta. The delta is a difference between two
// arms on the SAME questions, so the resampling is over questions and each
// question's two hits travel together.
const allEntries = perQuestion.map(e => ({ a: e.a, b: e.b }));
const crossEntries = perQuestion.filter(e => e.cross).map(e => ({ a: e.a, b: e.b }));
const ciAll = pairedBootstrapCI(allEntries, BOOTSTRAP, 'expansion|ALL');
const ciCross = pairedBootstrapCI(crossEntries, BOOTSTRAP, 'expansion|CROSS');
if (ciAll) {
  emit('');
  emit(`  delta ALL 95% CI: [${ciAll.lo.toFixed(3)}, ${ciAll.hi.toFixed(3)}]${ciAll.crossesZero ? '  — CROSSES ZERO, not significant' : '  — excludes zero'}`);
}
if (ciCross) {
  emit(`  delta CROSS 95% CI: [${ciCross.lo.toFixed(3)}, ${ciCross.hi.toFixed(3)}]${ciCross.crossesZero ? '  — CROSSES ZERO, not significant' : '  — excludes zero'}`);
}
if (ciAll && ciAll.crossesZero) {
  emit('  A delta whose interval crosses zero is not evidence of an effect.');
  emit('  It is evidence that the run cannot rule one out at this sample size.');
}

emit('\n=== SELF-CHECK: did the expansion actually run? ===');
emit(`  words added per query: mean ${(addedTotal / questions.length).toFixed(1)}, min ${addedMin === Infinity ? 'n/a' : addedMin}`);
emit(`  queries where it added nothing: ${noop} of ${questions.length} (${((noop / questions.length) * 100).toFixed(1)}%)`);
emit(`  A no-op rate above 0 means this run cannot speak to the mechanism.`);

emit(`\nelapsed ${((Date.now() - t0) / 1000).toFixed(1)}s`);
if (OUT) {
  writeFileSync(OUT, lines.join('\n') + '\n');
  console.error(`wrote ${OUT}`);
}
