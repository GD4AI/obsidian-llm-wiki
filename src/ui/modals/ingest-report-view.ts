// The ingest report's shape, as data.
//
// Issue #1058 D1. The mapping from `IngestReport` to what the modal shows used
// to live inside `onOpen()` interleaved with DOM calls, so the only way to test
// it was to construct an Obsidian `Modal` — which the test runner cannot do,
// because that class imports the real `obsidian` package. Extracting the
// mapping here makes the decisions testable as plain objects: which status the
// header claims, which numbers reach the strip, which sections exist, which
// rows are navigable.
//
// This module deliberately imports no Obsidian API. It returns strings and
// numbers; the modal turns them into DOM.

import type { IngestReport, RejectionReason } from '../../types';
import type { MetricStat, ReportItem, ReportSection, ReportStatus } from './report-view';

/** Maps an i18n key to text in the selected language. */
export type ReportTranslator = (key: string) => string;

export interface IngestReportView {
  readonly status: ReportStatus;
  /** Elapsed time, empty when the report carries none. */
  readonly badge: string;
  readonly metrics: readonly MetricStat[];
  readonly sections: readonly ReportSection[];
}

/** Mirrors `WikiEngine.rejectionNoticeKey`: one short localized label per reason. */
export function rejectionReasonLabelKey(reason: RejectionReason): string {
  if (reason === 'incompatible-type') return 'rejectionReasonType';
  if (reason === 'duplicate') return 'rejectionReasonDuplicate';
  if (reason === 'unsupported-pdf') return 'rejectionReasonPdfUnsupported';
  if (reason === 'mineru-page-limit') return 'rejectionReasonMineruPageLimit';
  if (reason === 'mineru-size-limit') return 'rejectionReasonMineruSizeLimit';
  return 'rejectionReasonEmpty';
}

/**
 * `wiki/entities/Klotho.md` renders as `Klotho`, with the path kept as the
 * row's detail and as its navigation target.
 */
export function pageItem(page: string): ReportItem {
  const name = page.split('/').pop()?.replace(/\.md$/, '') ?? page;
  return { label: name, detail: page, target: page };
}

/**
 * Which state the run ended in.
 *
 * The old title printed one emoji chosen from `report.success` alone, so a run
 * that finished but lost items showed ✅ over a list of failures. Three states
 * instead of two: success means nothing inside the run failed either.
 */
export function ingestStatus(report: IngestReport): ReportStatus {
  const refused = (report.rejectedFiles?.length ?? 0) > 0;
  if (!report.success) return 'failure';
  if (refused || report.failedItems.length > 0) return 'partial';
  return 'success';
}

export function formatElapsed(elapsedSeconds: number | undefined, t: ReportTranslator): string {
  if (elapsedSeconds === undefined) return '';
  const minutes = Math.floor(elapsedSeconds / 60);
  const seconds = elapsedSeconds % 60;
  return minutes > 0
    ? `${minutes} ${t('timeMinutes')} ${seconds} ${t('timeSeconds')}`
    : `${seconds} ${t('timeSeconds')}`;
}

/** The entity/concept split the older sentence carried inline. */
function breakdownOf(report: IngestReport, t: ReportTranslator): string | undefined {
  if (report.entitiesCreated <= 0 && report.conceptsCreated <= 0) return undefined;
  return `${t('ingestReportEntitiesCount').replace('{count}', String(report.entitiesCreated))} · ${t('ingestReportConceptsCount').replace('{count}', String(report.conceptsCreated))}`;
}

function buildMetrics(report: IngestReport, t: ReportTranslator): MetricStat[] {
  return [
    {
      label: t('ingestReportCreated'),
      value: report.createdPages.length,
      tone: 'success',
      // A bare number loses the breakdown the old layout printed; it rides on
      // the card instead of disappearing.
      detail: breakdownOf(report, t),
    },
    { label: t('ingestReportUpdated'), value: report.updatedPages.length },
    {
      label: t('reportMetricContradictions'),
      value: report.contradictionsFound,
      // Zero is neutral. A red zero reports a problem that does not exist.
      tone: report.contradictionsFound > 0 ? 'warning' : 'neutral',
    },
    {
      label: t('reportMetricFailed'),
      value: report.failedItems.length,
      tone: report.failedItems.length > 0 ? 'danger' : 'neutral',
    },
  ];
}

