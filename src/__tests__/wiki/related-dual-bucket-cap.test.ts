import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Graph } from '../../core/build-graph';
import {
  buildCoCitationGraph,
  compareCoCitationScores,
  isCrossSourceCandidate,
  scoreCoCitationEntries,
} from '../../core/co-citation';
import { renderRelatedSections } from '../../core/related-sections';
import { applyRelatedLinks } from '../../wiki/page-factory/related-links';

function graphOf(edges: Record<string, string[]>): ReturnType<typeof buildCoCitationGraph> {
  const nodeSet = new Set<string>();
  const edgeMap = new Map<string, string[]>();
  for (const [from, tos] of Object.entries(edges)) {
    nodeSet.add(from);
    edgeMap.set(from, tos);
    for (const to of tos) nodeSet.add(to);
  }
  const g: Graph = { nodes: [...nodeSet], edges: edgeMap };
  return buildCoCitationGraph(g);
}

const readSrc = (rel: string) => readFileSync(join(process.cwd(), 'src', rel), 'utf8');

describe('co-citation scoring for existing Related entries (#729 Phase 2 + #664)', () => {
  it('scores already-linked entries while skipping sources/ targets and specificity hubs', () => {
    const graph = graphOf({
      'entities/self': ['sources/s1', 'concepts/specific', 'concepts/hub', 'entities/peer'],
      'entities/peer': ['sources/s1', 'concepts/specific', 'concepts/hub', 'concepts/extra'],
      'entities/other': ['sources/s2', 'concepts/specific', 'concepts/hub'],
      'entities/hub-a': ['concepts/hub'],
      'entities/hub-b': ['concepts/hub'],
    });

    const scores = scoreCoCitationEntries('entities/self', ['entities/peer', 'entities/other'], graph, {
      specificity: 4,
    });

    // `concepts/hub` has 5 citing pages >= specificity 4; `concepts/specific` has 3 citing pages (self, peer, other).
    expect(scores.get('entities/peer')).toEqual({
      count: 1,
      weight: 1 / (1 + 3),
      rarest: 3,
      degree: 3, // specific, hub, extra (sources/s1 excluded)
    });
    expect(scores.get('entities/other')).toEqual({
      count: 1,
      weight: 1 / (1 + 3),
      rarest: 3,
      degree: 2,
    });
    expect(compareCoCitationScores('entities/peer', scores.get('entities/peer')!, 'entities/other', scores.get('entities/other')!)).toBeGreaterThan(0);
  });

  it('orders by count desc -> weight desc -> rarest asc -> degree asc -> path asc', () => {
    expect(compareCoCitationScores(
      'entities/z', { count: 2, weight: 0.2, rarest: 10, degree: 10 },
      'entities/a', { count: 1, weight: 0.9, rarest: 2, degree: 1 },
    )).toBeLessThan(0);

    expect(compareCoCitationScores(
      'entities/z', { count: 1, weight: 0.5, rarest: 10, degree: 10 },
      'entities/a', { count: 1, weight: 0.2, rarest: 2, degree: 1 },
    )).toBeLessThan(0);

    expect(compareCoCitationScores(
      'entities/z', { count: 1, weight: 0.5, rarest: 2, degree: 10 },
      'entities/a', { count: 1, weight: 0.5, rarest: 4, degree: 1 },
    )).toBeLessThan(0);

    expect(compareCoCitationScores(
      'entities/z', { count: 1, weight: 0.5, rarest: 2, degree: 1 },
      'entities/a', { count: 1, weight: 0.5, rarest: 2, degree: 3 },
    )).toBeLessThan(0);

    expect(compareCoCitationScores(
      'entities/a', { count: 0, weight: 0, rarest: Number.POSITIVE_INFINITY, degree: 0 },
      'entities/b', { count: 0, weight: 0, rarest: Number.POSITIVE_INFINITY, degree: 0 },
    )).toBeLessThan(0);
  });

  it('classifies cross-source conservatively when either side has no source edge', () => {
    const graph = graphOf({
      'entities/self': ['sources/s1'],
      'entities/same': ['sources/s1'],
      'entities/cross': ['sources/s2'],
      'entities/unknown': ['concepts/x'],
      'entities/no-self-src': ['concepts/x'],
    });

    expect(isCrossSourceCandidate('entities/self', 'entities/same', graph)).toBe(false);
    expect(isCrossSourceCandidate('entities/self', 'entities/cross', graph)).toBe(true);
    expect(isCrossSourceCandidate('entities/self', 'entities/unknown', graph)).toBe(false);
    expect(isCrossSourceCandidate('entities/no-self-src', 'entities/cross', graph)).toBe(false);
  });
});

