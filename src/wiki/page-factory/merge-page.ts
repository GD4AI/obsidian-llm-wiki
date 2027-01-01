// page-factory/merge-page.ts — merge new info into an EXISTING page.
//
// Extracted from the original page-factory.ts god-class. Contains the two
// merge paths:
//
//   - mergePage: the main path. Runs triage (skip / complementary / merge /
//     contradictory), then either preserves the body (skip), appends per-
//     section (complementary), or rewrites the body via the LLM
//     (merge / contradictory).
//   - appendToReviewedPage: a stripped-down variant for `reviewed: true`
//     pages. The page's existing content is locked; we only ask the LLM
//     to draft a small new block.
//
// Both share Issue #244 programmatic Mentions injection via
// `assembleFinalContent` (mentions-integration.ts) so conversation-source
// citation and the #267 union logic apply uniformly.
//
// Behavior (v1.24.1 Phase 2 refactor — preserved verbatim):
//   - mergePage's triage failure is non-fatal — it falls through to the
//     merge path (backward compatible). The actual `createOrUpdateFile`
//     write happens INSIDE the try so a triage failure cannot be
//     misclassified as a write failure (and trigger a double-write).
//   - The complementary-path NO_NEW_CONTENT fallback: if every per-section
//     LLM call returned NO_NEW_CONTENT, fall through to the merge path
//     so the new info isn't silently lost.
//   - appendToReviewedPage: writes the new block + locks the existing
//     Mentions section (pageIsReviewed: true).

import { TFile } from 'obsidian';
import type { EntityInfo, ConceptInfo, LLMWikiSettings, LLMClient, SourceContext, ContradictionInfo, ReindexRunState } from '../../types';
import {
  TOKENS_APPEND_REVIEWED,
  WIKI_SUBFOLDERS,
} from '../../constants';
import { PROMPTS } from '../../prompts';
import { resolveModelForTask } from '../../core/model-resolver';
import { cleanMarkdownResponse } from '../../core/markdown';
import { captureFinish } from '../../llm-sdk/finish-reason';
import {
  canonicalizeSectionHeaders,
  stripUnknownSections,
} from '../../core/section-header-canonicalizer';
import { guardBodyRewrite } from '../../core/paragraph-provenance';
import { stripPageFiguresSection } from '../../core/page-figures';
import { applyRelatedLinks, relatedWriteOpts } from './related-links';
import type { RelatedProjection } from '../../core/related-sections';
import { relatedListLines } from '../../core/related-sections';
import { mergeFrontmatter, parseFrontmatter, extractBody, originNoteRefs, type FrontmatterData } from '../../core/frontmatter';
import { incomingTypeTag } from '../../core/tag-vocab';
import { activeVocabulary } from '../../core/vocabulary';
import { appendContradictedByMarker } from '../../core/contradicted-marker';
import { buildContradictionRecord } from '../../core/contradiction-record';
import { describeDemotion } from './contradiction-gates';
import { isStubPage, stripStubMarker } from './stub-page';
import { injectMentionsSection } from '../../core/mentions-injector';
import { renderTemplate } from '../../core/template-renderer';
import { applySectionLabels, getMergeSectionSchema, getSectionLabels, type WikiPageType } from '../system-prompts';
import { UNIVERSAL_LINK_CONSTRAINTS } from '../prompts/constraints';
import { classifyMergeNeed, isSourceOwnPageLemma, type ComplementaryItem, type MergeTriageResult } from './merge-triage';
import { assembleFinalContent } from './mentions-integration';
import { applyComplementaryAppends } from './complementary-appends';
import { firstQuotesForPrompt, isConversationSource, mergeError } from './contextualize';
import { wrapSourceQuotesForPrompt, wrapUntrustedBlock } from '../../core/prompt-fence';
import { buildNoteExcerpt, renderNoteExcerptBlock } from './note-window';
import { localDateStamp } from '../../core/format';
import type { WikiPageRef } from '../../types';
import { generatePageText } from '../../core/generation-ceiling';
import { recordSourceRevision, withSourceRevision } from './source-revision-stamp';

