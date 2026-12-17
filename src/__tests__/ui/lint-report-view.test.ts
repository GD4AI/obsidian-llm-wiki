// Issue #1058 D1 — the lint modal's judgement, tested as data.
//
// The modal itself imports Obsidian's `Modal` and cannot be constructed by the
// runner, so the three decisions that could go wrong live in
// `lint-report-view.ts` and are tested here: what the header claims, what is
// left of a section's markdown after the shell draws the heading, and whether
// the report is a bare "nothing found".

import { describe, it, expect } from 'vitest';
import {
  buildLintMetrics,
  computeTotalFixable,
  lintStatus,
  orderSectionsForDisplay,
  sectionBodyMarkdown,
  isSingleEmptyState,
  quoteTargetForLink,
} from '../../ui/modals/lint-report-view';
import { TEXTS } from '../../texts';
import type { LintReportModel, LintReportSection, LintSectionId } from '../../wiki/lint/report-builder';
import type { LintCounts } from '../../ui/modals/types';

function counts(over: Partial<LintCounts> = {}): LintCounts {
  return {
    deadLinks: 0,
    emptyPages: 0,
    pollutedPages: 0,
    orphans: 0,
    duplicates: 0,
    pagesMissingAliases: 0,
    tagViolations: 0,
    ungroundedQuotes: 0,
    ...over,
  };
}

function section(over: Partial<LintReportSection> = {}): LintReportSection {
  return {
    id: 'duplicates',
    heading: 'Duplicates (2)',
    count: 2,
    tone: 'danger',
    markdown: '## Duplicates (2)\n\n- a\n- b\n\n',
    ...over,
  };
}

describe('lint modal — the header status', () => {
  it('is success when every count is zero', () => {
    expect(lintStatus(counts())).toBe('success');
  });

  it('is partial when anything was found', () => {
    expect(lintStatus(counts({ deadLinks: 17 }))).toBe('partial');
  });

  it('is never failure: a run that found problems still ran', () => {
    // `failure` stays reserved for a run that could not complete, and the modal
    // is not opened in that case at all.
    const everything = lintStatus(counts({
      deadLinks: 9, emptyPages: 9, pollutedPages: 9, orphans: 9,
      duplicates: 9, pagesMissingAliases: 9, tagViolations: 9, ungroundedQuotes: 9,
    }));
    expect(everything).toBe('partial');
  });
});

describe('lint modal — the section body', () => {
  it('removes exactly the heading the shell draws', () => {
    expect(sectionBodyMarkdown(section())).toBe('- a\n- b\n\n');
  });

  it('keeps the rest of the markdown byte for byte', () => {
    const md = '## H (1)\n\n- row with `code` and [[a link]]\n\n- second para\n\n';
    const body = sectionBodyMarkdown(section({ heading: 'H (1)', markdown: md }));
    expect(body).toBe('- row with `code` and [[a link]]\n\n- second para\n\n');
  });

  it('leaves a prose part untouched, because it has no heading to remove', () => {
    const prose = section({ id: 'noIssues', heading: null, count: 0, markdown: 'No issues.\n\n' });
    expect(sectionBodyMarkdown(prose)).toBe('No issues.\n\n');
  });

  it('does not guess when the heading does not match the markdown', () => {
    // A mismatch means the model and the string disagree. Slicing anyway would
    // silently eat the first finding; leaving it alone keeps the text readable
    // and lets the format fixtures be the thing that fails.
    const odd = section({ heading: 'Different heading', markdown: '## Duplicates (2)\n\n- a\n' });
    expect(sectionBodyMarkdown(odd)).toBe('## Duplicates (2)\n\n- a\n');
  });

  it('is idempotent for a section whose body is empty', () => {
    const empty = section({ heading: 'H', markdown: '## H\n\n' });
    expect(sectionBodyMarkdown(empty)).toBe('');
  });
});