describe('renderRelatedSections dual-bucket ranked cap (A1 + B1)', () => {
  it('keeps cross-source bucket intact when same-note entries have higher scores', () => {
    const sameLinks = Array.from({ length: 10 }, (_, i) => `- [[entities/same-${i}|Same ${i}]]`);
    const crossLinks = Array.from({ length: 3 }, (_, i) => `- [[entities/cross-${i}|Cross ${i}]]`);
    // Interleave cross entries inside the kept list to also verify relative order preservation (B1).
    const keepFrom = [
      '# Self',
      '',
      '## Related Entities',
      '',
      crossLinks[0],
      ...sameLinks.slice(0, 5),
      crossLinks[1],
      ...sameLinks.slice(5),
      crossLinks[2],
      '',
      '## Related Concepts',
      '',
    ].join('\n');

    const refused: Array<{ section: string; names: string[]; reason?: string }> = [];
    const out = renderRelatedSections(
      '# Self\n\n## Related Entities\n\n## Related Concepts\n',
      [],
      [],
      'Related Entities',
      'Related Concepts',
      {
        preserveCase: false,
        resolve: name => {
          const m = /^(Same|Cross) (\d+)$/.exec(name);
          if (!m) return undefined;
          return `entities/${m[1].toLowerCase()}-${m[2]}`;
        },
        keepFrom,
        paths: new Set([
          ...Array.from({ length: 10 }, (_, i) => `entities/same-${i}`),
          ...Array.from({ length: 3 }, (_, i) => `entities/cross-${i}`),
        ]),
        cap: {
          total: 8,
          crossSource: 3,
          isCrossSource: rel => rel.startsWith('entities/cross-'),
          score: rel => {
            if (rel.startsWith('entities/cross-')) {
              return { count: 0, weight: 0, rarest: Number.POSITIVE_INFINITY, degree: 5 };
            }
            const idx = Number(rel.split('-')[1]);
            // Same 0 and Same 1 are the weakest same-note entries and should be dropped.
            return { count: idx, weight: idx * 0.1, rarest: 10 - idx, degree: 1 };
          },
        },
        onRefused: (section, names, reason) => refused.push({ section, names, reason }),
      },
    );

    const rendered = out.match(/^- \[\[.*\]\]$/gm) ?? [];
    // All 3 cross-source entries survive despite score 0; 2 weakest same-note entries drop (10 -> 8).
    expect(rendered).toEqual([
      '- [[entities/cross-0|Cross 0]]',
      '- [[entities/same-2|Same 2]]',
      '- [[entities/same-3|Same 3]]',
      '- [[entities/same-4|Same 4]]',
      '- [[entities/cross-1|Cross 1]]',
      '- [[entities/same-5|Same 5]]',
      '- [[entities/same-6|Same 6]]',
      '- [[entities/same-7|Same 7]]',
      '- [[entities/same-8|Same 8]]',
      '- [[entities/same-9|Same 9]]',
      '- [[entities/cross-2|Cross 2]]',
    ]);
    expect(refused).toEqual([
      { section: 'entities', names: ['Same 0', 'Same 1'], reason: 'cap' },
    ]);
  });

  it('gives kept entries no incumbent advantage over stronger new entries in the same bucket', () => {
    const keepFrom = [
      '# Self',
      '',
      '## Related Entities',
      '',
      '- [[entities/weak-kept|Weak Kept]]',
      '- [[entities/mid-kept|Mid Kept]]',
      '',
      '## Related Concepts',
      '',
    ].join('\n');

    const refused: Array<{ section: string; names: string[]; reason?: string }> = [];
    const out = renderRelatedSections(
      '# Self\n\n## Related Entities\n\n## Related Concepts\n',
      ['Strong New'],
      [],
      'Related Entities',
      'Related Concepts',
      {
        preserveCase: false,
        resolve: name => `entities/${name.toLowerCase().replace(/\s+/g, '-')}`,
        keepFrom,
        paths: new Set(['entities/weak-kept', 'entities/mid-kept', 'entities/strong-new']),
        cap: {
          total: 2,
          crossSource: 1,
          isCrossSource: () => false,
          score: rel => {
            if (rel === 'entities/strong-new') return { count: 5, weight: 2, rarest: 2, degree: 1 };
            if (rel === 'entities/mid-kept') return { count: 2, weight: 1, rarest: 3, degree: 2 };
            return { count: 0, weight: 0, rarest: Number.POSITIVE_INFINITY, degree: 5 };
          },
        },
        onRefused: (section, names, reason) => refused.push({ section, names, reason }),
      },
    );

    expect(out.match(/^- \[\[.*\]\]$/gm)).toEqual([
      '- [[entities/mid-kept|Mid Kept]]',
      '- [[entities/strong-new|Strong New]]',
    ]);
    expect(refused).toEqual([
      { section: 'entities', names: ['Weak Kept'], reason: 'cap' },
    ]);
  });

  it('protects canonical external user notes (#326) from cap drops', () => {
    const keepFrom = [
      '# Self',
      '',
      '## Related Entities',
      '',
      '- [[notes/Klotho.md|Klotho]]',
      '- [[entities/a|A]]',
      '- [[entities/b|B]]',
      '',
      '## Related Concepts',
      '',
    ].join('\n');

    const out = renderRelatedSections(
      '# Self\n\n## Related Entities\n\n## Related Concepts\n',
      [],
      [],
      'Related Entities',
      'Related Concepts',
      {
        preserveCase: false,
        resolve: name => name === 'A' ? 'entities/a' : name === 'B' ? 'entities/b' : undefined,
        keepFrom,
        paths: new Set(['entities/a', 'entities/b']),
        canonicalFolders: ['notes'],
        cap: {
          total: 1,
          crossSource: 0,
          isCrossSource: () => false,
          score: rel => rel === 'entities/b'
            ? { count: 3, weight: 1, rarest: 2, degree: 1 }
            : { count: 0, weight: 0, rarest: Number.POSITIVE_INFINITY, degree: 9 },
        },
      },
    );

    expect(out.match(/^- \[\[.*\]\]$/gm)).toEqual([
      '- [[notes/Klotho.md|Klotho]]',
      '- [[entities/b|B]]',
    ]);
  });
});

