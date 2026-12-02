// The report modals' stylesheet contract.
//
// jsdom has no cascade and no layout, so a test cannot read the colour a row
// ends up with. What it can do is assert the rules whose absence produced a
// measured defect. This file exists because one did:
//
//   The page-name row is a `<button>`. Obsidian styles `button:hover` with a
//   filled background, and `button:hover` (0,1,1) outranks a single class
//   (0,1,0). The first version reset the base rule only, so a grey fill
//   appeared under the accent-coloured label exactly when the pointer reached
//   it — green on grey, unreadable in both themes.
//
// These assertions are about the *specificity* arrangement, not about beauty:
// a later tidy-up that drops the `:hover` reset or re-adds a blanket row fill
// would reintroduce the defect with every DOM test still green.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const css = readFileSync(resolve('styles.css'), 'utf8');
// Comments are stripped first: this stylesheet documents its rules in prose,
// and the prose names the selectors, so a naive `selector { body }` scan reads
// a comment as a rule and counts a selector twice.
const cssNoComments = css.replace(/\/\*[\s\S]*?\*\//g, '');

/**
 * Rule bodies whose selector list contains `selector` as one whole entry.
 *
 * Exact match, not substring: `.llm-wiki-metrics-strip` must not also match
 * `.llm-wiki-metrics-strip.is-empty`, or every assertion about the base rule
 * silently grades the variant instead.
 */
function rulesFor(selector: string): string[] {
  const bodies: string[] = [];
  const pattern = /([^{}]+)\{([^{}]*)\}/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(cssNoComments)) !== null) {
    const parts = match[1].split(',').map(part => part.trim());
    if (parts.includes(selector)) bodies.push(match[2]);
  }
  return bodies;
}

describe('report modals — the link row must not sit on a theme fill', () => {
  it('scopes the row hover fill to rows that are not links', () => {
    const rule = rulesFor('.llm-wiki-report-item:not(.is-link-row):hover');
    expect(rule.length).toBe(1);
    expect(rule[0]).toContain('background');
  });

  it('never paints a fill on the row of a link', () => {
    // A blanket `.llm-wiki-report-item:hover` would match the link row too and
    // reproduce the grey-behind-green combination.
    const blanket = rulesFor('.llm-wiki-report-item:hover');
    expect(blanket.length).toBe(0);
  });

  it('resets the background on the hover state of the label itself', () => {
    // The specificity fix: the base-class reset alone loses to `button:hover`.
    const hoverRules = rulesFor('.llm-wiki-report-item-label.is-target:hover');
    expect(hoverRules.length).toBeGreaterThan(0);
    expect(hoverRules.some(body => body.includes('background: transparent'))).toBe(true);
  });

  it('resets the background on the focus state too', () => {
    const focusRules = rulesFor('.llm-wiki-report-item-label.is-target:focus-visible');
    expect(focusRules.some(body => body.includes('background: transparent'))).toBe(true);
  });

  it('gives the label a readable colour at rest rather than relying on a fill', () => {
    const base = rulesFor('.llm-wiki-report-item-label.is-target');
    expect(base.some(body => body.includes('color: var(--text-accent)'))).toBe(true);
  });
});

describe('report modals — truncation', () => {
  it('lets a row detail shrink, so its ellipsis can engage', () => {
    // A flex item defaults to `min-width: auto`, its content width, so
    // `overflow: hidden` plus `text-overflow: ellipsis` never fire and the path
    // is clipped by the body band instead of truncated with a marker. This is
    // invisible in jsdom and in a narrow fixture, which is why it is asserted on
    // the rule rather than on a rendered element.
    const detail = rulesFor('.llm-wiki-report-item-detail');
    expect(detail.length).toBe(1);
    expect(detail[0]).toContain('min-width: 0');
    expect(detail[0]).toContain('text-overflow: ellipsis');
  });

  it('does the same for the label, so a long file name shortens', () => {
    const label = rulesFor('.llm-wiki-report-item-label');
    expect(label.length).toBe(1);
    expect(label[0]).toContain('min-width: 0');
  });

  it('caps footer labels and keeps the tooltip recoverable', () => {
    const ellipsis = rulesFor('.llm-wiki-btn-ellipsis');
    expect(ellipsis.length).toBe(1);
    expect(ellipsis[0]).toContain('max-width: 180px');
    expect(ellipsis[0]).toContain('text-overflow: ellipsis');
  });
});

describe('report modals — the pinned footer', () => {
  it('keeps the body band shrinkable, which is what pins the footer', () => {
    // A flex child defaults to `min-height: auto` and refuses to shrink below
    // its content; without this line the action row is pushed out of view and
    // the layout reverts to the defect #1058 set out to fix.
    const body = rulesFor('.llm-wiki-report-body');
    expect(body.length).toBe(1);
    expect(body[0]).toContain('min-height: 0');
    expect(body[0]).toContain('overflow-y: auto');
  });

  it('takes the scroll away from the modal content pane', () => {
    const pane = rulesFor('.modal-content.llm-wiki-report-modal');
    expect(pane.length).toBe(1);
    expect(pane[0]).toContain('overflow: hidden');
  });

  it('keeps the footer outside the scroll band', () => {
    const footer = rulesFor('.llm-wiki-report-footer');
    expect(footer.length).toBe(1);
    expect(footer[0]).toContain('flex-shrink: 0');
  });
});

describe('report modals — the metrics strip reflows without a media query', () => {
  it('uses auto-fit so a narrow pane gets two columns, not a squeezed four', () => {
    const strip = rulesFor('.llm-wiki-metrics-strip');
    expect(strip.length).toBe(1);
    expect(strip[0]).toContain('auto-fit');
  });

  it('collapses the strip when it holds no statistics', () => {
    const empty = rulesFor('.llm-wiki-metrics-strip.is-empty');
    expect(empty.some(body => body.includes('display: none'))).toBe(true);
  });
});
