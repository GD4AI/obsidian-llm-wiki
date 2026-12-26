import { describe, it, expect, vi } from 'vitest';
import { GENERATION_PROMPTS } from '../../wiki/prompts/generation';
import { QueryView } from '../../ui/query/QueryView-class';
import { callPerSectionAppend } from '../../wiki/page-factory/complementary-appends';
import { DEFAULT_SETTINGS, type LLMClient } from '../../types';

describe('A5 (#1225) — runtime, truncation, observer leak, and prompt hygiene', () => {
  it('removes the contradictory [[path|display]] rule and the BERT alias example from GENERATION_PROMPTS', () => {
    expect(GENERATION_PROMPTS.generateEntityPage).not.toContain('[[path|display]]');
    expect(GENERATION_PROMPTS.generateEntityPage).not.toContain('BERT');
    expect(GENERATION_PROMPTS.generateConceptPage).not.toContain('BERT');
    expect(GENERATION_PROMPTS.generateEntityPage).not.toContain('using full paths from the list above');
    expect(GENERATION_PROMPTS.generateConceptPage).not.toContain('using full paths from the list above');
  });

  it('disconnects _turnObserver during QueryView.onClose()', async () => {
    const disconnect = vi.fn();
    const view = Object.create(QueryView.prototype) as {
      contentEl: { empty: () => void };
      aborted: boolean;
      activeAbortController: null;
      activeRenderComponent: null;
      _streamRafHandle: null;
      _customInstructionsPanel: null;
      _turnObserver: { disconnect: () => void } | null;
      _lastClearTimestamp: number;
      history: { messages: [] };
      onClose: () => Promise<void>;
    };
    view.contentEl = { empty: vi.fn() };
    view.aborted = false;
    view.activeAbortController = null;
    view.activeRenderComponent = null;
    view._streamRafHandle = null;
    view._customInstructionsPanel = null;
    view._turnObserver = { disconnect };
    view._lastClearTimestamp = Date.now();
    view.history = { messages: [] };

    await view.onClose();
    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(view._turnObserver).toBeNull();
  });

  it('returns NO_NEW_CONTENT instead of splicing when complementary append is interrupted', async () => {
    const client = {
      createMessage: vi.fn(async (params: { onFinish?: (m: { finishReason: string }) => void }) => {
        params.onFinish?.({ finishReason: 'interrupted' });
        return 'Partial half-finished sentence';
      }),
    } as unknown as LLMClient;

    const result = await callPerSectionAppend(
      {
        settings: { ...DEFAULT_SETTINGS, language: 'en' },
        getClient: () => client,
        buildSystemPrompt: async () => '',
        createOrUpdateFile: async () => {},
        tryReadFile: async () => null,
      } as Parameters<typeof callPerSectionAppend>[0],
      { headingText: 'Details', content: 'Existing content.', anchorEnd: 20 },
      [{ content: 'New fact here' }],
      'TestPage',
      'source-a',
      client,
    );
    expect(result).toBe('NO_NEW_CONTENT');
  });
});
