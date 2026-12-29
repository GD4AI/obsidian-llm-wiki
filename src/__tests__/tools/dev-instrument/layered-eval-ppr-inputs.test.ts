// Regression tests for the #1245 review: the layered eval PPR arms must use
// the same production inputs as the query path — body text, BM25F tables and
// the five BM25F name-tier seeds — not a local approximation.

import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { selectPprSeeds } from '../../../wiki/query-engine/pipeline/select-seeds';
import { TermIndexCache } from '../../../core/term-index-cache';
import { parseFrontmatter } from '../../../core/frontmatter';
import type { PageRef } from '../../../core/ppr-cascade';

const SCRIPT = resolve(__dirname, '../../../../tools/dev-instrument/run-layered-eval.mjs');
const ESBUILD = resolve(__dirname, '../../../../node_modules/.bin/esbuild');
const TEXTS = { queryPhaseSearching: 'Searching...', queryPhaseFoundPages: 'Found {count}: {pages}' };

function runToolOnVault(files: Record<string, string>, extraArgs: string[] = []): string {
  const dir = mkdtempSync(join(tmpdir(), 'layered-eval-'));
  try {
    const bundle = join(dir, 'tool.mjs');
    execFileSync(ESBUILD, [SCRIPT, '--bundle', '--platform=node', '--format=esm', `--outfile=${bundle}`, '--log-level=error']);
    const vaultDir = join(dir, 'wiki');
    for (const [rel, content] of Object.entries(files)) {
      const full = join(vaultDir, rel);
      mkdirSync(resolve(full, '..'), { recursive: true });
      writeFileSync(full, content, 'utf8');
    }
    return execFileSync(process.execPath, [bundle, vaultDir, ...extraArgs], { encoding: 'utf8' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function dumpRankings(stdout: string): Array<{ from: string; truth: string; query: string; ranked: string[] }> {
  return stdout.split('\n')
    .filter(line => line.startsWith('RANK '))
    .map(line => JSON.parse(line.slice(5)));
}

function bodyOf(text: string): string {
  let fences = 0; const out: string[] = [];
  for (const line of text.split('\n')) {
    if (/^---\s*$/.test(line)) { fences += 1; continue; }
    if (fences < 2) continue;
    out.push(line);
  }
  return out.join('\n');
}
function summaryOf(text: string): string {
  let fences = 0;
  for (const line of text.split('\n')) {
    if (/^---\s*$/.test(line)) { fences += 1; continue; }
    if (fences < 2) continue;
    const t = line.trim();
    if (!t || t.startsWith('#') || t.startsWith('>') || t.startsWith('-') || t.startsWith('|')) continue;
    return t.slice(0, 100);
  }
  return '';
}
function outlinks(text: string): string[] {
  const s = new Set<string>(); const re = /\[\[([^\]|#]+)(?:\|[^\]]+)?\]\]/g; let m;
  while ((m = re.exec(text)) !== null) s.add(m[1].trim());
  return [...s];
}

interface FixturePage { path: string; name: string; title: string; aliases: string[]; summary: string; body: string; links: string[] }

function loadFixturePages(files: Record<string, string>): FixturePage[] {
  return Object.entries(files).map(([rel, text]) => {
    const fm = parseFrontmatter(text);
    return {
      path: rel.replace(/\.md$/, ''),
      name: rel.split('/').pop()!.replace(/\.md$/, ''),
      title: (/^#\s+(.+)$/m.exec(text)?.[1] ?? '').trim(),
      aliases: Array.isArray(fm?.aliases) ? fm.aliases.map(String) : [],
      summary: summaryOf(text),
      body: bodyOf(text),
      links: outlinks(text),
    };
  }).sort((a, b) => (a.path < b.path ? -1 : 1));
}

/** The production ranking for one dumped question, rebuilt from the same files. */
async function productionRanking(files: Record<string, string>, q: { from: string; truth: string; query: string }): Promise<string[]> {
  const pages = loadFixturePages(files);
  const byName = new Map<string, FixturePage>();
  for (const p of pages) { if (!byName.has(p.name)) byName.set(p.name, p); byName.set(p.path, p); }
  const refs: PageRef[] = pages.map(p => ({
    path: p.path, title: p.title, aliases: p.aliases, summary: p.summary, text: p.body,
  }));
  const edges = new Map<string, string[]>(pages.map(p => [
    p.path, [...p.links].map(t => byName.get(t)?.path).filter((t): t is string => Boolean(t)),
  ]));
  // The arm evaluates the no-truth-edge graph. Keep every other edge.
  edges.set(q.from, (edges.get(q.from) ?? []).filter(t => t !== q.truth));
  const res = await selectPprSeeds(
    q.query, refs, { nodes: pages.map(p => p.path), edges }, undefined,
    { model: 'm' }, TEXTS, undefined,
    { cache: new TermIndexCache(), indexContent: 'layered-eval' },
  );
  return res.matches.map(m => m.page.path);
}

// The old test caught missing body text but still passed when the two `tables`
// lines were removed. A repeated body changes the BM25F order but not the
// substring order, so this fixture fails without the tables.
const tablesFixture: Record<string, string> = {
  'concepts/asker.md': '---\ntype: concept\n---\n# Asker page\n\nfoo\n\nSee [[concepts/truth]].\n',
  'concepts/truth.md': '---\ntype: concept\n---\n# Truth page\n\nnothing here\n',
  'concepts/a-single.md': '---\ntype: concept\n---\n# foo\n\nunrelated\n',
  'concepts/z-repeat.md': '---\ntype: concept\n---\n# foo\n\nfoo foo foo foo foo foo foo foo foo foo\n',
};

// The old tool took three substring seeds. Production takes five BM25F seeds;
// the walk from p4/p5 reaches the truth page only with the production seeds.
const seedsFixture: Record<string, string> = {
  'concepts/asker.md': '---\ntype: concept\n---\n# Asker page\n\nalpha beta gamma delta epsilon\n\nSee [[concepts/truth]].\n',
  'concepts/truth.md': '---\ntype: concept\n---\n# Truth page\n\nnothing here\n',
  'concepts/p1.md': '---\ntype: concept\n---\n# alpha\n\nalpha beta gamma delta epsilon\n',
  'concepts/p2.md': '---\ntype: concept\n---\n# beta\n\nalpha beta gamma delta epsilon\n',
  'concepts/p3.md': '---\ntype: concept\n---\n# gamma\n\nalpha beta gamma delta epsilon\n',
  'concepts/p4.md': '---\ntype: concept\n---\n# delta\n\nTruth page\n\nSee [[concepts/truth]].\n',
  'concepts/p5.md': '---\ntype: concept\n---\n# epsilon\n\nTruth page\n\nSee [[concepts/truth]].\n',
};

// A page that can only be reached by its alias. When the seed selector finds
// nothing, `pprCascade` falls back to lexical seeds, so this fixture catches
// missing aliases in the BM25F tables (not in the seed selector alone).
const aliasesFixture: Record<string, string> = {
  'concepts/asker.md': '---\ntype: concept\n---\n# Asker page\n\nfoo\n\nSee [[concepts/truth]].\n',
  'concepts/truth.md': '---\ntype: concept\n---\n# Truth page\n\nnothing here\n',
  'concepts/alias-page.md': '---\ntype: concept\naliases:\n  - foo\n---\n# Alias page\n\nunrelated\n',
};

// With a valid title-match seed (`concepts/bar`), `pprCascade` never triggers
// its empty-seed fallback — so removing aliases from the seed selector drops
// `concepts/alias-page` from the seeds and fails to reach `concepts/reached`.
const aliasSeedFixture: Record<string, string> = {
  'concepts/asker.md': '---\ntype: concept\n---\n# Asker page\n\nfoo bar\n\nSee [[concepts/truth]].\n',
  'concepts/truth.md': '---\ntype: concept\n---\n# Truth page\n\nnothing here\n',
  'concepts/bar.md': '---\ntype: concept\n---\n# bar\n\nplain\n\nSee [[concepts/asker]].\n',
  'concepts/alias-page.md': '---\ntype: concept\naliases:\n  - foo\n---\n# Alias page\n\nunrelated\n\nSee [[concepts/reached]].\n',
  'concepts/reached.md': '---\ntype: concept\n---\n# Reached page\n\nsomething else\n',
};

describe('run-layered-eval PPR parity (#1245 review)', () => {
  it('lets the no-edge PPR arm find a body-only match', () => {
    const out = runToolOnVault({
      'concepts/alpha.md': '---\ntype: concept\n---\n# Alpha concept\n\nalpha unique bodyterm connection\n\nSee [[concepts/beta]].\n',
      'concepts/beta.md': '---\ntype: concept\n---\n# Beta concept\n\nbeta other summary\n\nunique bodyterm connection\n',
    });
    const all = out.split('── ALL (n=1) ──')[1]?.split('── CROSS-source')[0] ?? '';
    const pprLine = all.split('\n').find(line => line.trim().startsWith('ppr 0.30/10')) ?? '';
    expect(pprLine).not.toBe('');
    expect(pprLine).toMatch(/1\.000 \[1\.000,1\.000\] 1\.000 \[1\.000,1\.000\]/);
  });

  it('matches selectPprSeeds when the BM25F tables change the order', async () => {
    const out = runToolOnVault(tablesFixture, ['--dump-arm', 'ppr 0.30/10']);
    const dumps = dumpRankings(out);
    expect(dumps).toHaveLength(1);
    expect(dumps[0].ranked[0]).toBe('concepts/z-repeat');
    expect(dumps[0].ranked).toEqual(await productionRanking(tablesFixture, dumps[0]));
  });

  it('matches selectPprSeeds when production seeds change the walk', async () => {
    const out = runToolOnVault(seedsFixture, ['--dump-arm', 'ppr 0.30/10']);
    const dumps = dumpRankings(out);
    expect(dumps).toHaveLength(1);
    expect(dumps[0].ranked).toContain('concepts/truth');
    expect(dumps[0].ranked).toEqual(await productionRanking(seedsFixture, dumps[0]));
  });

  it('reads frontmatter aliases like the query path does', async () => {
    const out = runToolOnVault(aliasesFixture, ['--dump-arm', 'ppr 0.30/10']);
    const dumps = dumpRankings(out);
    expect(dumps).toHaveLength(1);
    expect(dumps[0].ranked).toContain('concepts/alias-page');
    expect(dumps[0].ranked).toEqual(await productionRanking(aliasesFixture, dumps[0]));
  });

  it('seeds from frontmatter aliases like the query path does', async () => {
    const out = runToolOnVault(aliasSeedFixture, ['--dump-arm', 'ppr 0.30/10']);
    const dumps = dumpRankings(out);
    const q = dumps.find(d => d.from === 'concepts/asker');
    expect(q).toBeDefined();
    expect(q!.ranked).toContain('concepts/reached');
    expect(q!.ranked).toEqual(await productionRanking(aliasSeedFixture, q!));
  });
});
