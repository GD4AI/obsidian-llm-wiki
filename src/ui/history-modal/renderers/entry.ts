// v3.1 split: per-entry rendering extracted from history-modal.ts
// (renderEntry was at 807-902).
//
// The per-entry card: row 1 (badge + time + kind label + source title),
// row 2 (1-line insight), row 3 (delta), expandable details (dispatch by
// kind to maintenance / ingest / fix / other).

import type { HistoryTexts, RenderedEntry } from '../types';
import { renderMaintenanceDetails } from './maintenance-details';
import { renderIngestDetails } from './ingest-details';
import { renderFixDetails } from './fix-details';
import { renderOpenInLogLink } from './link-helpers';
import type { RendererContext } from './link-helpers';

export function renderEntry(
  parent: HTMLElement,
  entry: RenderedEntry,
  t: HistoryTexts,
  ctx: RendererContext,
): void {
  const kindCls =
    entry.kind === 'ingest' ? 'is-ingest'
    : entry.kind === 'maintenance' ? 'is-maintenance'
    : entry.kind === 'fix' ? 'is-fix'
    : 'is-other';
  const entryEl = parent.createDiv({
    cls: `llm-wiki-history-entry ${kindCls}`,
  });

  // Row 1: badge + time + kind label + (source title for ingest)
  const row1 = entryEl.createDiv({
    cls: 'llm-wiki-history-entry-row',
  });
  row1.createSpan({
    text: entry.badge,
    cls: 'llm-wiki-history-entry-badge',
  });
  row1.createSpan({
    text: entry.kindLabel,
    cls: 'llm-wiki-history-entry-kind',
  });
  if (entry.time) {
    row1.createSpan({
      text: entry.time,
      cls: 'llm-wiki-history-entry-time',
    });
  }
  if (entry.kind === 'ingest' && entry.sourceTitle) {
    row1.createSpan({
      text: entry.sourceTitle,
      cls: 'llm-wiki-history-entry-source',
    });
  }

  // Row 2: 1-line INSIGHT (replaces raw operation name + summary)
  const insightCls =
    entry.insight.severity === 'high' ? 'is-high'
    : entry.insight.severity === 'medium' ? 'is-medium'
    : 'is-low';
  entryEl.createDiv({
    text: entry.insight.primary,
    cls: `llm-wiki-history-entry-insight ${insightCls}`,
  });

  // Row 3 (optional): delta vs previous
  if (entry.insight.delta) {
    entryEl.createDiv({
      text: entry.insight.delta,
      cls: 'llm-wiki-history-entry-delta',
    });
  }

  // Expandable details
  const detailsEl = entryEl.createEl('details', {
    cls: 'llm-wiki-history-entry-details',
  });
  detailsEl.createEl('summary', {
    text: t.historyEntrySectionDetails,
    cls: 'llm-wiki-history-entry-summary',
  });
  const detailsBody = detailsEl.createDiv({
    cls: 'llm-wiki-history-entry-body',
  });

  if (entry.kind === 'maintenance') {
    renderMaintenanceDetails(detailsBody, entry, t, ctx);
  } else if (entry.kind === 'ingest') {
    renderIngestDetails(detailsBody, entry, t, ctx);
  } else if (entry.kind === 'fix') {
    renderFixDetails(detailsBody, entry, t, ctx);
  } else {
    // other — raw text
    detailsBody.createDiv({
      text: entry.rawDetails || entry.operation,
      cls: 'llm-wiki-history-raw-details',
    });
  }

  // Footer: Open in log.md
  renderOpenInLogLink(detailsBody, t, ctx);
}
