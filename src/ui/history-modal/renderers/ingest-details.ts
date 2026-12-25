// v3.1 split: ingest details extracted from history-modal.ts
// (renderIngestDetails was at 1330-1370, renderIngestMetricCards at 1373-1413,
//  renderPageTypeGroup at 1421-1479).
//
// Ingest: group Created/Updated pages by page type (entity/concept/source)
// with count chips. This replaces 30-line flat lists with a 3-row summary.

import type { HistoryTexts, RenderedEntry } from '../types';
import { formatBytesShort } from '../render-state';
import { createWikiLink, type RendererContext } from './link-helpers';

export function renderIngestDetails(
  body: HTMLElement,
  entry: RenderedEntry,
  t: HistoryTexts,
  ctx: RendererContext,
): void {
  // 1) Metric cards (duration, model, source size, total pages)
  if (entry.ingestMetrics && (
    typeof entry.ingestMetrics.durationSec === 'number'
    || entry.ingestMetrics.model
    || typeof entry.ingestMetrics.sourceBytes === 'number'
  )) {
    renderIngestMetricCards(body, entry, t);
  }
  // 2) Time + source heading (so the user knows when + which file)
  if (entry.time) {
    body.createDiv({
      text: `${t.historyIngestLatestTime}: ${entry.date} ${entry.time}`,
      cls: 'llm-wiki-history-ingest-time',
    });
  } else {
    body.createDiv({
      text: `${t.historyIngestLatestTime}: ${entry.date} · ${t.historyIngestNoTimestamp}`,
      cls: 'llm-wiki-history-ingest-time is-faint',
    });
  }
  if (entry.sourceTitle) {
    body.createDiv({
      text: `${t.historyIngestSource}: ${entry.sourceTitle}`,
      cls: 'llm-wiki-history-ingest-source',
    });
  }
  // 3) Page-type grouped chips
  if (entry.createdPages.length > 0) {
    renderPageTypeGroup(body, entry.createdPages, t.historyEntrySectionCreated, t, ctx);
  }
  if (entry.updatedPages.length > 0) {
    renderPageTypeGroup(body, entry.updatedPages, t.historyEntrySectionUpdated, t, ctx);
  }
  if (entry.createdPages.length === 0 && entry.updatedPages.length === 0) {
    body.createDiv({
      text: t.historyEntryNoChanges,
      cls: 'llm-wiki-history-ingest-empty',
    });
  }
}

/** Render ingest metric cards: total pages, duration, model, source size. */
export function renderIngestMetricCards(
  body: HTMLElement,
  entry: RenderedEntry,
  t: HistoryTexts,
): void {
  const grid = body.createDiv({
    cls: 'llm-wiki-history-metric-grid',
  });
  const cards: Array<{ label: string; value: string }> = [];
  const total = entry.createdPages.length + entry.updatedPages.length;
  cards.push({ label: t.historyIngestTotal, value: String(total) });
  if (typeof entry.ingestMetrics?.durationSec === 'number') {
    cards.push({ label: t.historyKpiDuration, value: `${entry.ingestMetrics.durationSec}s` });
  }
  if (entry.ingestMetrics?.model) {
    cards.push({ label: 'model', value: entry.ingestMetrics.model });
  }
  if (typeof entry.ingestMetrics?.sourceBytes === 'number') {
    cards.push({ label: t.historyIngestSource, value: formatBytesShort(entry.ingestMetrics.sourceBytes) });
  }
  for (const c of cards) {
    const card = grid.createDiv({
      cls: 'llm-wiki-history-metric-card',
    });
    card.createDiv({
      text: c.value,
      cls: 'llm-wiki-history-metric-value',
    });
    card.createDiv({
      text: c.label,
      cls: 'llm-wiki-history-metric-label',
    });
  }
}

export function renderPageTypeGroup(
  body: HTMLElement,
  pages: string[],
  sectionLabel: string,
  t: HistoryTexts,
  ctx: RendererContext,
): void {
  body.createDiv({
    text: `${sectionLabel} (${pages.length})`,
    cls: 'llm-wiki-history-subsection-title is-ingest',
  });
  // Group by type.
  const byType = new Map<string, string[]>();
  for (const p of pages) {
    const type = p.startsWith('entities/') ? 'entity'
      : p.startsWith('concepts/') ? 'concept'
      : p.startsWith('sources/') ? 'source'
      : 'other';
    const list = byType.get(type);
    if (list) list.push(p); else byType.set(type, [p]);
  }
  const order = ['entity', 'concept', 'source', 'other'] as const;
  for (const type of order) {
    const list = byType.get(type);
    if (!list || list.length === 0) continue;
    const labelText =
      type === 'entity' ? t.historyPageTypeEntity
      : type === 'concept' ? t.historyPageTypeConcept
      : type === 'source' ? t.historyPageTypeSource
      : 'other';
    const row = body.createDiv({
      cls: 'llm-wiki-history-type-row',
    });
    row.createSpan({
      text: `${labelText} ×${list.length}`,
      cls: 'llm-wiki-history-type-chip',
    });
    const linksContainer = row.createDiv({
      cls: 'llm-wiki-history-type-links',
    });
    for (const page of list) {
      const displayPath = page.replace(/^(entities|concepts|sources)\//, '');
      createWikiLink(linksContainer, { path: page, text: displayPath, extraCls: 'is-body' }, ctx);
    }
  }
}
