// Shared structure for the report modals. Two classes use it today, Ingest and
// Lint; the Fix modal it was written for turned out to have no construction site
// and was deleted in the same change.
//
// Issue #1058 D1. Before this module each modal built its own heading, its own
// statistic lines and its own button row, so the same idea — "twelve pages
// created" — had three different shapes and none of them carried a visual
// hierarchy. Counts sat in sentences ("Created 12 pages (8 + 4)"), section
// headings were plain `<h3>`, page names were unclickable strings, and spacing
// came from scattered inline `style:` attributes that could not follow the
// theme.
//
// The shape here is always the same three bands:
//
//   ┌ header: status icon + title + optional badge ────────────┐
//   ├ metrics: labelled statistics, one row, visible on open ──┤
//   ├ body: scrolling sections of items ───────────────────────┤
//   └ footer: actions, pinned, never below the fold ───────────┘
//
// `min-height: 0` on the body is what makes the footer stay put: without it a
// flex child refuses to shrink below its content, and the action row is pushed
// out of view. The CSS in `styles.css` carries that, not this file.
//
// No inline styles. Every visual decision is a class so a theme can override
// it, and so `pnpm css-lint` can see it. The tones use Obsidian's own colour
// variables, which is why light and dark both work without a second rule set.

/** Severity shared by the metric strip, section headers and item rows. */
export type ReportTone = 'neutral' | 'success' | 'warning' | 'danger';

/** One labelled number in the metrics strip. */
export interface MetricStat {
  /** Short label under the number. Localized by the caller. */
  readonly label: string;
  readonly value: number;
  readonly tone?: ReportTone;
  /**
   * Optional qualifier under the label. The ingest report used to print
   * "Created 12 pages (8 + 4)"; dropping the breakdown to fit a card would
   * have been a regression, so it rides here instead of being lost.
   */
  readonly detail?: string;
  /**
   * Scrolls the body to the section this number counts.
   *
   * Without it the strip is decoration: it tells the reader "41 dead links" and
   * then makes them hunt through eleven bands for the one that says so.
   */
  readonly anchor?: string;
}

/** One row inside a section. */
export interface ReportItem {
  /** Primary text — a page name or a finding title. Localized/pre-formatted. */
  readonly label: string;
  /** Secondary text shown muted on the same row. */
  readonly detail?: string;
  /**
   * Explicit hint for how `detail` renders: `'path'` stays compact single-line
   * monospace with ellipsis; `'prose'` wraps cleanly even if it contains `/`.
   */
  readonly detailKind?: 'path' | 'prose';
  /**
   * Vault path this row points at. When present the row is rendered as a
   * button so the user can open the page, by keyboard as well as by mouse.
   */
  readonly target?: string;
  readonly tone?: ReportTone;
}

/** One group of rows, with a heading and a count badge. */
export interface ReportSection {
  readonly title: string;
  readonly tone?: ReportTone;
  readonly items: readonly ReportItem[];
  /**
   * Prose printed under the rows. Some sections explain rather than list —
   * the guidance after failed items, the package counts after embedded
   * images — and those sentences belong to the section, not to a fabricated
   * row that would render with a bullet-less empty label.
   */
  readonly note?: string;
  /**
   * One action that belongs to the section rather than to the modal — copying a
   * failure reason, for instance. It sits inside the band because that is where
   * the text it acts on is; a footer button would put the copy far from the
   * thing being copied.
   */
  readonly action?: { readonly label: string; readonly onActivate: (button?: HTMLButtonElement) => void };
}

/**
 * One button in the action area.
 *
 * There is no `title` field any more. A label was the only thing that needed
 * one, because it was capped at 180 px and ellipsised; labels are now laid out
 * to their own content and wrap inside the button, so there is nothing left to
 * reveal on hover.
 */
