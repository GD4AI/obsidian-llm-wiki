import { describe, expect, it } from 'vitest';
import { OpenAISdkClient } from '../../llm-sdk/openai-sdk-client';

function captureRequests(replyBody: Record<string, unknown>) {
  const bodies: Array<Record<string, unknown>> = [];
  const fetchImpl = async (_url: unknown, init?: { body?: unknown }) => {
    bodies.push(JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>);
    return new Response(JSON.stringify(replyBody), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };
  return { bodies, fetchImpl };
}

const RESPONSES_REPLY = {
  id: 'resp_1',
  object: 'response',
  created_at: 1700000000,
  status: 'completed',
  model: 'gpt-4o-mini',
  output: [
    {
      id: 'msg_1',
      type: 'message',
      role: 'assistant',
      status: 'completed',
      content: [{ type: 'output_text', text: 'ok', annotations: [] }],
    },
  ],
  usage: { input_tokens: 10, output_tokens: 2, total_tokens: 12 },
};

describe('OpenAI promptCacheKey wiring (#1231)', () => {
  it('emits a stable prompt_cache_key when cacheSystem is true and system >= 2048 chars', async () => {
    const { bodies, fetchImpl } = captureRequests(RESPONSES_REPLY);
    const client = new OpenAISdkClient({ apiKey: 'sk-test', fetch: fetchImpl as never });
    const longSystem = 'Stable system prompt instructions. '.repeat(80);

    await client.createMessage({
      model: 'gpt-4o-mini',
      max_tokens: 64,
      system: longSystem,
      cacheSystem: true,
      messages: [{ role: 'user', content: 'First source note' }],
    });
    await client.createMessage({
      model: 'gpt-4o-mini',
      max_tokens: 64,
      system: longSystem,
      cacheSystem: true,
      messages: [{ role: 'user', content: 'Second source note' }],
    });

    expect(bodies).toHaveLength(2);
    expect(typeof bodies[0].prompt_cache_key).toBe('string');
    expect((bodies[0].prompt_cache_key as string).length).toBeLessThanOrEqual(64);
    expect(bodies[0].prompt_cache_key).toBe(bodies[1].prompt_cache_key);
  });

  it('emits prompt_cache_key for multi-turn cacheBreakpoint prefix', async () => {
    const { bodies, fetchImpl } = captureRequests(RESPONSES_REPLY);
    const client = new OpenAISdkClient({ apiKey: 'sk-test', fetch: fetchImpl as never });
    const prefix = 'Shared wiki context block. '.repeat(20);

    await client.createMessage({
      model: 'gpt-4o-mini',
      max_tokens: 64,
      cacheBreakpoint: prefix.length,
      messages: [{ role: 'user', content: `${prefix}Question 1` }],
    });
    await client.createMessage({
      model: 'gpt-4o-mini',
      max_tokens: 64,
      cacheBreakpoint: prefix.length,
      messages: [{ role: 'user', content: `${prefix}Question 2` }],
    });

    expect(typeof bodies[0].prompt_cache_key).toBe('string');
    expect(bodies[0].prompt_cache_key).toBe(bodies[1].prompt_cache_key);
  });

  it('omits prompt_cache_key when cacheSystem is false or system is below threshold', async () => {
    const { bodies, fetchImpl } = captureRequests(RESPONSES_REPLY);
    const client = new OpenAISdkClient({ apiKey: 'sk-test', fetch: fetchImpl as never });

    await client.createMessage({
      model: 'gpt-4o-mini',
      max_tokens: 64,
      system: 'Short system prompt',
      cacheSystem: true,
      messages: [{ role: 'user', content: 'hi' }],
    });
    await client.createMessage({
      model: 'gpt-4o-mini',
      max_tokens: 64,
      system: 'Long system prompt. '.repeat(150),
      messages: [{ role: 'user', content: 'hi' }],
    });

    expect(bodies[0].prompt_cache_key).toBeUndefined();
    expect(bodies[1].prompt_cache_key).toBeUndefined();
  });

  it('omits prompt_cache_key for non-OpenAI custom baseURL endpoints', async () => {
    const { bodies, fetchImpl } = captureRequests(RESPONSES_REPLY);
    const client = new OpenAISdkClient({
      apiKey: 'sk-test',
      baseURL: 'https://custom-proxy.example/v1',
      fetch: fetchImpl as never,
    });
    const longSystem = 'Stable system prompt instructions. '.repeat(80);

    await client.createMessage({
      model: 'custom-model',
      max_tokens: 64,
      system: longSystem,
      cacheSystem: true,
      cacheBreakpoint: 64,
      messages: [{ role: 'user', content: 'A'.repeat(128) }],
    });

    expect(bodies).toHaveLength(1);
    expect(bodies[0].prompt_cache_key).toBeUndefined();
  });

  it('emits prompt_cache_key for regional OpenAI data-residency endpoints and rejects spoofed hosts', async () => {
    const longSystem = 'Stable system prompt instructions. '.repeat(80);
    const regional = captureRequests(RESPONSES_REPLY);
    const regionalClient = new OpenAISdkClient({
      apiKey: 'sk-test',
      baseURL: 'https://eu.api.openai.com/v1',
      fetch: regional.fetchImpl as never,
    });
    await regionalClient.createMessage({
      model: 'gpt-4o-mini',
      max_tokens: 64,
      system: longSystem,
      cacheSystem: true,
      messages: [{ role: 'user', content: 'hi' }],
    });
    expect(typeof regional.bodies[0].prompt_cache_key).toBe('string');

    const spoofed = captureRequests(RESPONSES_REPLY);
    const spoofedClient = new OpenAISdkClient({
      apiKey: 'sk-test',
      baseURL: 'https://evil-api.openai.com/v1',
      fetch: spoofed.fetchImpl as never,
    });
    await spoofedClient.createMessage({
      model: 'gpt-4o-mini',
      max_tokens: 64,
      system: longSystem,
      cacheSystem: true,
      messages: [{ role: 'user', content: 'hi' }],
    });
    expect(spoofed.bodies[0].prompt_cache_key).toBeUndefined();
  });
});
