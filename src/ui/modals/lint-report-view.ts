// The lint report modal's decisions, as data.
//
// Same reason as `ingest-report-view.ts`: the modal imports Obsidian's `Modal`,
// which the runner cannot instantiate, so anything worth testing has to live
// outside it. These three functions are the whole of the lint modal's judgement:
// what the header claims, what survives of a section's markdown once the shell
// draws the heading, and whether the report is a single empty state.

import type { LintReportModel, LintReportSection } from '../../wiki/lint/report-builder';
import type { LintCounts } from './types';
import type { ReportStatus } from './report-view';

/**
 * Clean is success; anything else is partial, and duplicates alone say "partial".
 *
 * `partial` rather than `failure` on purpose: a lint run that found seventeen
 * dead links did its job. `failure` stays reserved for a run that could not
 * complete, which this modal is never opened for.
 */
export function lintStatus(counts: LintCounts): ReportStatus {
  const total = (Object.values(counts) as number[]).reduce((sum, n) => sum + n, 0);
  return total === 0 ? 'success' : 'partial';
}

/**
 * What is left of a section's markdown after the shell draws its heading.
 *
 * The section's markdown still begins with `## heading`, because that string is
 * the log format and the log must not change. The modal draws the heading as DOM
 * — so the marker would otherwise print twice. Only the exact heading line is
 * removed; a section whose markdown does not start with its own heading means
 * the model and the string disagree, and the format fixtures forbid that, so the
 * fallback leaves the markdown untouched rather than guessing.
 */
export function sectionBodyMarkdown(section: LintReportSection): string {
  if (section.heading === null) return section.markdown;
  const headingLine = `## ${section.heading}\n\n`;
  return section.markdown.startsWith(headingLine)
    ? section.markdown.slice(headingLine.length)
    : section.markdown;
}

/**
 * True when the only thing the report has to say is "nothing found".
 *
 * The empty state is a centred line, not a section with a heading over blank
 * space — that shape is the defect the old layout had for every empty section.
 */
export function isSingleEmptyState(model: LintReportModel): boolean {
  return model.sections.length === 1 && model.sections[0].id === 'noIssues';
}
