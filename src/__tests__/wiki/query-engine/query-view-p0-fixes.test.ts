// Issue #1158 — Query Wiki panel P0 core fixes:
//  Q1: Stop button passes AbortSignal & prevents late-resolving stream from overwriting DOM.
//  Q2: renderMarkdownContent awaits async MarkdownRenderer.render before binding wiki-links,
//      and does not unload earlier turns' activeRenderComponent.
//  Q5: Sticky-bottom streaming scroll stops hijacking when user scrolls up.
//  Q6: Error path pops orphaned user turn from history, restores prompt, and clears live class.
//  Q3+Q7: CSS contracts for citation scoping, error/truncation styles, table overflow, and font sync.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { JSDOM } from 'jsdom';
import { MarkdownRenderer, Component } from 'obsidian';
import { installObsidianDomHelpers } from '../../__support__/dom-helpers';
import { QueryView } from '../../../ui/query';
import { isNearBottom } from '../../../wiki/query-engine/renderers/turn-scroll';

beforeEach(() => {
  const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
  // eslint-disable-next-line obsidianmd/no-global-this
  globalThis.document = dom.window.document;
  // eslint-disable-next-line obsidianmd/no-global-this
  (globalThis as Record<string, unknown>).activeDocument = dom.window.document;
  // eslint-disable-next-line obsidianmd/no-global-this
  globalThis.window = dom.window as unknown as Window & typeof globalThis;
  installObsidianDomHelpers(
    { HTMLElement: dom.window.HTMLElement, Document: dom.window.Document },
    dom.window.document,
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  // eslint-disable-next-line obsidianmd/no-global-this
  delete (globalThis as Record<string, unknown>).document;
  // eslint-disable-next-line obsidianmd/no-global-this
  delete (globalThis as Record<string, unknown>).activeDocument;
});

type ViewInternals = {
  app: unknown;
  plugin: {
    settings: Record<string, unknown>;
    llmClient: Record<string, unknown>;
    saveSettings: () => Promise<void>;
    savePersistedState: () => Promise<void>;
  };
  history: { messages: Array<{ role: string; content: string; timestamp: number }> };
  isStreaming: boolean;
  aborted: boolean;
  pendingInput: string;
  accumulatedResponse: string;
  currentResponseDiv: unknown;
  _streamRafHandle: number | null;
  activeRenderComponent: Component | null;
  userScrolledAway: boolean;
  inputArea: HTMLTextAreaElement;
  sendBtn: HTMLButtonElement;
  historyContainer: HTMLElement;
  historyCountDisplay: HTMLElement;
  buildWikiContext: (msg: string, onProgress?: (phase: string) => void) => Promise<string>;
  renderHistoryMessage: (role: string, content: string, idx?: number) => void;
  scrollToBottom: () => void;
  limitHistory: () => void;
  scrollToStartOfCurrentTurn: () => void;
  rebuildTurnIndicator: () => void;
  renderMarkdownContent: (content: string, container: HTMLElement) => void;
  stopGeneration: () => void;
  sendMessage: (msg: string) => Promise<void>;
};

function makeView(llmClient: Record<string, unknown>): ViewInternals {
  const view = Object.create(QueryView.prototype) as unknown as ViewInternals;
  const doc = globalThis.document;
  view.app = {
    workspace: { openLinkText: vi.fn(), trigger: vi.fn() },
  };
  view.plugin = {
    settings: {
      language: 'en',
      wikiFolder: 'wiki',
      wikiLanguage: 'en',
      model: 'test-model',
      llmReady: true,
      queryHistory: [],
      maxConversationHistory: 10,
      disableThinking: false,
      customQueryInstructions: '',
    },
    llmClient,
    saveSettings: vi.fn().mockResolvedValue(undefined),
    savePersistedState: vi.fn().mockResolvedValue(undefined),
  };
  view.history = { messages: [] };
  view.isStreaming = false;
  view.aborted = false;
  view.pendingInput = '';
  view.accumulatedResponse = '';
  view.currentResponseDiv = null;
  view._streamRafHandle = null;
  view.activeRenderComponent = null;
  view.userScrolledAway = false;
  view.inputArea = doc.createElement('textarea');
  view.sendBtn = doc.createElement('button');
  view.historyContainer = doc.createElement('div');
  view.historyCountDisplay = doc.createElement('div');
  view.buildWikiContext = vi.fn().mockResolvedValue('wiki context');
  view.renderHistoryMessage = vi.fn();
  view.scrollToBottom = vi.fn();
  view.limitHistory = vi.fn();
  view.scrollToStartOfCurrentTurn = vi.fn();
  view.rebuildTurnIndicator = vi.fn();
  return view;
}

describe('#1158 — QueryView P0 fixes', () => {
  it('Q1: passes abortSignal to createMessageStream, aborts it on stopGeneration, and never overwrites aborted DOM', async () => {
    let receivedSignal: AbortSignal | undefined;
    let resolveStream!: (text: string) => void;
    const createMessageStream = vi.fn((opts: { abortSignal?: AbortSignal }) => {
      receivedSignal = opts.abortSignal;
      return new Promise<string>((resolve) => { resolveStream = resolve; });
    });

    const view = makeView({ createMessageStream });
    view.renderMarkdownContent = vi.fn();

    const pending = view.sendMessage('What is Klotho?');
    await Promise.resolve();
    await Promise.resolve();

    expect(receivedSignal).toBeDefined();
    expect(receivedSignal?.aborted).toBe(false);

    view.stopGeneration();
    expect(receivedSignal?.aborted).toBe(true);

    // Even if the stream resolves after abort, it must not render or push assistant history,
    // and the orphaned user turn must be popped so role alternation stays valid (#1158 review).
    resolveStream('Late response after abort');
    await pending;

    expect(view.renderMarkdownContent).not.toHaveBeenCalled();
    expect(view.history.messages).toHaveLength(0);
    expect(view.historyContainer.querySelector('.llm-wiki-query-response-live')).toBeNull();
  });

  it('Q1-review: aborting during non-streaming or onClose() does not render error or trigger fallback', async () => {
    const createMessage = vi.fn((opts: { abortSignal?: AbortSignal }) => new Promise<string>((_resolve, reject) => {
      opts.abortSignal?.addEventListener('abort', () => { reject(new Error('The operation was aborted')); });
    }));
    const view = makeView({ createMessage });
    const pending = view.sendMessage('Non-stream question?');
    await Promise.resolve();
    await Promise.resolve();

    view.stopGeneration();
    await pending;

    expect(view.historyContainer.querySelector('.llm-wiki-query-error')).toBeNull();
    expect(view.history.messages).toHaveLength(0);

    // onClose() during streaming must set aborted=true so catch does NOT run fallback createMessage.
    const fallbackCreate = vi.fn().mockResolvedValue('should not run');
    const streamAbort = vi.fn((opts: { abortSignal?: AbortSignal }) => new Promise<string>((_resolve, reject) => {
      opts.abortSignal?.addEventListener('abort', () => { reject(new Error('Aborted')); });
    }));
    const v2 = makeView({ createMessageStream: streamAbort, createMessage: fallbackCreate });
    (v2 as unknown as { contentEl: HTMLElement }).contentEl = globalThis.document.createElement('div');
    const p2 = v2.sendMessage('Close mid-stream?');
    await Promise.resolve();
    await Promise.resolve();

    await (v2 as unknown as { onClose: () => Promise<void> }).onClose();
    await p2;
    expect(fallbackCreate).not.toHaveBeenCalled();
    expect(v2.historyContainer.querySelector('.llm-wiki-query-error')).toBeNull();
  });

  it('Q1-review: fallback createMessage success renders Markdown once (no duplicate concurrent render)', async () => {
    const view = makeView({
      createMessageStream: vi.fn().mockRejectedValue(new Error('stream unavailable')),
      createMessage: vi.fn().mockResolvedValue('Fallback answer'),
    });
    view.renderMarkdownContent = vi.fn();

    await view.sendMessage('Fallback test?');

    expect(view.renderMarkdownContent).toHaveBeenCalledTimes(1);
    expect(view.history.messages).toHaveLength(2);
  });

  it('Q2: awaits async MarkdownRenderer.render before binding wiki-links and preserves activeRenderComponent across turns', async () => {
    let finishRender!: () => void;
    const openLinkText = vi.fn().mockResolvedValue(undefined);
    const mdRenderer = MarkdownRenderer as unknown as {
      render?: (_app: unknown, _md: string, el: HTMLElement) => Promise<void>;
    };
    const origRender = mdRenderer.render;
    const renderSpy = vi.fn((_app: unknown, _md: string, el: HTMLElement) => new Promise<void>((resolve) => {
      finishRender = () => {
        const a = globalThis.document.createElement('a');
        a.className = 'internal-link';
        a.setAttribute('data-href', 'wiki/entities/Klotho');
        a.textContent = '[1]';
        el.appendChild(a);
        resolve();
      };
    }));
    mdRenderer.render = renderSpy;

    try {
      const view = makeView({});
      view.app = { workspace: { openLinkText, trigger: vi.fn() } };
      const unloadSpy = vi.spyOn(Component.prototype, 'unload');

      const c1 = globalThis.document.createElement('div');
      view.renderMarkdownContent('Turn 1 [[Klotho]]', c1);
      finishRender();
      await Promise.resolve();
      await Promise.resolve();

      const link = c1.querySelector('a.internal-link') as HTMLAnchorElement | null;
      expect(link).not.toBeNull();
      link?.click();
      expect(openLinkText).toHaveBeenCalledWith('wiki/entities/Klotho', 'wiki', false);

      // Second turn must not unload the shared component while view is open.
      const c2 = globalThis.document.createElement('div');
      view.renderMarkdownContent('Turn 2 [[Klotho]]', c2);
      finishRender();
      await Promise.resolve();
      expect(unloadSpy).not.toHaveBeenCalled();
      expect(renderSpy).toHaveBeenCalledTimes(2);
    } finally {
      mdRenderer.render = origRender;
    }
  });

  it('Q5: isNearBottom detects sticky threshold and skips auto-scroll when userScrolledAway is true', () => {
    expect(isNearBottom({ scrollHeight: 1000, scrollTop: 560, clientHeight: 400 })).toBe(true);
    expect(isNearBottom({ scrollHeight: 1000, scrollTop: 400, clientHeight: 400 })).toBe(false);

    const view = makeView({});
    view.userScrolledAway = true;
    (view as unknown as { finishGeneration: (t: Record<string, string>) => void }).finishGeneration({
      queryModalSendButton: 'Send',
      queryModalHistoryCount: '{} / {}',
    });
    expect(view.scrollToStartOfCurrentTurn).not.toHaveBeenCalled();
  });

  it('Q6: pops orphaned user turn, strips data-turn on failed bubbles, restores prompt, and removes live class', async () => {
    const view = makeView({
      createMessageStream: vi.fn().mockRejectedValue(new Error('HTTP 429')),
      createMessage: vi.fn().mockRejectedValue(new Error('HTTP 429')),
    });
    view.renderHistoryMessage = vi.fn((role: string, _content: string, turnIdx?: number) => {
      const el = globalThis.document.createElement('div');
      el.className = `llm-wiki-query-message-wrapper llm-wiki-query-message-${role}`;
      if (turnIdx !== undefined) el.setAttribute('data-turn', String(turnIdx));
      view.historyContainer.appendChild(el);
    });

    await view.sendMessage('Retryable question?');

    expect(view.history.messages).toHaveLength(0);
    expect(view.inputArea.value).toBe('Retryable question?');
    expect(view.historyContainer.querySelector('.llm-wiki-query-response-live')).toBeNull();
    expect(view.historyContainer.querySelectorAll('[data-turn="0"]')).toHaveLength(0);
  });
});

describe('#1158 — Query panel CSS contracts', () => {
  const css = readFileSync(resolve('styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  function rulesFor(selector: string): string[] {
    const bodies: string[] = [];
    const pattern = /([^{}]+)\{([^{}]*)\}/g;
    let m: RegExpExecArray | null;
    while ((m = pattern.exec(css)) !== null) {
      if (m[1].split(',').map(p => p.trim()).includes(selector)) bodies.push(m[2]);
    }
    return bodies;
  }

  it('scopes small italic citation styling to .llm-wiki-citation rather than all answer links', () => {
    expect(rulesFor('.llm-wiki-query-message-body a[href]').length).toBe(0);
    expect(rulesFor('.llm-wiki-query-message-body .internal-link').length).toBe(0);
    const citation = rulesFor('.llm-wiki-query-message-body .llm-wiki-citation').concat(rulesFor('.llm-wiki-citation'));
    expect(citation.some(b => b.includes('font-style: italic'))).toBe(true);
  });

  it('styles .llm-wiki-query-error and .llm-wiki-query-truncation-hint', () => {
    expect(rulesFor('.llm-wiki-query-error').some(b => b.includes('--text-error'))).toBe(true);
    expect(rulesFor('.llm-wiki-query-truncation-hint').some(b => b.includes('--text-warning'))).toBe(true);
  });

  it('prevents table/word overflow in narrow sidebars and syncs streaming typography', () => {
    const body = rulesFor('.llm-wiki-query-message-body');
    expect(body[0]).toContain('overflow-wrap: anywhere');
    expect(body[0]).toContain('--font-text-size');
    expect(body[0]).toContain('--line-height-normal');

    const stream = rulesFor('.llm-wiki-query-stream-text');
    expect(stream[0]).toContain('--font-text-size');
    expect(stream[0]).toContain('--line-height-normal');

    const table = rulesFor('.llm-wiki-query-message-body table');
    expect(table[0]).toContain('display: block');
    expect(table[0]).toContain('max-width: 100%');
    expect(table[0]).toContain('overflow-x: auto');

    const retrievalLabel = rulesFor('.llm-wiki-query-retrieval-label');
    expect(retrievalLabel[0]).toContain('white-space: normal');
    expect(retrievalLabel[0]).toContain('border-radius: 0');
  });
});
