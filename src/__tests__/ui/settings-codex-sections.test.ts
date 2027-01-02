import { beforeEach, describe, expect, it, vi } from 'vitest';
import { requestUrl } from 'obsidian';
import { DEFAULT_SETTINGS } from '../../types';
import { renderProviderSection } from '../../ui/settings-sections/provider-section';
import { renderModelSection } from '../../ui/settings-sections/model-section';
import { renderTestConnectionSection } from '../../ui/settings-sections/test-connection-section';
import type { LLMWikiSettingTab } from '../../ui/settings';

const { buttonClicks, fetchModelsMock, settingNames, preloadMock } = vi.hoisted(() => ({
  buttonClicks: [] as Array<() => unknown>,
  fetchModelsMock: vi.fn(),
  settingNames: [] as string[],
  preloadMock: vi.fn(async (_target?: unknown) => {}),
}));

vi.mock('../../core/url-fallback', () => ({ fetchModelsWithFallback: fetchModelsMock }));
vi.mock('../../llm-sdk/create-llm-client', () => ({ preloadLLMClientModules: preloadMock }));

vi.mock('obsidian', () => {
  class ControlMock {
    inputEl = { type: '' };
    addOption(): this { return this; }
    setValue(): this { return this; }
    onChange(): this { return this; }
    setPlaceholder(): this { return this; }
    setLimits(): this { return this; }
    setDynamicTooltip(): this { return this; }
    setButtonText(): this { return this; }
    setDisabled(): this { return this; }
    setWarning(): this { return this; }
    onClick(callback: () => unknown): this { buttonClicks.push(callback); return this; }
  }
  class SettingMock {
    settingEl = { style: { display: '' } };
    constructor(_containerEl: HTMLElement) {}
    setName(value: string): this { settingNames.push(value); return this; }
    setDesc(): this { return this; }
    setHeading(): this { return this; }
    addDropdown(callback: (control: ControlMock) => void): this { callback(new ControlMock()); return this; }
    addText(callback: (control: ControlMock) => void): this { callback(new ControlMock()); return this; }
    addSlider(callback: (control: ControlMock) => void): this { callback(new ControlMock()); return this; }
    addButton(callback: (control: ControlMock) => void): this { callback(new ControlMock()); return this; }
    then(callback: (setting: SettingMock) => void): this { callback(this); return this; }
  }
  return { Setting: SettingMock, Notice: class {}, Platform: { isMobile: false }, requestUrl: vi.fn() };
});

function createTab(): LLMWikiSettingTab {
  const modelFields: Array<{ allowCustom?: boolean }> = [];
  return {
    tempSettings: { ...DEFAULT_SETTINGS, provider: 'openai-codex', model: 'gpt-5.5' },
    plugin: { app: { secretStorage: null }, codexAuthManager: { hasCredential: () => false } },
    codexAuthBusy: false,
    codexDevicePrompt: null,
    getText: (key: string) => key,
    getTextDynamic: (key: string) => key,
    display: vi.fn(),
    renderModelField: (_container: HTMLElement, _field: string, options: { allowCustom?: boolean }) => { modelFields.push(options); },
    setFieldValue: vi.fn(),
    syncModelsFromPlugin: vi.fn(),
    cascadeUnifiedModelChange: vi.fn(),
    prefillPerTaskFromUnified: vi.fn(),
    markLLMConfigStale: vi.fn(),
    loginOpenAICodexBrowser: vi.fn(),
    loginOpenAICodexDevice: vi.fn(),
    signOutOpenAICodex: vi.fn(),
    refreshOpenAICodexModels: vi.fn(),
    copyOpenAICodexDeviceCode: vi.fn(),
    queueStaleCodexModelRefresh: vi.fn(),
    __modelFields: modelFields,
  } as unknown as LLMWikiSettingTab;
}