describe('lint modal — the empty state', () => {
  it('treats a lone no-issues part as the empty state', () => {
    const model: LintReportModel = {
      title: 'Report',
      summary: 'nothing',
      lead: '',
      sections: [section({ id: 'noIssues', heading: null, count: 0, markdown: 'No issues found.\n\n' })],
      contradictionsMarkdown: '',
    };
    expect(isSingleEmptyState(model)).toBe(true);
  });

  it('does not treat a real report as empty', () => {
    const model: LintReportModel = {
      title: 'Report',
      summary: 'two duplicates',
      lead: '',
      sections: [section()],
      contradictionsMarkdown: '',
    };
    expect(isSingleEmptyState(model)).toBe(false);
  });

  it('is not fooled by a no-issues part next to real findings', () => {
    // Cannot happen from the builder, but a renderer that keyed on the id alone
    // would swallow the findings if it ever did.
    const model: LintReportModel = {
      title: 'Report',
      summary: 'x',
      lead: '',
      sections: [
        section({ id: 'noIssues', heading: null, count: 0, markdown: 'No issues.\n\n' }),
        section(),
      ],
      contradictionsMarkdown: '',
    };
    expect(isSingleEmptyState(model)).toBe(false);
  });
});

describe('lint report — the overview strip', () => {
  // Real English strings, so a wrong wiring fails on a sentence rather than on
  // a key name — the same reason `ingest-report-view.test.ts` does it this way.
  const texts = TEXTS.en;
  const allCounts = {
    deadLinks: 41, duplicates: 3, orphans: 7, emptyPages: 2,
    pagesMissingAliases: 12, pollutedPages: 1, tagViolations: 5, ungroundedQuotes: 4,
  };

  it('shows every count, in the order the fixes should run', () => {
    // All eight appear, zero included: a card that vanishes at zero reshapes
    // the strip after every run, and "duplicates 0" is a finding — the run
    // looked and found none.
    const metrics = buildLintMetrics(allCounts, texts);
    expect(metrics.length).toBe(8);
    expect(metrics.map(m => m.value)).toEqual([41, 3, 1, 2, 7, 4, 5, 12]);
    expect(metrics[0].label).toBe('Dead links');
  });

  it('gives every card the anchor of the band it counts', () => {
    // Without an anchor the strip is decoration: it states a number and then
    // makes the reader hunt for the band that explains it.
    const metrics = buildLintMetrics(allCounts, texts);
    expect(metrics.map(m => m.anchor)).toEqual([
      'deadLinks', 'duplicates', 'pollutedPages', 'emptyPages',
      'orphans', 'ungroundedQuotes', 'tagViolations', 'aliases',
    ]);
  });

  it('tones each card the way its own band is toned', () => {
    // A card claiming danger over a warning band is one report disagreeing
    // with itself.
    const byAnchor = new Map(buildLintMetrics(allCounts, texts).map(m => [m.anchor, m.tone]));
    expect(byAnchor.get('deadLinks')).toBe('danger');
    expect(byAnchor.get('pollutedPages')).toBe('danger');
    expect(byAnchor.get('aliases')).toBe('neutral');
    expect(byAnchor.get('orphans')).toBe('warning');
  });

  it('keeps a zero visible, neutral, and non-interactive instead of red/clickable', () => {
    const empty = { ...allCounts, duplicates: 0, orphans: 0 };
    const metrics = buildLintMetrics(empty, texts);
    const duplicates = metrics.find(m => m.label === texts.lintMetricDuplicates);
    const orphans = metrics.find(m => m.label === texts.lintMetricOrphans);
    expect(duplicates?.value).toBe(0);
    expect(duplicates?.tone).toBe('neutral');
    expect(duplicates?.anchor).toBeUndefined();
    expect(orphans?.value).toBe(0);
    expect(orphans?.tone).toBe('neutral');
    expect(orphans?.anchor).toBeUndefined();
  });

  it('includes pollutedPages in computeTotalFixable so Smart Fix All matches controller', () => {
    expect(computeTotalFixable(counts({ pollutedPages: 3 }))).toBe(3);
    expect(computeTotalFixable(allCounts)).toBe(41 + 3 + 1 + 2 + 7 + 12);
  });
});

