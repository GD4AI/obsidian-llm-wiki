#!/usr/bin/env node
/**
 * How much work would the #729 Phase 2 gate-zero prune and the ranked cap have?
 *
 * The Phase 2 decision (2026-11-17) puts two steps in front of the truncation:
 * a **gate-zero prune** (entries that resolve to nothing) and then the
 * **ranked cap**. Both remove entries, so before either is built the question is
 * how many entries they would remove — on a real vault, not in principle.
 *
 * This measures the two populations on a real vault:
 *
 * - **gate-zero candidates** — a Related entry whose **name** answers to no page
 *   in the vault and whose path is not a page either. It points at nothing, so it
 *   is noise whatever its rank.
 * - **cap candidates** — entries on a page whose list is over the ceiling, i.e.
 *   the entries a ranked cap would have to choose between.
 *
 * It reports both, and it reports the *shape* of the over-ceiling lists, because
 * a cap that removes one entry from one page is a different change from one that
 * removes nine from four hundred.
 *
 * **Two definitions that a smaller version of this tool would get wrong.**
 *
 * *An entry is resolved by its name, not by its path.* The writer emits
 * `- [[<path>|<name>]]` and the vault resolver looks the **name** up. A path
 * that does not match today is not a dead link: `[[entities/Claude Shannon]]`
 * beside a page named `claude-shannon.md` resolves fine, and the next write
 * rewrites the path. Resolving by path reported 18.2 % of test8's entries as
 * dead; by name it is 1.3 %.
 *
 * *A Related entry may legitimately name a page that does not exist yet.* The
 * writer emits `${folder}/${slugify(name)}` for a name the vault does not hold,
 * because the page is planned. So "the target is not a file" is **not** the same
 * as "the entry is dead", and the gate-zero count here is an upper bound on what
 * a prune could remove — the planned pages are in it.
 *
 * Usage:
 *   npx tsx tools/dev-instrument/run-related-overflow.mjs <wikiDir> [more ...]
 */
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { RELATED_BUDGET } from '../../src/constants.ts';
import { slugify } from '../../src/core/slug.ts';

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

