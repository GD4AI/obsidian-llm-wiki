// v1.23.0 P1-7: OpenAI provider client backed by Vercel AI-SDK v6.
//
// Replaces the hand-rolled OpenAICompatibleClient (~813 LOC) that
// accumulated across v1.20.0 (#143 max_tokens) → v1.22.4 (#207 probe) →
// v1.22.5 (#207 Responses API). Each historical hotfix added ~50–200
// LOC of provider-specific workaround code. AI-SDK maintains all of
// this internally and ships with:
//
//   - Auto-routing gpt-5.1+ / gpt-5.5 / o1-o4 → Responses API
//   - Auto-selecting max_tokens ↔ max_completion_tokens per model
//   - Reasoning effort: 'none' | 'minimal' | 'low' | 'medium' | 'high' | 'xhigh' | 'max'
//     (v1.26.0 Batch 6: enableThinking=false maps to 'none' for full skip)
//   - Unified error type (APICallError) with provider body attached
//   - Native streaming (textStream, fullStream)
//
// Architecture:
//   - This class implements our internal LLMClient interface (types.ts)
//     so existing call sites (wiki-engine, query-engine, page-factory,
//     main.ts Test Connection) keep working without changes.
//   - We inject `obsidianFetchBridge` so AI-SDK uses our sandbox-aware
//     HTTP layer (requestUrl) instead of bare window.fetch.
//   - Lazy-load @ai-sdk/openai in constructor so unused providers don't
//     bloat the bundle (B1 strategy).
//
// What is NOT in scope here:
//   - Anthropic / Google — separate classes (AnthropicSdkClient,
//     OpenAICompatSdkClient reuses OpenAI provider with custom baseURL
//     for Gemini/MiniMax/GLM/Kimi/OpenRouter/Ollama/LMStudio).
//   - Anthropic SDK provider via custom baseURL (Coding Plan / z.ai).
//   - Streaming SSE parser — AI-SDK's textStream replaces it.

import { type LanguageModel, APICallError, NoSuchModelError, InvalidPromptError, streamText } from 'ai';
// Type-only: the value moved to `generateBuffered`, which decides per platform
// whether this call may buffer (#980). `Parameters<typeof generateText>` below
// still types the provider options, so the type stays.
import type { generateText } from 'ai';
import { createOpenAI } from '@ai-sdk/openai';
import { resolveSdkReasoning, type SdkReasoning } from './reasoning-level';
import { LLMClient, type LLMMessage } from '../types';
import { obsidianFetchBridge, streamWithFallback } from '../platform/obsidian-fetch-bridge';
import { wrapReasoningContent } from '../core/markdown';
import {
  getCachedUrl,
  resolveBaseUrlWithFallback,
  isUrlError,
} from '../core/url-fallback';
import { extractResultReasoning, reportFinish } from './finish-reason';
import { bodyExcerpt, describeUnreadableBody } from './unreadable-body';
import { withExplicitStreamFalse } from './explicit-stream-flag';
import { generateBuffered } from './buffered-generation';
import { assertNotEmptyAnswer } from './empty-answer';
import { buildSamplingArgs } from './sampling-args';
import { ReasoningStripProber } from './reasoning-strip-probe';

export interface OpenAISdkClientOptions {
  apiKey: string;
  baseURL?: string;
  /**
   * Override the fetch adapter used for streaming. Defaults to
   * `streamWithFallback` which picks window.fetch (real streaming)
   * for cloud providers and requestUrl (no CORS) for local. The
   * override is mainly for tests — production should leave this
   * unset.
   */
  streamFetch?: typeof streamWithFallback;
  /**
   * Override the non-streaming fetch adapter. Defaults to
   * `obsidianFetchBridge`. Override for tests.
   */
  fetch?: typeof obsidianFetchBridge;
  /**
   * Issue #723: extra headers on every request, composed by the factory
   * (plugin identity, preset defaults, then the user's own). Used by the
   * `custom-responses` preset, which reaches the Responses API through this
   * client with a user-supplied baseURL.
   */
  headers?: Record<string, string>;
}

/**
 * Thin adapter over `@ai-sdk/openai`'s `createOpenAI()` that conforms
 * to the plugin's `LLMClient` interface.
 *
 * Lazy-loads the @ai-sdk/openai package in the constructor — keeps
 * unused providers out of the bundle for users on a single Provider.
 */
