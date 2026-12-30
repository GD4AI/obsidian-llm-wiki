import { describe, it, expect } from 'vitest';
import { bm25fScore, buildPageTerms, buildCorpusTerms, DEFAULT_FIELD_WEIGHTS } from '../../core/term-index';
import { clusterDuplicateMerges, runDuplicateMerges } from '../../wiki/lint/fix-runners';
import type { LintContext } from '../../wiki/lint/types';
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

  it('preserves user-confirmed merge direction on chains and skips conflicting fan-outs in runDuplicateMerges (#1228)', async () => {
    const makeCtx = () => {
      const calls: Array<[string, string]> = [];
      const ctx = {
        settings: { language: 'en', wikiFolder: 'wiki', pageGenerationConcurrency: 1 },
        wikiEngine: {
          mergeDuplicatePages: async (target: string, source: string) => {
            calls.push([target, source]);
            return 'merged';
          },
        },
      } as unknown as LintContext;
      return { ctx, calls };
    };

    // Chain forward order: Mango -> Apfel, Apfel -> Zitrone leaves Zitrone.
    const fwd = makeCtx();
    const rFwd = await runDuplicateMerges(fwd.ctx, undefined, [
      { target: 'wiki/entities/Apfel.md', source: 'wiki/entities/Mango.md', reason: 'dup-1' },
      { target: 'wiki/entities/Zitrone.md', source: 'wiki/entities/Apfel.md', reason: 'dup-2' },
    ]);
    expect(rFwd.merged).toBe(2);
    expect(fwd.calls).toEqual([
      ['wiki/entities/Apfel.md', 'wiki/entities/Mango.md'],
      ['wiki/entities/Zitrone.md', 'wiki/entities/Apfel.md'],
    ]);

    // Chain reverse order: Apfel -> Zitrone, Mango -> Apfel follows Apfel -> Zitrone, leaving Zitrone.
    const rev = makeCtx();
    const rRev = await runDuplicateMerges(rev.ctx, undefined, [
      { target: 'wiki/entities/Zitrone.md', source: 'wiki/entities/Apfel.md', reason: 'dup-2' },
      { target: 'wiki/entities/Apfel.md', source: 'wiki/entities/Mango.md', reason: 'dup-1' },
    ]);
    expect(rRev.merged).toBe(2);
    expect(rev.calls).toEqual([
      ['wiki/entities/Zitrone.md', 'wiki/entities/Apfel.md'],
      ['wiki/entities/Zitrone.md', 'wiki/entities/Mango.md'],
    ]);

    // Conflicting fan-out: Vitamin-K -> K1, Vitamin-K -> K2 must NOT invent K2 -> K1.
    const fork = makeCtx();
    const rFork = await runDuplicateMerges(fork.ctx, undefined, [
      { target: 'wiki/entities/Vitamin-K1.md', source: 'wiki/entities/Vitamin-K.md', reason: 'dup-k1' },
      { target: 'wiki/entities/Vitamin-K2.md', source: 'wiki/entities/Vitamin-K.md', reason: 'dup-k2' },
    ]);
    expect(rFork.merged).toBe(1);
    expect(fork.calls).toEqual([
      ['wiki/entities/Vitamin-K1.md', 'wiki/entities/Vitamin-K.md'],
    ]);
    expect(rFork.results.some(line => line.includes('Vitamin-K2.md') && line.includes('skipped'))).toBe(true);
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
