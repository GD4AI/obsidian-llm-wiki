// page-factory/create-page.ts — create or update entity/concept pages.
//
// Extracted from the original page-factory.ts god-class. Contains 4
// functions: 3 public (createOrUpdateEntityPage / createOrUpdateConceptPage
// / createNewPage) and 1 private router (createOrUpdatePage).
//
// Behavior (v1.24.1 Phase 2 refactor — preserved verbatim):
//   - createOrUpdatePage resolves the path first (same-type slug match / LLM
//     dedup fallback). Issue #472: the opposite folder is not consulted, so
//     there is no cross-type branch — same letters under the other type are a
//     different designator.
//   - new-file branch: LLM generates the body (entity or concept prompt).
//   - existing-file branch: reviewed pages route to appendToReviewedPage;
//     other pages route to mergePage.
//
// Issue #244: Mentions section is injected programmatically post-LLM (in
// createNewPage and mergePage) so the LLM cannot drift the citation format.
// Conversation sources emit a single synthetic citation line.

import { TFile } from 'obsidian';
import type {
  EntityInfo,
  ConceptInfo,
  PageCreationResult,
  LLMWikiSettings,
  LLMClient,
  SourceAnalysis,
  SourceContext,
  ReindexRunState,
} from '../../types';
import { PROMPTS } from '../../prompts';
import { resolveModelForTask } from '../../core/model-resolver';
import { captureFinish } from '../../llm-sdk/finish-reason';
import { cleanMarkdownResponse } from '../../core/markdown';
import { canonicalizeSectionHeaders, stripUnknownSections } from '../../core/section-header-canonicalizer';
import { applyRelatedLinks, relatedWriteOpts } from './related-links';
import type { RelatedProjection } from '../../core/related-sections';
import { parseFrontmatter, enforceFrontmatterConstraints, mergeFrontmatterArrayField } from '../../core/frontmatter';
import { activeVocabulary } from '../../core/vocabulary';
import { injectMentionsSection } from '../../core/mentions-injector';
import { injectPageFiguresSection, mergePageFigures } from '../../core/page-figures';
import { renderTemplate } from '../../core/template-renderer';
import { applySectionLabels, getPageSectionSchema, getSectionLabels } from '../system-prompts';
import { resolvePagePath, type PathResolutionContext } from './path-resolution';
import { mergePage } from './merge-page';
import { appendToReviewedPage } from './merge-page';
import { isConversationSource, contextualizeError } from './contextualize';
import { localDateStamp } from '../../core/format';
import { generatePageText } from '../../core/generation-ceiling';
import { withSourceRevision } from './source-revision-stamp';

/**
 * Minimal context contract required by createOrUpdatePage / createNewPage.
 */
export interface CreatePageContext extends PathResolutionContext {
  settings: LLMWikiSettings;
  getClient(): LLMClient | null;
  buildSystemPrompt(mode: 'full' | 'compact' | 'merge' | 'entity' | 'concept' | 'index'): Promise<string>;
  createOrUpdateFile(path: string, content: string): Promise<void>;
  tryReadFile(path: string): Promise<string | null>;
}

/**
 * Issue #312 — lift the ingest-side source facts out of the analysis object
 * the engine already hands to this module. Returns undefined when there is no
 * analysis (lint-side callers), which keeps the merge path unchanged for them.
 */
function sourceContextFromAnalysis(
  analysis: SourceAnalysis | undefined,
): SourceContext | undefined {
  if (!analysis) return undefined;
  return {
    sourceTitle: analysis.source_title,
    summary: analysis.summary,
    sourcePath: analysis.source_file,
    noteAliases: analysis.source_note_aliases,
  };
}

/**
 * Generic page CRUD (entity/concept unified). Returns:
 *   - { path } when a page was written.
 *   - { path: null } when the name was empty.
 */