export interface ReportAction {
  readonly label: string;
  readonly onClick: () => void;
  /**
   * A glyph shown before the label. Kept out of the i18n strings on purpose:
   * an emoji is not translatable text, and baking it into fourteen message
   * files means the next translator who retypes a line silently drops it —
   * which is what happened when two of eleven labels carried one and nine did
   * not.
   */
  readonly icon?: string;
  /** Renders with Obsidian's `mod-cta` emphasis. At most one per group. */
  readonly primary?: boolean;
  /**
   * The action removes something. Obsidian's `mod-warning` marks it so it does
   * not read as one more safe button — the lint footer offers "Expand empty
   * pages" and "Delete empty stubs" side by side, from the same count.
   */
  readonly destructive?: boolean;
}

/**
 * One titled row of the action area.
 *
 * The lint report offers up to eleven actions. Written as one flat wrapped row,
 * four groups of intent — pre-flight, structural cause, causality-ordered
 * fixes, bulk — became an undifferentiated block, and the order that matters
 * (duplicates before the links merging them breaks) was invisible. A titled
 * group makes the order readable instead of merely true.
 */
export interface ReportActionGroup {
  /** Omitted for the trailing group, which needs no explanation. */
  readonly title?: string;
  readonly actions: readonly ReportAction[];
  /**
   * `end` pushes the row to the trailing edge.
   *
   * Group rows start at the same edge as their title, because the title labels
   * them. A row of one dismissal is not labelled by anything, and a lone
   * left-aligned Close reads as one more item in the list of things to do; at
   * the trailing edge it reads as leaving.
   */
  readonly align?: 'start' | 'end';
}

/** Which of the three states the run ended in. Drives the header icon. */
export type ReportStatus = 'success' | 'partial' | 'failure';

/** Class on both `modalEl` and `contentEl`, so themes can size the modal. */
export const REPORT_MODAL_CLASS = 'llm-wiki-report-modal';

const STATUS_ICON: Record<ReportStatus, string> = {
  success: '✅',
  partial: '⚠️',
  failure: '❌',
};

/** Fallback only: every caller passes a localized label. */
const STATUS_LABEL_EN: Record<ReportStatus, string> = {
  success: 'Completed',
  partial: 'Completed with problems',
  failure: 'Failed',
};

const STATUS_TONE: Record<ReportStatus, ReportTone> = {
  success: 'success',
  partial: 'warning',
  failure: 'danger',
};

/** Class suffix for a tone. `neutral` intentionally carries no class. */
function toneClass(tone: ReportTone | undefined): string {
  if (tone === undefined || tone === 'neutral') return '';
  return ` is-${tone}`;
}

export interface ReportShell {
  /** Where {@link renderMetrics} writes. Always present, may stay empty. */
  readonly metrics: HTMLElement;
  /** The scrolling region. Where sections and empty states go. */
  readonly body: HTMLElement;
  /** Where {@link renderActions} writes. Outside the scrolling region. */
  readonly footer: HTMLElement;
}

/**
 * Build the three-band skeleton and return the three hosts.
 *
 * The caller renders the bands in any order but must call all of them inside
 * `onOpen`, because Obsidian empties `contentEl` between opens.
 */
