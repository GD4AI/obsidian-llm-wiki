import { RETIREMENT_HUB_TOP_N } from '../../constants';
import { TEXTS } from '../../texts';
import { LLMWikiSettings } from '../../types';
import {
  ProgrammaticFindings, DuplicateResult
} from './types';
import type { HubLinkDensityIssue } from './scanners';

export interface ReportInput {
  settings: LLMWikiSettings;
  findings: ProgrammaticFindings;
  duplicates: DuplicateResult[];
  contradictionsReport: string;
  elapsedSeconds: number;
  totalPages: number;
}

/** Stable identifier per report part, so a renderer can key on it. */
export type LintSectionId =
  | 'aliases'
  | 'duplicates'
  | 'deadLinks'
  | 'ungroundedQuotes'
  | 'emptyPages'
  | 'tagViolations'
  | 'pollutedPages'
  | 'sourcesNormalized'
  | 'orphans'
  | 'hubLinkDensity'
  | 'sourceDrift'
  | 'sourceDriftLinksOnly'
  | 'contradictionMarkers'
  | 'crystallizedHubs'
  | 'noIssues';

/**
 * Severity of one report part. Mirrors the report modal's tone names so the
 * stylesheet needs one vocabulary, not two.
 */
export type LintSectionTone = 'neutral' | 'success' | 'warning' | 'danger';

/** One part of the report: a findings group, or a prose line. */
/**
 * One navigable thing behind a row, so a renderer can jump to it.
 *
 * Rows are markdown, and markdown cannot carry a data attribute. A row that
 * wants a click handler therefore names itself here, the renderer marks the
 * anchor it drew for that name, and the handler looks the target up by it.
 *
 * `quote` is what the report row already shows verbatim, so matching it against
 * the rendered link text needs no index and no escaping rules of its own.
 */
export interface LintRowTarget {
  /** The page the row is about, as a vault path. */
  readonly pagePath: string;
  /** The exact quote text a locator should find in that page, when the row has one. */
  readonly quote?: string;
}

export interface LintReportSection {
  readonly id: LintSectionId;
  /**
   * Heading text as it appears after `## `, or `null` for a prose part that
   * carries no heading of its own (the "no issues" line).
   *
   * A renderer that draws its own heading — the modal does — must not also
   * render the markdown heading, so it needs the text separately.
   */
  readonly heading: string | null;
  /** Rows in this part. `0` for prose. */
  readonly count: number;
  readonly tone: LintSectionTone;
  /**
   * Exactly the markdown this part contributes, heading included.
   *
   * Keeping the contribution instead of re-deriving it is what makes the log
   * output byte-identical across this refactor: the serializer joins these, it
   * does not rebuild them.
   */
  readonly markdown: string;
  /**
   * Per-row navigation targets, when the section's rows have somewhere to go.
   *
   * Parallel to the rows: index `i` here describes the row whose markdown was
   * appended at step `i`. A section with no target leaves this undefined, and a
   * row with no target inside a targeted section is `null`, so the array length
   * always equals `count` and a renderer can rely on the correspondence.
   */
  readonly rowTargets?: readonly (LintRowTarget | null)[];
}

/** The whole report as data. */
export interface LintReportModel {
  readonly title: string;
  /** The one-line summary under the title. Plain text, not markdown. */
  readonly summary: string;
  /** The `> aliases missing` lead line, or `''`. */
  readonly lead: string;
  readonly sections: readonly LintReportSection[];
  /** The contradiction-phase block, appended verbatim by the serializer. */
  readonly contradictionsMarkdown: string;
}

/**
 * Join a model back into the markdown that is written to `log.md`.
 *
 * The order and the separators here are the report's durable format: the log
 * survives upgrades and users read it later, so this function must reproduce
 * the pre-refactor output exactly. `lint-report-format.test.ts` pins that
 * against a recorded fixture.
 */
export function renderLintMarkdown(model: LintReportModel): string {
  const body = model.sections.map(section => section.markdown).join('');
  return `# ${model.title}\n\n> ${model.summary}\n\n${model.lead}${body}${model.contradictionsMarkdown}`;
}

