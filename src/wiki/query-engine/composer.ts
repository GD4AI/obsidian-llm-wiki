// The query panel's composer: the text field, its send button, and the history
// actions beside it.
//
// Extracted from `QueryView-class.ts` for the same reason the report modals were
// split: the class cannot be constructed in a test without an Obsidian app, so
// anything that lives inside `onOpen()` is untestable by construction. What is
// asserted here — the button sits inside the field's corner, the label is not in
// the button's text, the two modes swap class and glyph together — is exactly
// what a later edit can silently undo.
//
// The module imports no Obsidian API. It touches the DOM the caller hands it.

/** The send button has two states, and only two. */
export type ComposerMode = 'send' | 'stop';

export interface ComposerElements {
  readonly inputArea: HTMLTextAreaElement;
  readonly sendBtn: HTMLButtonElement;
  readonly saveBtn: HTMLButtonElement;
  readonly clearBtn: HTMLButtonElement;
}

export interface ComposerOptions {
  readonly placeholder: string;
  readonly sendLabel: string;
  /** Injected so the module never reads a global keyboard convention. */
  readonly shortcutHint: string;
  readonly saveLabel: string;
  readonly clearLabel: string;
  readonly onActivate: () => void;
  readonly onSave: () => void;
  readonly onClear: () => void;
}

/**
 * The composer's two glyphs, built as SVG rather than set as text.
 *
 * `↑` and `■` exist in every font, but they sit on the text baseline at the
 * font's stroke weight and read as punctuation next to a real icon. These paths
 * are drawn on the 24-unit grid Obsidian's own icons use, so the button matches
 * the app without importing an icon set for two shapes.
 */
export function composerGlyph(mode: ComposerMode): SVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = activeDocument.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '18');
  svg.setAttribute('height', '18');
  // The button's accessible name is the action, so the drawing is decoration.
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'llm-wiki-composer-glyph');
  if (mode === 'stop') {
    const rect = activeDocument.createElementNS(ns, 'rect');
    rect.setAttribute('x', '7');
    rect.setAttribute('y', '7');
    rect.setAttribute('width', '10');
    rect.setAttribute('height', '10');
    rect.setAttribute('rx', '2');
    rect.setAttribute('fill', 'currentColor');
    svg.appendChild(rect);
    return svg;
  }
  const path = activeDocument.createElementNS(ns, 'path');
  path.setAttribute('d', 'M12 19V5M12 5l-6 6M12 5l6 6');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '2');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(path);
  return svg;
}

/**
 * Put the button into one of its two modes.
 *
 * The class, the glyph and the accessible name are one decision, so they are set
 * in one place. The earlier code changed `className` and `setText` at two
 * separate call sites, which is how a button ends up looking like Stop while
 * announcing "Send" to a screen reader.
 */
export function applyComposerMode(
  button: HTMLButtonElement,
  mode: ComposerMode,
  label: string,
  shortcutHint: string,
): void {
  const name = mode === 'send' ? `${label} (${shortcutHint})` : label;
  button.className = mode === 'send'
    ? 'llm-wiki-query-send-btn mod-cta'
    : 'llm-wiki-query-stop-btn';
  button.setAttribute('aria-label', name);
  // The tooltip carries the shortcut, which used to be welded into the button's
  // visible text as "Send (Ctrl+Enter)".
  button.setAttribute('title', name);
  button.empty();
  button.appendChild(composerGlyph(mode));
}

/**
 * Build the field and the buttons under it.
 *
 * The send button is a child of the field's wrapper and not of the row below it:
 * `position: absolute` on the button anchors it to the field's bottom-right
 * corner, which is what makes the input read as one control rather than a text
 * box with a form submission underneath.
 */
export function buildComposer(host: HTMLElement, opts: ComposerOptions): ComposerElements {
  const composer = host.createDiv({ cls: 'llm-wiki-query-composer' });
  const inputArea = composer.createEl('textarea', {
    attr: { placeholder: opts.placeholder, 'aria-label': opts.placeholder, rows: '3' },
    cls: 'llm-wiki-query-textarea',
  });

  const sendBtn = composer.createEl('button', {
    cls: 'llm-wiki-query-send-btn mod-cta',
    attr: { type: 'button' },
  });
  // The visible content is the glyph; the words live in the accessible name, so
  // the button stays a 32px circle in any language.
  applyComposerMode(sendBtn, 'send', opts.sendLabel, opts.shortcutHint);
  sendBtn.addEventListener('click', () => { opts.onActivate(); });

  // History actions act on the conversation, not on the text in the box, so
  // they are ghost buttons beside the count rather than peers of Send.
  const historyRow = host.createDiv({ cls: 'llm-wiki-query-history-actions' });
  const saveBtn = historyRow.createEl('button', {
    text: `💾 ${opts.saveLabel}`,
    cls: 'llm-wiki-query-ghost-btn llm-wiki-query-save-btn',
    attr: { type: 'button' },
  });
  saveBtn.addEventListener('click', () => { opts.onSave(); });
  const clearBtn = historyRow.createEl('button', {
    text: `🗑️ ${opts.clearLabel}`,
    cls: 'llm-wiki-query-ghost-btn llm-wiki-query-clear-btn',
    attr: { type: 'button' },
  });
  clearBtn.addEventListener('click', () => { opts.onClear(); });

  return { inputArea, sendBtn, saveBtn, clearBtn };
}
