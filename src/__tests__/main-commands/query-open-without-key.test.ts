import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { queryLintCommands, type QueryLintHost } from '../../main-commands/query-lint-commands';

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

  it('guards QueryView.sendMessage when llmClient is null', () => {
    const src = readFileSync(join(process.cwd(), 'src/ui/query/QueryView-class.ts'), 'utf8');
    expect(src).toMatch(/async sendMessage\(userMessage: string\)[\s\S]{0,240}if \(!this\.plugin\.llmClient\) \{\s*new Notice\(texts\.errorNoApiKey\);\s*return;\s*\}/);
  });

  it('uses regenerateIndexStarting instead of regenerateIndexCompleted + ellipsis', () => {
    const src = readFileSync(join(process.cwd(), 'src/main-commands/command-registry.ts'), 'utf8');
    expect(src).toContain("getText(plugin.settings.language, 'regenerateIndexStarting')");
    expect(src).not.toContain("getText(plugin.settings.language, 'regenerateIndexCompleted') + '...'");
  });
});
