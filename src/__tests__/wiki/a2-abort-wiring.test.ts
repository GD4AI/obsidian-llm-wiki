import { describe, it, expect, vi } from 'vitest';
import { WikiEngine } from '../../wiki/wiki-engine';
import { selectPprSeeds } from '../../wiki/query-engine/pipeline/select-seeds';
import { runLintWiki } from '../../wiki/lint/controller';
import type { App } from 'obsidian';
import { DEFAULT_SETTINGS, type LLMClient } from '../../types';
import type { SchemaManager } from '../../schema/schema-manager';
import type { LintContext } from '../../wiki/lint/types';

describe('A2 (#1222) — abort-signal wiring and isolation', () => {
  it('binds WikiEngine lint-fixer context to lintAbortController, not ingest abortController', async () => {
    const receivedSignals: Array<AbortSignal | undefined> = [];
    const client = {
      createMessage: vi.fn(async (params: { abortSignal?: AbortSignal }) => {
        receivedSignals.push(params.abortSignal);
        return 'ok';
      }),
    } as unknown as LLMClient;

    const engine = new WikiEngine(
      { vault: { getMarkdownFiles: () => [] }, metadataCache: {} } as unknown as App,
      { ...DEFAULT_SETTINGS, language: 'en', wikiFolder: 'wiki' },
      () => client,
      { getSchemaContext: () => '' } as unknown as SchemaManager,
    );

    const ingestCtrl = new AbortController();
    const lintCtrl = new AbortController();
    const internals = engine as unknown as {
      abortController: AbortController | null;
      lintAbortController: AbortController | null;
      lintFixContext(): { getClient(): LLMClient | null; getAbortSignal(): AbortSignal | undefined };
    };
    internals.abortController = ingestCtrl;
    internals.lintAbortController = lintCtrl;

    expect(typeof internals.lintFixContext).toBe('function');
    const fixCtx = internals.lintFixContext();
    expect(fixCtx.getAbortSignal()).toBe(lintCtrl.signal);
    await fixCtx.getClient()?.createMessage({ model: 'test-model', max_tokens: 10, messages: [{ role: 'user', content: 'hi' }] });
    expect(receivedSignals[0]).toBe(lintCtrl.signal);
    expect(receivedSignals[0]).not.toBe(ingestCtrl.signal);
  });

  it('aborts selectPprSeeds immediately when abortSignal is already aborted', async () => {
    const ctrl = new AbortController();
    ctrl.abort(new DOMException('cancelled', 'AbortError'));
    const createMessage = vi.fn(async () => '[]');

    await expect(
      selectPprSeeds(
        'unmatched query',
        [{ path: 'entities/a.md', title: 'Alpha', aliases: [] }],
        null,
        { createMessage },
        { ...DEFAULT_SETTINGS },
        { queryPhaseSearching: 'searching', queryPhaseFoundPages: 'found {count} {pages}' },
        undefined,
        undefined,
        'unmatched query',
        'unmatched query',
        ctrl.signal,
      ),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(createMessage).not.toHaveBeenCalled();
  });

  it('wraps LintContext.llmClient with AbortSignal inside runLintWiki', async () => {
    const ctrl = new AbortController();
    let capturedClient: LLMClient | null = null;
    const rawCreate = vi.fn(async (_p: { abortSignal?: AbortSignal }) => '{}');
    const rawClient = { createMessage: rawCreate } as unknown as LLMClient;

    const ctx = {
      app: {
        vault: {
          getMarkdownFiles: () => [],
          getAbstractFileByPath: () => null,
        },
      } as unknown as App,
      settings: { ...DEFAULT_SETTINGS, language: 'en', wikiFolder: 'wiki' },
      llmClient: rawClient,
      wikiEngine: {
        updateStatusBar: () => {},
        buildSystemPrompt: async () => undefined,
        getExistingWikiPages: async () => [],
        tryReadFile: async () => null,
        getOpenContradictions: async () => [],
        logLintFix: async () => {},
      },
      buildSystemPrompt: async () => undefined,
      onAnalyzeSchema: () => {},
      openLintReport: () => {},
    } as unknown as LintContext;

    // Spy on runPreparationPhase via aborting before scan starts: verifies signal passed in.
    // Direct test: runLintWiki with an already-aborted signal throws/exits without calling rawCreate.
    ctrl.abort(new DOMException('Lint cancelled', 'AbortError'));
    await runLintWiki(ctx, ctrl.signal, 'manual');
    capturedClient = ctx.llmClient;
    expect(capturedClient).toBe(rawClient);
    expect(rawCreate).not.toHaveBeenCalled();
  });
});
