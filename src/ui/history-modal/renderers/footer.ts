// v3.1 split: leaf renderers extracted from history-modal.ts
// (renderSectionTitle was at lines 1504-1518, renderCloseFooter at 1565-1578).
//
// These are pure DOM builders with no dependency on app, logPath, or other
// renderers. Trivial single createEl / createDiv calls — the existing 17
// renderHistoryEntries tests cover the data path, and an end-to-end modal
// test would cover these visually. Kept as module-level functions so the
// call site doesn't need a `this` context.
//
// renderCloseFooter takes a `closeModal` callback so the caller (the
// HistoryModal class) can supply its own close behavior without the
// renderer needing to know about Obsidian's Modal class.

import type { HistoryTexts } from '../types';

export function renderSectionTitle(
  body: HTMLElement,
  label: string,
  severity: 'high' | 'medium' | 'low' | 'none',
): void {
  body.createDiv({
    text: label,
    cls: `llm-wiki-history-section-title is-${severity}`,
  });
}

export function renderCloseFooter(
  container: HTMLElement,
  t: HistoryTexts,
  closeModal: () => void,
): void {
  const footer = container.createDiv({
    cls: 'llm-wiki-history-footer',
  });
  const closeBtn = footer.createEl('button', {
    text: t.historyCloseButton,
    cls: 'llm-wiki-history-close-btn',
  });
  closeBtn.addEventListener('click', () => closeModal());
}
