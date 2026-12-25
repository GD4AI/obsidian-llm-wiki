import { describe, expect, it, vi, beforeEach } from 'vitest';
import { DEFAULT_SETTINGS } from '../../types';
import type { SettingsTabHost } from '../../ui/settings-host';

interface CapturedSetting {
  name: string;
  isHeading: boolean;
  options: Array<{ value: string; label: string }>;
  textInput?: { type: string };
  toggleChange?: (value: boolean) => void;
  extraButton?: {
    icon: string;
    tooltip: string;
    attrs: Record<string, string>;
    keydown?: (evt: KeyboardEvent) => void;
    click?: () => void;
  };
  buttonClick?: () => void;
}

const state = vi.hoisted(() => ({
  settings: [] as CapturedSetting[],
  confirmModalOptions: null as null | {
    title: string;
    body: string;
    destructive?: boolean;
    onChoice: (confirmed: boolean) => void;
  },
}));

vi.mock('obsidian', () => {
  class ExtraButtonMock {
    extraSettingsEl = {
      setAttribute: (key: string, value: string) => {
        this.record.attrs[key] = value;
      },
      addEventListener: (event: string, cb: (evt: KeyboardEvent) => void) => {
        if (event === 'keydown') this.record.keydown = cb;
      },
    };
    constructor(private readonly record: NonNullable<CapturedSetting['extraButton']>) {}
    setIcon(icon: string): this { this.record.icon = icon; return this; }
    setTooltip(tooltip: string): this {
      this.record.tooltip = tooltip;
      // Mirrors Obsidian: setTooltip overwrites aria-label on extraSettingsEl.
      this.record.attrs['aria-label'] = tooltip;
      return this;
    }
    onClick(cb: () => void): this { this.record.click = cb; return this; }
  }

  class ControlMock {
    inputEl = {
      type: 'text',
      value: '',
      rows: 1,
      classList: { add: vi.fn() },
      addEventListener: vi.fn(),
    };
    constructor(private readonly rec: CapturedSetting) {}
    addOption(value: string, label: string): this {
      this.rec.options.push({ value, label });
      return this;
    }
    setValue(): this { return this; }
    setPlaceholder(): this { return this; }
    setButtonText(): this { return this; }
    setWarning(): this { return this; }
    setTooltip(): this { return this; }
    setLimits(): this { return this; }
    setDynamicTooltip(): this { return this; }
    onChange(cb: (value: never) => void): this {
      this.rec.toggleChange = cb as unknown as (value: boolean) => void;
      return this;
    }
    onClick(cb: () => void): this {
      this.rec.buttonClick = cb;
      return this;
    }
  }

  class SettingMock {
    settingEl = {
      style: { display: '' },
      classList: { add: vi.fn(), remove: vi.fn(), toggle: vi.fn(), contains: () => false },
    };
    private readonly rec: CapturedSetting;
    constructor(_container: HTMLElement) {
      this.rec = { name: '', isHeading: false, options: [] };
      state.settings.push(this.rec);
    }
    setName(name: string): this { this.rec.name = name; return this; }
    setDesc(): this { return this; }
    setHeading(): this { this.rec.isHeading = true; return this; }
    addDropdown(cb: (c: ControlMock) => void): this { cb(new ControlMock(this.rec)); return this; }
    addText(cb: (c: ControlMock) => void): this {
      const ctrl = new ControlMock(this.rec);
      this.rec.textInput = ctrl.inputEl;
      cb(ctrl);
      return this;
    }
    addTextArea(cb: (c: ControlMock) => void): this { cb(new ControlMock(this.rec)); return this; }
    addToggle(cb: (c: ControlMock) => void): this { cb(new ControlMock(this.rec)); return this; }
    addSlider(cb: (c: ControlMock) => void): this { cb(new ControlMock(this.rec)); return this; }
    addButton(cb: (c: ControlMock) => void): this { cb(new ControlMock(this.rec)); return this; }
    addExtraButton(cb: (c: ExtraButtonMock) => void): this {
      const extra = { icon: '', tooltip: '', attrs: {} as Record<string, string> };
      this.rec.extraButton = extra;
      cb(new ExtraButtonMock(extra));
      return this;
    }
    then(cb: (s: this) => void): this { cb(this); return this; }
  }

  return {
    Setting: SettingMock,
    Notice: class {},
    TFile: class {},
    MarkdownView: class {},
    Platform: { isDesktopApp: true },
  };
});

vi.mock('../../ui/modals/ConfirmModal-class', () => ({
  ConfirmModal: class {
    constructor(_app: unknown, opts: { title: string; body: string; onChoice: (c: boolean) => void }) {
      state.confirmModalOptions = opts;
    }
    open(): void {}
  },
}));

import { renderProviderSection } from '../../ui/settings-sections/provider-section';
import { renderLanguageSection } from '../../ui/settings-sections/language-section';
import { renderAdvancedSettingsSection } from '../../ui/settings-sections/advanced-settings-section';

function makeContainer(): HTMLElement {
  return {
    createEl: vi.fn(() => ({})),
    createDiv: vi.fn(() => ({})),
  } as unknown as HTMLElement;
}

