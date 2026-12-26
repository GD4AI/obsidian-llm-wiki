// build-graph.ts — v1.23.0 Graph Engine: wiki-link graph builder
//
// Pure function. Scans wiki page bodies for [[wiki-folder/path/to/page]] links
// and builds a { nodes, edges } Graph for use with pprCascade / Monte Carlo
// PPR. Zero IO, no side effects.
//
// The graph contains ALL known pages as nodes (allPaths), even those whose
// content was not loaded. Edges are derived only from the loaded page bodies.
// Pages with no outgoing links get an empty edge array.
//
// Strips fragment identifiers ([[path#section]]) and display text ([[path|text]])
// from wiki links. Deduplicates edges. Skips self-links.

import type { Graph } from './monte-carlo-ppr';
import { stripEmbeddedImageEvidenceSection } from './embedded-image-evidence';
import { stripPageFiguresSection } from './page-figures';

export type { Graph };

/**
 * Loaded page content for graph construction.
 */
export interface LoadedPage {
  path: string;
  content: string;
}

/**
 * Wiki-link regex: matches [[wiki-folder/path/to/page]] constructs.
 * Supports:
 *   - [[wiki/entities/page]] or [[wiki/concepts/name]]
 *   - [[wiki/entities/page|Display Text]]
 *   - [[wiki/entities/page#section|Text]]
 *   - [[wiki/entities/page#^block-id]]
 *
 * Group 1: the full wiki-link target (path + optional fragment)
 * Group 2: the raw path without fragment (entities/page)
 * Group 3: optional display text after `|`
 */
const WIKI_LINK_RE = /\[\[([^\]|#]+?)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]/g;

/**
 * Build a Graph from loaded page content.
 *
 * @param loadedPages — pages whose body content is available (may be empty).
 * @param allPaths — set of ALL known wiki page paths (nodes to include).
 * @param wikiFolder — the wiki folder prefix to strip from links (e.g. "wiki").
 * @returns a Graph with all paths as nodes and edges derived from loaded content.
 */
/** Precomputed lookup index so `buildGraphFromContent` runs in O(V + E) instead of O(V²) (#1223). */
export interface GraphLookupIndex {
  prefix: string;
  allPaths: Set<string>;
  byRelNoExt: Map<string, string>;
  bySlug: Map<string, string>;
  bySlugNoExt: Map<string, string>;
}

function buildGraphLookupIndex(allPaths: Set<string>, wikiFolder: string): GraphLookupIndex {
  const prefix = wikiFolder.endsWith('/') ? wikiFolder : wikiFolder + '/';
  const byRelNoExt = new Map<string, string>();
  const bySlug = new Map<string, string>();
  const bySlugNoExt = new Map<string, string>();

  for (const p of allPaths) {
    const rel = p.startsWith(prefix) ? p.slice(prefix.length) : p;
    const relNoExt = rel.replace(/\.md$/i, '');
    if (!byRelNoExt.has(relNoExt)) byRelNoExt.set(relNoExt, p);
    const slug = p.split('/').pop() || p;
    bySlug.set(slug, p);
    const slugNoExt = slug.replace(/\.md$/i, '');
    if (!bySlugNoExt.has(slugNoExt)) bySlugNoExt.set(slugNoExt, p);
  }
  return { prefix, allPaths, byRelNoExt, bySlug, bySlugNoExt };
}

export function buildGraphFromContent(
  loadedPages: LoadedPage[],
  allPaths: Set<string>,
  wikiFolder: string,
): Graph {
  const nodes = [...allPaths];
  const edges = new Map<string, string[]>();
  const lookup = buildGraphLookupIndex(allPaths, wikiFolder);

  // Initialize empty edge arrays for all known paths.
  for (const path of nodes) {
    edges.set(path, []);
  }

  for (const page of loadedPages) {
    edges.set(page.path, edgesForPage(page.content, page.path, allPaths, wikiFolder, lookup));
  }

  return { nodes, edges };
}

/**
 * The outgoing edges one page's body produces.
 *
 * Extracted from `buildGraphFromContent` on 2026-11-13 (#1018) so the incremental
 * path and the full build cannot disagree about what a link means. The incremental
 * path needs it alone: when a page is written during an ingest run, its edges are
 * added to the run's cached graph, and re-deriving them with a second regex would
 * be a second definition of "resolves to".
 *
 * Pure. Same inputs, same output, and the target order is the order the links
 * appear in the body.
 */
export function edgesForPage(
  content: string,
  sourcePath: string,
  allPaths: Set<string>,
  wikiFolder: string,
  lookupIndex?: GraphLookupIndex,
): string[] {
  // The visual-evidence section is an audit trail the model wrote, not part of the page's content:
  // a `[[...]]` inside it would be a link the page never asserted. Stripped here rather than at
  // each call site, so the full build and the incremental one cannot disagree about it.
  const body = stripPageFiguresSection(stripEmbeddedImageEvidenceSection(content));
  const lookup = lookupIndex ?? buildGraphLookupIndex(allPaths, wikiFolder);
  const { prefix, byRelNoExt, bySlug, bySlugNoExt } = lookup;

  const seen = new Set<string>();
  const out: string[] = [];
  WIKI_LINK_RE.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = WIKI_LINK_RE.exec(body)) !== null) {
    const rawTarget = match[1]; // e.g. "wiki/entities/dog" or "entities/dog" or "dog"
    const fullTarget = rawTarget.startsWith(prefix) ? rawTarget.slice(prefix.length) : rawTarget;
    const noExtTarget = fullTarget.replace(/\.md$/i, '');
    const slugHit = bySlug.get(fullTarget) ?? bySlugNoExt.get(noExtTarget);
    const resolvedPath =
      allPaths.has(fullTarget)
        ? fullTarget
        : allPaths.has(rawTarget)
          ? rawTarget
          : byRelNoExt.get(noExtTarget)
            ?? (slugHit && allPaths.has(slugHit) ? slugHit : null);
    if (resolvedPath === null || resolvedPath === sourcePath) continue;
    if (seen.has(resolvedPath)) continue;
    seen.add(resolvedPath);
    out.push(resolvedPath);
  }
  return out;
}