/**
 * Minimal context contract required by mergePage / appendToReviewedPage.
 * Production callers pass the real EngineContext.
 */
/**
 * Step 3 of a rewrite merge: canonicalize, prune to this page type's sections,
 * re-assert the related-link types, then restore whatever the rewrite dropped.
 *
 * `restore` is false only for a re-index rebuild (#785): the old body is what
 * the run exists to replace, so restoring its sections or keeping its Related
 * links would put the weaker model's output back. Truncation and
 * `NO_NEW_CONTENT` stop the write before this point, so a failed rebuild never
 * blanks a page.
 *
 * Extracted from `mergePage` so the function stays inside the project's
 * max-lines-per-function budget; the sequence is one idea and reads better as
 * one unit anyway.
 */
async function assembleRewrittenBody(args: {
  ctx: MergeContext;
  cleanedBody: string;
  existingBody: string;
  info: EntityInfo | ConceptInfo;
  labels: ReturnType<typeof getSectionLabels>;
  pageType: 'entity' | 'concept';
  sourceFile: TFile | { path: string; basename: string };
  projected?: RelatedProjection;
  restore: boolean;
  selfPath: string;
}): Promise<string> {
  const { ctx, cleanedBody, existingBody, info, labels, pageType, sourceFile, projected, restore, selfPath } = args;
  // A rebuild replaces the old body, so the sections it carried do not count.
  const sectionSchema = getMergeSectionSchema(ctx.settings, pageType, restore ? existingBody : '');
  const canonicalizedBody = canonicalizeSectionHeaders(
    cleanedBody,
    sectionSchema.canonicalLabels,
    sectionSchema.renames,
  );
  const prunedBody = stripUnknownSections(canonicalizedBody, sectionSchema.labels);
  // Related links resolved against every page, sections written from the
  // lists with the page's earlier entries in front — see page-factory/related-links.ts.
  // On a rebuild (`restore === false`), omit `keepFrom` so stale weak-model
  // Related entries are dropped instead of occupying the rebuilt page's budget.
  const correctedBody = await applyRelatedLinks(
    ctx,
    prunedBody,
    info,
    labels,
    relatedWriteOpts(pageType, restore ? { keepFrom: existingBody, selfPath } : { selfPath }, projected),
  );
  if (!restore) return correctedBody;
  // Completeness is the schema's call, not the model's: sections the rewrite
  // dropped or collapsed come back (#618), footnoted paragraphs another source
  // owns come back, the H1 comes back (#419). The Mentions section is
  // re-attached by assembleFinalContent below.
  const existingForGuard = canonicalizeSectionHeaders(
    stripPageFiguresSection(existingBody),
    sectionSchema.canonicalLabels,
    sectionSchema.renames,
  );
  return guardBodyRewrite(
    existingForGuard,
    correctedBody,
    sourceFile.basename,
    sectionSchema.labels,
    labels.mentions_in_source,
  );
}

/**
 * The type an existing page's body follows: the folder the page lies in, not
 * the type this source extracted the name as. The two differ when a source
 * reads a concept as an entity and the page is matched across the folders.
 */
export function bodyPageType(wikiFolder: string, path: string, extracted: WikiPageType): WikiPageType {
  if (path.startsWith(`${wikiFolder}/${WIKI_SUBFOLDERS.entities}/`)) return 'entity';
  if (path.startsWith(`${wikiFolder}/${WIKI_SUBFOLDERS.concepts}/`)) return 'concept';
  return extracted;
}

export interface MergeContext {
  app: unknown;
  settings: LLMWikiSettings;
  getClient(): LLMClient | null;
  buildSystemPrompt(mode: 'full' | 'compact' | 'merge'): Promise<string>;
  /** The wiki page index, through the engine's own held copy (Issue #662). */
  getExistingWikiPages(): Promise<WikiPageRef[]>;
  createOrUpdateFile(path: string, content: string): Promise<void>;
  tryReadFile(path: string): Promise<string | null>;
  /** Optional: receives each contradiction the triage lane records (see EngineContext). */
  onContradiction?(contradiction: ContradictionInfo): void;
}