/**
 * The sections, in the reader's order: what came from this note, what was
 * created, what changed, what failed, what was refused, and last the
 * diagnostics. A failure below twelve created pages is a failure nobody sees.
 */
function buildSections(report: IngestReport, t: ReportTranslator): ReportSection[] {
  const sections: ReportSection[] = [];

  sections.push({
    title: t('ingestReportSourceFile'),
    items: [pageItem(report.sourceFile)],
  });

  if (report.createdPages.length > 0) {
    sections.push({
      title: t('ingestReportCreated'),
      tone: 'success',
      items: report.createdPages.map(page => pageItem(page)),
    });
  }
  if (report.updatedPages.length > 0) {
    sections.push({
      title: t('ingestReportUpdated'),
      items: report.updatedPages.map(page => pageItem(page)),
    });
  }
  if (report.failedItems.length > 0) {
    sections.push({
      title: t('ingestReportFailedTitle'),
      tone: 'danger',
      items: report.failedItems.map(item => ({
        label: item.name,
        detail: `${item.type === 'entity' ? t('ingestReportEntityType') : t('ingestReportConceptType')} — ${item.reason}`,
        tone: 'danger' as const,
      })),
      note: t('ingestReportFailedGuidance'),
    });
  }
  if (report.rejectedFiles !== undefined && report.rejectedFiles.length > 0) {
    sections.push({
      title: t('ingestReportRejectedFiles'),
      tone: 'warning',
      items: report.rejectedFiles.map(r => ({
        label: r.path.split('/').pop() ?? r.path,
        detail: t(rejectionReasonLabelKey(r.reason)),
        target: r.path,
      })),
    });
  }

  const diagnostics = buildDiagnostics(report, t);
  if (diagnostics !== null) sections.push(diagnostics);
  if (report.skippedFiles !== undefined && report.skippedFiles > 0) {
    sections.push({
      title: t('ingestReportSkippedFiles'),
      items: [],
      note: `${report.skippedFiles}/${report.totalFilesInFolder || report.skippedFiles}`,
    });
  }
  if (report.errorMessage !== undefined && report.errorMessage.length > 0) {
    sections.push({
      title: t('ingestReportErrorDetail'),
      tone: 'danger',
      items: [],
      note: report.errorMessage,
    });
  }
  return sections;
}

/** The embedded-image pass, when it ran. Counts as a note, skips as rows. */
function buildDiagnostics(report: IngestReport, t: ReportTranslator): ReportSection | null {
  const analysis = report.embeddedImageAnalysis;
  if (!analysis) return null;

  const counts = t('ingestReportEmbeddedImages')
    .replace('{sent}', String(analysis.sent))
    .replace('{discovered}', String(analysis.discovered))
    .replace('{queued}', String(analysis.queued))
    .replace('{analyzed}', String(analysis.analyzed))
    .replace('{packages}', String(analysis.packages))
    .replace('{gifs}', String(analysis.convertedGifs))
    .replace('{failed}', String(analysis.failedPackages));
  const note = analysis.evidenceSaved
    ? `${counts} · ${t('ingestReportEmbeddedEvidenceSaved')}`
    : counts;

  return {
    title: t('ingestReportEmbeddedImageSkipped'),
    tone: analysis.skipped.length > 0 ? 'warning' : 'neutral',
    items: analysis.skipped.map(s => ({
      label: s.path.split('/').pop() ?? s.path,
      detail: s.reason,
    })),
    note,
  };
}

/** Everything the modal needs, as data. */
export function buildIngestReportView(
  report: IngestReport,
  t: ReportTranslator,
): IngestReportView {
  return {
    status: ingestStatus(report),
    badge: formatElapsed(report.elapsedSeconds, t),
    metrics: buildMetrics(report, t),
    sections: buildSections(report, t),
  };
}
