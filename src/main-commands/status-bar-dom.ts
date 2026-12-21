import { splitStatusBarParts } from '../core/status-bar';

/**
 * Single writer for the plugin's status bar item (#1192).
 *
 * Splits the trailing cancel hint into a dedicated non-shrinking span so long
 * filenames or stages truncate with ellipsis without hiding "click to cancel".
 * Sets `aria-label` only (no duplicate `title`), avoiding double tooltips in Obsidian.
 */
export function updateStatusBar(
  bar: HTMLElement,
  fullText: string,
  actionLabel?: string,
): void {
  const { detail, action } = splitStatusBarParts(fullText, actionLabel);
  bar.empty();
  if (detail) {
    bar.createSpan({ cls: 'llm-wiki-status-bar-detail', text: detail });
  }
  if (detail && action) {
    bar.createSpan({ cls: 'llm-wiki-status-bar-sep', text: ' · ' });
  }
  if (action) {
    bar.createSpan({ cls: 'llm-wiki-status-bar-action', text: action });
  }
  bar.setAttr('aria-label', fullText);
  bar.removeClass('llm-wiki-status-bar-hidden');
}
