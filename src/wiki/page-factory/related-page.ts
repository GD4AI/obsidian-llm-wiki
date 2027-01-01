// page-factory/related-page.ts — update an existing wiki page that's
// topically related to a newly-ingested source.
//
// Extracted from the original page-factory.ts god-class so the three-branch
// routing logic (no-new-info / reviewed / normal) is independently testable.
//
// Behavior (v1.24.1 Phase 2 refactor — preserved verbatim):
//   - No matching entity/concept in the analysis → only re-merge frontmatter
//     (sources + updated). Issue #131 fix: skip the LLM entirely to avoid the
//     no-op rewrite that corrupts verbatim text (#131).
//   - reviewed: true page → route to `appendToReviewedPage` so the curated
//     body is preserved verbatim and only genuinely-new content lands in
//     ## New Information. Parity with the createOrUpdatePage routing.
//   - Normal path → LLM rewrites the body via the updateRelatedPage prompt.

import { TFile } from 'obsidian';
import type { SourceAnalysis, LLMWikiSettings, LLMClient, ReindexRunState } from '../../types';
import { PROMPTS } from '../../prompts';
import { WIKI_SUBFOLDERS } from '../../constants';
import { resolveModelForTask } from '../../core/model-resolver';
import { cleanMarkdownResponse } from '../../core/markdown';
import { captureFinish } from '../../llm-sdk/finish-reason';
import { mergeFrontmatter, parseFrontmatter } from '../../core/frontmatter';
import { incomingTypeTag } from '../../core/tag-vocab';
import { activeVocabulary } from '../../core/vocabulary';
import { stripMentionsSection } from '../../core/mentions-parser';
import { guardBodyRewrite } from '../../core/paragraph-provenance';
import { stripPageFiguresSection } from '../../core/page-figures';
import { renderTemplate } from '../../core/template-renderer';
import { wrapUntrustedBlock } from '../../core/prompt-fence';
import {
  canonicalizeSectionHeaders,
  stripUnknownSections,
} from '../../core/section-header-canonicalizer';
import { applyRelatedLinks } from './related-links';
import { getMergeSectionSchema, getSectionLabels } from '../system-prompts';
import { UNIVERSAL_LINK_CONSTRAINTS } from '../prompts/constraints';
import { appendToReviewedPage, bodyPageType, type MergeContext } from './merge-page';
import { assembleFinalContent } from './mentions-integration';
import { generatePageText } from '../../core/generation-ceiling';
import { withSourceRevision } from './source-revision-stamp';

/**
 * Minimal context contract required by `updateRelatedPage`. Mirrors the real
 * EngineContext shape for the small subset this function uses.
 */
export interface RelatedPageContext extends MergeContext {
  app: {
    vault: {
      getAbstractFileByPath(path: string): unknown;
      read(file: TFile): Promise<string>;
    };
  };
  settings: LLMWikiSettings;
  getClient(): LLMClient | null;
  buildSystemPrompt(mode: 'full' | 'compact' | 'merge' | 'related'): Promise<string>;
  createOrUpdateFile(path: string, content: string): Promise<void>;
}

/**
 * Update an existing wiki page that's topically related to a newly-ingested
 * source. Returns false when the related page doesn't exist (or isn't a
 * regular TFile); returns true on any successful write.
 */
