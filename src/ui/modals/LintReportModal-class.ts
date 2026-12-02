// LintReportModal — the lint findings and the actions that fix them.
//
// Issue #1058 D1 rebuilt the presentation on the shared skeleton in
// `report-view.ts`, and moved the report from one markdown blob to a model.
//
// Before: `MarkdownRenderer` got `# title` + a summary line + eleven `##`
// sections as one string, inside a 50vh scroller. That rendered as Obsidian's
// reading view — big bold headings, plain bullets, no count badges, no severity
// marks — and the actions sat in a stack of unstyled button rows below it.
//
// Now: the title becomes the header, the summary becomes a lead line, and each
// section becomes its own band with a count badge and a severity bar, with its
// markdown rendered inside that band. The markdown per section is untouched, so
// the findings still read as written — what changed is that a section can now be
// found at a glance instead of scanned for.
//
// The actions keep their four-layer order: pre-flight (aliases, retag), the
// structural cause (polluted pages), the causality-ordered fixes (duplicates →
// dead links → orphans → empty pages), then Smart Fix All and schema analysis.

import { App, Modal, MarkdownRenderer, Component } from 'obsidian';
import { TEXTS } from '../../texts';
import type { LintFixCallbacks, LintCounts } from './types';
import type { LintReportModel, LintReportSection } from '../../wiki/lint/report-builder';
import {
  applyReportModalClass,
  buildReportShell,
  renderActions,
  renderEmptyState,
  renderSectionHeader,
  type ReportAction,
} from './report-view';
import { isSingleEmptyState, lintStatus, sectionBodyMarkdown } from './lint-report-view';

export class LintReportModal extends Modal {
  report: LintReportModel;
  fixCallbacks: LintFixCallbacks;
  counts: LintCounts;
  private language: string;
  private renderComponent: Component | null = null;

  constructor(
    app: App,
    report: LintReportModel,
    fixCallbacks: LintFixCallbacks,
    counts: LintCounts,
    language: string = 'en',
  ) {
    super(app);
    this.report = report;
    this.fixCallbacks = fixCallbacks;
    this.counts = counts;
    this.language = language;
  }

  onOpen() {
    const { contentEl } = this;
    this.renderComponent = new Component();
    this.renderComponent.load();

    const t = TEXTS[this.language as keyof typeof TEXTS] || TEXTS.en;
    applyReportModalClass(this.modalEl, contentEl);

    const shell = buildReportShell(contentEl, {
      title: this.report.title,
      status: lintStatus(this.counts),
      badge: t.lintLogReference ? `📋 ${t.lintLogReference}` : undefined,
      // The summary sentence stays as prose rather than becoming a metrics
      // strip: it is already localized in fourteen languages and carries every
      // count, so a strip would either repeat it or need eight new labels per
      // locale. It goes through the shell so it sits above the findings rather
      // than after the footer.
      lead: this.report.summary,
      statusLabel: t[lintStatusKey(lintStatus(this.counts))],
    });

    if (isSingleEmptyState(this.report)) {
      renderEmptyState(shell.body, this.report.sections[0].markdown.trim());
    } else {
      for (const section of this.report.sections) {
        this.renderReportSection(shell.body, section);
      }
    }

    renderActions(shell.footer, this.buildActions(t));
  }

  /** One findings group: heading, count badge, severity bar, then its markdown. */
  private renderReportSection(body: HTMLElement, section: LintReportSection): void {
    if (section.heading === null) {
      // A prose part other than the empty state (there is none today, but the
      // model allows one): render it as a note rather than inventing a heading.
      const div = body.createDiv({ cls: 'llm-wiki-report-section-note' });
      void MarkdownRenderer.render(this.app, section.markdown, div, '', this.renderComponent as Component);
      return;
    }

    // The heading is drawn as DOM, and the section's markdown is rendered
    // underneath it: the findings keep their own formatting while the band, the
    // count badge and the severity bar become scannable.
    // No count badge: every lint heading already carries its count in its own
    // text ("Pages missing aliases [12]"), so a badge beside it printed the
    // number twice.
    const wrap = renderSectionHeader(body, {
      title: section.heading,
      tone: section.tone,
    });
    // One class for every section body. An earlier version added an `is-nested`
    // variant for markdown that carried its own `##` headings; no section can,
    // because the heading is stripped before rendering, so the branch was dead.
    const mdHost = wrap.createDiv({ cls: 'llm-wiki-report-md' });
    void MarkdownRenderer.render(
      this.app,
      sectionBodyMarkdown(section),
      mdHost,
      '',
      this.renderComponent as Component,
    );
  }

