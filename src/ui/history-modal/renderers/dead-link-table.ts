// v3.1 split: dead link rendering extracted from history-modal.ts
// (renderDeadLinkSection was at 1107-1130, renderDeadLinkTable at 1132-1188).
//
// Default collapsed if > 10 — insight panel principle: don't dump 19 bullets.
// Each link is clickable; the click handler uses ctx.app.workspace.openLinkText
// to navigate to the source page.

import type { ReportSection, SectionItem } from '../../../core/log-parser';
import type { HistoryTexts } from '../types';
import { renderSectionTitle } from './footer';
import { createWikiLink, type RendererContext } from './link-helpers';

export function renderDeadLinkSection(
  body: HTMLElement,
  section: ReportSection,
  t: HistoryTexts,
  ctx: RendererContext,
): void {
  const label = t.historySectionDeadLinks.replace('{count}', String(section.items.length));
  renderSectionTitle(body, label, 'high');
  if (section.items.length === 0) {
    body.createDiv({
      text: '✓',
      cls: 'llm-wiki-history-ok-mark',
    });
    return;
  }
  const collapsed = section.items.length > 10;
  if (collapsed) {
    const details = body.createEl('details', { cls: 'llm-wiki-history-collapse-details' });
    details.createEl('summary', {
      text: t.historyShowMoreItems.replace('{count}', String(section.items.length)),
      cls: 'llm-wiki-history-details-summary',
    });
    const inner = details.createDiv({ cls: 'llm-wiki-history-details-inner' });
    renderDeadLinkTable(inner, section.items, t, ctx);
  } else {
    renderDeadLinkTable(body, section.items, t, ctx);
  }
}

export function renderDeadLinkTable(
  body: HTMLElement,
  items: SectionItem[],
  t: HistoryTexts,
  ctx: RendererContext,
): void {
  const table = body.createEl('table', {
    cls: 'llm-wiki-history-deadlink-table',
  });
  const thead = table.createEl('thead');
  const headRow = thead.createEl('tr');
  headRow.createEl('th', {
    text: t.historyDeadLinkSource,
    cls: 'llm-wiki-history-deadlink-th',
  });
  headRow.createEl('th', {
    text: '→',
    cls: 'llm-wiki-history-deadlink-th-arrow',
  });
  headRow.createEl('th', {
    text: t.historyDeadLinkTarget,
    cls: 'llm-wiki-history-deadlink-th',
  });
  const tbody = table.createEl('tbody');
  for (const item of items) {
    const row = tbody.createEl('tr');
    row.createEl('td', {
      cls: 'llm-wiki-history-deadlink-td',
    });
    // First link is the source page; make it clickable.
    const sourceCell = row.cells[0];
    const firstLink = item.links[0];
    if (firstLink) {
      createWikiLink(sourceCell, { path: firstLink.path }, ctx);
    } else {
      sourceCell.textContent = item.raw.split('→')[0].trim();
    }
    row.createEl('td', {
      text: '→',
      cls: 'llm-wiki-history-deadlink-td-arrow',
    });
    row.createEl('td', {
      text: item.targetPage ?? item.raw,
      cls: 'llm-wiki-history-deadlink-td-target',
    });
  }
}
