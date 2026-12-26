// Issue #326 Track B — the folder field in the bottom Advanced panel.
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../../types';
import type { LLMWikiSettings } from '../../types/settings';
import { renderCanonicalFolders } from '../../ui/settings-sections/advanced-settings-section';
import type { SettingsTabHost } from '../../ui/settings-host';

const { names, descs, placeholders, values, changes, blurs, notices } = vi.hoisted(() => ({
  names: [] as string[],
  descs: [] as string[],
  placeholders: [] as string[],
  values: [] as string[],
  changes: [] as Array<(value: string) => void>,
  blurs: [] as Array<() => void>,
  notices: [] as string[],
}));

vi.mock('obsidian', () => {
  class TextMock {
    private current = '';
    inputEl = {
      addEventListener: (event: string, cb: () => void) => {
        if (event === 'blur') blurs.push(cb);
      },
    };
    setPlaceholder(value: string): this { placeholders.push(value); return this; }
    setValue(value: string): this { this.current = value; values.push(value); return this; }
    getValue(): string { return this.current; }
    onChange(callback: (value: string) => void): this {
      changes.push((value: string) => {
        this.current = value;
        callback(value);
      });
      return this;
    }
  }
  class SettingMock {
    constructor(_containerEl: HTMLElement) { names.push(''); }
    setName(value: string): this { names[names.length - 1] = value; return this; }
    setDesc(value: string): this { descs.push(value); return this; }
    addText(callback: (control: TextMock) => void): this {
      callback(new TextMock());
      return this;
    }
  }
  return {
    Modal: class {},
    Setting: SettingMock,
    Notice: class { constructor(message: string) { notices.push(message); } },
  };
});

const EN: Record<string, string> = {
  canonicalFoldersName: 'Notes the wiki should defer to',
  canonicalFoldersDesc: 'Folders holding your own notes…',
  canonicalFoldersPlaceholder: 'notes/people, notes/companies',
  canonicalFoldersInvalid: 'Not a folder in this vault: {{path}}',
};

function render(over: Partial<LLMWikiSettings>) {
  names.length = 0;
  descs.length = 0;
  placeholders.length = 0;
  values.length = 0;
  changes.length = 0;
  blurs.length = 0;
  notices.length = 0;
  const tab = {
    tempSettings: { ...DEFAULT_SETTINGS, ...over } as LLMWikiSettings,
    getText: (key: string) => EN[key] ?? key,
  } as unknown as SettingsTabHost;
  renderCanonicalFolders(tab.tempSettings, {} as HTMLElement, tab);
  return { tab, changes: [...changes], blurs: [...blurs] };
}

describe('#326 — the canonical-folder field', () => {
  it('renders the row with its name, description and placeholder', () => {
    render({});
    expect(names).toEqual(['Notes the wiki should defer to']);
    expect(descs).toEqual(['Folders holding your own notes…']);
    expect(placeholders).toEqual(['notes/people, notes/companies']);
  });

  it('shows the stored folders as one comma-separated value', () => {
    render({ canonicalEntityFolders: ['notes/people', 'notes/companies'] });
    expect(values).toEqual(['notes/people, notes/companies']);
  });

  it('shows an empty field when nothing is stored', () => {
    render({ canonicalEntityFolders: [] });
    expect(values).toEqual(['']);
  });

  it('parses a comma-separated list and trims each entry', () => {
    const { tab, changes } = render({});
    changes[0]('  notes/people ,notes/companies  ');
    expect(tab.tempSettings.canonicalEntityFolders).toEqual(['notes/people', 'notes/companies']);
  });

  it('drops an empty entry, so a trailing comma is not a folder named ""', () => {
    const { tab, changes } = render({});
    changes[0]('notes/people, , ');
    expect(tab.tempSettings.canonicalEntityFolders).toEqual(['notes/people']);
  });

  it('stores [] when the field is cleared, not undefined', () => {
    const { tab, changes } = render({ canonicalEntityFolders: ['notes'] });
    changes[0]('   ');
    expect(tab.tempSettings.canonicalEntityFolders).toEqual([]);
  });

  it('rejects folders overlapping wikiFolder in either direction and notifies the user on blur (#1104 finding 2, #1232)', () => {
    const { tab, changes, blurs } = render({ wikiFolder: 'vault/wiki' });
    changes[0]('notes, vault, vault/wiki, vault/wiki/entities');
    expect(tab.tempSettings.canonicalEntityFolders).toEqual(['notes']);
    expect(notices).toHaveLength(0);
    blurs[0]();
    expect(notices).toHaveLength(1);
    expect(notices[0]).toContain('vault');
  });
});