export async function createOrUpdatePage(
  ctx: CreatePageContext,
  info: EntityInfo | ConceptInfo,
  pageType: 'entity' | 'concept',
  sourceFile: TFile | { path: string; basename: string },
  extraPagePaths: string[] = [],
  sourceSlug?: string,
  sourceContext?: SourceContext,
  projected?: RelatedProjection,
  reindex?: ReindexRunState,
): Promise<PageCreationResult> {
  if (!info.name || info.name.trim().length === 0) {
    console.warn(`${pageType} name is empty, skipping creation`);
    return { path: null, created: false };
  }

  console.debug(`=== Creating/Updating ${pageType} page ===`);
  console.debug('name:', info.name);
  console.debug('type:', info.type);

  // Issue #446: `info.type` is the term this page will carry as its own `tags:`
  // (see the generation template), so it is like-for-like with the candidate
  // pages' tags and needs no new read at the note.
  const result = await resolvePagePath(ctx, info.name, pageType, info.summary, info.type ? [info.type] : undefined);
  if (result.path === null) {
    // Nothing was written: the resolver reached no decision it could act on.
    return { ...result, created: false };
  }
  console.debug('Resolved path:', result.path);

  const existingContent = await ctx.tryReadFile(result.path);

  if (!existingContent) {
    const createdPath = await createNewPage(ctx, info, pageType, sourceFile, extraPagePaths, result.path, sourceSlug, projected);
    return { path: createdPath, created: true };
  }

  const isReviewed = parseFrontmatter(existingContent)?.reviewed === true;

  if (isReviewed) {
    // #785 — a re-index does not rebuild a page the user verified by hand. The
    // count reaches the run report, so the confirmation can say how many pages
    // will be left alone *before* the run starts and the summary can say it
    // happened. An opt-in rebuild of reviewed pages is a separate decision.
    if (reindex?.replace === true) {
      reindex.skippedReviewed++;
      console.debug(`${pageType} page has reviewed: true, left untouched by this re-index:`, result.path);
      return { path: result.path, created: false };
    }
    console.debug(`${pageType} page has reviewed: true, using minimal append mode:`, result.path);
    const updatedPath = await appendToReviewedPage(ctx, info, sourceFile, existingContent, result.path, sourceSlug);
    return { path: updatedPath, created: false };
  }

  const mergedPath = await mergePage(ctx, info, pageType, sourceFile, existingContent, extraPagePaths, result.path, sourceSlug, sourceContext, projected, reindex);
  return { path: mergedPath, created: false };
}

/**
 * Public wrapper: create or update an entity page. Delegates to the
 * generic createOrUpdatePage router.
 */
export async function createOrUpdateEntityPage(
  ctx: CreatePageContext,
  entity: EntityInfo,
  analysis: SourceAnalysis | undefined,
  sourceFile: TFile | { path: string; basename: string },
  extraPagePaths: string[] = [],
  sourceSlug?: string,
  projected?: RelatedProjection,
  reindex?: ReindexRunState,
): Promise<PageCreationResult> {
  return createOrUpdatePage(
    ctx, entity, 'entity', sourceFile, extraPagePaths, sourceSlug,
    sourceContextFromAnalysis(analysis), projected, reindex,
  );
}

/**
 * Public wrapper: create or update a concept page. Delegates to the
 * generic createOrUpdatePage router.
 */
export async function createOrUpdateConceptPage(
  ctx: CreatePageContext,
  concept: ConceptInfo,
  analysis: SourceAnalysis | undefined,
  sourceFile: TFile | { path: string; basename: string },
  extraPagePaths: string[] = [],
  sourceSlug?: string,
  projected?: RelatedProjection,
  reindex?: ReindexRunState,
): Promise<PageCreationResult> {
  return createOrUpdatePage(
    ctx, concept, 'concept', sourceFile, extraPagePaths, sourceSlug,
    sourceContextFromAnalysis(analysis), projected, reindex,
  );
}

