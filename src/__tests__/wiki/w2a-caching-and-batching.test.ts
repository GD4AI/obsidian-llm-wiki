import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { applyComplementaryAppends, type ComplementaryContext } from '../../wiki/page-factory/complementary-appends';
import { DEFAULT_SETTINGS } from '../../types';
import type { LLMClient } from '../../types';

const read = (rel: string) => readFileSync(join(process.cwd(), rel), 'utf8');

describe('Wave 2A (#1231): prompt caching & batched complementary appends', () => {
  it('keeps cacheSystem in the Anthropic client but does not cache the per-question QueryView prompt', () => {
    const anthropic = read('src/llm-sdk/anthropic-sdk-client.ts');
    expect(anthropic).toContain('buildSystemParam');
    expect(anthropic).toContain('MIN_SYSTEM_CACHE_CHARS');
    expect(anthropic).toContain("cacheControl: { type: 'ephemeral'");
    expect(anthropic).toContain('providerCache');

    // #1236 review: wikiContext embeds pages retrieved for this question, so
    // a cache breakpoint on the query system prompt only pays the write cost.
    const qv = read('src/ui/query/QueryView-class.ts');
    expect(qv).not.toMatch(/cacheSystem:\s*true/);
    expect(read('src/types/llm.ts')).toContain('cacheSystem?: boolean');
  });

  it('batches 2+ complementary section appends into a single structured LLM call', async () => {
    const createMessage = vi.fn().mockResolvedValue(JSON.stringify({
      sections: {
        Description: 'New description fact.',
        Applications: '- New app scenario.',
      },
    }));
    const client = { createMessage } as unknown as LLMClient;
    const ctx: ComplementaryContext = {
      settings: { ...DEFAULT_SETTINGS, language: 'en', wikiLanguage: 'en' },
      getClient: () => client,
      buildSystemPrompt: vi.fn().mockResolvedValue('SYSTEM PROMPT'),
    };
    const body = '## Description\nExisting desc.\n\n## Applications\n- Existing app.';
    const items = [
      { kind: 'complementary' as const, target_section: 'Description', content: 'New description fact.', reason: 'detail' },
      { kind: 'complementary' as const, target_section: 'Applications', content: 'New app scenario.', reason: 'use case' },
    ];
    const out = await applyComplementaryAppends(
      ctx,
      items,
      body,
      { name: 'Widget', type: 'concept', summary: '', mentions_in_source: [], related_entities: [], related_concepts: [] } as never,
      { path: 'notes/a.md', basename: 'a' },
    );

    expect(createMessage).toHaveBeenCalledTimes(1);
    expect(out).toContain('New description fact.');
    expect(out).toContain('- New app scenario.');

    // #1236 review: the batched prompt must keep the duplicate and tone rules
    // from the per-section prompt, or the model invents duplicate facts.
    const batchedPrompt = (createMessage.mock.calls[0][0] as { messages: Array<{ content: string }> })
      .messages[0].content;
    expect(batchedPrompt).toContain('- If the new facts are already present in the existing section content, output exactly "NO_NEW_CONTENT" for that section.');
    expect(batchedPrompt).toContain('- Match the tone and style of the existing section.');
  });

  it('falls back to per-section calls when batched JSON is malformed', async () => {
    const createMessage = vi.fn()
      .mockResolvedValueOnce('not valid json')
      .mockResolvedValueOnce('Fallback desc.')
      .mockResolvedValueOnce('- Fallback app.');
    const client = { createMessage } as unknown as LLMClient;
    const ctx: ComplementaryContext = {
      settings: { ...DEFAULT_SETTINGS, language: 'en', wikiLanguage: 'en' },
      getClient: () => client,
      buildSystemPrompt: vi.fn().mockResolvedValue('SYSTEM PROMPT'),
    };
    const body = '## Description\nExisting desc.\n\n## Applications\n- Existing app.';
    const items = [
      { kind: 'complementary' as const, target_section: 'Description', content: 'Fallback desc.', reason: 'detail' },
      { kind: 'complementary' as const, target_section: 'Applications', content: 'Fallback app.', reason: 'use case' },
    ];
    const out = await applyComplementaryAppends(
      ctx,
      items,
      body,
      { name: 'Widget', type: 'concept', summary: '', mentions_in_source: [], related_entities: [], related_concepts: [] } as never,
      { path: 'notes/a.md', basename: 'a' },
    );

    expect(createMessage).toHaveBeenCalledTimes(3);
    expect(out).toContain('Fallback desc.');
    expect(out).toContain('- Fallback app.');
  });
});
