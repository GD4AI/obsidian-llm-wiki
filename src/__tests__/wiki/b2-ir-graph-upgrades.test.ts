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
