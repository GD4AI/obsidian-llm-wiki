// One pass, shared by the three page factories: resolve the Related links
// against every page in the vault (#482 stage 2 — the prompt carries no page
// list any more), then write the two Related sections from the typed lists
// (core/related-sections.ts). A rewrite hands the body it replaces in
// `keepFrom`, so the relations the page already had stay in front.

import { correctRelatedLinkPrefixes, buildVaultResolver } from '../../core/related-link-corrector';
import { filterValidCanonicalFolders } from '../../core/canonical-deferral';
import { renderRelatedSections } from '../../core/related-sections';
import type { Folder, RelatedProjection } from '../../core/related-sections';
import { RELATED_BUDGET } from '../../constants';
import type { ExtractionGranularity } from '../../constants';
import type { WikiPageRef } from '../../types';

interface RelatedLinkCtx {
  settings: {
    wikiFolder: string;
    slugCase?: string;
    extractionGranularity?: ExtractionGranularity;
    canonicalEntityFolders?: string[];
  };
  /**
   * The granularity this run resolved to (#168). Present on the engine's own
   * context; a caller that builds a narrower one falls back to the setting.
   */
  granularity?: ExtractionGranularity;
  /** The wiki page index, through the engine's own held copy (Issue #662). */
  getExistingWikiPages(): Promise<WikiPageRef[]>;
}

interface RelatedLists {
  related_entities?: string[];
  related_concepts?: string[];
}

/** `getSectionLabels(settings)` — the two Related labels are read by key. */
type RelatedLabels = Record<string, string>;

/**
 * The `opts` a writer passes to `applyRelatedLinks`, in one place (#664).
 *
 * Two callers need the same three-way union, and building it inline put the line
 * ratchet over its ceiling on `mergePage`.
 */
export function relatedWriteOpts(
  pageType: 'entity' | 'concept',
  base: { keepFrom?: string; selfPath?: string },
  projected?: RelatedProjection,
): { pageType: 'entity' | 'concept'; keepFrom?: string; selfPath?: string; projected?: RelatedProjection } {
  return { pageType, ...base, ...(projected !== undefined ? { projected } : {}) };
}

export async function applyRelatedLinks(
  ctx: RelatedLinkCtx,
  content: string,
  lists: RelatedLists,
  labels: RelatedLabels,
  opts: { pageType: 'entity' | 'concept'; keepFrom?: string; selfPath?: string; projected?: RelatedProjection },
): Promise<string> {
  const firstSection: Folder = opts.pageType === 'concept' ? 'concepts' : 'entities';
  const vaultIndex = { wikiFolder: ctx.settings.wikiFolder, pages: await ctx.getExistingWikiPages() };
  const prefixed = correctRelatedLinkPrefixes(
    content,
    lists.related_entities,
    lists.related_concepts,
    labels.related_entities,
    labels.related_concepts,
    vaultIndex,
  );
  // The run resolved this once (#168); the raw setting would price a folder
  // ingest by the single-file dropdown.
  const budget = RELATED_BUDGET[ctx.granularity ?? ctx.settings.extractionGranularity ?? 'standard'];
  const ceiling = budget.total;
  // #729 Phase 2, step 1 — the gate-zero prune needs to know what the vault holds.
  // The paths are relative to the wiki folder and carry no extension, the same
  // shape `buildVaultResolver` registers, so a kept entry and a vault page are
  // compared under one key. `entities/` and `concepts/` only: `sources/` is never
  // a body-link target, and `contradictions/` pages are not referenced by name.
  const prefix = ctx.settings.wikiFolder + '/';
  const paths = new Set<string>();
  for (const page of vaultIndex.pages) {
    if (!page.path.startsWith(prefix)) continue;
    const rel = page.path.slice(prefix.length).replace(/\.md$/, '');
    if (rel.startsWith('entities/') || rel.startsWith('concepts/')) paths.add(rel);
  }
  const { valid: canonicalFolders } = filterValidCanonicalFolders(
    ctx.settings.canonicalEntityFolders ?? [],
    ctx.settings.wikiFolder,
  );
  return renderRelatedSections(
    prefixed,
    lists.related_entities,
    lists.related_concepts,
    labels.related_entities,
    labels.related_concepts,
    {
      preserveCase: ctx.settings.slugCase === 'preserve',
      resolve: buildVaultResolver(vaultIndex),
      keepFrom: opts.keepFrom,
      paths,
      ...(canonicalFolders.length > 0 ? { canonicalFolders } : {}),
      // #664, first half: the page-level budget bounds what a write may ADD. Kept
      // entries are untouched, so a list already over the ceiling keeps every entry
      // and simply stops growing until #729 Phase 2 truncates it.
      ceiling,
      // #664, second half: the cross-source entries this write adds are named, so
      // the ceiling can hold their slots back from the note-grounded names instead
      // of refusing them last. Absent means the note-grounded side has the whole
      // budget, which is every write that carried no projection.
      ...(opts.projected !== undefined ? { projected: opts.projected, projectedBudget: budget.crossSource } : {}),
      // The ceiling refuses silently: nothing is written, so nothing shows on the
      // page. This line is the only trace, and it is `console.debug`, so production
      // builds strip it (#664).
      //
      // The two reasons are worded apart, because they are different facts: a
      // ceiling refusal is a budget decision, and an unresolvable entry is a
      // removal. A trace that called the second one a refusal would hide the
      // only sign that the page lost an entry.
      onRefused: (section, names, reason) => {
        if (reason === 'unresolvable') {
          console.debug(`[Related prune] ${opts.pageType} page dropped ${names.length} ${section} entr(ies) that resolve to nothing: ${names.join(', ')}`);
          return;
        }
        console.debug(`[Related ceiling] ${opts.pageType} page kept ${ceiling} entries, refused ${names.length} new ${section} name(s): ${names.join(', ')}`);
      },
      firstSection,
      ...(opts.selfPath !== undefined ? { selfPath: opts.selfPath } : {}) },
  );
}
