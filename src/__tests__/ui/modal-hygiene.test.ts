import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Notice, type App, type Setting } from 'obsidian';
import { ConfirmModal } from '../../ui/modals/ConfirmModal-class';
import { SuggestSaveModal } from '../../ui/query/SuggestSaveModal-class';
import { SchemaDiffModal } from '../../ui/schema-diff-modal';
import { setSettingsVisible } from '../../ui/settings-helpers';
import type { QueryPluginHost } from '../../ui/query/host';

type NoticeWithInstances = typeof Notice & {
  instances: Array<{ message: string; hidden: boolean }>;
};

class FakeEl {
  tag: string;
  textContent = '';
  cls = '';
  attr: Record<string, string> = {};
  disabled = false;
  style = { display: '' };
  children: FakeEl[] = [];
  listeners: Record<string, Array<() => void>> = {};
  private classSet = new Set<string>();

  classList = {
    add: (...names: string[]) => { for (const n of names) this.classSet.add(n); },
    remove: (...names: string[]) => { for (const n of names) this.classSet.delete(n); },
    contains: (name: string) => this.classSet.has(name),
    toggle: (name: string, force?: boolean) => {
      const next = force ?? !this.classSet.has(name);
      if (next) this.classSet.add(name);
      else this.classSet.delete(name);
      return next;
    },
  };

  constructor(tag: string) {
    this.tag = tag;
  }

  addClass(...names: string[]) {
    this.classList.add(...names);
  }

  removeClass(...names: string[]) {
    this.classList.remove(...names);
  }

  empty() {
    this.children = [];
  }

  createEl(tag: string, opts?: { text?: string; cls?: string; attr?: Record<string, string> }): FakeEl {
    const child = new FakeEl(tag);
    if (opts?.text) child.textContent = opts.text;
    if (opts?.cls) {
      child.cls = opts.cls;
      for (const name of opts.cls.split(/\s+/).filter(Boolean)) child.classSet.add(name);
    }
    if (opts?.attr) child.attr = { ...opts.attr };
    this.children.push(child);
    return child;
  }

  createDiv(opts?: { text?: string; cls?: string; attr?: Record<string, string> }): FakeEl {
    return this.createEl('div', opts);
  }

  createSpan(opts?: { text?: string; cls?: string }): FakeEl {
    return this.createEl('span', opts);
  }

  addEventListener(event: string, cb: () => void) {
    (this.listeners[event] ??= []).push(cb);
  }

  click() {
    for (const cb of this.listeners.click ?? []) cb();
  }

  findAll(pred: (el: FakeEl) => boolean): FakeEl[] {
    const out: FakeEl[] = [];
    for (const c of this.children) {
      if (pred(c)) out.push(c);
      out.push(...c.findAll(pred));
    }
    return out;
  }
}

describe('#1159 modal and visibility hygiene', () => {
  beforeEach(() => {
    (Notice as NoticeWithInstances).instances.length = 0;
  });

  it('ConfirmModal uses CSS classes instead of inline style attributes and places cancel before confirm', () => {
    const modal = new ConfirmModal({} as App, {
      title: 'Clear?',
      body: 'This clears history.',
      cancelText: 'Cancel',
      confirmText: 'Clear',
      destructive: true,
      onChoice: vi.fn(),
    });
    const contentEl = new FakeEl('div');
    modal.contentEl = contentEl as unknown as HTMLElement;
    modal.modalEl = new FakeEl('div') as unknown as HTMLElement;
    modal.onOpen();

    const rows = contentEl.findAll(el => el.classList.contains('llm-wiki-confirm-actions'));
    expect(rows).toHaveLength(1);
    expect(contentEl.findAll(el => 'style' in el.attr)).toHaveLength(0);

    const buttons = rows[0].findAll(el => el.tag === 'button');
    expect(buttons.map(b => b.textContent)).toEqual(['Cancel', 'Clear']);
    expect(buttons[1].classList.contains('mod-warning')).toBe(true);
    expect(buttons[1].classList.contains('llm-wiki-confirm-action-primary')).toBe(true);
  });

  it('SuggestSaveModal orders secondary dismiss before primary mod-cta', () => {
    const host = { settings: { language: 'en' } } as unknown as QueryPluginHost;
    const modal = new SuggestSaveModal({} as App, host, { messages: [] });
    const contentEl = new FakeEl('div');
    modal.contentEl = contentEl as unknown as HTMLElement;
    modal.modalEl = new FakeEl('div') as unknown as HTMLElement;
    modal.onOpen();

    const row = contentEl.findAll(el => el.classList.contains('llm-wiki-suggest-save-buttons'))[0];
    const buttons = row.findAll(el => el.tag === 'button');
    expect(buttons).toHaveLength(2);
    expect(buttons[0].classList.contains('mod-cta')).toBe(false);
    expect(buttons[1].classList.contains('mod-cta')).toBe(true);
  });

  it('ConfirmModal renders previewItems as a list and shows the preview note', () => {
    const modal = new ConfirmModal({} as App, {
      title: 'Merge duplicates?',
      body: 'Duplicate content will be combined.',
      previewItems: ['[[a]] and [[b]] — same concept', '[[c]] and [[d]] — same concept'],
      previewNote: 'Showing 2 of 5 pairs.',
      cancelText: 'Cancel',
      confirmText: 'Merge',
      onChoice: vi.fn(),
    });
    const contentEl = new FakeEl('div');
    modal.contentEl = contentEl as unknown as HTMLElement;
    modal.modalEl = new FakeEl('div') as unknown as HTMLElement;
    modal.onOpen();

    const list = contentEl.findAll(el => el.classList.contains('llm-wiki-confirm-preview'))[0];
    expect(list.tag).toBe('ul');
    expect(list.findAll(el => el.tag === 'li').map(el => el.textContent)).toEqual([
      '[[a]] and [[b]] — same concept',
      '[[c]] and [[d]] — same concept',
    ]);
    const note = contentEl.findAll(el => el.classList.contains('llm-wiki-confirm-preview-note'))[0];
    expect(note.textContent).toBe('Showing 2 of 5 pairs.');
  });

  it('SchemaDiffModal surfaces a user-visible Notice when onApply rejects', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const modal = new SchemaDiffModal({} as App, {
        currentBody: '# A',
        newBody: '# B',
        language: 'en',
        onApply: () => Promise.reject(new Error('disk full')),
        onRegenerate: () => {},
      });
      const contentEl = new FakeEl('div');
      modal.contentEl = contentEl as unknown as HTMLElement;
      modal.modalEl = new FakeEl('div') as unknown as HTMLElement;
      modal.onOpen();

      const applyBtn = contentEl.findAll(el => el.tag === 'button' && el.classList.contains('mod-cta'))[0];
      applyBtn.click();
      await Promise.resolve();
      await Promise.resolve();

      const instances = (Notice as NoticeWithInstances).instances;
      expect(instances).toHaveLength(1);
      expect(instances[0].message).toContain('disk full');
      expect(applyBtn.disabled).toBe(false);
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('setSettingsVisible toggles llm-wiki-setting-hidden without setting inline style.display', () => {
    const el = new FakeEl('div');
    const setting = { settingEl: el } as unknown as Setting;

    setSettingsVisible([setting, null], false);
    expect(el.classList.contains('llm-wiki-setting-hidden')).toBe(true);
    expect(el.style.display).toBe('');

    setSettingsVisible([setting], true);
    expect(el.classList.contains('llm-wiki-setting-hidden')).toBe(false);
    expect(el.style.display).toBe('');
  });
});
