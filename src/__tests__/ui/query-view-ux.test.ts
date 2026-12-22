import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { TEXTS } from '../../texts';

vi.mock('../../wiki/query-engine/composer', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../wiki/query-engine/composer')>();
  return { ...actual, applyComposerMode: vi.fn() };
});

import { QueryView } from '../../ui/query/QueryView-class';

const QUERY_VIEW = readFileSync('src/ui/query/QueryView-class.ts', 'utf8');
const SUGGEST_SAVE = readFileSync('src/ui/query/SuggestSaveModal-class.ts', 'utf8');
const STYLES = readFileSync('styles.css', 'utf8');

describe('#1159 Slice 5 — Query View ergonomics, safety, and i18n', () => {
  it('guards Ctrl+Enter submission during IME composition and stops streaming on Escape from the composer container', () => {
    expect(QUERY_VIEW).toMatch(/if\s*\(\s*evt\.isComposing\s*\|\|\s*evt\.key\s*===\s*'Process'\s*\)\s*return;/);
    expect(QUERY_VIEW).toContain("inputContainer.addEventListener('keydown'");
    expect(QUERY_VIEW).toMatch(/if\s*\(\s*evt\.key\s*===\s*'Escape'\s*&&\s*this\.isStreaming\s*\)/);
  });

  it('disables Save and Clear when history is empty, re-syncs in finishGeneration, and gates Clear with destructive ConfirmModal', () => {
    expect(QUERY_VIEW).toContain('this.saveBtn.disabled = empty');
    expect(QUERY_VIEW).toContain('this.clearBtn.disabled = empty');
    expect(QUERY_VIEW.match(/this\.syncHistoryActionState\(\);/g)?.length).toBeGreaterThanOrEqual(5);
    expect(QUERY_VIEW).toContain('new ConfirmModal(this.app');
    expect(QUERY_VIEW).toContain('destructive: true');
    expect(QUERY_VIEW).toContain('queryClearHistoryConfirmBody');

    // Behavioral check: finishGeneration disables Save/Clear when history became empty after a failed/stopped first turn.
    const fakeView = Object.create(QueryView.prototype) as {
      isStreaming: boolean;
      activeAbortController: null;
      currentResponseDiv: null;
      pendingInput: string;
      inputArea: { value: string };
      sendBtn: { disabled: boolean; textContent: string; setAttribute: ReturnType<typeof vi.fn>; removeClass: ReturnType<typeof vi.fn>; addClass: ReturnType<typeof vi.fn> };
      saveBtn: { disabled: boolean };
      clearBtn: { disabled: boolean };
      history: { messages: unknown[] };
      historyCountDisplay: { setText: ReturnType<typeof vi.fn> };
      plugin: { settings: { maxConversationHistory: number } };
      finishGeneration: (texts: Record<string, string>) => void;
    };
    fakeView.isStreaming = true;
    fakeView.activeAbortController = null;
    fakeView.currentResponseDiv = null;
    fakeView.pendingInput = '';
    fakeView.inputArea = { value: '' };
    fakeView.sendBtn = {
      disabled: false,
      textContent: '',
      setAttribute: vi.fn(),
      removeClass: vi.fn(),
      addClass: vi.fn(),
    };
    fakeView.saveBtn = { disabled: false };
    fakeView.clearBtn = { disabled: false };
    fakeView.history = { messages: [] };
    fakeView.historyCountDisplay = { setText: vi.fn() };
    fakeView.plugin = { settings: { maxConversationHistory: 30 } };
    fakeView.finishGeneration({ queryModalSendButton: 'Send', queryModalHistoryCount: '{current}/{max}' });

    expect(fakeView.saveBtn.disabled).toBe(true);
    expect(fakeView.clearBtn.disabled).toBe(true);
  });

  it('localizes truncation hint, save summary, and SuggestSaveModal reason label across all 14 locales', () => {
    expect(QUERY_VIEW).not.toContain('答案在 max_tokens=');
    expect(QUERY_VIEW).not.toContain('实体, ');
    expect(QUERY_VIEW).toContain('texts.queryAnswerTruncatedThinkingHint');
    expect(QUERY_VIEW).toContain('texts.saveSummary');
    expect(SUGGEST_SAVE).not.toContain("'Reason: '");
    expect(SUGGEST_SAVE).toContain('texts.querySuggestSaveReasonLabel');

    for (const [locale, t] of Object.entries(TEXTS)) {
      const rec = t as unknown as Record<string, string>;
      expect(rec.queryAnswerTruncatedThinkingHint, `${locale} missing queryAnswerTruncatedThinkingHint`).toContain('{budget}');
      expect(rec.querySuggestSaveReasonLabel, `${locale} missing querySuggestSaveReasonLabel`).toBeTruthy();
      expect(rec.queryClearHistoryConfirmBody, `${locale} missing queryClearHistoryConfirmBody`).toBeTruthy();
    }
  });

  it('keeps the Copy button reachable on keyboard focus and touch devices, and styles disabled ghost buttons', () => {
    expect(STYLES).toContain('.llm-wiki-query-message-wrapper:focus-within .llm-wiki-query-copy-btn');
    expect(STYLES).toContain('.llm-wiki-query-copy-btn:focus-visible');
    expect(STYLES).toContain('@media (hover: none)');
    expect(STYLES).toContain('.llm-wiki-query-ghost-btn:disabled');
    expect(STYLES).toContain('.llm-wiki-query-instructions-active-dot');
  });
});
