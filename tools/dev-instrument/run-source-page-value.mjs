#!/usr/bin/env node
/**
 * Does a source page help or hurt query retrieval?
 *
 * The question came from the maintainer, and it is a real one: a `wiki/sources/x`
 * page is a 100–200 word abstract plus links, while the note it was built from and
 * the entity pages it links are both more specific. If source pages only take slots
 * from better pages, they cost up to `MAX_PAGE_CONTENT_CHARS` (12,800) each for
 * nothing.
 *
 * Two measurements, because "does it help" has two directions:
 *
 * **A. Do source pages crowd out the page a user was looking for?**
 *    Query with an entity/concept page's own title — the shape "what is X". The
 *    target is that page. Compare r@10 and MRR with the source pages in the pool
 *    against a pool with them removed. If source pages crowd, removing them raises
 *    both numbers.
 *
 * **B. Do source pages cost slots without ever earning one?**
 *    For every query in A, count how often a source page lands in the top 10, and
 *    how many characters those pages would add to the answer context.
 *
 * What this does **not** measure, and the report says so: the PPR stage. Sources are
 * graph hubs, so a lexical A/B understates their value. This measures the lexical
 * stage, which is where a source page competes for a slot at all.
 *
 * Usage:
 *   npx tsx tools/dev-instrument/run-source-page-value.mjs <wikiDir> [more ...]
 *
 *   <wikiDir> is a folder containing index.md plus entities/ concepts/ sources/.
 */
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import {
  buildPageTerms, buildCorpusTerms, bm25fScore, segment, DEFAULT_FIELD_WEIGHTS,
} from '../../src/core/term-index.ts';
import { pprCascade } from '../../src/core/ppr-cascade.ts';
import { buildGraphFromContent } from '../../src/core/build-graph.ts';

const MAX_PAGE_CONTENT_CHARS = 12_800;
const K = 10;

/** One page, in the shape the production scorer wants. */
function pageKind(path) {
  // The path is `entities/<name>.md`, relative to the wiki folder, so the folder is
  // a prefix rather than an interior segment. Testing for `/entities/` found nothing
  // and reported 172 pages with 0 queries.
  if (path.startsWith('entities/')) return 'entity';
  if (path.startsWith('concepts/')) return 'concept';
  if (path.startsWith('sources/')) return 'source';
  return 'other';
}

function stripFrontmatter(text) {
  return text.replace(/^---\n[\s\S]*?\n---\n?/, '');
}

/**
 * Normalise one YAML list item to a bare path.
 *
 * Obsidian writes quoted wikilinks — `- "[[sources/x]]"` — so the quotes are outside
 * the brackets. Stripping brackets first matched nothing and every `sources:` value
 * came back as `[[sources/x]]`, which then failed every suffix comparison.
 */
