// A merge keeps the sections the page already has, whatever type this source
// extracted the name as. Runs through `ingestSource`, because the type and the
// page only part ways in the resolution and related-page steps before the merge.

import { describe, expect, it } from 'vitest';
import { TFile } from 'obsidian';
import { createWikiEngineHarness } from '../__support__/wiki-engine-harness';
import { getMergeSectionSchema, getPageSectionSchema } from '../../wiki/system-prompts';
import type { LLMClient, LLMWikiSettings } from '../../types';

const NOTE = 'notes/B.md';
const CONCEPT = 'wiki/concepts/Autophagy.md';
const ENTITY = 'wiki/entities/Autophagy.md';

const CONCEPT_BODY = [
  '## Definition',
  'DEF-TEXT the cell digests its own parts.',
  '',
  '## Key Characteristics',
  '- KEY-TEXT lysosome',
  '',
  '## Applications',
  '- APP-TEXT fasting',
  '',
].join('\n');

const page = (type: string, body: string) =>
  `---\ntype: ${type}\ncreated: 2026-01-01\nsources: ["[[sources/old_aaaaaa]]"]\n---\n\n# Autophagy\n\n${body}`;

interface Run {
  path: string;
  content: string;
  extractedAs: 'entities' | 'concepts';
  /** The reply to every body rewrite: the page as a faithful model returns it. */
  rewrite: string;
  /** The type the source gives the name. */
  type?: string;
  /** The dedup verdict, when the name should match the page across folders. */
  classification?: 'entity' | 'concept';
  /** Give the host a link-safe rename, so a classification decision moves the page. */
  canMove?: boolean;
}

async function ingest(run: Run) {
  const oldText = run.content.includes('DEF-TEXT') ? 'DEF-TEXT' : 'DESC-TEXT';
  const rewritePrompts: string[] = [];
  const client = {
    createMessage: async (request: { messages: unknown }) => {
      const prompt = JSON.stringify(request.messages);
      if (prompt.includes('FACTB')) {
        if (prompt.includes('complementary')) return '{"strategy":"merge","reason":"x"}';
        if (prompt.includes(oldText)) {
          rewritePrompts.push(prompt);
          return run.rewrite;
        }
        if (run.classification && prompt.includes('classification')) {
          return JSON.stringify({ match: true, path: run.path, classification: run.classification });
        }
        return '## Description\nA new page.\n';
      }
      if (!prompt.includes('slows with age')) return '{"entities":[],"concepts":[]}';
      return JSON.stringify({
        source_title: 'B', summary: 'B', entities: [], concepts: [],
        [run.extractedAs]: [{ name: 'Autophagy', type: run.type ?? 'other', summary: 'FACTB', mentions_in_source: ['Autophagy slows with age'] }],
      });
    },
  } as unknown as LLMClient;
  const h = createWikiEngineHarness({
    files: { [NOTE]: '# B\n\nAutophagy slows with age.\n', [run.path]: run.content },
    settings: { wikiLanguage: 'en', slugCase: 'preserve' },
    llmClient: client,
  });
  if (run.canMove) {
    Object.assign(h.app.fileManager, {
      renameFile: async (file: TFile, to: string) => {
        h.files.set(to, h.files.get(file.path) ?? '');
        h.files.delete(file.path);
      },
    });
  }
  await h.engine.ingestSource(Object.assign(new TFile(), { path: NOTE, basename: 'B', extension: 'md' }));
  return { files: h.files, rewritePrompts };
}

