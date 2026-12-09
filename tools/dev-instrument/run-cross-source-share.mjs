#!/usr/bin/env node
/**
 * Does the vault's link graph have cross-source structure?
 *
 * Issue #729 opened on one number: **95 % of the Related edges connect pages born
 * from the same note.** Plain co-occurrence reproduces 94.5 % of them. That is a
 * property of the *extraction prompt* — `prompts/ingestion.ts:27` asks for entities
 * "mentioned in the same context as this item … extracted from this same source
 * file" — and the write path can confirm a name but never discover one.
 *
 * Phase 1 (M0, the co-citation projection, PR #781) is merged. This tool measures
 * what the graph looks like now, so the Phase 2 decision is made on numbers rather
 * than on the prompt text.
 *
 * ## What it measures
 *
 * **1. Intra-source edge share.** For every edge `A → B`, are A and B born from the
 *    same note? The share of edges that are *not* is the cross-source share. This is
 *    the number #729 is named after: the target is a cross-source share that is
 *    materially above zero, not a specific figure.
 *
 * **2. Cross-source reach.** For every page, how many cross-source pages are within
 *    two hops? A graph can have many cross-source edges and still be a set of small
 *    clusters — the reach number says whether the structure is *connected*.
 *
 * **3. Related-list composition.** What share of the entries on a page's `## Related
 *    Entities` / `## Related Concepts` sections came from a cross-source page? This
 *    is what the reserved budget is supposed to move, and it is the closest thing
 *    here to the thing Phase 2 will change.
 *
 * ## What it cannot measure, and says so
 *
 * - **It does not measure recall.** Nothing here says whether a query finds the
 *   right page. #729's Phase 2 pass condition is a paired sign test of arm E
 *   against arm C′ over 20 multi-source questions, blind-rated — that needs a
 *   person and a provider, not a script.
 * - **"Born from the same note" is read from the `sources:` frontmatter.** A page
 *   with two sources counts as multi-source and its edges count as cross-source.
 *   That is generous to the cross-source side: the count below is an upper bound on
 *   the real cross-source structure.
 * - **A page with no `sources:` field is treated as its own note.** It is neither
 *   same-source nor cross-source with anything, and its edges are counted separately
 *   and reported, so the share is not silently inflated.
 *
 * Usage:
 *   npx tsx tools/dev-instrument/run-cross-source-share.mjs <wikiDir> [more ...]
 */
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { buildGraphFromContent } from '../../src/core/build-graph.ts';

/** The Related section headings, in both spellings the plugin writes. */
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

/**
 * The `sources:` frontmatter as a list of slugs.
 *
 * The value is a wikilink, not a bare name: `- "[[sources/plugin-guidelines_6da145]]"`.
 * The first version of this tool read the raw string, so every page's note key was
 * `[[sources/xxx]]` and never matched anything — the whole cross-note share came
 * out as the orphan bucket, which is what the first run reported.
 *
 * So the wikilink wrapper and the `sources/` prefix both come off. What is left is
 * the slug, and a slug is what a source page's own path ends with.
 */
