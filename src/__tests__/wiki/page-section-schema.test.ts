import { describe, expect, it } from 'vitest';
import type { LLMWikiSettings } from '../../types';
import {
  canonicalizeSectionHeaders,
  stripUnknownSections,
} from '../../core/section-header-canonicalizer';
import { preserveSourcedParagraphs } from '../../core/paragraph-provenance';
import { buildDefaultSchemaBody } from '../../schema/schema-manager';
import { GENERATION_PROMPTS } from '../../wiki/prompts/generation';
import { MERGE_PROMPTS } from '../../wiki/prompts/merge';
import {
  getPageSectionSchema,
  PAGE_SECTION_KEYS,
  SECTION_LABELS,
  type WikiPageType,
} from '../../wiki/system-prompts';

const settings = { wikiLanguage: 'en' } as LLMWikiSettings;

function promptOutputSections(template: string): string[] {
  const body = template.slice(template.lastIndexOf('**Output Format:**'));
  return [...body.matchAll(/^## \{\{(section_[a-z_]+)\}\}/gm)].map(match => match[1]);
}

function defaultSchemaSections(pageType: WikiPageType): string[] {
  const heading = pageType === 'entity' ? 'Entity Page Template' : 'Concept Page Template';
  const body = buildDefaultSchemaBody().split(`## ${heading}`)[1].split(/\n## /)[0];
  const keysByLabel = new Map(Object.entries(SECTION_LABELS.en).map(([key, label]) => [label, key]));
  return [...body.matchAll(/^\d+\. \*\*(.+?)\*\*:/gm)].map(match => {
    const key = keysByLabel.get(match[1]);
    if (!key) throw new Error(`Unknown schema section: ${match[1]}`);
    return key;
  });
}

describe('page-type section schemas', () => {
  it.each(['entity', 'concept'] as const)('%s schema, generation and merge prompts agree', (pageType: WikiPageType) => {
    expect(defaultSchemaSections(pageType)).toEqual(PAGE_SECTION_KEYS[pageType]);
    const expectedPromptSections = PAGE_SECTION_KEYS[pageType]
      .filter(key => key !== 'mentions_in_source')
      .map(key => `section_${key}`);
    const generation = pageType === 'entity' ? GENERATION_PROMPTS.generateEntityPage : GENERATION_PROMPTS.generateConceptPage;
    const merge = pageType === 'entity' ? MERGE_PROMPTS.mergeEntityPage : MERGE_PROMPTS.mergeConceptPage;
    expect(promptOutputSections(generation)).toEqual(expectedPromptSections);
    expect(promptOutputSections(merge)).toEqual(expectedPromptSections);
  });

  it('keeps legacy Description on concept pages only as a Definition alias', () => {
    const concept = getPageSectionSchema(settings, 'concept');
    const canonical = canonicalizeSectionHeaders(
      '## Description\nOld concept text.\n\n## Definition\nCurrent definition.',
      concept.canonicalLabels,
      concept.renames,
    );
    expect(canonical).toContain('## Definition\nOld concept text.');
    const pruned = stripUnknownSections(canonical, concept.labels);
    expect(pruned).not.toContain('## Description');
    expect(pruned).toContain('## Definition');

    const entity = getPageSectionSchema(settings, 'entity');
    const entityCanonical = canonicalizeSectionHeaders(
      '## Definition\nNot an entity section.\n\n## Description\nEntity description.',
      entity.canonicalLabels,
      entity.renames,
    );
    const entityPruned = stripUnknownSections(entityCanonical, entity.labels);
    expect(entityPruned).not.toContain('## Definition');
    expect(entityPruned).toContain('## Description');
  });

  it('restores a footnoted legacy Description paragraph under Definition', () => {
    const pageType: WikiPageType = 'concept';
    const schema = getPageSectionSchema(settings, pageType);
    const existing = [
      '## Description',
      'Sourced legacy paragraph with particular words. ^[Source: [[OldSource]]]',
      '',
      '## Definition',
      'Existing definition.',
    ].join('\n');
    const normalizedExisting = canonicalizeSectionHeaders(existing, schema.canonicalLabels, schema.renames);
    const rewrite = '## Definition\nReplacement text with unrelated vocabulary.\n';

    const guarded = preserveSourcedParagraphs(
      normalizedExisting,
      rewrite,
      'NewSource',
      schema.labels,
      SECTION_LABELS.en.mentions_in_source,
    );

    expect(guarded).not.toContain('## Description');
    expect(guarded).toContain('Sourced legacy paragraph with particular words. ^[Source: [[OldSource]]]');
    expect(guarded.indexOf('Sourced legacy paragraph')).toBeGreaterThan(guarded.indexOf('## Definition'));
  });

  // The page type decides which sections the *prompt* asks for. It does not
  // decide which sections may exist: other writers add their own after
  // generation, and a merge that drops one loses content nothing regenerates.
  // `link-orphan` writes Related Pages (`lint/link-orphan.ts:125`), and the
  // complementary fallback writes New Information (`complementary-appends.ts:366`).
  it.each(['entity', 'concept'] as const)('keeps Related Pages on a %s page', (pageType: WikiPageType) => {
    const schema = getPageSectionSchema(settings, pageType);
    const body = [
      `## ${SECTION_LABELS.en.description}`,
      'Body text.',
      '',
      `## ${SECTION_LABELS.en.related_pages}`,
      '',
      '- [[entities/Bar]]',
    ].join('\n');
    const pruned = stripUnknownSections(
      canonicalizeSectionHeaders(body, schema.canonicalLabels, schema.renames),
      schema.labels,
    );
    expect(pruned).toContain(`## ${SECTION_LABELS.en.related_pages}`);
    expect(pruned).toContain('[[entities/Bar]]');
  });

  it.each(['entity', 'concept'] as const)('keeps New Information on a %s page', (pageType: WikiPageType) => {
    const schema = getPageSectionSchema(settings, pageType);
    const header = `${SECTION_LABELS.en.new_information} (paper.pdf)`;
    const body = [`## ${SECTION_LABELS.en.description}`, 'Body text.', '', `## ${header}`, '', '- A fact.'].join('\n');
    const pruned = stripUnknownSections(
      canonicalizeSectionHeaders(body, schema.canonicalLabels, schema.renames),
      schema.labels,
    );
    expect(pruned).toContain(`## ${header}`);
    expect(pruned).toContain('- A fact.');
  });
});