function expectConceptTextKept(content: string | undefined) {
  expect(content).toMatch(/^## Definition\s+DEF-TEXT/m);
  expect(content).toMatch(/^## Key Characteristics\s+- KEY-TEXT/m);
  expect(content).toMatch(/^## Applications\s+- APP-TEXT/m);
}

describe('a merge keeps the sections the page already has', () => {
  it('concept page, the source extracts the name as an entity and a second page is created', async () => {
    const { files, rewritePrompts } = await ingest({
      path: CONCEPT, content: page('concept', CONCEPT_BODY), extractedAs: 'entities', rewrite: CONCEPT_BODY,
    });
    expect(rewritePrompts.length).toBeGreaterThan(0);
    expect(files.has(ENTITY)).toBe(true);
    expectConceptTextKept(files.get(CONCEPT));
  });

  it('concept page, extracted as an entity, matched as the same page', async () => {
    const { files, rewritePrompts } = await ingest({
      path: CONCEPT, content: page('concept', CONCEPT_BODY), extractedAs: 'entities', rewrite: CONCEPT_BODY,
      classification: 'concept',
    });
    expect(files.has(ENTITY)).toBe(false);
    expectConceptTextKept(files.get(CONCEPT));
    // The rewrite is asked for the sections of the page, not of the extraction.
    expect(rewritePrompts[0]).toContain('## Definition');
    expect(rewritePrompts[0]).not.toContain('## Description');
  });

  it('concept page that the classification moves to entities/', async () => {
    const { files } = await ingest({
      path: CONCEPT, content: page('concept', CONCEPT_BODY), extractedAs: 'entities', rewrite: CONCEPT_BODY,
      classification: 'entity', canMove: true,
    });
    expect(files.has(CONCEPT)).toBe(false);
    expectConceptTextKept(files.get(ENTITY));
  });

  it('puts the concept sections of a moved page back when the rewrite drops them', async () => {
    const { files } = await ingest({
      path: ENTITY, content: page('entity', CONCEPT_BODY), extractedAs: 'entities',
      rewrite: '## Description\nA rewrite that follows the entity prompt.\n',
    });
    expectConceptTextKept(files.get(ENTITY));
  });

  it.each([
    ['matched as the same page', 'concept' as const],
    ['updated as a related page', undefined],
  ])('concept page, extracted as an entity, %s: gets no entity type as a tag', async (_route, classification) => {
    const { files, rewritePrompts } = await ingest({
      path: CONCEPT, content: page('concept', CONCEPT_BODY), extractedAs: 'entities', rewrite: CONCEPT_BODY,
      type: 'organization', classification,
    });
    expect(rewritePrompts.length).toBeGreaterThan(0);
    expect(files.get(CONCEPT)).not.toContain('organization');
  });

  it('entity page, extracted as a concept: Description keeps its name', async () => {
    const body = '## Description\nDESC-TEXT a protein.\n';
    const { files } = await ingest({
      path: ENTITY, content: page('entity', body), extractedAs: 'concepts', rewrite: body,
      classification: 'entity',
    });
    expect(files.get(ENTITY)).toMatch(/^## Description\s+DESC-TEXT/m);
    expect(files.get(ENTITY)).not.toContain('## Definition');
  });
});

describe('getMergeSectionSchema', () => {
  const settings = { wikiLanguage: 'en' } as LLMWikiSettings;

  it('is the page-type schema when the page carries nothing else', () => {
    expect(getMergeSectionSchema(settings, 'entity', '## Description\nX\n')).toEqual(getPageSectionSchema(settings, 'entity'));
    expect(getMergeSectionSchema(settings, 'entity', '')).toEqual(getPageSectionSchema(settings, 'entity'));
  });

  it('does not add sections the page does not have, and no unknown ones', () => {
    const schema = getMergeSectionSchema(settings, 'entity', '## Definition\nX\n\n## Active Tag Vocabulary\nY\n');
    expect(schema.labels).toContain('Definition');
    expect(schema.labels).not.toContain('Applications');
    expect(schema.labels).not.toContain('Active Tag Vocabulary');
  });

  // Each heading is within the snap distance of the label of a source page
  // (Source, Quelle, Fonte, Bron), which no entity or concept page has.
  it.each([
    ['en', 'Sources'],
    ['de', 'Quellen'],
    ['pt', 'Notes'],
    ['nl', 'Bio'],
  ])('%s: does not take "## %s" for a label of another page type', (wikiLanguage, heading) => {
    const lang = { wikiLanguage } as LLMWikiSettings;
    for (const pageType of ['entity', 'concept'] as const) {
      expect(getMergeSectionSchema(lang, pageType, `## ${heading}\nX\n`)).toEqual(getPageSectionSchema(lang, pageType));
    }
  });

  it('ko: does not take New Information for Definition', () => {
    const ko = { wikiLanguage: 'ko' } as LLMWikiSettings;
    expect(getMergeSectionSchema(ko, 'entity', '## 새 정보 (B)\nX\n')).toEqual(getPageSectionSchema(ko, 'entity'));
  });

  it('still folds Description into Definition on a concept page', () => {
    const schema = getMergeSectionSchema(settings, 'concept', '## Description\nX\n');
    expect(schema).toEqual(getPageSectionSchema(settings, 'concept'));
  });
});
