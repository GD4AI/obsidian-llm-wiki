import type { EmbeddedImageAnalysisReport, PageFigureEntry } from '../types';
import { escapeMarkdownText, unescapeMarkdownText, wikilinkTarget } from './markdown-escape';

export const PAGE_FIGURES_START = '<!-- entity-figures:start -->';
export const PAGE_FIGURES_END = '<!-- entity-figures:end -->';
export const MAX_FIGURES_PER_ITEM_PER_SOURCE = 2;
export const MAX_FIGURES_PER_PAGE = 3;

const SELECTION_INSTRUCTION =
  'Optional: when a figure directly depicts or defines an extracted entity or concept, include its integer index from [img:N] in that item\'s relevant_images array (at most 2 indices). Do not emit vault image paths.';

const FIGURE_ENTRY_RE = /!\[\[([^\]]+)\]\]\s*\n+([^\n]+)/g;

function normalizeFigurePath(path: string): string {
  return path.trim().replace(/\\/g, '/').toLowerCase();
}

/**
 * Remove the deterministically injected `## Figures` block from an entity or
 * concept page so graph edges, lint scanners, and duplicate detection never
 * read model-written figure captions as page-authored links or prose.
 */
export function stripPageFiguresSection(content: string): string {
  return content
    .replace(new RegExp(`\\n*${PAGE_FIGURES_START}[\\s\\S]*?${PAGE_FIGURES_END}\\n*`, 'g'), '\n\n')
    .trimEnd();
}

/**
 * Build the prompt-side selectable figure catalog containing ONLY analyzed
 * images with non-empty factual captions, keyed by `[img:N]`.
 */
export function formatSelectableImageEvidence(
  report: EmbeddedImageAnalysisReport | undefined,
  rawEvidence?: string,
): { evidence: string; validIndices: number[] } {
  if (!report?.evidence?.length) return { evidence: '', validIndices: [] };
  const selectable = report.evidence
    .filter(item => item.status === 'analyzed' && typeof item.description === 'string' && item.description.trim().length > 0)
    .sort((a, b) => a.index - b.index);
  if (selectable.length === 0) return { evidence: '', validIndices: [] };

  const validIndices = selectable.map(item => item.index);
  if (rawEvidence?.trim()) {
    const validSet = new Set(validIndices);
    const annotated = rawEvidence.replace(/^### Image (\d+)$/gm, (line, rawIdx: string) => {
      const idx = Number.parseInt(rawIdx, 10);
      return validSet.has(idx) ? `### [img:${idx}] Image ${idx}` : line;
    });
    return {
      evidence: `${SELECTION_INSTRUCTION}\n\n${annotated}`,
      validIndices,
    };
  }

  const blocks = selectable.map(item => `### [img:${item.index}] Image ${item.index}\n${item.description!.trim()}`);
  return {
    evidence: `${SELECTION_INSTRUCTION}\n\n${blocks.join('\n\n')}`,
    validIndices,
  };
}

/**
 * Validate LLM-emitted numeric figure indices against the analyzed report,
 * deduplicate by normalized asset path, and cap at 2 figures per item per source.
 */
export function resolveRelevantImages(
  indices: unknown,
  report: EmbeddedImageAnalysisReport | undefined,
  maxPerItem: number = MAX_FIGURES_PER_ITEM_PER_SOURCE,
): PageFigureEntry[] {
  if (!Array.isArray(indices) || !report?.evidence?.length || maxPerItem <= 0) return [];
  const byIndex = new Map(
    report.evidence
      .filter(item => item.status === 'analyzed' && typeof item.description === 'string' && item.description.trim().length > 0)
      .map(item => [item.index, item]),
  );

  const seenPaths = new Set<string>();
  const resolved: PageFigureEntry[] = [];
  for (const raw of indices) {
    if (resolved.length >= maxPerItem) break;
    if (typeof raw !== 'number' || !Number.isInteger(raw) || raw <= 0) continue;
    const item = byIndex.get(raw);
    if (!item) continue;
    const norm = normalizeFigurePath(item.path);
    if (!norm || seenPaths.has(norm)) continue;
    seenPaths.add(norm);
    resolved.push({ path: item.path.trim(), caption: item.description!.trim() });
  }
  return resolved;
}

/**
 * Parse the fenced `## Figures` section from an existing entity or concept page
 * so merges keep prior sources' figures without losing or duplicating entries.
 */
export function parsePageFigures(content: string): PageFigureEntry[] {
  const start = content.indexOf(PAGE_FIGURES_START);
  if (start === -1) return [];
  const end = content.indexOf(PAGE_FIGURES_END, start + PAGE_FIGURES_START.length);
  if (end === -1) return [];
  const section = content.slice(start + PAGE_FIGURES_START.length, end);

  const entries: PageFigureEntry[] = [];
  FIGURE_ENTRY_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = FIGURE_ENTRY_RE.exec(section)) !== null) {
    const path = match[1].trim();
    const caption = unescapeMarkdownText(match[2].trim());
    if (path && caption) entries.push({ path, caption });
  }
  return entries;
}

/**
 * Merge existing and incoming figures, deduplicating by normalized asset path
 * and capping the page total at `maxTotal` (default 3).
 */
export function mergePageFigures(
  existing: readonly PageFigureEntry[],
  incoming: readonly PageFigureEntry[],
  maxTotal: number = MAX_FIGURES_PER_PAGE,
): PageFigureEntry[] {
  if (maxTotal <= 0) return [];
  const seen = new Set<string>();
  const merged: PageFigureEntry[] = [];
  for (const entry of [...existing, ...incoming]) {
    if (merged.length >= maxTotal) break;
    const path = entry.path.trim();
    const caption = entry.caption.trim();
    if (!path || !caption) continue;
    const norm = normalizeFigurePath(path);
    if (seen.has(norm)) continue;
    seen.add(norm);
    merged.push({ path, caption });
  }
  return merged;
}

/**
 * Inject or replace the deterministic fenced `## Figures` section on an entity
 * or concept page. Reviewed pages are left untouched.
 */
export function injectPageFiguresSection(
  body: string,
  figures: readonly PageFigureEntry[],
  options: { sectionLabel: string; pageIsReviewed?: boolean },
): string {
  if (options.pageIsReviewed || !options.sectionLabel.trim()) return body;
  const stripped = stripPageFiguresSection(body);
  const deduped = mergePageFigures([], figures, MAX_FIGURES_PER_PAGE);
  if (deduped.length === 0) return stripped;

  const blocks = deduped.map(entry => {
    const singleLineCaption = escapeMarkdownText(entry.caption.replace(/\s*\n+\s*/g, ' ').trim());
    return `![[${wikilinkTarget(entry.path)}]]\n\n${singleLineCaption}`;
  });
  const section = [
    PAGE_FIGURES_START,
    `## ${escapeMarkdownText(options.sectionLabel)}`,
    '',
    blocks.join('\n\n'),
    PAGE_FIGURES_END,
  ].join('\n');
  return stripped ? `${stripped}\n\n${section}` : section;
}
