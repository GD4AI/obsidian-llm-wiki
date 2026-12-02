// The lint report's serialized output is a durable format.
//
// `log.md` keeps every lint report across upgrades and users read them later, so
// restructuring the builder into a model plus a serializer (Issue #1058 D1) was
// only allowed to change the shape the modal reads, never the string the log
// gets.
//
// This file is that guarantee, in two layers:
//
//   1. Fixtures below describe reports that exercise every section, including
//      the two source-drift kinds, the crystallized hubs, the hub-density
//      verdicts and the contradiction block.
//   2. `SERIALIZED` holds the exact string the pre-refactor builder produced for
//      each one. It was recorded by running the old implementation and the new
//      one side by side and asserting they matched, then deleting the old
//      implementation and keeping its output here.
//
// So a future edit that changes one character of the log format fails here
// without anyone having to notice it in review.

import { describe, it, expect } from 'vitest';
import { buildLintReport, buildLintReportModel, renderLintMarkdown } from '../../../wiki/lint/report-builder';
import type { ReportInput } from '../../../wiki/lint/report-builder';
import { DEFAULT_SETTINGS } from '../../../types';
import {
  SERIALIZED,
  reportInput as input,
  FULL_FINDINGS as FULL,
  ALIASES_FINDINGS as ALIASES,
  GERMAN_DUPLICATES as GERMAN,
} from '../../__support__/lint-report-fixtures';

describe('lint report — the log format is byte-identical to the pre-refactor output', () => {
  it('matches the recorded output for a report with no findings', () => {
    expect(buildLintReport(input())).toBe(SERIALIZED.noFindings);
  });

  it('matches the recorded output for a report with every finding kind', () => {
    expect(buildLintReport(input(FULL))).toBe(SERIALIZED.everything);
  });

  it('matches the recorded output for a report that leads with missing aliases', () => {
    expect(buildLintReport(input(ALIASES))).toBe(SERIALIZED.aliasesLead);
  });

  it('matches the recorded output for a report built in a non-English locale', () => {
    // The section headings come from the locale, so a serializer that hard-coded
    // an English separator would pass in `en` and corrupt every other language.
    expect(buildLintReport(GERMAN)).toBe(SERIALIZED.germanDuplicates);
  });
});

describe('lint report — the model and the serializer cannot disagree', () => {
  it('is the serializer over the model, not a second renderer', () => {
    for (const over of [{}, FULL, ALIASES]) {
      const i = input(over);
      expect(buildLintReport(i)).toBe(renderLintMarkdown(buildLintReportModel(i)));
    }
  });

  it('carries each section’s heading and count separately from its markdown', () => {
    // The modal draws its own heading, so it must not also render the markdown
    // heading. That is only possible if the model exposes the text apart from
    // the string.
    const model = buildLintReportModel(input(FULL));
    const duplicates = model.sections.find(s => s.id === 'duplicates');
    expect(duplicates?.count).toBe(2);
    expect(duplicates?.heading).not.toBeNull();
    expect(duplicates?.markdown.startsWith(`## ${duplicates?.heading}\n\n`)).toBe(true);
  });

  it('keeps the report order for the two source-drift kinds', () => {
    const model = buildLintReportModel(input(FULL));
    const ids = model.sections.map(s => s.id);
    expect(ids.indexOf('sourceDrift')).toBeLessThan(ids.indexOf('sourceDriftLinksOnly'));
  });

  it('never carries an empty section', () => {
    // Dropping the `push` guard is **not** a format regression — an empty
    // markdown contribution joins to nothing, so the log stays identical. It
    // is a model regression: the modal draws its own heading per section, so an
    // empty one renders as a heading over blank space, which is the defect the
    // old layout had. That is why this assertion lives here and not in the
    // byte-comparison block.
    const model = buildLintReportModel(input(FULL));
    expect(model.sections.every(s => s.markdown.length > 0)).toBe(true);
    expect(new Set(model.sections.map(s => s.id)).size).toBe(model.sections.length);
  });

  it('marks the no-issues line as prose with no heading', () => {
    const model = buildLintReportModel(input());
    expect(model.sections.length).toBe(1);
    expect(model.sections[0]).toMatchObject({ id: 'noIssues', heading: null, count: 0, tone: 'success' });
  });

  it('carries severity per section so a renderer needs no lookup table', () => {
    const model = buildLintReportModel(input(FULL));
    const tone = (id: string) => model.sections.find(s => s.id === id)?.tone;
    expect(tone('duplicates')).toBe('danger');
    expect(tone('deadLinks')).toBe('danger');
    expect(tone('pollutedPages')).toBe('danger');
    expect(tone('orphans')).toBe('warning');
    expect(tone('aliases')).toBe('neutral');
    expect(tone('sourcesNormalized')).toBe('neutral');
  });

  it('spreads the tones over what a reader must act on, not one value everywhere', () => {
    // The first version assigned `warning` to twelve of thirteen sections. A
    // bar that is always the same colour carries no information, and the
    // reader learns to stop looking at it — which is why the modal read as a
    // flat list despite having a severity channel.
    const model = buildLintReportModel(input(FULL));
    const tones = model.sections.map(s => s.tone);
    const count = (tone: string) => tones.filter(t => t === tone).length;
    expect(count('danger')).toBeGreaterThanOrEqual(2);
    expect(count('warning')).toBeGreaterThanOrEqual(1);
    expect(count('neutral')).toBeGreaterThanOrEqual(1);
    // No single tone may hold the majority of the bands.
    for (const tone of ['danger', 'warning', 'neutral']) {
      expect(count(tone)).toBeLessThan(Math.ceil(tones.length / 2) + 1);
    }
  });
});