export function buildReportShell(
  contentEl: HTMLElement,
  opts: {
    readonly title: string;
    readonly status?: ReportStatus;
    readonly badge?: string;
    /**
     * One line of context between the metrics and the findings.
     *
     * Passed in here rather than appended by the caller because the bands are
     * flex children: a caller that appends after this function returns lands
     * *below the footer*, which is what the lint modal did on its first pass.
     */
    readonly lead?: string;
    /** Localized outcome, announced to assistive tech. */
    readonly statusLabel?: string;
  },
): ReportShell {
  const status = opts.status ?? 'success';

  const header = contentEl.createDiv({
    cls: `llm-wiki-report-header${toneClass(STATUS_TONE[status])}`,
    // The icon is hidden from assistive tech because a spoken "white heavy check
    // mark" is noise, and the visible title is the report's name rather than the
    // outcome — so the outcome itself has to be said here or not at all.
    attr: { 'aria-label': opts.statusLabel ?? STATUS_LABEL_EN[status] },
  });
  header.createSpan({
    cls: 'llm-wiki-report-status-icon',
    text: STATUS_ICON[status],
    attr: { 'aria-hidden': 'true' },
  });
  header.createEl('h2', { cls: 'llm-wiki-report-title', text: opts.title });
  if (opts.badge !== undefined && opts.badge.length > 0) {
    header.createSpan({ cls: 'llm-wiki-report-badge', text: opts.badge });
  }

  // Created collapsed: `renderMetrics` removes `is-empty` when it has something
  // to show. Without this, a modal that never calls it — the lint report — keeps
  // an empty grid contributing its margin as a blank band under the header.
  const metrics = contentEl.createDiv({ cls: 'llm-wiki-metrics-strip is-empty' });
  if (opts.lead !== undefined && opts.lead.length > 0) {
    contentEl.createEl('p', { cls: 'llm-wiki-report-lead', text: opts.lead });
  }
  const body = contentEl.createDiv({ cls: 'llm-wiki-report-body' });
  const footer = contentEl.createDiv({ cls: 'llm-wiki-report-footer' });

  return { metrics, body, footer };
}

/**
 * Render the first-screen statistics. Replaces a metric host's content, so a
 * second call on the same host does not duplicate the row.
 *
 * An empty list leaves the host empty rather than rendering an empty grid: a
 * zero-height strip costs nothing, while four empty boxes read as four
 * failures.
 */
export function renderMetrics(host: HTMLElement, stats: readonly MetricStat[]): void {
  host.empty();
  if (stats.length === 0) {
    host.addClass('is-empty');
    return;
  }
  host.removeClass('is-empty');
  for (const stat of stats) {
    const anchor = stat.anchor;
    // A card that jumps somewhere is a control, so it is a button and not a div
    // with a handler: Tab has to reach it and Enter has to fire it.
    const cell = anchor === undefined
      ? host.createDiv({ cls: `llm-wiki-metric-stat${toneClass(stat.tone)}` })
      : host.createEl('button', {
          cls: `llm-wiki-metric-stat is-nav${toneClass(stat.tone)}`,
          attr: { type: 'button', 'data-anchor': anchor },
        });
    cell.createSpan({ cls: 'llm-wiki-metric-value', text: String(stat.value) });
    cell.createSpan({ cls: 'llm-wiki-metric-label', text: stat.label });
    if (stat.detail !== undefined && stat.detail.length > 0) {
      cell.createSpan({ cls: 'llm-wiki-metric-detail', text: stat.detail });
    }
  }
}

/**
 * Scroll the body so one section starts at the top of the band.
 *
 * `scrollIntoView` is not used: it scrolls every scrollable ancestor, including
 * the modal frame, so on a short viewport the header moves instead of the body.
 */
export function scrollBodyTo(body: HTMLElement, anchor: string): boolean {
  // `querySelector<HTMLElement>` narrows without a runtime test. An
  // `instanceof HTMLElement` here tripped `obsidianmd/prefer-instanceof`, whose
  // suggested `.instanceOf()` exists only on Obsidian's patched prototypes — so
  // the fix is not to patch the test DOM but to not need the check.
  const target = body.querySelector<HTMLElement>(`[data-section="${anchor}"]`);
  if (target === null) return false;
  body.scrollTop = target.offsetTop - body.offsetTop;
  // The return value is what makes this testable: jsdom reports every offset as
  // 0 and ignores the assignment, so a test can only assert that the band was
  // resolved — claiming a pixel moved there would be a false green.
  return true;
}

/**
 * Render one section of rows.
 *
 * Returns `false` and touches nothing when the section has no items, so callers
 * can pass every possible section unconditionally instead of guarding each one.
 * An empty heading with no rows under it was a defect of the previous layout:
 * it told the user "Orphans" and then showed nothing.
 */