/**
 * The reasoning level as the SDK's unified call option, or nothing.
 *
 * Issue #912: `@ai-sdk/openai` translates this itself — `'high'` becomes
 * `reasoning: { effort: 'high' }` on the Responses body, `'none'` becomes
 * `{ effort: 'none' }`, and `'provider-default'` sends no field. Writing
 * `providerOptions.openai.reasoningEffort` by hand meant a named level never
 * reached the wire, and routed the value through a zod schema that drops keys
 * it does not name.
 */
function reasoningCallOption(level: SdkReasoning | undefined): { reasoning?: SdkReasoning } {
  return level === undefined ? {} : { reasoning: level };
}

async function finalizeOpenAIStream(
  fullText: string,
  result: { finishReason: PromiseLike<unknown>; usage: PromiseLike<import('../types').LLMUsage | undefined> },
  onFinish?: (meta: import('../types').LLMFinishMeta) => void,
): Promise<string> {
  try {
    reportFinish(onFinish, await result.finishReason, await result.usage);
  } catch { /* finishReason/usage unavailable on this provider */ }
  let reasoningContent = '';
  try {
    reasoningContent = await extractResultReasoning(result);
  } catch {
    // No reasoning for this provider (most non-reasoning models) — ignore.
  }
  const output = reasoningContent ? wrapReasoningContent(reasoningContent, fullText) : fullText;
  // Issue #916: a stream that ended with no text and no exception used to render as a blank answer.
  assertNotEmptyAnswer(output, 'the streamed answer');
  return output;
}

const OPENAI_CACHE_SYSTEM_MIN_CHARS = 2048;

/**
 * Derive a deterministic, compact OpenAI `prompt_cache_key` (<= 16 chars) from
 * the cacheable prefix so repeated requests with the same system prompt or
 * multi-turn context route to the same cache bucket (#1231).
 */
