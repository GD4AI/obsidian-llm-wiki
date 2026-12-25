// v3.1 split: LLM analysis section extracted from history-modal.ts
// (renderLlmAnalysisSection was at 1247-1310, renderLlmItems at 1312-1322).
//
// Groups items by llmType (矛盾/过时/缺失/结构), each in its own collapsible
// group. This is the most info-dense section so we collapse by default
// when >5 items. Chip color is selected by llmType keyword match
// (Chinese + English fallbacks).

import type { ReportSection, SectionItem } from '../../../core/log-parser';
import type { HistoryTexts } from '../types';
import { renderSectionTitle } from './footer';
import { renderLineWithLinks } from './link-helpers';
import type { RendererContext } from './link-helpers';

export function renderLlmAnalysisSection(
  body: HTMLElement,
  section: ReportSection,
  t: HistoryTexts,
  ctx: RendererContext,
): void {
  const label = t.historySectionLlmAnalysis.replace('{count}', String(section.items.length));
  renderSectionTitle(body, label, 'medium');

  // Group by llmType.
  const groups = new Map<string, SectionItem[]>();
  for (const item of section.items) {
    const key = item.llmType ?? 'other';
    const list = groups.get(key);
    if (list) list.push(item); else groups.set(key, [item]);
  }

  const chipLabel = (type: string): { label: string; toneCls: string } => {
    if (type.includes('矛盾') || type.toLowerCase().includes('contradiction')) {
      return { label: t.historyChipContradiction, toneCls: 'is-error' };
    }
    if (type.includes('过时') || type.toLowerCase().includes('outdated')) {
      return { label: t.historyChipOutdated, toneCls: 'is-warning' };
    }
    if (type.includes('缺失') || type.toLowerCase().includes('missing')) {
      return { label: t.historyChipMissing, toneCls: 'is-accent' };
    }
    if (type.includes('结构') || type.toLowerCase().includes('structure')) {
      return { label: t.historyChipStructure, toneCls: 'is-muted' };
    }
    return { label: type, toneCls: 'is-muted' };
  };

  const sortedTypes = [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
  for (const [type, items] of sortedTypes) {
    const { label: chipText, toneCls } = chipLabel(type);
    const groupEl = body.createDiv({
      cls: `llm-wiki-history-llm-group ${toneCls}`,
    });
    const header = groupEl.createDiv({
      cls: 'llm-wiki-history-llm-header',
    });
    header.createSpan({
      text: chipText,
      cls: `llm-wiki-history-llm-chip ${toneCls}`,
    });
    header.createSpan({
      text: String(items.length),
      cls: 'llm-wiki-history-llm-count',
    });
    // Items — collapse by default if many.
    const itemsContainer = groupEl.createDiv({ cls: 'llm-wiki-history-llm-items' });
    if (items.length > 5) {
      const det = itemsContainer.createEl('details');
      det.createEl('summary', {
        text: t.historyShowMoreItems.replace('{count}', String(items.length)),
        cls: 'llm-wiki-history-details-summary',
      });
      const inner = det.createDiv({ cls: 'llm-wiki-history-details-inner is-indented' });
      renderLlmItems(inner, items, ctx);
    } else {
      renderLlmItems(itemsContainer, items, ctx);
    }
  }
}

export function renderLlmItems(
  parent: HTMLElement,
  items: SectionItem[],
  ctx: RendererContext,
): void {
  const list = parent.createEl('ul', {
    cls: 'llm-wiki-history-list is-compact',
  });
  for (const item of items) {
    const li = list.createEl('li', {
      cls: 'llm-wiki-history-list-item is-relaxed',
    });
    renderLineWithLinks(li, item.raw, ctx);
  }
}
