// Issue #220 — every writer that lets a source reach a page records its revision,
// and a write that did not adopt the source leaves the old value.

import { describe, expect, it } from 'vitest';
import { TFile } from 'obsidian';
import { appendToReviewedPage, mergePage } from '../../../wiki/page-factory/merge-page';
import { updateRelatedPage, type RelatedPageContext } from '../../../wiki/page-factory/related-page';
import { createMockEntity } from '../../__support__/factories';
import { mockExistingWikiPages } from '../../__support__/engine-context';
import type { LLMClient, LLMWikiSettings, SourceAnalysis, WikiPageRef } from '../../../types';

const PAGE = 'wiki/entities/Klotho.md';
const NOTE = { path: 'notes/a.md', basename: 'a' };
const existing = (sources: string[]) => [
  '---', 'type: entity', 'created: 2026-01-01', 'source_revisions:', '  - "sources/a 1-old"',
  'sources:', ...sources.map(s => `  - "[[sources/${s}]]"`), '---', '', '# Klotho', '', '## Description', 'Old text.', '',
].join('\n');

function makeCtx(reply: (prompt: string) => string, page = existing(['a'])) {
  const files = new Map<string, string>([
    [PAGE, page],
    ['wiki/sources/a.md', '---\ntype: source\ncontentHash: 2-body\nlinkHash: 2-new\n---\n\n# A\n'],
  ]);
  const pages = [{ path: PAGE, basename: 'Klotho' }];
  const ctx = {
    app: {
      vault: {
        getMarkdownFiles: () => pages,
        getAbstractFileByPath: (p: string) => (files.has(p) ? Object.assign(new TFile(), { path: p, basename: 'Klotho' }) : null),
        read: async (f: { path: string }) => files.get(f.path) ?? '',
      },
      metadataCache: { getFileCache: () => null },
    },
    settings: { wikiFolder: 'wiki', wikiLanguage: 'en', slugCase: 'preserve' } as LLMWikiSettings,
    tryReadFile: async (p: string) => files.get(p) ?? null,
    createOrUpdateFile: async (p: string, c: string) => { files.set(p, c); },
    getClient: () => ({
      createMessage: async (params: Parameters<LLMClient['createMessage']>[0]) => reply(JSON.stringify(params.messages)),
    }) as unknown as LLMClient,
    buildSystemPrompt: async () => 'system',
    getExistingWikiPages(): Promise<WikiPageRef[]> { return mockExistingWikiPages(this as never)(); },
  } as unknown as RelatedPageContext;
  return { ctx, page: () => files.get(PAGE) ?? '' };
}

const info = createMockEntity({ name: 'Klotho' });
const triage = (strategy: string, items: unknown[] = []) => JSON.stringify({ strategy, items, reason: 'r' });
const merge = (ctx: RelatedPageContext, slug = 'a') =>
  mergePage(ctx as never, info, 'entity', { path: `notes/${slug}.md`, basename: slug }, existing(['a']), [], PAGE, slug);
const isTriage = (prompt: string) => prompt.includes('complementary');
const NEW = 'sources/a 2-new';
const OLD = 'sources/a 1-old';

describe('source revision — writers (#220)', () => {
  it('mergePage rewrite', async () => {
    const { ctx, page } = makeCtx(p => (isTriage(p) ? triage('merge') : '## Description\nNew text.'));
    await merge(ctx);
    expect(page()).toContain('New text.');
    expect(page()).toContain(NEW);
    expect(page()).not.toContain(OLD);
  });

  it('mergePage triage skip', async () => {
    const { ctx, page } = makeCtx(() => triage('skip'));
    await merge(ctx);
    expect(page()).toContain('Old text.');
    expect(page()).toContain(NEW);
  });

  it('mergePage NO_NEW_CONTENT: only the recorded value changes', async () => {
    const { ctx, page } = makeCtx(p => (isTriage(p) ? triage('merge') : 'NO_NEW_CONTENT'));
    await merge(ctx);
    expect(page()).toBe(existing(['a']).replace(OLD, NEW));
  });

  it('appendToReviewedPage, with and without new content', async () => {
    for (const reply of ['## Description\nOld text.\n\nAdded.', 'NO_NEW_CONTENT']) {
      const { ctx, page } = makeCtx(() => reply);
      await appendToReviewedPage(ctx as never, info, NOTE, existing(['a']), PAGE, 'a');
      expect(page()).toContain(NEW);
    }
  });

  it('NO_NEW_CONTENT keeps an edit the user saved during the model call', async () => {
    for (const reviewed of [false, true]) {
      const edited = existing(['a']).replace('Old text.', 'Edited by the user.');
      const { ctx, page } = makeCtx(p => {
        if (isTriage(p)) return triage('merge');
        void ctx.createOrUpdateFile(PAGE, edited);
        return 'NO_NEW_CONTENT';
      });
      await (reviewed ? appendToReviewedPage(ctx as never, info, NOTE, existing(['a']), PAGE, 'a') : merge(ctx));
      expect(page()).toBe(edited.replace(OLD, NEW));
    }
  });

  it('updateRelatedPage records it when the source has content for the page', async () => {
    const { ctx, page } = makeCtx(() => '## Description\nNew text.');
    await updateRelatedPage(ctx, 'Klotho', { entities: [info], concepts: [] } as unknown as SourceAnalysis, NOTE, 'a');
    expect(page()).toContain(NEW);
  });

  it('updateRelatedPage keeps the old value when the source only names the page', async () => {
    const { ctx, page } = makeCtx(() => 'unused');
    await updateRelatedPage(ctx, 'Klotho', { entities: [], concepts: [] } as unknown as SourceAnalysis, NOTE, 'a');
    expect(page()).toContain(OLD);
  });

  it('updateRelatedPage records the revision for a reviewed page', async () => {
    const reviewed = existing(['a']).replace('type: entity', 'type: entity\nreviewed: true');
    const { ctx, page } = makeCtx(() => '## Description\nOld text.\n\nAdded.', reviewed);
    await updateRelatedPage(ctx, 'Klotho', { entities: [info], concepts: [] } as unknown as SourceAnalysis, NOTE, 'a');
    expect(page()).toContain('Added.');
    expect(page()).toContain(NEW);
    expect(page()).not.toContain(OLD);
  });

  it('another source does not touch the recorded value', async () => {
    const { ctx, page } = makeCtx(p => (isTriage(p) ? triage('merge') : '## Description\nNew text.'));
    await merge(ctx, 'b');
    expect(page()).toContain('[[sources/b]]');
    expect(page()).toContain(OLD);
    expect(page()).not.toContain('sources/b 2-new');
  });
});
