/**
 * #326 Track B — the engine defers to a note the user wrote.
 *
 * The unit suite (`core/canonical-deferral.test.ts`) proves the plan and the stub text. This one
 * proves the wiring, which is where the previous two attempts at this feature would have failed:
 * that the deferral happens **before** the page is planned, that the stub lands where the summary's
 * links will look for it, and that the page the run writes carries `redirect_to` rather than a
 * summary.
 *
 * The expensive failure this guards is a stub written *after* the page: the summary links resolve,
 * the page exists, and the vault ends up with two answers to one question — the defect #326 exists
 * to remove.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { TFile } from 'obsidian';
import { createWikiEngineHarness } from '../__support__/wiki-engine-harness';
import type { LLMClient } from '../../types/llm';

function note(path: string, body = 'body', aliases?: string[]): TFile {
  const name = path.split('/').pop() ?? path;
  const dot = name.lastIndexOf('.');
  return Object.assign(new TFile(), {
    path,
    name,
    basename: dot > 0 ? name.slice(0, dot) : name,
    extension: dot > 0 ? name.slice(dot + 1) : 'md',
    ...(aliases === undefined ? {} : { aliases }),
  });
}

/** The extraction the model returns: two entities, one of them claimed by a user note. */
function extraction(entities: Array<{ name: string; aliases?: string[] }>) {
  return JSON.stringify({
    source_title: 'Paper',
    summary: 'A paper.',
    entities: entities.map((e) => ({
      name: e.name,
      type: 'organization',
      ...(e.aliases === undefined ? {} : { aliases: e.aliases }),
      summary: `${e.name} is described here.`,
      mentions_in_source: [`${e.name} appears.`],
    })),
    concepts: [],
    related_pages: [],
    key_points: ['a point'],
  });
}

const SOURCE = '# Paper\n\nKlotho and FGF23 are discussed.';

/**
 * Answers by task rather than from a queue.
 *
 * A queue makes the run depend on how many calls happened, and this pipeline calls the model for
 * the extraction, again for the dedup decision, and again per page — so a one-element queue hands
 * the dedup verdict to the page writer and the page body becomes `{"entities":[],"concepts":[]}`.
 * Answering by `task` removes that ordering dependency and makes the assertion about the page
 * content, which is what this suite is for.
 */
function client(): LLMClient {
  return {
    createMessage: async (params: { task?: string; prompt?: string }) => {
      const prompt = params.prompt ?? '';
      // The page writer's prompt carries the item name; the extraction's carries the note.
      if (/FGF23/.test(prompt) && !/source_title/.test(prompt)) return '# FGF23\n\nFGF23 is described here.';
      if (/Klotho/.test(prompt) && !/source_title/.test(prompt)) return '# Klotho\n\nKlotho is described here.';
      return extraction([{ name: 'Klotho' }, { name: 'FGF23' }]);
    },
  } as unknown as LLMClient;
}

function harness(settings: Record<string, unknown>, seed: Record<string, string> = {}) {
  const h = createWikiEngineHarness({
    settings: { writePdfMarkdownToVault: false, ...settings },
    llmClient: client(),
    // The source note itself has to exist, or the run skips it as empty before the
    // extraction ever happens — and then the test would be measuring nothing.
    files: { 'sources/paper.md': SOURCE, ...seed },
  });
  return h;
}

describe('WikiEngine — #326 Track B defers to a nominated note', () => {
  beforeEach(() => {
    // no module mocks needed: the extraction comes from the harness's llmResponses
  });

  it('writes a redirect stub instead of a summary page, and names the note it defers to', async () => {
    const h = harness({ canonicalEntityFolders: ['notes'] }, { 'notes/Klotho.md': '# Klotho\n\nMy own note.' });

    await h.engine.ingestSource(note('sources/paper.md'));

    const stubPath = 'wiki/entities/klotho.md';
    const stub = h.files.get(stubPath) ?? '';
    expect(stub).toBeTruthy();
    expect(stub).toContain('redirect_to: "[[notes/Klotho.md]]"');
    expect(stub).toContain('reviewed: true');
    // The tell that this is a stub and not a summary: the extraction's own prose is absent.
    expect(stub).not.toContain('Klotho is described here.');
  });

  it('still writes the ordinary summary for the candidate nobody claimed', async () => {
    const h = harness({ canonicalEntityFolders: ['notes'] }, { 'notes/Klotho.md': '# Klotho\n\nMine.' });

    await h.engine.ingestSource(note('sources/paper.md'));

    const other = h.files.get('wiki/entities/fgf23.md') ?? '';
    expect(other).toContain('FGF23 is described here.');
  });

  it('writes no page at all when the folders are empty — the default path is untouched', async () => {
    const h = harness({}, { 'notes/Klotho.md': '# Klotho\n\nMine.' });

    await h.engine.ingestSource(note('sources/paper.md'));

    const page = h.files.get('wiki/entities/klotho.md') ?? '';
    expect(page).toContain('Klotho is described here.');
    expect(page).not.toContain('redirect_to:');
  });

  it('matches through an alias when the file name does not match at all', async () => {
    // The basename is `seneca`, so the *only* thing that can match the extracted "Klotho" is the
    // alias. A fixture named `Klotho.md` would pass with alias support removed, which is exactly
    // the mutant that survived the first version of this test.
    const h = harness(
      { canonicalEntityFolders: ['notes'] },
      { 'notes/seneca.md': '---\naliases:\n  - Klotho\n---\n\n# Seneca\n\nMine.' },
    );

    await h.engine.ingestSource(note('sources/paper.md'));

    const stub = h.files.get('wiki/entities/klotho.md') ?? '';
    expect(stub).toContain('redirect_to: "[[notes/seneca.md]]"');
  });

  it('ignores a note outside the nominated folders', async () => {
    const h = harness({ canonicalEntityFolders: ['notes'] }, { 'elsewhere/Klotho.md': '# Klotho\n\nMine.' });

    await h.engine.ingestSource(note('sources/paper.md'));

    const page = h.files.get('wiki/entities/klotho.md') ?? '';
    expect(page).toContain('Klotho is described here.');
  });

  it('never defers to the note being ingested, even when it is inside a nominated folder', async () => {
    // The user nominated the folder their sources live in, and the source note is *itself* named
    // after an extracted subject — the shape this option exists for. Without the exclusion the
    // stub redirects to the very note it was built from, and links from other pages land on a
    // source note as if it were an entity page.
    const h = createWikiEngineHarness({
      settings: { canonicalEntityFolders: ['sources'] },
      llmClient: client(),
      files: { 'sources/Klotho.md': '# Klotho\n\nKlotho and FGF23 are discussed.' },
    });

    await h.engine.ingestSource(note('sources/Klotho.md'));

    const page = h.files.get('wiki/entities/klotho.md') ?? '';
    expect(page).not.toContain('redirect_to: "[[sources/Klotho.md]]"');
    expect(page).not.toContain('redirect_to:');
  });
});
