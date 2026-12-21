import { describe, it, expect, vi } from 'vitest';
import { buildOpenAICompatProviderOptions } from '../../llm-sdk/openai-compat-provider-options';

describe('buildOpenAICompatProviderOptions', () => {
  const base = {
    baseURL: 'http://localhost:1234/v1',
    provider: 'lmstudio',
    shouldStripReasoning: false,
    repetitionPenaltyWireField: 'repeat_penalty' as const,
  };

  it('returns an empty object when no options apply', () => {
    expect(buildOpenAICompatProviderOptions(base)).toEqual({});
  });

  it('maps enableThinking=false to reasoningEffort="none" under the provider key', () => {
    expect(
      buildOpenAICompatProviderOptions({
        ...base,
        provider: 'deepseek',
        enableThinking: false,
        repetitionPenaltyWireField: null,
      }),
    ).toEqual({
      deepseek: { reasoningEffort: 'none' },
    });
  });

  it('gives explicit reasoningEffort precedence over enableThinking=false (#481)', () => {
    expect(
      buildOpenAICompatProviderOptions({
        ...base,
        enableThinking: false,
        reasoningEffort: 'low',
      }),
    ).toEqual({
      lmstudio: { reasoningEffort: 'low' },
    });
  });

  it('suppresses both reasoningEffort and enableThinking=false when shouldStripReasoning=true (#551)', () => {
    expect(
      buildOpenAICompatProviderOptions({
        ...base,
        shouldStripReasoning: true,
        enableThinking: false,
        reasoningEffort: 'high',
      }),
    ).toEqual({});
  });

  it('emits repeat_penalty for llama.cpp dialects and logs debug details (#414)', () => {
    const debugSpy = vi.spyOn(console, 'debug').mockImplementation(() => {});
    try {
      expect(
        buildOpenAICompatProviderOptions({
          ...base,
          repetitionPenalty: 1.15,
        }),
      ).toEqual({
        lmstudio: { repeat_penalty: 1.15 },
      });
      expect(debugSpy).toHaveBeenCalledWith(
        '[REPETITION-PENALTY-EMIT] baseURL=http://localhost:1234/v1 provider=lmstudio wireField=repeat_penalty value=1.15',
      );
    } finally {
      debugSpy.mockRestore();
    }
  });

  it('emits repetition_penalty for OpenAI-spec dialects (#414)', () => {
    const debugSpy = vi.spyOn(console, 'debug').mockImplementation(() => {});
    try {
      expect(
        buildOpenAICompatProviderOptions({
          ...base,
          provider: 'kimi',
          repetitionPenaltyWireField: 'repetition_penalty',
          repetitionPenalty: 1.2,
          enableThinking: false,
        }),
      ).toEqual({
        kimi: { reasoningEffort: 'none', repetition_penalty: 1.2 },
      });
    } finally {
      debugSpy.mockRestore();
    }
  });

  it('drops repetitionPenalty silently when repetitionPenaltyWireField is null', () => {
    const debugSpy = vi.spyOn(console, 'debug').mockImplementation(() => {});
    try {
      expect(
        buildOpenAICompatProviderOptions({
          ...base,
          provider: 'deepseek',
          repetitionPenaltyWireField: null,
          repetitionPenalty: 1.2,
        }),
      ).toEqual({});
      expect(debugSpy).not.toHaveBeenCalled();
    } finally {
      debugSpy.mockRestore();
    }
  });

  it('still emits repetitionPenalty when reasoning is stripped', () => {
    const debugSpy = vi.spyOn(console, 'debug').mockImplementation(() => {});
    try {
      expect(
        buildOpenAICompatProviderOptions({
          ...base,
          shouldStripReasoning: true,
          enableThinking: false,
          repetitionPenalty: 1.05,
        }),
      ).toEqual({
        lmstudio: { repeat_penalty: 1.05 },
      });
    } finally {
      debugSpy.mockRestore();
    }
  });
});
