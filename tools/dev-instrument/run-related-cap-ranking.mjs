#!/usr/bin/env node
/**
 * What would the ranked cap remove, and what would it keep?
 *
 * #729 Phase 2's truncation order (2026-11-17) puts a **ranked cap** after the
 * gate-zero prune: the rest are ranked by the co-citation comparator chain and
 * the weakest go first. PR #1110 shipped the prune; this measures the cap.
 *
 * ## The comparator is the same computation the projection uses
 *
 * `coCitationCandidates(subject, graph)` scores a **candidate** page X for a
 * subject S:
 *
 * - `count` — how many of S's targets X also cites, i.e. `|out(S) ∩ out(X)|`
 * - `weight` — the summed weight of those shared targets
 * - `rarest` — the citing count of the rarest shared target
 * - `degree` — X's own out-degree
 * - `path` — the last resort
 *
 * The same four quantities are the evidence for a page S **already carries**:
 * the shared targets are the pages S and X both cite. The production function
 * throws those away — `alreadyLinked.has(source) → skip` — because a projection
 * never proposes a page the page already has. **A ranked cap has to score
 * exactly those pages**, so this tool computes the chain for existing entries by
 * mirroring the production loop without that one filter.
 *
 * **The mirror is checked, not assumed.** For every pair the tool scores, it
 * also asks the production function for the same page, and it counts how often
 * the two agree on the candidates they share. A drift between them is a bug in
 * one of the two, and the number is in the output.
 *
 * ## The one open reading
 *
 * The decision says *"co-assistants ascending — never the reverse direction:
 * fewer citations rarer is weaker, more citations rarer is stronger evidence"*.
 * The production chain sorts `rarest` **ascending** (`a.rarest - b.rarest`),
 * which puts the *rarer* shared target first — the sharper claim. The decision's
 * sentence reads the other way round.
 *
 * Both readings are computed, and the report says what each one would keep.
 * That difference is the decision, not a detail.
 *
 * Usage:
 *   npx tsx tools/dev-instrument/run-related-cap-ranking.mjs <wikiDir> [more ...]
 */
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { buildGraphFromContent } from '../../src/core/build-graph.ts';
import { buildCoCitationGraph, coCitationCandidates } from '../../src/core/co-citation.ts';
import { RELATED_BUDGET } from '../../src/constants.ts';

const RELATED_HEADINGS = [
  /^##\s+Related Entities\s*$/im,
  /^##\s+Related Concepts\s*$/im,
  /^##\s+相关实体\s*$/im,
  /^##\s+相关概念\s*$/im,
];
const LINK_RE = /\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]/g;

function stripFrontmatter(text) {
  return text.replace(/^---\n[\s\S]*?\n---\n?/, '');
}

