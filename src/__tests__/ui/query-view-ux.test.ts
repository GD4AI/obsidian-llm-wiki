import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { TEXTS } from '../../texts';

const QUERY_VIEW = readFileSync('src/ui/query/QueryView-class.ts', 'utf8');
const SUGGEST_SAVE = readFileSync('src/ui/query/SuggestSaveModal-class.ts', 'utf8');
const STYLES = readFileSync('styles.css', 'utf8');

describe('#1159 Slice 5 — Query View ergonomics, safety, and i18n', () => {
  it('guards Ctrl+Enter submission during IME composition and stops streaming on Escape', () => {
    expect(QUERY_VIEW).toMatch(/if\s*\(\s*evt\.isComposing\s*\|\|\s*evt\.key\s*===\s*'Process'\s*\)\s*return;/);
    expect(QUERY_VIEW).toMatch(/if\s*\(\s*evt\.key\s*===\s*'Escape'\s*&&\s*this\.isStreaming\s*\)/);
  });

  it('disables Save and Clear when history is empty and gates Clear with ConfirmModal', () => {
    expect(QUERY_VIEW).toContain('this.saveBtn.disabled = empty');
    expect(QUERY_VIEW).toContain('this.clearBtn.disabled = empty');
    expect(QUERY_VIEW.match(/this\.syncHistoryActionState\(\);/g)?.length).toBeGreaterThanOrEqual(4);
    expect(QUERY_VIEW).toContain('new ConfirmModal(this.app');
    expect(QUERY_VIEW).toContain('queryClearHistoryConfirmBody');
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
