import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LLMMessage } from '../../types';

const captured = vi.hoisted(() => ({
  calls: [] as Array<{ messages: unknown }>,
  streamError: null as unknown,
}));

vi.mock('ai', async (importOriginal) => {
  const actual = await importOriginal<typeof import('ai')>();
  return {
    ...actual,
    streamText: vi.fn((args: { messages: unknown; onError?: (ev: { error: unknown }) => void }) => {
      captured.calls.push({ messages: args.messages });
      if (captured.streamError !== null) {
        args.onError?.({ error: captured.streamError });
        return {
          textStream: (async function* () {
            // Provider ended stream silently after reporting error via onError.
          })(),
          finalStep: Promise.resolve({}),
          finishReason: Promise.resolve('error'),
          reasoning: Promise.resolve(undefined),
          usage: Promise.resolve(undefined),
        };
      }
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

import { APICallError } from 'ai';
import { isVisionInputRejected } from '../../core/query-images';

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
    captured.streamError = null;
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

  it('propagates onError vision rejections instead of returning an empty-stream error (#1201 review)', async () => {
    captured.streamError = new APICallError({
      message: 'Image input is not supported by this model',
      url: 'https://example.com/v1/chat/completions',
      requestBodyValues: {},
      statusCode: 400,
      responseHeaders: {},
      responseBody: '{"error":"Image input is not supported by this model"}',
      isRetryable: false,
    });

    const openai = new OpenAISdkClient({ apiKey: 'sk-test', baseURL: 'https://api.openai.com/v1' });
    const anthropic = new AnthropicSdkClient({ apiKey: 'sk-ant-test', baseURL: 'https://api.anthropic.com' });
    const compat = new OpenAICompatSdkClient({ apiKey: 'sk-compat', baseURL: 'https://example.com/v1', provider: 'custom' });

    for (const client of [openai, anthropic, compat]) {
      captured.calls.length = 0;
      let caught: unknown;
      try {
        await client.createMessageStream({
          model: 'text-only-model',
          max_tokens: 256,
          messages: multimodalMessages,
          onChunk: () => {},
        });
      } catch (err) {
        caught = err;
      }
      expect(isVisionInputRejected(caught)).toBe(true);
      expect(captured.calls).toHaveLength(1);
    }
  });
});