/**
 * Generate a brand-new entity/concept page body via the LLM. Used when
 * the resolved path doesn't exist yet. Issues #244 and #85:
 *   - #85: pass settings so custom tag vocabulary is honored.
 *   - #244: programmatically inject the Mentions section so the LLM cannot
 *     drift the citation format or leak note-folder prefixes into the body.
 *
 * Throws via `contextualizeError` on any failure, wrapping the entity/concept
 * name + page type for easier triage.
 */
export async function createNewPage(
  ctx: CreatePageContext,
  info: EntityInfo | ConceptInfo,
  pageType: 'entity' | 'concept',
  sourceFile: TFile | { path: string; basename: string },
  extraPagePaths: string[],
  path: string,
  sourceSlug?: string,
  projected?: RelatedProjection,
): Promise<string | null> {
  const client = ctx.getClient();
  if (!client) throw new Error('LLM client not initialized');

  try {
    const generatePrompt = pageType === 'entity' ? PROMPTS.generateEntityPage : PROMPTS.generateConceptPage;

    const prompt = renderTemplate(generatePrompt, {
      entity_name: info.name,
      concept_name: info.name,
      entity_type: info.type,
      concept_type: info.type,
      entity_summary: info.summary,
      concept_summary: info.summary,
      extraction_aliases: info.aliases?.length ? `[${info.aliases.join(', ')}]` : 'None',
      related_entities: info.related_entities?.join(', ') || 'No related entities',
      related_concepts: info.related_concepts?.join(', ') || 'No related concepts',
      related_content: 'No existing content',
      merge_strategy: 'New page, no merge needed.',
      date: localDateStamp(),
      // Issue #155: entity/concept pages cite the canonical source PAGE
      // ([[sources/<slug>]]), not the raw note path — so a collision-
      // disambiguated source slug is honored and the normalizer passes it
      // through unchanged.
      source_file: sourceSlug ? `sources/${sourceSlug}` : sourceFile.path,
      // v1.27.3: topic/global content requirements — extra expressive-
      // requirements block after the merge strategy. Empty string when
      // unconfigured (byte-identical prompt).
    });

    // #328 Phase 1 follow-up: user-layer tag-vocab removed — system layer injects once.
    const finalPrompt = applySectionLabels(prompt, ctx.settings);

    const finish = captureFinish();
    const pageContent = await generatePageText(client, ctx.settings, {
      task: 'page-generate',
      model: resolveModelForTask(ctx.settings, 'ingest'),
      system: await ctx.buildSystemPrompt(pageType),
      prompt: finalPrompt,
      onFinish: finish.onFinish,
    });
    if (finish.truncated) {
      console.warn(`${pageType} page creation truncated/interrupted, skipping write:`, path);
      return null;
    }

    const cleanedContent = cleanMarkdownResponse(pageContent);
    // Issue #85: pass settings so custom tag vocabulary is honored.
    // Issue #388: no `preserveCreated` — this page is being created, so there is
    // no prior file and no real creation date to preserve. Anything `created:`
    // in the model's reply says about the past is invented by construction.
    // The path is passed so an alias that merely repeats the page's own filename
    // is dropped — same rule as `appendAliases`, other writer of the field.
    const enforcedContent = enforceFrontmatterConstraints(cleanedContent, pageType, ctx.settings, {
      pagePath: path,
      // S138: the birth path writes only vocabulary-carried nested values —
      // retained leaks would legitimize themselves via the wiki harvest.
      domainVocabulary: activeVocabulary(ctx.app as never, ctx.settings, pageType),
    });
    const labels = getSectionLabels(ctx.settings);
    const sectionSchema = getPageSectionSchema(ctx.settings, pageType);
    // Re-assert the known section labels before the link corrector runs, so a
    // garbled `## Verwandte …` header still resolves its section for prefix
    // correction.
    const canonicalizedContent = canonicalizeSectionHeaders(
      enforcedContent,
      sectionSchema.canonicalLabels,
      sectionSchema.renames,
    );
    // Drop prompt-scaffolding and other page-type sections the model copied
    // into the body — the schema decides which sections exist for this type.
    const prunedContent = stripUnknownSections(canonicalizedContent, sectionSchema.labels);
    // Related links resolved against every page, sections written from the
    // lists — see page-factory/related-links.ts.
    const correctedContent = await applyRelatedLinks(ctx, prunedContent, info, labels, relatedWriteOpts(pageType, { selfPath: path }, projected));
    // Issue #244: programmatically inject the Mentions section.
    const isConv = isConversationSource(sourceFile, ctx.settings.wikiFolder);
    const mentionsForInject = isConv
      ? []
      : (info.mentions_with_provenance?.length
        ? info.mentions_with_provenance
        : info.mentions_in_source);
    const mentionsInjectedContent = injectMentionsSection(
      correctedContent,
      mentionsForInject,
      sourceFile.path,
      {
        sectionLabel: labels.mentions_in_source,
        conversationMode: isConv,
        conversationLabel: `Conversation: ${sourceFile.basename}`,
      },
    );
    const figuresInjectedContent = !isConv && info.figures?.length
      ? injectPageFiguresSection(
          mentionsInjectedContent,
          mergePageFigures([], info.figures),
          { sectionLabel: labels.figures },
        )
      : mentionsInjectedContent;
    // #365 v1.25.11 PATCH: stamp `sources:` provenance on every freshly
    // generated page. `enforceFrontmatterConstraints` rewrites the
    // frontmatter block from a fixed allowlist (`type/created/updated/tags/
    // aliases/reviewed`), so the `sources:` that `merge-page.ts:93` writes
    // is stripped here. Splice `mergeFrontmatter` AFTER every transform step
    // (last thing before the write). We use the SAME helper that
    // `merge-page.ts:95` uses, so the byte-shape of the `sources:` entry is
    // identical regardless of which code path produced the page — bit-
    // identical `[[sources/<slug>]]` wikilink form (line 490 of frontmatter.ts
    // rewraps every entry). This is the Plan-A path: smallest blast radius
    // because the only thing the surrounding code learns is that
    // `createNewPage` now goes through `mergeFrontmatter` before the write;
    // we do not touch `enforceFrontmatterConstraints` (which 8+ callers
    // depend on, including the fix-runners that re-touch pages and would
    // otherwise need to relearn this rule).
    //
    // Guarded by `sourceSlug` truthiness so the two non-ingest call sites
    // (conversation-ingest.ts:251 / :270 do not pass sourceSlug) leave the
    // content unchanged — they never had a source-stamp in the LLM prompt,
    // and synthesising `sources/undefined` would be a hard regression on the
    // conversation-source path.
    //
    // If `enforceFrontmatterConstraints` returned content without a
    // parseable frontmatter block (LLM drift on the very rare path),
    // `mergeFrontmatter` reports `wasMerged:false` — we leave the content
    // unchanged rather than synthesise a thin frontmatter block. The
    // sources stamp is a best-effort add-on; it is strictly less risky than
    // the primary write.
    // Inline source-stamp to avoid `mergeFrontmatter`'s 4× regex pass
    // (parseFrontmatter + extractBody + extractPassthroughLines +
    // serializeFrontmatter rebuild). `enforceFrontmatterConstraints`
    // already produced a clean YAML block; we only need to splice
    // `sources: [[[sources/<slug>]]]` into the existing block without
    // re-serializing type/created/updated/tags/aliases. The original
    // `mergeFrontmatter` helper still owns the merge-page.ts path
    // (which has different requirements: emit a fresh `updated:`
    // stamp and full re-serialization).
    // On the create path the machine knows the page's complete provenance:
    // exactly the one source of this run. The model
    // sometimes invents additional `sources:` entries (observed: 5 of 8
    // "multi-source" pages were born with a second source whose note does
    // not exist), and the #523 passthrough carries them past the
    // constraints pass. Drop whatever the model wrote before stamping the
    // true source: fabricated provenance is worse than none.
    const sourcedContent = sourceSlug
      ? appendSourceSlugToFrontmatter(dropSourcesField(figuresInjectedContent), sourceSlug)
      : figuresInjectedContent;
    // Stage 4 (#568): one field — the extraction's validated belonging
    // subset joins the identity value in `tags:` instead of feeding a
    // separate `domains:` field. The template put the type there; this
    // appends the `Thema/…`/`Fach/…` values next to it.
    const domainedContent = info.domains?.length
      ? mergeFrontmatterArrayField(sourcedContent, 'tags', info.domains)
      : sourcedContent;
    await ctx.createOrUpdateFile(path, await withSourceRevision(ctx, domainedContent, sourceSlug));
    return path;
  } catch (error) {
    throw contextualizeError(error, info.name, pageType);
  }
}

