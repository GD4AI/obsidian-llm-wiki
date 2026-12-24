import { describe, expect, it, vi } from 'vitest';
import { splitStatusBarParts, splitStatusBarSegments } from '../../core/status-bar';
import { registerStatusBarAndCallbacks, type CommandRegistryHost } from '../../main-commands/command-registry';
import { updateStatusBar } from '../../main-commands/status-bar-dom';

function makeFakeBar() {
  const classes = new Set<string>();
  const attrs = new Map<string, string>();
  const spans: Array<{ cls: string; text: string }> = [];
  let text = '';
  return {
    classes,
    attrs,
    spans,
    getText: () => (spans.length > 0 ? spans.map(s => s.text).join('') : text),
    onclick: null as (() => void) | null,
    onkeydown: null as ((evt: KeyboardEvent) => void) | null,
    addClass: (...names: string[]) => { for (const n of names) classes.add(n); },
    removeClass: (...names: string[]) => { for (const n of names) classes.delete(n); },
    setText: (value: string) => { spans.length = 0; text = value; },
    empty: () => { spans.length = 0; text = ''; },
    createSpan: (opts: { cls: string; text: string }) => { spans.push(opts); return opts; },
    setAttr: (key: string, value: string) => { attrs.set(key, value); },
  };
}

function makeHost(bar: ReturnType<typeof makeFakeBar>) {
  const cancelIngestion = vi.fn();
  const cancelLint = vi.fn();
  let ingestStart: ((filename?: string) => void) | undefined;
  let ingestRunning = false;
  let lintRunning = false;

  const host = {
    settings: { language: 'en' },
    batchProgress: null,
    activeIngestFilename: undefined,
    ingestStatusBar: null,
    addStatusBarItem: () => bar,
    wikiEngine: {
      isIngesting: () => ingestRunning,
      isLintRunning: () => lintRunning,
      cancelIngestion,
      cancelLint,
      setIngestionCallbacks: (onStart: (filename?: string) => void) => { ingestStart = onStart; },
      setLintCallbacks: () => {},
      setStatusBarUpdateCallback: () => {},
    },
  } as unknown as CommandRegistryHost;

  return {
    host,
    cancelIngestion,
    cancelLint,
    setIngesting: (v: boolean) => { ingestRunning = v; },
    setLintRunning: (v: boolean) => { lintRunning = v; },
    fireIngestStart: (filename?: string) => ingestStart?.(filename),
  };
}

describe('splitStatusBarParts (#1192)', () => {
  it('separates truncatable detail from the trailing action hint', () => {
    expect(splitStatusBarParts('My Note · Generating summary · Ingesting... click to cancel', 'Ingesting... click to cancel')).toEqual({
      detail: 'My Note · Generating summary',
      action: 'Ingesting... click to cancel',
    });
  });

  it('keeps the action hint intact when it is the entire string', () => {
    expect(splitStatusBarParts('Ingesting... click to cancel', 'Ingesting... click to cancel')).toEqual({
      detail: '',
      action: 'Ingesting... click to cancel',
    });
  });

  it('splits counter, filename, stage, and action into independent segments', () => {
    expect(splitStatusBarSegments(
      '[4/10] Chronische Niereninsuffizienz · [2/25] Creating summary... · Ingesting... click to cancel',
      'Ingesting... click to cancel',
      'Chronische Niereninsuffizienz',
    )).toEqual({
      counter: '[4/10] ',
      filename: 'Chronische Niereninsuffizienz',
      stage: '[2/25] Creating summary...',
      action: 'Ingesting... click to cancel',
    });

    expect(splitStatusBarSegments(
      '[2/25] Creating summary... · Lint running... click to cancel',
      'Lint running... click to cancel',
      '',
    )).toEqual({
      counter: '[2/25] ',
      filename: '',
      stage: 'Creating summary...',
      action: 'Lint running... click to cancel',
    });
  });
});

describe('registerStatusBarAndCallbacks & updateStatusBar (#1159 / #1192)', () => {
  it('marks the status bar interactive with mod-clickable, role, tabindex, and aria-label', () => {
    const bar = makeFakeBar();
    const { host } = makeHost(bar);

    registerStatusBarAndCallbacks(host);

    expect(bar.classes.has('llm-wiki-status-bar')).toBe(true);
    expect(bar.classes.has('mod-clickable')).toBe(true);
    expect(bar.classes.has('llm-wiki-status-bar-hidden')).toBe(true);
    expect(bar.attrs.get('role')).toBe('button');
    expect(bar.attrs.get('tabindex')).toBe('0');
    expect(bar.attrs.get('aria-label')).toBeTruthy();
  });

  it('triggers cancel on Enter and Space with preventDefault, ignoring other keys', () => {
    const bar = makeFakeBar();
    const ctx = makeHost(bar);
    registerStatusBarAndCallbacks(ctx.host);

    ctx.setIngesting(true);
    const enterPrevent = vi.fn();
    bar.onkeydown?.({ key: 'Enter', preventDefault: enterPrevent } as unknown as KeyboardEvent);
    expect(enterPrevent).toHaveBeenCalledTimes(1);
    expect(ctx.cancelIngestion).toHaveBeenCalledTimes(1);

    ctx.setIngesting(false);
    ctx.setLintRunning(true);
    const spacePrevent = vi.fn();
    bar.onkeydown?.({ key: ' ', preventDefault: spacePrevent } as unknown as KeyboardEvent);
    expect(spacePrevent).toHaveBeenCalledTimes(1);
    expect(ctx.cancelLint).toHaveBeenCalledTimes(1);

    const tabPrevent = vi.fn();
    bar.onkeydown?.({ key: 'Tab', preventDefault: tabPrevent } as unknown as KeyboardEvent);
    expect(tabPrevent).not.toHaveBeenCalled();
  });

  it('renders detail and cancel hint in separate spans and updates aria-label without duplicate title', () => {
    const bar = makeFakeBar();
    const ctx = makeHost(bar);
    registerStatusBarAndCallbacks(ctx.host);

    ctx.fireIngestStart('very-long-paper-filename-example.pdf');

    expect(bar.classes.has('llm-wiki-status-bar-hidden')).toBe(false);
    expect(bar.spans.some(s => s.cls === 'llm-wiki-status-bar-filename' && s.text === 'very-long-paper-filename-example.pdf')).toBe(true);
    expect(bar.spans.some(s => s.cls === 'llm-wiki-status-bar-action' && s.text.length > 0)).toBe(true);
    expect(bar.attrs.get('aria-label')).toBe(bar.getText());
    expect(bar.attrs.has('title')).toBe(false);

    updateStatusBar(
      bar as unknown as HTMLElement,
      '[4/10] Note · Stage · Hint',
      'Hint',
      'Note',
    );
    expect(bar.attrs.get('aria-label')).toBe('[4/10] Note · Stage · Hint');
    expect(bar.spans.find(s => s.cls === 'llm-wiki-status-bar-counter')?.text).toBe('[4/10] ');
    expect(bar.spans.find(s => s.cls === 'llm-wiki-status-bar-filename')?.text).toBe('Note');
    expect(bar.spans.find(s => s.cls === 'llm-wiki-status-bar-stage')?.text).toBe('Stage');
    expect(bar.spans.find(s => s.cls === 'llm-wiki-status-bar-sep')?.text).toBe(' · ');
    expect(bar.spans.find(s => s.cls === 'llm-wiki-status-bar-action')?.text).toBe('Hint');
    expect(bar.getText()).toBe('[4/10] Note · Stage · Hint');
  });
});
