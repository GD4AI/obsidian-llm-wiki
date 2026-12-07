import { describe, it, expect } from 'vitest';
import { planCanonicalDeferrals, buildRedirectStub } from '../../core/canonical-deferral';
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

function analysis(entities: EntityInfo[], concepts: ConceptInfo[] = []): SourceAnalysis {
  return {
    source_file: 'sources/paper.pdf',
    source_title: 'Paper',
    summary: 's',
    entities,
    concepts,
    related_pages: [],
    key_points: [],
    created_pages: [],
    updated_pages: [],
  };
}

function index(notes: Array<{ path: string; name: string; aliases?: string[] }>): CanonicalIndex {
  return CanonicalIndex.build(notes);
}

describe('planCanonicalDeferrals', () => {
  it('defers an entity whose name a nominated note claims', () => {
    const plan = planCanonicalDeferrals(
      analysis([entity('Klotho'), entity('FGF23')]),
      index([{ path: 'notes/Klotho.md', name: 'Klotho' }]),
    );

    expect(plan.deferred).toHaveLength(1);
    expect(plan.deferred[0]).toMatchObject({ name: 'Klotho', kind: 'entity', notePath: 'notes/Klotho.md' });
    expect(plan.entities.map((e) => e.name)).toEqual(['FGF23']);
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

  it('folds case and whitespace, so a differently-spelled extraction still defers', () => {
    const plan = planCanonicalDeferrals(
      analysis([entity('  klotho ')]),
      index([{ path: 'notes/Klotho.md', name: 'KLOTHO' }]),
    );

    expect(plan.deferred).toHaveLength(1);
  });

  it('leaves every item alone when the index is empty, which is the default', () => {
    const input = analysis([entity('Klotho')], [concept('Autophagy')]);
    const plan = planCanonicalDeferrals(input, index([]));

    expect(plan.deferred).toHaveLength(0);
    expect(plan.entities).toHaveLength(1);
    expect(plan.concepts).toHaveLength(1);
    // Identity, not a copy: the empty case must not rebuild the arrays and
    // quietly drop a field the type does not name.
    expect(plan.entities).toBe(input.entities);
    expect(plan.concepts).toBe(input.concepts);
  });

  it('does not defer a name the user did not nominate', () => {
    const plan = planCanonicalDeferrals(
      analysis([entity('Klotho')]),
      index([{ path: 'notes/Seneca.md', name: 'Seneca' }]),
    );

    expect(plan.deferred).toHaveLength(0);
    expect(plan.entities).toHaveLength(1);
  });

  it('defers once when an entity and a concept share the claimed name', () => {
    const plan = planCanonicalDeferrals(
      analysis([entity('Klotho')], [concept('Klotho')]),
      index([{ path: 'notes/Klotho.md', name: 'Klotho' }]),
    );

    expect(plan.deferred).toHaveLength(1);
    expect(plan.entities).toHaveLength(0);
    expect(plan.concepts).toHaveLength(0);
  });

  it('reports a collision the caller can warn about, without changing the target', () => {
    const plan = planCanonicalDeferrals(
      analysis([entity('Klotho')]),
      index([
        { path: 'notes/Klotho.md', name: 'Klotho' },
        { path: 'reading/Klotho.md', name: 'Klotho' },
      ]),
    );

    // The index already resolves to the lexicographically first path.
    expect(plan.deferred[0].notePath).toBe('notes/Klotho.md');
    expect([...plan.collisions.keys()]).toEqual(['klotho']);
  });

  it('never targets the note it is deferring from, even at the same name', () => {
    const plan = planCanonicalDeferrals(
      analysis([entity('Paper')]),
      index([{ path: 'sources/Paper.pdf.md', name: 'Paper' }]),
      { excludePaths: ['sources/Paper.pdf.md'] },
    );

    expect(plan.deferred).toHaveLength(0);
  });
});

describe('buildRedirectStub', () => {
  it('names the target as a wikilink and marks the page reviewed', () => {
    const text = buildRedirectStub({
      name: 'Klotho',
      targetNotePath: 'notes/Klotho.md',
      kind: 'entity',
      date: '2026-12-07',
    });

    expect(text).toContain('redirect_to: "[[notes/Klotho.md]]"');
    expect(text).toContain('reviewed: true');
    expect(text).toContain('type: entity');
  });

  it('keeps the link readable by using the note basename, and the path as the target', () => {
    const text = buildRedirectStub({
      name: 'Klotho',
      targetNotePath: 'notes/people/Klotho.md',
      kind: 'entity',
      date: '2026-12-07',
    });

    expect(text).toContain('[[notes/people/Klotho.md|Klotho]]');
  });

  it('says where it points in the body, so the page is not blank when the frontmatter is hidden', () => {
    const text = buildRedirectStub({
      name: 'Klotho',
      targetNotePath: 'notes/Klotho.md',
      kind: 'concept',
      date: '2026-12-07',
    });

    expect(text).toContain('[[notes/Klotho.md|Klotho]]');
    expect(text.split('\n').filter((l) => l.trim().startsWith('>')).length).toBeLessThanOrEqual(1);
  });

  it('is stable for the same input, so a re-run writes the same bytes', () => {
    const args = { name: 'Klotho', targetNotePath: 'notes/Klotho.md', kind: 'entity' as const, date: '2026-12-07' };
    expect(buildRedirectStub(args)).toBe(buildRedirectStub(args));
  });

  it('carries a title heading so the graph and the search index see a named page', () => {
    const text = buildRedirectStub({
      name: 'Alpha Klotho',
      targetNotePath: 'notes/Klotho.md',
      kind: 'entity',
      date: '2026-12-07',
    });

    expect(text).toContain('# Alpha Klotho');
  });
});