/**
 * Build the user-facing Lint report (header + summary + per-section bodies).
 *
 * Pure function: no I/O, no LLM. Kept as the string entry point because the
 * log writer and the tests consume a string; it is `renderLintMarkdown` over
 * the model, so there is one renderer rather than two.
 */
export function buildLintReport(input: ReportInput): string {
  return renderLintMarkdown(buildLintReportModel(input));
}

/**
 * Build the report as data.
 *
 * Issue #1058 D1 needed per-section structure in the modal — a heading with a
 * count badge and a severity bar per group — which a single markdown blob
 * cannot provide. This function produces that structure without changing a
 * single character of the serialized output.
 */
export function buildLintReportModel(input: ReportInput): LintReportModel {
  const { settings, findings, duplicates, contradictionsReport, elapsedSeconds, totalPages } = input;
  const t = TEXTS[settings.language];
  const folder = settings.wikiFolder;

  const aliasDeficientPages = findings.aliasDeficientPages;
  const deadLinks = findings.deadLinks;
  const emptyPages = findings.emptyPages;
  const orphans = findings.orphans;
  const pollutedPages = findings.pollutedPages;
  const tagViolations = findings.tagViolations;
  const ungroundedQuotes = findings.ungroundedQuotes;
  const hubLinkDensityIssues: HubLinkDensityIssue[] = findings.hubLinkDensityIssues;
  const { sourcesNormalizedFiles, sourcesNormalizedEntries, sourceDriftIssues, contradictionMarkerIssues } = findings;

  // Compute deadLinkFromDup / orphanFromDup counts
  const duplicatePaths = new Set<string>();
  for (const d of duplicates) {
    duplicatePaths.add(d.target);
    duplicatePaths.add(d.source);
  }
  let deadLinkFromDup = 0;
  for (const dl of deadLinks) {
    const sourcePath = `${folder}/${dl.source}.md`;
    const targetPath = `${folder}/${dl.target}.md`;
    if (duplicatePaths.has(sourcePath) || duplicatePaths.has(targetPath)) deadLinkFromDup++;
  }
  let orphanFromDup = 0;
  for (const op of orphans) {
    if (duplicatePaths.has(op)) orphanFromDup++;
  }

  const sections = buildReportSections({
    t, folder, duplicatePaths,
    duplicates,
    aliasDeficientPages, deadLinks, emptyPages, orphans, pollutedPages,
    tagViolations, ungroundedQuotes, hubLinkDensityIssues,
    sourcesNormalizedFiles, sourcesNormalizedEntries,
    sourceDriftIssues, contradictionMarkerIssues,
    crystallizedHubs: findings.crystallizedHubs,
    hasNoFindings:
      !duplicates.length && !deadLinks.length && !emptyPages.length && !orphans.length
      && !ungroundedQuotes.length && !hubLinkDensityIssues.length
      && !sourceDriftIssues.length && !contradictionMarkerIssues.length,
  });

  // Build summary
  const summary = t.lintReportSummary
    .replace('{total}', String(totalPages))
    .replace('{aliasesMissing}', String(aliasDeficientPages.length))
    .replace('{duplicates}', String(duplicates.length))
    .replace('{deadLinks}', String(deadLinks.length))
    .replace('{deadLinkFromDup}', String(deadLinkFromDup))
    .replace('{orphans}', String(orphans.length))
    .replace('{orphanFromDup}', String(orphanFromDup))
    .replace('{emptyPages}', String(emptyPages.length))
    .replace('{ungroundedQuotes}', String(ungroundedQuotes.length))
    .replace('{tagViolations}', String(tagViolations.length))
    .replace('{elapsedSeconds}', String(elapsedSeconds));

  // Lead with the aliases deficiency: it invalidates cross-language duplicate
  // detection, so it comes before the findings it would have prevented.
  const lead = aliasDeficientPages.length > 0
    ? `> ${t.lintAliasesMissing.replace('{count}', String(aliasDeficientPages.length))}\n\n`
    : '';

  // v1.26.4 PATCH #473 follow-up: the LLM analysis section was removed
  // from the LintReportModal entirely (Karpathy first principles —
  // see controller.ts comment block). The LintReportBody is therefore
  // pure programmatic findings + contradictions, with no LLM section.
  return {
    title: t.lintReportTitle,
    summary,
    lead,
    sections,
    contradictionsMarkdown: contradictionsReport,
  };
}

