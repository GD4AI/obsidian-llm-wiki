// Issue #220 — a re-ingest refreshes the source page, so the drift scan goes quiet
// even for pages the new extraction never reached. Driven through `ingestSource`,
// because the gap only exists between two writers.

import { describe, expect, it } from 'vitest';
import { TFile } from 'obsidian';
import { createWikiEngineHarness } from '../__support__/wiki-engine-harness';
import { resolveSourceSlug } from '../../core/source-slug';
import { parseFrontmatter } from '../../core/frontmatter';
import { readSourceRevisions } from '../../core/source-revisions';
import { scanOutdatedPages } from '../../wiki/lint/scanners';
import type { LLMClient, ReindexRunState } from '../../types';

const ALPHA = 'notes/Alpha.md';
const KLOTHO = 'wiki/entities/Klotho.md';
const slug = resolveSourceSlug(ALPHA, { preserveCase: true });
const ref = `sources/${slug}`;
const V1 = '# Alpha\n\nKlotho is a transmembrane protein, see [[FGF23]].\n';
const V2_DROPS_KLOTHO = '# Alpha\n\nFGF23 regulates phosphate.\n';
const V2_KEEPS_KLOTHO = '# Alpha\n\nKlotho is a soluble hormone.\n';
const file = Object.assign(new TFile(), { path: ALPHA, basename: 'Alpha', extension: 'md' });

const extraction = (name: string, quote: string) => JSON.stringify({
  source_title: 'Alpha', summary: 'Alpha', concepts: [],
  entities: [{ name, type: 'other', summary: 'fact from Alpha', mentions_in_source: [quote] }],
});

const client = {
  createMessage: async (params: Parameters<LLMClient['createMessage']>[0]) => {
    const prompt = JSON.stringify(params.messages);
    if (!prompt.includes('fact from Alpha')) {
      if (prompt.includes('FGF23 regulates')) return extraction('FGF23', 'FGF23 regulates phosphate.');
      if (prompt.includes('soluble hormone')) return extraction('Klotho', 'Klotho is a soluble hormone.');
      if (prompt.includes('transmembrane')) return extraction('Klotho', 'Klotho is a transmembrane protein.');
      return '{"entities":[],"concepts":[]}';
    }
    if (prompt.includes('complementary')) return JSON.stringify({ strategy: 'merge', reason: 'new facts' });
    return prompt.includes('BODY') ? '## Description\nBODY-V2\n' : '---\ntype: entity\n---\n\n# Page\n\n## Description\nBODY\n';
  },
} as unknown as LLMClient;

async function reingest(v2: string, opts: { reviewed?: boolean; replace?: boolean } = {}) {
  const h = createWikiEngineHarness({
    files: { [ALPHA]: V1 },
    llmClient: client,
    settings: { wikiLanguage: 'en', slugCase: 'preserve' },
  });
  const outdated = () => scanOutdatedPages(
    new Map([...h.files].map(([path, content]) => [path, { path, basename: path, content }])), 'wiki',
  );
  const revision = (path: string) => readSourceRevisions(parseFrontmatter(h.files.get(path) ?? '') ?? {} as never).get(ref);
  await h.engine.ingestSource(file);
  const first = { outdated: outdated(), revision: revision(KLOTHO) };
  if (opts.reviewed) h.files.set(KLOTHO, (h.files.get(KLOTHO) ?? '').replace('type: entity', 'type: entity\nreviewed: true'));
  h.files.set(ALPHA, v2);
  const run: ReindexRunState = { replace: true, replaced: 0, merged: 0, skippedReviewed: 0 };
  await h.engine.ingestSource(file, opts.replace === false ? undefined : { reindex: run });
  return { h, first, outdated: outdated(), revision };
}

describe('re-ingest of an edited note (#220)', () => {
  it('reports a page the new version no longer names', async () => {
    const { first, outdated, revision } = await reingest(V2_DROPS_KLOTHO);
    expect(first.revision).toBeTruthy();
    expect(first.outdated).toEqual([]);
    expect(revision(KLOTHO)).toBe(first.revision);
    expect(outdated).toEqual([{ path: KLOTHO, sources: [ref] }]);
  });

  it('reports a reviewed page the re-ingest left untouched', async () => {
    const { outdated } = await reingest(V2_KEEPS_KLOTHO, { reviewed: true });
    expect(outdated).toEqual([{ path: KLOTHO, sources: [ref] }]);
  });

  it.each([['rebuild', true], ['plain merge', false]])('does not report a page that was rewritten (%s)', async (_name, replace) => {
    const { h, first, outdated, revision } = await reingest(V2_KEEPS_KLOTHO, { replace });
    expect(h.files.get(KLOTHO)).toContain('BODY-V2');
    expect(revision(KLOTHO)).not.toBe(first.revision);
    expect(outdated).toEqual([]);
  });

  it('does not report a page after only a link path changed', async () => {
    // Reviewed, so the re-ingest writes the source page and not this one.
    const { h, outdated } = await reingest(V1.replace('[[FGF23]]', '[[entities/FGF23]]'), { reviewed: true });
    expect(h.reports.at(-1)?.skipped).toBeFalsy();
    expect(outdated).toEqual([]);
  });
});