/**
 * Issue #216 merge path: triage new info, then route to one of
 *   skip — preserve body, only re-merge frontmatter
 *   complementary — append per-section via the Tier-2 LLM calls
 *   merge / contradictory — rewrite the body via the main LLM call
 *
 * Returns the path that was written, or null on a hard failure (NO_NEW_CONTENT
 * is treated as success and returns the path unchanged).
 */

/**
 * Does the page record no origin other than `sourceRef`?
 *
 * Case-insensitive, because a source slug changes case with `slugCase`. A page
 * with no recorded origin passes: there is no other source to lose.
 */
function isWrittenOnlyBy(fm: FrontmatterData, sourceRef: string): boolean {
  const own = sourceRef.toLowerCase();
  return originNoteRefs(fm).every(ref => ref.toLowerCase() === own);
}

/**
 * Render the body prompt for one merge, or the generation prompt for a rebuild.
 *
 * A rebuild must not use the merge prompt: its instruction is to integrate into
 * the existing body, which is the behaviour a re-index exists to escape. The
 * template arguments cover both prompts, and `renderTemplate` ignores the half
 * the chosen prompt does not use.
 */
function buildBodyPrompt(args: {
  ctx: MergeContext;
  info: EntityInfo | ConceptInfo;
  pageType: 'entity' | 'concept';
  sourceFile: TFile | { path: string; basename: string };
  sourceSlug?: string;
  existingBody: string;
  noteExcerpt: string;
  pageBasename: string;
  replacing: boolean;
}): string {
  const { ctx, info, pageType, sourceFile, sourceSlug, existingBody, noteExcerpt, pageBasename, replacing } = args;
  const template = replacing
    ? (pageType === 'entity' ? PROMPTS.generateEntityPage : PROMPTS.generateConceptPage)
    : (pageType === 'entity' ? PROMPTS.mergeEntityPage : PROMPTS.mergeConceptPage);
  const prompt = renderTemplate(template, {
    existing_body: wrapUntrustedBlock('existing-wiki-page', existingBody),
    new_source: sourceFile.basename,
    entity_summary: info.summary,
    concept_summary: info.summary,
    related_entities: info.related_entities?.join(', ') || '',
    related_concepts: info.related_concepts?.join(', ') || '',
    key_details: wrapSourceQuotesForPrompt(firstQuotesForPrompt(info)),
    source_excerpt: renderNoteExcerptBlock(noteExcerpt, pageBasename),
    // Generation-prompt arguments (rebuild path). `mergeFrontmatter` rewrites
    // `created` and `sources` afterwards, so `date` only keeps the reply's
    // frontmatter block well-formed.
    entity_name: info.name,
    concept_name: info.name,
    entity_type: info.type,
    concept_type: info.type,
    extraction_aliases: info.aliases?.length ? `[${info.aliases.join(', ')}]` : 'None',
    related_content: 'No existing content',
    merge_strategy: 'Rebuild this page from the current extraction.',
    date: localDateStamp(),
    source_file: sourceSlug ? `sources/${sourceSlug}` : sourceFile.path,
  });
  // #328 Phase 1 follow-up: user-layer tag-vocab removed — system layer injects once.
  return applySectionLabels(prompt, ctx.settings);
}