/** Arguments the section builder needs; one object so the call site reads as a list. */
interface SectionsInput {
  t: (typeof TEXTS)[keyof typeof TEXTS];
  folder: string;
  duplicatePaths: ReadonlySet<string>;
  duplicates: readonly DuplicateResult[];
  aliasDeficientPages: ReportInput['findings']['aliasDeficientPages'];
  deadLinks: ReportInput['findings']['deadLinks'];
  emptyPages: ReportInput['findings']['emptyPages'];
  orphans: ReportInput['findings']['orphans'];
  pollutedPages: ReportInput['findings']['pollutedPages'];
  tagViolations: ReportInput['findings']['tagViolations'];
  ungroundedQuotes: ReportInput['findings']['ungroundedQuotes'];
  hubLinkDensityIssues: readonly HubLinkDensityIssue[];
  sourcesNormalizedFiles: number;
  sourcesNormalizedEntries: number;
  sourceDriftIssues: ReportInput['findings']['sourceDriftIssues'];
  contradictionMarkerIssues: ReportInput['findings']['contradictionMarkerIssues'];
  crystallizedHubs: import('./scanners').CrystallizedHub[] | undefined;
  hasNoFindings: boolean;
}

/** How one section's markdown is laid out. */
interface RowSectionSpec<T> {
  readonly id: LintSectionId;
  readonly rows: readonly T[];
  /** Heading text, count already substituted. */
  readonly heading: string;
  readonly tone: LintSectionTone;
  /** Renders one row, including its own trailing newline. */
  readonly renderRow: (row: T) => string;
  /** Prose between the heading and the rows. */
  readonly intro?: string;
  /** Prose after the rows. */
  readonly outro?: string;
  /**
   * Per-row navigation targets. Omitted when a row has nowhere to go, in which
   * case the section carries no `rowTargets` at all rather than an array of
   * `null`s that a renderer would have to filter.
   */
  readonly rowTarget?: (row: T) => LintRowTarget | null;
}

/**
 * A heading, optional prose, rows, optional prose.
 *
 * Exists so the eleven sections share one newline discipline. They used to be
 * written out by hand, and the spacing between heading, rows and trailing block
 * had to match exactly or the log format changed — the format fixtures catch a
 * one-character drift, but only a shared builder prevents writing it.
 */
function rowSection<T>(spec: RowSectionSpec<T>): LintReportSection | null {
  if (spec.rows.length === 0) return null;
  let md = `## ${spec.heading}\n\n`;
  if (spec.intro !== undefined) md += `${spec.intro}\n\n`;
  for (const row of spec.rows) md += spec.renderRow(row);
  if (spec.outro !== undefined) md += `\n${spec.outro}\n`;
  md += '\n';
  const rowTargets = spec.rowTarget === undefined ? undefined : spec.rows.map(spec.rowTarget);
  return {
    id: spec.id,
    heading: spec.heading,
    count: spec.rows.length,
    ...(rowTargets === undefined ? {} : { rowTargets }),
    tone: spec.tone,
    markdown: md,
  };
}

/**
 * The report's parts, in reading order.
 *
 * Order is the format: the log keeps these strings, and a reader of an old entry
 * sees the same sequence as a reader of today's.
 */
