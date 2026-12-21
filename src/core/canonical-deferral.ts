// Issue #326 Track B — decide, after extraction, which candidates the wiki should defer to the
// user's own notes without creating redirect stubs or modifying those notes.
//
// The index (`canonical-index.ts`) answers "does a note the user nominated already own this
// name". This module turns that answer into a plan: which candidates to leave out of page
// generation, which already-existing wiki pages to leave untouched, and how to preserve the
// extraction summary and outgoing links on the source page and in Related lists.

import type { SourceAnalysis, EntityInfo, ConceptInfo } from '../types';
import { canonicalKey, type CanonicalIndex } from './canonical-index';

/** One candidate the wiki defers to a note the user owns. */
export interface DeferredCandidate {
  readonly name: string;
  readonly kind: 'entity' | 'concept';
  /** The note the candidate defers to, as a normalized vault path (e.g. `notes/Klotho.md`). */
  readonly notePath: string;
  /** The extraction's own record, carrying its summary and provenance. */
  readonly item: EntityInfo | ConceptInfo;
  /** Set when a wiki page already exists at the candidate's normal wiki path (left untouched). */
  readonly existingWikiPath?: string;
}

export interface CanonicalDeferralPlan {
  /** What survives for page generation, in the extraction's own order. */
  readonly entities: EntityInfo[];
  readonly concepts: ConceptInfo[];
  /** Every candidate deferred to a user-owned note (includes `keptExisting`). */
  readonly deferred: readonly DeferredCandidate[];
  /** Subset of `deferred` whose normal wiki path already exists and was left untouched. */
  readonly keptExisting: readonly DeferredCandidate[];
  /** Keys more than one nominated note claims, so the caller can warn once. */
  readonly collisions: ReadonlyMap<string, readonly string[]>;
}

export interface CanonicalDeferralOptions {
  /** Note paths that must never be deferred to (e.g. the source note being ingested). */
  readonly excludePaths?: readonly string[];
  /**
   * Optional lookup returning an already-existing wiki page path for a candidate, or `null`.
   * When non-null, the existing wiki page is left untouched (neither overwritten nor merged) and
   * recorded in `keptExisting`.
   */
  readonly findExistingWikiPath?: (name: string, kind: 'entity' | 'concept') => string | null;
}

const EMPTY: ReadonlyMap<string, readonly string[]> = new Map();

function normalizeFolder(raw: string): string {
  return raw
    .trim()
    .replace(/\\/g, '/')
    .replace(/\/+/g, '/')
    .replace(/^\/+/, '')
    .replace(/\/+$/, '');
}

/**
 * True when a nominated canonical folder overlaps `wikiFolder` in either direction
 * (empty/root, equal, nested inside `wikiFolder`, or containing `wikiFolder`).
 */
export function foldersOverlapWiki(folder: string, wikiFolder: string): boolean {
  const f = normalizeFolder(folder);
  const w = normalizeFolder(wikiFolder);
  if (!f || !w) return true;
  return f === w || f.startsWith(`${w}/`) || w.startsWith(`${f}/`);
}

/**
 * Filter nominated canonical folders, separating safe user-note folders from any folder that
 * overlaps `wikiFolder` in either direction.
 */
export function filterValidCanonicalFolders(
  folders: readonly string[],
  wikiFolder: string,
): { valid: string[]; rejected: string[] } {
  const valid: string[] = [];
  const rejected: string[] = [];
  for (const raw of folders) {
    const normalized = normalizeFolder(raw);
    if (!normalized) continue;
    if (foldersOverlapWiki(normalized, wikiFolder)) {
      rejected.push(normalized);
    } else if (!valid.includes(normalized)) {
      valid.push(normalized);
    }
  }
  return { valid, rejected };
}

/** Format the canonical vault wikilink for a user note, e.g. `[[notes/Klotho.md|Klotho]]`. */
export function formatCanonicalNoteLink(notePath: string): string {
  const basename = (notePath.split('/').pop() ?? notePath).replace(/\.md$/i, '');
  return `[[${notePath}|${basename}]]`;
}

