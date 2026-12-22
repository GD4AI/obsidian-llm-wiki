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
  onClick?: () => Promise<void> | void;
  buttonText?: string;
  disabled?: boolean;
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
    setButtonText(t: string): this { this.rec.buttonText = t; return this; }
    setWarning(): this { return this; }
    setDisabled(d: boolean): this { this.rec.disabled = d; return this; }
    setLimits(): this { return this; }
    setDynamicTooltip(): this { return this; }
    setIcon(): this { return this; }
    setTooltip(): this { return this; }
    extraSettingsEl = { setAttribute: vi.fn(), addEventListener: vi.fn() };
    onClick(cb: () => Promise<void> | void): this { this.rec.onClick = cb; return this; }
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
    addExtraButton(cb: (c: ControlMock) => void): this { cb(new ControlMock(this.rec)); return this; }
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
import { renderTestConnectionSection } from '../../ui/settings-sections/test-connection-section';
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
    expect(bedrock.setFieldValue).toHaveBeenCalledWith('model', '');
    expect(bedrock.display).toHaveBeenCalledTimes(1);

    recordedSettings.find(s => s.name === 'bedrockIamKeyName')?.onChange?.('AKIA');
    expect(bedrock.markLLMConfigStale).toHaveBeenCalledTimes(1);
    expect(display).not.toHaveBeenCalled();
  });

  it('flushes Bedrock IAM keys and buffered MinerU token on saveFromTabBar and halts on partial IAM (#1157)', async () => {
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
      markdownConversionBackend: 'mineru',
      language: 'en',
    };

    // Partial IAM entry must abort saveFromTabBar before saveSettings() runs.
    tab.bedrockIamKeyBuffer = 'AKIA-ONLY';
    tab.bedrockIamSecretBuffer = '';
    tab.bedrockIamSessionTokenBuffer = '';
    tab.mineruApiTokenBuffer = ' mineru-tok ';
    await (tab as unknown as { saveFromTabBar: () => Promise<void> }).saveFromTabBar();
    expect(saveIamKeys).not.toHaveBeenCalled();
    expect(saveSettings).not.toHaveBeenCalled();

    // Complete IAM entry flushes both secrets and saves settings.
    tab.bedrockIamKeyBuffer = 'AKIA123';
    tab.bedrockIamSecretBuffer = 'SECRET456';
    await (tab as unknown as { saveFromTabBar: () => Promise<void> }).saveFromTabBar();

    expect(saveIamKeys).toHaveBeenCalledWith({ accessKeyId: 'AKIA123', secretAccessKey: 'SECRET456' });
    expect(setSecret).toHaveBeenCalledWith(MINERU_API_TOKEN_SECRET_ID, 'mineru-tok');
    expect(tab.mineruApiTokenBuffer).toBeNull();
    expect(saveSettings).toHaveBeenCalledTimes(1);
  });

  it('does not double-flush MinerU token on hide() failure, skips IAM when non-Bedrock, and discards abandoned MinerU buffer', () => {
    const setSecret = vi.fn(() => { throw new Error('keychain locked'); });
    const saveIamKeys = vi.fn();
    const saveSettings = vi.fn();
    const tab = Object.create(LLMWikiSettingTab.prototype) as LLMWikiSettingTab;
    (tab as unknown as { app: unknown }).app = { secretStorage: { getSecret: () => null, setSecret } };
    (tab as unknown as { plugin: unknown }).plugin = {
      settings: { ...DEFAULT_SETTINGS, markdownConversionBackend: 'native' },
      bedrockAuthManager: { saveIamKeys },
      saveSettings,
    };
    (tab as unknown as { tempSettings: LLMWikiSettings }).tempSettings = {
      ...DEFAULT_SETTINGS,
      provider: 'openai',
      bedrockAuthMethod: 'iam',
      markdownConversionBackend: 'mineru',
      language: 'en',
    };
    tab.bedrockIamKeyBuffer = 'AKIA-ABANDONED';
    tab.bedrockIamSecretBuffer = 'SECRET-ABANDONED';
    tab.bedrockIamSessionTokenBuffer = '';
    tab.mineruApiTokenBuffer = 'tok-123';

    tab.hide();
    // Non-Bedrock provider must not flush abandoned IAM keys.
    expect(saveIamKeys).not.toHaveBeenCalled();
    // MinerU flush failed once and returned early — no second call inside commitTempSettings.
    expect(setSecret).toHaveBeenCalledTimes(1);
    expect(saveSettings).not.toHaveBeenCalled();
    expect(tab.mineruApiTokenBuffer).toBe('tok-123');

    // Switching back to native discards the abandoned MinerU buffer without touching SecretStorage.
    tab.tempSettings.markdownConversionBackend = 'native';
    setSecret.mockClear();
    expect(tab.flushMineruApiToken()).toBe(true);
    expect(setSecret).not.toHaveBeenCalled();
    expect(tab.mineruApiTokenBuffer).toBeNull();
  });

  it('uses an explicit placeholder in renderNumberInput instead of temperaturePlaceholder', () => {
    recordedSettings.length = 0;
    const { tab } = makeSectionTab();
    renderNumberInput(tab, fakeContainer(), 'lintDedupJaccardLinkThresholdName', 'lintDedupJaccardLinkThresholdDesc', 'lintJaccardLinkThreshold', '1', '0.4');
    expect(recordedSettings[0].placeholders).toEqual(['0.4']);
  });

  it('flushes an explicitly cleared MinerU token as empty string', () => {
    const setSecret = vi.fn();
    const tab = Object.create(LLMWikiSettingTab.prototype) as LLMWikiSettingTab;
    (tab as unknown as { app: unknown }).app = { secretStorage: { getSecret: () => 'old', setSecret } };
    (tab as unknown as { tempSettings: LLMWikiSettings }).tempSettings = {
      ...DEFAULT_SETTINGS,
      markdownConversionBackend: 'mineru',
      language: 'en',
    };
    tab.mineruApiTokenBuffer = '   ';
    expect(tab.flushMineruApiToken()).toBe(true);
    expect(setSecret).toHaveBeenCalledWith(MINERU_API_TOKEN_SECRET_ID, '');
    expect(tab.mineruApiTokenBuffer).toBeNull();
  });

  it('aborts Test Connection on partial IAM entry and rolls back IAM keys on test failure (#1157)', async () => {
    recordedSettings.length = 0;
    let storedIam: { accessKeyId: string; secretAccessKey: string; sessionToken?: string } | null = {
      accessKeyId: 'AKIA-WORKING',
      secretAccessKey: 'SECRET-WORKING',
    };
    const saveIamKeys = vi.fn((keys: { accessKeyId: string; secretAccessKey: string; sessionToken?: string }) => {
      storedIam = { ...keys };
    });
    const clearIamKeys = vi.fn(() => { storedIam = null; });
    const loadIamKeys = vi.fn(() => (storedIam ? { ...storedIam } : null));
    const testLLMConnection = vi.fn(async () => ({ success: false, message: 'Invalid signature' }));
    const saveSettings = vi.fn(async () => {});
    const initializeLLMClient = vi.fn();
    const display = vi.fn();

    const tab = Object.create(LLMWikiSettingTab.prototype) as LLMWikiSettingTab;
    (tab as unknown as { app: unknown }).app = { secretStorage: { getSecret: () => null, setSecret: vi.fn() } };
    (tab as unknown as { plugin: unknown }).plugin = {
      settings: { ...DEFAULT_SETTINGS, provider: 'bedrock-anthropic', bedrockAuthMethod: 'iam' },
      bedrockAuthManager: { saveIamKeys, clearIamKeys, loadIamKeys },
      initializeLLMClient,
      testLLMConnection,
      saveSettings,
    };
    (tab as unknown as { tempSettings: LLMWikiSettings }).tempSettings = {
      ...DEFAULT_SETTINGS,
      provider: 'bedrock-anthropic',
      bedrockAuthMethod: 'iam',
      language: 'en',
    };
    (tab as unknown as { display: () => void }).display = display;

    renderTestConnectionSection(tab, fakeContainer());
    const btn = recordedSettings[0];

    // 1. Partial IAM entry must abort before calling testLLMConnection and re-enable button.
    tab.bedrockIamKeyBuffer = 'AKIA-BROKEN';
    tab.bedrockIamSecretBuffer = '';
    tab.bedrockIamSessionTokenBuffer = '';
    await btn.onClick?.();
    expect(testLLMConnection).not.toHaveBeenCalled();
    expect(btn.disabled).toBe(false);
    expect(storedIam).toEqual({ accessKeyId: 'AKIA-WORKING', secretAccessKey: 'SECRET-WORKING' });

    // 2. Complete bad IAM entry fails Test Connection -> must restore previous working keys and draft buffers.
    tab.bedrockIamKeyBuffer = 'AKIA-BROKEN';
    tab.bedrockIamSecretBuffer = 'SECRET-BROKEN';
    tab.bedrockIamSessionTokenBuffer = 'TOK-BROKEN';
    await btn.onClick?.();
    expect(testLLMConnection).toHaveBeenCalledTimes(1);
    expect(storedIam).toEqual({ accessKeyId: 'AKIA-WORKING', secretAccessKey: 'SECRET-WORKING' });
    expect(tab.bedrockIamKeyBuffer).toBe('AKIA-BROKEN');
    expect(tab.bedrockIamSecretBuffer).toBe('SECRET-BROKEN');
    expect(tab.bedrockIamSessionTokenBuffer).toBe('TOK-BROKEN');
  });
});
