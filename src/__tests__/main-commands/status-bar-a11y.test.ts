import { describe, expect, it, vi } from 'vitest';
import { registerStatusBarAndCallbacks, type CommandRegistryHost } from '../../main-commands/command-registry';

function makeFakeBar() {
  const classes = new Set<string>();
  const attrs = new Map<string, string>();
  let text = '';
  return {
    classes,
    attrs,
    getText: () => text,
    onclick: null as (() => void) | null,
    onkeydown: null as ((evt: KeyboardEvent) => void) | null,
    addClass: (...names: string[]) => { for (const n of names) classes.add(n); },
    removeClass: (...names: string[]) => { for (const n of names) classes.delete(n); },
    setText: (value: string) => { text = value; },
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

describe('registerStatusBarAndCallbacks a11y (#1159)', () => {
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
    expect(ctx.cancelIngestion).toHaveBeenCalledTimes(1);
    expect(ctx.cancelLint).toHaveBeenCalledTimes(1);
  });

  it('mirrors active status text into title and aria-label when ingestion starts', () => {
    const bar = makeFakeBar();
    const ctx = makeHost(bar);
    registerStatusBarAndCallbacks(ctx.host);

    ctx.fireIngestStart('very-long-paper-filename-example.pdf');

    expect(bar.classes.has('llm-wiki-status-bar-hidden')).toBe(false);
    expect(bar.getText()).toContain('very-long-paper-filename-example.pdf');
    expect(bar.attrs.get('title')).toBe(bar.getText());
    expect(bar.attrs.get('aria-label')).toBe(bar.getText());
  });
});
