#!/usr/bin/env node
/**
 * The automatable half of #729 Phase 2's pass condition.
 *
 * The pass condition is a paired sign test of **arm E** against **arm C′** over
 * 20 multi-source questions, blind-rated against a real provider. That half
 * needs a person and a provider. This is the other half, which ROADMAP describes
 * as: *"a synthetic corpus with known ground truth — N sources against M
 * entities, cross-source links placed by hand — run through the pipeline
 * deterministically, reporting recall@K and the cross-source share per arm."*
 *
 * ## The arms
 *
 * | Arm | The Related list of a page |
 * |---|---|
 * | **C′** | note-grounded entries only — cross-source entries compete for the same slots and lose, because the budget fills in arrival order |
 * | **E** | the same entries, plus `crossSource` slots **reserved** for the cross-source ones — the production reserve (`related-sections.ts`), applied |
 *
 * **The retrieval path is identical in both arms.** That is the point of the
 * comparison: the only thing that differs is whether a page's Related list
 * carries the cross-source entries, and therefore whether the graph has the
 * cross-source edges that PPR walks.
 *
 * ## What it reports, in the pre-registered form
 *
 * The rule was written down before any number existed, and it is not re-read
 * afterwards in whichever direction the run lands:
 *
 * 1. **Recall@K, paired**, E against C′ — E higher on **≥ 15 of 20**, ties
 *    counted as not higher.
 * 2. **Blind preference** — E preferred on ≥ 13 of 20. **This harness cannot
 *    produce this number**: a blind reader is a model that writes two answers
 *    and is asked which is better supported. It is reported as "not measured",
 *    not as a pass.
 * 3. **Cross-source share of the loaded pages**, median — E ≥ 3× C′ **and** at
 *    least one cross-source page per answer.
 *
 * **Rejection is criterion 3 failing**, even when 1 passes.
 *
 * ## Why the corpus is synthetic
 *
 * A real vault has no ground truth. DocTpoint's rebuild established the shape of
 * the problem — 95 % of Related edges intra-source, nine pages in ten with no
 * incoming link from another source — but it cannot say whether a given query
 * *should* have retrieved a given page. A corpus whose links are placed by hand
 * can.
 *
 * ## Usage
 *
 *   npx tsx tools/dev-instrument/run-reserved-budget-ab.mjs [--questions N] [--seed S]
 */
import { buildPageTerms, buildCorpusTerms, segment, bm25fScore, DEFAULT_FIELD_WEIGHTS } from '../../src/core/term-index.ts';
import { pprCascade } from '../../src/core/ppr-cascade.ts';
import { buildGraphFromContent } from '../../src/core/build-graph.ts';

// ── The pre-registered rule ──────────────────────────────────────────────────

/** Criterion 1: E higher on at least this many of the paired questions. */
const PASS_RECALL_COUNT = 15;
/** Criterion 3: E's median cross-source share is at least this multiple of C′'s. */
const PASS_SHARE_MULTIPLE = 3;
/** The number of questions the rule was written against. */
const RULE_QUESTIONS = 20;
const K = 10;

// ── The corpus ──────────────────────────────────────────────────────────────

/**
 * A deterministic PRNG, so a run is a run.
 *
 * The Monte Carlo PPR defaults to `Math.random` in production — the module says
 * so itself. Five runs per arm cannot separate two arms when a rerun moves the
 * numbers, so the rng is injected here and seeded from the corpus seed. This is
 * the second of the two prerequisites the arms need before they can be compared
 * at all.
 */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TOPICS = [
  'compression', 'entropy', 'prediction', 'gradient', 'embedding', 'attention',
  'distillation', 'scaling', 'alignment', 'pretraining', 'tokenizer', 'latency',
];

/**
 * The corpus.
 *
 * Three properties make the experiment discriminate, and each of them was
 * wrong in a first version:
 *
 * 1. **A note's marker appears in its own pages and nowhere else.** The query
 *    names that marker, so the lexical channel finds that note's pages and
 *    nothing else. The cross-source partner shares no term with the query.
 *
 * 2. **Every other word on a page is unique to it.** A template body —
 *    "is a concept from …, it carries …" — puts the same words on every page,
 *    and they score just enough to fill the top-10 by tie-break. The pages that
 *    arrive that way are not *found*; they are the result of an ordering
 *    accident, and they made the two arms look identical.
 *
 * 3. **The cross-source partners are chosen so the tie-break cannot reach them.**
 *    They sit three notes away, and their paths sort far from the note's own.
 */