describe('lint report — screen order versus log order', () => {
  // The id union, not `string`: `orderSectionsForDisplay` is typed against the
  // real ids, and widening here would let a test pass with a section id the
  // report cannot produce.
  const section = (id: LintSectionId, tone: LintReportSection['tone']): LintReportSection => ({
    id, heading: id, count: 1, tone, markdown: `## ${id}\n\nrow\n`,
  });

  it('moves the sections that break something to the top', () => {
    // The model's order is scanner order and it is the log format. The screen
    // is a different question: a reader opens the modal to find what is broken,
    // and "missing aliases" is not the answer even though its scanner runs
    // first.
    const ordered = orderSectionsForDisplay([
      section('aliases', 'neutral'),
      section('deadLinks', 'danger'),
      section('orphans', 'warning'),
    ]);
    expect(ordered.map(s => s.id)).toEqual(['deadLinks', 'orphans', 'aliases']);
  });

  it('keeps the generator order inside one severity band', () => {
    // That order is a claim about causality — duplicates before the links that
    // merging them breaks — so the sort must not disturb it.
    const ordered = orderSectionsForDisplay([
      section('duplicates', 'danger'),
      section('deadLinks', 'danger'),
      section('pollutedPages', 'danger'),
    ]);
    expect(ordered.map(s => s.id)).toEqual(['duplicates', 'deadLinks', 'pollutedPages']);
  });

  it('leaves the model it was given untouched', () => {
    // The serializer reads the same array. Sorting it in place would change
    // `log.md` while appearing to change only the modal.
    const input = [section('aliases', 'neutral'), section('deadLinks', 'danger')];
    orderSectionsForDisplay(input);
    expect(input.map(s => s.id)).toEqual(['aliases', 'deadLinks']);
  });

  it('puts the clean-run line last, not first', () => {
    // `success` outranks `neutral` in reading order: a report that has findings
    // and also says "no problems" puts the summary line at the bottom.
    const ordered = orderSectionsForDisplay([section('noIssues', 'success'), section('orphans', 'warning')]);
    expect(ordered.map(s => s.id)).toEqual(['orphans', 'noIssues']);
  });
});

/**
 * Issue #1058 item 9 — which row a click inside a section belongs to.
 *
 * The rows are markdown, so the handler learns what was clicked from the anchor's
 * own text. These cases pin the three ways that can go wrong: a click on a link
 * that is not a row target, a path the report trimmed, and a section with no
 * targets at all.
 */
describe('quoteTargetForLink', () => {
  const sections: LintReportSection[] = [
    {
      id: 'ungroundedQuotes',
      heading: 'Ungrounded quotes (2)',
      count: 2,
      tone: 'warning',
      markdown: '',
      rowTargets: [
        { pagePath: 'wiki/entities/Klotho.md', quote: 'the quote from Klotho' },
        { pagePath: 'wiki/concepts/Aging.md', quote: 'the quote from Aging' },
      ],
    },
    { id: 'orphans', heading: 'Orphan pages (1)', count: 1, tone: 'warning', markdown: '' },
  ];

  it('finds the row whose page the link names, in the form the report prints', () => {
    // The row prints `rel(pagePath)`, so the anchor text has no wiki prefix.
    expect(quoteTargetForLink(sections, 'ungroundedQuotes', 'entities/Klotho.md')).toEqual({
      pagePath: 'wiki/entities/Klotho.md',
      quote: 'the quote from Klotho',
    });
  });

  it('finds it when the anchor carries the full vault path', () => {
    expect(quoteTargetForLink(sections, 'ungroundedQuotes', 'wiki/entities/Klotho.md')?.quote)
      .toBe('the quote from Klotho');
  });

  it('returns null for a link that is not a row target', () => {
    // A row may also link its source; that click should follow the link.
    expect(quoteTargetForLink(sections, 'ungroundedQuotes', 'notes/klotho-source.md')).toBeNull();
  });

  it('returns null for a section that carries no targets', () => {
    expect(quoteTargetForLink(sections, 'orphans', 'entities/Orphan.md')).toBeNull();
  });

  it('returns null for a section id the report does not have', () => {
    expect(quoteTargetForLink(sections, 'emptyPages', 'entities/Klotho.md')).toBeNull();
  });

  it('returns null for empty link text', () => {
    expect(quoteTargetForLink(sections, 'ungroundedQuotes', '   ')).toBeNull();
  });
});
