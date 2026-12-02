// The query panel's composer, tested through the DOM it builds.
//
// Four claims, each one something an edit can undo without failing anything
// else:
//
//   1. The send button lives inside the field's wrapper. Anchored to a row
//      below the field it is a form submission; anchored inside the field's
//      corner it is part of the input, which is the whole point of the change.
//   2. Its visible content is a glyph, and the words are its accessible name.
//      A 32px circle in fourteen languages only works if the label is not the
//      visible text.
//   3. The shortcut lives in the tooltip, not in the button's text. It used to
//      read "Send (Ctrl+Enter)" and widen the primary action.
//   4. The two modes change class, glyph and name together. They were set at
//      two separate call sites before, which lets a button look like Stop and
//      announce "Send".

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { JSDOM } from 'jsdom';
import { installObsidianDomHelpers } from '../../__support__/dom-helpers';
import { applyComposerMode, buildComposer, composerGlyph } from '../../../wiki/query-engine/composer';

beforeEach(() => {
  const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
  // eslint-disable-next-line obsidianmd/no-global-this
  (globalThis as Record<string, unknown>).activeDocument = dom.window.document;
  installObsidianDomHelpers(
    { HTMLElement: dom.window.HTMLElement, Document: dom.window.Document },
    dom.window.document,
  );
});

afterEach(() => {
  // eslint-disable-next-line obsidianmd/no-global-this
  delete (globalThis as Record<string, unknown>).activeDocument;
});

function host(): HTMLElement {
  // eslint-disable-next-line obsidianmd/no-global-this
  return (globalThis as unknown as { activeDocument: Document }).activeDocument.createElement('div');
}

const OPTIONS = {
  placeholder: 'Ask the wiki',
  sendLabel: 'Send',
  shortcutHint: 'Ctrl+Enter',
  saveLabel: 'Save to Wiki',
  clearLabel: 'Clear history',
};

function build(over: Partial<typeof OPTIONS> = {}) {
  const onActivate = vi.fn();
  const onSave = vi.fn();
  const onClear = vi.fn();
  const root = host();
  const parts = buildComposer(root, { ...OPTIONS, ...over, onActivate, onSave, onClear });
  return { root, parts, onActivate, onSave, onClear };
}

describe('query composer — where the send button sits', () => {
  it('places the button inside the field wrapper, not in a row below it', () => {
    const { parts } = build();
    const wrapper = parts.inputArea.parentElement;
    expect(wrapper?.className).toContain('llm-wiki-query-composer');
    expect(parts.sendBtn.parentElement).toBe(wrapper);
  });

  it('puts the history actions outside that wrapper', () => {
    // Save and Clear act on the conversation, not on the text, so they must not
    // share the box the button is anchored to.
    const { parts } = build();
    expect(parts.saveBtn.parentElement).not.toBe(parts.inputArea.parentElement);
    expect(parts.saveBtn.parentElement?.className).toContain('llm-wiki-query-history-actions');
    expect(parts.clearBtn.parentElement).toBe(parts.saveBtn.parentElement);
  });

  it('keeps the field a textarea with a placeholder and three rows', () => {
    const { parts } = build();
    expect(parts.inputArea.tagName).toBe('TEXTAREA');
    expect(parts.inputArea.getAttribute('placeholder')).toBe('Ask the wiki');
    expect(parts.inputArea.getAttribute('rows')).toBe('3');
  });
});

describe('query composer — the send button', () => {
  it('shows a glyph and no words', () => {
    const { parts } = build();
    expect(parts.sendBtn.querySelector('svg')).not.toBeNull();
    expect(parts.sendBtn.textContent?.trim()).toBe('');
  });

  it('names the action and its shortcut for assistive tech', () => {
    const { parts } = build();
    expect(parts.sendBtn.getAttribute('aria-label')).toBe('Send (Ctrl+Enter)');
    // The same string is the tooltip, so a mouse user learns the shortcut
    // without it occupying width in the button.
    expect(parts.sendBtn.getAttribute('title')).toBe('Send (Ctrl+Enter)');
  });

  it('hides the drawing from assistive tech, because the label says it', () => {
    const { parts } = build();
    expect(parts.sendBtn.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('runs the activate handler on click', () => {
    const { parts, onActivate, onSave } = build();
    parts.sendBtn.click();
    expect(onActivate).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
  });
});

describe('query composer — the history actions', () => {
  it('prefixes each with an emoji and runs its own handler', () => {
    const { parts, onSave, onClear } = build();
    expect(parts.saveBtn.textContent).toBe('💾 Save to Wiki');
    expect(parts.clearBtn.textContent).toBe('🗑️ Clear history');
    parts.saveBtn.click();
    expect(onSave).toHaveBeenCalledTimes(1);
    parts.clearBtn.click();
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('styles them as ghost buttons', () => {
    const { parts } = build();
    expect(parts.saveBtn.className).toContain('llm-wiki-query-ghost-btn');
    expect(parts.clearBtn.className).toContain('llm-wiki-query-ghost-btn');
  });
});

describe('query composer — the two modes', () => {
  it('swaps the class, the glyph and the name together', () => {
    const { parts } = build();
    applyComposerMode(parts.sendBtn, 'stop', 'Stop', 'Ctrl+Enter');
    expect(parts.sendBtn.className).toBe('llm-wiki-query-stop-btn');
    expect(parts.sendBtn.getAttribute('aria-label')).toBe('Stop');
    // A filled square, not an arrow: the reader sees the change without
    // reading, and the state has to be the one the label claims.
    expect(parts.sendBtn.querySelector('rect')).not.toBeNull();
    expect(parts.sendBtn.querySelector('path')).toBeNull();

    applyComposerMode(parts.sendBtn, 'send', 'Send', 'Ctrl+Enter');
    expect(parts.sendBtn.className).toBe('llm-wiki-query-send-btn mod-cta');
    expect(parts.sendBtn.getAttribute('aria-label')).toBe('Send (Ctrl+Enter)');
    expect(parts.sendBtn.querySelector('path')).not.toBeNull();
    expect(parts.sendBtn.querySelectorAll('svg').length).toBe(1);
  });

  it('draws the send glyph on the 24-unit icon grid', () => {
    // Obsidian's own icons use 24, so a glyph on any other grid looks slightly
    // wrong next to them and nobody can say why.
    const svg = composerGlyph('send');
    expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(svg.getAttribute('stroke')).toBeNull();
    expect(svg.querySelector('path')?.getAttribute('stroke')).toBe('currentColor');
  });

  it('takes its colour from the button in both modes', () => {
    // `currentColor` is what lets one glyph serve the accent-filled Send and the
    // error-filled Stop without a second stylesheet rule.
    expect(composerGlyph('send').querySelector('path')?.getAttribute('stroke')).toBe('currentColor');
    expect(composerGlyph('stop').querySelector('rect')?.getAttribute('fill')).toBe('currentColor');
  });
});