export async function mergePage(
  ctx: MergeContext,
  info: EntityInfo | ConceptInfo,
  pageType: 'entity' | 'concept',
  sourceFile: TFile | { path: string; basename: string },
  existingContent: string,
  extraPagePaths: string[],
  path: string,
  sourceSlug?: string,
  sourceContext?: SourceContext, projected?: RelatedProjection, reindex?: ReindexRunState,
): Promise<string | null> {
  const client = ctx.getClient();
  if (!client) throw new Error('LLM client not initialized');

  const bodyType = bodyPageType(ctx.settings.wikiFolder, path, pageType);

  try {
    // 0. Hoist frontmatter + body above triage so both skip and merge paths share them.
    const { frontmatter, body: existingBody } = mergeFrontmatter(
      existingContent,
      sourceSlug ? `sources/${sourceSlug}` : sourceFile.path,
      incomingTypeTag(ctx.settings, bodyType, info.type, activeVocabulary(ctx.app as never, ctx.settings, bodyType)),
      info.domains, // domain axis stage 3 (#568): union the extraction's domain subset
    );

    // Issue #312 part 2 — deterministic, no LLM: is this source the page's own
    // subject? Compared against the page FILE name (the page's identity) plus
    // its curated aliases; slug comparison on both sides, so "Silent
    // Inflammation.md" matches the page "Silent-Inflammation".
    const pageBasename = path.split('/').pop()?.replace(/\.md$/i, '') ?? '';
    const existingFm = parseFrontmatter(existingContent);
    const existingAliases = existingFm?.aliases;
    const sourceOwnsPage = isSourceOwnPageLemma({
      pageName: pageBasename,
      pageAliases: Array.isArray(existingAliases) ? existingAliases : undefined,
      sourceBasename: sourceFile.basename,
      sourceContext,
    });

    // Note excerpt window — the merge payload was a constant (item summary +
    // two quotes) regardless of how much the note says about this page;
    // measured on a real ingest, 5 of 7 merges added nothing but links. Give
    // both merge consumers the note's own paragraphs about the page — and
    // the page whose lemma the note carries gets the whole note, because a
    // note about X is THE source for page X. Deterministic, bounded, and ''
    // (prompt-invariant) when the note never discusses the page in prose.
    const noteRaw = await ctx.tryReadFile(sourceFile.path);
    const noteExcerpt = noteRaw
      ? buildNoteExcerpt(extractBody(noteRaw), {
          pageName: pageBasename,
          aliases: [
            info.name,
            ...(info.aliases ?? []),
            ...(Array.isArray(existingAliases) ? existingAliases : []),
          ],
          fullNote: sourceOwnsPage,
        })
      : '';

    // S135: a stub (dissent-born or Fix-Dead-Links, both carry `stub: true`)
    // must never be skip-frozen — its whole contract is that the next source
    // treating the subject fills it. The triage sees a thin placeholder body
    // and can honestly judge a real source as "nothing new"; that judgement
    // is right about the body and wrong about the page. Same narrow shape as
    // the #312 override below: only `skip` is rerouted. A write that adds
    // content promotes the page: the marker is stripped below.
    const existingIsStub = isStubPage(existingFm);

    const labels = getSectionLabels(ctx.settings);

    // #785 — a re-index rebuilds a page only when this source is the sole one that
    // wrote it. The body has no per-source boundary, so replacing a page another
    // source wrote — including one written earlier in the same run — would discard
    // that source's prose while `sources:` still names it.
    const replacing = reindex?.replace === true && existingFm !== null
      && isWrittenOnlyBy(existingFm, sourceSlug ? `sources/${sourceSlug}` : sourceFile.path);

    // 1. v1.24.0 #216 — classify-then-route triage.
    let shouldSkip = false;
    let complementaryBody: string | null = null;
    // v1.25.10 PATCH DocTpoint §4: track whether the rewrite path was
    // triggered by a contradiction so we can stamp the frontmatter
    // marker. Default to 'merge' (no marker) when triage fails or is
    // not classified.
    let contradictedSourcePath: string | null = null;
    try {
      // A rebuild is not a merge, so a novelty judgement must not veto it: the
      // whole point is that the current extraction replaces a weaker one even
      // when it adds no new fact. `NO_NEW_CONTENT` and truncation still stop it.
      const triage = replacing
        ? ({ strategy: 'merge', items: [], reason: 're-index: rebuild from the current extraction', demoted: [] } as MergeTriageResult)
        : await classifyMergeNeed(ctx, info, bodyType, sourceFile, existingBody, sourceContext, noteExcerpt);

      // #312 part 2: a page's own primary source must not be dropped on a
      // novelty judgement — that is how an incidental mention keeps a
      // definition it wrote first. Route it to the body merge, which is the
      // prompt's own stated default whenever the call is not clear-cut.
      // Deliberately narrow: only `skip` is overridden. `complementary`
      // already writes the new facts, and rerouting it would trade a targeted
      // append for a full rewrite without cause.
      const strategy = triage.strategy === 'skip' && (sourceOwnsPage || existingIsStub) ? 'merge' : triage.strategy;
      if (strategy !== triage.strategy) {
        console.debug(
          sourceOwnsPage
            ? `[mergePage] triage=skip overridden to merge — "${sourceFile.basename}" carries this page's own lemma (#312) for ${path}`
            : `[mergePage] triage=skip overridden to merge — ${path} is a stub (generation_complete: false), skip would freeze it (S135)`,
        );
      }

      if (strategy === 'skip') {
        console.debug(
          `[mergePage] triage=skip reason="${triage.reason}" — preserving existing body for ${path}`,
        );
        shouldSkip = true;
      } else if (strategy === 'complementary' && triage.items.length > 0) {
        // Item-level contradiction lane: a piece that conflicts with an
        // existing statement must not ride the per-section append (which
        // integrates it as if it were a fact). The page gets the same
        // frontmatter marker as the page-level 'contradictory' strategy
        // (the durable index), and the prose goes to a record file under
        // `<wikiFolder>/contradictions/` — a body block is not a durable
        // carrier, stripUnknownSections removes it on the next rewrite.
        const appendItems = triage.items.filter(i => i.kind !== 'contradictory');
        const conflictItems = triage.items.filter(i => i.kind === 'contradictory');
        for (const d of triage.demoted) {
          // Reported, never silent: the item is still appended as a fact,
          // only the record and the marker are withheld.
          console.warn(`[mergePage] ${describeDemotion(d)} for ${path}`);
        }
        console.debug(
          `[mergePage] triage=complementary items=${appendItems.length} conflicts=${conflictItems.length} — appending to existing sections for ${path}`,
        );
        complementaryBody = appendItems.length > 0
          ? await applyComplementaryAppends(
              ctx,
              appendItems,
              existingBody,
              info,
              sourceFile,
            )
          : existingBody;
        if (conflictItems.length > 0) {
          contradictedSourcePath = sourceFile.path;
          await writeContradictionRecords(ctx, conflictItems, path, sourceFile.path);
          for (const item of conflictItems) {
            ctx.onContradiction?.({
              claim: item.content,
              source_page: `[[${wikiRelativePagePath(ctx.settings.wikiFolder, path)}]]`,
              contradicted_by: existingViewOf(item),
              resolution: '',
            });
          }
        }
        if (complementaryBody === existingBody) {
          if (contradictedSourcePath) {
            // Only conflicts, no appends: the records are written and the
            // marker still needs stamping — the body itself has nothing to
            // merge, so keep it instead of falling into a body rewrite.
            shouldSkip = true;
          } else {
            console.debug(
              `[mergePage] complementary path produced no per-section appends — falling back to body-merge for ${path}`,
            );
          }
        } else {
          shouldSkip = true; // signal "use existing frontmatter + write complementaryBody"
        }
      } else if (strategy === 'contradictory') {
        // v1.25.10 PATCH DocTpoint §4 — flag the frontmatter for the
        // downstream call below. We fall through to the body-rewrite
        // path; the marker is stamped just before the assemble call.
        contradictedSourcePath = sourceFile.path;
        console.debug(
          `[mergePage] triage=contradictory — will stamp frontmatter marker for ${path} (source=${sourceFile.path})`,
        );
        ctx.onContradiction?.({
          claim: info.summary,
          source_page: `[[${wikiRelativePagePath(ctx.settings.wikiFolder, path)}]]`,
          contradicted_by: triage.reason,
          resolution: '',
        });
      }
      // strategy === 'merge' | 'contradictory': fall through to body rewrite.
    } catch (triageError) {
      console.warn(
        `[mergePage] triage failed (${triageError instanceof Error ? triageError.message : String(triageError)}) — falling back to merge path`,
      );
    }

    if (shouldSkip) {
      let bodyToWrite = complementaryBody ?? existingBody;
      // The complementary append writes into whatever section the triage named,
      // and a Related section is a legal target. What the per-section call
      // writes there is prose with a provenance marker rather than a list
      // entry, so it never passes the pass that renders these two sections
      // from the typed lists — the one the create, related and rewrite paths
      // all go through. The result is a Related list holding model prose and
      // the same target twice. Run the same pass here, but only when the
      // append actually changed a Related section: it reads every page in the
      // vault, and most appends land elsewhere.
      if (
        complementaryBody !== null &&
        relatedListLines(existingBody, labels.related_entities, labels.related_concepts) !==
          relatedListLines(complementaryBody, labels.related_entities, labels.related_concepts)
      ) {
        // Two deliberate narrowings. `keepFrom` is the appended body, not the
        // one before it: the append named a relation, and that stays an entry
        // — what goes is the prose around the link, which the list does not
        // carry. And the typed lists are left out: this path is here to render
        // what the append wrote, not to add the new source's related names.
        // Passing them would make every complementary merge grow the list,
        // which is a different change with a different argument.
        bodyToWrite = await applyRelatedLinks(ctx, bodyToWrite, {}, labels, { pageType: bodyType, keepFrom: bodyToWrite, selfPath: path });
      }
      // Item-level contradictions reach this path (complementary write):
      // stamp the same frontmatter marker the rewrite path stamps below.
      let fmToWrite = contradictedSourcePath
        ? appendContradictedByMarker(frontmatter, contradictedSourcePath)
        : frontmatter;
      // S135 promotion: a complementary append put real content onto a stub.
      // A pure skip cannot reach a stub (the override above reroutes it), so
      // the marker survives only untouched writes elsewhere.
      if (existingIsStub && complementaryBody !== null) {
        fmToWrite = stripStubMarker(fmToWrite);
      }
      await ctx.createOrUpdateFile(
        path,
        await withSourceRevision(ctx, await assembleFinalContent(ctx, fmToWrite, bodyToWrite, info, sourceFile, existingBody), sourceSlug),
      );
      return path;
    }

    // 2. LLM intelligent body merge — or a rebuild, which uses the generation
    // prompt instead (see `buildBodyPrompt`).
    const finalPrompt = buildBodyPrompt({
      ctx, info, pageType: bodyType, sourceFile, sourceSlug, existingBody, noteExcerpt, pageBasename, replacing,
    });

    const finish = captureFinish();
    const mergedBody = await generatePageText(client, ctx.settings, {
      task: 'merge-body',
      model: resolveModelForTask(ctx.settings, 'ingest'),
      system: await ctx.buildSystemPrompt('merge'),
      prompt: finalPrompt,
      onFinish: finish.onFinish,
    });

    // A rewrite cut off at the token limit is not adopted: the page keeps
    // the body it had (see captureFinish in llm-sdk/finish-reason.ts).
    if (finish.truncated) {
      console.warn(`${pageType} page merge hit the token limit, keeping existing:`, path);
      return path;
    }

    const cleanedBody = cleanMarkdownResponse(mergedBody);

    if (cleanedBody.trim() === 'NO_NEW_CONTENT') {
      console.debug(`${pageType} page merge returned NO_NEW_CONTENT, keeping existing:`, path);
      await recordSourceRevision(ctx, path, sourceSlug);
      return path;
    }

    // 3. Assemble final content (re-assert related-link types deterministically).
    const titledBody = await assembleRewrittenBody({
      ctx, cleanedBody, existingBody, info, labels, pageType: bodyType, sourceFile, projected, restore: !replacing, selfPath: path,
    });
    await ctx.createOrUpdateFile(
      path,
      await withSourceRevision(ctx, await assembleFinalContent(
        ctx,
        // v1.25.10 PATCH DocTpoint §4 — when triage returned `contradictory`,
        // stamp the source on the rewritten frontmatter so Lint can surface
        // pages whose rewrite was triggered by a conflict rather than a
        // routine merge. Unknown-field preservation (PR A Step 2) keeps the
        // marker across subsequent re-touches; the helper dedupes by
        // sourcePath so idempotent re-runs are safe.
        // S135 promotion: the body merge below filled the stub with a source
        // that treats its subject — the marker comes off with the same write.
        contradictedSourcePath
          ? appendContradictedByMarker(existingIsStub ? stripStubMarker(frontmatter) : frontmatter, contradictedSourcePath)
          : existingIsStub ? stripStubMarker(frontmatter) : frontmatter,
        titledBody,
        info,
        sourceFile,
        existingBody,
      ), sourceSlug),
    );
    // #785 — the count a re-index run reports. Only a run counts: outside one
    // this argument is absent and the write is an ordinary merge whatever the
    // page's origin count was.
    if (reindex?.replace === true) {
      if (replacing) reindex.replaced++;
      else reindex.merged++;
    }
    return path;
  } catch (error) {
    throw mergeError(error, info.name, pageType);
  }
}

