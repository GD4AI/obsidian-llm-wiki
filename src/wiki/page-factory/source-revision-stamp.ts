// Issue #220 — writes the source revision onto the pages an ingest produces.
//
// The revision is read from the `sources/` page, which the ingest writes before any
// entity or concept page. That is the value the lint compares against, and it covers
// converted sources (PDF) whose raw file is not what the page was written from.

import { revisionOfSourcePage, stampSourceRevision } from '../../core/source-revisions';
import type { LLMWikiSettings } from '../../types';

interface StampContext {
  settings: LLMWikiSettings;
  createOrUpdateFile(path: string, content: string): Promise<void>;
  tryReadFile(path: string): Promise<string | null>;
}

/** `content` with this run's revision recorded; unchanged without a source page to read it from. */
export async function withSourceRevision(ctx: StampContext, content: string, sourceSlug: string | undefined): Promise<string> {
  if (!sourceSlug) return content;
  const ref = `sources/${sourceSlug}`;
  const sourcePage = await ctx.tryReadFile(`${ctx.settings.wikiFolder}/${ref}.md`);
  const revision = sourcePage ? revisionOfSourcePage(sourcePage) : null;
  return revision ? stampSourceRevision(content, ref, revision) : content;
}

/**
 * Record the revision on a page whose body stays as it is.
 *
 * For a merge that answered `NO_NEW_CONTENT`: the new revision was compared with the
 * page, so leaving the old value would report the page as outdated after every re-ingest.
 * The page is read again here, because it may have been edited during the model call.
 */
export async function recordSourceRevision(ctx: StampContext, path: string, sourceSlug: string | undefined): Promise<void> {
  const current = await ctx.tryReadFile(path);
  if (current === null) return;
  const stamped = await withSourceRevision(ctx, current, sourceSlug);
  if (stamped !== current) await ctx.createOrUpdateFile(path, stamped);
}
