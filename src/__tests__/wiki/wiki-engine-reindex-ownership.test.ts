// #785 — what a whole re-index run leaves behind, driven through `ingestSource`.
//
// `reindex-replace.test.ts` pins the rule on one `mergePage` call. These cases
// need the run: the page a second source meets may have been written by the first
// one minutes earlier, and a reviewed page is reached by two phases, not one.

import { describe, expect, it } from 'vitest';
import { TFile } from 'obsidian';
import { createWikiEngineHarness } from '../__support__/wiki-engine-harness';
import { resolveSourceSlug } from '../../core/source-slug';
import type { LLMClient, ReindexRunState } from '../../types';

const ALPHA = 'notes/Alpha.md';
const BETA = 'notes/Beta.md';
const PAGE = 'wiki/entities/Klotho.md';
const NOTES: Record<string, string> = {
  [ALPHA]: '# Alpha\n\nKlotho is a transmembrane protein.\n',
  [BETA]: '# Beta\n\nKlotho declines with age.\n',
};
const slugOf = (path: string) => resolveSourceSlug(path, { preserveCase: true });

const noteFile = (path: string) => Object.assign(new TFile(), {
  path, basename: path.split('/')[1].replace('.md', ''), extension: 'md',
});

const extraction = (note: string, quote: string) => JSON.stringify({
  source_title: note,
  summary: note,
  entities: [{ name: 'Klotho', type: 'other', summary: `fact from ${note}`, mentions_in_source: [quote] }],
  concepts: [],
});

/** A model that keeps whatever existing body it is shown, as a merge asks it to. */
const client = {
  createMessage: async (params: Parameters<LLMClient['createMessage']>[0]) => {
    const prompt = JSON.stringify(params.messages);
    const note = ['Alpha', 'Beta'].find(n => prompt.includes(`fact from ${n}`));
    if (!note) {
      if (prompt.includes('declines with age')) return extraction('Beta', 'Klotho declines with age');
      if (prompt.includes('transmembrane')) return extraction('Alpha', 'Klotho is a transmembrane protein');
      return '{"entities":[],"concepts":[]}';
    }
    if (prompt.includes('complementary')) return JSON.stringify({ strategy: 'merge', reason: 'new facts' });
    const kept = ['BODY-Alpha', 'BODY-Beta', 'BODY-OLD'].filter(b => prompt.includes(b));
    const body = `## Description\n${[...new Set([...kept, `BODY-${note}`])].join(' ')}\n`;
    return kept.length > 0
      ? body
      : `---\ntype: entity\nsources: ["[[sources/${slugOf(`notes/${note}.md`)}]]"]\n---\n\n# Klotho\n\n${body}`;
  },
} as unknown as LLMClient;

const oldPage = (extra = '') => [
  '---', 'type: entity', 'created: 2026-01-01', ...(extra ? [extra] : []),
  `sources: ["[[sources/${slugOf(ALPHA)}]]"]`, '---', '', '# Klotho', '', '## Description', 'BODY-OLD', '',
].join('\n');

async function reindex(order: string[], page?: string) {
  const h = createWikiEngineHarness({
    files: { ...NOTES, ...(page ? { [PAGE]: page } : {}) },
    llmClient: client,
    settings: { wikiLanguage: 'en', slugCase: 'preserve' },
  });
  const run: ReindexRunState = { replace: true, replaced: 0, merged: 0, skippedReviewed: 0 };
  for (const path of order) await h.engine.ingestSource(noteFile(path), { reindex: run });
  return { h, run, page: h.files.get(PAGE) ?? '' };
}

describe('re-index run — a source does not replace what another source wrote', () => {
  it.each([
    ['a page born in this run', undefined, [ALPHA, BETA]],
    ['a page born in this run, other order', undefined, [BETA, ALPHA]],
    ['an old page the first source rebuilt', oldPage(), [ALPHA, BETA]],
    ['an old page the other source reaches first', oldPage(), [BETA, ALPHA]],
  ])('%s keeps both sources', async (_name, start, order) => {
    const { page } = await reindex(order, start);
    expect(page).toContain('BODY-Alpha');
    expect(page).toContain('BODY-Beta');
  });

  it('still rebuilds the page its own source wrote', async () => {
    const { page, run } = await reindex([ALPHA], oldPage());
    expect(page).toContain('BODY-Alpha');
    expect(page).not.toContain('BODY-OLD');
    expect(run.replaced).toBe(1);
  });
});

describe('re-index run — a reviewed page', () => {
  it('is byte-identical afterwards and counted once', async () => {
    const before = oldPage('reviewed: true');
    const { h, page, run } = await reindex([BETA], before);
    expect(page).toBe(before);
    expect(h.writtenPaths).not.toContain(PAGE);
    expect(run.skippedReviewed).toBe(1);
  });
});