export function renderSectionHeader(
  body: HTMLElement,
  section: { readonly title: string; readonly tone?: ReportTone; readonly count?: number; readonly id?: string },
): HTMLElement {
  const wrap = body.createDiv({
    cls: `llm-wiki-report-section${toneClass(section.tone)}`,
    attr: section.id === undefined ? {} : { 'data-section': section.id },
  });
  const head = wrap.createDiv({ cls: 'llm-wiki-report-section-head' });
  head.createSpan({
    cls: 'llm-wiki-report-section-title',
    text: section.title,
    attr: { role: 'heading', 'aria-level': '3' },
  });
  // Optional because several headings already carry the number in their own
  // text — the whole lint report is built that way — and a badge beside
  // "Pages missing aliases [12]" printed "12" twice on every lint heading.
  if (section.count !== undefined) {
    head.createSpan({ cls: 'llm-wiki-report-section-count', text: String(section.count) });
  }
  return wrap;
}

export interface CollapseOptions {
  /** Rows shown before the toggle appears. */
  readonly initial: number;
  /** Label for the toggle, given how many rows it would reveal. */
  readonly moreLabel: (remaining: number) => string;
}

export function renderSection(
  body: HTMLElement,
  section: ReportSection,
  onOpenTarget?: (target: string) => void,
  collapse?: CollapseOptions,
): boolean {
  // A section with no rows is not necessarily empty: three of the ingest
  // report's sections carry only a note. Returning here drew nothing for them,
  // so a failed ingest showed a ❌ header and no reason at all.
  const hasNote = section.note !== undefined && section.note.length > 0;
  if (section.items.length === 0 && !hasNote) return false;

  const wrap = renderSectionHeader(body, {
    title: section.title,
    tone: section.tone,
    count: section.items.length,
  });

  const list = wrap.createEl('ul', { cls: 'llm-wiki-report-items', attr: { role: 'list' } });
  // A 200-page ingest is 200 rows in one scroller, and the four bands under it
  // are then unreachable without a long scroll. Past the threshold the extra
  // rows start hidden behind one toggle; nothing is lost, and the band above
  // stays visible.
  const hiddenFrom = collapse === undefined || section.items.length <= collapse.initial
    ? Number.POSITIVE_INFINITY
    : collapse.initial;
  for (const [index, item] of section.items.entries()) {
    // Destructured into locals so TypeScript narrows both without an
    // assertion: a compound condition on `item.target` does not narrow the
    // property inside the branch, and casting to silence that hides the check.
    const { target } = item;
    const open = onOpenTarget;
    const isLinkRow = target !== undefined && open !== undefined;

    const hasDetail = item.detail !== undefined && item.detail.length > 0;
    const isPathDetail = hasDetail
      ? (item.detailKind !== undefined ? item.detailKind === 'path' : item.detail.includes('/'))
      : false;
    const isProseRow = hasDetail && !isPathDetail;

    // `is-link-row` is what keeps a theme fill from appearing behind an
    // accent-coloured label: the row hover background is scoped to rows that
    // are not links, and the label carries its own hover underline instead.
    const row = list.createEl('li', {
      cls: `llm-wiki-report-item${toneClass(item.tone ?? section.tone)}${isLinkRow ? ' is-link-row' : ''}${isProseRow ? ' is-prose-row' : ''}`,
      attr: { role: 'listitem' },
    });
    // Hidden by CSS, not removed: the toggle reveals rows without re-rendering,
    // and a link row keeps its handler when it comes back.
    if (index >= hiddenFrom) row.addClass('is-collapsed');

    if (isLinkRow) {
      // A button, not a span with a click handler: this row has to be
      // reachable by Tab and activatable by Enter, and Obsidian's own list
      // rows do the same.
      const label = row.createEl('button', {
        cls: 'llm-wiki-report-item-label is-target',
        text: item.label,
        // Hover reveals the full vault path (when `detail` shows only the parent
        // directory) or full label if truncated (#1155).
        attr: { type: 'button', title: target },
      });
      label.addEventListener('click', () => { open(target); });
    } else {
      row.createSpan({
        cls: 'llm-wiki-report-item-label',
        text: item.label,
        attr: { title: item.label },
      });
    }

    if (hasDetail && item.detail !== undefined) {
      row.createSpan({
        cls: `llm-wiki-report-item-detail${isPathDetail ? ' is-path' : ''}`,
        text: item.detail,
        attr: { title: isPathDetail && target !== undefined ? target : item.detail },
      });
    }
  }

  if (hiddenFrom !== Number.POSITIVE_INFINITY) {
    const remaining = section.items.length - hiddenFrom;
    const toggle = wrap.createEl('button', {
      cls: 'llm-wiki-report-more',
      text: collapse === undefined ? '' : collapse.moreLabel(remaining),
      attr: { type: 'button', 'aria-expanded': 'false' },
    });
    toggle.addEventListener('click', () => {
      toggle.setAttribute('aria-expanded', 'true');
      for (const row of Array.from(list.children)) row.removeClass('is-collapsed');
      toggle.remove();
    });
  }

  if (section.note !== undefined && section.note.length > 0) {
    wrap.createDiv({ cls: 'llm-wiki-report-section-note', text: section.note });
  }
  const action = section.action;
  if (action !== undefined) {
    const button = wrap.createEl('button', {
      cls: 'llm-wiki-report-section-action',
      text: action.label,
      attr: { type: 'button' },
    });
    button.addEventListener('click', () => { action.onActivate(button); });
  }
  return true;
}

