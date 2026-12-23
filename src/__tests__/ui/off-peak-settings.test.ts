import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, type LLMWikiSettings } from '../../types';
import type { SettingsTabHost } from '../../ui/settings-host';

interface CapturedDropdown {
  options: Array<{ value: string; label: string }>;
  value: string;
  onChange?: (val: string) => void;
}

interface CapturedSetting {
  name: string;
  desc: string;
  badges: string[];
  dropdowns: CapturedDropdown[];
  buttons: Array<{ text: string; onClick?: () => void }>;
  extraButtons: Array<{ icon: string; ariaLabel?: string; onClick?: () => void }>;
}

const state = vi.hoisted(() => ({ settings: [] as CapturedSetting[] }));

vi.mock('obsidian', () => {
  class ControlMock {
    inputEl = { type: 'text', min: '', max: '', classList: { add: vi.fn() } };
    private readonly rec: CapturedSetting;
    private dd: CapturedDropdown | null = null;
    private btn: { text: string; onClick?: () => void } | null = null;
    constructor(rec: CapturedSetting) { this.rec = rec; }
    addOption(value: string, label: string): this {
      if (!this.dd) {
        this.dd = { options: [], value: '' };
        this.rec.dropdowns.push(this.dd);
      }
      this.dd.options.push({ value, label });
      return this;
    }
    setValue(v: string): this {
      if (this.dd) this.dd.value = v;
      return this;
    }
    setPlaceholder(): this { return this; }
    setButtonText(text: string): this {
      this.btn = { text };
      this.rec.buttons.push(this.btn);
      return this;
    }
    setCta(): this { return this; }
    onChange(cb: (val: string) => void): this {
      if (this.dd) this.dd.onChange = cb;
      return this;
    }
    onClick(cb: () => void): this {
      if (this.btn) this.btn.onClick = cb;
      return this;
    }
  }

  class ExtraBtnMock {
    private readonly rec: { icon: string; ariaLabel?: string; onClick?: () => void };
    extraSettingsEl = {
      setAttribute: (k: string, v: string) => {
        if (k === 'aria-label') this.rec.ariaLabel = v;
      },
    };
    constructor(rec: { icon: string; ariaLabel?: string; onClick?: () => void }) { this.rec = rec; }
    setIcon(icon: string): this { this.rec.icon = icon; return this; }
    setTooltip(): this { return this; }
    onClick(cb: () => void): this { this.rec.onClick = cb; return this; }
  }

  class SettingMock {
    private readonly rec: CapturedSetting;
    descEl = {
      setText: (text: string) => { this.rec.desc = text; },
      createSpan: ({ text }: { text: string }) => { this.rec.badges.push(text); },
    };
    controlEl = { createSpan: () => ({}) };
    constructor(_container: HTMLElement) {
      this.rec = { name: '', desc: '', badges: [], dropdowns: [], buttons: [], extraButtons: [] };
      state.settings.push(this.rec);
    }
    setName(name: string): this { this.rec.name = name; return this; }
    setDesc(desc: string): this { this.rec.desc = desc; return this; }
    setHeading(): this { return this; }
    addToggle(cb: (c: ControlMock) => void): this { cb(new ControlMock(this.rec)); return this; }
    addDropdown(cb: (c: ControlMock) => void): this { cb(new ControlMock(this.rec)); return this; }
    addText(cb: (c: ControlMock) => void): this { cb(new ControlMock(this.rec)); return this; }
    addButton(cb: (c: ControlMock) => void): this { cb(new ControlMock(this.rec)); return this; }
    addExtraButton(cb: (c: ExtraBtnMock) => void): this {
      const eb = { icon: '' };
      this.rec.extraButtons.push(eb);
      cb(new ExtraBtnMock(eb));
      return this;
    }
  }

  return { Setting: SettingMock, Notice: class {}, TFolder: class {}, Modal: class {} };
});

vi.mock('../../ui/modals', () => ({ FolderSuggestModal: class {} }));

import { renderAutoMaintainSection } from '../../ui/settings-sections/auto-maintain-section';

function makeContainer(): HTMLElement {
  return {
    createDiv: () => ({ setText: vi.fn() }),
    createEl: () => ({}),
  } as unknown as HTMLElement;
}

function makeTab(overrides: Partial<LLMWikiSettings>): SettingsTabHost {
  return {
    tempSettings: { ...DEFAULT_SETTINGS, ...overrides },
    app: {},
    display: vi.fn(),
    getText: (k: string) => k,
  } as unknown as SettingsTabHost;
}

beforeEach(() => {
  state.settings.length = 0;
});

describe('Off-peak scheduling UI (#295 E2E improvements)', () => {
  it('hides off-peak settings when neither auto-watch (auto) nor periodic lint is active', () => {
    renderAutoMaintainSection(makeTab({ autoWatchSources: false, periodicLint: 'off' }), makeContainer());
    expect(state.settings.some(s => s.name === 'offPeakEnableName')).toBe(false);

    state.settings.length = 0;
    renderAutoMaintainSection(
      makeTab({ autoWatchSources: true, autoWatchMode: 'notify', periodicLint: 'off' }),
      makeContainer(),
    );
    expect(state.settings.some(s => s.name === 'offPeakEnableName')).toBe(false);
  });

  it('shows off-peak settings for auto-watch (auto) without periodic-lint gate toggle', () => {
    renderAutoMaintainSection(
      makeTab({ autoWatchSources: true, autoWatchMode: 'auto', periodicLint: 'off', offPeakScheduleEnabled: true }),
      makeContainer(),
    );
    expect(state.settings.some(s => s.name === 'offPeakEnableName')).toBe(true);
    expect(state.settings.some(s => s.name === 'offPeakGateLintName')).toBe(false);
    // No DeepSeek preset button anywhere.
    expect(state.settings.flatMap(s => s.buttons).some(b => /deepseek|preset/i.test(b.text))).toBe(false);
  });

  it('supports dropdown rows, prevents start === end, flags wraparound, and removes rows', () => {
    const tab = makeTab({
      periodicLint: 'daily',
      offPeakScheduleEnabled: true,
      blockedUtcWindows: '22:00-02:00',
    });
    renderAutoMaintainSection(tab, makeContainer());

    expect(state.settings.some(s => s.name === 'offPeakGateLintName')).toBe(true);
    const row = state.settings.find(s => s.name === 'offPeakWindowLabel');
    expect(row).toBeDefined();
    expect(row?.badges).toContain('offPeakRowWraparound');
    expect(row?.dropdowns).toHaveLength(2);

    // Changing start to match end (02:00 = 120) auto-advances end so start !== end is preserved.
    row?.dropdowns[0].onChange?.('120');
    expect(tab.tempSettings.blockedUtcWindows).toBe('02:00-03:00');

    // Re-render as tab.display() does in Obsidian, then add a second window (skips overlapping 02:00-03:00).
    state.settings.length = 0;
    renderAutoMaintainSection(tab, makeContainer());
    const header = state.settings.find(s => s.name === 'offPeakWindowsName');
    header?.buttons[0].onClick?.();
    expect(tab.tempSettings.blockedUtcWindows).toBe('02:00-03:00, 00:00-02:00');

    // Re-render and remove the first window.
    state.settings.length = 0;
    renderAutoMaintainSection(tab, makeContainer());
    const firstRow = state.settings.find(s => s.name === 'offPeakWindowLabel');
    firstRow?.extraButtons[0].onClick?.();
    expect(tab.tempSettings.blockedUtcWindows).toBe('00:00-02:00');
  });
});