export async function updateRelatedPage(
  ctx: RelatedPageContext,
  pageName: string,
  analysis: SourceAnalysis,
  sourceFile: TFile | { path: string; basename: string },
  sourceSlug?: string,
  reindex?: ReindexRunState,
): Promise<string | null> {
  const existingPages = await ctx.getExistingWikiPages();
  // A related page is an entity or concept page. The title index spans the
  // whole wiki folder, and a source page shares its basename with the entity
  // its note is about (`sources/Zytokine` next to `entities/Zytokine`), so a
  // bare title lookup picked whichever the vault listed first — on a measured
  // vault 573 of the rewrites landed on source pages, whose one-note summary
  // then got the entity prompt, the entity's `new_info`, and the entity-page
  // Mentions budget. Only the two entity folders are candidates here.
  const relatedFolders = [
    `${ctx.settings.wikiFolder}/${WIKI_SUBFOLDERS.entities}/`,
    `${ctx.settings.wikiFolder}/${WIKI_SUBFOLDERS.concepts}/`,
  ];
  const page = existingPages.find(
    p => p.title === pageName && relatedFolders.some(folder => p.path.startsWith(folder)),
  );

  if (!page) {
    console.debug('Related page not found:', pageName);
    return null;
  }

  const abstractFile = ctx.app.vault.getAbstractFileByPath(page.path);
  if (!(abstractFile instanceof TFile)) {
    console.debug('Related page is not a file:', pageName);
    return null;
  }

  const existingContent = await ctx.app.vault.read(abstractFile);
  const isReviewed = parseFrontmatter(existingContent)?.reviewed === true;

  // #785 — a re-index leaves a reviewed page untouched, `sources:` included. The
  // page writer already counted it as skipped, so nothing is counted here.
  if (isReviewed && reindex?.replace === true) {
    console.debug('Related page has reviewed: true, left untouched by this re-index:', page.path);
    return null;
  }

  // Hoisted above the merge so this source's type reaches `tags:`; the skip
  // decision below reads the same value. The vocabulary check takes the kind
  // from the page, like the body does.
  const asEntity = analysis.entities.find(e => e.name === pageName);
  const newInfo = asEntity || analysis.concepts.find(c => c.name === pageName);
  const pageType = bodyPageType(ctx.settings.wikiFolder, page.path, asEntity ? 'entity' : 'concept');

  // 1. Programmatic frontmatter merge (sources + updated).
  // Issue #155: cite the canonical source PAGE link (disambiguated slug).
  const { frontmatter, body: existingBody } = mergeFrontmatter(
    existingContent,
    sourceSlug ? `sources/${sourceSlug}` : sourceFile.path,
    incomingTypeTag(ctx.settings, pageType, newInfo?.type, activeVocabulary(ctx.app as never, ctx.settings, pageType)),
  );

  // Issue #131: when the source extracted nothing matching this page, skip the
  // LLM entirely — record the new source in frontmatter and leave the body
  // untouched (a no-op rewrite corrupts verbatim text).
  if (!newInfo) {
    await ctx.createOrUpdateFile(page.path, `${frontmatter}\n\n${existingBody}`);
    return page.path;
  }

  // Parity with createOrUpdatePage: a `reviewed: true` page must never have its
  // body LLM-rewritten — even when a different source extracts it here.
  if (isReviewed) {
    await appendToReviewedPage(ctx, newInfo, sourceFile, existingContent, page.path, sourceSlug);
    return page.path;
  }

  const labels = getSectionLabels(ctx.settings);

  // The Mentions section is programmatic since #244 and must never be
  // LLM-rewritten. Strip it from the prompt body so the model cannot drift its
  // format; it is re-attached deterministically by assembleFinalContent below.
  // Strip Figures before Mentions: the entity-figures start marker can sit right
  // after Mentions (where stripMentionsSection would consume it and leave the
  // heading + end marker orphaned).
  const promptBody = stripMentionsSection(
    stripPageFiguresSection(existingBody),
    labels.mentions_in_source,
  );

  const prompt = renderTemplate(PROMPTS.updateRelatedPage, {
    page_name: pageName,
    existing_body: wrapUntrustedBlock('existing-wiki-page', promptBody),
    source_basename: sourceFile.basename,
    new_info: wrapUntrustedBlock('new-source-info', JSON.stringify(newInfo)),
    constraints: UNIVERSAL_LINK_CONSTRAINTS,
  });

  const client = ctx.getClient();
  if (!client) throw new Error('LLM client not initialized');

  const finish = captureFinish();
  const updatedBody = await generatePageText(client, ctx.settings, {
    task: 'related-page',
    model: resolveModelForTask(ctx.settings, 'ingest'),
    system: await ctx.buildSystemPrompt('related'),
    prompt,
    onFinish: finish.onFinish,
  });

  // A rewrite cut off at the token limit is not adopted (see captureFinish
  // in llm-sdk/finish-reason.ts): same exit as the #131 path — the new source is
  // recorded in frontmatter, the body stays what it was.
  if (finish.truncated) {
    console.warn('Related page rewrite hit the token limit, keeping existing body:', page.path);
    await ctx.createOrUpdateFile(page.path, `${frontmatter}\n\n${existingBody}`);
    // The body was not adopted, but the frontmatter write landed — so the page
    // WAS updated and belongs in `updated_pages` for the link-repoint pass.
    return page.path;
  }

  const cleanedBody = cleanMarkdownResponse(updatedBody);

  // Parity with createNewPage / mergePage: this path used to persist the model's
  // reply verbatim, so it ran neither the header canonicalizer (#241) nor the
  // related-link prefix corrector (#187). A garbled section label therefore
  // stayed garbled — and Tier-B retrieval matches labels exactly — while a
  // `sources/`-mis-prefixed link in a Related section was never re-typed.
  const sectionSchema = getMergeSectionSchema(ctx.settings, pageType, existingBody);
  const canonicalizedBody = canonicalizeSectionHeaders(
    cleanedBody,
    sectionSchema.canonicalLabels,
    sectionSchema.renames,
  );
  const prunedBody = stripUnknownSections(canonicalizedBody, sectionSchema.labels);
  // Related links resolved against every page, sections written from the
  // lists with the page's earlier entries in front — see page-factory/related-links.ts.
  const correctedBody = await applyRelatedLinks(ctx, prunedBody, newInfo, labels, { pageType, keepFrom: existingBody, selfPath: page.path });

  // Completeness is the schema's call, not the model's: sections the rewrite
  // dropped or collapsed come back (#618), footnoted paragraphs another source
  // owns come back, the H1 comes back (#419). The Mentions section is
  // re-attached by assembleFinalContent below.
  const existingForGuard = canonicalizeSectionHeaders(
    promptBody,
    sectionSchema.canonicalLabels,
    sectionSchema.renames,
  );
  const titledBody = guardBodyRewrite(
    existingForGuard,
    correctedBody,
    sourceFile.basename,
    sectionSchema.labels,
    labels.mentions_in_source,
  );

  // 2. Assemble: programmatic frontmatter + LLM body + Mentions section.
  // Issue #267 established a non-lossy re-ingest on the merge path, but this
  // path never had it: the Mentions section lives in the body handed to the LLM,
  // so a rewrite that failed to reproduce it destroyed every accumulated quote.
  // Route through assembleFinalContent exactly as mergePage does — it unions the
  // page's mentions with this source's, and falls back to preserving an
  // unparseable section verbatim. `existingBody` (not promptBody) is passed so
  // the accumulated mentions are recovered from the unstripped page.
  await ctx.createOrUpdateFile(
    page.path,
    await withSourceRevision(ctx, await assembleFinalContent(ctx, frontmatter, titledBody, newInfo, sourceFile, existingBody), sourceSlug),
  );
  return page.path;
}