describe('Codex settings section integration', () => {
  beforeEach(() => {
    buttonClicks.length = 0;
    fetchModelsMock.mockReset();
    settingNames.length = 0;
    preloadMock.mockClear();
  });
  it('renders OAuth controls instead of an API key field', () => {
    renderProviderSection(createTab(), {} as HTMLElement);
    expect(settingNames).toContain('codexAuthName');
    expect(settingNames).not.toContain('apiKeyName');
  });
  it('uses the account catalog without generic fetch or custom model entry', () => {
    const tab = createTab();
    renderModelSection(tab, {} as HTMLElement);
    const fields = (tab as unknown as { __modelFields: Array<{ allowCustom?: boolean }> }).__modelFields;
    expect(settingNames).not.toContain('fetchModelsName');
    expect(fields.length).toBeGreaterThan(0);
    expect(fields.every((field) => field.allowCustom === false)).toBe(true);
  });
  it('persists successful connection readiness', async () => {
    const persisted: boolean[] = [];
    const tab = createTab();
    tab.tempSettings.llmReady = false;
    tab.plugin.settings = { ...tab.tempSettings };
    tab.plugin.initializeLLMClient = vi.fn();
    tab.plugin.wikiEngine = { updateSettings: vi.fn() } as never;
    tab.plugin.testLLMConnection = vi.fn(async () => { tab.plugin.settings.llmReady = true; return { success: true, message: 'ok' }; });
    tab.plugin.saveSettings = vi.fn(async () => { persisted.push(tab.plugin.settings.llmReady); });
    tab.commitTempSettings = vi.fn((): boolean => { tab.plugin.settings = { ...tab.tempSettings }; return true; });
    tab.syncCodexModelsFromPlugin = vi.fn();
    renderTestConnectionSection(tab, {} as HTMLElement);
    await buttonClicks[0]();
    expect(tab.tempSettings.llmReady).toBe(true);
    expect(tab.plugin.settings.llmReady).toBe(true);
    expect(persisted).toEqual([true]);
  });
  it('preserves the active non-Codex model when a Codex connection test fails', async () => {
    const tab = createTab();
    tab.plugin.settings = { ...DEFAULT_SETTINGS, provider: 'openai', model: 'gpt-4.1', availableModels: ['gpt-4.1'] };
    tab.plugin.initializeLLMClient = vi.fn();
    tab.plugin.wikiEngine = { updateSettings: vi.fn() } as never;
    tab.plugin.testLLMConnection = vi.fn(async () => {
      tab.plugin.settings.model = 'codex-model';
      tab.plugin.settings.openAICodexModels = [{ slug: 'codex-model', displayName: 'Codex Model', supportedReasoningLevels: [], additionalSpeedTiers: [], serviceTiers: [] }];
      tab.plugin.settings.openAICodexModelsFetchedAt = 123;
      return { success: false, message: 'failed' };
    });
    tab.plugin.saveSettings = vi.fn();
    renderTestConnectionSection(tab, {} as HTMLElement);
    await buttonClicks[0]();
    expect(tab.plugin.settings).toMatchObject({ provider: 'openai', model: 'gpt-4.1', availableModels: ['gpt-4.1'], openAICodexModels: [{ slug: 'codex-model' }], openAICodexModelsFetchedAt: 123 });
  });

  it('loads the provider SDK module before the test applies candidate settings (#1231)', async () => {
    const order: string[] = [];
    preloadMock.mockImplementation(async () => { order.push('preload'); });
    const tab = createTab();
    tab.tempSettings.provider = 'openai';
    tab.plugin.settings = { ...DEFAULT_SETTINGS, provider: 'lmstudio', model: 'local-model' };
    tab.plugin.initializeLLMClient = vi.fn(() => { order.push('initialize'); });
    tab.plugin.wikiEngine = { updateSettings: vi.fn() } as never;
    tab.plugin.testLLMConnection = vi.fn(async () => {
      expect(order[0]).toBe('preload');
      return { success: false, message: 'failed' };
    });
    tab.plugin.saveSettings = vi.fn(async () => {});

    renderTestConnectionSection(tab, {} as HTMLElement);
    await buttonClicks[0]();

    expect(preloadMock).toHaveBeenCalledWith(expect.objectContaining({ provider: 'openai' }));
    expect(order.slice(0, 2)).toEqual(['preload', 'initialize']);
  });

  it.each([
    {
      name: 'keeps OpenRouter variants',
      provider: 'openrouter',
      models: ['openai/gpt-4o-mini', 'liquid/lfm-2.5-2.6b:free', 'google/gemini-3.7-flash:batch'],
      expected: ['google/gemini-3.7-flash:batch', 'liquid/lfm-2.5-2.6b:free', 'openai/gpt-4o-mini'],
    },
    {
      name: 'preserves current Ollama filtering',
      provider: 'ollama',
      models: ['llama3.2', 'llama3.2:latest', 'library/llama3.2'],
      expected: ['llama3.2', 'llama3.2:latest'],
    },
    {
      // Was `expected: ['qwen2.5']` until #758. This entry is a characterization
      // test — the name said "preserves *current* filtering" — so it was pinning
      // a snapshot, not a claim, and it did its job by failing when the filter
      // changed. `qwen/qwen2.5` is the shape LM Studio's Hub-managed downloads
      // come back with, and dropping it made those models unreachable from the
      // picker at all.
      name: 'offers a namespaced LM Studio id, and still drops its tagged twin',
      provider: 'lmstudio',
      models: ['qwen2.5', 'qwen2.5:latest', 'qwen/qwen2.5'],
      expected: ['qwen/qwen2.5', 'qwen2.5'],
    },
  ])('$name', async ({ provider, models, expected }) => {
    fetchModelsMock.mockResolvedValue(models);
    const tab = createTab();
    tab.tempSettings.provider = provider;
    tab.tempSettings.apiKey = 'test-key';

    renderModelSection(tab, {} as HTMLElement);
    await buttonClicks[0]();

    expect(tab.tempSettings.availableModels).toEqual(expected);
  });

  it('drops malformed OpenRouter model IDs', async () => {
    fetchModelsMock.mockResolvedValue(['openai/gpt-4o-mini', null] as unknown as string[]);
    const tab = createTab();
    tab.tempSettings.provider = 'openrouter';
    tab.tempSettings.apiKey = 'test-key';

    renderModelSection(tab, {} as HTMLElement);
    await buttonClicks[0]();

    expect(tab.tempSettings.availableModels).toEqual(['openai/gpt-4o-mini']);
  });

  it('asks LM Studio for the model types, and no other provider', async () => {
    const answer = { json: { models: [{ type: 'llm', key: 'qwen' }, { type: 'embedding', key: 'text-embedding-bge-m3' }] } };
    for (const [provider, expected] of [
      ['lmstudio', ['qwen']],
      ['custom', ['qwen', 'text-embedding-bge-m3']],
    ] as const) {
      vi.mocked(requestUrl).mockClear().mockResolvedValue(answer as never);
      fetchModelsMock.mockResolvedValue(['qwen', 'text-embedding-bge-m3']);
      const tab = createTab();
      Object.assign(tab.tempSettings, { provider, baseUrl: 'http://localhost:1234/v1' });

      buttonClicks.length = 0;
      renderModelSection(tab, {} as HTMLElement);
      await buttonClicks[0]();

      expect(tab.tempSettings.availableModels).toEqual(expected);
      expect(vi.mocked(requestUrl).mock.calls.length).toBe(provider === 'lmstudio' ? 1 : 0);
    }
  });
});
