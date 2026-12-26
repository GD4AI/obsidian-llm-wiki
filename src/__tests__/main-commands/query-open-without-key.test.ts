import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { Notice } from 'obsidian';
import { queryLintCommands, type QueryLintHost } from '../../main-commands/query-lint-commands';
import { QueryView } from '../../ui/query';
import { TEXTS } from '../../texts';

function makeQueryView(overrides: { llmClient: unknown; llmReady: boolean }) {
  const ingestConversation = vi.fn();
  const view = Object.create(QueryView.prototype) as unknown as {
    plugin: unknown;
    history: { messages: unknown[] };
    isStreaming: boolean;
    inputArea: { value: string };
    sendMessage: (msg: string) => Promise<void>;
    saveToWiki: () => Promise<void>;
  };
  view.plugin = {
    settings: {
      language: 'en',
      wikiFolder: 'wiki',
      llmReady: overrides.llmReady,
    },
    llmClient: overrides.llmClient,
    wikiEngine: { ingestConversation },
  };
  view.history = { messages: [] };
  view.isStreaming = false;
  view.inputArea = { value: 'keep my question' };
  return { view, ingestConversation };
}

describe('#1159 final UX cleanup', () => {
  it('opens Query View even when no LLM client is configured', () => {
    const activateQueryView = vi.fn(() => Promise.resolve());
    const requireLLMReady = vi.fn(() => false);
    const host = {
      app: {} as QueryLintHost['app'],
      settings: { language: 'en' } as QueryLintHost['settings'],
      llmClient: null,
      wikiEngine: {} as QueryLintHost['wikiEngine'],
      requireLLMReady,
      suggestSchemaUpdate: vi.fn(() => Promise.resolve()),
      activateQueryView,
    } satisfies QueryLintHost;

    queryLintCommands.queryWiki.call(host);

    expect(activateQueryView).toHaveBeenCalledTimes(1);
    expect(requireLLMReady).not.toHaveBeenCalled();
  });

  it('guards QueryView.sendMessage when llmClient is null without clearing prompt or pushing history', async () => {
    const { view } = makeQueryView({ llmClient: null, llmReady: false });
    const noticeSpy = vi.spyOn(Notice.prototype, 'setMessage');
    try {
      await view.sendMessage('keep my question');
      expect(view.history.messages).toHaveLength(0);
      expect(view.inputArea.value).toBe('keep my question');
      expect(view.isStreaming).toBe(false);
    } finally {
      noticeSpy.mockRestore();
    }
  });

  it('guards QueryView.sendMessage when llmReady is false even if llmClient is non-null', async () => {
    const createMessageStream = vi.fn();
    const { view } = makeQueryView({ llmClient: { createMessageStream }, llmReady: false });
    await view.sendMessage('keep my question');
    expect(createMessageStream).not.toHaveBeenCalled();
    expect(view.history.messages).toHaveLength(0);
    expect(view.inputArea.value).toBe('keep my question');
  });

  it('guards QueryView.saveToWiki when llmClient is null instead of throwing English error', async () => {
    const { view, ingestConversation } = makeQueryView({ llmClient: null, llmReady: false });
    view.history.messages.push({ role: 'user', content: 'hi', timestamp: 1 });
    await view.saveToWiki();
    expect(ingestConversation).not.toHaveBeenCalled();
    expect(TEXTS.en.errorNoApiKey.length).toBeGreaterThan(0);
  });

  it('uses regenerateIndexStarting instead of regenerateIndexCompleted + ellipsis', () => {
    const src = readFileSync(join(process.cwd(), 'src/main-commands/command-registry.ts'), 'utf8');
    expect(src).toContain("getText(plugin.settings.language, 'regenerateIndexStarting')");
    expect(src).not.toContain("getText(plugin.settings.language, 'regenerateIndexCompleted') + '...'");
  });
});