function buildCorpus(seed, noteCount, entitiesPerNote) {
  const notes = [];
  const entities = new Map();

  for (let n = 0; n < noteCount; n++) {
    const slug = `note-${String(n).padStart(2, '0')}`;
    const topic = TOPICS[n % TOPICS.length];
    const marker = `marker${n}`;
    const mentions = [];
    for (let e = 0; e < entitiesPerNote; e++) {
      const name = `${topic}${String(n).padStart(2, '0')}${e}`;
      mentions.push(name);
      entities.set(name, {
        name,
        path: `entities/${name}`,
        note: slug,
        // Every word but the marker is unique to this page.
        body: `${name} ${marker} ${topic} vocab${n}${e} gloss${n}${e} term${n}${e}`,
      });
    }
    notes.push({ slug, topic, marker, mentions });
  }

  // The cross-source pairs, placed by hand: page (i, 0) and page (i+3, 0). Three
  // notes apart, so the tie-break cannot reach one from the other, and the two
  // share no marker.
  const crossPairs = [];
  for (let i = 0; i + 3 < noteCount; i++) {
    crossPairs.push([entities.get(notes[i].mentions[0]).path, entities.get(notes[i + 3].mentions[0]).path]);
  }
  void seed;
  return { notes, entities, crossPairs };
}

/**
 * One question per cross-source pair.
 *
 * The query names the **first** page's marker only. The second page is relevant
 * and shares no term with the query: it can only be reached through the
 * cross-source edge, which only arm E has.
 */
function buildQuestions(corpus, count) {
  const questions = [];
  const byPath = new Map([...corpus.entities.values()].map(e => [e.path, e]));
  for (const [a, b] of corpus.crossPairs) {
    if (questions.length >= count) break;
    const marker = (byPath.get(a) ?? { body: '' }).body.match(/marker\d+/);
    if (!marker) continue;
    // The query names the marker and nothing else. A second word that every page
    // carries — "gloss" was, in a first version — matches every page and fills
    // the top-10 by tie-break, which makes the two arms look identical.
    questions.push({ query: marker[0], relevant: [a, b] });
  }
  return questions;
}

// ── The arms ────────────────────────────────────────────────────────────────

/**
 * The Related list of a page under one arm.
 *
 * The list is what the graph is built from, so this is where the arms differ:
 * C′ fills the budget with note-grounded entries and the cross-source ones do
 * not fit; E reserves `reserve` slots for them.
 */
function relatedFor(page, corpus, arm, budget, reserve) {
  const noteGround = corpus.notes.find(n => n.slug === page.note)?.mentions ?? [];
  const notePaths = noteGround
    .map(name => corpus.entities.get(name) ? corpus.entities.get(name).path : undefined)
    .filter(p => p !== undefined && p !== page.path);

  // The cross-source entries a page could carry: the hand-placed pairs it is in.
  const crossPaths = corpus.crossPairs
    .filter(([a, b]) => a === page.path || b === page.path)
    .map(([a, b]) => (a === page.path ? b : a));

  // The note side takes the whole budget, in arrival order, in every arm. That is
  // what production does: `related-sections.ts` computes
  // `reserve = min(projectedBudget, projectedKeys.size)` and lets the projection
  // add **on top of** the note ceiling, so "a page with no cross-source
  // candidates is not made emptier by the feature" (MEMORY, "Allocation").
  //
  // A first version of this harness held the note side back to `budget - reserve`
  // instead, which is the shape the issue text describes but not the shape the
  // code has. It produced a much larger difference than the real one, so the
  // shape matters and the shape is now the production one.
  const kept = notePaths.slice(0, budget);
  if (arm === 'E') {
    // The projection's own allowance, above the note ceiling.
    kept.push(...crossPaths.slice(0, reserve));
  }
  // The control arm, 'E-empty', is C′ by construction: the reserve is declared
  // and the projection produced nothing, so `reserve = min(3, 0) = 0` and the
  // page carries exactly the note-grounded entries it carried before. If this
  // arm's numbers differ from C′'s, the difference is an artifact of the harness
  // rather than of the budget.
  return kept.filter((p, i) => kept.indexOf(p) === i);
}

function buildArm(corpus, arm, budget, reserve) {
  const pages = [];
  for (const e of corpus.entities.values()) {
    const related = relatedFor(e, corpus, arm, budget, reserve);
    const relatedBlock = related.length
      ? `\n\n## Related Entities\n\n${related.map(p => `- [[${p}|${p.split('/').pop()}]]`).join('\n')}`
      : '';
    pages.push({
      path: e.path,
      title: e.name,
      aliases: [],
      sourceSlug: e.note,
      text: e.body,
      note: e.note,
      // The body carries the Related links, which is what the graph is read from.
      body: `${e.body}${relatedBlock}`,
    });
  }
  return pages;
}

