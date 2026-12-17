// PR #3 split: bindWikiLinkClicks extracted from query-engine.ts (831-844).
//
// Iterates `.internal-link` elements inside a container and attaches click
// listeners that route through Obsidian's workspace API. Pure with respect
// to QueryView — no `this`, no instance state.

import type { App, HoverParent } from 'obsidian';

export interface WikiLinkBindOptions {
  readonly hoverParent?: HoverParent;
  readonly hoverSource?: string;
}

/**
 * Bind click and hover-preview handlers on every `.internal-link` inside
 * `container` so they open via `app.workspace.openLinkText` (respecting
 * Cmd/Ctrl+click for a new tab) and trigger Obsidian's native Page Preview
 * hover event. Idempotent via `dataset.llmWikiBound` (#1158).
 */
export function bindWikiLinkClicks(
  container: HTMLElement,
  app: App,
  sourcePath: string,
  opts?: WikiLinkBindOptions,
): void {
  container.querySelectorAll('.internal-link').forEach(link => {
    const el = link as HTMLAnchorElement;
    if (el.dataset.llmWikiBound === '1') return;
    const href = el.getAttribute('data-href') || el.getAttribute('href');
    if (!href) return;
    el.dataset.llmWikiBound = '1';
    el.addEventListener('click', (evt) => {
      evt.preventDefault();
      evt.stopPropagation();
      const newLeaf = evt.metaKey || evt.ctrlKey;
      void app.workspace.openLinkText(href, sourcePath, newLeaf);
    });
    el.addEventListener('mouseover', (evt) => {
      const workspace = app.workspace as unknown as { trigger?: (name: string, payload: Record<string, unknown>) => void };
      workspace.trigger?.('hover-link', {
        event: evt,
        source: opts?.hoverSource ?? 'llm-wiki-query-view',
        hoverParent: opts?.hoverParent ?? null,
        targetEl: el,
        linktext: href,
        sourcePath,
      });
    });
  });
}