function buildReportSections(input: SectionsInput): LintReportSection[] {
  const {
    t, folder, duplicatePaths, duplicates, aliasDeficientPages, deadLinks, emptyPages,
    orphans, pollutedPages, tagViolations, ungroundedQuotes, hubLinkDensityIssues,
    sourcesNormalizedFiles, sourcesNormalizedEntries, sourceDriftIssues,
    contradictionMarkerIssues, crystallizedHubs, hasNoFindings,
  } = input;
  const rel = (path: string) => path.replace(folder + '/', '').replace('.md', '');
  const sections: LintReportSection[] = [];
  const add = (section: LintReportSection | null): void => {
    if (section !== null) sections.push(section);
  };

  // 0. Missing aliases
  add(rowSection({
    id: 'aliases',
    rows: aliasDeficientPages,
    heading: t.lintAliasesSection.replace('{count}', String(aliasDeficientPages.length)),
    // Neutral: a page with no aliases still resolves by its title. Nothing
    // breaks, so nothing here should read as urgently as a dead link.
    tone: 'neutral',
    renderRow: p => t.lintAliasesItem.replace('{page}', rel(p.path)) + '\n',
  }));

  // 1. Duplicates
  add(rowSection({
    id: 'duplicates',
    rows: duplicates,
    heading: t.lintDuplicateSection.replace('{count}', String(duplicates.length)),
    tone: 'danger',
    renderRow: d => t.lintDuplicateItem
      .replace('{target}', rel(d.target))
      .replace('{source}', rel(d.source))
      .replace('{reason}', d.reason) + '\n',
  }));

  // 2. Dead links
  add(rowSection({
    id: 'deadLinks',
    rows: deadLinks,
    heading: t.lintDeadLinkSection.replace('{count}', String(deadLinks.length)),
    // Danger, not warning: a dead link is a wall the reader walks into. Every
    // other finding is something they can read past.
    tone: 'danger',
    renderRow: (dl) => {
      const sourcePath = `${folder}/${dl.source}.md`;
      const targetPath = `${folder}/${dl.target}.md`;
      const involvesDup = duplicatePaths.has(sourcePath) || duplicatePaths.has(targetPath);
      return t.lintDeadLinkItem
        .replace('{source}', dl.source)
        .replace('{target}', dl.target)
        .replace('{dupFlag}', involvesDup ? t.lintDeadLinkAffectedByDup : '') + '\n';
    },
  }));

  // 3. Ungrounded quotes
  add(rowSection({
    id: 'ungroundedQuotes',
    rows: ungroundedQuotes,
    heading: t.lintQuoteGroundingSection.replace('{count}', String(ungroundedQuotes.length)),
    tone: 'warning',
    renderRow: (q) => {
      const sourceRel = q.sourcePath ? rel(q.sourcePath) : '';
      const sourceHint = q.hasSourceLink ? ` → [[${sourceRel}]]` : '';
      return t.lintQuoteGroundingItem
        .replace('{page}', rel(q.pagePath))
        .replace('{source}', sourceRel)
        .replace('{quote}', q.quote)
        .replace('{sourceHint}', sourceHint) + '\n';
    },
    rowTarget: (q) => ({ pagePath: q.pagePath, quote: q.quote }),
  }));

  // 4. Empty pages
  add(rowSection({
    id: 'emptyPages',
    rows: emptyPages,
    heading: t.lintEmptyPageSection.replace('{count}', String(emptyPages.length)),
    tone: 'warning',
    renderRow: ep => t.lintEmptyPageItem.replace('{page}', rel(ep.path)) + '\n',
  }));

  // 5. Tag violations
  add(rowSection({
    id: 'tagViolations',
    rows: tagViolations,
    heading: t.lintTagViolationSection.replace('{count}', String(tagViolations.length)),
    // Neutral: an out-of-vocabulary tag is tidy-up. The page reads correctly.
    tone: 'neutral',
    renderRow: v => t.lintTagViolationItem
      .replace('{path}', rel(v.path))
      .replace('{tags}', v.invalidTags.join(', ')) + '\n',
  }));

  // 6. Polluted pages
  add(rowSection({
    id: 'pollutedPages',
    rows: pollutedPages,
    heading: t.lintPollutedSection.replace('{count}', String(pollutedPages.length)),
    // Danger: a polluted page propagates through every merge it takes part in,
    // which is why its fix is offered before the per-kind fixes.
    tone: 'danger',
    renderRow: pp => t.lintPollutedItem
      .replace('{page}', rel(pp.path))
      .replace('{clean}', pp.cleanTitle) + '\n',
  }));

  // 7. Sources normalized — a count, not a list, so it has one row.
  add(rowSection({
    id: 'sourcesNormalized',
    rows: sourcesNormalizedFiles > 0 ? [sourcesNormalizedFiles] : [],
    heading: t.lintSourcesNormalizedSection,
    tone: 'neutral',
    renderRow: n => t.lintSourcesNormalizedItem
      .replace('{files}', String(n))
      .replace('{entries}', String(sourcesNormalizedEntries)) + '\n',
  }));

  // 8. Orphans
  add(rowSection({
    id: 'orphans',
    rows: orphans,
    heading: t.lintOrphanSection.replace('{count}', String(orphans.length)),
    tone: 'warning',
    renderRow: (op) => {
      const dupFlag = duplicatePaths.has(op) ? t.lintOrphanIsDuplicate : '';
      return t.lintOrphanItem
        .replace('{page}', rel(op))
        .replace('{dupFlag}', dupFlag) + '\n';
    },
  }));

  // 8b. Hub link density (v1.23.0 P1-6, Issue #157 / #175)
  //
  // Reported: `strip` and `review`. A `keep` verdict is not a finding, and printing it
  // would have listed six healthy hubs per run on a 2,141-page vault — invisible until
  // #1034, because the scanner could not read any page's Related section and this
  // branch never ran. `runHubLinkFixes` filters the same two verdicts.
  const actionableHubs = hubLinkDensityIssues.filter(h => h.recommendation !== 'keep');
  const stripCount = actionableHubs.filter(h => h.recommendation === 'strip').length;
  const reviewCount = actionableHubs.filter(h => h.recommendation === 'review').length;
  add(rowSection({
    id: 'hubLinkDensity',
    rows: actionableHubs,
    heading: t.lintHubLinkDensitySection.replace('{count}', String(actionableHubs.length)),
    // Neutral: a hub that links too densely still works. This one is a
    // structural hint, not a defect the reader hits.
    tone: 'neutral',
    // #1025: the reader is standing here when this list and the crystallized list
    // disagree, so the distinction belongs here rather than in either section's
    // heading. The two measure different properties — out-links versus neighbour
    // interlinking — and neither implies the other.
    intro: t.lintHubLinkDensityIntro,
    outro: stripCount > 0 || reviewCount > 0
      ? t.lintHubLinkDensitySummary
        .replace('{strip}', String(stripCount))
        .replace('{review}', String(reviewCount))
      : undefined,
    renderRow: (h) => {
      const actionLabel = h.recommendation === 'strip'
        ? t.lintHubLinkDensityStrip
        : h.recommendation === 'review'
          ? t.lintHubLinkDensityReview
          : t.lintHubLinkDensityKeep;
      const lowTargets = h.lowDistinctivenessTargets.map(t2 => rel(t2)).join(', ');
      return t.lintHubLinkDensityItem
        .replace('{page}', rel(h.pagePath))
        .replace('{inDegree}', String(h.inDegree))
        .replace('{relatedCount}', String(h.totalRelatedLinks))
        .replace('{distinctiveness}', h.distinctivenessScore.toFixed(2))
        .replace('{recommendation}', actionLabel)
        .replace('{lowTargets}', lowTargets) + '\n';
    },
  }));

  // 8c. Source drift (Issue #220 Tier 0, read half) — origin notes edited
  // since their source page was built. Report-only: re-ingest is additive,
  // so the decision what to do with a revision stays editorial.
  //
  // #677: `links-only` is its own section, because it asks for a different thing. A
  // page move rewrites inbound links through Obsidian, so the note's text changed while
  // its content did not; telling the user "edited after ingest" for that is the false
  // alarm the issue measured on seven notes.
  for (const part of buildSourceDriftSections(sourceDriftIssues, t, folder)) {
    sections.push({ id: part.id, heading: part.heading, count: part.count, tone: 'warning', markdown: part.markdown });
  }

  // 8d. Contradiction markers (#575 read half) — pages stamped by the merge
  // triage. Shown next to the contradiction-phase records so the two
  // detection paths (merge-time vs. lint-time) land in one review surface.
  add(rowSection({
    id: 'contradictionMarkers',
    rows: contradictionMarkerIssues,
    heading: t.lintContradictionMarkerSection.replace('{count}', String(contradictionMarkerIssues.length)),
    tone: 'warning',
    renderRow: c => t.lintContradictionMarkerItem
      .replace('{page}', rel(c.path))
      .replace('{sources}', c.sources.map(s2 => `[[${s2.replace('.md', '')}]]`).join(', ')) + '\n',
  }));

  const crystallized = buildCrystallizedHubsSection(crystallizedHubs, t, folder);
  if (crystallized !== null) {
    sections.push({
      id: 'crystallizedHubs',
      heading: crystallized.heading,
      count: crystallized.count,
      tone: 'warning',
      markdown: crystallized.markdown,
    });
  }

  // 9. No issues message
  if (hasNoFindings) {
    sections.push({ id: 'noIssues', heading: null, count: 0, tone: 'success', markdown: `${t.lintNoIssuesFound}\n\n` });
  }

  return sections;
}

