import type {
  EmbeddedImageAnalysisReport,
  EmbeddedImageEvidence,
  EngineContext,
  LLMClient,
  MessageContentPart,
} from '../types';
import { PROMPTS } from '../prompts';
import { parseJsonResponse } from '../core/json';
import { rememberCeiling } from '../core/output-ceiling-cache';
import { resolveOutputCeiling } from '../core/output-budget';
import { ceilingAfterRejection } from '../core/output-ceiling-probe';
import { resolveModelForTask } from '../core/model-resolver';
import { getText } from '../core/i18n';
import { EmbeddedImageEvidenceSchema } from '../llm-sdk/output-schemas';
import {
  discoverEmbeddedImages,
  gifFirstFrameToPng,
  packageEmbeddedImages,
  readEmbeddedImagePart,
  type EmbeddedImageCandidate,
} from '../core/embedded-image-resolver';

interface ImagePartEntry {
  image: EmbeddedImageCandidate;
  part: MessageContentPart;
}

export function isVisionInputRejected(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /(?:image|vision|multimodal|content[_ -]?type).{0,80}(?:unsupported|not supported|invalid|reject)/i.test(message)
    || /(?:unsupported|not supported|invalid|reject).{0,80}(?:image|vision|multimodal|content[_ -]?type)/i.test(message);
}

/**
 * Discover, package, and vision-analyze local embedded images in a Markdown source.
 *
 * Extracted from `SourceAnalyzer` (#1133). A single unreadable image is skipped,
 * and a vision-input rejection lets text ingestion continue without failing the run.
 */
export async function analyzeEmbeddedImages(
  ctx: EngineContext,
  markdown: string,
  sourcePath: string,
  client: LLMClient,
): Promise<{ evidence: string; report: EmbeddedImageAnalysisReport }> {
  const discovery = await discoverEmbeddedImages({
    markdown,
    sourcePath,
    resolveLink: (target, path) => ctx.app.metadataCache.getFirstLinkpathDest(target, path)?.path ?? null,
    stat: path => ctx.app.vault.adapter.stat(path),
  });
  const report: EmbeddedImageAnalysisReport = {
    discovered: discovery.discovered,
    queued: discovery.candidates.length,
    sent: 0,
    analyzed: 0,
    packages: 0,
    convertedGifs: 0,
    failedPackages: 0,
    skipped: [...discovery.skipped],
    evidence: discovery.candidates.map(image => ({
      index: image.index,
      path: image.path,
      contextBefore: image.contextBefore,
      contextAfter: image.contextAfter,
      status: 'no-evidence',
    })),
    evidenceSaved: ctx.settings.saveEmbeddedImageEvidence === true && discovery.discovered > 0,
  };
  const evidence: Array<{ index: number; text: string }> = [];
  const evidenceByIndex = new Map<number, EmbeddedImageEvidence>(report.evidence.map(item => [item.index, item]));
  const packages = packageEmbeddedImages(discovery.candidates);
  const model = resolveModelForTask(ctx.settings, 'ingest');
  const system = await ctx.buildSystemPrompt('analyze');

  for (let packageIndex = 0; packageIndex < packages.length; packageIndex++) {
    const abortSignal = ctx.getAbortSignal?.();
    if (abortSignal?.aborted) abortSignal.throwIfAborted();
    const imagePackage = packages[packageIndex];
    const byteLength = imagePackage.reduce((total, image) => total + image.byteLength, 0);
    const parts = await readPackageParts(ctx, { imagePackage, report, evidenceByIndex });
    if (parts.length === 0) continue;
    report.packages++;
    report.sent += parts.length;
    console.debug(`[embedded-images] package ${packageIndex + 1}/${packages.length}: ${parts.length} image(s), ${byteLength} bytes`);
    await analyzePackage(ctx, {
      client,
      model,
      system,
      abortSignal,
      parts,
      evidence,
      report,
      evidenceByIndex,
      packageIndex,
      packagesTotal: packages.length,
    });
  }

  const formattedEvidence = evidence.sort((a, b) => a.index - b.index).map(item => `### Image ${item.index}\n${item.text}`).join('\n\n');
  console.debug('[embedded-images] complete:', report);
  return { evidence: formattedEvidence, report };
}

/**
 * Call the vision model with a single max-tokens ceiling probe (#904 / #1083).
 */
async function callVision(
  ctx: EngineContext,
  args: {
    client: LLMClient;
    model: string;
    system: string | undefined;
    abortSignal: AbortSignal | undefined;
    visionContent: MessageContentPart[];
  },
): Promise<string> {
  const { client, model, system, abortSignal, visionContent } = args;
  const request = (ceiling: number) => client.createMessage({
    task: 'embedded-image-analysis',
    model,
    max_tokens: ceiling,
    ...(system ? { system } : {}),
    messages: [{ role: 'user', content: visionContent }],
    response_format: { type: 'json_object' },
    ...(abortSignal ? { abortSignal } : {}),
    ...(ctx.settings.disableThinking === true ? { enableThinking: false } : {}),
  });
  const first = resolveOutputCeiling(ctx.settings);
  try {
    return await request(first);
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error);
    const next = ceilingAfterRejection(first, 0, errMsg);
    if (next === null) throw error;
    // Shared with the batch loop, so a limit learned here seeds the extraction call too.
    rememberCeiling(ctx.settings, next);
    console.debug(`[embedded-images] provider rejected max_tokens; retrying with ceiling ${next}`);
    return request(next);
  }
}

