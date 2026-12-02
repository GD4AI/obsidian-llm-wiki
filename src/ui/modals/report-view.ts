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
}

/** One row inside a section. */
export interface ReportItem {
  /** Primary text — a page name or a finding title. Localized/pre-formatted. */
  readonly label: string;
  /** Secondary text shown muted on the same row. */
  readonly detail?: string;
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
}

/** One button in the pinned footer. */
export interface ReportAction {
  readonly label: string;
  readonly onClick: () => void;
  /** Renders with Obsidian's `mod-cta` emphasis. At most one per footer. */
  readonly primary?: boolean;
  /**
   * Full label for the tooltip. Chinese and Thai labels overflow 180 px, so
   * the visible text is ellipsised and this carries the whole string.
   */
  readonly title?: string;
  /**
   * The action removes something. Obsidian's `mod-warning` marks it so it does
   * not read as one more safe button — the lint footer offers "Expand empty
   * pages" and "Delete empty stubs" side by side, from the same count.
   */
  readonly destructive?: boolean;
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
    const cell = host.createDiv({ cls: `llm-wiki-metric-stat${toneClass(stat.tone)}` });
    cell.createSpan({ cls: 'llm-wiki-metric-value', text: String(stat.value) });
    cell.createSpan({ cls: 'llm-wiki-metric-label', text: stat.label });
    if (stat.detail !== undefined && stat.detail.length > 0) {
      cell.createSpan({ cls: 'llm-wiki-metric-detail', text: stat.detail });
    }
  }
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
  section: { readonly title: string; readonly tone?: ReportTone; readonly count?: number },
): HTMLElement {
  const wrap = body.createDiv({ cls: `llm-wiki-report-section${toneClass(section.tone)}` });
  const head = wrap.createDiv({ cls: 'llm-wiki-report-section-head' });
  head.createSpan({ cls: 'llm-wiki-report-section-title', text: section.title });
  // Optional because several headings already carry the number in their own
  // text — the whole lint report is built that way — and a badge beside
  // "Pages missing aliases [12]" printed "12" twice on every lint heading.
  if (section.count !== undefined) {
    head.createSpan({ cls: 'llm-wiki-report-section-count', text: String(section.count) });
  }
  return wrap;
}

export function renderSection(
  body: HTMLElement,
  section: ReportSection,
  onOpenTarget?: (target: string) => void,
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
  for (const item of section.items) {
    // Destructured into locals so TypeScript narrows both without an
    // assertion: a compound condition on `item.target` does not narrow the
    // property inside the branch, and casting to silence that hides the check.
    const { target } = item;
    const open = onOpenTarget;
    const isLinkRow = target !== undefined && open !== undefined;

    // `is-link-row` is what keeps a theme fill from appearing behind an
    // accent-coloured label: the row hover background is scoped to rows that
    // are not links, and the label carries its own hover underline instead.
    const row = list.createEl('li', {
      cls: `llm-wiki-report-item${toneClass(item.tone ?? section.tone)}${isLinkRow ? ' is-link-row' : ''}`,
      attr: { role: 'listitem' },
    });

    if (isLinkRow) {
      // A button, not a span with a click handler: this row has to be
      // reachable by Tab and activatable by Enter, and Obsidian's own list
      // rows do the same.
      const label = row.createEl('button', {
        cls: 'llm-wiki-report-item-label is-target',
        text: item.label,
        // The label is ellipsised when the row is narrow, and CSS truncation
        // does not change the accessible name — but a sighted reader loses the
        // words, so the full string travels in the tooltip.
        attr: { type: 'button', title: item.label },
      });
      label.addEventListener('click', () => { open(target); });
    } else {
      row.createSpan({ cls: 'llm-wiki-report-item-label', text: item.label });
    }

    if (item.detail !== undefined && item.detail.length > 0) {
      // Obsidian renders a path better monospaced, but the detail is not
      // always a path (a failure reason is prose), so the class carries the
      // muted colour and only the `is-path` variant switches the font.
      const looksLikePath = item.detail.includes('/');
      row.createSpan({
        cls: `llm-wiki-report-item-detail${looksLikePath ? ' is-path' : ''}`,
        text: item.detail,
        attr: { title: item.detail },
      });
    }
  }

  if (section.note !== undefined && section.note.length > 0) {
    wrap.createDiv({ cls: 'llm-wiki-report-section-note', text: section.note });
  }
  return true;
}

/** The "nothing to report" state. One muted line, centred, no boxes. */
export function renderEmptyState(body: HTMLElement, text: string): void {
  body.createDiv({ cls: 'llm-wiki-report-empty', text });
}

/** Width at which the footer label starts to ellipsise, in Latin characters. */
const TOOLTIP_WIDTH_THRESHOLD = 24;

/**
 * Rough rendered width of a label, in Latin-character units.
 *
 * Counting code points is not enough: a CJK or Hangul glyph occupies about two
 * Latin advances, and a Thai glyph carries vowels and tone marks that do not
 * add code points but do add width. The first version of this function compared
 * `label.length` and therefore gave no tooltip to a 21-character Chinese button
 * label that is roughly twice as wide as the 24 Latin characters the threshold
 * was picked for. This approximation is what makes the tooltip follow the same
 * decision the CSS makes.
 */
function labelWidth(label: string): number {
  let width = 0;
  for (const ch of label) {
    const code = ch.codePointAt(0) ?? 0;
    const wide =
      (code >= 0x1100 && code <= 0x115f) ||   // Hangul Jamo
      (code >= 0x2e80 && code <= 0xa4cf) ||   // CJK radicals … Yi
      (code >= 0xac00 && code <= 0xd7a3) ||   // Hangul syllables
      (code >= 0xf900 && code <= 0xfaff) ||   // CJK compatibility ideographs
      (code >= 0xfe30 && code <= 0xfe6f) ||   // CJK compatibility forms
      (code >= 0xff00 && code <= 0xff60) ||   // Fullwidth forms
      (code >= 0xffe0 && code <= 0xffe6) ||
      (code >= 0x0e00 && code <= 0x0e7f);     // Thai
    width += wide ? 2 : 1;
  }
  return width;
}

/**
 * Render the pinned action row. The label is ellipsised past 180 px because a
 * Chinese or Thai label runs far past it, and `title` carries the full string
 * so the meaning survives the truncation.
 */
export function renderActions(footer: HTMLElement, actions: readonly ReportAction[]): void {
  for (const action of actions) {
    const emphasis = action.primary === true ? ' mod-cta' : action.destructive === true ? ' mod-warning' : '';
    const btn = footer.createEl('button', {
      cls: `llm-wiki-btn-ellipsis${emphasis}`,
      text: action.label,
      attr: { type: 'button' },
    });
    btn.addEventListener('click', () => { action.onClick(); });
    const tooltip = action.title
      ?? (labelWidth(action.label) > TOOLTIP_WIDTH_THRESHOLD ? action.label : undefined);
    if (tooltip !== undefined) btn.setAttribute('title', tooltip);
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
