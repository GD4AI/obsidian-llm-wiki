/**
 * #326 Track B — engine wiring after the #1104 review rewrite.
 *
 * Proves that:
 * 1. No redirect stub is written and the user's own note is never modified.
 * 2. Already-existing wiki pages at the deferred path stay byte-for-byte untouched.
 * 3. Nominated folders overlapping `wikiFolder` in either direction are ignored.
 * 4. The source page keeps the deferred wikilink and extraction summary sentence.
 * 5. Surviving candidates' Related lists point at the user's note, not a missing wiki path.
 */
import { describe, it, expect } from 'vitest';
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

function extraction(entities: Array<{ name: string; aliases?: string[]; related_entities?: string[] }>) {
  return JSON.stringify({
    source_title: 'Paper',
    summary: 'A paper.',
    entities: entities.map((e) => ({
      name: e.name,
      type: 'organization',
      ...(e.aliases === undefined ? {} : { aliases: e.aliases }),
      ...(e.related_entities === undefined ? {} : { related_entities: e.related_entities }),
      summary: `${e.name} is described here.`,
      mentions_in_source: [`${e.name} appears.`],
    })),
    concepts: [],
    related_pages: [],
    key_points: ['a point'],
  });
}

const SOURCE = '# Paper\n\nKlotho and FGF23 are discussed.';

function client(entities = [{ name: 'Klotho' }, { name: 'FGF23', related_entities: ['Klotho'] }]): LLMClient {
  return {
    createMessage: async (params: { task?: string; prompt?: string; messages?: Array<{ content?: string }> }) => {
      const prompt = params.prompt ?? (typeof params.messages?.[0]?.content === 'string' ? params.messages[0].content : '');
      if (params.task === 'page-generate') {
        if (/- Name: FGF23\b/m.test(prompt)) {
          return '# FGF23\n\nFGF23 is described here.\n';
        }
        return '# Klotho\n\nKlotho is described here.\n';
      }
      if (params.task === 'source-page') {
        return '---\ntype: source\n---\n\n# Paper\n\nSummary body.\n';
      }
      return extraction(entities);
    },
  } as unknown as LLMClient;
}

function harness(
  settings: Record<string, unknown>,
  seed: Record<string, string> = {},
  llm: LLMClient = client(),
) {
  return createWikiEngineHarness({
    settings: { writePdfMarkdownToVault: false, ...settings },
    llmClient: llm,
    files: { 'sources/paper.md': SOURCE, ...seed },
  });
}

