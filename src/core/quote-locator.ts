// Issue #1058 item 9 — finding the line a lint quote sits on.
//
// The lint report already renders `- [[page]]…: "quote"`, and Obsidian's
// markdown renderer turns `[[page]]` into a real internal link, so clicking a
// row opens the page today. What it cannot do is open the page at the line the
// quote is on, and that is the whole of the remaining gap.
//
// This module is the pure half: given the page's text and a quote, say which
// line to show. No I/O, no Obsidian API, so the cases that matter — punctuation
// drift, ellipses the report inserted, a page edited since the scan, a quote
// that only matches in a different page — are testable as data.

import { TFile } from 'obsidian';
import type { App } from 'obsidian';

/**
 * Shortest folded quote that counts as a locator.
 *
 * `the` folds to three characters and matches the first `the` on most pages;
 * landing there is indistinguishable from a working jump, which is worse than
 * reporting no match. Real quotes from the lint scanner are whole mention
 * lines, so the floor costs nothing in practice.
 */
const MIN_LOCATABLE_CHARS = 8;

/** One line-oriented match result. */
export interface QuoteLocation {
  /** 0-based line index in the content that was searched. */
  line: number;
  /** Offset of the match's first character, for a precise editor position. */
  offset: number;
  /** How the match was found, so a caller can report a weaker result honestly. */
  via: 'exact' | 'normalized';
}

/**
 * Fold text until only letters and digits separate words.
 *
 * Same shape as the lint scanner's `normalizeQuote` (lower-case, drop
 * everything that is not a letter, a digit or a space, collapse runs of
 * space). It is duplicated rather than imported because the scanner's copy is
 * private to `lint/utils.ts` and importing it from `core/` would point the
 * dependency the wrong way: the locator is a reader, not part of the scan.
 */
function fold(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Line starts, so an offset can become a line number without splitting twice. */
function lineStarts(content: string): number[] {
  const starts = [0];
  for (let i = 0; i < content.length; i++) {
    if (content[i] === '\n') starts.push(i + 1);
  }
  return starts;
}

function lineOf(starts: readonly number[], offset: number): number {
  let low = 0;
  let high = starts.length - 1;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (starts[mid] <= offset) low = mid;
    else high = mid - 1;
  }
  return low;
}

/**
 * Find where `quote` appears in `content`.
 *
 * Two passes, cheapest first:
 *
 * 1. **exact** — the quote as written. Hits when the report kept the source's
 *    own punctuation, which is the common case because the scanner stores the
 *    mention line verbatim.
 * 2. **normalized** — both sides folded to letters and digits. Covers what the
 *    first pass misses: a curly apostrophe against a straight one, a dash
 *    against a hyphen, doubled spaces, and the ellipsis a truncation appended.
 *
 * Returns `null` when neither pass finds it. That is a real outcome, not an
 * error: the page may have been edited since the scan, or the quote may live in
 * a different page than the one the row names. The caller opens the page at the
 * top and says so rather than pretending.
 */
export function locateQuoteInContent(content: string, quote: string): QuoteLocation | null {
  const needle = quote.trim();
  if (needle.length === 0 || content.length === 0) return null;

  // A quote too short to identify anything is not a locator. `MIN_LOCATABLE_CHARS`
  // is measured on the folded form, so punctuation does not count towards it: a
  // three-letter word that happens to appear on line 12 is not where the reader
  // asked to land, and opening there would look like a successful jump.
  if (fold(needle).length < MIN_LOCATABLE_CHARS) return null;

  const exact = content.indexOf(needle);
  if (exact >= 0) {
    return { line: lineOf(lineStarts(content), exact), offset: exact, via: 'exact' };
  }

  // Normalized: fold the whole document and the needle, then map the folded
  // offset back to a position in the original text. Folding removes characters,
  // so the two offsets differ; building a per-character map is the price of a
  // correct answer, and it is linear.
  // One candidate, because folding already drops what an ellipsis adds: `…` and
  // `...` are not letters or digits, so `fold('…the same figure…')` and
  // `fold('…the same figure')` are the same string. A second "prefix" candidate
  // was written here first and a mutant proved it unreachable.
  const foldedQuote = fold(needle);
  if (foldedQuote.length < MIN_LOCATABLE_CHARS) return null;

  const map: number[] = [];
  let folded = '';
  let pendingSpace = false;
  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    const lower = ch.toLowerCase();
    const isWord = /[\p{L}\p{N}]/u.test(lower);
    if (isWord) {
      if (pendingSpace && folded.length > 0) {
        // The folded space is not a character of `content`; it maps to the
        // current position so a match that starts right after it still lands on
        // a real line.
        folded += ' ';
        map.push(i);
      }
      pendingSpace = false;
      folded += lower;
      map.push(i);
    } else if (folded.length > 0) {
      pendingSpace = true;
    }
  }

  const hit = folded.indexOf(foldedQuote);
  if (hit < 0) return null;
  const offset = map[hit] ?? 0;
  return { line: lineOf(lineStarts(content), offset), offset, via: 'normalized' };
}

/**
 * What `openQuoteInPage` needs.
 *
 * `pick<App, 'workspace' | 'vault'>` rather than a hand-written structural type:
 * `getLeaf` is an overload pair and `openFile` takes `TFile` + `OpenViewState`,
 * so any narrower shape is rejected by `strictFunctionTypes` for being *wider*
 * than the real one — a caller handing us `App` would be passing something that
 * accepts less than we promised to give it. Naming the real members keeps the
 * guard honest and needs no cast at the call site.
 */
export interface OpenAtLineContext {
  workspace: App['workspace'];
  vault: App['vault'];
}

/**
 * Open a vault page and put the cursor on the line a quote sits on.
 *
 * Returns the outcome rather than throwing, because every failure here is one a
 * caller should report and nothing else: the file was renamed since the scan,
 * the page was edited so the quote is gone, or `openFile` refused. A thrown
 * error would turn a navigation miss into a broken button.
 *
 * `openFile`'s editor state is passed for the editor view; a reader in reading
 * mode still lands on the page, which is the honest half-result and the reason
 * the return value distinguishes `opened` from `located`.
 */
export async function openQuoteInPage(
  app: OpenAtLineContext,
  pagePath: string,
  quote: string,
  readFile: (path: string) => Promise<string>,
): Promise<'located' | 'opened' | 'file-missing' | 'quote-missing'> {
  // `getAbstractFileByPath` returns `TAbstractFile | null`, and only a `TFile`
  // has content to search. A folder at that path is not the page the row named,
  // so it takes the same branch as a rename.
  const file = app.vault.getAbstractFileByPath(pagePath);
  if (!(file instanceof TFile)) return 'file-missing';

  // A read failure is not a reason to refuse navigation: open the page and let
  // the reader find the quote themselves, which is why the catch yields null
  // rather than rethrowing.
  const line = await readFile(pagePath)
    .then(content => locateQuoteInContent(content, quote)?.line ?? null)
    .catch(() => null);

  const leaf = app.workspace.getLeaf(false);
  if (line === null) {
    await leaf.openFile(file);
    return 'quote-missing';
  }
  await leaf.openFile(file, { eState: { line } });
  return 'located';
}