/** The `aliases:` frontmatter as a list. */
function frontmatterAliases(raw) {
  const fm = raw.match(/^---\n([\s\S]*?)\n---/);
  if (!fm) return [];
  const body = fm[1];
  const out = [];
  const inline = body.match(/^aliases:\s*\[(.*)\]\s*$/m);
  if (inline) {
    for (const part of inline[1].split(',')) {
      const v = part.trim().replace(/^["']|["']$/g, '').trim();
      if (v) out.push(v);
    }
  }
  const block = body.match(/^aliases:\s*\n((?:\s*-\s*.+\n?)+)/m);
  if (block) {
    for (const line of block[1].split('\n')) {
      const v = line.replace(/^\s*-\s*/, '').replace(/^["']|["']$/g, '').trim();
      if (v) out.push(v);
    }
  }
  return out;
}

/**
 * The Related entries of one page, as the writer's own two names.
 *
 * The writer emits `- [[<path>|<name>]]`, and the **name** is what the vault
 * resolver looks up. So an entry is alive when its name resolves to a page, and
 * the path beside it may be stale — the writer re-resolves the path on the next
 * write, so a path that does not match today is not a dead link.
 *
 * The first version of this tool resolved by path and reported 18.2 % of test8's
 * entries as dead. Every one of them was `[[entities/Claude Shannon|Claude
 * Shannon]]` against a page named `claude-shannon.md`: the path is what an
 * older writer wrote, the name resolves, and the next write fixes the path.
 */
function relatedEntries(content) {
  const out = [];
  for (const heading of RELATED_HEADINGS) {
    const m = content.match(heading);
    if (!m) continue;
    const rest = content.slice(m.index + m[0].length);
    const end = rest.search(/\n##\s+/);
    const section = end < 0 ? rest : rest.slice(0, end);
    for (const link of section.matchAll(LINK_RE)) {
      const target = link[1].trim().replace(/\.md$/, '');
      const display = link[2];
      const name = (display ?? target.slice(target.lastIndexOf('/') + 1)).trim();
      out.push({ target, name });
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
        aliases: frontmatterAliases(raw),
        content: stripFrontmatter(raw),
      });
    }
  }
  return pages;
}

function measure(vaultName, pages, ceiling, reserve) {
  // The production resolver's index: a page answers to its title and its
  // aliases, each slugified (`core/related-link-corrector.ts`).
  const pathSet = new Set(pages.map(p => p.path));
  const answerable = new Set();
  for (const page of pages) {
    for (const name of [page.title, ...page.aliases]) {
      const s = slugify(name, false);
      if (s) answerable.add(s);
    }
  }

  let entries = 0;
  let gateZero = 0;
  let pagesWithRelated = 0;
  const gateZeroSamples = [];
  const overCeiling = [];
  const histogram = new Map();

  for (const page of pages) {
    const related = relatedEntries(page.content);
    if (related.length === 0) continue;
    pagesWithRelated++;
    entries += related.length;
    for (const entry of related) {
      // Alive when the vault holds the page the name answers to, or when the
      // path itself is a page. A name that answers to nothing is the gate-zero
      // case: nothing in the vault carries it, so the link points at nothing.
      const byName = answerable.has(slugify(entry.name, false));
      const byPath = pathSet.has(entry.target);
      if (!byName && !byPath) {
        gateZero++;
        if (gateZeroSamples.length < 8) gateZeroSamples.push(`${page.path} → ${entry.target} (name: ${entry.name})`);
      }
    }
    const size = related.length;
    histogram.set(size, (histogram.get(size) ?? 0) + 1);
    if (size > ceiling) overCeiling.push({ path: page.path, size, over: size - ceiling });
  }

  overCeiling.sort((a, b) => b.over - a.over);
  const removable = overCeiling.reduce((sum, p) => sum + p.over, 0);

  return {
    vaultName,
    ceiling,
    reserve,
    totalCeiling: ceiling + reserve,
    pages: pages.length,
    pagesWithRelated,
    entries,
    gateZero,
    gateZeroShare: entries ? gateZero / entries : 0,
    gateZeroSamples,
    overCeilingPages: overCeiling.length,
    overCeilingShare: pagesWithRelated ? overCeiling.length / pagesWithRelated : 0,
    removable,
    removableShare: entries ? removable / entries : 0,
    largestOver: overCeiling.slice(0, 5),
    histogram: [...histogram.entries()].sort((a, b) => a[0] - b[0]),
  };
}

function report(r) {
  const p = x => `${(x * 100).toFixed(1)} %`;
  const lines = [];
  lines.push(`\n══ ${r.vaultName}  (ceiling ${r.ceiling} note-grounded + ${r.reserve} projection = ${r.totalCeiling}, the standard tier)`);
  lines.push(`   pages ${r.pages}, with a Related section ${r.pagesWithRelated}, entries ${r.entries}`);
  lines.push('');
  lines.push('   Gate-zero candidates — the entry resolves to nothing');
  lines.push(`      ${r.gateZero} of ${r.entries} entries (${p(r.gateZeroShare)})`);
  for (const s of r.gateZeroSamples) lines.push(`        ${s}`);
  lines.push('');
  lines.push('   Cap candidates — the list is over the ceiling');
  lines.push(`      ${r.overCeilingPages} pages over (${p(r.overCeilingShare)} of pages with a Related section)`);
  lines.push(`      entries a cap would remove: ${r.removable} (${p(r.removableShare)} of all entries)`);
  for (const o of r.largestOver) lines.push(`        ${o.path}: ${o.size} entries, ${o.over} over`);
  lines.push(`      list sizes: ${r.histogram.map(([size, n]) => `${size}×${n}`).join(' ')}`);
  return lines.join('\n');
}

const dirs = process.argv.slice(2);
if (dirs.length === 0) {
  console.error('Usage: npx tsx tools/dev-instrument/run-related-overflow.mjs <wikiDir> [more ...]');
  process.exit(1);
}

for (const dir of dirs) {
  const pages = await loadPages(dir);
  if (pages.length === 0) {
    console.error(`!! ${dir}: no pages found`);
    continue;
  }
  const budget = RELATED_BUDGET.standard;
  process.stdout.write(`${report(measure(dir.split('/').pop(), pages, budget.total, budget.crossSource))}\n`);
}
