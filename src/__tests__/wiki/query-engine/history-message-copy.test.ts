// Issue #1066 — the Copy button read `Copy` in all fourteen interface languages.
//
// `addCopyButton` took no text source, so the three labels it renders were
// literals: `Copy`, `Copied!`, `Failed`. The README review found it by quoting a
// translated button name in eleven documents while the screen said `Copy`
// everywhere.
//
// The fix is a required parameter, not an optional one with an English default:
// an optional parameter lets the next caller reintroduce the same defect and
// still compile. What these tests can prove is that the renderer honours what it
// is given; that every caller gives it the locale's text is the structural half,
// in `query-view-wiring.test.ts`.

import { describe, it, expect, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { addCopyButton } from '../../../wiki/query-engine/renderers/history-message';
import { installObsidianDomHelpers } from '../../__support__/dom-helpers';

const dom = new JSDOM('<!DOCTYPE html><body></body>');
const doc = dom.window.document;
installObsidianDomHelpers(
  dom.window as unknown as Parameters<typeof installObsidianDomHelpers>[0],
  doc,
);

interface CopyText {
  copy: string;
  copied: string;
  failed: string;
}

const GERMAN: CopyText = { copy: 'Kopieren', copied: 'Kopiert', failed: 'Fehlgeschlagen' };

function host(): HTMLElement {
  return doc.createElement('div');
}

function buttonText(host: HTMLElement): string {
  return host.querySelector<HTMLElement>('.llm-wiki-query-copy-btn')?.textContent ?? '';
}

describe('addCopyButton — the label comes from the locale', () => {
  it('renders the label it is given, not an English literal', () => {
    const wrapper = host();
    addCopyButton(wrapper, host(), GERMAN);
    expect(buttonText(wrapper)).toBe('Kopieren');
  });

  it('confirms in the same language, then restores the same language', async () => {
    vi.useFakeTimers();
    const wrapper = host();
    const body = host();
    body.setAttribute('data-raw-content', 'a passage');
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: () => Promise.resolve() },
      configurable: true,
    });

    addCopyButton(wrapper, body, GERMAN);
    wrapper.querySelector<HTMLElement>('.llm-wiki-query-copy-btn')?.click();
    await Promise.resolve();
    expect(buttonText(wrapper)).toBe('Kopiert');

    vi.advanceTimersByTime(1500);
    // Back to the copy label, and back to it in German. A restore that fell back
    // to the English word would show the defect only for 1.5 s at a time.
    expect(buttonText(wrapper)).toBe('Kopieren');
    vi.useRealTimers();
  });

  it('reports a failed clipboard write in the same language', async () => {
    vi.useFakeTimers();
    const wrapper = host();
    const body = host();
    body.setAttribute('data-raw-content', 'a passage');
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: () => Promise.reject(new Error('denied')) },
      configurable: true,
    });

    addCopyButton(wrapper, body, GERMAN);
    wrapper.querySelector<HTMLElement>('.llm-wiki-query-copy-btn')?.click();
    await Promise.resolve();
    await Promise.resolve();
    expect(buttonText(wrapper)).toBe('Fehlgeschlagen');
    vi.useRealTimers();
  });
});
