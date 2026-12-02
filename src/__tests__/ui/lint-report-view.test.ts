// Issue #1058 D1 — the lint modal's judgement, tested as data.
//
// The modal itself imports Obsidian's `Modal` and cannot be constructed by the
// runner, so the three decisions that could go wrong live in
// `lint-report-view.ts` and are tested here: what the header claims, what is
// left of a section's markdown after the shell draws the heading, and whether
// the report is a bare "nothing found".

import { describe, it, expect } from 'vitest';
import {
  lintStatus,
  sectionBodyMarkdown,
  isSingleEmptyState,
} from '../../ui/modals/lint-report-view';
import type { LintReportModel, LintReportSection } from '../../wiki/lint/report-builder';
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