// ── The measurement ─────────────────────────────────────────────────────────

function measureArm(arm, corpus, questions, budget, reserve, seed) {
  const pages = buildArm(corpus, arm, budget, reserve);
  const pageRefs = pages.map(p => ({
    path: p.path, title: p.title, aliases: p.aliases, sourceSlug: p.sourceSlug, text: p.text,
  }));
  const terms = pages.map(p => buildPageTerms({ title: p.title, aliases: p.aliases, summary: p.text, text: p.body }));
  const corpusTerms = buildCorpusTerms(terms);
  const tables = { terms, corpus: corpusTerms };
  const allPaths = new Set(pages.map(p => p.path));
  const graph = buildGraphFromContent(
    pages.map(p => ({ path: p.path, content: p.body })),
    allPaths,
    '',
  );

  const byPath = new Map(pages.map(p => [p.path, p]));
  const edgeCount = [...graph.edges.values()].reduce((sum, list) => sum + list.length, 0);
  const crossEdges = [...graph.edges.entries()].reduce((sum, [from, list]) => {
    const fromNote = byPath.get(from)?.note;
    return sum + list.filter(to => byPath.get(to)?.note !== fromNote).length;
  }, 0);
  const rows = [];

  for (const q of questions) {
    const rng = mulberry32(seed ^ hashString(q.query));
    const matches = pprCascade(q.query, pageRefs, {
      graph,
      tables,
      rng,
      topN: K,
    });
    const loaded = matches.map(m => m.page.path);
    const relevant = new Set(q.relevant);
    const found = loaded.filter(p => relevant.has(p)).length;
    const at = loaded.findIndex(p => relevant.has(p));
    // The note the question is about: the note the first relevant page belongs
    // to. A loaded page is **cross-source** when it was born from a different
    // note — the question's own note is the one the query's marker names.
    const homeNote = byPath.get(q.relevant[0])?.note;
    rows.push({
      hit: found === relevant.size,
      found,
      total: relevant.size,
      rank: at < 0 ? Infinity : at + 1,
      crossLoaded: loaded.filter(p => {
        const note = byPath.get(p)?.note;
        return note !== undefined && homeNote !== undefined && note !== homeNote;
      }).length,
      loaded: loaded.length,
    });
  }

  // Recall@K over the relevant set, not a binary hit: the arm that finds one of
  // two relevant pages has not found the answer.
  const perQuestion = rows.map(r => r.total ? r.found / r.total : 0);
  const hits = rows.filter(r => r.hit).length;
  const shares = rows.map(r => (r.loaded ? r.crossLoaded / r.loaded : 0)).sort((a, b) => a - b);
  const median = shares.length ? shares[Math.floor(shares.length / 2)] : 0;
  return {
    arm,
    questions: rows.length,
    edgeCount,
    crossEdges,
    hits,
    meanRecall: perQuestion.length ? perQuestion.reduce((a, b) => a + b, 0) / perQuestion.length : 0,
    recall: perQuestion.length ? perQuestion.filter(v => v === 1).length / perQuestion.length : 0,
    /** Per question: did this arm find a relevant page that the other did not? */
    hitSet: new Set(rows.map((r, i) => (r.hit ? i : -1)).filter(i => i >= 0)),
    rows,
    medianCrossShare: median,
    meanCrossLoaded: rows.length ? rows.reduce((s, r) => s + r.crossLoaded, 0) / rows.length : 0,
  };
}

function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// ── The run ─────────────────────────────────────────────────────────────────

function argOf(name, fallback) {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 && process.argv[at + 1] !== undefined ? Number(process.argv[at + 1]) : fallback;
}

const seed = argOf('seed', 20261209);
const questionCount = argOf('questions', RULE_QUESTIONS);
const budget = 8;
const reserve = 3;

const corpus = buildCorpus(seed, 24, 6);
const questions = buildQuestions(corpus, questionCount);

if (questions.length < RULE_QUESTIONS) {
  console.error(`!! only ${questions.length} questions could be built — the rule is written against ${RULE_QUESTIONS}`);
  process.exit(1);
}

const cPrime = measureArm('C-prime', corpus, questions, budget, reserve, seed);
const eArm = measureArm('E', corpus, questions, budget, reserve, seed);
const control = measureArm('E-empty', corpus, questions, budget, reserve, seed);

// Criterion 1: paired, ties count as not higher.
let eHigher = 0;
let cHigher = 0;
let ties = 0;
for (let i = 0; i < questions.length; i++) {
  // Paired, per question: E's recall higher than C′'s. A tie counts as not
  // higher, which the rule says explicitly.
  const c = cPrime.rows[i].found / cPrime.rows[i].total;
  const e = eArm.rows[i].found / eArm.rows[i].total;
  if (e > c) eHigher++;
  else if (c > e) cHigher++;
  else ties++;
}

