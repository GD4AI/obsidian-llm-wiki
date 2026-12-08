// Issue #904 — every LLM call's `max_tokens` comes from one setting, not a literal.
//
// `#904` established the rule (`core/output-budget.ts`): a declared ceiling costs nothing when it
// is not used, and a ceiling that is too small costs the whole turn. So never guess how long the
// answer will be — declare the model's own ceiling.
//
// Two call sites did not follow it, and both failed the same way on a reasoning model:
//
//   - `source-analyzer.ts` vision analysis, `max_tokens: 3000`. A thinking model spent 2,995 of
//     them on reasoning, `assertNotReasoningOnly` threw, and the **whole ingest failed** — after
//     MinerU had already converted the PDF and written its images to the vault.
//   - `lint/fix-runners.ts` tag repair, `max_tokens: 256`. Same burn, but the answer was parsed with
//     `silentOnEmpty: true`, so the empty reply read as "the model offered no tags" and the page
//     was skipped. Fix All quietly stopped repairing out-of-vocabulary tags, and said nothing.
//
// These tests assert the budget **source**, not a number: a fix that swaps 3000 for another literal
// passes a numeric assertion today and re-opens the same defect at the next model generation.

import { describe, expect, it, vi } from 'vitest';
import { TFile } from 'obsidian';
import { createMockContext, createMockFile } from '../__support__/engine-context';
import { SourceAnalyzer } from '../../wiki/source-analyzer';
import { DEFAULT_MODEL_OUTPUT_TOKENS } from '../../constants';
import { resolveOutputCeiling } from '../../core/output-budget';

const TEST_PATH = 'sources/test.md';
const IMAGE = '![[assets/chart.png]]';

/** Build an analyzer whose vault holds one image, and return the client it will call. */
function analyzerWith(
  settings: Record<string, unknown>,
  llmResponses: string[],
) {
  const { ctx } = createMockContext({
    vaultFiles: { [TEST_PATH]: `Before chart\n\n${IMAGE}\n\nAfter chart` },
    settings: { analyzeEmbeddedImages: true, ...settings },
    llmResponses,
  });
  const app = ctx.app as unknown as {
    metadataCache: { getFirstLinkpathDest: (target: string, sourcePath: string) => { path: string } | null };
    vault: { adapter: { readBinary: (p: string) => Promise<ArrayBuffer>; stat: (p: string) => Promise<{ size: number } | null> } };
  };
  app.metadataCache.getFirstLinkpathDest = target => (target === 'assets/chart.png' ? { path: target } : null);
  app.vault.adapter = {
    readBinary: async () => new Uint8Array([1, 2, 3]).buffer,
    stat: async () => ({ size: 3 }),
  };
  const analyzer = new SourceAnalyzer(ctx);
  // eslint-disable-next-line obsidianmd/no-tfile-tfolder-cast
  const file = createMockFile(TEST_PATH) as unknown as TFile;
  return { analyzer, file, client: ctx.getClient()!, ctx };
}

const VISION_REPLY = JSON.stringify({
  images: [{ index: 1, description: 'A chart.', before_relevance: 'related', after_relevance: 'related', context_interpretation: 'Near the caption.' }],
});
const EXTRACTION_REPLY = JSON.stringify({ entities: [], concepts: [] });

describe('#904 — the vision call declares the resolved ceiling', () => {
  it('uses the default ceiling, not a literal, when the user has chosen nothing', async () => {
    const { analyzer, file, client } = analyzerWith({}, [VISION_REPLY, EXTRACTION_REPLY]);
    const spy = vi.spyOn(client, 'createMessage');

    await analyzer.analyzeSource(file);

    // The call that carries images is the vision one; it is first in this analyzer.
    const vision = spy.mock.calls[0][0];
    expect(vision.task).toBe('embedded-image-analysis');
    expect(vision.max_tokens).toBe(DEFAULT_MODEL_OUTPUT_TOKENS);
    expect(vision.max_tokens).toBe(resolveOutputCeiling({}));
  });

  it('follows a user-chosen ceiling, which is the whole point of wiring it', async () => {
    // A number no literal in this repository spells, so a fix that hard-codes a *different*
    // constant fails here rather than passing by coincidence.
    const chosen = 4_321;
    const { analyzer, file, client } = analyzerWith({ maxTokensPerCall: chosen }, [VISION_REPLY, EXTRACTION_REPLY]);
    const spy = vi.spyOn(client, 'createMessage');

    await analyzer.analyzeSource(file);

    expect(spy.mock.calls[0][0].max_tokens).toBe(chosen);
  });

  it('follows the context window, because a request cannot emit more than the window holds', async () => {
    const { analyzer, file, client } = analyzerWith({ contextWindow: 5_000 }, [VISION_REPLY, EXTRACTION_REPLY]);
    const spy = vi.spyOn(client, 'createMessage');

    await analyzer.analyzeSource(file);

    expect(spy.mock.calls[0][0].max_tokens).toBe(5_000);
  });
});

describe('#904 — a rejected ceiling is probed, not fatal', () => {
  it('retries once with half the ceiling, because a rejection is the provider stating its limit', async () => {
    // The extraction batch loop has done this since #904 (`afterBatchError` →
    // `ceilingAfterRejection`). The vision call declared a ceiling too, so it can be rejected the
    // same way — and without this it failed the whole ingest, after the PDF was already converted.
    const { analyzer, file, client } = analyzerWith(
      { maxTokensPerCall: 64_000 },
      [VISION_REPLY, EXTRACTION_REPLY],
    );
    const ceilings: number[] = [];
    const spy = vi.spyOn(client, 'createMessage').mockImplementation(async params => {
      if (params.task !== 'embedded-image-analysis') return EXTRACTION_REPLY;
      ceilings.push(params.max_tokens as number);
      if (ceilings.length === 1) {
        throw new Error('400 max_tokens is too large for this model');
      }
      return VISION_REPLY;
    });

    await analyzer.analyzeSource(file);

    expect(ceilings).toEqual([64_000, 32_000]);
    expect(spy).toHaveBeenCalled();
  });

  it('does not retry when the message does not name the ceiling', async () => {
    // A context-length complaint means the INPUT is too long. Halving the output budget would burn
    // calls and change nothing, which is why `namesOutputCeiling` gates the probe.
    const { analyzer, file, client } = analyzerWith({}, [VISION_REPLY, EXTRACTION_REPLY]);
    const visionCalls: number[] = [];
    vi.spyOn(client, 'createMessage').mockImplementation(async params => {
      if (params.task !== 'embedded-image-analysis') return EXTRACTION_REPLY;
      visionCalls.push(params.max_tokens as number);
      throw new Error('maximum context length exceeded');
    });

    await expect(analyzer.analyzeSource(file)).rejects.toThrow('maximum context length');
    expect(visionCalls).toEqual([DEFAULT_MODEL_OUTPUT_TOKENS]);
  });
});