/**
 * Split an extraction into what the wiki writes and what it defers to user-owned notes.
 *
 * - Empty index returns the input arrays by identity so default behavior is unchanged by construction.
 * - A name claimed by both an entity and a concept defers once and drops twice, preventing a
 *   duplicate page under the other folder.
 * - No stub page is ever planned; existing wiki pages at a deferred path stay untouched.
 */
export function planCanonicalDeferrals(
  analysis: SourceAnalysis,
  index: CanonicalIndex,
  options: CanonicalDeferralOptions = {},
): CanonicalDeferralPlan {
  if (index.isEmpty) {
    return {
      entities: analysis.entities,
      concepts: analysis.concepts,
      deferred: [],
      keptExisting: [],
      collisions: EMPTY,
    };
  }

  const excluded = new Set(options.excludePaths ?? []);
  const deferred: DeferredCandidate[] = [];
  const keptExisting: DeferredCandidate[] = [];
  const claimed = new Set<string>();
  const entities: EntityInfo[] = [];
  const concepts: ConceptInfo[] = [];

  const consider = (item: EntityInfo | ConceptInfo, kind: 'entity' | 'concept'): 'write' | 'defer' | 'drop' => {
    const name = item.name;
    const lookup = index.lookup(name);
    if (lookup.notePath === null) return 'write';
    if (excluded.has(lookup.notePath)) return 'write';
    const key = lookup.matchedKey ?? name;
    if (claimed.has(key)) return 'drop';
    claimed.add(key);
    const existingWikiPath = options.findExistingWikiPath?.(name, kind) ?? undefined;
    const entry: DeferredCandidate = {
      name,
      kind,
      notePath: lookup.notePath,
      item,
      ...(existingWikiPath ? { existingWikiPath } : {}),
    };
    deferred.push(entry);
    if (existingWikiPath) keptExisting.push(entry);
    return 'defer';
  };

  for (const item of analysis.entities) {
    if (consider(item, 'entity') === 'write') entities.push(item);
  }
  for (const item of analysis.concepts) {
    if (consider(item, 'concept') === 'write') concepts.push(item);
  }

  return { entities, concepts, deferred, keptExisting, collisions: index.collisionReport };
}

/**
 * Rewrite Related entries on surviving candidates and `analysis.related_pages` so references to a
 * deferred subject target the user's note instead of a wiki page that will not be written.
 */
export function retargetDeferredRelatedLinks(
  analysis: SourceAnalysis,
  deferred: readonly DeferredCandidate[],
): void {
  if (deferred.length === 0) return;
  const targets = new Map<string, string>();
  for (const item of deferred) {
    targets.set(canonicalKey(item.name), formatCanonicalNoteLink(item.notePath));
  }
  const mapEntry = (raw: string): string => targets.get(canonicalKey(raw)) ?? raw;

  for (const entity of analysis.entities) {
    if (entity.related_entities?.length) {
      entity.related_entities = entity.related_entities.map(mapEntry);
    }
    if (entity.related_concepts?.length) {
      entity.related_concepts = entity.related_concepts.map(mapEntry);
    }
  }
  for (const concept of analysis.concepts) {
    if (concept.related_entities?.length) {
      concept.related_entities = concept.related_entities.map(mapEntry);
    }
    if (concept.related_concepts?.length) {
      concept.related_concepts = concept.related_concepts.map(mapEntry);
    }
  }
  if (analysis.related_pages?.length) {
    analysis.related_pages = analysis.related_pages.map(mapEntry);
  }
}

/**
 * Append a deterministic bullet list to the source page recording every deferred subject's
 * wikilink and extraction summary sentence. Never touches the user's own note.
 */
export function appendDeferredSourceSection(
  sourceMarkdown: string,
  deferred: readonly DeferredCandidate[],
): string {
  if (deferred.length === 0) return sourceMarkdown;
  const lines = deferred.map((item) => {
    const link = formatCanonicalNoteLink(item.notePath);
    const summary = (item.item.summary ?? '').replace(/\s+/g, ' ').trim();
    return summary ? `- ${link} — ${summary}` : `- ${link}`;
  });
  const section = `## Deferred to Your Notes\n\n${lines.join('\n')}`;
  const trimmed = sourceMarkdown.replace(/\s+$/, '');
  return `${trimmed}\n\n${section}\n`;
}
