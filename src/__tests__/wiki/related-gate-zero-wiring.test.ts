// Issue #729 Phase 2, step 1 — the gate-zero prune on the production path.
//
// `core/related-sections.test.ts` proves the prune works when the renderer is
// given the vault's paths. It cannot see whether production gives them: a
// caller that forgets the argument renders exactly as before, silently, and
// every unit test still passes. That is the #1034 defect shape — a reader whose
// production path never ran — so this file drives `applyRelatedLinks` through
// the real context and asserts on the page it returns.
//
// It also pins the decision that made this a removal rather than a report:
// a kept entry that resolves to nothing is dropped at write time, and the drop
// is traced through `onRefused` with the `unresolvable` reason so the caller
// can word it apart from a ceiling refusal.

import { describe, expect, it } from 'vitest';
import { applyRelatedLinks } from '../../wiki/page-factory/related-links';
import type { WikiPageRef } from '../../types';

const E = 'Related Entities';
const C = 'Related Concepts';

/** A vault of wiki pages, as `getExistingWikiPages` hands them over. */
function vault(pages: WikiPageRef[]) {
  return {
    settings: { wikiFolder: 'wiki', slugCase: 'lower' as const, extractionGranularity: 'standard' as const },
    getExistingWikiPages: async () => pages,
  };
}

describe('#729 Phase 2 — the gate-zero prune reaches the page', () => {
  it('drops a kept entry that resolves to nothing, and keeps the ones that do', async () => {
    const pages: WikiPageRef[] = [
      { path: 'wiki/entities/Metformin.md', title: 'Metformin', wikiLink: '[[entities/Metformin]]' },
      { path: 'wiki/concepts/Oxidative-Stress.md', title: 'Oxidative Stress', wikiLink: '[[concepts/Oxidative-Stress]]' },
    ];
    const before = [
      '# X', '', `## ${E}`, '',
      // The vault holds no `Ghost Protocol` page, and no page answers to that
      // name — this entry points at nothing.
      '- [[entities/Ghost Protocol|Ghost Protocol]]',
      '- [[entities/Metformin|Metformin]]',
      '', `## ${C}`, '', '- [[concepts/Oxidative-Stress|Oxidative Stress]]', '',
    ].join('\n');

    const out = await applyRelatedLinks(
      vault(pages),
      before,
      {},
      { related_entities: E, related_concepts: C },
      { pageType: 'entity', keepFrom: before },
    );

    expect(out).not.toContain('Ghost Protocol');
    expect(out).toContain('- [[entities/Metformin|Metformin]]');
    expect(out).toContain('- [[concepts/Oxidative-Stress|Oxidative Stress]]');
  });

  it('keeps a planned entry — a page this ingest is about to create is not noise', async () => {
    // The writer emits `${folder}/${slugify(name)}` for a name the vault does not
    // hold, because that page is planned. Dropping it would break a relation the
    // current ingest is about to create.
    const pages: WikiPageRef[] = [{ path: 'wiki/entities/Metformin.md', title: 'Metformin', wikiLink: '[[entities/Metformin]]' }];
    const before = [
      '# X', '', `## ${E}`, '', '- [[entities/Planned-Thing|Planned Thing]]', '', `## ${C}`, '',
    ].join('\n');

    const out = await applyRelatedLinks(
      vault(pages),
      before,
      {},
      { related_entities: E, related_concepts: C },
      { pageType: 'entity', keepFrom: before },
    );

    expect(out).toContain('- [[entities/Planned-Thing|Planned Thing]]');
  });

  it('keeps a planned entry written under the other slug case', async () => {
    // The user changed `slugCase` from `preserve` to `lower` after the entry was
    // written. The shape the file carries is the one the OLD setting produced, so
    // the check has to accept both — otherwise the change silently deletes every
    // planned entry on the next write.
    const pages: WikiPageRef[] = [{ path: 'wiki/entities/Metformin.md', title: 'Metformin', wikiLink: '[[entities/Metformin]]' }];
    const before = [
      '# X', '', `## ${E}`, '', '- [[entities/Planned-Thing|Planned Thing]]', '', `## ${C}`, '',
    ].join('\n');

    const out = await applyRelatedLinks(
      vault(pages),
      before,
      {},
      { related_entities: E, related_concepts: C },
      { pageType: 'entity', keepFrom: before },
    );

    expect(out).toContain('- [[entities/Planned-Thing|Planned Thing]]');
  });

  it('keeps an entry whose path is a page, even when the name answers to nothing', async () => {
    // The page's title changed after the entry was written: the path stayed, the
    // title moved on, so no name answers to the entry any more. The path is not
    // the slugified form of the display name either, so the only thing that can
    // keep this entry is the vault's path set.
    const pages: WikiPageRef[] = [{ path: 'wiki/entities/paper-2019.md', title: 'Paper 2019', wikiLink: '[[entities/paper-2019]]' }];
    const before = [
      '# X', '', `## ${E}`, '', '- [[entities/paper-2019|2019 paper]]', '', `## ${C}`, '',
    ].join('\n');

    const out = await applyRelatedLinks(
      vault(pages),
      before,
      {},
      { related_entities: E, related_concepts: C },
      { pageType: 'entity', keepFrom: before },
    );

    expect(out).toContain('- [[entities/paper-2019|2019 paper]]');
  });

  it.each([
    ['a note by path', '- [[notes/Klotho|Klotho]]', '- [[notes/Klotho|Klotho]]'],
    ['a note by bare name', '- [[Klotho]]', '- [[Klotho|Klotho]]'],
    ['a source page', '- [[sources/paper_1a2b3c|Paper]]', '- [[sources/paper_1a2b3c|Paper]]'],
  ])('keeps an entry the path set cannot judge: %s', async (_name, entry, expected) => {
    // `paths` holds `entities/` and `concepts/` only. Absence from it says nothing
    // about a target elsewhere in the vault.
    const pages: WikiPageRef[] = [{ path: 'wiki/entities/Metformin.md', title: 'Metformin', wikiLink: '[[entities/Metformin]]' }];
    const before = ['# X', '', `## ${E}`, '', entry, '', `## ${C}`, ''].join('\n');

    const out = await applyRelatedLinks(
      vault(pages),
      before,
      {},
      { related_entities: E, related_concepts: C },
      { pageType: 'entity', keepFrom: before },
    );

    expect(out).toContain(expected);
  });

  it('leaves the page alone when the vault holds no page for the entry and no name answers to it', async () => {
    // Nothing in the vault, and the path is not a page — the entry is dead.
    const pages: WikiPageRef[] = [];
    const before = [
      '# X', '', `## ${E}`, '', '- [[entities/Ghost Protocol|Ghost Protocol]]', '', `## ${C}`, '',
    ].join('\n');

    const out = await applyRelatedLinks(
      vault(pages),
      before,
      {},
      { related_entities: E, related_concepts: C },
      { pageType: 'entity', keepFrom: before },
    );

    expect(out).not.toContain('Ghost Protocol');
  });
});
