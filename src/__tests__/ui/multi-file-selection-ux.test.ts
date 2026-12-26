import { describe, expect, it } from 'vitest';
import { IngestQueue } from '../../core/ingest-queue';
import { MultiFileSuggestModal, toggleFolderCheckboxes } from '../../ui/modals/MultiFileSuggestModal-class';
import type { App, TFile } from 'obsidian';
import type { LLMWikiSettings } from '../../types';

function makeModal(queue: IngestQueue, language = 'en') {
  let counterText = '';
  const modal = new MultiFileSuggestModal(
    {} as App,
    { wikiFolder: 'wiki', language } as unknown as LLMWikiSettings,
    queue,
  );
  const internal = modal as unknown as {
    leftEl: { querySelectorAll: () => HTMLInputElement[] };
    counterEl: { setText: (v: string) => void };
    cancelAllBtn: { disabled: boolean };
    confirmBtn: { disabled: boolean };
    diskStates: Map<string, string>;
    setSelected: (path: string, on: boolean) => void;
    refreshRowStates: () => void;
    updateCounter: () => void;
  };
  internal.leftEl = { querySelectorAll: () => [] };
  internal.counterEl = { setText: (v: string) => { counterText = v; } };
  internal.cancelAllBtn = { disabled: false };
  internal.confirmBtn = { disabled: false };
  return { internal, getCounterText: () => counterText };
}

