import type { generateText } from 'ai';

export type SdkProviderOptions = NonNullable<Parameters<typeof generateText>[0]['providerOptions']>;

export interface OpenAICompatProviderOptionsInput {
  baseURL: string;
  /** Provider id used as the `providerOptions` key (e.g. `lmstudio`, `kimi`, `deepseek`). */
  provider: string;
  /** Whether the Layer-3 reasoning-strip prober already marked `(baseURL, model)`. */
  shouldStripReasoning: boolean;
  /** Per-provider wire-field spelling from `repetitionPenaltyWireField(provider)`. */
  repetitionPenaltyWireField: 'repeat_penalty' | 'repetition_penalty' | null;
  enableThinking?: boolean;
  reasoningEffort?: 'low' | 'medium' | 'high';
  repetitionPenalty?: number;
}

/**
 * Map AI-SDK options to OpenAI-compatible `providerOptions`.
 *
 * Returns under `input.provider` (not a hardcoded `"openaiCompatible"` key)
 * because `@ai-sdk/openai-compatible` reads from
 * `providerOptions[this.providerOptionsName]`.
 *
 * - `reasoningEffort` takes precedence over `enableThinking: false` (#481)
 *   so a call never emits conflicting efforts.
 * - `enableThinking: false` maps to `reasoningEffort: 'none'` (wire-emitted
 *   as `reasoning_effort: 'none'`, Issue #382 / v1.26.0 Batch 6) unless
 *   `shouldStripReasoning` is true (#551).
 * - `repetitionPenalty` uses the per-provider spelling (`repeat_penalty` for
 *   llama.cpp dialects, `repetition_penalty` for OpenAI-spec dialects) and is
 *   dropped silently when `repetitionPenaltyWireField` is `null` (#414).
 *   It has no 400 strip-and-retry because it is a user opt-in setting, so a
 *   backend rejection should surface to the user instead of being hidden.
 */
export function buildOpenAICompatProviderOptions(
  input: OpenAICompatProviderOptionsInput,
): SdkProviderOptions {
  const openaiOpts: SdkProviderOptions[string] = {};

  if (input.reasoningEffort && !input.shouldStripReasoning) {
    openaiOpts.reasoningEffort = input.reasoningEffort;
  } else if (input.enableThinking === false && !input.shouldStripReasoning) {
    // Sent until the Layer-3 retry marks this (baseURL, model) as rejecting the
    // field. After that it is omitted, so later calls do not get the same 400 again.
    openaiOpts.reasoningEffort = 'none';
  }

  if (input.repetitionPenalty !== undefined) {
    const wireField = input.repetitionPenaltyWireField;
    if (wireField !== null) {
      console.debug(
        `[REPETITION-PENALTY-EMIT] baseURL=${input.baseURL} ` +
        `provider=${input.provider} wireField=${wireField} ` +
        `value=${input.repetitionPenalty}`,
      );
      openaiOpts[wireField] = input.repetitionPenalty;
    }
  }

  return Object.keys(openaiOpts).length > 0
    ? { [input.provider]: openaiOpts }
    : {};
}