async function analyzePackage(
  ctx: EngineContext,
  args: {
    client: LLMClient;
    model: string;
    system: string | undefined;
    abortSignal: AbortSignal | undefined;
    parts: ImagePartEntry[];
    evidence: Array<{ index: number; text: string }>;
    report: EmbeddedImageAnalysisReport;
    evidenceByIndex: Map<number, EmbeddedImageEvidence>;
    packageIndex: number;
    packagesTotal: number;
  },
): Promise<void> {
  const { client, model, system, abortSignal, parts, evidence, report, evidenceByIndex, packageIndex, packagesTotal } = args;
  const visionContent = buildVisionContent(parts);
  try {
    const response = await callVision(ctx, { client, model, system, abortSignal, visionContent });
    const parsed = EmbeddedImageEvidenceSchema.safeParse(await parseJsonResponse(response));
    if (!parsed.success) throw new Error('Embedded image analysis returned an invalid images array');
    const packageIndexes = new Set(parts.map(({ image }) => image.index));
    const returnedIndexes = new Set<number>();
    const duplicateIndexes = new Set<number>();
    const invalidIndexes = new Set<number>();
    const analyzedIndexes = new Set<number>();
    for (const item of parsed.data.images) {
      if (!packageIndexes.has(item.index)) {
        invalidIndexes.add(item.index);
        continue;
      }
      if (returnedIndexes.has(item.index)) {
        duplicateIndexes.add(item.index);
        continue;
      }
      returnedIndexes.add(item.index);
      const visibleText = (item.visible_text ?? '').trim();
      const description = (item.description ?? '').trim();
      const beforeRelevance = (item.before_relevance ?? '').trim();
      const afterRelevance = (item.after_relevance ?? '').trim();
      const contextInterpretation = (item.context_interpretation ?? '').trim();
      if (visibleText || description) {
        evidence.push({
          index: item.index,
          text: [
            visibleText && `Visible text: ${visibleText}`,
            description && `Description: ${description}`,
            contextInterpretation && `Context interpretation: ${contextInterpretation}`,
          ].filter(Boolean).join('\n'),
        });
        const audit = evidenceByIndex.get(item.index);
        if (audit) {
          audit.status = 'analyzed';
          audit.visibleText = visibleText || undefined;
          audit.description = description || undefined;
          audit.beforeRelevance = beforeRelevance || undefined;
          audit.afterRelevance = afterRelevance || undefined;
          audit.contextInterpretation = contextInterpretation || undefined;
        }
        analyzedIndexes.add(item.index);
      }
    }
    report.analyzed += analyzedIndexes.size;
    const missingIndexes = [...packageIndexes].filter(index => !returnedIndexes.has(index));
    console.debug(`[embedded-images] package ${packageIndex + 1}/${packagesTotal} response: ${returnedIndexes.size}/${parts.length} record(s), ${analyzedIndexes.size} with evidence, ${missingIndexes.length} missing`);
    if (duplicateIndexes.size > 0 || invalidIndexes.size > 0) {
      console.warn('[embedded-images] ignored invalid response indexes:', {
        duplicates: [...duplicateIndexes], invalid: [...invalidIndexes],
      });
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    if (!isVisionInputRejected(error)) throw error;
    report.failedPackages++;
    for (const { image } of parts) {
      const audit = evidenceByIndex.get(image.index);
      if (audit) {
        audit.status = 'failed';
        audit.reason = 'vision-input-rejected';
      }
    }
    console.warn('[embedded-images] provider rejected image input; text ingestion will continue:', error);
    ctx.onProgress?.(getText(ctx.settings.language, 'embeddedImagesVisionUnsupported'));
  }
}

async function readPackageParts(
  ctx: EngineContext,
  args: {
    imagePackage: EmbeddedImageCandidate[];
    report: EmbeddedImageAnalysisReport;
    evidenceByIndex: Map<number, EmbeddedImageEvidence>;
  },
): Promise<ImagePartEntry[]> {
  const { imagePackage, report, evidenceByIndex } = args;
  const parts: ImagePartEntry[] = [];
  for (const image of imagePackage) {
    try {
      const part = await readEmbeddedImagePart(image, {
        readBinary: path => ctx.app.vault.adapter.readBinary(path),
        gifFirstFrame: gifFirstFrameToPng,
      });
      if (image.mediaType === 'image/gif') report.convertedGifs++;
      parts.push({ image, part });
    } catch (error) {
      report.skipped.push({ path: image.path, reason: image.mediaType === 'image/gif' ? 'gif-decode-failed' : 'missing' });
      const audit = evidenceByIndex.get(image.index);
      if (audit) {
        audit.status = 'skipped';
        audit.reason = image.mediaType === 'image/gif' ? 'gif-decode-failed' : 'missing';
      }
      console.warn('[embedded-images] unable to read image:', image.path, error);
    }
  }
  return parts;
}

/**
 * Interleave each image with a text label naming its index and context.
 * The label wording is load-bearing because the model uses it to answer per index.
 */
function buildVisionContent(parts: ImagePartEntry[]): MessageContentPart[] {
  const visionContent: MessageContentPart[] = [{ type: 'text', text: PROMPTS.analyzeEmbeddedImages }];
  for (const { image, part } of parts) {
    visionContent.push({
      type: 'text',
      text: [
        `Image ${image.index}`,
        `Path: ${image.path}`,
        `Text before image: ${image.contextBefore || '(none)'}`,
        `Text after image: ${image.contextAfter || '(none)'}`,
        `The image content block immediately following this text is Image ${image.index}.`,
      ].join('\n'),
    }, part);
  }
  return visionContent;
}
