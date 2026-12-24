import { describe, it, expect } from 'vitest';
import {
  appendDeferredSourceSection,
  filterValidCanonicalFolders,
  foldersOverlapWiki,
  formatCanonicalNoteLink,
  planCanonicalDeferrals,
  retargetDeferredRelatedLinks,
} from '../../core/canonical-deferral';
import { CanonicalIndex } from '../../core/canonical-index';
import type { SourceAnalysis, EntityInfo, ConceptInfo } from '../../types';

function entity(name: string, extra: Partial<EntityInfo> = {}): EntityInfo {
  return {
    name,
    type: 'other',
    summary: `${name} summary`,
    mentions_in_source: [],
    ...extra,
  };
}

function concept(name: string, extra: Partial<ConceptInfo> = {}): ConceptInfo {
  return {
    name,
    type: 'theory',
    summary: `${name} summary`,
    mentions_in_source: [],
    ...extra,
  } as ConceptInfo;
}

function analysis(entities: EntityInfo[], concepts: ConceptInfo[] = [], relatedPages: string[] = []): SourceAnalysis {
  return {
    source_file: 'sources/paper.pdf',
    source_title: 'Paper',
    summary: 's',
    entities,
    concepts,
    related_pages: relatedPages,
    key_points: [],
    created_pages: [],
    updated_pages: [],
  };
}

function index(notes: Array<{ path: string; name: string; aliases?: string[] }>): CanonicalIndex {
  return CanonicalIndex.build(notes);
}

describe('foldersOverlapWiki / filterValidCanonicalFolders (#1104 finding 2)', () => {
  it('rejects empty/root, exact wikiFolder, nested subfolders, and parent folders containing wikiFolder', () => {
    expect(foldersOverlapWiki('', 'wiki')).toBe(true);
    expect(foldersOverlapWiki('/', 'wiki')).toBe(true);
    expect(foldersOverlapWiki('wiki', 'wiki')).toBe(true);
    expect(foldersOverlapWiki('wiki/entities', 'wiki')).toBe(true);
    expect(foldersOverlapWiki('vault/wiki', 'vault/wiki/sub')).toBe(true);
    expect(foldersOverlapWiki('vault', 'vault/wiki')).toBe(true);
  });

  it('allows non-overlapping sibling folders even with shared prefixes', () => {
    expect(foldersOverlapWiki('notes', 'wiki')).toBe(false);
    expect(foldersOverlapWiki('wiki-notes', 'wiki')).toBe(false);
    expect(foldersOverlapWiki('notes/people', 'vault/wiki')).toBe(false);
  });

  it('splits valid and rejected folders cleanly while deduplicating normalized paths', () => {
    expect(
      filterValidCanonicalFolders(['notes/', 'wiki', 'notes', 'wiki/entities', 'reading\\books'], 'wiki'),
    ).toEqual({
      valid: ['notes', 'reading/books'],
      rejected: ['wiki', 'wiki/entities'],
    });
  });
});

