// Issue #1058 item 9 — locating a lint quote inside the page it names.
//
// The lint report's `ungroundedQuotes` rows carry the quote verbatim, so the
// locator's job is to find that text in the page and say which line it is on.
// The cases below are the ones that actually occur: the quote carries the
// source's own punctuation or it does not; the report truncated it with an
// ellipsis; the page was edited since the scan; the quote is not in this page at
// all (a legacy row with no source link searched every source).

import { describe, expect, it } from 'vitest';
import { TFile } from 'obsidian';
import { locateQuoteInContent } from '../../core/quote-locator';
import { openQuoteInPage, type OpenAtLineContext } from '../../platform/quote-locator';

const PAGE = [
  '---',
  'type: source',
  '---',
  '',
  '# Klotho',
  '',
  '## Key Entities',
  '',
  '- **Klotho** — a protein that extends lifespan when overexpressed.',
  '',
  '## Core Content',
  '',
  'Klotho is named after one of the Fates, “the spinner” — the one who spins',
  'the thread of life. The name was chosen deliberately.',
  '',
  'A second paragraph mentions  the same figure with doubled  spaces.',
  '',
].join('\n');

describe('locateQuoteInContent — exact', () => {
  it('finds a quote as written and reports its line', () => {
    const found = locateQuoteInContent(PAGE, 'Klotho is named after one of the Fates');
    expect(found).not.toBeNull();
    expect(found?.via).toBe('exact');
    expect(found?.line).toBe(12);
  });

  it('returns an offset that points at the match, not at the line start', () => {
    const quote = 'The name was chosen deliberately.';
    const found = locateQuoteInContent(PAGE, quote);
    expect(found).not.toBeNull();
    expect(PAGE.slice(found!.offset, found!.offset + quote.length)).toBe(quote);
  });

  it('trim the quote before the exact pass, so padding does not demote it', () => {
    // The scanner stores the mention line verbatim, but the report's template puts
    // it inside quotes and a hand-edited call site may pass padding. Searching the
    // untrimmed string would miss the exact pass and fall to the folded one, which
    // still lands on the right line but reports a weaker match than it found.
    const found = locateQuoteInContent(PAGE, '  Klotho is named after one of the Fates  ');
    expect(found?.via).toBe('exact');
    expect(found?.line).toBe(12);
  });

  it('finds a quote on the first line', () => {
    expect(locateQuoteInContent('first line\nsecond', 'first line')?.line).toBe(0);
  });
});

describe('locateQuoteInContent — normalized', () => {
  it('matches across a curly apostrophe and a straight one', () => {
    const found = locateQuoteInContent(PAGE, "the spinner - the one who spins");
    expect(found?.via).toBe('normalized');
    expect(found?.line).toBe(12);
  });

  it('matches across doubled spaces', () => {
    const found = locateQuoteInContent(PAGE, 'the same figure with doubled spaces');
    expect(found?.via).toBe('normalized');
    expect(found?.line).toBe(15);
  });

  it('matches a quote the report truncated with an ellipsis', () => {
    const found = locateQuoteInContent(PAGE, 'A second paragraph mentions the same figure…');
    expect(found?.via).toBe('normalized');
    expect(found?.line).toBe(15);
  });

  it('matches an ASCII three-dot ellipsis', () => {
    const found = locateQuoteInContent(PAGE, 'Klotho is named after one of the Fates...');
    expect(found?.via).toBe('normalized');
    expect(found?.line).toBe(12);
  });
});

describe('locateQuoteInContent — nothing to find', () => {
  it('returns null when the quote is not in the page', () => {
    expect(locateQuoteInContent(PAGE, 'a sentence that was never written here')).toBeNull();
  });

  it('returns null for an empty quote', () => {
    expect(locateQuoteInContent(PAGE, '   ')).toBeNull();
  });

  it('returns null for empty content', () => {
    expect(locateQuoteInContent('', 'anything at all')).toBeNull();
  });

  it('does not match on a fragment too short to be a locator', () => {
    // A two-word fragment folded to under 8 characters would match almost any
    // page, and landing on the wrong line is worse than landing at the top.
    expect(locateQuoteInContent(PAGE, 'the')).toBeNull();
  });
});