describe('MultiFileSuggestModal selection & button disabled UX (#1159)', () => {
  it('disables both buttons when nothing is selected and the queue is empty', () => {
    const queue = new IngestQueue();
    const { internal, getCounterText } = makeModal(queue);

    internal.updateCounter();

    expect(internal.cancelAllBtn.disabled).toBe(true);
    expect(internal.confirmBtn.disabled).toBe(true);
    expect(getCounterText()).toBe('0 pending · 0 done · 0 failed');
  });

  it('enables confirm and shows selection count as soon as a file is selected', () => {
    const queue = new IngestQueue();
    const { internal, getCounterText } = makeModal(queue);

    internal.setSelected('notes/a.md', true);
    expect(internal.confirmBtn.disabled).toBe(false);
    expect(internal.cancelAllBtn.disabled).toBe(true);
    expect(getCounterText()).toBe('1 selected · 0 pending · 0 done · 0 failed');

    internal.setSelected('notes/a.md', false);
    expect(internal.confirmBtn.disabled).toBe(true);
    expect(getCounterText()).toBe('0 pending · 0 done · 0 failed');
  });

  it('enables cancel-all only while pending or running jobs exist', () => {
    const queue = new IngestQueue();
    const { internal, getCounterText } = makeModal(queue);
    const ids = queue.enqueue([{ path: 'notes/a.md', basename: 'a' } as TFile]);

    internal.updateCounter();
    expect(internal.cancelAllBtn.disabled).toBe(false);
    expect(getCounterText()).toBe('1 pending · 0 done · 0 failed');

    queue.start(ids[0]);
    queue.complete(ids[0], true);
    internal.updateCounter();
    expect(internal.cancelAllBtn.disabled).toBe(true);
    expect(getCounterText()).toBe('0 pending · 1 done · 0 failed');
  });

  it('prunes completed and disk-settled rows from selected so locked rows are not counted or re-queued', () => {
    const queue = new IngestQueue();
    const { internal, getCounterText } = makeModal(queue);
    const ids = queue.enqueue([
      { path: 'notes/a.md', basename: 'a' } as TFile,
      { path: 'notes/b.md', basename: 'b' } as TFile,
    ]);
    internal.setSelected('notes/a.md', true);
    internal.setSelected('notes/b.md', true);
    internal.setSelected('notes/c.md', true);
    expect(getCounterText()).toBe('3 selected · 2 pending · 0 done · 0 failed');

    queue.start(ids[0]);
    queue.complete(ids[0], true);
    queue.start(ids[1]);
    queue.complete(ids[1], true);
    internal.diskStates.set('notes/c.md', 'ingested');

    internal.refreshRowStates();
    internal.updateCounter();

    expect(internal.confirmBtn.disabled).toBe(true);
    expect(getCounterText()).toBe('0 pending · 2 done · 0 failed');
  });

  it('localizes the entire counter line', () => {
    const queue = new IngestQueue();
    const { internal, getCounterText } = makeModal(queue, 'de');
    queue.enqueue([{ path: 'notes/a.md', basename: 'a' } as TFile]);
    internal.setSelected('notes/b.md', true);

    expect(getCounterText()).toBe('1 ausgewählt · 1 ausstehend · 0 abgeschlossen · 0 fehlgeschlagen');
  });

  it('toggles enabled direct-child checkboxes between select-all and deselect-all (#1159)', () => {
    const makeCb = (path: string, checked: boolean, disabled = false) => ({
      checked,
      disabled,
      dataset: { filePath: path },
    }) as unknown as HTMLInputElement;
    const cbs = [makeCb('a.md', false), makeCb('b.md', true), makeCb('c.md', true, true)];
    const calls: Array<[string, boolean]> = [];
    const setSelected = (path: string, on: boolean) => calls.push([path, on]);

    // Not all enabled rows are checked -> selects remaining enabled rows.
    const allSelectedAfterFirst = toggleFolderCheckboxes(cbs, setSelected);
    expect(allSelectedAfterFirst).toBe(true);
    expect(cbs[0].checked).toBe(true);
    expect(cbs[1].checked).toBe(true);
    expect(cbs[2].checked).toBe(true);

    // All enabled rows are checked -> deselects all enabled rows, skips disabled.
    const allSelectedAfterSecond = toggleFolderCheckboxes(cbs, setSelected);
    expect(allSelectedAfterSecond).toBe(false);
    expect(cbs[0].checked).toBe(false);
    expect(cbs[1].checked).toBe(false);
    expect(cbs[2].checked).toBe(true);
    expect(calls).toEqual([
      ['a.md', true],
      ['b.md', true],
      ['a.md', false],
      ['b.md', false],
    ]);
  });

  it('syncs folder bulk button aria-pressed and class when setSelected changes one row (#1159)', () => {
    const queue = new IngestQueue();
    const { internal } = makeModal(queue);
    const attrs = new Map<string, string>();
    const classes = new Set<string>();
    const cbA = { checked: true, disabled: false, dataset: { filePath: 'notes/a.md' } } as unknown as HTMLInputElement;
    const cbB = { checked: false, disabled: false, dataset: { filePath: 'notes/b.md' } } as unknown as HTMLInputElement;
    const details = {
      querySelectorAll: () => [cbA, cbB],
    };
    let buttonText = '';
    const bulkBtn = {
      disabled: false,
      parentElement: { parentElement: details },
      setAttribute: (k: string, v: string) => attrs.set(k, v),
      setText: (text: string) => { buttonText = text; },
      classList: {
        toggle: (cls: string, force: boolean) => {
          if (force) classes.add(cls);
          else classes.delete(cls);
        },
      },
    } as unknown as HTMLButtonElement;
    internal.leftEl = {
      querySelectorAll: () => [bulkBtn],
    } as unknown as { querySelectorAll: () => HTMLInputElement[] };

    internal.setSelected('notes/a.md', true);
    expect(attrs.get('aria-pressed')).toBe('false');
    expect(classes.has('is-all-selected')).toBe(false);
    expect(buttonText).toBe('Select all');

    cbB.checked = true;
    internal.setSelected('notes/b.md', true);
    expect(attrs.get('aria-pressed')).toBe('true');
    expect(classes.has('is-all-selected')).toBe(true);
    expect(buttonText).toBe('Deselect all');

    cbA.checked = false;
    internal.setSelected('notes/a.md', false);
    expect(attrs.get('aria-pressed')).toBe('false');
    expect(classes.has('is-all-selected')).toBe(false);
    expect(buttonText).toBe('Select all');
  });
});