function buildPromptCacheKey(model: string, prefix: string): string {
  let hash = 0x811c9dc5;
  const input = `${model}\0${prefix}`;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `kw-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

function isOfficialOpenAIBaseURL(baseURL: string | undefined): boolean {
  if (!baseURL || !baseURL.trim()) return true;
  try {
    const host = new URL(baseURL).hostname.toLowerCase();
    return host === 'api.openai.com' || host.endsWith('.api.openai.com');
  } catch {
    return false;
  }
}

function resolveOpenAIPromptCacheKey(params: {
  baseURL?: string;
  model: string;
  system?: string;
  messages: readonly LLMMessage[];
  cacheSystem?: boolean;
  cacheBreakpoint?: number;
}): string | undefined {
  // Only send OpenAI's prompt_cache_key to official OpenAI endpoints so
  // third-party custom-responses servers cannot reject an unknown field.
  if (!isOfficialOpenAIBaseURL(params.baseURL)) return undefined;
  const parts: string[] = [];
  if (params.cacheSystem && params.system && params.system.length >= OPENAI_CACHE_SYSTEM_MIN_CHARS) {
    parts.push(params.system);
  }
  if (
    params.cacheBreakpoint !== undefined
    && params.cacheBreakpoint > 0
    && params.messages[0]?.role === 'user'
    && typeof params.messages[0].content === 'string'
  ) {
    const end = Math.min(params.cacheBreakpoint, params.messages[0].content.length);
    if (end > 0) parts.push(params.messages[0].content.slice(0, end));
  }
  if (parts.length === 0) return undefined;
  return buildPromptCacheKey(params.model, parts.join('\0'));
}

export class OpenAISdkClient implements LLMClient {
  private readonly apiKey: string;
  private readonly baseURL: string | undefined;
  private readonly fetchImpl: typeof obsidianFetchBridge;
  private readonly streamFetchImpl: typeof streamWithFallback;

  /**
   * v1.26.0 Batch 6: Layer-3 fallback cache. Custom OpenAI-compatible
   * baseURLs (e.g. user-provided self-hosted) may reject
   * `reasoning_effort: 'none'` with HTTP 400. On 400 with a
   * reasoning-related field name in the error message, strip the field
   * and retry exactly once. Per-(baseURL, model) cache prevents infinite loops.
   * Mirrors the [[ReasoningStripProber]] use in OpenAICompatSdkClient.
   */
  private readonly reasoningStripProber = new ReasoningStripProber();

  /** Issue #723: extra request headers (plugin identity, preset defaults, user). */
  private readonly headers: Record<string, string> | undefined;

  constructor(opts: OpenAISdkClientOptions) {
    this.apiKey = opts.apiKey;
    this.baseURL = opts.baseURL;
    this.fetchImpl = opts.fetch ?? obsidianFetchBridge;
    this.streamFetchImpl = opts.streamFetch ?? streamWithFallback;
    this.headers = opts.headers;
  }

  /**
   * Build (or rebuild) the underlying AI-SDK provider/model.
   * Called per-request to pick up baseURL changes (rare — usually
   * stable for the lifetime of the client).
   *
   * For now: one model per client (the `model` field on the LLMClient
   * call is ignored at the provider level — we pass it per-request).
   * Tests can swap `this.model` via constructor option in future.
   */
  /**
   * Issue #723: apply the composed headers on the request instead of through
   * `createOpenAI({ headers })`.
   *
   * The provider-level option does work for ordinary headers, but it **cannot
   * set `User-Agent`** — the SDK appends its own generic name after the
   * caller's, verified against a stub fetch which received
   * `ai/<v> ai-sdk/provider-utils/<v> runtime/...` despite an explicit
   * `User-Agent`. The same holds on the compat path; both apply headers here.
   *
   * Returns the fetch untouched when the client has no headers at all — which
   * in production does not happen: the factory always supplies the identity
   * header, so every request on this path goes through the wrapper.
   */
  private withRequestHeaders(fetchFn: unknown): unknown {
    const headers = this.headers;
    // Issue #916: a non-streaming request must say so on the wire. The SDK
    // omits `stream` (correct — OpenAI's default is `false`), but a gateway
    // that reads `body.stream !== false` treats the absent field as a request
    // for a stream and answers with an event stream, which the SDK then
    // fails to parse as JSON. The streaming path already sends `stream: true`
    // and is left alone by the wrapper.
    const withStreamFlag = withExplicitStreamFalse(fetchFn);
    if (!headers || Object.keys(headers).length === 0) return withStreamFlag;
    return async (url: unknown, init?: { headers?: unknown }) => {
      const merged = new Headers(init?.headers as HeadersInit);
      for (const [name, value] of Object.entries(headers)) {
        // An empty value is the user's deliberate "do not send this one".
        if (value === '') merged.delete(name);
        else merged.set(name, value);
      }
      const inner = withStreamFlag as (u: unknown, i?: unknown) => Promise<unknown>;
      return inner(url, { ...(init ?? {}), headers: merged });
    };
  }

  private getProvider(modelId: string, fetchFn: typeof obsidianFetchBridge | typeof streamWithFallback = this.streamFetchImpl, baseURLOverride?: string): LanguageModel {
    // v1.23.0 P1.5: baseURLOverride lets the fallback retry path pass a
    // corrected URL (e.g., `/v1` appended for Kimi Coding Plan) without
    // mutating this.baseURL. Cached resolved URLs flow through this.
    const effectiveBaseURL = baseURLOverride ?? getCachedUrl(this.baseURL ?? '') ?? this.baseURL;
    const provider = createOpenAI({
      apiKey: this.apiKey,
      ...(effectiveBaseURL ? { baseURL: effectiveBaseURL } : {}),
      fetch: this.withRequestHeaders(fetchFn) as typeof fetch,
    });
    return provider(modelId);
  }

  /**
   * Probe whether a baseURL works for OpenAI-compatible chat endpoint.
   * Used by the URL fallback to test candidate URLs without committing
   * the original request payload. Sends a minimal 1-token message and
   * treats 404 as "wrong URL" (return false), all other errors as
   * "auth/server error" (throw to propagate).
   */
  private async probeBaseURL(baseURL: string): Promise<boolean> {
    try {
      const languageModel = this.getProvider('gpt-4o-mini', this.fetchImpl, baseURL);
      await generateBuffered({
        model: languageModel,
        messages: [{ role: 'user', content: 'hi' }],
        maxOutputTokens: 1,
      });
      return true;
    } catch (err) {
      if (isUrlError(err)) return false;
      throw err;
    }
  }

  async createMessage(params: LLMClient['createMessage'] extends (p: infer P) => unknown ? P : never): Promise<string> {
    // Type-safe params destructure (LLMClient.createMessage signature).
    const { model, max_tokens, system, messages, temperature, top_p, repetition_penalty, seed, enableThinking, reasoningEffort, response_format, onFinish, abortSignal, allowEmptyResponse, cacheSystem, cacheBreakpoint } = params;
    const promptCacheKey = resolveOpenAIPromptCacheKey({ baseURL: this.baseURL, model, system, messages, cacheSystem, cacheBreakpoint });

    try {
      const languageModel = this.getProvider(model, this.fetchImpl);

      // #980: on mobile this streams, so a long generation is never silent for
      // longer than the platform allows. On desktop it returns generateText's
      // own result untouched.
      const result = await generateBuffered({
        model: languageModel,
        ...(system ? { system } : {}),
        messages,
        ...(abortSignal ? { abortSignal } : {}),
        maxOutputTokens: max_tokens,
        // Provider-specific options (OpenAI: reasoning effort + thinking).
        // Type: AI-SDK's SharedV3ProviderOptions is a deeply-typed JSON
        // tree. Our buildProviderOptions returns a structurally-correct
        // object but TypeScript can't narrow `unknown` → JSONValue
        // automatically. Cast at the boundary; runtime behavior is fine.
        ...reasoningCallOption(this.reasoningOption({ model, enableThinking, reasoningEffort })),
        providerOptions: this.buildProviderOptions({
          model,
          repetitionPenalty: repetition_penalty,
          // Built here, discarded by the SDK. `createOpenAI()(modelId)` returns
          // the Responses model, which never emits `response_format` under any
          // name — its JSON mode is `text.format` — and which parses
          // providerOptions through a zod schema that strips unknown keys.
          // See the note on `repetition_penalty`.
          responseFormat: response_format,
          promptCacheKey,
        }),
        // Plugin-level sampling (OpenAI's standard param).
        // `seed` is forwarded but the Responses model discards it; see comment in
        // src/llm-sdk/sampling-args.ts. Top-level repetition_penalty is
        // non-standard for OpenAI; pass via providerOptions.
        ...buildSamplingArgs({ temperature, top_p, seed, abortSignal }),
        // Top-level repetition_penalty is non-standard for OpenAI; pass via providerOptions.
      });
      reportFinish(onFinish, result.finishReason, result.usage);
      // Issue #916: an answer that arrives empty must say so rather than
      // render as a blank pane. This is the PRIMARY return; the URL-fallback
      // arm below has its own guard, and review of the first version found
      // that only that one had been wired — so `openai` still returned `''`
      // on the ordinary path.
      if (!allowEmptyResponse) assertNotEmptyAnswer(result.text, 'the provider');
      return result.text;
    } catch (err) {
      // v1.23.0 P1.5: URL fallback for custom baseURLs (Kimi / z.ai / GLM).
      // If user's baseURL is missing /v1, AI-SDK sends to wrong path and
      // gets 404. Try candidate URLs and cache the first working one.
      if (isUrlError(err) && this.baseURL) {
        const mappedErr = mapAiSdkError(err);
        const resolved = await resolveBaseUrlWithFallback({
          baseUrl: this.baseURL,
          testFn: (url) => this.probeBaseURL(url),
          originalError: mappedErr,
        });
        // Retry with the resolved URL
        const retryLanguageModel = this.getProvider(model, this.fetchImpl, resolved);
        const result = await generateBuffered({
          model: retryLanguageModel,
          ...(system ? { system } : {}),
          messages,
          maxOutputTokens: max_tokens,
          ...reasoningCallOption(this.reasoningOption({ model, enableThinking, reasoningEffort })),
        providerOptions: this.buildProviderOptions({
            model,
            repetitionPenalty: repetition_penalty,
            responseFormat: response_format,
            promptCacheKey,
          }),
          ...buildSamplingArgs({ temperature, top_p, seed, abortSignal }),
        });
        reportFinish(onFinish, result.finishReason, result.usage);
        // Issue #916: an answer that arrives empty must say so rather than
        // render as a blank pane.
        if (!allowEmptyResponse) assertNotEmptyAnswer(result.text, 'the provider');
        return result.text;
      }

      // v1.26.0 Batch 6: Layer-3 400-retry for reasoning-related fields.
      // Custom OpenAI-compatible baseURLs (Kimi / z.ai / GLM routed via
      // OpenAI SDK path) may reject `reasoning_effort: 'none'` with
      // HTTP 400. Same logic as the openai-compat sibling — match the
      // error message, strip the field, retry once, cache the decision.
      //
      // Bug-3 (Aug 2026 code-review): markStrip moved AFTER the retry
      // succeeds (not before). If the retry itself throws (network
      // blip, transient 5xx), we don't want the cache permanently
      // poisoned. Mirrors the openai-compat fix at line ~236 of
      // openai-compat-sdk-client.ts.
      if (
        APICallError.isInstance(err) &&
        err.statusCode === 400 &&
        enableThinking === false &&
        this.baseURL !== undefined &&
        !this.reasoningStripProber.shouldStrip(this.baseURL, model) &&
        ReasoningStripProber.isReasoningFieldError(err.message ?? '')
      ) {
        const retryLanguageModel = this.getProvider(model, this.fetchImpl);
        const result = await generateBuffered({
          model: retryLanguageModel,
          ...(system ? { system } : {}),
          messages,
          maxOutputTokens: max_tokens,
          // The retry after a 400 on the reasoning field sends none of it, so no
          // `reasoning` option is passed at all.
          providerOptions: this.buildProviderOptions({
            model,
            repetitionPenalty: repetition_penalty,
            responseFormat: response_format,
            promptCacheKey,
          }),
          ...buildSamplingArgs({ temperature, top_p, seed, abortSignal }),
        });
        // Retry succeeded — commit the cache decision now. If the
        // retry above throws, this line never runs and the cache is
        // untouched; the outer catch propagates the error.
        this.reasoningStripProber.markStrip(this.baseURL, model);
        reportFinish(onFinish, result.finishReason, result.usage);
        return result.text;
      }
      throw mapAiSdkError(err);
    }
  }

  /**
   * The reasoning level to send, or `undefined` to send none.
   *
   * Issue #912: the level travels as the SDK's unified `reasoning` call
   * option and is translated there, which is what the Anthropic client has
   * done since v1.29.0. This client used to hand-write
   * `providerOptions.openai.reasoningEffort`, with two consequences: a named
   * level never reached the wire at all, and the value went through a zod
   * schema that drops keys it does not name.
   *
   * The on/off switch still means what it meant. `enableThinking: false` asks
   * for `'none'`, which on GPT-5.1+ models skips the reasoning path entirely —
   * no reasoning tokens billed, no sampling-param validation overhead — and
   * that is the right trade for dedup, fix-runners, merge and the ingest
   * JSON-decision calls. `enableThinking: true` yields `'provider-default'`,
   * which the SDK renders as no field at all, so the behaviour of every caller
   * that expresses no level is byte-identical.
   *
   * The strip probe still wins. Once a (baseURL, model) has answered 400 to a
   * reasoning field, sending it again would short-circuit the strip-and-retry
   * in the catch block, and the retry would never fire (B6-4).
   */
  private reasoningOption(opts: {
    model: string;
    enableThinking?: boolean;
    reasoningEffort?: 'low' | 'medium' | 'high';
  }): SdkReasoning | undefined {
    if (
      this.baseURL !== undefined &&
      this.reasoningStripProber.shouldStrip(this.baseURL, opts.model)
    ) {
      return undefined;
    }
    return resolveSdkReasoning({
      enableThinking: opts.enableThinking,
      reasoningEffort: opts.reasoningEffort,
    });
  }

  /**
   * Map AI-SDK options → OpenAI provider options.
   *
   * Reasoning is not handled here since #912: it travels as the SDK's own
   * `reasoning` call option, see `reasoningOption`.
   */
  private buildProviderOptions(opts: {
    /** Issue #551: the strip cache is keyed per (baseURL, model). */
    model: string;
    repetitionPenalty?: number;
    responseFormat?: { type: 'json_object' };
    promptCacheKey?: string;
  }): NonNullable<Parameters<typeof generateText>[0]['providerOptions']> {
    const openaiOpts: NonNullable<Parameters<typeof generateText>[0]['providerOptions']>[string] = {};

    if (opts.promptCacheKey) {
      openaiOpts.promptCacheKey = opts.promptCacheKey;
    }

    if (opts.repetitionPenalty !== undefined) {
      // llama.cpp extension — passed through as-is. The wire name rather than
      // the camelCase one; which backend reads which spelling is not settled
      // here, and the sibling compat client carries what is known.
      //
      // On this path it never leaves the process. `createOpenAI()(modelId)`
      // returns the Responses model, which parses providerOptions through a zod
      // schema and strips whatever the schema does not name — it does not
      // spread raw fields the way `@ai-sdk/openai-compatible` does. Read on
      // `@ai-sdk/openai` 3.0.86 as installed; 1.23.0 shipped `^3.0.77`, same
      // major, unverified. The sibling test asserts
      // the argument handed to the SDK, not the body, so it cannot tell the
      // difference — the same blind spot that let a wrong providerOptions key
      // look correct since v1.23.0, across fifteen releases. Left as-is rather
      // than removed: establishing which of these fields this client actually
      // delivers wants a request-body test and its own change.
      openaiOpts.repetition_penalty = opts.repetitionPenalty;
    }

    if (opts.responseFormat?.type === 'json_object') {
      openaiOpts.response_format = opts.responseFormat;
    }

    return Object.keys(openaiOpts).length > 0 ? { openai: openaiOpts } : {};
  }

  /**
   * Real word-by-word streaming (v1.23.0 P1-7 replacement for
   * parseSSEEvents).
   *
   * AI-SDK's streamText yields `textStream: AsyncIterable<string>`
   * directly — no manual SSE parsing needed. Each chunk is a text
   * delta straight from the provider's tokenizer.
   *
   * Reasoning content (DeepSeek / OpenAI reasoning models) is yielded
   * via `reasoningStream`. We accumulate it and prepend as <think>...
   * </think> in the returned string so Query Wiki's extractThinkingBlocks
   * can find it (matches v1.20.0 behavior). Reasoning is NEVER passed to
   * onChunk — only final-answer text appears in the streaming UI.
   */
  async createMessageStream(params: {
    model: string;
    max_tokens: number;
    abortSignal?: AbortSignal;
    system?: string;
    messages: LLMMessage[];
    onChunk: (chunk: string) => void;
    enableThinking?: boolean;
    /** Issue #912: named thinking level, translated by the SDK. */
    reasoningEffort?: 'low' | 'medium' | 'high';
    temperature?: number;
    top_p?: number;
    repetition_penalty?: number;
    seed?: number;
    /** Step label for per-task accounting (Issue #469). Not consumed here — interface conformance. */
    task?: string;
    cacheSystem?: boolean;
    cacheBreakpoint?: number;
    onFinish?: (meta: import('../types').LLMFinishMeta) => void;
  }): Promise<string> {
    const { model, max_tokens, system, messages, onChunk, temperature, top_p, repetition_penalty, seed, enableThinking, reasoningEffort, abortSignal, onFinish, cacheSystem, cacheBreakpoint } = params;
    const promptCacheKey = resolveOpenAIPromptCacheKey({ baseURL: this.baseURL, model, system, messages, cacheSystem, cacheBreakpoint });

    // v1.23.0 P1.5: same URL fallback as createMessage, so streaming
    // (Query Wiki) is consistent with non-streaming (Ingest / Lint).
    try {
      const languageModel = this.getProvider(model, this.streamFetchImpl);

      // v1.23.0 P2: consume only textStream — iterating fullStream first makes
      // textStream buffer every chunk until completion (see the compat client).
      let streamError: unknown;
      const result = streamText({
        model: languageModel,
        ...(system ? { system } : {}),
        messages: messages.map((m) => m.role === 'user' ? { role: 'user' as const, content: m.content } : { role: 'assistant' as const, content: m.content }),
        maxOutputTokens: max_tokens,
        ...reasoningCallOption(this.reasoningOption({ model, enableThinking, reasoningEffort })),
        providerOptions: this.buildProviderOptions({
          model,
          repetitionPenalty: repetition_penalty,
          promptCacheKey,
        }),
        ...buildSamplingArgs({ temperature, top_p, seed, abortSignal }),
        onError: ({ error }) => { streamError = error; },
      });

      // Accumulate text deltas (sent to onChunk) and reasoning (prepended).
      let fullText = '';

      // Text stream — true character-level deltas from AI-SDK.
      let chunkCount = 0;
      const streamStartTime = Date.now();
      for await (const chunk of result.textStream) {
        chunkCount++;
        fullText += chunk;
        onChunk(chunk);
      }
      if (streamError !== undefined) throw streamError instanceof Error ? streamError : new Error(typeof streamError === 'string' ? streamError : 'Stream failed');
      console.debug(`[STREAM-CHUNK] [openai] total chunks forwarded: ${chunkCount} in ${Date.now() - streamStartTime}ms`);
      return await finalizeOpenAIStream(fullText, result, onFinish);
    } catch (err) {
      // v1.23.0 P1.5: URL fallback for streaming path (Query Wiki)
      // — same logic as createMessage. If 404 on wrong URL, resolve
      // to the correct baseURL via the module-level cache and retry.
      if (isUrlError(err) && this.baseURL) {
        const mappedErr = mapAiSdkError(err);
        const resolved = await resolveBaseUrlWithFallback({
          baseUrl: this.baseURL,
          testFn: (url) => this.probeBaseURL(url),
          originalError: mappedErr,
        });
        const retryLanguageModel = this.getProvider(model, this.streamFetchImpl, resolved);

        let retryError: unknown;
        const result = streamText({
          model: retryLanguageModel,
          ...(system ? { system } : {}),
          messages: messages.map((m) => m.role === 'user' ? { role: 'user' as const, content: m.content } : { role: 'assistant' as const, content: m.content }),
          maxOutputTokens: max_tokens,
          ...reasoningCallOption(this.reasoningOption({ model, enableThinking, reasoningEffort })),
        providerOptions: this.buildProviderOptions({
            model,
            repetitionPenalty: repetition_penalty,
            promptCacheKey,
          }),
          ...buildSamplingArgs({ temperature, top_p, seed, abortSignal }),
          onError: ({ error }) => { retryError = error; },
        });

        let fullText = '';
        for await (const chunk of result.textStream) {
          fullText += chunk;
          onChunk(chunk);
        }
        if (retryError !== undefined) throw retryError instanceof Error ? retryError : new Error(typeof retryError === 'string' ? retryError : 'Stream failed');

        let reasoningContent = '';
        try {
          reasoningContent = await extractResultReasoning(result);
        } catch { /* no reasoning */ }
        if (reasoningContent) {
          fullText = wrapReasoningContent(reasoningContent, fullText);
        }
        return fullText;
      }

      // v1.26.0 Batch 6 CR-4: Layer-3 400-retry on the streaming path.
      // Mirrors the createMessage retry at line 211 and the openai-compat
      // streaming retry at line 576. Custom baseURLs that route through
      // the OpenAI SDK (e.g. Kimi Coding Plan / z.ai via OpenAI SDK
      // mode) and 400 on `reasoning_effort: 'none'` need this branch
      // to recover; otherwise Query Wiki hard-fails where Ingest/Lint
      // recovered.
      if (
        APICallError.isInstance(err) &&
        err.statusCode === 400 &&
        enableThinking === false &&
        this.baseURL !== undefined &&
        !this.reasoningStripProber.shouldStrip(this.baseURL, model) &&
        ReasoningStripProber.isReasoningFieldError(err.message ?? '')
      ) {
        const retryLanguageModel = this.getProvider(model, this.streamFetchImpl);
        const result = streamText({
          model: retryLanguageModel,
          ...(system ? { system } : {}),
          messages: messages.map((m) => m.role === 'user' ? { role: 'user' as const, content: m.content } : { role: 'assistant' as const, content: m.content }),
          maxOutputTokens: max_tokens,
          // The retry after a 400 on the reasoning field sends none of it, so no
          // `reasoning` option is passed at all.
          providerOptions: this.buildProviderOptions({
            model,
            repetitionPenalty: repetition_penalty,
            promptCacheKey,
          }),
          ...buildSamplingArgs({ temperature, top_p, seed, abortSignal }),
        });
        let fullText = '';
        for await (const chunk of result.textStream) {
          fullText += chunk;
          onChunk(chunk);
        }
        let reasoningContent = '';
        try {
          reasoningContent = await extractResultReasoning(result);
        } catch { /* no reasoning */ }
        // Bug-3: markStrip AFTER retry succeeds. If the stream throws,
        // the cache stays untouched and the outer catch propagates.
        this.reasoningStripProber.markStrip(this.baseURL, model);
        if (reasoningContent) {
          fullText = wrapReasoningContent(reasoningContent, fullText);
        }
        return fullText;
      }
      throw mapAiSdkError(err);
    }
  }
}

/**
 * Map AI-SDK errors to the plugin's existing error surface.
 *
 * Why this exists:
 *   - The plugin's Notice UI calls `(err as Error).message` everywhere.
 *   - AI-SDK's APICallError already includes the provider response body
 *     in `err.responseBody` and status in `err.statusCode`, but to keep
 *     the existing UI readable we embed those into Error.message.
 *   - This preserves the v1.22.5 behavior where Test Connection Notice
 *     shows e.g. `"status 429: You exceeded your current quota..."`.
 */
export function mapAiSdkError(err: unknown): Error {
  // Issue #892: classify by the SDK's marker, never by `instanceof`.
  //
  // `instanceof` compares class identity, and identity across module
  // boundaries holds only while exactly ONE copy of `@ai-sdk/provider` is in
  // the bundle. `ai` 7.0.142 added a third copy, and this chain silently
  // stopped matching an object that WAS an `APICallError` — so a 403 came
  // through as the provider's bare message with no `status 403:` prefix and no
  // `statusCode`, and `isUrlNotFoundError` downstream lost its first signal.
  //
  // The SDK ships `isInstance` on each error class for exactly this reason: it
  // reads a registered symbol on the value instead of walking the prototype
  // chain, so it answers the same question at any copy count. It is also a
  // type guard, so the narrowing below is the same as before.
  if (APICallError.isInstance(err)) {
    // APICallError.message is "Provider returned error [status]: message"
    // We rebuild it to match the v1.22.5 format exactly:
    //   "status <code>: <provider message>"
    //
    // Issue #916: a 2xx here does not mean the provider failed. The SDK
    // wraps a body it could not parse in an APICallError carrying the HTTP
    // status, so a request that succeeded arrives as an error with a 200.
    // Formatting that as `status 200: {the whole body}` reads as a
    // contradiction and pastes hundreds of characters of raw response into
    // the UI. The 4xx and 5xx format is unchanged — `core/url-fallback.ts`
    // parses `status 404: ...` to find a working base URL.
    const code = err.statusCode ?? 0;
    // A missing status is not "status 0". `APICallError` can carry no numeric
    // status — an error raised before headers arrived, or a gateway that wraps
    // its own error code in the message. Printing `status 0:` invents a fact and
    // buries the provider's sentence behind a number that means nothing.
    //
    // Everything outside 2xx takes this branch, whatever the code: this is the
    // pass-through path, and the provider's own text is what a user needs to
    // read. `status <code>:` is kept for a real status because
    // `core/url-fallback.ts` parses it to find a working base URL.
    const prefix = err.statusCode === undefined ? '' : `status ${code}: `;
    if (code >= 200 && code < 300) {
      const body = err.responseBody ?? '';
      // A 2xx can still carry a provider error object: `{"error":{"message":…}}`
      // with a 200 status is how several gateways say no. That is not an
      // unreadable body, it is a readable one that reports a failure, and the
      // message the provider wrote is more useful than an excerpt of its JSON.
      // `extractProviderMessage` falls back to the raw body, so it is only
      // consulted when it found a message of its own.
      const nestedMsg = providerMessageFromBody(body);
      if (nestedMsg) {
        const enriched = new Error(`HTTP ${code}: the provider reported an error: ${nestedMsg}`);
        (enriched as Error & { statusCode?: number; responseBody?: string }).statusCode = code;
        (enriched as Error & { statusCode?: number; responseBody?: string }).responseBody = body;
        return enriched;
      }
      const enriched = new Error(
        `HTTP ${code}: the request succeeded but the response body could not be read. `
        + `${describeUnreadableBody(body)} `
        + `Body starts: ${bodyExcerpt(body)}`,
      );
      (enriched as Error & { statusCode?: number; responseBody?: string }).statusCode = code;
      (enriched as Error & { statusCode?: number; responseBody?: string }).responseBody = body;
      return enriched;
    }
    const providerMsg = extractProviderMessage(err);
    const enriched = new Error(`${prefix}${providerMsg}`);
    // Attach useful properties for any code that reads them.
    (enriched as Error & { statusCode?: number; responseBody?: string }).statusCode = code;
    (enriched as Error & { statusCode?: number; responseBody?: string }).responseBody = err.responseBody ?? '';
    return enriched;
  }
  if (NoSuchModelError.isInstance(err)) {
    return new Error(`Unknown model: ${err.modelId ?? 'unspecified'} (${err.message})`);
  }
  if (InvalidPromptError.isInstance(err)) {
    return new Error(`Invalid prompt: ${err.message}`);
  }
  if (err instanceof Error) {
    return err;
  }
  return new Error(String(err));
}

/**
 * Pull the provider's diagnostic message out of an APICallError.
 *
 * Mirrors v1.22.5's `extractProviderErrorMessage` behavior:
 *   - OpenAI: `err.responseBody` is JSON `{error: {message: "..."}}`
 *   - Anthropic: `{type: "error", error: {message: "..."}}`
 *   - Gemini: `{error: {message: "..."}}`
 *   - Plain text (rare): raw body as-is
 */
function extractProviderMessage(err: APICallError): string {
  const body = err.responseBody;
  if (!body) return err.message;

  const nested = providerMessageFromBody(body);
  if (nested) return nested;
  return body;
}

/**
 * The provider's own message, or `''` when the body carries none.
 *
 * Split out from `extractProviderMessage` because that one falls back to the
 * raw body — which is right for a 4xx whose body IS the message, and wrong for
 * a 2xx, where a body with no `error` object is simply unreadable text.
 */
function providerMessageFromBody(body: string): string {
  if (!body) return '';
  try {
    const parsed = JSON.parse(body) as Record<string, unknown>;
    // OpenAI / Anthropic / Gemini all nest under `error.message` or `error.error.message`
    const errorObj = (parsed as { error?: { message?: string; error?: { message?: string } } }).error;
    if (errorObj) {
      if (typeof errorObj.message === 'string') return errorObj.message;
      if (errorObj.error && typeof errorObj.error.message === 'string') return errorObj.error.message;
    }
  } catch {
    // Not JSON — no nested message to find.
  }
  return '';
}
