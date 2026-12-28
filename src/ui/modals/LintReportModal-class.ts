// LintReportModal — the lint findings and the actions that fix them.
//
// Issue #1058 D1 rebuilt the presentation on the shared skeleton in
// `report-view.ts`, and moved the report from one markdown blob to a model.
//
// Three things the first pass got wrong, all fixed here:
//
// 1. It had no overview. The summary sentence carries every count, which was
//    the reason for skipping a metrics strip — but that reason weighed the cost
//    of translating eight new labels, not what the reader has to do. A sentence
//    is read; a strip is scanned. `LintCounts` already holds all eight numbers,
//    so the strip costs no extra computation, and each card jumps to the band
//    it counts.
// 2. The actions were one flat wrapped row. The four groups that exist in this
//    file were invisible to anyone reading the modal, so the order that matters
//    — duplicates before the links that merging them breaks — could only be
//    found in the source. Each group now has a title.
// 3. Buttons were capped at 180 px and ellipsised. A cap tuned for the ingest
//    report's single short button cut eleven long localized labels.

import { App, Modal, MarkdownRenderer, Component, TFile } from 'obsidian';
import { TEXTS } from '../../texts';
import { buildDuplicatePreview } from './duplicate-preview';
import type { LintFixCallbacks, LintCounts } from './types';
import type { LintReportModel, LintReportSection } from '../../wiki/lint/report-builder';
import {
  applyReportModalClass,
  buildReportShell,
  renderActions,
  renderEmptyState,
  renderMetrics,
  renderSectionHeader,
  scrollBodyTo,
  type ReportAction,
  type ReportActionGroup,
  type ReportShell,
} from './report-view';
import {
  buildLintMetrics,
  computeTotalFixable,
  isSingleEmptyState,
  lintStatus,
  orderSectionsForDisplay,
  quoteTargetForLink,
  sectionBodyMarkdown,
} from './lint-report-view';
import { ConfirmModal } from './ConfirmModal-class';
import { openQuoteInPage } from '../../platform/quote-locator';

export class LintReportModal extends Modal {
  report: LintReportModel;
  fixCallbacks: LintFixCallbacks;
  counts: LintCounts;
  private language: string;
  private renderComponent: Component | null = null;
  private readonly bodyBands = new Map<string, HTMLElement>();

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

    const status = lintStatus(this.counts);
    const shell = buildReportShell(contentEl, {
      title: this.report.title,
      status,
      badge: t.lintLogReference ? `📋 ${t.lintLogReference}` : undefined,
      // The summary sentence stays as prose alongside the strip rather than
      // becoming one. The strip answers "how much"; the sentence answers
      // "what kind of run was this", and the log keeps it either way.
      lead: this.report.summary,
      statusLabel: t[lintStatusKey(status)],
    });

