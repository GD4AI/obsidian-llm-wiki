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
    expect(body.querySelector('.llm-wiki-report-section-title')?.textContent).toBe('Created pages');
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
      ],
    });
    const details = Array.from(body.querySelectorAll('.llm-wiki-report-item-detail'));
    expect(details[0].className).toContain('is-path');
    expect(details[1].className).not.toContain('is-path');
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

describe('report-view — empty state and footer', () => {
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
      { label: 'Close', onClick: first },
      { label: 'Smart Fix All', onClick: second, primary: true },
    ]);
    const buttons = Array.from(footer.querySelectorAll('button'));
    expect(buttons.length).toBe(2);
    buttons[0].click();
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
    buttons[1].click();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('marks the primary action with mod-cta and ellipsises long labels', () => {
    const footer = host();
    renderActions(footer, [
      { label: 'Smart Fix All', onClick: () => {}, primary: true },
      { label: 'Close', onClick: () => {} },
    ]);
    const buttons = Array.from(footer.querySelectorAll('button'));
    expect(buttons[0].className).toContain('mod-cta');
    expect(buttons[1].className).not.toContain('mod-cta');
    // Every action carries the ellipsis class; the CSS caps it at 180 px.
    expect(buttons.every(b => b.className.includes('llm-wiki-btn-ellipsis'))).toBe(true);
  });

  it('gives a long label a tooltip, because the ellipsis hides its meaning', () => {
    const footer = host();
    const longLabel = '为整个 wiki 智能修复全部问题并重新扫描';
    renderActions(footer, [{ label: longLabel, onClick: () => {} }]);
    expect(footer.querySelector('button')?.getAttribute('title')).toBe(longLabel);
  });

  it('counts a CJK glyph as two Latin advances, so the threshold lands where the CSS clips', () => {
    // The first version compared `label.length`. Twelve Chinese characters are
    // 12 by that count and 24 by rendered width — the same width as the 24
    // Latin characters the threshold was picked for — so the label ran past the
    // 180 px cap with no tooltip to recover the clipped text.
    // Built by `repeat` so the glyph count is exact rather than hand-counted.
    const twelveCjk = '智'.repeat(12);
    const thirteenCjk = '智'.repeat(13);
    const latinAtThreshold = 'S'.repeat(24);
    const footer = host();
    renderActions(footer, [
      { label: twelveCjk, onClick: () => {} },
      { label: thirteenCjk, onClick: () => {} },
      { label: latinAtThreshold, onClick: () => {} },
    ]);
    const buttons = Array.from(footer.querySelectorAll('button'));
    expect(twelveCjk.length).toBeLessThan(latinAtThreshold.length);
    // At the threshold: no tooltip. One glyph over: tooltip. The two labels
    // that differ by a single glyph sit on opposite sides of one decision.
    expect(buttons[0].hasAttribute('title')).toBe(false);
    expect(buttons[1].getAttribute('title')).toBe(thirteenCjk);
    expect(buttons[2].hasAttribute('title')).toBe(false);
  });

  it('leaves a short label without a redundant tooltip', () => {
    const footer = host();
    renderActions(footer, [{ label: 'Close', onClick: () => {} }]);
    expect(footer.querySelector('button')?.hasAttribute('title')).toBe(false);
  });

  it('prefers an explicit title over the derived one', () => {
    const footer = host();
    renderActions(footer, [{
      label: '为整个 wiki 智能修复全部问题并重新扫描',
      title: 'Smart fix all',
      onClick: () => {},
    }]);
    expect(footer.querySelector('button')?.getAttribute('title')).toBe('Smart fix all');
  });
});
