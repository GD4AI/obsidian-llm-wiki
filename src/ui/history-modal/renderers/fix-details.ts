// v3.1 split: fix details extracted from history-modal.ts
// (renderFixDetails was at 1483-1500).
//
// Simple list of fix entry details. Renders the structured `details` array
// if non-empty, otherwise falls back to the raw text.

import type { HistoryTexts, RenderedEntry } from '../types';
import { renderLineWithLinks } from './link-helpers';
import type { RendererContext } from './link-helpers';

export function renderFixDetails(
  body: HTMLElement,
  entry: RenderedEntry,
  t: HistoryTexts,
  ctx: RendererContext,
): void {
  body.createDiv({
    text: `${t.historyEntrySectionDetails} (${entry.details.length})`,
    cls: 'llm-wiki-history-subsection-title',
  });
  if (entry.details.length === 0 && entry.rawDetails) {
    body.createDiv({
      text: entry.rawDetails,
      cls: 'llm-wiki-history-raw-details',
    });
    return;
  }
  const list = body.createEl('ul', {
    cls: 'llm-wiki-history-list is-disc',
  });
  for (const row of entry.details) {
    const li = list.createEl('li', { cls: 'llm-wiki-history-list-item is-muted' });
    renderLineWithLinks(li, row.raw, ctx);
  }
}