const shareOk = eArm.medianCrossShare >= PASS_SHARE_MULTIPLE * cPrime.medianCrossShare
  && eArm.meanCrossLoaded >= 1;

console.log(`\n══ Reserved cross-source budget — paired, ${questions.length} questions`);
console.log(`   corpus: ${corpus.notes.length} notes, ${corpus.entities.size} entities, ${corpus.crossPairs.length} hand-placed cross-source pairs`);
console.log(`   budget ${budget} note-grounded + ${reserve} reserved, K = ${K}, seed ${seed}`);
console.log('');
console.log(`   C′  recall@${K}: ${(cPrime.meanRecall * 100).toFixed(1)} % mean, ${(cPrime.recall * 100).toFixed(1)} % of questions fully answered  (${cPrime.hits}/${questions.length})`);
console.log(`   E   recall@${K}: ${(eArm.meanRecall * 100).toFixed(1)} % mean, ${(eArm.recall * 100).toFixed(1)} % of questions fully answered  (${eArm.hits}/${questions.length})`);
console.log('');
console.log('   The graph each arm produced — the denominators');
console.log(`      C′  ${cPrime.edgeCount} edges, of which ${cPrime.crossEdges} cross-source`);
console.log(`      E   ${eArm.edgeCount} edges, of which ${eArm.crossEdges} cross-source`);
console.log('');
console.log('   The control — the reserve declared, the projection producing nothing');
console.log(`      ${control.edgeCount} edges, ${control.crossEdges} cross-source; recall ${(control.meanRecall * 100).toFixed(1)} %`);
const controlClean = control.edgeCount === cPrime.edgeCount
  && control.meanRecall === cPrime.meanRecall
  && control.medianCrossShare === cPrime.medianCrossShare;
console.log(`      identical to C′: ${controlClean ? 'YES — the difference is the projection, not the harness' : 'NO — the harness has an artifact'}`);
console.log('');
console.log('   Criterion 1 — paired recall@K, E against C′ (ties count as not higher)');
console.log(`      E higher on ${eHigher} of ${questions.length}, C′ higher on ${cHigher}, ties ${ties}`);
console.log(`      pass needs ≥ ${PASS_RECALL_COUNT}: ${eHigher >= PASS_RECALL_COUNT ? 'PASS' : 'FAIL'}`);
console.log('');
console.log('   Criterion 3 — cross-source share of the loaded pages');
console.log(`      C′  median ${(cPrime.medianCrossShare * 100).toFixed(1)} %, mean ${cPrime.meanCrossLoaded.toFixed(2)} cross-source pages per answer`);
console.log(`      E   median ${(eArm.medianCrossShare * 100).toFixed(1)} %, mean ${eArm.meanCrossLoaded.toFixed(2)} cross-source pages per answer`);
console.log(`      pass needs E ≥ ${PASS_SHARE_MULTIPLE}× C′ and ≥ 1 cross-source page per answer: ${shareOk ? 'PASS' : 'FAIL'}`);
console.log('');
console.log('   Criterion 2 — blind preference: NOT MEASURED');
console.log('      A blind reader is a model that writes two answers and is asked which the notes');
console.log('      support better. This harness has no provider, so the number is absent rather than');
console.log('      assumed. It is the half that needs a person and a real provider.');
console.log('');
console.log(`   Verdict on the automatable half: ${eHigher >= PASS_RECALL_COUNT && shareOk ? 'PASS' : 'FAIL'}`);
console.log('');
console.log('   WHAT THIS DOES AND DOES NOT SHOW');
console.log('');
console.log('   It shows: the mechanism is real. A cross-source edge in a Related list is');
console.log('   what lets a multi-note question reach the second note at all, and the');
console.log('   reserve is what puts that edge there. Without it the second page shares');
console.log('   no term with the query and no page order can surface it.');
console.log('');
console.log('   It does NOT show: that a real vault would benefit. The corpus here was');
console.log('   built so that the cross-source partner is reachable ONLY through the');
console.log('   edge — that is what makes the measurement discriminate, and it is also');
console.log('   what makes the result nearly certain in advance. On a real vault the');
console.log('   partner may share terms with the query, and the co-citation projection');
console.log('   may produce no candidates at all; the second case is what the control');
console.log('   arm above measures, and it is the case where E collapses onto C′.');
console.log('');
console.log('   The half that decides still needs the real vault, a real provider, and a');
console.log('   blind rater. This tool is the scaffolding for that run, not a substitute');
