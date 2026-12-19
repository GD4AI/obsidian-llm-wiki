// #785 — a full re-index rebuilds a page that one source owns, and merges the
// one that several sources contributed to.
//
// The upstream problem: pages written by a budget model keep that model's
// extraction until the source is ingested again, and a re-ingest merges into
// the old page rather than replacing it. Merging integrates, so the weaker
// model's sentences survive the re-run — the opposite of what a user who
// switched models is asking for.
//
// A shared page has no per-source boundary in its body: `sources:` records that
// several notes contributed, and the prose records nothing about which sentence
// came from which. So "replace only this source's part" is not representable,
// and those pages keep merge semantics. The count comes from `originNoteRefs`,
// read at plan time so the confirmation can state both numbers before a token is
// spent. One origin is not enough on its own: it has to be the source being
// ingested, or the rebuild discards what the other source wrote.

import { describe, it, expect } from 'vitest';
import { mergePage, type MergeContext } from '../../../wiki/page-factory/merge-page';
import { createMockEntity } from '../../__support__/factories';
import type { LLMWikiSettings, LLMClient, ReindexRunState } from '../../../types';
import { mockExistingWikiPages } from '../../__support__/engine-context';
import type { WikiPageRef } from '../../../types';

type ReindexCtx = MergeContext & { written: Map<string, string> };

function makeCtx(client: LLMClient): ReindexCtx {
  const written = new Map<string, string>();
  return {
    written,
    app: {
      vault: {
        getMarkdownFiles: () => [],
        read: async (f: { path: string }): Promise<string> => written.get(f.path) ?? '',
      },
    },
    settings: {
      wikiFolder: 'wiki',
      wikiLanguage: 'en',
      slugCase: 'preserve',
      disableThinking: false,
    } as LLMWikiSettings,
    async tryReadFile(p: string): Promise<string | null> {
      return written.get(p) ?? null;
    },
    async createOrUpdateFile(p: string, c: string): Promise<void> {
      written.set(p, c);
    },
    getClient: () => client,
    buildSystemPrompt: async () => 'system',
    getExistingWikiPages(): Promise<WikiPageRef[]> {
      return mockExistingWikiPages(this)();
    },
  };
}

function makeClient(responses: string[]): { client: LLMClient; calls: () => number } {
  let i = 0;
  const client = {
    createMessage: async () => responses[i++] ?? 'NO_NEW_CONTENT',
  } as unknown as LLMClient;
  return { client, calls: () => i };
}

const ONE_SOURCE = [
  '---',
  'type: entity',
  'title: Klotho',
  'created: 2026-01-01',
  'tags: [protein]',
  'aliases: ["α-Klotho"]',
  'sources: ["[[sources/new-note]]"]',
  '---',
  '',
  '## Description',
  'Old body written by a budget model.',
].join('\n');

const MANY_SOURCES = ONE_SOURCE.replace(
  'sources: ["[[sources/new-note]]"]',
  'sources: ["[[sources/new-note]]", "[[sources/second-note]]"]',
);

const OTHER_SOURCE = ONE_SOURCE.replace('[[sources/new-note]]', '[[sources/older-note]]');

describe('reindex — one source owns the page', () => {
  it('replaces the body, keeps the identity, and costs one call', async () => {
    const { client, calls } = makeClient([
      '## Description\nRebuilt from the frontier model.\n\n## Related Entities\n\n- [[entities/Bar]]',
    ]);
    const ctx = makeCtx(client);
    const run: ReindexRunState = { replace: true, replaced: 0, merged: 0, skippedReviewed: 0 };

    await mergePage(
      ctx,
      createMockEntity({ name: 'Klotho' }),
      'entity',
      { path: 'sources/new-note.md', basename: 'new-note.md' },
      ONE_SOURCE,
      [],
      'wiki/entities/klotho.md',
      'new-note',
      undefined,
      undefined,
      run,
    );

    const written = ctx.written.get('wiki/entities/klotho.md');
    expect(written).toBeDefined();
    expect(written).toContain('Rebuilt from the frontier model.');
    expect(written).not.toContain('Old body written by a budget model.');
    // Identity survives the rebuild: the page is not re-created.
    expect(written).toContain('created: 2026-01-01');
    expect(written).toContain('α-Klotho');
    expect(written).toContain('sources/new-note');
    // Triage is skipped: a rebuild must not be vetoed by a novelty judgement,
    // and the run costs the merge call alone.
    expect(calls()).toBe(1);
    expect(run.replaced).toBe(1);
    expect(run.merged).toBe(0);
  });

  it('drops stale Related links from the old weak-model body on rebuild', async () => {
    const oldPageWithStaleRelated = [
      '---',
      'type: entity',
      'title: Klotho',
      'created: 2026-01-01',
      'sources: ["[[sources/new-note]]"]',
      '---',
      '',
      '## Description',
      'Old body written by a budget model.',
      '',
      '## Related Entities',
      '',
      '- [[entities/OldNoise]]',
    ].join('\n');

    const { client } = makeClient([
      '## Description\nRebuilt from the frontier model.\n\n## Related Entities\n\n- [[entities/FreshEntity]]',
    ]);
    const ctx = makeCtx(client);
    const run: ReindexRunState = { replace: true, replaced: 0, merged: 0, skippedReviewed: 0 };

    await mergePage(
      ctx,
      createMockEntity({ name: 'Klotho', related_entities: ['FreshEntity'] }),
      'entity',
      { path: 'sources/new-note.md', basename: 'new-note.md' },
      oldPageWithStaleRelated,
      [],
      'wiki/entities/klotho.md',
      'new-note',
      undefined,
      undefined,
      run,
    );

    const written = ctx.written.get('wiki/entities/klotho.md');
    expect(written).toBeDefined();
    expect(written).toContain('[[entities/FreshEntity|FreshEntity]]');
    expect(written).not.toContain('OldNoise');
  });

  it('keeps the old page when the rebuild reply is NO_NEW_CONTENT', async () => {
    const { client } = makeClient(['NO_NEW_CONTENT']);
    const ctx = makeCtx(client);
    const run: ReindexRunState = { replace: true, replaced: 0, merged: 0, skippedReviewed: 0 };

    await mergePage(
      ctx,
      createMockEntity({ name: 'Klotho' }),
      'entity',
      { path: 'sources/new-note.md', basename: 'new-note.md' },
      ONE_SOURCE,
      [],
      'wiki/entities/klotho.md',
      'new-note',
      undefined,
      undefined,
      run,
    );

    // No write at all: the page on disk is untouched, which is the guarantee
    // that makes replacement acceptable in the first place.
    expect(ctx.written.has('wiki/entities/klotho.md')).toBe(false);
    expect(run.replaced).toBe(0);
  });
});

