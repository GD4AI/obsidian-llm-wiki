// Issue #1157 — Settings Panel P0 bug fixes:
//  1. maxTokensPerCall and contextWindow render in BOTH default and custom advancedSettingsMode.
//  2. AWS Bedrock SSO/IAM never displays the Ollama local hint.
//  3. Editing API key / Base URL / Custom Headers / Bedrock creds calls markLLMConfigStale(),
//     and changing Bedrock region calls tab.display().
//  4. saveFromTabBar() flushes Bedrock IAM keys, and flushMineruApiToken() writes buffered token once.
//  5. renderNumberInput supports an explicit placeholder instead of always using temperaturePlaceholder.

import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../../types';
import type { LLMWikiSettings } from '../../types/settings';
import { MINERU_API_TOKEN_SECRET_ID } from '../../constants';

interface RecordedSetting {
  name: string;
  placeholders: string[];
  onChange?: (value: string) => void;
}

const { recordedSettings, createdParagraphs } = vi.hoisted(() => ({
  recordedSettings: [] as RecordedSetting[],
  createdParagraphs: [] as Array<{ text?: string; cls?: string }>,
}));

vi.mock('obsidian', () => {
  class ControlMock {
    inputEl = { type: '', min: '', max: '', step: '', classList: { add: vi.fn() } };
    private readonly rec: RecordedSetting;
    constructor(rec: RecordedSetting) { this.rec = rec; }
    addOption(): this { return this; }
    setValue(): this { return this; }
    setPlaceholder(p: string): this { this.rec.placeholders.push(p); return this; }
    setButtonText(): this { return this; }
    setWarning(): this { return this; }
    setDisabled(): this { return this; }
    setLimits(): this { return this; }
    setDynamicTooltip(): this { return this; }
    onClick(): this { return this; }
    onChange(cb: (value: string) => void): this { this.rec.onChange = cb; return this; }
  }
  class SettingMock {
    settingEl = { style: { display: '' }, classList: { add: vi.fn(), remove: vi.fn() } };
    private readonly rec: RecordedSetting;
    constructor(_containerEl: HTMLElement) {
      this.rec = { name: '', placeholders: [] };
      recordedSettings.push(this.rec);
    }
    setName(name: string): this { this.rec.name = name; return this; }
    setDesc(): this { return this; }
    setHeading(): this { return this; }
    addDropdown(cb: (c: ControlMock) => void): this { cb(new ControlMock(this.rec)); return this; }
    addText(cb: (c: ControlMock) => void): this { cb(new ControlMock(this.rec)); return this; }
    addTextArea(cb: (c: ControlMock) => void): this { cb(new ControlMock(this.rec)); return this; }
    addToggle(cb: (c: ControlMock) => void): this { cb(new ControlMock(this.rec)); return this; }
    addSlider(cb: (c: ControlMock) => void): this { cb(new ControlMock(this.rec)); return this; }
    addButton(cb: (c: ControlMock) => void): this { cb(new ControlMock(this.rec)); return this; }
    then(cb: (s: SettingMock) => void): this { cb(this); return this; }
  }
  return {
    Setting: SettingMock,
    Notice: class { constructor() {} },
    Platform: { isMobile: false },
    Modal: class { constructor() {} },
    FuzzySuggestModal: class { constructor() {} },
    BaseComponent: class { constructor() {} },
    TFile: class {},
    TFolder: class {},
    Component: class { load() {} unload() {} },
    ItemView: class {},
    Plugin: class {},
    PluginSettingTab: class {
      app: unknown;
      plugin: unknown;
      constructor(app: unknown, plugin: unknown) { this.app = app; this.plugin = plugin; }
    },
  };
});

import { renderAdvancedSection } from '../../ui/settings-sections/advanced-section';
import { renderProviderSection } from '../../ui/settings-sections/provider-section';
import { renderNumberInput } from '../../ui/settings-sections/shared-inputs';
import { LLMWikiSettingTab } from '../../ui/settings';

function fakeContainer(): HTMLElement {
  return {
    createEl: (_tag: string, opts?: { text?: string; cls?: string }) => {
      createdParagraphs.push(opts ?? {});
      return {};
    },
  } as unknown as HTMLElement;
}

function makeSectionTab(over: Partial<LLMWikiSettings> = {}) {
  const markLLMConfigStale = vi.fn();
  const display = vi.fn();
  const setFieldValue = vi.fn();
  const tab = {
    tempSettings: { ...DEFAULT_SETTINGS, ...over } as LLMWikiSettings,
    plugin: {
      app: { secretStorage: { getSecret: () => null, setSecret: vi.fn() } },
      bedrockAuthManager: { hasSsoToken: () => false, ssoTokenExpiry: () => null, hasIamKeys: () => false, clearIamKeys: vi.fn() },
      codexAuthManager: { hasCredential: () => false },
    },
    bedrockIamKeyBuffer: '',
    bedrockIamSecretBuffer: '',
    bedrockIamSessionTokenBuffer: '',
    bedrockAuthBusy: false,
    bedrockDevicePrompt: null,
    codexAuthBusy: false,
    codexDevicePrompt: null,
    getText: (key: string) => key,
    getTextDynamic: (key: string) => key,
    markLLMConfigStale,
    display,
    setFieldValue,
    queueStaleCodexModelRefresh: vi.fn(),
  } as unknown as LLMWikiSettingTab;
  return { tab, markLLMConfigStale, display, setFieldValue };
}