/** What the record and the report say the claim conflicts with: section, plus the triage's reason when it gave one. */
function existingViewOf(item: ComplementaryItem): string {
  // Gate 1 verified the quoted page sentence exactly — that IS the existing
  // view. A partial match arrives without the quote and, like an ungated
  // item, is described by section and reason.
  if (item.existing_statement?.trim()) return item.existing_statement.trim();
  return item.reason?.trim() ? `${item.target_section}: ${item.reason.trim()}` : item.target_section;
}

/** `wiki/entities/X.md` → `entities/X` — the form `source_page` links carry. */
function wikiRelativePagePath(wikiFolder: string, pagePath: string): string {
  return pagePath.startsWith(`${wikiFolder}/`)
    ? pagePath.slice(wikiFolder.length + 1).replace(/\.md$/i, '')
    : pagePath.replace(/\.md$/i, '');
}

/**
 * Write one contradiction record per item-level conflict. The record file
 * under `<wikiFolder>/contradictions/` is the durable prose carrier; the
 * frontmatter marker on the page is the index. File name is claim slug +
 * date (same convention as ContradictionManager), and an existing record
 * is left alone so idempotent re-runs are safe.
 */
async function writeContradictionRecords(
  ctx: MergeContext,
  items: readonly ComplementaryItem[],
  pagePath: string,
  sourceNotePath: string,
): Promise<void> {
  const wikiFolder = ctx.settings.wikiFolder;
  const dir = `${wikiFolder}/contradictions`;
  try {
    await (ctx.app as { vault: { createFolder(p: string): Promise<unknown> } }).vault.createFolder(dir);
  } catch {
    // folder already exists
  }
  const labels = getSectionLabels(ctx.settings);
  const date = localDateStamp();
  const pageRelPath = wikiRelativePagePath(wikiFolder, pagePath);
  for (const item of items) {
    const record = buildContradictionRecord(
      {
        claim: item.content,
        existingView: existingViewOf(item),
        resolution: '',
        pageRelPath,
        sourceNotePath,
        date,
      },
      labels,
    );
    const filePath = `${dir}/${record.fileName}`;
    if (await ctx.tryReadFile(filePath)) continue;
    await ctx.createOrUpdateFile(filePath, record.content);
  }
}

