import { splitStatusBarSegments } from '../core/status-bar';

/**
 * Single writer for the plugin's status bar item (#1192).
 *
 * Splits counter, filename, stage, and trailing cancel hint into dedicated
 * spans so long filenames or page-bearing stages truncate independently
 * without hiding the batch counter or "click to cancel". Sets `aria-label`
 * only (no duplicate `title`), avoiding double tooltips in Obsidian.
 */
export function updateStatusBar(
  bar: HTMLElement,
  fullText: string,
  actionLabel?: string,
  knownFilename?: string,
): void {
  const { counter, filename, stage, action } = splitStatusBarSegments(
    fullText,
    actionLabel,
    knownFilename,
  );
  bar.empty();
  if (counter) {
    bar.createSpan({ cls: 'llm-wiki-status-bar-counter', text: counter });
  }
  const bodyParts: Array<{ cls: string; text: string }> = [];
  if (filename) bodyParts.push({ cls: 'llm-wiki-status-bar-filename', text: filename });
  if (stage) bodyParts.push({ cls: 'llm-wiki-status-bar-stage', text: stage });
  if (action) bodyParts.push({ cls: 'llm-wiki-status-bar-action', text: action });

  bodyParts.forEach((part, idx) => {
    if (idx > 0) {
      bar.createSpan({ cls: 'llm-wiki-status-bar-sep', text: ' · ' });
    }
    bar.createSpan(part);
  });
  bar.setAttr('aria-label', fullText);
  bar.removeClass('llm-wiki-status-bar-hidden');
}