describe('applyRelatedLinks dual-bucket cap wiring (#729 Phase 2 + #664)', () => {
  it('prunes over-ceiling kept entries through the co-citation graph and logs [Related cap]', async () => {
    const debugSpy = vi.spyOn(console, 'debug').mockImplementation(() => {});
    try {
      const edges: Record<string, string[]> = {
        'entities/self': ['sources/s1', 'concepts/t1', 'concepts/t2'],
      };
      const pages = [{ path: 'wiki/entities/self.md', title: 'Self', wikiLink: '[[entities/self|Self]]', aliases: [] }];
      for (let i = 0; i < 9; i++) {
        edges[`entities/same-${i}`] = i >= 1 ? ['sources/s1', 'concepts/t1', 'concepts/t2'] : ['sources/s1'];
        pages.push({ path: `wiki/entities/same-${i}.md`, title: `Same ${i}`, wikiLink: `[[entities/same-${i}|Same ${i}]]`, aliases: [] });
      }
      edges['entities/cross-0'] = ['sources/s2'];
      pages.push({ path: 'wiki/entities/cross-0.md', title: 'Cross 0', wikiLink: '[[entities/cross-0|Cross 0]]', aliases: [] });
      const graph = graphOf(edges);

      const keepFrom = [
        '# Self',
        '',
        '## Related Entities',
        '',
        ...Array.from({ length: 9 }, (_, i) => `- [[entities/same-${i}|Same ${i}]]`),
        '- [[entities/cross-0|Cross 0]]',
        '',
        '## Related Concepts',
        '',
      ].join('\n');

      const out = await applyRelatedLinks(
        {
          settings: { wikiFolder: 'wiki', extractionGranularity: 'standard' },
          getExistingWikiPages: () => Promise.resolve(pages),
          getCoCitationGraph: () => graph,
        },
        '# Self\n\n## Related Entities\n\n## Related Concepts\n',
        {},
        { related_entities: 'Related Entities', related_concepts: 'Related Concepts' },
        { pageType: 'entity', keepFrom, selfPath: 'wiki/entities/self.md' },
      );

      expect(out).not.toContain('[[entities/same-0|Same 0]]');
      expect(out).toContain('[[entities/cross-0|Cross 0]]');
      expect(debugSpy).toHaveBeenCalledWith(expect.stringContaining('[Related cap]'));
    } finally {
      debugSpy.mockRestore();
    }
  });

  it('wires getCoCitationGraph on WikiEngine and selfPath across all three page factories', () => {
    expect(readSrc('wiki/wiki-engine.ts')).toContain('getCoCitationGraph:');
    expect(readSrc('wiki/page-factory/create-page.ts')).toContain('selfPath: path');
    expect(readSrc('wiki/page-factory/merge-page.ts')).toContain('selfPath: path');
    expect(readSrc('wiki/page-factory/related-page.ts')).toContain('selfPath: page.path');
  });

  it('clears activeCoCitationGraph and coCitationRun on full cache/graph invalidation (#1210)', () => {
    const engineSrc = readSrc('wiki/wiki-engine.ts');
    expect(engineSrc).toMatch(/invalidateGraph\(\): void \{[\s\S]{0,160}this\.activeCoCitationGraph = null;/);
    expect(engineSrc).toMatch(/invalidatePageCaches\(path\?: string\): void \{[\s\S]{0,200}this\.activeCoCitationGraph = null;/);
  });
});

describe('renderRelatedSections dual-bucket edge cases (#1210)', () => {
  it('promotes a kept entry to cross-source when projected incoming matches it and strips .md before graph lookup', () => {
    const keepFrom = [
      '# Self',
      '',
      '## Related Entities',
      '',
      '- [[entities/kept-proj.md|Kept Proj]]',
      '- [[entities/same-1.md|Same 1]]',
      '- [[entities/same-2.md|Same 2]]',
      '',
      '## Related Concepts',
      '',
    ].join('\n');
    const seenKeys: string[] = [];
    const out = renderRelatedSections(
      '# Self\n\n## Related Entities\n\n## Related Concepts\n',
      ['Kept Proj'],
      [],
      'Related Entities',
      'Related Concepts',
      {
        preserveCase: false,
        resolve: name => name === 'Kept Proj' ? 'entities/kept-proj' : undefined,
        keepFrom,
        paths: new Set(['entities/kept-proj', 'entities/same-1.md', 'entities/same-2.md']),
        projected: { entities: ['Kept Proj'], concepts: [] },
        cap: {
          total: 1,
          crossSource: 1,
          isCrossSource: rel => {
            seenKeys.push(rel);
            return false;
          },
          score: rel => {
            seenKeys.push(rel);
            return rel === 'entities/same-2'
              ? { count: 4, weight: 2, rarest: 2, degree: 1 }
              : { count: 0, weight: 0, rarest: Number.POSITIVE_INFINITY, degree: 9 };
          },
        },
      },
    );

    expect(out.match(/^- \[\[.*\]\]$/gm)).toEqual([
      '- [[entities/kept-proj|Kept Proj]]',
      '- [[entities/same-2.md|Same 2]]',
    ]);
    expect(seenKeys.some(k => k.endsWith('.md'))).toBe(false);
    expect(seenKeys).toContain('entities/same-2');
  });
});
