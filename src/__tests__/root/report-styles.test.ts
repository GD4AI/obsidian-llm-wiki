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
  it('gives the hover fill to the rows that respond to a click', () => {
    // The fill used to sit on the non-interactive rows, which made the static
    // ones look clickable and the clickable one look static.
    const linkRow = rulesFor('.llm-wiki-report-item.is-link-row:hover');
    expect(linkRow.length).toBe(1);
    expect(linkRow[0]).toContain('background');
  });

  it('paints no fill on a row that does nothing', () => {
    // `.llm-wiki-report-item:hover` would match both kinds; the scoped
    // `:not()` form would light up the static rows again.
    expect(rulesFor('.llm-wiki-report-item:hover').length).toBe(0);
    expect(rulesFor('.llm-wiki-report-item:not(.is-link-row):hover').length).toBe(0);
  });

  it('moves the label off the accent colour while the fill is under it', () => {
    // Accent on the theme's hover fill is the contrast failure review found.
    const hover = rulesFor('.llm-wiki-report-item-label.is-target:hover');
    expect(hover.length).toBeGreaterThan(0);
    expect(hover.some(body => body.includes('color: var(--text-normal)'))).toBe(true);
    expect(hover.some(body => body.includes('--text-accent-hover'))).toBe(false);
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
  it('lets a path detail shrink and ellipsis while prose details wrap', () => {
    const detail = rulesFor('.llm-wiki-report-item-detail');
    expect(detail.length).toBe(1);
    expect(detail[0]).toContain('min-width: 0');
    expect(detail[0]).toContain('white-space: normal');
    expect(detail[0]).toContain('overflow-wrap: anywhere');

    const pathDetail = rulesFor('.llm-wiki-report-item-detail.is-path');
    expect(pathDetail.length).toBe(1);
    expect(pathDetail[0]).toContain('text-overflow: ellipsis');
    expect(pathDetail[0]).toContain('white-space: nowrap');
  });

  it('overrides Obsidian button flex-centering and fixed height so labels align flush-left and ellipsis on the right', () => {
    // Obsidian styles `button` with `display: inline-flex; justify-content: center;
    // height: var(--input-height);`. Without `display: block; height: auto; min-width: 0;`,
    // short filenames center inside a minimum width and long filenames clip from both sides
    // with no ellipsis (#1155).
    const label = rulesFor('.llm-wiki-report-item-label');
    expect(label.length).toBe(1);
    expect(label[0]).toContain('display: block');
    expect(label[0]).toContain('height: auto');
    expect(label[0]).toContain('min-width: 0');
    expect(label[0]).toContain('text-overflow: ellipsis');

    const target = rulesFor('.llm-wiki-report-item-label.is-target');
    expect(target.some(body => body.includes('display: block'))).toBe(true);
    expect(target.some(body => body.includes('height: auto'))).toBe(true);
  });

  it('caps nothing in the footer, because nothing is ellipsised there', () => {
    // The 180 px cap was the defect: it cut an 11-label localized footer, and
    // the tooltip that followed compensated for the cut instead of removing it.
    expect(rulesFor('.llm-wiki-btn-ellipsis').length).toBe(0);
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
  it('uses auto-fit with a minimum wide enough for a long label', () => {
    const strip = rulesFor('.llm-wiki-metrics-strip');
    expect(strip.length).toBe(1);
    expect(strip[0]).toContain('auto-fit');
    // 96px gave three columns of ~77px of text at phone width; a single long
    // word could not break and spilled over the card border.
    expect(strip[0]).toContain('minmax(140px, 1fr)');
  });

  it('lets a metric label break inside a long word', () => {
    const label = rulesFor('.llm-wiki-metric-label');
    expect(label[0]).toContain('overflow-wrap: anywhere');
  });

  it('starts the strip collapsed, so a modal without metrics reserves no band', () => {
    // The lint modal never calls renderMetrics; without `is-empty` from the
    // start it kept an empty grid and its 12px margin as a blank band.
    const empty = rulesFor('.llm-wiki-metrics-strip.is-empty');
    expect(empty.length).toBe(1);
    expect(empty[0]).toContain('display: none');
  });

  it('lays the action area out as a column of titled groups', () => {
    // A wrapped flex row interleaved two groups, and the order inside a group
    // is a claim about causality (duplicates before the links merging breaks).
    const footer = rulesFor('.llm-wiki-report-footer');
    expect(footer[0]).toContain('flex-direction: column');
  });

  it('right-aligns only the row that carries a dismissal', () => {
    const end = rulesFor('.llm-wiki-report-action-row.is-align-end');
    expect(end.length).toBe(1);
    expect(end[0]).toContain('justify-content: flex-end');
    // The base row must not inherit it, or every group would end at the edge
    // while its title stayed at the start.
    const base = rulesFor('.llm-wiki-report-action-row');
    expect(base[0]).not.toContain('justify-content');
  });

  it('lets a button label wrap instead of clipping it', () => {
    // The 180 px cap went with the tooltip that excused it.
    const action = rulesFor('.llm-wiki-report-action');
    expect(action.length).toBe(1);
    expect(action[0]).toContain('white-space: normal');
    expect(action[0]).toContain('justify-content: flex-start');
    expect(action[0]).not.toContain('text-overflow');
    expect(rulesFor('.llm-wiki-btn-ellipsis').length).toBe(0);
  });

  it('resets the theme button box on a metric card that acts as one', () => {
    const nav = rulesFor('.llm-wiki-metric-stat.is-nav');
    expect(nav[0]).toContain('font: inherit');
    expect(nav[0]).toContain('text-align: start');
    expect(nav[0]).toContain('align-items: flex-start');
    expect(nav[0]).toContain('justify-content: flex-start');
    expect(rulesFor('.llm-wiki-metric-stat.is-nav:focus-visible').length).toBe(1);
  });

  it('resets Obsidian fixed button height on compact modal buttons', () => {
    for (const sel of [
      '.llm-wiki-report-section-action',
      '.llm-wiki-report-more',
      '.llm-wiki-multi-file-folder-bulk',
      '.llm-wiki-multi-file-cancel',
    ]) {
      const rules = rulesFor(sel);
      expect(rules.length).toBeGreaterThan(0);
      expect(rules.some(body => body.includes('height: auto'))).toBe(true);
    }
  });

  it('hides a collapsed row without removing it', () => {
    const collapsed = rulesFor('.llm-wiki-report-item.is-collapsed');
    expect(collapsed[0]).toContain('display: none');
  });

  it('makes the folder qualifier give way before the filename', () => {
    // Path detail uses a much higher flex-shrink weight than the filename so the
    // folder qualifier shrinks first while short filenames stay flush-left without
    // a fixed min-width box (#1155).
    const pathDetail = rulesFor('.llm-wiki-report-item-detail.is-path');
    expect(pathDetail[0]).toContain('flex: 0 100 auto');
  });

  it('caps the footer so eleven actions cannot push Close off-screen', () => {
    const footer = rulesFor('.llm-wiki-report-footer');
    expect(footer[0]).toContain('max-height: 45%');
    expect(footer[0]).toContain('overflow-y: auto');
  });

  it('caps the lead line so a long summary cannot crowd out the findings', () => {
    const lead = rulesFor('.llm-wiki-report-lead');
    expect(lead[0]).toContain('max-height');
  });

  it('keeps the header clear of the floating close button', () => {
    const header = rulesFor('.llm-wiki-report-header');
    expect(header[0]).toContain('padding-inline-end: 28px');
  });

  it('surfaces the tone on a metric card without colouring text', () => {
    // A coloured number spends the theme's highlight tokens on text; a bar
    // carries severity with no contrast budget.
    const card = rulesFor('.llm-wiki-metric-stat');
    expect(card[0]).toContain('border-inline-start');
    for (const tone of ['is-success', 'is-warning', 'is-danger']) {
      const rule = rulesFor(`.llm-wiki-metric-stat.${tone}`);
      expect(rule.some(body => body.includes('border-inline-start-color'))).toBe(true);
    }
    expect(rulesFor('.llm-wiki-metric-stat.is-danger .llm-wiki-metric-value').length).toBe(0);
  });

  it('gives a row its severity cue', () => {
    for (const tone of ['is-danger', 'is-warning', 'is-success']) {
      const rule = rulesFor(`.llm-wiki-report-item.${tone} .llm-wiki-report-item-label`);
      expect(rule.length).toBe(1);
    }
  });

  it('collapses the strip when it holds no statistics', () => {
    const empty = rulesFor('.llm-wiki-metrics-strip.is-empty');
    expect(empty.some(body => body.includes('display: none'))).toBe(true);
  });
});

describe('query panel — the composer', () => {
  it('anchors the send button inside the field, in the logical end corner', () => {
    // `position: absolute` against the field wrapper is what makes the input read
    // as one control. `inset-inline-end` and not `right`: in a right-to-left
    // document the text starts at the right edge, so a physically-right button
    // would sit on the first character.
    const button = rulesFor('.llm-wiki-query-send-btn').concat(rulesFor('.llm-wiki-query-stop-btn'));
    expect(button.length).toBeGreaterThan(0);
    const all = button.join('\n');
    expect(all).toContain('position: absolute');
    expect(all).toContain('inset-inline-end: 8px');
    expect(all).not.toContain('right:');
    expect(all).toContain('border-radius: 50%');
  });

  it('reserves room in the field so text never runs under the button', () => {
    const textarea = rulesFor('.llm-wiki-query-textarea');
    expect(textarea[0]).toContain('padding-inline-end: 44px');
  });

  it('styles the history actions as ghost buttons, not as peers of Send', () => {
    const ghost = rulesFor('.llm-wiki-query-ghost-btn');
    expect(ghost.length).toBe(1);
    expect(ghost[0]).toContain('background: none');
    expect(ghost[0]).toContain('border: none');
  });

  it('has no leftover button row below the field', () => {
    // The row the button used to sit in. A stray rule would re-create a gap
    // under the composer with nothing in it.
    expect(rulesFor('.llm-wiki-query-button-row').length).toBe(0);
  });

  it('takes its radii from the theme in both surfaces', () => {
    // A literal radius wins over every theme that squares its corners.
    const source = cssNoComments;
    for (const match of source.matchAll(/border-radius: ([0-9]+px)/g)) {
      // `50%` (a circle) and the speech-bubble corner pair are the two shapes a
      // radius token cannot express.
      throw new Error(`literal radius ${match[1]} at ${String(match.index)}`);
    }
  });

  it('uses logical sides, so an accent bar follows the text in RTL', () => {
    const source = cssNoComments;
    expect(source).not.toMatch(/border-left:|border-right:/);
    expect(source).not.toMatch(/padding-left:|padding-right:/);
  });
});