/** One heading-plus-rows part that a renderer can also draw itself. */
interface ReportPart {
  readonly heading: string;
  readonly count: number;
  readonly markdown: string;
}

/**
 * The source-drift sections (#220 Tier 0 read half, split by #677).
 *
 * Two sections, because they ask the user for different things. An edited note means the
 * summary may be stale. A link-only change means a page moved and Obsidian rewrote the
 * inbound paths — the summary is fine, and telling the user it was "edited" is the false
 * alarm #677 measured on seven notes.
 *
 * Returns parts rather than one string so the modal can give each its own badge; the
 * serializer concatenates them in this order, which is the order it always produced.
 */
function buildSourceDriftSections(
  issues: readonly import('./scanners').SourceDriftIssue[],
  t: (typeof TEXTS)[keyof typeof TEXTS],
  folder: string,
): Array<ReportPart & { id: LintSectionId }> {
  const relOf = (p: string) => p.replace(folder + '/', '').replace('.md', '');
  const section = (
    rows: readonly import('./scanners').SourceDriftIssue[],
    id: LintSectionId,
    headingTemplate: string,
    item: string,
  ): Array<ReportPart & { id: LintSectionId }> => {
    if (rows.length === 0) return [];
    const heading = headingTemplate.replace('{count}', String(rows.length));
    let out = `## ${heading}\n\n`;
    for (const d of rows) out += item.replace('{page}', relOf(d.sourcePage)).replace('{note}', d.note.replace('.md', '')) + '\n';
    return [{ id, heading, count: rows.length, markdown: out + '\n' }];
  };
  return [
    ...section(issues.filter(d => d.kind !== 'links-only'), 'sourceDrift', t.lintSourceDriftSection, t.lintSourceDriftItem),
    ...section(issues.filter(d => d.kind === 'links-only'), 'sourceDriftLinksOnly', t.lintSourceDriftLinksOnlySection, t.lintSourceDriftLinksOnlyItem),
  ];
}

/**
 * Issue #954 — the crystallized-hub section, extracted so `buildLintReport` stays
 * inside the size ratchet rather than raising the ceiling for it.
 *
 * Returns `null` when there is no candidate: an empty heading reads as a finding
 * that fired and found nothing, which is worse than silence.
 */
function buildCrystallizedHubsSection(
  hubs: import('./scanners').CrystallizedHub[] | undefined,
  t: (typeof TEXTS)[keyof typeof TEXTS],
  folder: string,
): ReportPart | null {
  if (!hubs || hubs.length === 0) return null;
  const heading = t.lintCrystallizedHubsSection.replace('{count}', String(hubs.length));
  let out = `## ${heading}\n\n`;
  out += `${t.lintCrystallizedHubsIntro.replace('{topN}', String(RETIREMENT_HUB_TOP_N))}\n\n`;
  for (const hub of hubs) {
    const rel = hub.path.replace(folder + '/', '').replace('.md', '');
    out += `- ${t.lintCrystallizedHubRow
      .replace('{path}', rel)
      .replace('{degree}', String(hub.degree))
      .replace('{percentile}', String(Math.round(hub.clusteringPercentile * 100)))}\n`;
  }
  return { heading, count: hubs.length, markdown: out + '\n' };
}