  private buildActions(t: (typeof TEXTS)[keyof typeof TEXTS]): ReportAction[] {
    const actions: ReportAction[] = [];
    const close = (fn: () => void) => { fn(); this.close(); };

    // Layer 1: pre-flight operations, in one group
    if (this.counts.pagesMissingAliases > 0 && this.fixCallbacks.onCompleteAliases) {
      const label = t.lintAliasesCompleteBtn.replace('{count}', String(this.counts.pagesMissingAliases));
      actions.push({ label, title: label, onClick: () => close(() => this.fixCallbacks.onCompleteAliases?.()) });
    }
    if (this.counts.tagViolations > 0 && this.fixCallbacks.onRetagViolations) {
      const label = t.lintTagViolationRetagBtn.replace('{count}', String(this.counts.tagViolations));
      actions.push({ label, title: label, onClick: () => close(() => this.fixCallbacks.onRetagViolations?.()) });
    }

    // Layer 1b: the structural cause
    if (this.counts.pollutedPages > 0 && this.fixCallbacks.onFixPollutedPages) {
      const label = t.lintModalFixPolluted.replace('{count}', String(this.counts.pollutedPages));
      actions.push({ label, title: label, onClick: () => close(() => this.fixCallbacks.onFixPollutedPages?.()) });
    }

    // Layer 2: causality order — duplicates before the links they break, dead
    // links before the orphans they create.
    const fixable = [
      { count: this.counts.duplicates, cb: this.fixCallbacks.onMergeDuplicates, text: t.lintModalMergeDuplicates, destructive: false },
      { count: this.counts.deadLinks, cb: this.fixCallbacks.onFixDeadLinks, text: t.lintModalFixDeadLinks, destructive: false },
      { count: this.counts.orphans, cb: this.fixCallbacks.onLinkOrphans, text: t.lintModalLinkOrphans, destructive: false },
      { count: this.counts.emptyPages, cb: this.fixCallbacks.onFillEmptyPages, text: t.lintModalExpandEmpty, destructive: false },
      // Destructive: it removes pages rather than rewriting them.
      { count: this.counts.emptyPages, cb: this.fixCallbacks.onDeleteEmptyStubs, text: t.lintModalDeleteEmpty, destructive: true },
    ];
    for (const item of fixable) {
      if (item.count <= 0 || !item.cb) continue;
      const label = item.text.replace('{count}', String(item.count));
      const cb = item.cb;
      actions.push({ label, title: label, destructive: item.destructive, onClick: () => close(() => cb()) });
    }

    // Layer 3 + 4: the highlight action, then the independent analysis
    const totalFixable = this.counts.deadLinks + this.counts.emptyPages
      + this.counts.orphans + this.counts.duplicates + this.counts.pagesMissingAliases;
    if (totalFixable > 0 && this.fixCallbacks.onFixAll) {
      const label = t.lintModalFixAll.replace('{count}', String(totalFixable));
      actions.push({ label, title: label, primary: true, onClick: () => close(() => this.fixCallbacks.onFixAll?.()) });
    }
    if (this.fixCallbacks.onAnalyzeSchema) {
      actions.push({
        label: t.lintModalAnalyzeSchema,
        onClick: () => close(() => this.fixCallbacks.onAnalyzeSchema?.()),
      });
    }

    // Closing without acting is always available, and sits last.
    actions.push({ label: t.ingestReportClose, onClick: () => { this.close(); } });
    return actions;
  }

  onClose() {
    this.renderComponent?.unload();
    this.contentEl.empty();
  }
}

/** The i18n keys for the outcome announced to assistive tech. */
function lintStatusKey(status: ReturnType<typeof lintStatus>): 'reportStatusSuccess' | 'reportStatusPartial' | 'reportStatusFailed' {
  if (status === 'failure') return 'reportStatusFailed';
  if (status === 'partial') return 'reportStatusPartial';
  return 'reportStatusSuccess';
}