function makeTab(overrides: Partial<typeof DEFAULT_SETTINGS> = {}): SettingsTabHost {
  return {
    tempSettings: { ...DEFAULT_SETTINGS, ...overrides },
    app: {
      secretStorage: { getSecret: () => '', setSecret: () => {} },
      vault: { getAbstractFileByPath: () => null },
      workspace: { openLinkText: () => {} },
    },
    plugin: {
      app: { secretStorage: { getSecret: () => '', setSecret: () => {} } },
      schemaManager: {
        getSchemaFilePath: () => 'wiki/schema/config.md',
        readSection: async () => '',
        writeSection: async () => {},
      },
      bedrockAuthManager: { hasIamKeys: () => false, clearIamKeys: () => {} },
    },
    bedrockIamKeyBuffer: '',
    bedrockIamSecretBuffer: '',
    bedrockIamSessionTokenBuffer: '',
    mineruApiTokenBuffer: null,
    getText: (key: string) => key,
    getTextDynamic: (key: string) => key,
    display: vi.fn(),
    markLLMConfigStale: vi.fn(),
    setFieldValue: vi.fn(),
  } as unknown as SettingsTabHost;
}

beforeEach(() => {
  state.settings.length = 0;
  state.confirmModalOptions = null;
});

describe('#1159 Slice 4 — settings accessibility & safety', () => {
  it('adds a show/hide toggle on API key and Bedrock IAM secret inputs', () => {
    const tab = makeTab({ provider: 'openai' });
    renderProviderSection(tab, makeContainer());

    const apiKeyRow = state.settings.find((s) => s.name === 'apiKeyName');
    expect(apiKeyRow?.textInput?.type).toBe('password');
    expect(apiKeyRow?.extraButton?.icon).toBe('eye');
    expect(apiKeyRow?.extraButton?.attrs.role).toBe('button');
    expect(apiKeyRow?.extraButton?.attrs.tabindex).toBe('0');
    expect(apiKeyRow?.extraButton?.attrs['aria-pressed']).toBe('false');
    expect(apiKeyRow?.extraButton?.attrs['aria-label']).toBe('showSecretLabel');
    expect(apiKeyRow?.extraButton?.tooltip).toBe('showSecretLabel');

    apiKeyRow?.extraButton?.click?.();
    expect(apiKeyRow?.textInput?.type).toBe('text');
    expect(apiKeyRow?.extraButton?.icon).toBe('eye-off');
    expect(apiKeyRow?.extraButton?.attrs['aria-pressed']).toBe('true');
    expect(apiKeyRow?.extraButton?.attrs['aria-label']).toBe('showSecretLabel');
    expect(apiKeyRow?.extraButton?.tooltip).toBe('hideSecretLabel');

    const enterPrevent = vi.fn();
    apiKeyRow?.extraButton?.keydown?.({ key: 'Enter', preventDefault: enterPrevent } as unknown as KeyboardEvent);
    expect(enterPrevent).toHaveBeenCalledTimes(1);
    expect(apiKeyRow?.textInput?.type).toBe('password');

    const spacePrevent = vi.fn();
    apiKeyRow?.extraButton?.keydown?.({ key: ' ', preventDefault: spacePrevent } as unknown as KeyboardEvent);
    expect(spacePrevent).toHaveBeenCalledTimes(1);
    expect(apiKeyRow?.textInput?.type).toBe('text');

    // Obsidian 1.16.1+ calls preventDefault() and toggles via its built-in handler before our listener runs.
    const alreadyHandledPrevent = vi.fn();
    apiKeyRow?.extraButton?.keydown?.({ key: 'Enter', defaultPrevented: true, preventDefault: alreadyHandledPrevent } as unknown as KeyboardEvent);
    expect(alreadyHandledPrevent).not.toHaveBeenCalled();
    expect(apiKeyRow?.textInput?.type).toBe('text');

    apiKeyRow?.extraButton?.click?.();
    expect(apiKeyRow?.textInput?.type).toBe('password');

    state.settings.length = 0;
    const bedrockTab = makeTab({ provider: 'bedrock-anthropic', bedrockAuthMethod: 'iam' });
    renderProviderSection(bedrockTab, makeContainer());
    const secretRow = state.settings.find((s) => s.name === 'bedrockIamSecretName');
    expect(secretRow?.textInput?.type).toBe('password');
    secretRow?.extraButton?.click?.();
    expect(secretRow?.textInput?.type).toBe('text');
    const sessionRow = state.settings.find((s) => s.name === 'bedrockIamSessionTokenName');
    expect(sessionRow?.textInput?.type).toBe('password');
    sessionRow?.extraButton?.click?.();
    expect(sessionRow?.textInput?.type).toBe('text');
  });

  it('uses Chinese provider names for zh-Hant instead of falling back to English', () => {
    const tab = makeTab({ language: 'zh-Hant' });
    renderProviderSection(tab, makeContainer());

    const providerRow = state.settings.find((s) => s.name === 'providerName');
    const ollama = providerRow?.options.find((o) => o.value === 'ollama');
    expect(ollama?.label).toBe('Ollama (本地)');
  });

  it('does not render a duplicate wikiLanguageName heading above the dropdown', () => {
    const tab = makeTab();
    renderLanguageSection(tab, makeContainer());

    const matching = state.settings.filter((s) => s.name === 'wikiLanguageName');
    expect(matching.some((s) => s.isHeading)).toBe(false);
    expect(matching).toHaveLength(1);
  });

  it('hiding advanced settings keeps saved values intact, and explicit reset requires confirmation', () => {
    const tab = makeTab({
      showAdvancedSettings: true,
      lintJaccardLinkThreshold: 0.55,
      lintJaccardBodyGate: 0.35,
      lintBigramThreshold: 0.65,
      writePdfMarkdownToVault: true,
      analyzeEmbeddedImages: true,
      saveEmbeddedImageEvidence: true,
      slugCase: 'preserve',
      canonicalEntityFolders: ['notes/people'],
      lintDedupIncludeSources: false,
      skipMentionOnlyCandidates: true,
      minAliasLength: 5,
      createStubsForUnresolvableLinks: false,
      streamIngest: 'always',
      legacyScorer: true,
      queryContextBudgetTokens: 32768,
      maxConversationHistory: 100,
      createWelcomeNote: false,
    });

    renderAdvancedSettingsSection(tab, makeContainer());

    // Toggle off MUST NOT wipe any saved field.
    const showToggle = state.settings.find((s) => s.name === 'showAdvancedSettingsName');
    showToggle?.toggleChange?.(false);
    expect(tab.tempSettings.showAdvancedSettings).toBe(false);
    expect(tab.tempSettings.lintJaccardLinkThreshold).toBe(0.55);
    expect(tab.tempSettings.lintJaccardBodyGate).toBe(0.35);
    expect(tab.tempSettings.lintBigramThreshold).toBe(0.65);
    expect(tab.tempSettings.writePdfMarkdownToVault).toBe(true);
    expect(tab.tempSettings.analyzeEmbeddedImages).toBe(true);
    expect(tab.tempSettings.saveEmbeddedImageEvidence).toBe(true);
    expect(tab.tempSettings.slugCase).toBe('preserve');
    expect(tab.tempSettings.canonicalEntityFolders).toEqual(['notes/people']);
    expect(tab.tempSettings.lintDedupIncludeSources).toBe(false);
    expect(tab.tempSettings.skipMentionOnlyCandidates).toBe(true);
    expect(tab.tempSettings.minAliasLength).toBe(5);
    expect(tab.tempSettings.createStubsForUnresolvableLinks).toBe(false);
    expect(tab.tempSettings.streamIngest).toBe('always');
    expect(tab.tempSettings.legacyScorer).toBe(true);
    expect(tab.tempSettings.queryContextBudgetTokens).toBe(32768);
    expect(tab.tempSettings.maxConversationHistory).toBe(100);
    expect(tab.tempSettings.createWelcomeNote).toBe(false);

    // Explicit Reset opens ConfirmModal with destructive styling; cancel leaves values untouched.
    const resetRow = state.settings.find((s) => s.name === 'resetAdvancedSettingsName');
    expect(resetRow?.buttonClick).toBeTypeOf('function');
    resetRow?.buttonClick?.();
    expect(state.confirmModalOptions).not.toBeNull();
    expect(state.confirmModalOptions?.destructive).toBe(true);

    state.confirmModalOptions?.onChoice(false);
    expect(tab.tempSettings.slugCase).toBe('preserve');

    // Confirming resets all 17 panel fields to defaults (including #1104 canonicalEntityFolders).
    state.confirmModalOptions?.onChoice(true);
    expect(tab.tempSettings.lintJaccardLinkThreshold).toBeUndefined();
    expect(tab.tempSettings.lintJaccardBodyGate).toBeUndefined();
    expect(tab.tempSettings.lintBigramThreshold).toBeUndefined();
    expect(tab.tempSettings.writePdfMarkdownToVault).toBeUndefined();
    expect(tab.tempSettings.analyzeEmbeddedImages).toBe(false);
    expect(tab.tempSettings.saveEmbeddedImageEvidence).toBe(false);
    expect(tab.tempSettings.slugCase).toBe('lower');
    expect(tab.tempSettings.canonicalEntityFolders).toEqual([]);
    expect(tab.tempSettings.lintDedupIncludeSources).toBeUndefined();
    expect(tab.tempSettings.skipMentionOnlyCandidates).toBe(false);
    expect(tab.tempSettings.minAliasLength).toBeUndefined();
    expect(tab.tempSettings.createStubsForUnresolvableLinks).toBe(true);
    expect(tab.tempSettings.streamIngest).toBeUndefined();
    expect(tab.tempSettings.legacyScorer).toBeUndefined();
    expect(tab.tempSettings.queryContextBudgetTokens).toBe(DEFAULT_SETTINGS.queryContextBudgetTokens);
    expect(tab.tempSettings.maxConversationHistory).toBe(DEFAULT_SETTINGS.maxConversationHistory);
    expect(tab.tempSettings.createWelcomeNote).toBe(DEFAULT_SETTINGS.createWelcomeNote);
  });
});