describe('reindex — the one origin is another source', () => {
  it('merges, so the other source keeps its prose', async () => {
    const { client, calls } = makeClient([
      JSON.stringify({ strategy: 'merge', reason: 'rewrite' }),
      '## Description\nMerged text.\n',
    ]);
    const ctx = makeCtx(client);
    const run: ReindexRunState = { replace: true, replaced: 0, merged: 0, skippedReviewed: 0 };

    await mergePage(
      ctx,
      createMockEntity({ name: 'Klotho' }),
      'entity',
      { path: 'sources/new-note.md', basename: 'new-note.md' },
      OTHER_SOURCE,
      [],
      'wiki/entities/klotho.md',
      'new-note',
      undefined,
      undefined,
      run,
    );

    expect(calls()).toBe(2);
    expect(run).toMatchObject({ replaced: 0, merged: 1 });
  });

  it('still rebuilds when the recorded slug differs only in case', async () => {
    const { client } = makeClient(['## Description\nRebuilt.\n']);
    const ctx = makeCtx(client);
    const run: ReindexRunState = { replace: true, replaced: 0, merged: 0, skippedReviewed: 0 };

    await mergePage(
      ctx,
      createMockEntity({ name: 'Klotho' }),
      'entity',
      { path: 'sources/new-note.md', basename: 'new-note.md' },
      ONE_SOURCE.replace('sources/new-note', 'sources/New-Note'),
      [],
      'wiki/entities/klotho.md',
      'new-note',
      undefined,
      undefined,
      run,
    );

    expect(run).toMatchObject({ replaced: 1, merged: 0 });
  });
});

describe('reindex — several sources wrote the page', () => {
  it('merges instead of replacing, and says so in the count', async () => {
    const { client, calls } = makeClient([
      JSON.stringify({ strategy: 'merge', reason: 'rewrite' }),
      '## Description\nMerged text.\n',
    ]);
    const ctx = makeCtx(client);
    const run: ReindexRunState = { replace: true, replaced: 0, merged: 0, skippedReviewed: 0 };

    await mergePage(
      ctx,
      createMockEntity({ name: 'Klotho' }),
      'entity',
      { path: 'sources/new-note.md', basename: 'new-note.md' },
      MANY_SOURCES,
      [],
      'wiki/entities/klotho.md',
      'new-note',
      undefined,
      undefined,
      run,
    );

    const written = ctx.written.get('wiki/entities/klotho.md');
    expect(written).toBeDefined();
    // A shared page keeps what the other sources said, because nothing in the
    // body says which part is this source's.
    expect(written).toContain('Merged text.');
    expect(written).toContain('sources/second-note');
    expect(calls()).toBe(2);
    expect(run.merged).toBe(1);
    expect(run.replaced).toBe(0);
  });
});

describe('reindex — outside a re-index run', () => {
  it('merges a single-origin page when the run is not a replace run', async () => {
    const { client } = makeClient([
      JSON.stringify({ strategy: 'merge', reason: 'rewrite' }),
      '## Description\nMerged text.\n',
    ]);
    const ctx = makeCtx(client);
    const run: ReindexRunState = { replace: false, replaced: 0, merged: 0, skippedReviewed: 0 };

    await mergePage(
      ctx,
      createMockEntity({ name: 'Klotho' }),
      'entity',
      { path: 'sources/new-note.md', basename: 'new-note.md' },
      ONE_SOURCE,
      [],
      'wiki/entities/klotho.md',
      'new-note',
      undefined,
      undefined,
      run,
    );

    const written = ctx.written.get('wiki/entities/klotho.md');
    expect(written).toBeDefined();
    expect(written).toContain('Merged text.');
    expect(run.replaced).toBe(0);
    expect(run.merged).toBe(0);
  });
});
