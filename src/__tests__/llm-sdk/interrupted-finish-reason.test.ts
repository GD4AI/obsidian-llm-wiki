import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  captureFinish,
  isReasoningOnly,
  normalizeFinishReason,
} from '../../llm-sdk/finish-reason';

describe('AI SDK #891 — interrupted finish reason semantics', () => {
  it('preserves interrupted in normalizeFinishReason instead of collapsing to unknown', () => {
    expect(normalizeFinishReason('interrupted')).toBe('interrupted');
    expect(normalizeFinishReason('something-new')).toBe('unknown');
  });

  it('marks captureFinish().truncated true for both length and interrupted', () => {
    const interrupted = captureFinish();
    interrupted.onFinish({ finishReason: 'interrupted' });
    expect(interrupted.truncated).toBe(true);

    const length = captureFinish();
    length.onFinish({ finishReason: 'length' });
    expect(length.truncated).toBe(true);

    const stop = captureFinish();
    stop.onFinish({ finishReason: 'stop' });
    expect(stop.truncated).toBe(false);
  });

  it('does not classify interrupted empty responses as reasoning-only exhaustion', () => {
    const usage = { outputTokens: 100, reasoningTokens: 90 };
    expect(isReasoningOnly('', 'interrupted', usage)).toBe(false);
    expect(isReasoningOnly('', 'length', usage)).toBe(true);
  });

  it('keeps source-analyzer batch halving scoped strictly to length', () => {
    const src = readFileSync(join(process.cwd(), 'src/wiki/source-analyzer.ts'), 'utf8');
    expect(src).toContain("if (finishReason === 'length' && halveAndRetry('finish_reason=length'))");
    expect(src).not.toMatch(/finishReason\s*===\s*'interrupted'[\s\S]{0,60}halveAndRetry/);
  });

  it('routes QueryView interrupted stream events to queryStreamInterrupted instead of truncation hint', () => {
    const src = readFileSync(join(process.cwd(), 'src/ui/query/QueryView-class.ts'), 'utf8');
    expect(src).toContain("else if (meta.finishReason === 'interrupted')");
    expect(src).toContain('const hint = ctx.texts.queryStreamInterrupted;');
  });
});
