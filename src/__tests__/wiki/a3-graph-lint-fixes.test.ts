import { describe, it, expect } from 'vitest';
import { buildGraphFromContent } from '../../core/build-graph';
import { buildIncomingLinkIndex } from '../../wiki/lint/duplicate-detection';
import { scanOrphans } from '../../wiki/lint/scanners';
import { isGraphMature } from '../../core/ppr-cascade';
import { scanHubLinkDensity } from '../../core/hub-link-distinctiveness';

describe('A3 (#1223) — Lint graph, dedup ic:, orphan case, isGraphMature fixes', () => {
  it('resolves .md-less Obsidian wikilinks against full vault paths containing wikiFolder and .md', () => {
    const pages = [
      { path: 'wiki/entities/alpha.md', content: 'Links to [[entities/beta|Beta]] and [[wiki/concepts/gamma]] and [[delta]].' },
      { path: 'wiki/entities/beta.md', content: 'Links to [[entities/alpha]].' },
      { path: 'wiki/concepts/gamma.md', content: '' },
      { path: 'wiki/entities/delta.md', content: '' },
    ];
    const allPaths = new Set(pages.map(p => p.path));
    const graph = buildGraphFromContent(pages, allPaths, 'wiki');
    expect(graph.edges.get('wiki/entities/alpha.md')).toEqual([
      'wiki/entities/beta.md',
      'wiki/concepts/gamma.md',
      'wiki/entities/delta.md',
    ]);
  });

  it('resolves folder-qualified targets in buildIncomingLinkIndex for ic: dedup', () => {
    const pages = [
      { path: 'wiki/sources/s1.md', title: 'S1', content: 'See [[entities/alpha|Alpha]] and [[wiki/concepts/beta]].' },
      { path: 'wiki/entities/alpha.md', title: 'Alpha', content: '' },
      { path: 'wiki/concepts/beta.md', title: 'Beta', content: '' },
    ];
    const incoming = buildIncomingLinkIndex(pages);
    expect(incoming.get('wiki/sources/s1.md')).toEqual([
      'wiki/entities/alpha.md',
      'wiki/concepts/beta.md',
    ]);
  });

  it('matches mixed-case incoming links to lowercase paths in scanOrphans', () => {
    const pageMap = new Map([
      ['wiki/entities/alpha.md', { path: 'wiki/entities/alpha.md', basename: 'alpha', content: 'Mentions [[Entities/Beta]]' }],
      ['wiki/entities/beta.md', { path: 'wiki/entities/beta.md', basename: 'beta', content: 'Body' }],
    ]);
    const orphans = scanOrphans(pageMap, 'wiki');
    expect(orphans).not.toContain('wiki/entities/beta.md');
  });

  it('computes true largest weakly connected component in isGraphMature even when nodes[0] is an orphan', () => {
    const nodes = ['entities/00-orphan.md', 'entities/a.md', 'entities/b.md', 'entities/c.md', 'entities/d.md'];
    const edges = new Map<string, string[]>([
      ['entities/00-orphan.md', []],
      ['entities/a.md', ['entities/b.md']],
      ['entities/b.md', ['entities/c.md']],
      ['entities/c.md', ['entities/d.md']],
      ['entities/d.md', []],
    ]);
    expect(isGraphMature({ nodes, edges }, { minPages: 4, minEdges: 3, minEdgeDensity: 0.5 })).toBe(true);
  });

  it('resolves Related targets inside scanHubLinkDensity when graph nodes include wikiFolder and .md', () => {
    const pageMap = new Map([
      ['wiki/entities/hub.md', { path: 'wiki/entities/hub.md', basename: 'hub', content: '## Related Entities\n- [[entities/a]]\n- [[entities/b]]\n' }],
      ['wiki/entities/a.md', { path: 'wiki/entities/a.md', basename: 'a', content: '[[entities/hub]] [[entities/b]]' }],
      ['wiki/entities/b.md', { path: 'wiki/entities/b.md', basename: 'b', content: '[[entities/hub]] [[entities/a]]' }],
      ['wiki/entities/c.md', { path: 'wiki/entities/c.md', basename: 'c', content: '[[entities/hub]]' }],
    ]);
    const loaded = [...pageMap.values()].map(p => ({ path: p.path, content: p.content }));
    const graph = buildGraphFromContent(loaded, new Set(pageMap.keys()), 'wiki');
    const issues = scanHubLinkDensity(pageMap, graph, { wikiFolder: 'wiki', minInDegree: 2, reviewThreshold: 1.0 });
    expect(issues.length).toBeGreaterThanOrEqual(1);
    expect(issues[0].pagePath).toBe('wiki/entities/hub.md');
  });
});