describe('#1157 — Settings Panel P0 fixes', () => {
  it('renders maxTokensPerCall and contextWindow even when advancedSettingsMode is default', () => {
    recordedSettings.length = 0;
    const { tab } = makeSectionTab({ advancedSettingsMode: 'default' });
    renderAdvancedSection(tab, fakeContainer());
    const names = recordedSettings.map(s => s.name);
    expect(names).toContain('maxTokensPerCallName');
    expect(names).toContain('contextWindowName');
    expect(names).not.toContain('disableThinkingName');
  });

  it('does not render ollamaHint when AWS Bedrock uses SSO or IAM auth', () => {
    for (const auth of ['sso', 'iam'] as const) {
      recordedSettings.length = 0;
      createdParagraphs.length = 0;
      const { tab } = makeSectionTab({ provider: 'bedrock-anthropic', bedrockAuthMethod: auth });
      renderProviderSection(tab, fakeContainer());
      expect(createdParagraphs.some(p => p.text === 'ollamaHint')).toBe(false);
    }
  });

  it('calls markLLMConfigStale on API key / Base URL / Bedrock edits and display() on Bedrock region change', () => {
    recordedSettings.length = 0;
    createdParagraphs.length = 0;
    const { tab, markLLMConfigStale, display } = makeSectionTab({
      provider: 'custom',
      llmReady: true,
    });
    renderProviderSection(tab, fakeContainer());
    recordedSettings.find(s => s.name === 'apiKeyName')?.onChange?.('sk-new');
    recordedSettings.find(s => s.name === 'baseUrlName')?.onChange?.('https://example.com/v1');
    recordedSettings.find(s => s.name === 'customHeadersName')?.onChange?.('X-Test: 1');
    expect(markLLMConfigStale).toHaveBeenCalledTimes(3);

    recordedSettings.length = 0;
    createdParagraphs.length = 0;
    const bedrock = makeSectionTab({
      provider: 'bedrock-anthropic',
      bedrockAuthMethod: 'iam',
      llmReady: true,
    });
    renderProviderSection(bedrock.tab, fakeContainer());
    bedrock.display.mockClear();
    bedrock.markLLMConfigStale.mockClear();
    recordedSettings.find(s => s.name === 'bedrockRegionName')?.onChange?.('eu-west-1');
    expect(bedrock.markLLMConfigStale).toHaveBeenCalledTimes(1);
    expect(bedrock.display).toHaveBeenCalledTimes(1);

    recordedSettings.find(s => s.name === 'bedrockIamKeyName')?.onChange?.('AKIA');
    expect(bedrock.markLLMConfigStale).toHaveBeenCalledTimes(2);
    expect(display).not.toHaveBeenCalled();
  });

  it('flushes Bedrock IAM keys and buffered MinerU token on saveFromTabBar', async () => {
    const setSecret = vi.fn();
    const saveIamKeys = vi.fn();
    const saveSettings = vi.fn(async () => {});
    const tab = Object.create(LLMWikiSettingTab.prototype) as LLMWikiSettingTab;
    (tab as unknown as { app: unknown }).app = { secretStorage: { getSecret: () => null, setSecret } };
    (tab as unknown as { plugin: unknown }).plugin = {
      settings: { ...DEFAULT_SETTINGS },
      bedrockAuthManager: { saveIamKeys },
      saveSettings,
    };
    (tab as unknown as { tempSettings: LLMWikiSettings }).tempSettings = {
      ...DEFAULT_SETTINGS,
      provider: 'bedrock-anthropic',
      bedrockAuthMethod: 'iam',
      language: 'en',
    };
    tab.bedrockIamKeyBuffer = 'AKIA123';
    tab.bedrockIamSecretBuffer = 'SECRET456';
    tab.bedrockIamSessionTokenBuffer = '';
    tab.mineruApiTokenBuffer = ' mineru-tok ';

    await (tab as unknown as { saveFromTabBar: () => Promise<void> }).saveFromTabBar();

    expect(saveIamKeys).toHaveBeenCalledWith({ accessKeyId: 'AKIA123', secretAccessKey: 'SECRET456' });
    expect(setSecret).toHaveBeenCalledWith(MINERU_API_TOKEN_SECRET_ID, 'mineru-tok');
    expect(tab.mineruApiTokenBuffer).toBeNull();
    expect(saveSettings).toHaveBeenCalledTimes(1);
  });

  it('uses an explicit placeholder in renderNumberInput instead of temperaturePlaceholder', () => {
    recordedSettings.length = 0;
    const { tab } = makeSectionTab();
    renderNumberInput(tab, fakeContainer(), 'lintDedupJaccardLinkThresholdName', 'lintDedupJaccardLinkThresholdDesc', 'lintJaccardLinkThreshold', '1', '0.4');
    expect(recordedSettings[0].placeholders).toEqual(['0.4']);
  });
});