function frontmatterList(raw, key) {
  const fm = raw.match(/^---\n([\s\S]*?)\n---/);
  if (!fm) return [];
  const body = fm[1];
  const raw1 = [];
  const inline = body.match(new RegExp(`^${key}:\\s*\\["([^"]*)"\\]\\s*$`, 'm'));
  if (inline) raw1.push(inline[1]);
  const block = body.match(new RegExp(`^${key}:\\s*\\n((?:\\s*-\\s*.+\\n?)+)`, 'm'));
  if (block) {
    for (const line of block[1].split('\n')) {
      const value = line.replace(/^\s*-\s*/, '').trim();
      if (value) raw1.push(value);
    }
  }
  if (raw1.length === 0) {
    const single = body.match(new RegExp(`^${key}:\\s*(.+)$`, 'm'));
    if (single) raw1.push(single[1].trim());
  }
  return raw1
    .map(v => v.replace(/^["']|["']$/g, '').trim())
    .map(v => v.replace(/^\[\[/, '').replace(/\]\]$/, ''))
    .map(v => v.replace(/^sources\//, ''))
    .map(v => v.replace(/\.md$/, ''))
    .filter(Boolean);
}

/**
 * The note a page was born from, as a **set**.
 *
 * Two pages are from the same note when their note sets **intersect**. That rule
 * handles the three shapes the vault actually holds:
 *
 * - A page built from one note: `{plugin-guidelines}`.
 * - A page merged from five notes: `{developer-policies, plugin-guidelines, …}`.
 * - A **source page is the note itself**, so its set is `{its own slug}` — without
 *   that, every edge from a source page to one of its entity pages counted as
 *   cross-note, which is the one relation that cannot be cross-note.
 *
 * An earlier version compared whole sets for equality, and a five-note merged page
 * then shared a note with nothing at all: its edges were classified cross-note
 * when they were the opposite. Intersection is what "born from the same note"
 * means when a note can feed a page through more than one path.
 *
 * A page with no note at all gets the empty set, and the caller counts its edges
 * separately rather than classifying them either way.
 */
function noteSet(page) {
  if (page.kind === 'source') return new Set([page.path.replace(/^sources\//, '')]);
  return new Set(page.sources);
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
      const path = `${folder}/${name.replace(/\.md$/, '')}`;
      pages.push({
        path,
        kind: folder,
        title: name.replace(/\.md$/, ''),
        sources: frontmatterList(raw, 'sources'),
        content: stripFrontmatter(raw),
      });
    }
  }
  return pages;
}

/** The Related entries of one page, as vault-relative paths. */
function relatedEntries(page, pathByTitle) {
  const out = [];
  for (const heading of RELATED_HEADINGS) {
    const m = page.content.match(heading);
    if (!m) continue;
    const rest = page.content.slice(m.index + m[0].length);
    // The section ends at the next `## ` heading.
    const end = rest.search(/\n##\s+/);
    const section = end < 0 ? rest : rest.slice(0, end);
    for (const link of section.matchAll(LINK_RE)) {
      const target = link[1].trim().replace(/\.md$/, '');
      const resolved = pathByTitle.get(target) ?? pathByTitle.get(target.split('/').pop());
      if (resolved) out.push(resolved);
    }
  }
  return out;
}

function report(result) {
  const p = x => `${(x * 100).toFixed(1)} %`;
  const lines = [];
  lines.push(`\n══ ${result.vaultName}`);
  lines.push(`   pages: ${result.pages}  (entities ${result.byKind.entities}, concepts ${result.byKind.concepts}, sources ${result.byKind.sources})`);
  lines.push(`   pages with a note key: ${result.pagesWithNote} of ${result.pages}`);
  lines.push('');
  lines.push('   1. Intra-source edge share — every link in the vault');
  lines.push(`      edges: ${result.edges.total}`);
  lines.push(`        same note:  ${result.edges.same}  (${p(result.edges.sameShare)})`);
  lines.push(`        cross-note: ${result.edges.cross}  (${p(result.edges.crossShare)})`);
  lines.push(`        no note key: ${result.edges.orphan}  (${p(result.edges.orphanShare)})`);
  lines.push('   1b. The same, over Related edges only — the relation #729 is about');
  lines.push(`      edges: ${result.edges.relatedTotal}`);
  lines.push(`        same note:  ${result.edges.relSame}  (${p(result.edges.relSameShare)})`);
  lines.push(`        cross-note: ${result.edges.relCross}  (${p(result.edges.relCrossShare)})`);
  lines.push(`        no note key: ${result.edges.relOrphan}  (${p(result.edges.relOrphanShare)})`);
  if (result.edges.total === 0) {
    lines.push('      !! no edges at all — the graph did not build, so every number below is empty');
  }
  if (result.edges.relatedTotal === 0) {
    lines.push('      !! no Related edges — the sections did not parse, so 1b is empty');
  }
  lines.push('');
  lines.push('   2. Cross-source reach');
  lines.push(`      pages with ≥1 cross-note neighbour:      ${result.reach.direct} of ${result.pagesWithNote}`);
  lines.push(`      pages with a cross-note page ≤2 hops:    ${result.reach.twoHop}`);
  lines.push(`      largest cross-note cluster:              ${result.reach.largestCluster} pages`);
  lines.push('');
  lines.push('   3. Related-list composition');
  lines.push(`      pages with a Related section:   ${result.related.pagesWithRelated}`);
  lines.push(`      Related entries total:          ${result.related.entries}`);
  lines.push(`        pointing at a cross-note page: ${result.related.crossEntries}  (${p(result.related.crossShare)})`);
  lines.push(`      pages whose list is only cross-note: ${result.related.allCrossPages}`);
  return lines.join('\n');
}

function measure(vaultName, wikiDir, pages) {
  const allPaths = new Set(pages.map(p => p.path));
  const byPath = new Map(pages.map(p => [p.path, p]));
  const pathByTitle = new Map();
  for (const p of pages) {
    pathByTitle.set(p.path, p.path);
    pathByTitle.set(p.title, p.path);
  }

  const noteOf = new Map(pages.map(p => [p.path, noteSet(p)]));
  // A page has a note when it names one, or when it *is* one.
  const hasNote = new Map(pages.map(p => [p.path, p.kind === 'source' || p.sources.length > 0]));
  /**
   * Do two pages share at least one note?
   *
   * An empty set shares nothing — so a page with no note is never same-note with
   * anything. The caller has already routed those edges to the orphan bucket, and
   * this keeps the two answers from disagreeing.
   */
  const sharesNote = (a, b) => {
    const setA = noteOf.get(a);
    const setB = noteOf.get(b);
    if (setA.size === 0 || setB.size === 0) return false;
    for (const note of setA) if (setB.has(note)) return true;
    return false;
  };

  // 1. Edge classification.
  //
  // Two graphs live in the same file, and conflating them is what made an earlier
  // run of this tool report 29 % cross-note Related entries. The vault link graph
  // carries **two kinds of edge**:
  //
  // - **Related edges** — entity → entity / concept, the relation #729 is about.
  // - **Provenance edges** — source page → its entity pages, plus a page's
  //   "mentions in source" footnote back to the source.
  //
  // The provenance edges are same-note by construction, so counting them inflated
  // the same-note share and made the cross-note share look like a property of the
  // *links* when it is a property of the *Related lists*. They are counted here and
  // reported apart, and the cross-note share is reported for each graph separately.
  const graph = buildGraphFromContent(
    pages.map(p => ({ path: p.path, content: p.content })),
    allPaths,
    '',
  );
  const relatedTargetsOf = new Map();
  for (const page of pages) {
    relatedTargetsOf.set(page.path, new Set(relatedEntries(page, pathByTitle)));
  }

  let same = 0;
  let cross = 0;
  let orphan = 0;
  let relSame = 0;
  let relCross = 0;
  let relOrphan = 0;
  const crossAdjacency = new Map();
  for (const [from, targets] of graph.edges) {
    const relatedTargets = relatedTargetsOf.get(from) ?? new Set();
    for (const to of targets) {
      const isRelated = relatedTargets.has(to);
      if (!hasNote.get(from) || !hasNote.get(to)) {
        orphan++;
        if (isRelated) relOrphan++;
        continue;
      }
      const sameNote = sharesNote(from, to);
      if (sameNote) {
        same++;
        if (isRelated) relSame++;
      } else {
        cross++;
        if (isRelated) relCross++;
        if (!crossAdjacency.has(from)) crossAdjacency.set(from, new Set());
        crossAdjacency.get(from).add(to);
      }
    }
  }
  const total = same + cross + orphan;
  const relTotal = relSame + relCross + relOrphan;

  // 2. Reach: direct cross-note neighbours, and two-hop via the cross-note graph.
  const direct = crossAdjacency.size;
  const twoHopSet = new Set();
  for (const [from, targets] of crossAdjacency) {
    twoHopSet.add(from);
    for (const mid of targets) {
      for (const to of crossAdjacency.get(mid) ?? []) {
        twoHopSet.add(from);
        twoHopSet.add(mid);
        twoHopSet.add(to);
      }
    }
  }
  // The largest connected component of the cross-note graph, by undirected adjacency.
  const undirected = new Map();
  for (const [from, targets] of crossAdjacency) {
    if (!undirected.has(from)) undirected.set(from, new Set());
    for (const to of targets) {
      if (!undirected.has(to)) undirected.set(to, new Set());
      undirected.get(from).add(to);
      undirected.get(to).add(from);
    }
  }
  let largestCluster = 0;
  const seen = new Set();
  for (const start of undirected.keys()) {
    if (seen.has(start)) continue;
    let size = 0;
    const stack = [start];
    seen.add(start);
    while (stack.length) {
      const node = stack.pop();
      size++;
      for (const next of undirected.get(node) ?? []) {
        if (!seen.has(next)) {
          seen.add(next);
          stack.push(next);
        }
      }
    }
    if (size > largestCluster) largestCluster = size;
  }

  // 3. Related-list composition.
  let pagesWithRelated = 0;
  let entries = 0;
  let crossEntries = 0;
  let allCrossPages = 0;
  for (const page of pages) {
    const related = relatedEntries(page, pathByTitle);
    if (related.length === 0) continue;
    pagesWithRelated++;
    entries += related.length;
    let cross = 0;
    for (const target of related) {
      const targetPage = byPath.get(target);
      if (!targetPage || !hasNote.get(target)) continue;
      if (!sharesNote(page.path, target)) cross++;
    }
    crossEntries += cross;
    if (cross === related.length) allCrossPages++;
  }

  return {
    vaultName,
    pages: pages.length,
    byKind: {
      entities: pages.filter(p => p.path.startsWith('entities/')).length,
      concepts: pages.filter(p => p.path.startsWith('concepts/')).length,
      sources: pages.filter(p => p.path.startsWith('sources/')).length,
    },
    pagesWithNote: pages.filter(p => hasNote.get(p.path)).length,
    edges: {
      total, same, cross, orphan,
      sameShare: total ? same / total : 0,
      crossShare: total ? cross / total : 0,
      orphanShare: total ? orphan / total : 0,
      relatedTotal: relTotal,
      relSame, relCross, relOrphan,
      relSameShare: relTotal ? relSame / relTotal : 0,
      relCrossShare: relTotal ? relCross / relTotal : 0,
      relOrphanShare: relTotal ? relOrphan / relTotal : 0,
    },
    reach: { direct, twoHop: twoHopSet.size, largestCluster },
    related: {
      pagesWithRelated, entries, crossEntries,
      crossShare: entries ? crossEntries / entries : 0,
      allCrossPages,
    },
  };
}

const dirs = process.argv.slice(2);
if (dirs.length === 0) {
  console.error('Usage: npx tsx tools/dev-instrument/run-cross-source-share.mjs <wikiDir> [more ...]');
  process.exit(1);
}

for (const dir of dirs) {
  const pages = await loadPages(dir);
  if (pages.length === 0) {
    console.error(`!! ${dir}: no pages found — the folder does not hold entities/, concepts/ or sources/`);
    continue;
  }
  const result = measure(dir.split('/').pop(), dir, pages);
  process.stdout.write(`${report(result)}\n`);
}