describe('planCanonicalDeferrals', () => {
  it('defers an entity whose name a nominated note claims', () => {
    const plan = planCanonicalDeferrals(
      analysis([entity('Klotho'), entity('FGF23')]),
      index([{ path: 'notes/Klotho.md', name: 'Klotho' }]),
    );

    expect(plan.deferred).toHaveLength(1);
    expect(plan.deferred[0]).toMatchObject({ name: 'Klotho', kind: 'entity', notePath: 'notes/Klotho.md' });
    expect(plan.keptExisting).toHaveLength(0);
    expect(plan.entities.map((e) => e.name)).toEqual(['FGF23']);
  });

  it('records already-existing wiki pages in keptExisting while still dropping them from writes (#1104 finding 1)', () => {
    const plan = planCanonicalDeferrals(
      analysis([entity('Klotho'), entity('FGF23')]),
      index([{ path: 'notes/Klotho.md', name: 'Klotho' }]),
      { findExistingWikiPath: (name) => (name === 'Klotho' ? 'wiki/entities/klotho.md' : null) },
    );

    expect(plan.entities.map((e) => e.name)).toEqual(['FGF23']);
    expect(plan.keptExisting).toHaveLength(1);
    expect(plan.keptExisting[0].existingWikiPath).toBe('wiki/entities/klotho.md');
    expect(plan.deferred).toHaveLength(1);
  });

  it('defers a concept as well as an entity, and reports the kind it was', () => {
    const plan = planCanonicalDeferrals(
      analysis([], [concept('Autophagy')]),
      index([{ path: 'notes/Autophagy.md', name: 'Autophagy' }]),
    );

    expect(plan.deferred).toHaveLength(1);
    expect(plan.deferred[0].kind).toBe('concept');
    expect(plan.concepts).toHaveLength(0);
  });

  it('matches an alias, not only the file name', () => {
    const plan = planCanonicalDeferrals(
      analysis([entity('Alpha Klotho')]),
      index([{ path: 'notes/Klotho.md', name: 'Klotho', aliases: ['Alpha Klotho'] }]),
    );

    expect(plan.deferred[0]).toMatchObject({ notePath: 'notes/Klotho.md' });
  });

  it('folds case and whitespace', () => {
    const plan = planCanonicalDeferrals(
      analysis([entity('  klotho ')]),
      index([{ path: 'notes/Klotho.md', name: 'KLOTHO' }]),
    );

    expect(plan.deferred).toHaveLength(1);
  });

  it('leaves every item alone and returns input arrays by identity when the index is empty', () => {
    const input = analysis([entity('Klotho')], [concept('Autophagy')]);
    const plan = planCanonicalDeferrals(input, index([]));

    expect(plan.deferred).toHaveLength(0);
    expect(plan.keptExisting).toHaveLength(0);
    expect(plan.entities).toBe(input.entities);
    expect(plan.concepts).toBe(input.concepts);
  });

  it('defers once and drops twice when an entity and a concept share the claimed name', () => {
    const plan = planCanonicalDeferrals(
      analysis([entity('Klotho')], [concept('Klotho')]),
      index([{ path: 'notes/Klotho.md', name: 'Klotho' }]),
    );

    expect(plan.deferred).toHaveLength(1);
    expect(plan.entities).toHaveLength(0);
    expect(plan.concepts).toHaveLength(0);
  });

  it('reports a collision without changing the lexicographically first target', () => {
    const plan = planCanonicalDeferrals(
      analysis([entity('Klotho')]),
      index([
        { path: 'notes/Klotho.md', name: 'Klotho' },
        { path: 'reading/Klotho.md', name: 'Klotho' },
      ]),
    );

    expect(plan.deferred[0].notePath).toBe('notes/Klotho.md');
    expect([...plan.collisions.keys()]).toEqual(['klotho']);
  });

  it('never targets the note it is deferring from', () => {
    const plan = planCanonicalDeferrals(
      analysis([entity('Paper')]),
      index([{ path: 'sources/Paper.pdf.md', name: 'Paper' }]),
      { excludePaths: ['sources/Paper.pdf.md'] },
    );

    expect(plan.deferred).toHaveLength(0);
  });
});

describe('retargetDeferredRelatedLinks and appendDeferredSourceSection (#1104 finding 3)', () => {
  it('rewrites Related entries matching deferred candidates to canonical note wikilinks', () => {
    const input = analysis(
      [entity('FGF23', { related_entities: ['Klotho', 'Other'] })],
      [concept('Aging', { related_entities: ['  klotho '] })],
      ['Klotho', 'FGF23'],
    );
    const plan = planCanonicalDeferrals(
      analysis([entity('Klotho')]),
      index([{ path: 'notes/Klotho.md', name: 'Klotho' }]),
    );

    retargetDeferredRelatedLinks(input, plan.deferred);

    expect(input.entities[0].related_entities).toEqual(['[[notes/Klotho.md|Klotho]]', 'Other']);
    expect(input.concepts[0].related_entities).toEqual(['[[notes/Klotho.md|Klotho]]']);
    expect(input.related_pages).toEqual(['[[notes/Klotho.md|Klotho]]', 'FGF23']);
  });

  it('appends a deterministic source section carrying the canonical link and summary sentence', () => {
    const plan = planCanonicalDeferrals(
      analysis([entity('Klotho', { summary: 'Suppresses aging pathways.' })]),
      index([{ path: 'notes/people/Klotho.md', name: 'Klotho' }]),
    );

    const out = appendDeferredSourceSection('# Paper\n\nBody text.\n', plan.deferred);
    expect(out).toContain('## Deferred to Your Notes');
    expect(out).toContain(`- ${formatCanonicalNoteLink('notes/people/Klotho.md')} — Suppresses aging pathways.`);
  });

  it('returns the source markdown unchanged when nothing was deferred', () => {
    const md = '# Paper\n\nBody text.\n';
    expect(appendDeferredSourceSection(md, [])).toBe(md);
  });
});
