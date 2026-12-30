import { beforeEach, describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';
import { installObsidianDomHelpers } from '../__support__/dom-helpers';
import { DEFAULT_SETTINGS } from '../../types';

const state = vi.hoisted(() => ({ buttonCount: 2, windowRow: true }));

function appendSettingRow(
  container: HTMLElement,
  name: string,
  build: (control: HTMLElement, doc: Document) => void,
): void {
  const doc = container.ownerDocument;
  const row = doc.createElement('div');
  row.className = 'setting-item';
  const nameEl = doc.createElement('div');
  nameEl.className = 'setting-item-name';
  nameEl.textContent = name;
  const control = doc.createElement('div');
  control.className = 'setting-item-control';
  build(control, doc);
  row.appendChild(nameEl);
  row.appendChild(control);
  container.appendChild(row);
}

vi.mock('../../ui/settings-sections/language-section', () => ({
  renderLanguageSection: () => {},
  renderInterfaceLanguageRow: () => {},
}));
vi.mock('../../ui/settings-sections/status-section', () => ({ renderStatusSection: () => {} }));
vi.mock('../../ui/settings-sections/provider-section', () => ({ renderProviderSection: () => {} }));
vi.mock('../../ui/settings-sections/model-section', () => ({ renderModelSection: () => {} }));
vi.mock('../../ui/settings-sections/advanced-section', () => ({ renderAdvancedSection: () => {} }));
vi.mock('../../ui/settings-sections/test-connection-section', () => ({ renderTestConnectionSection: () => {} }));
vi.mock('../../ui/settings-sections/wiki-config-section', () => ({ renderWikiConfigSection: () => {} }));
vi.mock('../../ui/settings-sections/advanced-settings-section', () => ({ renderAdvancedSettingsSection: () => {} }));
vi.mock('../../ui/settings-sections/auto-maintain-section', () => ({
  renderAutoMaintainSection: (_tab: unknown, container: HTMLElement) => {
    appendSettingRow(container, 'Single Toggle', (control, doc) => {
      const toggle = doc.createElement('div');
      toggle.setAttribute('role', 'checkbox');
      toggle.tabIndex = 0;
      toggle.id = 'single-toggle';
      control.appendChild(toggle);
    });
    if (state.windowRow) {
      for (const n of [1, 2]) {
        appendSettingRow(container, `Window ${n}`, (control, doc) => {
          const start = doc.createElement('select');
          start.id = n === 1 ? 'window-start' : `window-${n}-start`;
          const end = doc.createElement('select');
          end.id = n === 1 ? 'window-end' : `window-${n}-end`;
          const remove = doc.createElement('button');
          remove.id = `window-${n}-remove`;
          remove.setAttribute('aria-label', 'Remove allowed window');
          control.appendChild(start);
          control.appendChild(end);
          control.appendChild(remove);
        });
      }
    }
    appendSettingRow(container, 'Two Buttons', (control, doc) => {
      for (let i = 0; i < state.buttonCount; i += 1) {
        const btn = doc.createElement('button');
        btn.id = `row-btn-${i + 1}`;
        btn.textContent = `Action ${i + 1}`;
        control.appendChild(btn);
      }
    });
    appendSettingRow(container, 'Labeled Row', (control, doc) => {
      const first = doc.createElement('button');
      first.id = 'labeled-first';
      first.setAttribute('aria-label', 'First labeled');
      const second = doc.createElement('button');
      second.id = 'labeled-second';
      second.setAttribute('aria-label', 'Second labeled');
      control.appendChild(first);
      control.appendChild(second);
    });
  },
}));

import { LLMWikiSettingTab } from '../../ui/settings';

function createTab(): { tab: LLMWikiSettingTab; doc: Document } {
  const dom = new JSDOM('<!DOCTYPE html><body></body>');
  installObsidianDomHelpers(
    { HTMLElement: dom.window.HTMLElement, Document: dom.window.Document },
    dom.window.document,
  );
  (globalThis as Record<string, unknown>).activeDocument = dom.window.document;
  const settings = { ...DEFAULT_SETTINGS };
  const tab = new LLMWikiSettingTab(
    {} as ConstructorParameters<typeof LLMWikiSettingTab>[0],
    { settings, manifest: { name: 'Karpathy LLM Wiki' }, ribbonEntries: [] } as unknown as ConstructorParameters<
      typeof LLMWikiSettingTab
    >[1],
  );
  tab.tempSettings = settings;
  tab.containerEl = dom.window.document.createElement('div');
  dom.window.document.body.appendChild(tab.containerEl);
  tab.commitTempSettings = vi.fn(() => true);
  (tab.plugin as unknown as { saveSettings: () => Promise<void> }).saveSettings = vi.fn(async () => undefined);
  return { tab, doc: dom.window.document };
}

describe('#1232 A11y — Select all outside <summary> & Settings focus restoration', () => {
  const root = process.cwd();

  beforeEach(() => {
    state.buttonCount = 2;
    state.windowRow = true;
  });

  it('places the folder Select all button outside <summary> in MultiFileSuggestModal', () => {
    const src = readFileSync(join(root, 'src/ui/modals/MultiFileSuggestModal-class.ts'), 'utf8');
    expect(src).not.toContain("summary.createEl('button'");
    expect(src).toContain('llm-wiki-multi-file-folder-actions');
    expect(src).toContain("type: 'button'");
  });

  it('restores focus to the exact control inside single- and multi-control rows across display()', () => {
    const { tab, doc } = createTab();
    tab.display();

    // Single toggle
    doc.getElementById('single-toggle')!.focus();
    tab.display();
    expect(doc.activeElement?.id).toBe('single-toggle');

    // Allowed window end time (second <select> in row — must NOT jump to start time)
    doc.getElementById('window-end')!.focus();
    tab.display();
    expect(doc.activeElement?.id).toBe('window-end');

    // Duplicate aria-label across two window rows ("Remove allowed window" on Window 2 must stay on Window 2)
    doc.getElementById('window-2-remove')!.focus();
    tab.display();
    expect(doc.activeElement?.id).toBe('window-2-remove');

    // Second button in a multi-button row
    doc.getElementById('row-btn-2')!.focus();
    tab.display();
    expect(doc.activeElement?.id).toBe('row-btn-2');

    // aria-label match wins over earlier sibling in the same row
    doc.getElementById('labeled-second')!.focus();
    tab.display();
    expect(doc.activeElement?.id).toBe('labeled-second');

    // Save button outside .setting-item
    const saveBtn = tab.containerEl.querySelector<HTMLButtonElement>('.llm-wiki-settings-tabbar-save');
    expect(saveBtn).not.toBeNull();
    saveBtn!.focus();
    tab.display();
    expect(doc.activeElement?.textContent?.trim()).toBe('Save Settings');
  });

  it('does not jump focus to the first button when the previously focused row index disappears', () => {
    const { tab, doc } = createTab();
    tab.display();
    doc.getElementById('row-btn-2')!.focus();
    expect(doc.activeElement?.id).toBe('row-btn-2');

    state.buttonCount = 1;
    tab.display();
    expect(doc.activeElement?.id).not.toBe('row-btn-1');
    expect(doc.activeElement).toBe(doc.body);
  });
});
