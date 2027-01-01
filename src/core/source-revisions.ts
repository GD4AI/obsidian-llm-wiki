// Issue #220 — which revision of each source a wiki page was written from.
//
// A `sources/` page is re-stamped on every ingest, so after a re-ingest it says
// nothing about an entity or concept page the new extraction no longer names: that
// page keeps the text of the old note version while the drift scan sees a current
// source page. The page itself has to carry the revision.
//
// One entry per source, not one value per page: a page several notes wrote has
// several revisions, and a single field would belong to whichever wrote it last.
//
// The revision is the source page's `linkHash` (#677), so a rewritten link path does
// not make a page look outdated. The field is recorded and reported, never consulted
// by a merge.

import { originNoteRefs, parseFrontmatter, replaceOrInsertYamlListField, type FrontmatterData } from './frontmatter';

export const SOURCE_REVISIONS_KEY = 'source_revisions';

/** Recorded revisions of the sources the page still lists. An entry is `sources/<slug> <revision>`. */
export function readSourceRevisions(fm: FrontmatterData): Map<string, string> {
  const revisions = new Map<string, string>();
  const raw: unknown = fm[SOURCE_REVISIONS_KEY];
  if (!Array.isArray(raw)) return revisions;
  const listed = originNoteRefs(fm);
  for (const entry of raw) {
    const text = String(entry).trim();
    const gap = text.lastIndexOf(' ');
    if (gap === -1) continue;
    const ref = text.slice(0, gap).trim();
    if (listed.includes(ref)) revisions.set(ref, text.slice(gap + 1));
  }
  return revisions;
}

/** The revision a `sources/` page was built from, or null on pages older than `linkHash`. */
export function revisionOfSourcePage(sourcePageContent: string): string | null {
  const hash: unknown = parseFrontmatter(sourcePageContent)?.linkHash;
  return typeof hash === 'string' && hash ? hash : null;
}

/** Record `revision` for `ref`. Unchanged when the page does not list that source. */
export function stampSourceRevision(content: string, ref: string, revision: string): string {
  const fm = parseFrontmatter(content);
  if (!fm || !originNoteRefs(fm).includes(ref)) return content;
  const revisions = readSourceRevisions(fm);
  if (revisions.get(ref) === revision) return content;
  revisions.set(ref, revision);
  return replaceOrInsertYamlListField(content, SOURCE_REVISIONS_KEY, [...revisions].map(([r, h]) => `${r} ${h}`));
}
