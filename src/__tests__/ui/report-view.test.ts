// Issue #1058 D1 — the shared report skeleton.
//
// These are structure tests, not appearance tests: jsdom has no stylesheet, so
// nothing here can prove a colour. What it can prove is the two things that
// broke in the old layout and that a later edit could break again:
//
//   1. The bands exist in the order that keeps the footer out of the scroll
//      region — header, metrics, body, footer — because a footer inside the
//      scroller is the "below the fold" defect #1058 names.
//   2. The classes the stylesheet keys on are all present, so removing one
//      silently falls back to unstyled defaults.

import { describe, it, expect, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import {
  buildReportShell,
  scrollBodyTo,
  renderSectionHeader,
  renderMetrics,
  renderSection,
  renderEmptyState,
  renderActions,
  applyReportModalClass,
  REPORT_MODAL_CLASS,
} from '../../ui/modals/report-view';
import { installObsidianDomHelpers } from '../__support__/dom-helpers';

// The suite runs in the `node` environment, so this file brings its own DOM
// and mirrors Obsidian's `createEl` / `addClass` extensions onto it — the same
// arrangement `settings-scroll.test.ts` uses. One window for the file: the
// helpers are installed on its prototypes, and `createEl` resolves against
// whichever document owns the parent element.
const dom = new JSDOM('<!DOCTYPE html><body></body>');
const doc = dom.window.document;
installObsidianDomHelpers(
  dom.window as unknown as Parameters<typeof installObsidianDomHelpers>[0],
  doc,
);

function host(): HTMLElement {
  return doc.createElement('div');
}

describe('report-view — the skeleton', () => {
  it('lays the three hosts out in the order that keeps the footer pinned', () => {
    const content = host();
    const shell = buildReportShell(content, { title: 'Ingest report', status: 'partial' });

    // Direct children, in document order. The CSS depends on this order: the
    // body is the flex child that shrinks, and the footer must follow it.
    const bands = Array.from(content.children).map(el => el.className);
    expect(bands[0]).toContain('llm-wiki-report-header');
    expect(bands[1]).toContain('llm-wiki-metrics-strip');
    expect(bands[2]).toContain('llm-wiki-report-body');
    expect(bands[3]).toContain('llm-wiki-report-footer');
    expect(content.children.length).toBe(4);

    // The hosts are the same nodes, not copies — the caller renders into them.
    expect(shell.metrics).toBe(content.children[1]);
    expect(shell.body).toBe(content.children[2]);
    expect(shell.footer).toBe(content.children[3]);
  });

  it('puts the lead line above the body, not after the footer', () => {
    // The lint modal passes a summary sentence. The bands are flex children, so
    // a caller that appends after `buildReportShell` returns puts its line
    // *below the footer* — the lint modal did exactly that on its first pass.
    const content = host();
    buildReportShell(content, { title: 'Lint report', status: 'partial', lead: 'Two duplicates.' });
    const bands = Array.from(content.children).map(el => el.className.split(' ')[0]);
    expect(bands).toEqual([
      'llm-wiki-report-header',
      'llm-wiki-metrics-strip',
      'llm-wiki-report-lead',
      'llm-wiki-report-body',
      'llm-wiki-report-footer',
    ]);
    expect((content.children[2] as HTMLElement).textContent).toBe('Two duplicates.');
  });

  it('starts the metrics strip collapsed, so a metrics-less modal reserves no band', () => {
    const content = host();
    const shell = buildReportShell(content, { title: 'Lint report' });
    expect(shell.metrics.className).toContain('is-empty');
  });

  it('marks the header with the tone the status implies', () => {
    const cases = [
      ['success', 'is-success', '✅'],
      ['partial', 'is-warning', '⚠️'],
      ['failure', 'is-danger', '❌'],
    ] as const;
    for (const [status, toneClass, icon] of cases) {
      const content = host();
      const shell = buildReportShell(content, { title: 'T', status });
      expect(shell.body.parentElement?.firstElementChild?.className).toContain(toneClass);
      expect(content.querySelector('.llm-wiki-report-status-icon')?.textContent).toBe(icon);
    }
  });

  it('hides the status icon from assistive tech but names the outcome', () => {
    // A spoken "white heavy check mark" is noise, and the visible title is the
    // report's name rather than its outcome — so the outcome has to be said on
    // the header or not at all.
    const content = host();
    buildReportShell(content, { title: 'T', status: 'failure', statusLabel: 'Failed' });
    expect(content.querySelector('.llm-wiki-report-status-icon')?.getAttribute('aria-hidden')).toBe('true');
    expect(content.querySelector('.llm-wiki-report-header')?.getAttribute('aria-label')).toBe('Failed');
  });

  it('renders a badge only when one is given', () => {
    const withBadge = host();
    buildReportShell(withBadge, { title: 'T', badge: '12 pages' });
    expect(withBadge.querySelector('.llm-wiki-report-badge')?.textContent).toBe('12 pages');

    const withoutBadge = host();
    buildReportShell(withoutBadge, { title: 'T' });
    expect(withoutBadge.querySelector('.llm-wiki-report-badge')).toBeNull();
  });

  it('stamps the modal class on both elements', () => {
    // Obsidian puts modalEl outside the content pane, so a width rule on the
    // content alone never reaches the frame.
    const modal = host();
    const content = host();
    applyReportModalClass(modal, content);
    expect(modal.classList.contains(REPORT_MODAL_CLASS)).toBe(true);
    expect(content.classList.contains(REPORT_MODAL_CLASS)).toBe(true);
  });
});

describe('report-view — the metrics strip', () => {
  it('renders one labelled cell per statistic', () => {
    const strip = host();
    renderMetrics(strip, [
      { label: 'Created', value: 12 },
      { label: 'Updated', value: 3 },
      { label: 'Failed', value: 0, tone: 'danger' },
    ]);
    const values = Array.from(strip.querySelectorAll('.llm-wiki-metric-value')).map(el => el.textContent);
    const labels = Array.from(strip.querySelectorAll('.llm-wiki-metric-label')).map(el => el.textContent);
    expect(values).toEqual(['12', '3', '0']);
    expect(labels).toEqual(['Created', 'Updated', 'Failed']);
  });

  it('puts the tone on the cell', () => {
    const strip = host();
    renderMetrics(strip, [{ label: 'Failed', value: 1, tone: 'danger' }]);
    expect(strip.querySelector('.llm-wiki-metric-stat')?.className).toContain('is-danger');
  });

  it('renders nothing rather than four empty boxes', () => {
    // An empty grid reads as four failures. `is-empty` also collapses the row,
    // so the header sits against the body with no dead band between them.
    const strip = host();
    renderMetrics(strip, []);
    expect(strip.querySelectorAll('.llm-wiki-metric-stat').length).toBe(0);
    expect(strip.classList.contains('is-empty')).toBe(true);
  });

  it('replaces its content instead of appending on a second call', () => {
    // The modals re-render on refresh; appending would double the row.
    const strip = host();
    renderMetrics(strip, [{ label: 'Created', value: 1 }]);
    renderMetrics(strip, [{ label: 'Created', value: 2 }]);
    expect(strip.querySelectorAll('.llm-wiki-metric-stat').length).toBe(1);
    expect(strip.querySelector('.llm-wiki-metric-value')?.textContent).toBe('2');
  });
});

describe('report-view — sections', () => {
  it('renders a heading, the count, and one row per item', () => {
    const body = host();
    const rendered = renderSection(body, {
      title: 'Created pages',
      items: [{ label: 'Klotho' }, { label: 'FGF23' }],
    });
    expect(rendered).toBe(true);
    const heading = body.querySelector('.llm-wiki-report-section-title');
    expect(heading?.textContent).toBe('Created pages');
    expect(heading?.getAttribute('role')).toBe('heading');
    expect(heading?.getAttribute('aria-level')).toBe('3');
    expect(body.querySelector('.llm-wiki-report-section-count')?.textContent).toBe('2');
    expect(body.querySelectorAll('.llm-wiki-report-item').length).toBe(2);
  });

  it('renders a section that has a note but no rows', () => {
    // The P0 the UI review found: `renderSection` returned early on an empty
    // row list, and the note is drawn twenty lines below that return. So the
    // three note-only sections the ingest report builds — the failure reason,
    // the batch skip count, the image diagnostics — rendered nothing at all,
    // and a failed ingest could not say why it failed.
    const body = host();
    const rendered = renderSection(body, {
      title: 'Error detail',
      tone: 'danger',
      items: [],
      note: 'HTTP 429 from the provider',
    });
    expect(rendered).toBe(true);
    expect(body.querySelector('.llm-wiki-report-section-title')?.textContent).toBe('Error detail');
    expect(body.querySelector('.llm-wiki-report-section-note')?.textContent).toBe('HTTP 429 from the provider');
  });

  it('draws no count badge when the heading already carries the number', () => {
    // Every lint heading ends in its own count — "Pages missing aliases [12]" —
    // so a badge beside it printed the number twice on every lint section. The
    // badged form stays for the ingest report, whose titles carry no count.
    const withCount = host();
    renderSectionHeader(withCount, { title: 'Created', count: 2 });
    expect(withCount.querySelector('.llm-wiki-report-section-count')?.textContent).toBe('2');

    const withoutCount = host();
    renderSectionHeader(withoutCount, { title: 'Pages missing aliases [12]' });
    expect(withoutCount.querySelector('.llm-wiki-report-section-count')).toBeNull();
  });

  it('renders nothing for an empty section', () => {
    // The old layout printed "Orphans" and then showed nothing under it.
    const body = host();
    const rendered = renderSection(body, { title: 'Orphans', items: [] });
    expect(rendered).toBe(false);
    expect(body.children.length).toBe(0);
    expect(body.textContent).toBe('');
  });

  it('makes a row openable only when it has a target and a handler', () => {
    const body = host();
    const opened: string[] = [];
    renderSection(body, {
      title: 'Created',
      items: [
        { label: 'Klotho', target: 'wiki/entities/Klotho.md' },
        { label: 'FGF23' },
      ],
    }, (t) => { opened.push(t); });

    const labels = Array.from(body.querySelectorAll('.llm-wiki-report-item-label'));
    expect(labels[0].tagName).toBe('BUTTON');
    expect(labels[0].className).toContain('is-target');
    expect(labels[1].tagName).toBe('SPAN');
    expect(labels[1].className).not.toContain('is-target');

    (labels[0] as HTMLElement).click();
    expect(opened).toEqual(['wiki/entities/Klotho.md']);
  });

  it('marks a link row, so a theme fill cannot land behind an accent label', () => {
    // Review finding: the row hover fill painted grey under an accent-coloured
    // page name, and green-on-grey fails contrast in both themes. The CSS
    // scopes that fill to rows without `is-link-row`; without this class the
    // fill prints under every label and the defect returns silently.
    const body = host();
    renderSection(body, {
      title: 'Created',
      items: [
        { label: 'Klotho', target: 'wiki/entities/Klotho.md' },
        { label: 'FGF23' },
      ],
    }, () => {});
    const rows = Array.from(body.querySelectorAll('.llm-wiki-report-item'));
    expect(rows[0].className).toContain('is-link-row');
    expect(rows[1].className).not.toContain('is-link-row');
  });

  it('does not mark a row as a link when no handler is supplied', () => {
    // The class has to follow the rendered affordance, not the intent: a row
    // with a target but no handler renders plain text, so it keeps the fill.
    const body = host();
    renderSection(body, {
      title: 'Created',
      items: [{ label: 'Klotho', target: 'wiki/entities/Klotho.md' }],
    });
    expect(body.querySelector('.llm-wiki-report-item')?.className).not.toContain('is-link-row');
  });

  it('does not render a dead button when no handler is supplied', () => {
    // A button that looks clickable and does nothing is worse than plain text.
    const body = host();
    renderSection(body, {
      title: 'Created',
      items: [{ label: 'Klotho', target: 'wiki/entities/Klotho.md' }],
    });
    expect(body.querySelector('.llm-wiki-report-item-label')?.tagName).toBe('SPAN');
  });

  it('monospaces a detail that is a path, and not one that is prose', () => {
    const body = host();
    renderSection(body, {
      title: 'Failed',
      items: [
        { label: 'Atemmasken', detail: 'entities/Atemmasken' },
        { label: 'Klotho', detail: 'type undecided' },
        { label: 'Paper', detail: 'HTTP 500 at https://api.example.com/v1 (3/5)', detailKind: 'prose' },
      ],
    });
    const details = Array.from(body.querySelectorAll('.llm-wiki-report-item-detail'));
    expect(details[0].className).toContain('is-path');
    expect(details[1].className).not.toContain('is-path');
    expect(details[2].className).not.toContain('is-path');
  });

  it('uses the full target path as the tooltip on link rows so parent-only details keep full path on hover', () => {
    const body = host();
    renderSection(body, {
      title: 'Created',
      items: [
        { label: 'Klotho', detail: 'wiki/entities/', detailKind: 'path', target: 'wiki/entities/Klotho.md' },
      ],
    }, () => {});
    const button = body.querySelector('button.llm-wiki-report-item-label');
    const detail = body.querySelector('.llm-wiki-report-item-detail');
    expect(button?.getAttribute('title')).toBe('wiki/entities/Klotho.md');
    expect(detail?.getAttribute('title')).toBe('wiki/entities/Klotho.md');
  });

  it('carries the section tone onto its rows when a row has none of its own', () => {
    const body = host();
    renderSection(body, {
      title: 'Failed',
      tone: 'danger',
      items: [{ label: 'A' }, { label: 'B', tone: 'warning' }],
    });
    const rows = Array.from(body.querySelectorAll('.llm-wiki-report-item'));
    expect(rows[0].className).toContain('is-danger');
    expect(rows[1].className).toContain('is-warning');
  });
});

describe('report-view — empty state and the action area', () => {
  it('renders the empty state as one muted line', () => {
    const body = host();
    renderEmptyState(body, 'No problems found.');
    expect(body.querySelector('.llm-wiki-report-empty')?.textContent).toBe('No problems found.');
  });

  it('wires every action to its own handler', () => {
    const footer = host();
    const first = vi.fn();
    const second = vi.fn();
    renderActions(footer, [
      { actions: [{ label: 'Close', onClick: first }] },
      { actions: [{ label: 'Smart Fix All', onClick: second, primary: true }] },
    ]);
    const buttons = Array.from(footer.querySelectorAll('button'));
    expect(buttons.length).toBe(2);
    buttons[0].click();
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
    buttons[1].click();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('lays every label out to its own content instead of capping it', () => {
    // The label that started this: 290 px wide, delivered clipped at 180 px,
    // then given a tooltip so the clipped words could be recovered by hover.
    // A control that must be hovered to be read is not a control.
    const footer = host();
    const longLabel = '用 LLM 重新打标签（43 个页面）';
    renderActions(footer, [{ actions: [{ label: longLabel, onClick: () => {} }] }]);
    const button = footer.querySelector('button');
    expect(button?.textContent).toBe(longLabel);
    // No cap, no ellipsis class, and no tooltip to compensate for either.
    expect(button?.className).not.toContain('ellipsis');
    expect(button?.hasAttribute('title')).toBe(false);
  });

  it('separates the groups with a title, and drops a group that is empty', () => {
    const footer = host();
    renderActions(footer, [
      { title: 'Preparation', actions: [{ label: 'Retag', onClick: () => {} }] },
      // An all-empty group must vanish: a title over nothing reads as a broken
      // feature, which is the defect the empty-section guard exists for.
      { title: 'Fixes', actions: [] },
      { title: 'All at once', actions: [{ label: 'Smart fix all', onClick: () => {}, primary: true }] },
    ]);
    const groups = Array.from(footer.querySelectorAll('.llm-wiki-report-action-group'));
    expect(groups.length).toBe(2);
    const titles = groups.map(g => g.querySelector('.llm-wiki-report-action-group-title')?.textContent);
    expect(titles).toEqual(['Preparation', 'All at once']);
  });

  it('keeps each group in its own row, in the order given', () => {
    // The order is a decision (duplicates before the links merging them
    // breaks), so a group must not be merged into its neighbour's row.
    const footer = host();
    renderActions(footer, [
      { title: 'A', actions: [{ label: 'one', onClick: () => {} }, { label: 'two', onClick: () => {} }] },
      { title: 'B', actions: [{ label: 'three', onClick: () => {} }] },
    ]);
    const rows = Array.from(footer.querySelectorAll('.llm-wiki-report-action-row'));
    expect(rows.length).toBe(2);
    expect(Array.from(rows[0].querySelectorAll('button')).map(b => b.textContent)).toEqual(['one', 'two']);
    expect(Array.from(rows[1].querySelectorAll('button')).map(b => b.textContent)).toEqual(['three']);
  });

  it('pushes a trailing-edge row to the end, and leaves a titled row at the start', () => {
    // A lone Close reads as one more item in the list of things to do when it
    // is left-aligned under the group titles. At the trailing edge it reads as
    // leaving.
    const footer = host();
    renderActions(footer, [
      { title: 'All at once', actions: [{ label: 'Smart fix all', onClick: () => {} }] },
      { align: 'end', actions: [{ label: 'Close', onClick: () => {} }] },
    ]);
    const rows = Array.from(footer.querySelectorAll('.llm-wiki-report-action-row'));
    expect(rows[0].classList.contains('is-align-end')).toBe(false);
    expect(rows[1].classList.contains('is-align-end')).toBe(true);
  });

  it('prefixes the icon from the render layer, so a translation cannot lose it', () => {
    // Two of eleven labels used to carry an emoji because the emoji was typed
    // into the i18n string; the other nine never had one. The icon is now part
    // of the action, not part of the message.
    const footer = host();
    renderActions(footer, [{ actions: [{ label: 'Retag 43 pages', icon: '🏷️', onClick: () => {} }] }]);
    expect(footer.querySelector('button')?.textContent).toBe('🏷️ Retag 43 pages');
  });

  it('sets a label as text, never as markup', () => {
    const footer = host();
    renderActions(footer, [{ actions: [{ label: '<img src=x onerror=alert(1)>', onClick: () => {} }] }]);
    expect(footer.querySelector('img')).toBeNull();
    expect(footer.querySelector('button')?.textContent).toBe('<img src=x onerror=alert(1)>');
  });

  it('marks the primary and the destructive action, and neither on a plain one', () => {
    const footer = host();
    renderActions(footer, [{
      actions: [
        { label: 'Smart fix all', onClick: () => {}, primary: true },
        { label: 'Delete empty stubs', onClick: () => {}, destructive: true },
        { label: 'Close', onClick: () => {} },
      ],
    }]);
    const buttons = Array.from(footer.querySelectorAll('button'));
    expect(buttons[0].className).toContain('mod-cta');
    expect(buttons[1].className).toContain('mod-warning');
    expect(buttons[2].className).not.toContain('mod-cta');
    expect(buttons[2].className).not.toContain('mod-warning');
  });
});

describe('report-view — the overview strip', () => {
  it('makes a card with an anchor a button carrying that anchor', () => {
    // A card that jumps is a control: Tab has to reach it and Enter fires it.
    const metrics = host();
    renderMetrics(metrics, [
      { label: 'Dead links', value: 41, tone: 'danger', anchor: 'deadLinks' },
      { label: 'Created', value: 12 },
    ]);
    const nav = metrics.querySelector('[data-anchor="deadLinks"]');
    expect(nav?.tagName).toBe('BUTTON');
    expect(nav?.classList.contains('is-nav')).toBe(true);
    expect(nav?.classList.contains('is-danger')).toBe(true);
    // A card with nowhere to go is not a button.
    const plain = metrics.querySelectorAll('.llm-wiki-metric-stat')[1];
    expect(plain.tagName).toBe('DIV');
  });

  it('scrolls the body to the band the card counts', () => {
    const body = host();
    renderSectionHeader(body, { title: 'Dead links [41]', id: 'deadLinks' });
    renderSectionHeader(body, { title: 'Empty pages [3]', id: 'emptyPages' });
    // jsdom ignores writes to `scrollTop` — there is no layout box — so the
    // assignment is captured instead of read back. Asserting the read value
    // here would pass at 0 for a function that never scrolled.
    const target = body.querySelector('[data-section="emptyPages"]') as HTMLElement;
    Object.defineProperty(target, 'offsetTop', { value: 240, configurable: true });
    let written = -1;
    Object.defineProperty(body, 'scrollTop', {
      set: (v: number) => { written = v; },
      get: () => written,
      configurable: true,
    });
    expect(scrollBodyTo(body, 'emptyPages')).toBe(true);
    expect(written).toBe(240);
  });

  it('reports that it did not scroll when the band is not there', () => {
    const body = host();
    let written = false;
    Object.defineProperty(body, 'scrollTop', {
      set: () => { written = true; },
      get: () => 0,
      configurable: true,
    });
    expect(scrollBodyTo(body, 'nope')).toBe(false);
    expect(written).toBe(false);
  });
});

describe('report-view — a section that carries its own action', () => {
  it('renders the action inside the band, under the note it acts on', () => {
    const body = host();
    const onActivate = vi.fn();
    renderSection(body, {
      title: 'Why it failed',
      tone: 'danger',
      items: [],
      note: 'HTTP 429',
      action: { label: 'Copy the reason', onActivate },
    });
    const button = body.querySelector('.llm-wiki-report-section-action');
    expect(button?.textContent).toBe('Copy the reason');
    (button as HTMLButtonElement).click();
    expect(onActivate).toHaveBeenCalledTimes(1);
    expect(onActivate).toHaveBeenCalledWith(button);
    // Under the note, not above it: the button acts on the sentence.
    const wrap = body.querySelector('.llm-wiki-report-section') as HTMLElement;
    const order = Array.from(wrap.children).map(el => el.className.split(' ')[0]);
    expect(order).toEqual([
      'llm-wiki-report-section-head',
      'llm-wiki-report-items',
      'llm-wiki-report-section-note',
      'llm-wiki-report-section-action',
    ]);
  });

  it('adds no button when the section has no action', () => {
    const body = host();
    renderSection(body, { title: 'Created', items: [{ label: 'Klotho' }] });
    expect(body.querySelector('.llm-wiki-report-section-action')).toBeNull();
  });
});

describe('report-view — collapsing a long list', () => {
  const items = Array.from({ length: 25 }, (_, i) => ({ label: `page-${i}` }));

  it('hides the rows past the threshold and says how many', () => {
    const body = host();
    renderSection(body, { title: 'Created', items }, undefined, {
      initial: 20,
      moreLabel: n => `${n} more`,
    });
    const rows = Array.from(body.querySelectorAll('.llm-wiki-report-item'));
    expect(rows.length).toBe(25);
    expect(rows.filter(r => r.classList.contains('is-collapsed')).length).toBe(5);
    const toggle = body.querySelector('.llm-wiki-report-more');
    expect(toggle?.textContent).toBe('5 more');
    expect(toggle?.getAttribute('aria-expanded')).toBe('false');
  });

  it('reveals every row and removes the toggle', () => {
    const body = host();
    renderSection(body, { title: 'Created', items }, undefined, {
      initial: 20,
      moreLabel: n => `${n} more`,
    });
    (body.querySelector('.llm-wiki-report-more') as HTMLButtonElement).click();
    const rows = Array.from(body.querySelectorAll('.llm-wiki-report-item'));
    expect(rows.every(r => !r.classList.contains('is-collapsed'))).toBe(true);
    expect(body.querySelector('.llm-wiki-report-more')).toBeNull();
  });

  it('adds no toggle to a list that fits', () => {
    const body = host();
    renderSection(body, { title: 'Created', items: items.slice(0, 3) }, undefined, {
      initial: 20,
      moreLabel: n => `${n} more`,
    });
    expect(body.querySelector('.llm-wiki-report-more')).toBeNull();
    expect(body.querySelectorAll('.is-collapsed').length).toBe(0);
  });
});