    this.renderOverview(shell, t);
    this.renderFindings(shell);
    renderActions(shell.footer, this.buildActionGroups(t));
  }

  /**
   * The eight counts as cards, each one jumping to its band.
   *
   * Every count is shown, including the zeros: a card that disappears when it
   * reaches zero turns the strip into a different shape after every run, and
   * "duplicates 0" is information — it says the run checked and found none.
   */
  private renderOverview(shell: ReportShell, t: (typeof TEXTS)[keyof typeof TEXTS]): void {
    renderMetrics(shell.metrics, buildLintMetrics(this.counts, t));
    for (const card of Array.from(shell.metrics.querySelectorAll<HTMLElement>('[data-anchor]'))) {
      const anchor = card.getAttribute('data-anchor');
      if (anchor === null) continue;
      card.addEventListener('click', () => { scrollBodyTo(shell.body, anchor); });
    }
  }

  private renderFindings(shell: ReportShell): void {
    if (isSingleEmptyState(this.report)) {
      renderEmptyState(shell.body, this.report.sections[0].markdown.trim());
      return;
    }
    // Display order, not log order: severity first, and the generator's order
    // kept inside each severity band. The model is untouched, so `log.md` keeps
    // the byte-identical sequence the format fixtures pin.
    for (const section of orderSectionsForDisplay(this.report.sections)) {
      this.renderReportSection(shell.body, section);
    }
  }

  /** One findings group: heading, severity bar, then its markdown. */
  private renderReportSection(body: HTMLElement, section: LintReportSection): void {
    if (section.heading === null) {
      // A prose part other than the empty state (there is none today, but the
      // model allows one): render it as a note rather than inventing a heading.
      const div = body.createDiv({ cls: 'llm-wiki-report-section-note' });
      void MarkdownRenderer.render(this.app, section.markdown, div, '', this.renderComponent as Component);
      return;
    }

    // The heading is drawn as DOM and the section's markdown underneath it, so
    // the band, the severity bar and the anchor become scannable while the
    // findings keep their own formatting.
    // No count badge: every lint heading already carries its count in its own
    // text ("Pages missing aliases [12]"), so a badge printed the number twice.
    const wrap = renderSectionHeader(body, {
      title: section.heading,
      tone: section.tone,
      id: section.id,
    });
    this.bodyBands.set(section.id, wrap);
    const mdHost = wrap.createDiv({ cls: 'llm-wiki-report-md' });
    // #1058 item 9: a quote row prints its page as `[[…]]`, and Obsidian renders
    // that to a real internal link — so opening the page already worked. What
    // did not is landing on the quote, which needs the click to be ours. A
    // delegated listener on the host rather than a button per row: a page can
    // carry many ungrounded quotes, and a column of buttons is the visual noise
    // this report was rebuilt to remove.
    if (section.rowTargets !== undefined) {
      mdHost.addEventListener('click', event => { this.onRowLinkClick(event, section.id); });
    }
    void MarkdownRenderer.render(
      this.app,
      sectionBodyMarkdown(section),
      mdHost,
      '',
      this.renderComponent as Component,
    );
  }

  /**
   * A click inside a section whose rows carry targets: land on the quote.
   *
   * `quoteTargetForLink` decides from the anchor's text whether this was a row
   * link or some other link the row contains, and returns `null` for the latter
   * so Obsidian's own handling runs. Nothing is prevented until a target is
   * found, because a link inside the row may point somewhere the reader wants.
   */
  private onRowLinkClick(event: MouseEvent, sectionId: string): void {
    const target = event.target;
    const anchor = target instanceof Element ? target.closest('a.internal-link') : null;
    if (anchor === null) return;
    const row = quoteTargetForLink(
      this.report.sections,
      sectionId,
      anchor.getAttribute('data-href') ?? anchor.getAttribute('href') ?? anchor.textContent ?? '',
    );
    if (row === null || row.quote === undefined) return;
    event.preventDefault();
    void openQuoteInPage(this.app, row.pagePath, row.quote, async path => {
      const file = this.app.vault.getAbstractFileByPath(path);
      return file instanceof TFile ? this.app.vault.cachedRead(file) : '';
    });
  }

  /**
   * The actions, grouped by what a click does.
   *
   * Each group maps to one decision the reader makes: is the vault ready
   * (preparation), which kind of problem do I fix, or do I hand the whole run
   * to the plugin. Closing is not a group — it needs no title.
   */
  private buildActionGroups(t: (typeof TEXTS)[keyof typeof TEXTS]): ReportActionGroup[] {
    const close = (fn: () => void) => { fn(); this.close(); };
    const action = (
      label: string,
      icon: string,
      cb: (() => void) | undefined,
      extra?: { primary?: boolean; destructive?: boolean },
    ): ReportAction | null => (cb === undefined
      ? null
      : { label, icon, onClick: () => close(cb), ...extra });

    const preparation = [
      // Retag first: it repairs the vocabulary the other fixes read.
      action(t.lintTagViolationRetagBtn.replace('{count}', String(this.counts.tagViolations)),
        '🏷️', this.counts.tagViolations > 0 ? this.fixCallbacks.onRetagViolations : undefined),
      action(t.lintAliasesCompleteBtn.replace('{count}', String(this.counts.pagesMissingAliases)),
        '✍️', this.counts.pagesMissingAliases > 0 ? this.fixCallbacks.onCompleteAliases : undefined),
      // The structural cause behind the tag findings, so it sits with them.
      action(t.lintModalFixPolluted.replace('{count}', String(this.counts.pollutedPages)),
        '🧹', this.counts.pollutedPages > 0 ? this.fixCallbacks.onFixPollutedPages : undefined),
    ];

    // Causality order: duplicates before the links that merging them breaks,
    // dead links before the orphans they create, and the empty pages last
    // because the earlier fixes can empty a page.
    const fixes = [
      this.counts.duplicates > 0 && this.fixCallbacks.onMergeDuplicates !== undefined
        ? {
            label: t.lintModalMergeDuplicates.replace('{count}', String(this.counts.duplicates)),
            icon: '🔀',
            onClick: () => {
              const onMerge = this.fixCallbacks.onMergeDuplicates;
              if (!onMerge) return;
              const dupSection = this.report.sections.find(s => s.id === 'duplicates');
              const preview = buildDuplicatePreview(dupSection?.markdown, this.counts.duplicates);
              const baseBody = t.lintMergeConfirmBody.replace('{count}', String(this.counts.duplicates));
              const previewNote = preview.hidden > 0
                ? t.lintMergePreviewMore
                  .replace('{shown}', String(preview.items.length))
                  .replace('{total}', String(this.counts.duplicates))
                : undefined;
              new ConfirmModal(this.app, {
                title: t.lintModalMergeDuplicates.replace('{count}', String(this.counts.duplicates)),
                body: baseBody,
                previewItems: preview.items,
                previewNote,
                confirmText: t.lintModalMergeDuplicates.replace('{count}', String(this.counts.duplicates)),
                cancelText: t.cancelButton,
                onChoice: (confirmed) => {
                  if (!confirmed) return;
                  onMerge();
                  this.close();
                },
              }).open();
            },
          }
        : null,
      action(t.lintModalFixDeadLinks.replace('{count}', String(this.counts.deadLinks)),
        '🔗', this.counts.deadLinks > 0 ? this.fixCallbacks.onFixDeadLinks : undefined),
      action(t.lintModalLinkOrphans.replace('{count}', String(this.counts.orphans)),
        '🧭', this.counts.orphans > 0 ? this.fixCallbacks.onLinkOrphans : undefined),
      action(t.lintModalExpandEmpty.replace('{count}', String(this.counts.emptyPages)),
        '🌱', this.counts.emptyPages > 0 ? this.fixCallbacks.onFillEmptyPages : undefined),
      // Destructive: confirms via ConfirmModal before removing vault files (#1155).
      this.counts.emptyPages > 0 && this.fixCallbacks.onDeleteEmptyStubs !== undefined
        ? {
            label: t.lintModalDeleteEmpty.replace('{count}', String(this.counts.emptyPages)),
            icon: '🗑️',
            destructive: true,
            onClick: () => {
              const onDelete = this.fixCallbacks.onDeleteEmptyStubs;
              if (!onDelete) return;
              new ConfirmModal(this.app, {
                title: t.lintDeleteConfirmTitle,
                body: t.lintDeleteConfirmBody.replace('{count}', String(this.counts.emptyPages)),
                confirmText: t.lintDeleteConfirmYes,
                cancelText: t.cancelButton,
                destructive: true,
                onChoice: (confirmed) => {
                  if (!confirmed) return;
                  onDelete();
                  this.close();
                },
              }).open();
            },
          }
        : null,
    ];

    const totalFixable = computeTotalFixable(this.counts);
    // Both act on the whole vault at once, so they are one row: the report's
    // own bulk repair, and the analysis that says whether the bulk repair is
    // worth running.
    const bulk = [
      totalFixable > 0 && this.fixCallbacks.onFixAll !== undefined
        ? {
            label: t.lintModalFixAll.replace('{count}', String(totalFixable)),
            icon: '⚡',
            primary: true,
            onClick: () => {
              const onFixAll = this.fixCallbacks.onFixAll;
              if (!onFixAll) return;
              new ConfirmModal(this.app, {
                title: t.lintModalFixAll.replace('{count}', String(totalFixable)),
                body: t.lintFixAllConfirmBody.replace('{count}', String(totalFixable)),
                confirmText: t.lintModalFixAll.replace('{count}', String(totalFixable)),
                cancelText: t.cancelButton,
                onChoice: (confirmed) => {
                  if (!confirmed) return;
                  onFixAll();
                  this.close();
                },
              }).open();
            },
          }
        : null,
      action(t.lintModalAnalyzeSchema, '🔬', this.fixCallbacks.onAnalyzeSchema),
    ];

    const compact = (list: readonly (ReportAction | null)[]): ReportAction[] =>
      list.filter((item): item is ReportAction => item !== null);

    return [
      { title: t.reportGroupPreparation, actions: compact(preparation) },
      { title: t.reportGroupFixes, actions: compact(fixes) },
      { title: t.reportGroupBulk, actions: compact(bulk) },
      // Closing is not a thing to do to the vault, so it is not in the list of
      // things to do to the vault: its own row, trailing edge.
      { align: 'end', actions: [{ label: t.ingestReportClose, onClick: () => { this.close(); } }] },
    ];
  }

  onClose() {
    this.bodyBands.clear();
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
