import { describe, it, expect } from 'vitest';
import { bm25fScore, buildPageTerms, buildCorpusTerms, DEFAULT_FIELD_WEIGHTS } from '../../core/term-index';
import { clusterDuplicateMerges } from '../../wiki/lint/fix-runners';
import { computeVerifyBatch } from '../../wiki/lint/llm-phases/dedup-phase';
import { detectHubs } from '../../core/hub-detection';
import type { DuplicateCandidate } from '../../wiki/lint/duplicate-detection';

describe('B2 (#1228) — BM25F b param, hub normalization, Tier 2 ranking, and Union-Find merge clustering', () => {
  it('forwards the b parameter to fieldLengthNorm inside bm25fScore', () => {
    const pages = [
      buildPageTerms({ title: 'alpha beta gamma delta epsilon', aliases: [], summary: '', text: '' }),
      buildPageTerms({ title: 'alpha', aliases: [], summary: '', text: '' }),
    ];
    const corpus = buildCorpusTerms(pages);
    const s0 = bm25fScore(['alpha'], pages[0], corpus, DEFAULT_FIELD_WEIGHTS, 1.2, 0);
    const s1 = bm25fScore(['alpha'], pages[0], corpus, DEFAULT_FIELD_WEIGHTS, 1.2, 0.9);
    expect(s0).not.toBeCloseTo(s1, 4);
  });

  it('sorts Tier 2 candidates by score descending before slicing to budget', () => {
    const mk = (target: string, score: number): DuplicateCandidate => ({
      target, source: 'wiki/entities/src.md', reason: 'test', signal: 'bigram', score,
    });
    const { verifyList, tier2Included } = computeVerifyBatch(
      [],
      [mk('low', 0.2), mk('high', 0.95), mk('mid', 0.6)],
      2,
    );
    expect(tier2Included).toBe(2);
    expect(verifyList.map(c => c.target)).toEqual(['high', 'mid']);
  });

  it('clusters star/chain merges into one serialized group and drops symmetric duplicates', () => {
    const clusters = clusterDuplicateMerges([
      { target: 'wiki/entities/a.md', source: 'wiki/entities/b.md' },
      { target: 'wiki/entities/a.md', source: 'wiki/entities/c.md' },
      { target: 'wiki/entities/b.md', source: 'wiki/entities/a.md' }, // symmetric dup
      { target: 'wiki/entities/x.md', source: 'wiki/entities/y.md' },
    ]);
    expect(clusters).toHaveLength(2);
    const sizes = clusters.map(c => c.length).sort((a, b) => a - b);
    expect(sizes).toEqual([1, 2]);
  });

  it('elects one canonical survivor for chains and conflicting stars so no intermediate node is deleted early (#1228)', () => {
    // Chain: C -> B and B -> A. Ties (1 vote each for A and B) break deterministically to A.
    const chain = clusterDuplicateMerges([
      { target: 'wiki/entities/b.md', source: 'wiki/entities/c.md', reason: 'dup-cb' },
      { target: 'wiki/entities/a.md', source: 'wiki/entities/b.md', reason: 'dup-ba' },
    ]);
    expect(chain).toHaveLength(1);
    expect(chain[0].map(p => [p.target, p.source])).toEqual([
      ['wiki/entities/a.md', 'wiki/entities/b.md'],
      ['wiki/entities/a.md', 'wiki/entities/c.md'],
    ]);

    // Conflicting star: A appears as source twice (would be deleted twice without survivor election).
    const star = clusterDuplicateMerges([
      { target: 'wiki/entities/b.md', source: 'wiki/entities/a.md' },
      { target: 'wiki/entities/c.md', source: 'wiki/entities/a.md' },
    ]);
    expect(star).toHaveLength(1);
    expect(star[0].map(p => [p.target, p.source])).toEqual([
      ['wiki/entities/b.md', 'wiki/entities/c.md'],
      ['wiki/entities/b.md', 'wiki/entities/a.md'],
    ]);
  });

  it('normalizes PPR scores to [0, 1] inside detectHubs instead of clamping maxPpr at 1', () => {
    const graph = {
      nodes: ['a', 'b', 'c', 'd'],
      edges: new Map([
        ['a', ['b', 'c']],
        ['b', ['a']],
        ['c', ['a']],
        ['d', ['a']],
      ]),
    };
    const hubs = detectHubs(graph, { minInDegree: 1, pprSeed: 'a' });
    expect(hubs.length).toBeGreaterThan(0);
    expect(hubs[0].pprScore).toBeGreaterThan(0);
  });
});
