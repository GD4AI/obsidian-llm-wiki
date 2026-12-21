import { describe, expect, it } from 'vitest';
import { IngestQueue } from '../../core/ingest-queue';
import { MultiFileSuggestModal } from '../../ui/modals/MultiFileSuggestModal-class';
import type { App, TFile } from 'obsidian';
import type { LLMWikiSettings } from '../../types';

function makeModal(queue: IngestQueue) {
  let counterText = '';
  const modal = new MultiFileSuggestModal(
    {} as App,
    { wikiFolder: 'wiki', language: 'en' } as unknown as LLMWikiSettings,
    queue,
  );
  const internal = modal as unknown as {
    counterEl: { setText: (v: string) => void };
    cancelAllBtn: { disabled: boolean };
    confirmBtn: { disabled: boolean };
    setSelected: (path: string, on: boolean) => void;
    updateCounter: () => void;
  };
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
});
