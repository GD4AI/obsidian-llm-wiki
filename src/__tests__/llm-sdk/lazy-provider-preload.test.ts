import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  _resetPreloadedModulesForTests,
  createLLMClientFromSettingsSync,
  isProviderModuleLoaded,
  preloadLLMClientModules,
} from '../../llm-sdk/create-llm-client';
import type { CodexAuthManager } from '../../llm-sdk/openai-codex/auth-manager';

describe('Lazy active-provider SDK preloading (#1231)', () => {
  beforeEach(() => {
    _resetPreloadedModulesForTests();
  });

  it('does not call preloadLLMClientModules() at module top level in src/main.ts', () => {
    const mainSrc = readFileSync(join(process.cwd(), 'src/main.ts'), 'utf8');
    expect(mainSrc).not.toContain('const aiSdkModulesLoaded: Promise<void> = preloadLLMClientModules()');
    expect(mainSrc).toContain('preloadLLMClientModules(this.settings.provider)');
  });

  it('loads only the requested provider SDK module when a provider is specified', async () => {
    expect(isProviderModuleLoaded('openai-codex')).toBe(false);
    expect(isProviderModuleLoaded('anthropic')).toBe(false);

    await preloadLLMClientModules('openai-codex');

    expect(isProviderModuleLoaded('openai-codex')).toBe(true);
    expect(isProviderModuleLoaded('anthropic')).toBe(false);
    expect(isProviderModuleLoaded('openai')).toBe(false);

    const client = createLLMClientFromSettingsSync({
      provider: 'openai-codex',
      apiKey: '',
      providerApiKeySecretId: 's',
      codexAuth: {} as CodexAuthManager,
    });
    expect(client).toBeDefined();

    expect(() => createLLMClientFromSettingsSync({
      provider: 'anthropic',
      apiKey: 'sk-ant-test',
      providerApiKeySecretId: 's',
    })).toThrow(/not preloaded/i);
  });

  it('keeps no-argument preloadLLMClientModules() loading all modules for backward compatibility', async () => {
    await preloadLLMClientModules();
    expect(isProviderModuleLoaded('anthropic')).toBe(true);
    expect(isProviderModuleLoaded('openai')).toBe(true);
    expect(isProviderModuleLoaded('deepseek')).toBe(true);
    expect(isProviderModuleLoaded('openai-codex')).toBe(true);
  });
});
