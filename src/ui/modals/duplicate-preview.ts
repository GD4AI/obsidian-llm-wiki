/**
 * Build the duplicate-pair preview for the Merge Duplicates confirmation.
 * Each pair becomes one list row; the cap keeps the dialog usable, and
 * `hidden` lets the caller say that the list is incomplete.
 */
export interface DuplicatePreview {
  readonly items: readonly string[];
  readonly hidden: number;
}

export function buildDuplicatePreview(
  markdown: string | undefined,
  total: number,
  limit = 10,
): DuplicatePreview {
  if (!markdown || total <= 0) return { items: [], hidden: 0 };
  const items = markdown
    .split('\n')
    .map(line => line.trim())
    .filter(line => line.startsWith('-') || line.startsWith('*'))
    .slice(0, limit)
    .map(line => line.replace(/^[-*]\s*/, ''));
  return { items, hidden: Math.max(0, total - items.length) };
}
