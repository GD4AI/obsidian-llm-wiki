// Issue #326 Track B — the folder field in the bottom Advanced panel.
//
// Two things are asserted here and both are about what the *user* gets, not about internals: the
// field renders with the current value, and clearing it stores `[]` rather than `undefined` so
// "the user turned it off" survives a settings round-trip.
//
// The parsing rules are the contract: a comma-separated list, trimmed, and an empty entry is not a
// folder. A trailing comma is the common typo and must not become a folder named "".

import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../../types';
import type { LLMWikiSettings } from '../../types/settings';
import { renderCanonicalFolders } from '../../ui/settings-sections/advanced-settings-section';
import type { LLMWikiSettingTab } from '../../ui/settings';

const { names, descs, placeholders, values, changes } = vi.hoisted(() => ({
  names: [] as string[],
  descs: [] as string[],
  placeholders: [] as string[],
  values: [] as string[],
  changes: [] as Array<(value: string) => void>,
}));

vi.mock('obsidian', () => {
  class TextMock {
    setPlaceholder(value: string): this { placeholders.push(value); return this; }
    setValue(value: string): this { values.push(value); return this; }
    onChange(callback: (value: string) => void): this { changes.push(callback); return this; }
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
  return { Setting: SettingMock, Notice: class { constructor() {} } };
});

const EN: Record<string, string> = {
  canonicalFoldersName: 'Notes the wiki should defer to',
  canonicalFoldersDesc: 'Folders holding your own notes…',
  canonicalFoldersPlaceholder: 'notes/people, notes/companies',
};

function render(over: Partial<LLMWikiSettings>) {
  names.length = 0;
  descs.length = 0;
  placeholders.length = 0;
  values.length = 0;
  changes.length = 0;
  const tab = {
    tempSettings: { ...DEFAULT_SETTINGS, ...over } as LLMWikiSettings,
    getText: (key: string) => EN[key] ?? key,
  } as unknown as LLMWikiSettingTab;
  renderCanonicalFolders(tab.tempSettings, {} as HTMLElement, tab);
  return { tab, changes: [...changes] };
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
    // `undefined` would make "cleared" indistinguishable from "never set" after a round-trip.
    expect(tab.tempSettings.canonicalEntityFolders).toEqual([]);
  });
});
