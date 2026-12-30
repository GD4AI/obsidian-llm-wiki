import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GraphCache } from '../../wiki/engine-internals/graph-cache';
import * as domainAxis from '../../core/domain-axis';
import { activeVocabularyLists } from '../../core/vocabulary';
import type { App } from 'obsidian';
import type { LLMWikiSettings } from '../../types';

describe('Conflict-free #1227/#1228 perf wins', () => {
  it('GraphCache rebuilds when getFingerprint changes on the same path set (#1227)', async () => {
    let version = 'v1';
    const loadPages = vi.fn(async (paths: Set<string>) =>
      [...paths].map(p => ({ path: p, content: version === 'v1' ? '[[b]]' : '[[c]]' })),
    );
    const cache = new GraphCache({
      wikiFolder: 'wiki',
      loadPages,
      getFingerprint: () => version,
    });
    const paths = new Set(['entities/a', 'entities/b', 'entities/c']);

    const g1 = await cache.getOrBuild(paths);
    expect(loadPages).toHaveBeenCalledTimes(1);
    expect(g1.edges.get('entities/a')).toContain('entities/b');

    // Same path set, same fingerprint -> cache hit.
    await cache.getOrBuild(new Set(paths));
    expect(loadPages).toHaveBeenCalledTimes(1);

    // Same path set, changed mtime/size fingerprint -> rebuild.
    version = 'v2';
    const g2 = await cache.getOrBuild(new Set(paths));
    expect(loadPages).toHaveBeenCalledTimes(2);
    expect(g2.edges.get('entities/a')).toContain('entities/c');
    expect(g2.edges.get('entities/a')).not.toContain('entities/b');
  });

  it('activeVocabularyLists harvests the vault vocabulary once per call (#1227)', () => {
    const spy = vi.spyOn(domainAxis, 'collectActiveVocabulary').mockReturnValue(['domain/ml']);
    try {
      const lists = activeVocabularyLists(
        {} as App,
        { entityTags: ['person'], conceptTags: ['theory'] } as unknown as LLMWikiSettings,
      );
      expect(spy).toHaveBeenCalledTimes(1);
      expect(lists.entities).toContain('domain/ml');
      expect(lists.concepts).toContain('domain/ml');
      expect(lists.entities).toContain('person');
      expect(lists.concepts).toContain('theory');
    } finally {
      spy.mockRestore();
    }
  });

  it('precomputes bigrams and normalized names per page before the pairwise loop (#1228)', () => {
    const src = readFileSync(join(process.cwd(), 'src/wiki/lint/duplicate-detection.ts'), 'utf8');
    expect(src).toContain('const prepared = bucketPages.map');
    expect(src).not.toContain('computeJaccard(bigrams(nameA), bigrams(nameB))');
  });

  it('wires mtime/size stat fingerprinting into WikiEngine GraphCache (#1227)', () => {
    const src = readFileSync(join(process.cwd(), 'src/wiki/wiki-engine.ts'), 'utf8');
    expect(src).toContain('getFingerprint:');
    expect(src).toContain('stat.mtime');
    expect(src).toContain('stat.size');
  });
});