/**
 * v1.25.11 PATCH #365 source-stamp helper (Plan A): splice a single
 * `[[sources/<slug>]]` entry into the document's existing frontmatter
 * block without re-serializing the whole YAML. Designed to be called
 * AFTER `enforceFrontmatterConstraints` has produced a clean block
 * (so the byte-shape of type/created/updated/tags/aliases is already
 * canonical). Falls back to returning the input unchanged when the
 * content has no parseable frontmatter — same semantics as
 * `mergeFrontmatter.wasMerged=false`.
 *
 * The dedup contract matches `mergeFrontmatter` line 484-490: a Set
 * of normalized wikilink forms, re-wrapped as `[[name]]`. The slug
 * input here is the bare source slug (no `sources/` prefix and no
 * `[[]]` wrapper); we add both to keep the wire format identical to
 * what `merge-page.ts:95` would have produced.
 */
// Exported for direct unit-test coverage of the flow-style detection path
// added for #399. Not part of the plugin's public API — call sites live in
// createOrUpdatePage / createNewPage above.
export function appendSourceSlugToFrontmatter(content: string, sourceSlug: string): string {
  if (!content.startsWith('---')) return content;
  const fmEnd = content.indexOf('\n---\n', 3);
  if (fmEnd === -1) return content;
  const fmText = content.substring(3, fmEnd).replace(/^\n/, '');
  const body = content.substring(fmEnd + 5);
  const sourceEntry = `[[sources/${sourceSlug}]]`;

  const lines = fmText.split('\n');

  // First, handle inline flow-style `sources: ["[[...]]", ...]`. Prior to
  // this fix, we only matched the block-style form `^sources:\s*$`, so a
  // flow-style existing key would fall through to the "no sources yet"
  // branch and get a NEW block-style key inserted — producing two
  // top-level `sources:` keys, which is invalid YAML and breaks the
  // Properties panel. See #399. Detect the flow-style form, extract its
  // wikilink entries, add the new one if absent, then re-emit as
  // block-style (canonical shape used elsewhere in the plugin).
  const flowIdx = lines.findIndex(l => /^sources:\s*\[.*\]\s*$/.test(l));
  if (flowIdx !== -1) {
    const flowMatch = lines[flowIdx].match(/^sources:\s*\[(.*)\]\s*$/);
    const entries: string[] = [];
    if (flowMatch && flowMatch[1].trim().length > 0) {
      const linkPattern = /\[\[([^\]]+)\]\]/g;
      let m;
      while ((m = linkPattern.exec(flowMatch[1])) !== null) {
        entries.push(m[1]);
      }
    }
    const targetLink = sourceEntry.slice(2, -2);
    if (entries.includes(targetLink)) return content;
    entries.push(targetLink);
    // Double-quote wikilink values. Unquoted `- [[x]]` YAML-parses as a
    // nested flow sequence (not a string), which breaks Obsidian's Properties
    // panel + backlinks + graph edges. Match `yamlStringify()` in
    // src/core/frontmatter.ts (line 104). See PR #405 review.
    const blockLines = ['sources:', ...entries.map(e => `  - "[[${e}]]"`)];
    lines.splice(flowIdx, 1, ...blockLines);
    return `---\n${lines.join('\n')}\n---\n${body}`;
  }

  const sourcesIdx = lines.findIndex(l => /^sources:\s*$/.test(l));
  if (sourcesIdx === -1) {
    // No existing `sources:` key — insert one. Anchor on the `tags:` block
    // header so the order (type / created / updated / sources / tags /
    // aliases / reviewed) matches `serializeFrontmatter`. The anchor only
    // matches a block list: while the gate still wrote `tags: [x]` inline it
    // never matched, and `sources:` landed after `aliases:` on every new page
    // that no later re-serialization (the domain merge below) put in order.
    //
    // Double-quote the wikilink value — bare `- [[x]]` YAML-parses as a
    // nested flow sequence (not a string). See PR #405 review.
    const tagsIdx = lines.findIndex(l => /^tags:\s*$/.test(l));
    const insertAt = tagsIdx === -1 ? lines.length : tagsIdx;
    lines.splice(insertAt, 0, `sources:\n  - "${sourceEntry}"`);
  } else {
    // Existing `sources:` block — collect continuation entries, append
    // the new one if not already present, and re-emit the WHOLE block
    // in canonical quoted form. This "block heals" behavior means a
    // legacy v1.25.11-stamped file (with bare `- [[x]]` entries) gets
    // normalized to `- "[[x]]"` the next time we stamp it, matching
    // the healing behavior the flow→block branch already has. See PR
    // #405 review note A from @DocTpoint.
    //
    // Continuation lines may be quoted (`- "[[x]]"` canonical) or
    // bare (`- [[x]]` legacy) — strip surrounding quotes when reading,
    // always emit quoted when writing.
    const entries: string[] = [];
    const seen = new Set<string>();
    let contEnd = sourcesIdx + 1;
    for (let i = sourcesIdx + 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line.startsWith('- ')) break;
      contEnd = i + 1;
      let entry = line.substring(2).trim();
      if ((entry.startsWith('"') && entry.endsWith('"')) ||
          (entry.startsWith("'") && entry.endsWith("'"))) {
        entry = entry.slice(1, -1);
      }
      if (entry.startsWith('[[') && entry.endsWith(']]')) {
        const inner = entry.slice(2, -2).trim();
        if (!seen.has(inner)) {
          seen.add(inner);
          entries.push(inner);
        }
      }
    }
    const targetInner = sourceEntry.slice(2, -2);
    if (seen.has(targetInner)) return content;
    entries.push(targetInner);
    // Splice out the old (bare + new) continuation lines and replace
    // with the canonical quoted form for all entries.
    const newContinuation = entries.map(e => `  - "[[${e}]]"`);
    lines.splice(sourcesIdx + 1, contEnd - (sourcesIdx + 1), ...newContinuation);
  }
  return `---\n${lines.join('\n')}\n---\n${body}`;
}

/**
 * Remove any `sources:` field (block or flow style) from the frontmatter.
 * Used by the create path only, right before the true source is stamped —
 * see the call site in `createNewPage`. List items may sit at column 0 or
 * indented; the run ends at the first line that is not a `- ` item. Content
 * without frontmatter is returned unchanged.
 */
export function dropSourcesField(content: string): string {
  if (!content.startsWith('---')) return content;
  const fmEnd = content.indexOf('\n---\n', 3);
  if (fmEnd === -1) return content;
  const fm = content.substring(0, fmEnd + 1);
  const cleaned = fm.replace(/^sources:[^\n]*\n(?:[ \t]*-[^\n]*\n)*/m, '');
  return cleaned === fm ? content : cleaned + content.substring(fmEnd + 1);
}
