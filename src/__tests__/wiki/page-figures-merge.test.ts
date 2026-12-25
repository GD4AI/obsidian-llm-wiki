import { describe, expect, it } from 'vitest';
import { escapeMarkdownText, unescapeMarkdownText } from '../../core/markdown-escape';
import { injectPageFiguresSection, mergePageFigures, parsePageFigures, stripPageFiguresSection } from '../../core/page-figures';
import { assembleFinalContent, type MentionsContext } from '../../wiki/page-factory/mentions-integration';
import { guardBodyRewrite } from '../../core/paragraph-provenance';
import type { EntityInfo, LLMWikiSettings } from '../../types';

const CTX: MentionsContext = {
  settings: { wikiFolder: 'wiki', wikiLanguage: 'en', language: 'en' } as unknown as LLMWikiSettings,
};

function makeEntity(quote: string, figures: Array<{ path: string; caption: string }>): EntityInfo {
  return {
    name: 'FGF23',
    type: 'other',
    summary: 'Phosphatonin regulating phosphate.',
    mentions_in_source: [quote],
    figures,
  } as EntityInfo;
}

describe('#1199 review regressions — quotes + figures across multiple merges', () => {
  it('round-trips special characters without double-escaping across repeated merges', () => {
    const caption = '[FGF23] vs. eGFR_max & age < 60 \\ note';
    expect(unescapeMarkdownText(escapeMarkdownText(caption))).toBe(caption);

    let body = '# FGF23\n\n## Description\n\nBody.';
    for (let i = 0; i < 3; i++) {
      const existing = parsePageFigures(body);
      const merged = mergePageFigures(existing, [{ path: 'wiki/assets/fig1.png', caption }]);
      body = injectPageFiguresSection(body, merged, { sectionLabel: 'Figures' });
    }
    expect(body.match(/## Figures/g)).toHaveLength(1);
    expect(body.match(/<!-- entity-figures:start -->/g)).toHaveLength(1);
    expect(body.match(/<!-- entity-figures:end -->/g)).toHaveLength(1);
    expect(body).toContain(escapeMarkdownText(caption));
    expect(body).not.toContain('&amp;amp;');
    expect(body).not.toContain('\\\\\\[');
  });

  it('accumulates quotes, keeps exactly one Figures section, and avoids double-escaping on both skip and merge paths', async () => {
    const caption1 = '[FGF23] vs. eGFR_max & age';
    const caption2 = 'Secondary plot (n=12).';
    const initialBody = '# FGF23\n\n## Description\n\nInitial body.';

    // Note 1 (create)
    const after1 = await assembleFinalContent(
      CTX,
      '---\ntype: entity\n---',
      initialBody,
      makeEntity('Quote one from source 1.', [{ path: 'wiki/assets/f1.png', caption: caption1 }]),
      { path: 'notes/s1.md', basename: 's1' },
      '',
    );
    const body1 = after1.replace(/^---[\s\S]*?---\n\n/, '');

    // Note 2 (merge path: guardBodyRewrite runs on stripped existing body)
    const rewritten2 = guardBodyRewrite(
      stripPageFiguresSection(body1),
      '# FGF23\n\n## Description\n\nUpdated body after source 2.',
      's2',
      ['Description', 'Related Entities', 'Related Concepts'],
      'Mentions in Source',
    );
    const after2 = await assembleFinalContent(
      CTX,
      '---\ntype: entity\n---',
      rewritten2,
      makeEntity('Quote two from source 2.', [{ path: 'wiki/assets/f2.png', caption: caption2 }]),
      { path: 'notes/s2.md', basename: 's2' },
      body1,
    );
    const body2 = after2.replace(/^---[\s\S]*?---\n\n/, '');

    // Note 3 (skip path: incoming body carries body2 as-is, including old Figures fence)
    const after3 = await assembleFinalContent(
      CTX,
      '---\ntype: entity\n---',
      body2,
      makeEntity('Quote three from source 3.', []),
      { path: 'notes/s3.md', basename: 's3' },
      body2,
    );
    const body3 = after3.replace(/^---[\s\S]*?---\n\n/, '');

    expect(body3).toContain('Quote one from source 1.');
    expect(body3).toContain('Quote two from source 2.');
    expect(body3).toContain('Quote three from source 3.');
    expect(body3.match(/## Figures/g)).toHaveLength(1);
    expect(body3.match(/<!-- entity-figures:start -->/g)).toHaveLength(1);
    expect(body3.match(/<!-- entity-figures:end -->/g)).toHaveLength(1);
    expect(body3).toContain(escapeMarkdownText(caption1));
    expect(body3).not.toContain('&amp;amp;');
    expect(body3).not.toContain('\\\\\\[');
    expect(body3).toContain('wiki/assets/f2.png');
  });
});