describe('locateQuoteInContent — line counting', () => {
  it('counts lines from zero and treats CRLF as one break', () => {
    const crlf = 'alpha paragraph\r\nbeta paragraph\r\nthe gamma paragraph';
    expect(locateQuoteInContent(crlf, 'the gamma paragraph')?.line).toBe(2);
  });

  it('lands on the line the match starts on, not the line after a wrapped gap', () => {
    // A paragraph broken by a blank line folds to one space. The folded space has
    // to map to a real position, and mapping it one character late pushes a match
    // that begins immediately after the gap onto the wrong line.
    const wrapped = 'unrelated opening sentence\n\nthe quoted sentence starts here';
    const found = locateQuoteInContent(wrapped, 'the quoted sentence starts here');
    expect(found?.line).toBe(2);
  });

  it('reports the first occurrence when a quote appears twice', () => {
    const twice = 'a repeated sentence here\nfiller\nfiller\na repeated sentence here';
    expect(locateQuoteInContent(twice, 'a repeated sentence here')?.line).toBe(0);
  });
});

/**
 * `openQuoteInPage` — the four outcomes, with the two Obsidian calls stubbed.
 *
 * The point of testing this at all is that every failure is a real one a reader
 * can hit (renamed page, edited page, refused open), and none of them should
 * throw: a navigation miss must not become a broken button.
 */
describe('openQuoteInPage', () => {
  const PAGE_PATH = 'wiki/sources/Klotho.md';
  const PAGE_TEXT = '---\ntype: source\n---\n\n## Core Content\n\nthe quoted sentence is here\n';

  // The double only needs the members `openQuoteInPage` touches: `instanceof TFile`
  // for the type guard, and `openFile`'s two arguments recorded. The casts are the
  // price of testing against the real signatures instead of a narrower hand-written
  // shape, which `strictFunctionTypes` rejects for being wider than `App`.
  function pageFile(): TFile {
    const file = new TFile();
    file.path = PAGE_PATH;
    file.basename = 'Klotho';
    file.extension = 'md';
    return file;
  }

  function ctx(over: {
    missing?: boolean;
    opened?: Array<{ path: unknown; line?: number }>;
    read?: (path: string) => Promise<string>;
  } = {}) {
    const opened: Array<{ path: unknown; line?: number }> = over.opened ?? [];
    const app = {
      vault: { getAbstractFileByPath: () => (over.missing === true ? null : pageFile()) },
      workspace: {
        getLeaf: () => ({
          openFile: async (file: unknown, state?: { eState: { line: number } }) => {
            opened.push({ path: file, line: state?.eState.line });
          },
        }),
      },
    } as unknown as OpenAtLineContext;
    return { app, opened, read: over.read ?? (async () => PAGE_TEXT) };
  }

  it('opens the page at the line the quote sits on', async () => {
    const { app, opened, read } = ctx();
    const outcome = await openQuoteInPage(app, PAGE_PATH, 'the quoted sentence is here', read);
    expect(outcome).toBe('located');
    expect(opened).toHaveLength(1);
    expect(opened[0].line).toBe(6);
  });

  it('reports file-missing and opens nothing when the page was renamed', async () => {
    const { app, opened, read } = ctx({ missing: true });
    expect(await openQuoteInPage(app, PAGE_PATH, 'the quoted sentence is here', read)).toBe('file-missing');
    expect(opened).toHaveLength(0);
  });

  it('still opens the page, without a line, when the quote is gone', async () => {
    const { app, opened, read } = ctx();
    const outcome = await openQuoteInPage(app, PAGE_PATH, 'a sentence that was removed by an edit', read);
    expect(outcome).toBe('quote-missing');
    expect(opened).toHaveLength(1);
    expect(opened[0].line).toBeUndefined();
  });

  it('opens the page when reading it fails, rather than refusing', async () => {
    const { app, opened, read } = ctx({ read: async () => { throw new Error('read refused'); } });
    expect(await openQuoteInPage(app, PAGE_PATH, 'the quoted sentence is here', read)).toBe('quote-missing');
    expect(opened).toHaveLength(1);
  });
});
