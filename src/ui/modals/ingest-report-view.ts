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

import type { IngestReport, IngestStage, RejectionReason } from '../../types';
import type { TEXTS } from '../../texts';
import type { MetricStat, ReportItem, ReportSection, ReportStatus } from './report-view';

/** Maps an i18n key to text in the selected language. */
export type ReportTranslator = (key: string) => string;

/**
 * Stage label keys, one per `IngestStage` (#1058 D2-8).
 *
 * The keys already existed in all fourteen locales as status-bar copy and had no
 * consumer. A `Record` over the union, so adding a stage to the type without a
 * label is a compile error rather than a blank line in a failure report.
 */
export const STAGE_LABEL_KEYS: Record<IngestStage, keyof typeof TEXTS.en> = {
	analyze: 'ingestStageAnalyze',
	summary: 'ingestStageSummary',
	entity: 'ingestStageEntity',
	concept: 'ingestStageConcept',
	retry: 'ingestStageRetry',
	save: 'ingestStageSave',
	index: 'ingestStageIndex',
};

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
 * Compact Layout 1 (#1155): `wiki/entities/Klotho.md` renders as `Klotho` with
 * only its parent folder `wiki/entities/` as the qualifier so the filename is
 * never duplicated on the same row. The full path stays on `target` (and hover).
 */
export function pageItem(page: string): ReportItem {
  const slash = page.lastIndexOf('/');
  const rawName = slash >= 0 ? page.slice(slash + 1) : page;
  const name = rawName.replace(/\.md$/, '') || page;
  const folder = slash >= 0 && rawName.length > 0 ? page.slice(0, slash + 1) : undefined;
  return { label: name, detail: folder, detailKind: 'path', target: page };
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
  const totalFailed = report.failedItems.length + (report.failedSources?.length ?? 0);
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
      value: totalFailed,
      tone: totalFailed > 0 ? 'danger' : 'neutral',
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

  // Why the run did not finish, as one band at the top.
  //
  // Three separate bands used to say it in fragments — "Error detail" carried
  // the message, "Skipped files" carried a bare ratio, and the failed-items
  // band carried guidance — so a reader had to assemble the reason from three
  // places that were not next to each other. One band, and it is the first
  // thing under the strip, because that is the question a failed run raises.
  const whyFailed = buildWhyFailed(report, t);
  if (whyFailed !== null) sections.push(whyFailed);

  sections.push({
    title: t('ingestReportSourceFile'),
    items: report.isBatch === true
      ? [{ label: report.sourceFile }]
      : [pageItem(report.sourceFile)],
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
  const failedSourceItems: ReportItem[] = (report.failedSources ?? []).map(src => ({
    label: src.path.split('/').pop() ?? src.path,
    detail: src.reason || t('reportStatusFailed'),
    detailKind: 'prose' as const,
    target: src.path,
    tone: 'danger' as const,
  }));
  const failedEntityItems: ReportItem[] = report.failedItems.map(item => ({
    label: item.name,
    detail: `${item.type === 'entity' ? t('ingestReportEntityType') : t('ingestReportConceptType')} — ${item.reason}`,
    detailKind: 'prose' as const,
    tone: 'danger' as const,
  }));
  if (failedSourceItems.length > 0 || failedEntityItems.length > 0) {
    sections.push({
      title: t('ingestReportFailedTitle'),
      tone: 'danger',
      items: [...failedSourceItems, ...failedEntityItems],
      note: failedEntityItems.length > 0 ? t('ingestReportFailedGuidance') : undefined,
    });
  }
  if (report.rejectedFiles !== undefined && report.rejectedFiles.length > 0) {
    sections.push({
      title: t('ingestReportRejectedFiles'),
      tone: 'warning',
      items: report.rejectedFiles.map(r => ({
        label: r.path.split('/').pop() ?? r.path,
        detail: t(rejectionReasonLabelKey(r.reason)),
        detailKind: 'prose' as const,
        target: r.path,
      })),
    });
  }

  // Before the embedded-image band: a missing file on disk is why that pass then reports it as
  // `missing`, and reading the cause first is what makes that row legible.
  const assetsDropped = buildConversionAssets(report, t);
  if (assetsDropped !== null) sections.push(assetsDropped);
  const diagnostics = buildDiagnostics(report, t);
  if (diagnostics !== null) sections.push(diagnostics);
  // The skipped count is not a failure, so it stays its own muted band rather
  // than joining the reason above — and only when something was skipped.
  if (report.skippedFiles !== undefined && report.skippedFiles > 0) {
    sections.push({
      title: t('ingestReportSkippedFiles'),
      items: [],
      note: `${report.skippedFiles}/${report.totalFilesInFolder || report.skippedFiles}`,
    });
  }
  return sections;
}

/**
 * The failure, in one band: the message when the run carried one, otherwise the
 * counts that explain it.
 *
 * Returns `null` on a clean run, so the band cannot appear to report a problem
 * that does not exist.
 */
function buildWhyFailed(report: IngestReport, t: ReportTranslator): ReportSection | null {
  const message = report.errorMessage?.trim() ?? '';
  const failed = report.failedItems.length + (report.failedSources?.length ?? 0);
  const refused = report.rejectedFiles?.length ?? 0;
  const skipped = report.skippedFiles ?? 0;
  if (message.length === 0 && failed === 0 && refused === 0) return null;
  // A refused file is not a broken run: the source note was rejected for a
  // stated reason, and its own band lists them. Only an explicit message or
  // failed items make this "why it failed".
  if (message.length === 0 && failed === 0) return null;

  const parts: string[] = [];
  // Which step, then why, then how much: the reading order of a failed run.
  // Absent on reports from before the field existed, and on cancel.
  if (report.failedStage) parts.push(t(STAGE_LABEL_KEYS[report.failedStage]));
  if (message.length > 0) parts.push(message);
  if (failed > 0) parts.push(`${t('reportMetricFailed')}: ${failed}`);
  if (skipped > 0) parts.push(`${skipped}/${report.totalFilesInFolder || skipped}`);
  const reason = parts.join(' · ');
  return {
    title: t('ingestReportWhyFailed'),
    tone: 'danger',
    items: [],
    note: reason,
    // The reason is the one thing a user takes away from a failed run — to a
    // bug report, to the provider's console, to a search. A selection handle is
    // not the same thing: the message is inside a non-selectable band.
    action: {
      label: t('ingestReportCopyError'),
      onActivate: (button) => {
        void copyTextWithFeedback(reason, button, t('ingestReportCopyError'), t('copyButtonCopied'), t('copyButtonFailed'));
      },
    },
  };
}

/**
 * Copy text to the clipboard and briefly reflect success/failure on the button (#1159).
 *
 * Reuses the existing `copyButtonCopied` / `copyButtonFailed` keys across all
 * 14 locales so the user gets immediate feedback with zero new i18n keys.
 */
async function copyTextWithFeedback(
  text: string,
  button: HTMLButtonElement | undefined,
  idleLabel: string,
  copiedLabel: string,
  failedLabel: string,
): Promise<void> {
  const showFeedback = (label: string) => {
    if (!button) return;
    button.textContent = label;
    if (typeof window !== 'undefined') {
      window.setTimeout(() => { button.textContent = idleLabel; }, 1500);
    }
  };
  try {
    await navigator.clipboard.writeText(text);
    showFeedback(copiedLabel);
  } catch {
    showFeedback(failedLabel);
  }
}

/**
 * Images the conversion produced and the vault does not hold (#1083 stage 2).
 *
 * Rows are **per reason**, not per image. A run that dropped 22 images usually dropped them for one
 * reason, and twenty-two rows of `images/<hash>.jpg` would be a listing, not a report.
 *
 * Absent when the conversion reported nothing missing: a document with no figures and a native
 * backend both arrive here with zeroes, and "0 of 0 images could not be saved" is a row that
 * teaches the reader to ignore the next one.
 */
function buildConversionAssets(report: IngestReport, t: ReportTranslator): ReportSection | null {
  const assets = report.conversionAssets;
  if (!assets) return null;
  const writeFailed = assets.writeFailed ?? 0;
  if (assets.dropped.length === 0 && writeFailed === 0) return null;

  const byReason = new Map<string, number>();
  for (const drop of assets.dropped) {
    byReason.set(drop.reason, (byReason.get(drop.reason) ?? 0) + 1);
  }
  // `writeFailed` is a drop with a different cause, so it lands in the same note rather than a
  // second section: to the reader both are "the page points at a file that is not there".
  const reasons = [...byReason.entries()]
    .map(([reason, count]) => `${reason} ×${count}`)
    .join(', ');
  return {
    title: t('ingestReportAssetsDropped'),
    tone: writeFailed > 0 ? 'danger' : 'warning',
    items: [{
      label: t('ingestReportAssetsDropped'),
      detail: t('ingestReportAssetsDroppedDesc')
        .replace('{dropped}', String(assets.dropped.length))
        .replace('{reasons}', reasons || '—')
        .replace('{writeFailed}', String(writeFailed)),
      detailKind: 'prose' as const,
    }],
    note: `${assets.written} ${t('ingestReportAssetsWritten')}`,
  };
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
  // `evidenceSaved` means "the user asked to save this", and the analyzer sets it from
  // `discovered > 0`. Only the injector knows whether a section was actually written, and it
  // writes none when nothing produced evidence (#1083). Say "saved" only when both hold, or
  // this note sends the user looking for a block that is not there.
  const saved = analysis.evidenceSaved && analysis.evidence.length > 0;
  const note = saved
    ? `${counts} · ${t('ingestReportEmbeddedEvidenceSaved')}`
    : counts;

  return {
    title: t('ingestReportEmbeddedImageSkipped'),
    tone: analysis.skipped.length > 0 ? 'warning' : 'neutral',
    items: analysis.skipped.map(s => ({
      label: s.path.split('/').pop() ?? s.path,
      detail: s.reason,
      detailKind: 'prose' as const,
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
