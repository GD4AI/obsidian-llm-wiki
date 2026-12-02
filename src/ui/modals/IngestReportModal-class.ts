// IngestReportModal — the structured report shown after a source file or a
// batch ingest finishes.
//
// Issue #1058 D1 rebuilt the presentation; the data it reads is unchanged.
// Before, the counts were sentences ("Created pages: 12 (8 entities + 4
// concepts)"), the page lists were unclickable strings, spacing came from five
// inline `style:` attributes, and one emoji carried the whole visual hierarchy.
//
// This class is now a thin shell on purpose. The decisions — which status the
// header claims, which numbers reach the strip, which sections exist, which
// rows are navigable — live in `ingest-report-view.ts` as plain data, because
// this file imports Obsidian's `Modal` and therefore cannot be instantiated by
// the test runner.

import { App, Modal, TFile } from 'obsidian';
import type { IngestReport } from '../../types';
import { TEXTS } from '../../texts';
import { getText } from '../../core/i18n';
import {
  applyReportModalClass,
  buildReportShell,
  renderActions,
  renderMetrics,
  renderSection,
} from './report-view';
import { buildIngestReportView } from './ingest-report-view';
import type { ReportStatus } from './report-view';

/** Rows shown per section before the "more" toggle appears. */
const VISIBLE_ROWS = 20;

export class IngestReportModal extends Modal {
  private report: IngestReport;
  private language: string;

  constructor(app: App, report: IngestReport, language: string = 'en') {
    super(app);
    this.report = report;
    this.language = language;
  }

  private t(key: string): string {
    return getText(this.language, key as keyof typeof TEXTS.en) || key;
  }

  /**
   * Open a page the report names.
   *
   * An entry that no longer resolves is ignored rather than reported: lint can
   * delete a page between the ingest and the click, and a Notice about a page
   * the user asked to open — not to be told about — would be noise.
   */
  private openTarget(path: string): void {
    const file = this.app.vault.getAbstractFileByPath(path);
    if (!(file instanceof TFile)) return;
    void this.app.workspace.getLeaf(false).openFile(file);
  }

  onOpen() {
    applyReportModalClass(this.modalEl, this.contentEl);

    const view = buildIngestReportView(this.report, key => this.t(key));
    const shell = buildReportShell(this.contentEl, {
      title: this.t('ingestReportTitle'),
      status: view.status,
      badge: view.badge,
      statusLabel: this.t(statusKeyOf(view.status)),
    });

    renderMetrics(shell.metrics, view.metrics);
    const more = (remaining: number) => this.t('reportMoreItems').replace('{count}', String(remaining));
    for (const section of view.sections) {
      // Every section collapses past the same threshold: a page list from one
      // note is short, but an ingest can create two hundred, and the bands
      // below it would then sit past a long scroll.
      renderSection(shell.body, section, target => { this.openTarget(target); },
        { initial: VISIBLE_ROWS, moreLabel: more });
    }

    renderActions(shell.footer, [
      // Same position as in the lint report: a dismissal sits at the trailing
      // edge whether it is the only action or the eleventh.
      { align: 'end', actions: [{ label: this.t('ingestReportClose'), onClick: () => { this.close(); }, primary: true }] },
    ]);
  }

  onClose() {
    this.contentEl.empty();
  }
}

/** The i18n key for the outcome announced to assistive tech. */
function statusKeyOf(status: ReportStatus): string {
  if (status === 'failure') return 'reportStatusFailed';
  if (status === 'partial') return 'reportStatusPartial';
  return 'reportStatusSuccess';
}