/** The "nothing to report" state. One muted line, centred, no boxes. */
export function renderEmptyState(body: HTMLElement, text: string): void {
  body.createDiv({ cls: 'llm-wiki-report-empty', text });
}

/**
 * Render the action area as titled groups.
 *
 * Every label is laid out to its own content and wraps inside the button. The
 * previous version capped a button at 180 px and ellipsised past it — a cap
 * tuned for the ingest report's single short button, then applied to eleven
 * long localized labels, one of which (`🏷️ 用 LLM 重新打标签（43 个页面）`) is
 * about 290 px wide. It arrived clipped, and the `title` tooltip added
 * afterwards patched a self-inflicted cut: a control that must be hovered to be
 * read is not a control.
 */
export function renderActions(footer: HTMLElement, groups: readonly ReportActionGroup[]): void {
  for (const group of groups) {
    if (group.actions.length === 0) continue;
    const section = footer.createDiv({ cls: 'llm-wiki-report-action-group' });
    if (group.title !== undefined) {
      section.createDiv({ cls: 'llm-wiki-report-action-group-title', text: group.title });
    }
    const row = section.createDiv({
      cls: `llm-wiki-report-action-row${group.align === 'end' ? ' is-align-end' : ''}`,
    });
    for (const action of group.actions) {
      const emphasis = action.primary === true ? ' mod-cta' : action.destructive === true ? ' mod-warning' : '';
      const btn = row.createEl('button', {
        cls: `llm-wiki-report-action${emphasis}`,
        attr: { type: 'button' },
      });
      // Set as text, never as markup: the label comes from a translation file,
      // and a stray angle bracket must not become HTML.
      btn.setText(action.icon === undefined ? action.label : `${action.icon} ${action.label}`);
      btn.addEventListener('click', () => { action.onClick(); });
    }
  }
}

/**
 * Add the modal class to both elements. Obsidian puts `modalEl` outside the
 * content pane, so a width rule on `contentEl` alone does not reach the frame.
 */
export function applyReportModalClass(modalEl: HTMLElement, contentEl: HTMLElement): void {
  modalEl.addClass(REPORT_MODAL_CLASS);
  contentEl.addClass(REPORT_MODAL_CLASS);
}