/**
 * Issue #216 — append-only path for `reviewed: true` pages. The existing
 * content is locked (the Mentions section is preserved by the pageIsReviewed
 * flag); we only ask the LLM to draft a small new block, then assemble.
 */
export async function appendToReviewedPage(
  ctx: MergeContext,
  info: EntityInfo | ConceptInfo,
  sourceFile: TFile | { path: string; basename: string },
  existingContent: string,
  path: string,
  sourceSlug?: string,
): Promise<string | null> {
  const client = ctx.getClient();
  if (!client) throw new Error('LLM client not initialized');

  try {
    // 1. Programmatic frontmatter merge
    // Issue #155: record the canonical source PAGE link (disambiguated slug).
    // The page declares its own kind; this function takes no `pageType`.
    const pageKind = parseFrontmatter(existingContent)?.type === 'concept' ? 'concept' : 'entity';
    const { frontmatter, body: existingBody } = mergeFrontmatter(
      existingContent,
      sourceSlug ? `sources/${sourceSlug}` : sourceFile.path,
      incomingTypeTag(ctx.settings, pageKind, info.type, activeVocabulary(ctx.app as never, ctx.settings, pageKind)),
      info.domains, // domain axis stage 3 (#568): union the extraction's domain subset
    );

    // 2. Minimal LLM check for genuinely new content. Same note-excerpt
    // window as mergePage (matched paragraphs only — no lemma full-note
    // here, the reviewed body is locked anyway and only a small block is
    // drafted): the draft should see what the note says, not just two quotes.
    const reviewedPageBasename = path.split('/').pop()?.replace(/\.md$/i, '') ?? '';
    const reviewedAliases = parseFrontmatter(existingContent)?.aliases;
    const reviewedNoteRaw = await ctx.tryReadFile(sourceFile.path);
    const reviewedExcerpt = reviewedNoteRaw
      ? buildNoteExcerpt(extractBody(reviewedNoteRaw), {
          pageName: reviewedPageBasename,
          aliases: [
            info.name,
            ...(info.aliases ?? []),
            ...(Array.isArray(reviewedAliases) ? reviewedAliases : []),
          ],
        })
      : '';
    const prompt = renderTemplate(PROMPTS.appendToReviewedPage, {
      existing_body: wrapUntrustedBlock('existing-wiki-page', existingBody),
      new_source: sourceFile.basename,
      entity_summary: info.summary,
      key_details: wrapSourceQuotesForPrompt(firstQuotesForPrompt(info)),
      source_excerpt: renderNoteExcerptBlock(reviewedExcerpt, reviewedPageBasename),
      constraints: UNIVERSAL_LINK_CONSTRAINTS,
    });

    // #328 Phase 1 follow-up: user-layer tag-vocab removed — system layer injects once.
    const finalPrompt = applySectionLabels(prompt, ctx.settings);

    const finish = captureFinish();
    const newContent = await generatePageText(client, ctx.settings, {
      task: 'reviewed-append',
      model: resolveModelForTask(ctx.settings, 'ingest'),
      system: await ctx.buildSystemPrompt('merge'),
      prompt: finalPrompt,
      onFinish: finish.onFinish,
      fallbackCeiling: TOKENS_APPEND_REVIEWED,
    });

    if (finish.truncated) {
      console.warn('Reviewed page append hit the token limit, preserving existing:', path);
      return path;
    }

    const cleanedContent = cleanMarkdownResponse(newContent);

    if (cleanedContent.trim() === 'NO_NEW_CONTENT') {
      console.debug('Reviewed page has no new content, preserving existing:', path);
      await recordSourceRevision(ctx, path, sourceSlug);
      return path;
    }

    // 3. Assemble final content (Issue #244: programmatic Mentions injection).
    const labels = getSectionLabels(ctx.settings);
    // B2: prefer structured provenance when present; only fall back to legacy
    // mentions_in_source if the structured form is absent (not just empty).
    const isConv = isConversationSource(sourceFile, ctx.settings.wikiFolder);
    const appendMentionsForInject = isConv
      ? []
      : (info.mentions_with_provenance?.length
        ? info.mentions_with_provenance
        : info.mentions_in_source);
    const cleanedContentWithMentions = injectMentionsSection(
      cleanedContent,
      appendMentionsForInject,
      sourceFile.path,
      {
        sectionLabel: labels.mentions_in_source,
        conversationMode: isConv,
        conversationLabel: `Conversation: ${sourceFile.basename}`,
        // This path only runs for `reviewed: true` pages (page-factory routing
        // at createOrUpdatePage): the existing Mentions section is protected
        // and must not be overwritten (replaces the <!-- reviewed: keep --> marker).
        pageIsReviewed: true,
      },
    );
    const finalContent = `${frontmatter}\n\n${cleanedContentWithMentions}`;
    await ctx.createOrUpdateFile(path, await withSourceRevision(ctx, finalContent, sourceSlug));
    return path;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to update reviewed page "${info.name}": ${msg}`, { cause: error });
  }
}