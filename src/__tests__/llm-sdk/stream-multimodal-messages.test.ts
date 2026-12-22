import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LLMMessage } from '../../types';

const captured = vi.hoisted(() => ({
  calls: [] as Array<{ messages: unknown }>,
}));

vi.mock('ai', async (importOriginal) => {
  const actual = await importOriginal<typeof import('ai')>();
  return {
    ...actual,
    streamText: vi.fn((args: { messages: unknown }) => {
      captured.calls.push({ messages: args.messages });
      return {
        textStream: (async function* () {
          yield 'ok';
        })(),
        finalStep: Promise.resolve({}),
        finishReason: Promise.resolve('stop'),
        reasoning: Promise.resolve(undefined),
        usage: Promise.resolve(undefined),
      };
    }),
  };
});

import { OpenAISdkClient } from '../../llm-sdk/openai-sdk-client';
import { AnthropicSdkClient } from '../../llm-sdk/anthropic-sdk-client';
import { OpenAICompatSdkClient } from '../../llm-sdk/openai-compat-sdk-client';

describe('createMessageStream forwards multimodal LLMMessage[] (#1172 Slice 1)', () => {
  const multimodalMessages: LLMMessage[] = [
    { role: 'user', content: 'Previous question' },
    { role: 'assistant', content: 'Previous answer' },
    {
      role: 'user',
      content: [
        { type: 'text', text: 'Describe Figure 2.' },
        { type: 'image', image: 'aGVsbG8=', mediaType: 'image/png' },
      ],
    },
  ];

  beforeEach(() => {
    captured.calls.length = 0;
  });

  it('forwards image parts unchanged through OpenAI, Anthropic, and OpenAI-compatible streamText calls', async () => {
    const openai = new OpenAISdkClient({ apiKey: 'sk-test', baseURL: 'https://api.openai.com/v1' });
    const anthropic = new AnthropicSdkClient({ apiKey: 'sk-ant-test', baseURL: 'https://api.anthropic.com' });
    const compat = new OpenAICompatSdkClient({ apiKey: 'sk-compat', baseURL: 'https://example.com/v1', provider: 'custom' });

    const chunks: string[] = [];
    await openai.createMessageStream({
      model: 'gpt-4o-mini',
      max_tokens: 256,
      messages: multimodalMessages,
      onChunk: (c) => chunks.push(c),
    });
    await anthropic.createMessageStream({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 256,
      messages: multimodalMessages,
      onChunk: (c) => chunks.push(c),
    });
    await compat.createMessageStream({
      model: 'qwen-vl-max',
      max_tokens: 256,
      messages: multimodalMessages,
      onChunk: (c) => chunks.push(c),
    });

    expect(chunks).toEqual(['ok', 'ok', 'ok']);
    expect(captured.calls).toHaveLength(3);
    for (const call of captured.calls) {
      expect(call.messages).toEqual(multimodalMessages);
    }
  });
});