function frontmatterList(raw, key) {
  const fm = raw.match(/^---\n([\s\S]*?)\n---/);
  if (!fm) return [];
  const body = fm[1];
  const out = [];
  const inline = body.match(new RegExp(`^${key}:\\s*\\[(.*)\\]\\s*$`, 'm'));
  if (inline) {
    for (const part of inline[1].split(',')) {
      const v = part.trim().replace(/^["']|["']$/g, '').trim();
      if (v) out.push(v);
    }
  }
  const block = body.match(new RegExp(`^${key}:\\s*\\n((?:\\s*-\\s*.+\\n?)+)`, 'm'));
  if (block) {
    for (const line of block[1].split('\n')) {
      const v = line.replace(/^\s*-\s*/, '').replace(/^["']|["']$/g, '').trim();
      if (v) out.push(v);
    }
  }
  return out.map(v => v.replace(/^\[\[/, '').replace(/\]\]$/, '').replace(/^sources\//, '').replace(/\.md$/, ''));
}

/** The Related entries of one page, as vault-relative paths. */
function relatedEntries(content) {
  const out = [];
  for (const heading of RELATED_HEADINGS) {
    const m = content.match(heading);
    if (!m) continue;
    const rest = content.slice(m.index + m[0].length);
    const end = rest.search(/\n##\s+/);
    const section = end < 0 ? rest : rest.slice(0, end);
    for (const link of section.matchAll(LINK_RE)) {
      out.push(link[1].trim().replace(/\.md$/, ''));
    }
  }
  return out;
}

async function loadPages(wikiDir) {
  const pages = [];
  for (const folder of ['entities', 'concepts', 'sources']) {
    let names;
    try {
      names = await readdir(join(wikiDir, folder));
    } catch {
      continue;
    }
    for (const name of names) {
      if (!name.endsWith('.md')) continue;
      const raw = await readFile(join(wikiDir, folder, name), 'utf8');
      pages.push({
        path: `${folder}/${name.replace(/\.md$/, '')}`,
        kind: folder,
        title: name.replace(/\.md$/, ''),
        sources: frontmatterList(raw, 'sources'),
        content: stripFrontmatter(raw),
      });
    }
  }
  return pages;
}

const isSourcePage = p => p.startsWith('sources/');
const targetWeight = incoming => 1 / (1 + incoming);

/**
 * The comparator chain for the pages a subject **already carries**.
 *
 * The loop mirrors `coCitationCandidates` with one filter removed: the
 * production version skips a candidate the subject already links to, because a
 * projection never proposes it. A cap has to score exactly those.
 */
function scoreExisting(subject, entries, coGraph) {
  const targets = new Set(coGraph.outgoing.get(subject) ?? []);
  const selfSources = new Set((coGraph.outgoing.get(subject) ?? []).filter(isSourcePage));
  const scores = new Map();
  for (const entry of entries) {
    scores.set(entry, { count: 0, weight: 0, rarest: Number.POSITIVE_INFINITY, degree: 0 });
  }
  for (const target of targets) {
    if (isSourcePage(target)) continue;
    const citing = coGraph.incoming.get(target) ?? [];
    const weight = targetWeight(citing.length);
    for (const shared of citing) {
      if (shared === subject) continue;
      if (isSourcePage(shared)) continue;
      const score = scores.get(shared);
      // The entry has to **cite** the shared target for the target to be a
      // co-assistant of the pair; `citing` already says it does.
      if (!score) continue;
      score.count += 1;
      score.weight += weight;
      if (citing.length < score.rarest) score.rarest = citing.length;
    }
  }
  for (const entry of entries) {
    const score = scores.get(entry);
    score.degree = (coGraph.outgoing.get(entry) ?? []).filter(t => !isSourcePage(t)).length;
    if (!Number.isFinite(score.rarest)) score.rarest = Number.POSITIVE_INFINITY;
  }
  return scores;
}

/** The chain's order, with the `rarest` key's direction as the one open reading. */
function rankEntries(entries, scores, rarestAscending) {
  return [...entries].sort((a, b) => {
    const sa = scores.get(a);
    const sb = scores.get(b);
    return sb.count - sa.count
      || sb.weight - sa.weight
      || (rarestAscending ? sa.rarest - sb.rarest : sb.rarest - sa.rarest)
      || sa.degree - sb.degree
      || (a < b ? -1 : a > b ? 1 : 0);
  });
}

function measure(vaultName, pages, ceiling) {
  const allPaths = new Set(pages.map(p => p.path));
  const graph = buildGraphFromContent(
    pages.map(p => ({ path: p.path, content: p.content })),
    allPaths,
    '',
  );
  const coGraph = buildCoCitationGraph(graph);
  const byPath = new Map(pages.map(p => [p.path, p]));
  const noteOf = p => {
    const page = byPath.get(p);
    if (!page) return null;
    if (page.kind === 'source') return page.path.replace(/^sources\//, '');
    if (page.sources.length === 0) return null;
    return page.sources.slice().sort().join('|');
  };
  const sharesNote = (a, b) => {
    const na = noteOf(a);
    const nb = noteOf(b);
    if (na === null || nb === null) return false;
    const sa = new Set(na.split('|'));
    const nb2 = new Set(nb.split('|'));
    for (const n of sa) if (nb2.has(n)) return true;
    return false;
  };

  let pagesOver = 0;
  let entriesOver = 0;
  let readingSetsDiffer = 0;
  let crossCountSum = 0;
  let crossCountN = 0;
  let sameCountSum = 0;
  let sameCountN = 0;
  let entriesTotalOnOverPages = 0;
  let crossTotalOnOverPages = 0;
  let pagesWithCrossDropped = 0;
  let crossDroppedTotal = 0;
  const detail = [];
  // Under each reading: how many cross-source entries would be dropped.
  const dropped = { ascending: 0, descending: 0 };
  const droppedCross = { ascending: 0, descending: 0 };

  for (const page of pages) {
    const entries = relatedEntries(page.content).filter(e => byPath.has(e) && !isSourcePage(e));
    if (entries.length <= ceiling) continue;
    pagesOver++;
    entriesOver += entries.length - ceiling;
    const scores = scoreExisting(page.path, entries, coGraph);
    const cuts = {};
    for (const reading of ['ascending', 'descending']) {
      const ranked = rankEntries(entries, scores, reading === 'ascending');
      const cut = ranked.slice(ceiling);
      cuts[reading] = new Set(cut);
      dropped[reading] += cut.length;
      for (const c of cut) if (!sharesNote(page.path, c)) droppedCross[reading]++;
    }
    for (const c of cuts.ascending) if (!cuts.descending.has(c)) readingSetsDiffer++;
    const rankedAsc = rankEntries(entries, scores, true);
    const kept = rankedAsc.slice(0, ceiling);
    const asc = rankedAsc.slice(ceiling);
    const crossAll = entries.filter(e => !sharesNote(page.path, e));
    const crossKept = kept.filter(e => !sharesNote(page.path, e));
    const sameKept = kept.filter(e => sharesNote(page.path, e));
    const crossDropped = asc.filter(e => !sharesNote(page.path, e));
    entriesTotalOnOverPages += entries.length;
    crossTotalOnOverPages += crossAll.length;
    // The decisive number: do the cross-source entries carry **less** evidence
    // than the same-note ones? Sum raw counts across all kept entries so every
    // entry carries equal weight (averaging per page first and dividing by
    // entry count biases the side with more entries per page downward).
    const sumCount = list => list.reduce((s2, e) => s2 + scores.get(e).count, 0);
    crossCountSum += sumCount(crossKept);
    crossCountN += crossKept.length;
    sameCountSum += sumCount(sameKept);
    sameCountN += sameKept.length;
    if (crossDropped.length > 0) {
      pagesWithCrossDropped++;
      crossDroppedTotal += crossDropped.length;
    }
    detail.push({
      path: page.path,
      size: entries.length,
      cross: crossAll.length,
      droppedAsc: asc.length,
      droppedCrossAsc: crossDropped.length,
      names: asc.slice(0, 3),
    });
  }

  // The mirror check: production's own candidates, scored by this tool's chain,
  // in the order production put them.
  //
  // The first version of this check scored the **existing** entries and asked
  // production about them — and production returned none of them, because
  // `coCitationCandidates` skips the pages a subject already links to. The
  // check therefore ran zero times and proved nothing. Asking about
  // production's candidates is the question that can be answered: the two
  // chains must order the same pages the same way.
  let checked = 0;
  let agreed = 0;
  const disagreements = [];
  for (const page of pages.slice(0, 60)) {
    const production = coCitationCandidates(page.path, coGraph);
    if (production.length < 2) continue;
    const scores = scoreExisting(page.path, production, coGraph);
    const mine = rankEntries(production, scores, true);
    checked++;
    const prodRank = new Map(production.map((p, i) => [p, i]));
    let ok = true;
    for (let i = 1; i < mine.length; i++) {
      if (prodRank.get(mine[i]) < prodRank.get(mine[i - 1])) { ok = false; break; }
    }
    if (ok) agreed++;
    else if (disagreements.length < 3) disagreements.push(page.path);
  }

  // How much evidence the chain actually has about an **existing** entry.
  let withEvidence = 0;
  let withoutEvidence = 0;
  const decisive = { count: 0, weight: 0, rarest: 0, degree: 0, path: 0 };
  for (const page of pages) {
    const entries = relatedEntries(page.content).filter(e => byPath.has(e) && !isSourcePage(e));
    if (entries.length === 0) continue;
    const scores = scoreExisting(page.path, entries, coGraph);
    for (const e of entries) {
      if (scores.get(e).count > 0) withEvidence++;
      else withoutEvidence++;
    }
    if (entries.length <= ceiling) continue;
    // Which key decided each entry's place? The one that first separates it from
    // the entry above it.
    const ranked = rankEntries(entries, scores, true);
    for (let i = 1; i < ranked.length; i++) {
      const a = scores.get(ranked[i - 1]);
      const b = scores.get(ranked[i]);
      if (a.count !== b.count) decisive.count++;
      else if (a.weight !== b.weight) decisive.weight++;
      else if (a.rarest !== b.rarest) decisive.rarest++;
      else if (a.degree !== b.degree) decisive.degree++;
      else decisive.path++;
    }
  }

  detail.sort((a, b) => b.size - a.size);
  return {
    vaultName, ceiling, pagesOver, entriesOver, dropped, droppedCross, detail,
    mirrorChecked: checked, mirrorAgreed: agreed, disagreements,
    withEvidence, withoutEvidence, decisive,
    meanCrossCount: crossCountN ? crossCountSum / crossCountN : 0,
    meanSameCount: sameCountN ? sameCountSum / sameCountN : 0,
    crossCountN,
    sameCountN,
    entriesTotalOnOverPages,
    crossTotalOnOverPages,
    pagesWithCrossDropped, crossDroppedTotal,
    // The two readings drop the same **number** of entries — the cut is the
    // same size — so what differs is *which* ones.
    readingSetsDiffer,
  };
}

function report(r) {
  const p = x => `${(x * 100).toFixed(1)} %`;
  const lines = [];
  lines.push(`\n══ ${r.vaultName}  (ceiling ${r.ceiling} note-grounded)`);
  lines.push(`   pages over the ceiling: ${r.pagesOver}`);
  lines.push(`   entries a cap would remove: ${r.entriesOver}`);
  lines.push('');
  lines.push('   The open reading — `rarest` ascending (production) against descending');
  lines.push(`      ascending:  ${r.dropped.ascending} entries dropped, of which ${r.droppedCross.ascending} are cross-source`);
  lines.push(`      descending: ${r.dropped.descending} entries dropped, of which ${r.droppedCross.descending} are cross-source`);
  lines.push('      A cross-source entry is one that carries information from another note.');
  lines.push('      Dropping those first is the failure @DocTpoint measured on the');
  lines.push('      shared-sources rank, so the reading that preserves them is the one');
  lines.push('      the cap has to use.');
  lines.push('');
  lines.push('   The mirror check — this tool’s chain against production’s');
  lines.push(`      ${r.mirrorAgreed} of ${r.mirrorChecked} pages agree on the order of production’s own candidates`);
  if (r.mirrorChecked > 0 && r.mirrorAgreed < r.mirrorChecked) {
    lines.push(`      !! the two disagree on ${r.mirrorChecked - r.mirrorAgreed} page(s) — one of them has drifted: ${r.disagreements.join(', ')}`);
  }
  lines.push('');
  lines.push('   How much evidence the chain has about an entry the page ALREADY carries');
  lines.push(`      entries with shared targets (count > 0): ${r.withEvidence}`);
  lines.push(`      entries with none (count = 0):          ${r.withoutEvidence}`);
  const total = Object.values(r.decisive).reduce((a, b) => a + b, 0) || 1;
  lines.push('      which key decided each neighbouring pair in the ranking:');
  for (const [k, v] of Object.entries(r.decisive)) {
    lines.push(`        ${k}: ${v} (${(v * 100 / total).toFixed(1)} %)`);
  }
  lines.push(`      the two readings drop the same NUMBER of entries; they differ on ${r.readingSetsDiffer}`);
  lines.push('');
  lines.push('   Would the cut take the cross-source entries first?');
  lines.push(`      mean shared-target count, cross-source entries kept (n=${r.crossCountN}): ${r.meanCrossCount.toFixed(2)}`);
  lines.push(`      mean shared-target count, same-note entries kept (n=${r.sameCountN}):    ${r.meanSameCount.toFixed(2)}`);
  lines.push(`      cross-source share on over-ceiling pages: ${r.crossTotalOnOverPages} / ${r.entriesTotalOnOverPages} (${r.entriesTotalOnOverPages ? p(r.crossTotalOnOverPages / r.entriesTotalOnOverPages) : '0.0 %'})`);
  lines.push(`      cross-source share among dropped entries: ${r.droppedCross.ascending} / ${r.dropped.ascending} (${r.dropped.ascending ? p(r.droppedCross.ascending / r.dropped.ascending) : '0.0 %'})`);
  lines.push(`      pages where a cross-source entry was dropped: ${r.pagesWithCrossDropped}, entries ${r.crossDroppedTotal}`);
  lines.push('      A lower count for the cross-source side means the rank-ordered cut');
  lines.push('      removes them first — which is the failure the shared-sources rank had.');
  lines.push('');
  lines.push('   The pages a cap would touch');
  for (const d of r.detail.slice(0, 8)) {
    lines.push(`      ${d.path}: ${d.size} entries (${d.cross} cross-source), drops ${d.droppedAsc} (${d.droppedCrossAsc} cross-source)`);
    for (const n of d.names) lines.push(`         would drop: ${n}`);
  }
  return lines.join('\n');
}

const dirs = process.argv.slice(2);
if (dirs.length === 0) {
  console.error('Usage: npx tsx tools/dev-instrument/run-related-cap-ranking.mjs <wikiDir> [more ...]');
  process.exit(1);
}

for (const dir of dirs) {
  const pages = await loadPages(dir);
  if (pages.length === 0) {
    console.error(`!! ${dir}: no pages found`);
    continue;
  }
  process.stdout.write(`${report(measure(dir.split('/').pop(), pages, RELATED_BUDGET.standard.total))}\n`);
}
