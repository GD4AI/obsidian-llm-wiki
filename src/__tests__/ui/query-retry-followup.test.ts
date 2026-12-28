// Follow-up to the #1237 review (DocTpoint, 2026-12-27): Retry must keep an
// edited draft, remove the failed turn it replaces, and the label must not
// claim images that a text-only path never sent.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { JSDOM } from 'jsdom';
import { Component } from 'obsidian';
import { installObsidianDomHelpers } from '../__support__/dom-helpers';
import { QueryView } from '../../ui/query';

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

type RetrievalState = {
  count: number;
  arm: string;
  topPaths: string[];
  attachedImages?: number;
};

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
  _lastRetrieval: RetrievalState | null;
  _pendingTurnImages: unknown[];
  buildWikiContext: (msg: string, onProgress?: (phase: string) => void) => Promise<string>;
  renderHistoryMessage: (role: string, content: string, idx?: number) => void;
  renderMarkdownContent: (content: string, container: HTMLElement) => void;
  scrollToBottom: () => void;
  limitHistory: () => void;
  scrollToStartOfCurrentTurn: () => void;
  rebuildTurnIndicator: () => void;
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
  view._lastRetrieval = null;
  view._pendingTurnImages = [];
  view.buildWikiContext = vi.fn().mockResolvedValue('wiki context');
  view.renderHistoryMessage = vi.fn();
  view.renderMarkdownContent = vi.fn();
  view.scrollToBottom = vi.fn();
  view.limitHistory = vi.fn();
  view.scrollToStartOfCurrentTurn = vi.fn();
  view.rebuildTurnIndicator = vi.fn();
  return view;
}

function appendUserBubbleOnRender(view: ViewInternals): void {
  view.renderHistoryMessage = vi.fn((role: string) => {
    if (role !== 'user') return;
    const bubble = globalThis.document.createElement('div');
    bubble.className = 'llm-wiki-query-message-user';
    view.historyContainer.appendChild(bubble);
  });
}

describe('#1237 review follow-up — Query Retry and image label', () => {
  it('keeps a composer draft that differs from the question being sent', async () => {
    const view = makeView({ createMessage: vi.fn().mockResolvedValue('answer') });
    view.inputArea.value = 'Question A, but only for adults';

    await view.sendMessage('Question A');

    expect(view.inputArea.value).toBe('Question A, but only for adults');
    expect(view.history.messages).toHaveLength(2);
  });

  it('consumes the composer when it holds exactly the question being sent', async () => {
    const view = makeView({ createMessage: vi.fn().mockResolvedValue('answer') });
    view.inputArea.value = 'Question A';

    await view.sendMessage('Question A');

    expect(view.inputArea.value).toBe('');
  });

  it('clears the failed bubbles and old Retry on retry, and keeps the edited draft', async () => {
    const createMessage = vi.fn()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce('answer');
    const view = makeView({ createMessage });
    appendUserBubbleOnRender(view);

    await view.sendMessage('Question A');
    expect(view.history.messages).toHaveLength(0);
    expect(view.historyContainer.querySelectorAll('.llm-wiki-query-failed-turn')).toHaveLength(2);
    const retry = view.historyContainer.querySelector<HTMLButtonElement>('.llm-wiki-query-retry-btn');
    expect(retry).not.toBeNull();

    view.inputArea.value = 'Question A, edited after the error';
    retry!.click();
    await vi.waitFor(() => expect(view.isStreaming).toBe(false));

    expect(view.historyContainer.querySelectorAll('.llm-wiki-query-failed-turn')).toHaveLength(0);
    expect(view.historyContainer.querySelector('.llm-wiki-query-retry-btn')).toBeNull();
    expect(view.inputArea.value).toBe('Question A, edited after the error');
    expect(view.history.messages).toHaveLength(2);
  });

  it('drops attachedImages from the label on the text-only non-stream path', async () => {
    const view = makeView({ createMessage: vi.fn().mockResolvedValue('answer') });
    view.buildWikiContext = vi.fn(async () => {
      view._lastRetrieval = { count: 1, arm: 'lex', topPaths: [], attachedImages: 2 };
      return 'wiki context';
    });

    await view.sendMessage('Question A');

    const label = view.historyContainer.querySelector('.llm-wiki-query-retrieval-label');
    expect(label).not.toBeNull();
    expect(label!.textContent).not.toContain('🖼️');
    expect(view._lastRetrieval?.attachedImages).toBe(0);
  });

  it('drops attachedImages from the label when a stream error falls back to createMessage', async () => {
    const view = makeView({
      createMessageStream: vi.fn().mockRejectedValue(new Error('stream failed')),
      createMessage: vi.fn().mockResolvedValue('answer'),
    });
    view.buildWikiContext = vi.fn(async () => {
      view._lastRetrieval = { count: 1, arm: 'lex', topPaths: [], attachedImages: 2 };
      return 'wiki context';
    });

    await view.sendMessage('Question A');

    const label = view.historyContainer.querySelector('.llm-wiki-query-retrieval-label');
    expect(label).not.toBeNull();
    expect(label!.textContent).not.toContain('🖼️');
    expect(view._lastRetrieval?.attachedImages).toBe(0);
  });
});
