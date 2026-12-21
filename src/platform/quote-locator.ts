// Obsidian-facing quote navigation adapter split from src/core/quote-locator.ts (#1132).
// Keeps src/core/quote-locator.ts free of runtime Obsidian imports.

import { TFile } from 'obsidian';
import type { App } from 'obsidian';
import { locateQuoteInContent } from '../core/quote-locator';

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