function bareRef(value) {
  return value
    .trim()
    .replace(/^["']|["']$/g, '')
    .replace(/^\[\[/, '')
    .replace(/\]\]$/, '')
    .replace(/\|[^|]*$/, '')
    .trim();
}

function frontmatterValue(text, key) {
  const block = /^---\n([\s\S]*?)\n---/.exec(text);
  if (!block) return undefined;
  const hit = new RegExp(`^${key}:\\s*(.+)$`, 'm').exec(block[1]);
  return hit ? hit[1].trim().replace(/^\[\[|\]\]$/g, '').replace(/^["']|["']$/g, '') : undefined;
}

function frontmatterList(text, key) {
  const block = /^---\n([\s\S]*?)\n---/.exec(text);
  if (!block) return [];
  const lines = block[1].split('\n');
  const start = lines.findIndex(l => new RegExp(`^${key}:`).test(l));
  if (start < 0) return [];
  const inline = lines[start].replace(new RegExp(`^${key}:\\s*`), '');
  const out = [];
  if (inline.startsWith('[')) {
    for (const m of inline.matchAll(/\[\[([^\]|]+)/g)) out.push(bareRef(m[1]));
    if (out.length === 0) for (const m of inline.matchAll(/"([^"]+)"/g)) out.push(bareRef(m[1]));
    return out;
  }
  for (let i = start + 1; i < lines.length; i += 1) {
    const m = /^\s*-\s*(.+)$/.exec(lines[i]);
    if (!m) break;
    out.push(bareRef(m[1]));
  }
  return out;
}

/** The first non-empty body line that is not a heading: the index's summary line. */
function firstBodyLine(body) {
  for (const line of stripFrontmatter(body).split('\n')) {
    const t = line.trim();
    if (t.length > 0 && !t.startsWith('#')) return t.slice(0, 200);
  }
  return '';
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
      // Production's `allPaths` come from the index lines, which carry `[[entities/x]]`
      // with no extension, and the links inside pages omit it too. Keeping `.md` here
      // left `buildGraphFromContent` unable to resolve a single edge: 0 edges over 772
      // pages, so the PPR measurement ran the lexical arm three times and reported
      // 100 % each time. `file` keeps the real name for reading.
      const path = `${folder}/${name.replace(/\.md$/, '')}`;
      const raw = await readFile(join(wikiDir, folder, name), 'utf8');
      const body = stripFrontmatter(raw);
      pages.push({
        path,
        file: name,
        title: name.replace(/\.md$/, ''),
        aliases: frontmatterList(raw, 'aliases'),
        sourceSlug: frontmatterList(raw, 'sources')[0],
        kind: pageKind(path),
        summary: firstBodyLine(raw),
        body,
      });
    }
  }
  return pages;
}

/** Build the scorer's inputs once; the two pools differ only by which pages enter. */
function index(pages) {
  const terms = pages.map(p => buildPageTerms({
    title: p.title,
    aliases: p.aliases,
    summary: p.summary,
    text: p.body,
  }));
  return { terms, corpus: buildCorpusTerms(terms) };
}

function rank(query, pages, idx) {
  const qTerms = segment(query);
  const scored = [];
  for (let i = 0; i < pages.length; i += 1) {
    const score = bm25fScore(qTerms, idx.terms[i], idx.corpus, DEFAULT_FIELD_WEIGHTS);
    if (score > 0) scored.push({ page: pages[i], score });
  }
  scored.sort((a, b) => b.score - a.score || (a.page.path < b.page.path ? -1 : 1));
  return scored;
}

function mean(xs) {
  return xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length;
}

/**
 * Run both pools over every query and report the difference.
 *
 * Queries are entity and concept titles, asked as a user would. The target is the
 * page with that title, so a miss means the page could not be found by name — which
 * is the least a wiki should manage.
 */
function measure(vaultName, pages) {
  const targets = pages.filter(p => p.kind === 'entity' || p.kind === 'concept');

  const withSources = pages;
  const withoutSources = pages.filter(p => p.kind !== 'source');
  const idxWith = index(withSources);
  const idxWithout = index(withoutSources);

  const rows = [];
  for (const target of targets) {
    const query = target.title.replace(/-/g, ' ');
    const rankedWith = rank(query, withSources, idxWith);
    const rankedWithout = rank(query, withoutSources, idxWithout);

    const rankOf = ranked => {
      const at = ranked.findIndex(r => r.page.path === target.path);
      return at < 0 ? Infinity : at + 1;
    };
    const withRank = rankOf(rankedWith);
    const withoutRank = rankOf(rankedWithout);

    const topWith = rankedWith.slice(0, K);
    const sourceSlots = topWith.filter(r => r.page.kind === 'source').length;
    const sourceChars = topWith
      .filter(r => r.page.kind === 'source')
      .reduce((sum, r) => sum + Math.min(r.page.body.length, MAX_PAGE_CONTENT_CHARS), 0);

    rows.push({ query, target: target.path, withRank, withoutRank, sourceSlots, sourceChars });
  }

  const r10 = rows.filter(r => r.withRank <= K).length / rows.length;
  const r10No = rows.filter(r => r.withoutRank <= K).length / rows.length;
  const mrr = mean(rows.map(r => (r.withRank === Infinity ? 0 : 1 / r.withRank)));
  const mrrNo = mean(rows.map(r => (r.withoutRank === Infinity ? 0 : 1 / r.withoutRank)));

  const better = rows.filter(r => r.withoutRank < r.withRank).length;
  const worse = rows.filter(r => r.withoutRank > r.withRank).length;
  const same = rows.length - better - worse;

  const crowded = rows.filter(r => r.sourceSlots > 0);
  const sourceShare = pages.length === 0 ? 0 : pages.filter(p => p.kind === 'source').length / pages.length;

  return {
    vaultName,
    pages: pages.length,
    targets: rows.length,
    sourceShare,
    r10, r10No, mrr, mrrNo, better, worse, same,
    queriesWithSourceInTop10: crowded.length,
    meanSourceSlots: mean(rows.map(r => r.sourceSlots)),
    meanSourceChars: mean(rows.map(r => r.sourceChars)),
    rows,
  };
}

function report(result) {
  const p = x => `${(x * 100).toFixed(1)} %`;
  const lines = [];
  lines.push(`\n══ ${result.vaultName} — ${result.pages} pages, ${result.targets} queries`);
  lines.push(`   source pages: ${p(result.sourceShare)} of the pool`);
  lines.push('');
  lines.push('   A. Is the page a user names retrievable?');
  lines.push(`      r@10   with sources ${p(result.r10)}   without ${p(result.r10No)}   Δ ${p(result.r10No - result.r10)}`);
  lines.push(`      MRR    with sources ${result.mrr.toFixed(3)}   without ${result.mrrNo.toFixed(3)}   Δ ${(result.mrrNo - result.mrr).toFixed(3)}`);
  lines.push(`      per query: better without ${result.better}, worse without ${result.worse}, same ${result.same}`);
  lines.push('');
  lines.push('   B. Do source pages take slots?');
  lines.push(`      queries with ≥1 source page in top-10: ${result.queriesWithSourceInTop10} of ${result.targets}`);
  lines.push(`      mean source slots in top-10:           ${result.meanSourceSlots.toFixed(2)}`);
  lines.push(`      mean source chars added to context:    ${Math.round(result.meanSourceChars)}`);
  return lines.join('\n');
}

/**
 * C. Do source pages act as a bridge to the pages that came from them?
 *
 * Measurement A asks "can a user find the page they named", and a source page is
 * never the answer there — so it can only cost. This asks the other direction: if the
 * query is about what a document said, does the source page help the pages built from
 * that document come up?
 *
 * Query: the source page's own `Core Content` (its abstract), the way a user would
 * describe the paper.
 * Relevant set: every entity/concept page whose `sources:` names that source — the
 * co-citation proxy `run-real-recall.mjs` uses, because a real vault carries no
 * ground truth.
 *
 * If removing the source page from the pool drops r@10 here, it was a lexical bridge.
 * If nothing changes, it was not doing that job either.
 */
function measureBridge(vaultName, pages) {
  const sources = pages.filter(p => p.kind === 'source');
  const cited = pages.filter(p => p.kind !== 'source');
  const rows = [];

  for (const source of sources) {
    const slug = source.path.replace(/^sources\//, '');
    const relevant = cited.filter(page => (page.sourceSlug ?? '').endsWith(slug));
    if (relevant.length < 2) continue;

    // The abstract's **prose**, and the right section of it.
    //
    // Two mistakes were made here before this version, both caught by reading the
    // numbers rather than the code:
    //
    // 1. Taking the first line of the first `##` section. In a real vault that line is
    //    `- 原始文件: [[…]]`, which every source page shares, so all 22 sources matched
    //    and pushed the first relevant page from rank 1 to rank 23.
    // 2. Taking the first `##` section at all. It is `## 来源` — the file reference —
    //    not `## 核心内容`. After dropping the file line nothing was left, so every
    //    query fell under the length floor and the measurement reported "unavailable".
    //
    // So: score every section by its non-link prose and take the longest. That is the
    // abstract whatever the section is called in the user's language.
    const sections = source.body.split(/\n##\s+/).slice(1).map(section => {
      const body = section.split('\n').slice(1).join(' ');
      const prose = body
        .split(/\n/)
        .filter(line => !/^\s*-?\s*(原始文件|Original file)\s*[:：]/.test(line))
        .join(' ')
        .replace(/!?\[\[[^\]]*\]\]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      return prose;
    }).sort((a, b) => b.length - a.length);
    const query = (sections[0] ?? source.summary).slice(0, 300);
    if (query.length < 20) continue;

    const idxWith = index(pages);
    const rankedWith = rank(query, pages, idxWith);
    const withoutPool = pages.filter(p => p.kind !== 'source');
    const idxWithout = index(withoutPool);
    const rankedWithout = rank(query, withoutPool, idxWithout);

    const relevantPaths = new Set(relevant.map(r => r.path));
    const hitAt = ranked => {
      const at = ranked.findIndex(r => relevantPaths.has(r.page.path));
      return at < 0 ? Infinity : at + 1;
    };
    rows.push({
      query,
      withRank: hitAt(rankedWith),
      withoutRank: hitAt(rankedWithout),
      relevant: relevant.length,
    });
  }

  if (rows.length === 0) return null;
  const r10 = rows.filter(r => r.withRank <= K).length / rows.length;
  const r10No = rows.filter(r => r.withoutRank <= K).length / rows.length;
  return {
    vaultName, queries: rows.length, r10, r10No, rows,
    lost: rows.filter(r => r.withRank <= K && r.withoutRank > K).length,
    gained: rows.filter(r => r.withRank > K && r.withoutRank <= K).length,
  };
}

const dirs = process.argv.slice(2);
if (dirs.length === 0) {
  console.error('Usage: npx tsx tools/dev-instrument/run-source-page-value.mjs <wikiDir> [more ...]');
  process.exit(1);
}

for (const dir of dirs) {
  const pages = await loadPages(dir);
  if (pages.length === 0) {
    console.error(`No pages under ${dir} (expected entities/ concepts/ sources/).`);
    continue;
  }
  const result = measure(dir, pages);
  process.stdout.write(`${report(result)}\n`);

  const bridge = measureBridge(dir, pages);
  const q = x => `${(x * 100).toFixed(1)} %`;
  if (bridge === null) {
    process.stdout.write('\n   C. Do source pages bridge to their own pages?\n'
      + '      unavailable — no source page has two or more citing pages\n');
  } else {
    process.stdout.write('\n   C. Do source pages bridge to their own pages?\n');
    process.stdout.write(`      ${bridge.queries} queries built from a source abstract,\n`);
    process.stdout.write('      relevant set = the pages citing that source\n');
    process.stdout.write(`      r@10   with sources ${q(bridge.r10)}   without ${q(bridge.r10No)}\n`);
    process.stdout.write(`      queries that lose the hit when sources leave: ${bridge.lost}\n`);
    process.stdout.write(`      queries that gain it instead:                  ${bridge.gained}\n`);
    if (process.env.DEBUG_BRIDGE === '1') {
      for (const row of bridge.rows) {
        process.stdout.write(`        with=${row.withRank} without=${row.withoutRank} rel=${row.relevant} q="${row.query.slice(0, 40)}"\n`);
      }
    }
  }

  const ppr = measurePpr(dir, pages);
  process.stdout.write('\n   D. The PPR stage — the one the lexical numbers cannot speak for\n');
  process.stdout.write(`      graph: ${ppr.edgeCount} edges over ${pages.length} pages`
    + (ppr.edgeCount === 0 ? ' — EMPTY, so the three rows below are the lexical arm' : '') + '\n');
  process.stdout.write(`      r@10  everything                 ${q(ppr.withAll)}\n`);
  process.stdout.write(`            sources out of the POOL    ${q(ppr.poolOnly)}\n`);
  process.stdout.write(`            sources out of the GRAPH   ${q(ppr.graphGone)}\n`);
  process.stdout.write(`      MRR   everything              ${ppr.mrrAll.toFixed(3)}\n`);
  process.stdout.write(`            sources out of the POOL ${ppr.mrrPool.toFixed(3)}\n`);
  process.stdout.write(`            sources out of the GRAPH ${ppr.mrrGraph.toFixed(3)}\n`);
}

/**
 * D. The PPR stage, which is the one the measurement above cannot speak for.
 *
 * Source pages are graph hubs: every entity page from one document links
 * `[[sources/x]]`, so the source is their only common neighbour and the only path
 * between them at two hops. Removing it from the *pool* therefore also removes it
 * from the *graph*, which can cost reachability that the lexical stage never shows.
 *
 * So we measure twice, and the second run is the honest one:
 *
 * - `pool` — letters only: sources dropped from the candidate list, graph unchanged.
 * - `graph` — sources dropped from the candidate list **and** from the graph.
 *
 * If the pool-only run is unchanged and the graph run drops, sources earn their keep
 * as a hub and the answer is "keep the page, stop letting it be an answer".
 */
function measurePpr(vaultName, pages) {
  const wikiFolder = vaultName.replace(/\/$/, '').split('/').pop();
  const allPaths = new Set(pages.map(p => p.path));
  const loaded = pages.map(p => ({ path: p.path, content: p.body }));
  const graph = buildGraphFromContent(loaded, allPaths, wikiFolder);
  // A graph with no edges makes `pprCascade` fall back to the lexical arm, and then D
  // measures lex twice while looking like it measured PPR. Print the edge count so a
  // reader can tell the two apart.
  const edgeCount = [...graph.edges.values()].reduce((sum, list) => sum + list.length, 0);

  const refs = pages.map(p => ({
    path: p.path, title: p.title, aliases: p.aliases,
    sourceSlug: p.sourceSlug, text: p.body,
  }));
  const refsNoSources = refs.filter(r => !r.path.startsWith('sources/'));
  const toTable = (list) => {
    const terms = list.map(r => buildPageTerms({ title: r.title, aliases: r.aliases, summary: '', text: r.text }));
    return { terms, corpus: buildCorpusTerms(terms) };
  };
  const allTables = toTable(refs);
  const noSourceTables = toTable(refsNoSources);

  const targets = pages.filter(p => p.kind === 'entity' || p.kind === 'concept');
  const rows = [];
  for (const target of targets) {
    const query = target.title.replace(/-/g, ' ');
    const withAll = pprCascade(query, refs, { graph, topN: K, tables: allTables });
    const poolOnly = pprCascade(query, refsNoSources, { graph, topN: K, tables: noSourceTables });
    const graphGone = pprCascade(query, refsNoSources, { topN: K, tables: noSourceTables });

    const rankOf = matches => {
      const at = matches.findIndex(m => m.page.path === target.path);
      return at < 0 ? Infinity : at + 1;
    };
    rows.push({
      withAll: rankOf(withAll), poolOnly: rankOf(poolOnly), graphGone: rankOf(graphGone),
    });
  }
  const r10 = rs => rs.filter(r => r <= K).length / rows.length;
  // r@10 saturates on a healthy vault — every target lands in the top 10 in all three
  // configurations, so the number cannot separate them. MRR can, and it is the one
  // that would show a hub doing work.
  const mrr = rs => mean(rs.map(r => (r === Infinity ? 0 : 1 / r)));
  return {
    vaultName, queries: rows.length, edgeCount,
    withAll: r10(rows.map(r => r.withAll)),
    poolOnly: r10(rows.map(r => r.poolOnly)),
    graphGone: r10(rows.map(r => r.graphGone)),
    mrrAll: mrr(rows.map(r => r.withAll)),
    mrrPool: mrr(rows.map(r => r.poolOnly)),
    mrrGraph: mrr(rows.map(r => r.graphGone)),
  };
}
