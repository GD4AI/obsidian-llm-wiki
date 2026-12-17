// The lint report modal's decisions, as data.
//
// Same reason as `ingest-report-view.ts`: the modal imports Obsidian's `Modal`,
// which the runner cannot instantiate, so anything worth testing has to live
// outside it. These three functions are the whole of the lint modal's judgement:
// what the header claims, what survives of a section's markdown once the shell
// draws the heading, and whether the report is a single empty state.

import type { LintReportModel, LintReportSection, LintRowTarget } from '../../wiki/lint/report-builder';
import type { LintCounts } from './types';
import type { MetricStat, ReportStatus } from './report-view';
import type { TEXTS } from '../../texts';

type Texts = (typeof TEXTS)[keyof typeof TEXTS];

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
/**
 * Severity order for the screen: what costs the reader most comes first.
 *
 * The report's own order is scanner order, and that order is the log format —
 * `log.md` entries are compared across releases, so the model must keep it. The
 * screen is a different question: a reader opens the modal to find out what is
 * broken, and "pages missing aliases" is not the answer to that question even
 * though the aliases scanner happens to run first.
 *
 * So the split the maintainer chose: the model keeps scanner order for the
 * serializer, and the modal sorts a copy for display.
 */
// `success` and `neutral` share a rank on purpose: `success` is only ever the
// lone "no problems found" line, so its position relative to a housekeeping
// section cannot be observed. Separating them would create a distinction no
// test could defend, and the first version of this table did exactly that — a
// mutation that swapped the two survived, because nothing could see it.
const TONE_RANK: Record<string, number> = { danger: 0, warning: 1, neutral: 2, success: 2 };

export function orderSectionsForDisplay(sections: readonly LintReportSection[]): LintReportSection[] {
  // `sort` is stable in every engine this plugin runs on, so sections of one
  // severity keep the generator's order — and that order is a claim about
  // causality (duplicates before the links merging them breaks), which a second
  // sort key would destroy.
  return [...sections].sort((a, b) => (TONE_RANK[a.tone] ?? TONE_RANK.neutral)
    - (TONE_RANK[b.tone] ?? TONE_RANK.neutral));
}

export function isSingleEmptyState(model: LintReportModel): boolean {
  return model.sections.length === 1 && model.sections[0].id === 'noIssues';
}

/**
 * The eight counts as the cards of the overview strip, in the order the fixes
 * should run rather than the order the report prints them.
 *
 * Every card carries an `anchor`, so a click scrolls to the band that holds the
 * findings. The tone matches that band's tone, because a card claiming danger
 * and a band claiming warning would be one report disagreeing with itself.
 *
 * All eight appear even at zero. A card that vanishes at zero reshapes the
 * strip after every run, and "duplicates 0" is a finding: the run looked.
 */
export function buildLintMetrics(counts: LintCounts, t: Texts): MetricStat[] {
  const card = (
    label: string,
    value: number,
    activeTone: 'danger' | 'warning' | 'neutral',
    anchor: string,
  ): MetricStat => (value > 0
    ? { label, value, tone: activeTone, anchor }
    : { label, value, tone: 'neutral' });

  return [
    card(t.lintMetricDeadLinks, counts.deadLinks, 'danger', 'deadLinks'),
    card(t.lintMetricDuplicates, counts.duplicates, 'danger', 'duplicates'),
    card(t.lintMetricPolluted, counts.pollutedPages, 'danger', 'pollutedPages'),
    card(t.lintMetricEmptyPages, counts.emptyPages, 'warning', 'emptyPages'),
    card(t.lintMetricOrphans, counts.orphans, 'warning', 'orphans'),
    card(t.lintMetricQuotes, counts.ungroundedQuotes, 'warning', 'ungroundedQuotes'),
    card(t.lintMetricTags, counts.tagViolations, 'neutral', 'tagViolations'),
    card(t.lintMetricAliases, counts.pagesMissingAliases, 'neutral', 'aliases'),
  ];
}

/** Total fixable count shown on Smart Fix All — matches `controller.ts` (#1155). */
export function computeTotalFixable(counts: LintCounts): number {
  return counts.deadLinks
    + counts.emptyPages
    + counts.orphans
    + counts.duplicates
    + counts.pagesMissingAliases
    + counts.pollutedPages;
}

/**
 * Which navigation target a clicked link inside a section belongs to.
 *
 * The rows are markdown, and markdown cannot carry a data attribute, so the
 * click handler has to work out what was clicked from the anchor's own text.
 * The report already prints the page path inside `[[…]]`, so the link text IS
 * the identifier — no index, no escaping rules of its own, and no second copy of
 * the path that could drift from the one on screen.
 *
 * Returns the row target whose `pagePath` the anchor text names, or `null` when
 * the click was on some other link (a source link inside the row, a link the
 * user wrote into a page title, a link in a section that has no targets at all).
 * `null` means "let Obsidian do what it would have done".
 */
export function quoteTargetForLink(
  sections: readonly LintReportSection[],
  sectionId: string,
  linkText: string,
): LintRowTarget | null {
  const section = sections.find(candidate => candidate.id === sectionId);
  const targets = section?.rowTargets;
  if (targets === undefined) return null;
  const wanted = linkText.trim();
  if (wanted.length === 0) return null;
  for (const target of targets) {
    if (target === null) continue;
    // The row prints `rel(pagePath)`, so the anchor text is the path without the
    // wiki folder prefix. Match on either form: the report's own trimming is the
    // common case, and the full path covers a renderer that kept it.
    if (target.pagePath === wanted || target.pagePath.endsWith(`/${wanted}`) || relPath(target.pagePath) === wanted) {
      return target;
    }
  }
  return null;
}

/** `a/b/c.md` → `b/c.md`: the same trimming the report rows apply. */
function relPath(path: string): string {
  const slash = path.indexOf('/');
  return slash < 0 ? path : path.slice(slash + 1);
}