describe('WikiEngine — #326 Track B defers cleanly without stubs (#1104 rewrite)', () => {
  it('writes no stub, leaves the user note untouched, and records the deferred link + summary on the source page', async () => {
    const userNote = '# Klotho\n\nMy own note.';
    const h = harness({ canonicalEntityFolders: ['notes'] }, { 'notes/Klotho.md': userNote });

    await h.engine.ingestSource(note('sources/paper.md'));

    expect(h.files.has('wiki/entities/klotho.md')).toBe(false);
    expect(h.files.get('notes/Klotho.md')).toBe(userNote);

    const sourceEntry = [...h.files.entries()].find(([p]) => p.startsWith('wiki/sources/'));
    expect(sourceEntry).toBeDefined();
    expect(sourceEntry![1]).toContain('## Deferred to Your Notes');
    expect(sourceEntry![1]).toContain('[[notes/Klotho.md|Klotho]] — Klotho is described here.');
    expect(sourceEntry![1]).not.toContain('redirect_to:');
  });

  it('leaves an already-existing wiki page untouched instead of overwriting or merging it (#1104 finding 1)', async () => {
    const existingWiki = '---\ntype: entity\ncreated: 2026-01-01\nsources: [older-a, older-b]\nreviewed: true\n---\n\n# Klotho\n\nExisting curated wiki body.\n';
    const h = harness(
      { canonicalEntityFolders: ['notes'] },
      { 'notes/Klotho.md': '# Klotho\n\nMine.', 'wiki/entities/klotho.md': existingWiki },
    );

    await h.engine.ingestSource(note('sources/paper.md'));

    expect(h.files.get('wiki/entities/klotho.md')).toBe(existingWiki);
    const sourceEntry = [...h.files.entries()].find(([p]) => p.startsWith('wiki/sources/'));
    expect(sourceEntry![1]).toContain('[[notes/Klotho.md|Klotho]] — Klotho is described here.');
  });

  it('ignores nominated folders equal to or containing wikiFolder (#1104 finding 2)', async () => {
    const h = harness(
      { canonicalEntityFolders: ['wiki'] },
      { 'wiki/entities/Klotho.md': '# Klotho\n\nExisting.' },
    );

    await h.engine.ingestSource(note('sources/paper.md'));

    // Because `wiki` overlaps `wikiFolder`, deferral did not trigger against itself.
    const sourceEntry = [...h.files.entries()].find(([p]) => p.startsWith('wiki/sources/'));
    expect(sourceEntry![1]).not.toContain('## Deferred to Your Notes');
  });

  it('still writes the ordinary summary for the candidate nobody claimed', async () => {
    const h = harness({ canonicalEntityFolders: ['notes'] }, { 'notes/Klotho.md': '# Klotho\n\nMine.' });

    await h.engine.ingestSource(note('sources/paper.md'));

    const other = h.files.get('wiki/entities/fgf23.md') ?? '';
    expect(other).toContain('FGF23 is described here.');
    expect(other).toContain('[[notes/Klotho.md|Klotho]]');
  });

  it('leaves the default path untouched when canonicalEntityFolders is empty', async () => {
    const h = harness({}, { 'notes/Klotho.md': '# Klotho\n\nMine.' });

    await h.engine.ingestSource(note('sources/paper.md'));

    const page = h.files.get('wiki/entities/klotho.md') ?? '';
    expect(page).toContain('Klotho is described here.');
    expect(page).not.toContain('redirect_to:');
    const sourceEntry = [...h.files.entries()].find(([p]) => p.startsWith('wiki/sources/'));
    expect(sourceEntry![1]).not.toContain('## Deferred to Your Notes');
  });

  it('matches through an alias when the file name does not match', async () => {
    const h = harness(
      { canonicalEntityFolders: ['notes'] },
      { 'notes/seneca.md': '---\naliases:\n  - Klotho\n---\n\n# Seneca\n\nMine.' },
    );

    await h.engine.ingestSource(note('sources/paper.md'));

    expect(h.files.has('wiki/entities/klotho.md')).toBe(false);
    const sourceEntry = [...h.files.entries()].find(([p]) => p.startsWith('wiki/sources/'));
    expect(sourceEntry![1]).toContain('[[notes/seneca.md|seneca]] — Klotho is described here.');
  });

  it('never defers to the note being ingested', async () => {
    const h = createWikiEngineHarness({
      settings: { canonicalEntityFolders: ['sources'] },
      llmClient: client(),
      files: { 'sources/Klotho.md': '# Klotho\n\nKlotho and FGF23 are discussed.' },
    });

    await h.engine.ingestSource(note('sources/Klotho.md'));

    expect(h.files.get('wiki/entities/klotho.md') ?? '').toContain('Klotho is described here.');
  });

  it('keeps the deferred user-note link on second source without duplicating or flipping to wiki/entities (#1104 review finding 1)', async () => {
    let callNum = 0;
    const llm = {
      createMessage: async (params: { task?: string; prompt?: string; messages?: Array<{ content?: string }> }) => {
        const prompt = params.prompt ?? (typeof params.messages?.[0]?.content === 'string' ? params.messages[0].content : '');
        if (params.task === 'page-generate') return '# FGF23\n\nFGF23 is described here.\n';
        if (params.task === 'source-page') return '---\ntype: source\n---\n\n# Paper\n\nSummary body.\n';
        if (params.task === 'page-merge') return prompt;
        callNum += 1;
        return callNum === 1
          ? extraction([{ name: 'Klotho' }, { name: 'FGF23', related_entities: ['Klotho'] }])
          : extraction([{ name: 'FGF23', related_entities: ['Klotho'] }]);
      },
    } as unknown as LLMClient;

    const h = harness(
      { canonicalEntityFolders: ['notes'] },
      {
        'notes/Klotho.md': '# Klotho\n\nMine.',
        'wiki/entities/klotho.md': '# Klotho\n\nExisting curated wiki body.\n',
        'sources/paper2.md': '# Paper 2\n\nFGF23 again.',
      },
      llm,
    );

    await h.engine.ingestSource(note('sources/paper.md'));
    const afterFirst = h.files.get('wiki/entities/fgf23.md') ?? '';
    expect(afterFirst).toContain('[[notes/Klotho.md|Klotho]]');

    await h.engine.ingestSource(note('sources/paper2.md'));
    const afterSecond = h.files.get('wiki/entities/fgf23.md') ?? '';
    expect(afterSecond).toContain('[[notes/Klotho.md|Klotho]]');
    expect(afterSecond).not.toMatch(/\[\[entities\/klotho\|Klotho\]\]/i);
    expect(afterSecond.match(/\[\[notes\/Klotho\.md\|Klotho\]\]/g)?.length).toBe(1);
  });

  it('defers dissent stubs instead of writing them beside the user note (#1104 review finding 2)', async () => {
    const llm = {
      createMessage: async (params: { task?: string }) => {
        if (params.task === 'page-generate') return '# FGF23\n\nFGF23 is described here.\n';
        if (params.task === 'source-page') return '---\ntype: source\n---\n\n# Paper\n\nSummary body.\n';
        return JSON.stringify({
          source_title: 'Paper',
          summary: 'A paper.',
          entities: [
            {
              name: 'Klotho',
              type: 'protein',
              role: 'mentioned',
              summary: 'Klotho is briefly mentioned.',
              mentions_in_source: ['Klotho is discussed.'],
            },
            {
              name: 'FGF23',
              type: 'protein',
              role: 'central',
              summary: 'FGF23 is described here.',
              mentions_in_source: ['FGF23 is discussed.'],
              related_entities: ['Klotho'],
            },
          ],
          concepts: [],
          related_pages: [],
          key_points: ['a point'],
        });
      },
    } as unknown as LLMClient;

    const h = harness(
      {
        canonicalEntityFolders: ['notes'],
        skipMentionOnlyCandidates: true,
        gateDissentStubs: true,
      },
      { 'notes/Klotho.md': '# Klotho\n\nMine.' },
      llm,
    );

    await h.engine.ingestSource(note('sources/paper.md'));

    expect(h.files.has('wiki/entities/klotho.md')).toBe(false);
    const sourceEntry = [...h.files.entries()].find(([p]) => p.startsWith('wiki/sources/'));
    expect(sourceEntry?.[1]).toContain('[[notes/Klotho.md|Klotho]]');
  });

  it('does not accept arbitrary [[...]] entries from the model when canonicalEntityFolders is empty (#1104 review finding 3)', async () => {
    const h = harness(
      {},
      {},
      client([{ name: 'FGF23', related_entities: ['[[Nowhere]]'] }]),
    );

    await h.engine.ingestSource(note('sources/paper.md'));

    const page = h.files.get('wiki/entities/fgf23.md') ?? '';
    expect(page).not.toContain('[[Nowhere');
  });

  it('still repairs non-canonical Related links when canonicalEntityFolders is empty (#1104 re-review)', async () => {
    const existingKlotho = [
      '---',
      'type: entity',
      'created: 2026-12-01',
      'updated: 2026-12-01',
      'sources: ["[[sources/old]]"]',
      'tags: []',
      '---',
      '# Klotho',
      '',
      '## Description',
      'Existing entity.',
    ].join('\n');

    for (const badLink of [
      '- [[wiki/entities/old-klotho|Klotho]]',
      '- [[sources/klotho|Klotho]]',
      '- [[wiki/entities/klotho|Klotho]]',
    ]) {
      const existingFgf23 = [
        '---',
        'type: entity',
        'created: 2026-12-01',
        'updated: 2026-12-01',
        'sources: ["[[sources/old]]"]',
        'tags: []',
        '---',
        '# FGF23',
        '',
        '## Description',
        'Existing FGF23.',
        '',
        '## Related Entities',
        badLink,
      ].join('\n');

      const h = harness(
        { canonicalEntityFolders: [] },
        {
          'wiki/entities/klotho.md': existingKlotho,
          'wiki/entities/fgf23.md': existingFgf23,
        },
        client([{ name: 'FGF23', related_entities: [] }]),
      );

      await h.engine.ingestSource(note('sources/paper.md'));

      const page = h.files.get('wiki/entities/fgf23.md') ?? '';
      expect(page).toContain('- [[entities/klotho|Klotho]]');
      expect(page).not.toContain(badLink);
    }
  });
});
