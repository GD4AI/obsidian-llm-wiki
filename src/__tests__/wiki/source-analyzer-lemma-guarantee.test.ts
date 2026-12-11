// patch 16 wiring — the pure decision is covered in core/source-lemma.test.ts.
// What is covered here is that `analyzeSource` actually calls it and that the
// added candidate reaches the returned analysis.
//
// This exists because the field smoke test cannot show it: when the extraction
// happens to produce the lemma on its own, "skipped correctly" and "never
// called" leave an identical vault. The code path has to be read, not the diff.

import { describe, it, expect, vi } from 'vitest';
import { createMockContext, createMockFile } from '../__support__/engine-context';
import { SourceAnalyzer } from '../../wiki/source-analyzer';
import { TFile } from 'obsidian';
import { calculateBatchLimits } from '../../core/batch-limits';

const NOTE = 'sources/Klotho.md';
const BODY = `---
aliases:
  - alpha-Klotho-Protein
---
Klotho ist ein Transmembranprotein und Ko-Rezeptor für FGF23. Ein Verlust
führt zu vorzeitigem Altern, gestörtem Phosphathaushalt und Gefäßverkalkung.
`;

/** Extraction that misses the note's own lemma — the observed b1 case. */
const EXTRACTION_WITHOUT_LEMMA = JSON.stringify({
  source_title: 'Klotho',
  summary: 'Die Notiz beschreibt Klotho als Regulator des Alterungsprozesses.',
  entities: [
    { name: 'alpha-Klotho', type: 'other', summary: 'Isoform.', mentions_in_source: ['a'] },
    { name: 'FGF23', type: 'other', summary: 'Hormon.', mentions_in_source: ['b'] },
  ],
  concepts: [],
});

/** Same, but the lemma is extracted on its own — the S45 Papain case. */
const EXTRACTION_WITH_LEMMA = JSON.stringify({
  source_title: 'Klotho',
  summary: 'Die Notiz beschreibt Klotho als Regulator des Alterungsprozesses.',
  entities: [
    { name: 'Klotho', type: 'other', summary: 'Protein.', mentions_in_source: ['a'] },
  ],
  concepts: [],
});

const EMPTY_BATCH = JSON.stringify({ entities: [], concepts: [] });
const TYPE_ENTITY = JSON.stringify({ kind: 'entity' });

function analyzerWith(responses: string[], settings?: Partial<Record<string, unknown>>) {
  const { ctx } = createMockContext({
    vaultFiles: { [NOTE]: BODY },
    llmResponses: responses,
    ...(settings ? { settings } : {}),
  } as Parameters<typeof createMockContext>[0]);
  return new SourceAnalyzer(ctx);
}

async function run(analyzer: SourceAnalyzer) {
  // eslint-disable-next-line obsidianmd/no-tfile-tfolder-cast
  return analyzer.analyzeSource(createMockFile(NOTE) as unknown as TFile);
}

describe('SourceAnalyzer — patch 16 lemma guarantee wiring', () => {
  it('adds the note\'s own lemma when the extraction missed it', async () => {
    const result = await run(analyzerWith([
      EXTRACTION_WITHOUT_LEMMA, EMPTY_BATCH, TYPE_ENTITY,
    ]));
    const names = (result?.entities ?? []).map(e => e.name);
    expect(names).toContain('Klotho');
  });

  it('names the added lemma after the file, and gives it the source summary', async () => {
    const result = await run(analyzerWith([
      EXTRACTION_WITHOUT_LEMMA, EMPTY_BATCH, TYPE_ENTITY,
    ]));
    const added = (result?.entities ?? []).find(e => e.name === 'Klotho');
    expect(added?.summary).toBe(result?.summary);
    // No mentions are invented for a candidate the extraction never saw.
    expect(added?.mentions_in_source).toEqual([]);
  });

  it('adds nothing when the extraction already produced the lemma', async () => {
    const result = await run(analyzerWith([EXTRACTION_WITH_LEMMA, EMPTY_BATCH]));
    const klotho = (result?.entities ?? []).filter(e => e.name === 'Klotho');
    expect(klotho).toHaveLength(1);
  });

  it('adds nothing when the type classification is unusable', async () => {
    const result = await run(analyzerWith([
      EXTRACTION_WITHOUT_LEMMA, EMPTY_BATCH, JSON.stringify({ kind: 'werkzeug' }),
    ]));
    const names = (result?.entities ?? []).map(e => e.name);
    expect(names).not.toContain('Klotho');
    expect(result?.concepts.map(c => c.name)).not.toContain('Klotho');
  });

  it('routes a concept answer into the concepts list', async () => {
    const result = await run(analyzerWith([
      EXTRACTION_WITHOUT_LEMMA, EMPTY_BATCH, JSON.stringify({ kind: 'concept' }),
    ]));
    expect((result?.concepts ?? []).map(c => c.name)).toContain('Klotho');
    expect((result?.entities ?? []).map(e => e.name)).not.toContain('Klotho');
  });

  it('respects the custom granularity cap so the added lemma does not exceed it', async () => {
    // P0 #3 regression: extraction-phase cap slice at :602-607 only trims
    // the LLM-extracted lists. The push in ensureSourceLemma used to bypass
    // it, so a user who set customEntityLimit: 1 (with extractionGranularity
    // 'custom') would get 2 entities. This test pins the post-fix behaviour:
    // when the entities list is already at the cap, the lemma push is skipped.
    const result = await run(analyzerWith(
      [EXTRACTION_WITHOUT_LEMMA, EMPTY_BATCH, TYPE_ENTITY],
      { extractionGranularity: 'custom', customEntityLimit: 2 },
    ));
    // EXTRACTION_WITHOUT_LEMMA already produces 2 entities (alpha-Klotho,
    // FGF23); the cap of 2 is hit, so the pushed Klotho is skipped.
    expect((result?.entities ?? []).map(e => e.name)).not.toContain('Klotho');
    expect((result?.entities ?? []).length).toBe(2);
  });

  // domain axis stage 3 (#568): extracted items get their `domains` subset
  // from the model, but the lemma candidate is added after extraction and
  // never passes through that prompt — without a proposal of its own, the
  // note's own page is the one page class born domainless (field finding:
  // entities/Atemmasken). The note's tags describe the note's subject, which
  // is exactly what the lemma page is.
  it('gives the added lemma the source note\'s tags as its domain proposal', async () => {
    const tagged = BODY.replace('aliases:', 'tags:\n  - Thema/Alternsforschung\n  - Sorte/Protein\naliases:');
    const { ctx } = createMockContext({
      vaultFiles: { [NOTE]: tagged },
      llmResponses: [EXTRACTION_WITHOUT_LEMMA, EMPTY_BATCH, TYPE_ENTITY],
    } as Parameters<typeof createMockContext>[0]);
    const result = await new SourceAnalyzer(ctx).analyzeSource(
      // eslint-disable-next-line obsidianmd/no-tfile-tfolder-cast
      createMockFile(NOTE) as unknown as TFile,
    );
    const added = (result?.entities ?? []).find(e => e.name === 'Klotho');
    expect(added?.domains).toEqual(['Thema/Alternsforschung', 'Sorte/Protein']);
  });

  // Issue #787. The wiring, not just the decision: the key has to travel from
  // the note's frontmatter into `decideSourceLemma`. A broken read here would
  // leave the pure test green and the feature silently absent — the failure
  // mode the independent review of #1062 found in a different form.
  it('adds nothing when the note carries `sourceLemma: false`', async () => {
    const optedOut = BODY.replace('aliases:', 'sourceLemma: false\naliases:');
    const { ctx } = createMockContext({
      vaultFiles: { [NOTE]: optedOut },
      llmResponses: [EXTRACTION_WITHOUT_LEMMA, EMPTY_BATCH, TYPE_ENTITY],
    } as Parameters<typeof createMockContext>[0]);
    const result = await new SourceAnalyzer(ctx).analyzeSource(
      // eslint-disable-next-line obsidianmd/no-tfile-tfolder-cast
      createMockFile(NOTE) as unknown as TFile,
    );
    const names = (result?.entities ?? []).map(e => e.name);
    expect(names).not.toContain('Klotho');
    // The extraction's own entities are untouched — the opt-out removes the
    // synthesised candidate, not the analysis.
    expect(names).toContain('alpha-Klotho');
  });

  // The test above proves the wiring, but only through the shape the project's
  // own `parseFrontmatter` produces: a string. Obsidian's metadataCache parses
  // YAML, so production hands `SourceAnalyzer` a real boolean. Both branches of
  // `isSourceLemmaOptOut` must therefore reach the guard, and this case pins the
  // boolean one — measured, not assumed: `parseFrontmatter('sourceLemma: false')`
  // returns the string "false", so the case above never exercises `=== false`.
  it('acts on the boolean Obsidian\'s YAML parser produces', async () => {
    const { ctx } = createMockContext({
      vaultFiles: { [NOTE]: BODY },
      llmResponses: [EXTRACTION_WITHOUT_LEMMA, EMPTY_BATCH, TYPE_ENTITY],
    } as Parameters<typeof createMockContext>[0]);
    // Replace the delegate with what Obsidian actually returns for unquoted YAML.
    (ctx.app as unknown as { metadataCache: { getFileCache: (f: { path: string }) => unknown } })
      .metadataCache.getFileCache = () => ({ frontmatter: { sourceLemma: false } });
    const result = await new SourceAnalyzer(ctx).analyzeSource(
      // eslint-disable-next-line obsidianmd/no-tfile-tfolder-cast
      createMockFile(NOTE) as unknown as TFile,
    );
    const names = (result?.entities ?? []).map(e => e.name);
    expect(names).not.toContain('Klotho');
    // `analyzeSource` returns null on three abort paths and `?? []` would turn
    // any of them into a green absence assertion. Pin that the analysis ran.
    expect(names).toContain('alpha-Klotho');
  });

  // Issue #787, the cost half. The opt-out returns before `classifyLemmaType`,
  // so an opted-out note spends no `lemma-classify` call. Nothing pinned that:
  // an implementation that classified the type and then discarded it would keep
  // every other test green and spend a call per opted-out note.
  it('spends no lemma-classify call when the note opted out', async () => {
    const optedOut = BODY.replace('aliases:', 'sourceLemma: false\naliases:');
    const { ctx } = createMockContext({
      vaultFiles: { [NOTE]: optedOut },
      llmResponses: [EXTRACTION_WITHOUT_LEMMA, EMPTY_BATCH, TYPE_ENTITY],
    } as Parameters<typeof createMockContext>[0]);
    const spy = vi.spyOn(ctx.getClient()!, 'createMessage');
    await new SourceAnalyzer(ctx).analyzeSource(
      // eslint-disable-next-line obsidianmd/no-tfile-tfolder-cast
      createMockFile(NOTE) as unknown as TFile,
    );
    const optedOutCalls = spy.mock.calls.length;

    // The same note without the key does classify — so the difference is the
    // opt-out and not a fixture that never reaches the classify call.
    const { ctx: ctx2 } = createMockContext({
      vaultFiles: { [NOTE]: BODY },
      llmResponses: [EXTRACTION_WITHOUT_LEMMA, EMPTY_BATCH, TYPE_ENTITY],
    } as Parameters<typeof createMockContext>[0]);
    const spy2 = vi.spyOn(ctx2.getClient()!, 'createMessage');
    await new SourceAnalyzer(ctx2).analyzeSource(
      // eslint-disable-next-line obsidianmd/no-tfile-tfolder-cast
      createMockFile(NOTE) as unknown as TFile,
    );
    expect(spy2.mock.calls.length).toBe(optedOutCalls + 1);
  });

  it('still adds the lemma when the key is present but true', async () => {
    // A key set to `true` is the same as no key. Anything else would make an
    // explicit yes behave like a no.
    const optedIn = BODY.replace('aliases:', 'sourceLemma: true\naliases:');
    const { ctx } = createMockContext({
      vaultFiles: { [NOTE]: optedIn },
      llmResponses: [EXTRACTION_WITHOUT_LEMMA, EMPTY_BATCH, TYPE_ENTITY],
    } as Parameters<typeof createMockContext>[0]);
    const result = await new SourceAnalyzer(ctx).analyzeSource(
      // eslint-disable-next-line obsidianmd/no-tfile-tfolder-cast
      createMockFile(NOTE) as unknown as TFile,
    );
    expect((result?.entities ?? []).map(e => e.name)).toContain('Klotho');
  });

  it('adds no domains field when the source note carries no tags', async () => {
    const result = await run(analyzerWith([
      EXTRACTION_WITHOUT_LEMMA, EMPTY_BATCH, TYPE_ENTITY,
    ]));
    const added = (result?.entities ?? []).find(e => e.name === 'Klotho');
    expect(added).toBeDefined();
    expect(added?.domains).toBeUndefined();
  });
});

// === typed-output migration (v1.26.3 PATCH Issue #443 expanded scope) ===
// Commit 3 — lemma-classify uses createMessageWithOutput when the client
// supports it; falls back to createMessage on legacy clients.
describe('SourceAnalyzer.classifyLemmaType — typed-output migration', () => {
  it('passes LemmaClassifyLLMSchema on the wire via response_format.schema (legacy client)', async () => {
    const { ctx } = createMockContext({
      vaultFiles: { [NOTE]: BODY },
      // extraction + lemma-classify both return valid JSON
      llmResponses: [
        EXTRACTION_WITHOUT_LEMMA,
        '{"kind": "entity"}',
      ],
    });
    const client = ctx.getClient()!;
    const spy = vi.spyOn(client, 'createMessage');
    const analyzer = new SourceAnalyzer(ctx);
    // eslint-disable-next-line obsidianmd/no-tfile-tfolder-cast
    await analyzer.analyzeSource(createMockFile(NOTE) as unknown as TFile);
    expect(spy).toHaveBeenCalled();
    // The lemma-classify call must carry the schema
    const lemmaCall = spy.mock.calls.find(
      (c) => (c[0] as { task?: string }).task === 'lemma-classify'
    );
    expect(lemmaCall).toBeDefined();
    const args = lemmaCall![0] as { response_format?: { schema?: unknown } };
    expect(args.response_format?.schema).toBeDefined();
  });

  it('uses createMessageWithOutput for lemma-classify when client supports it', async () => {
    const { ctx } = createMockContext({
      vaultFiles: { [NOTE]: BODY },
      // legacy createMessage NOT used; mock via createMessageWithOutput only
      llmResponses: [],
    });
    const client = ctx.getClient()!;
    let lemmaTaskCalls = 0;
    (client as unknown as { createMessageWithOutput: (params: unknown) => Promise<{ text: string; outputMode?: string }> }).createMessageWithOutput =
      async (params: unknown) => {
        const p = params as { task?: string };
        if (p.task === 'lemma-classify') {
          lemmaTaskCalls++;
          return { text: '{"kind": "entity"}', outputMode: 'json_schema' };
        }
        // extract: return a SourceAnalysis without Klotho so lemma-classify fires
        return { text: EXTRACTION_WITHOUT_LEMMA, outputMode: 'json_schema' };
      };
    const withOutputSpy = vi.spyOn(
      client as unknown as { createMessageWithOutput: (params: unknown) => Promise<unknown> },
      'createMessageWithOutput'
    );
    const legacySpy = vi.spyOn(client, 'createMessage');
    const analyzer = new SourceAnalyzer(ctx);
    // eslint-disable-next-line obsidianmd/no-tfile-tfolder-cast
    await analyzer.analyzeSource(createMockFile(NOTE) as unknown as TFile);
    // lemma-classify went through typed path; extract also typed
    expect(withOutputSpy).toHaveBeenCalled();
    expect(lemmaTaskCalls).toBeGreaterThan(0);
    const lemmaCall = withOutputSpy.mock.calls.find(
      (c) => (c[0] as { task?: string }).task === 'lemma-classify'
    );
    expect(lemmaCall).toBeDefined();
    expect(legacySpy).not.toHaveBeenCalled();
  });

  it('falls back to createMessage when client lacks createMessageWithOutput', async () => {
    const { ctx } = createMockContext({
      vaultFiles: { [NOTE]: BODY },
      // Order: batch 1 (extract) → batch 2 (extract, mostly empty) → lemma-classify.
      // The default mock fallback returns `{"entities":[],...}` for any call past
      // the supplied list, so we explicitly include the lemma-classify answer.
      llmResponses: [
        EXTRACTION_WITHOUT_LEMMA, // idx 0 — batch 1
        '{"entities": [], "concepts": []}', // idx 1 — batch 2 (empty round)
        '{"kind": "entity"}', // idx 2 — lemma-classify
      ],
    });
    const client = ctx.getClient()!;
    expect((client as unknown as { createMessageWithOutput?: unknown }).createMessageWithOutput).toBeUndefined();
    const spy = vi.spyOn(client, 'createMessage');
    const analyzer = new SourceAnalyzer(ctx);
    // eslint-disable-next-line obsidianmd/no-tfile-tfolder-cast
    const result = await analyzer.analyzeSource(createMockFile(NOTE) as unknown as TFile);
    expect(spy).toHaveBeenCalled();
    // Find lemma-classify among the calls
    const lemmaCall = spy.mock.calls.find(
      (c) => (c[0] as { task?: string }).task === 'lemma-classify'
    );
    expect(lemmaCall).toBeDefined();
    // Lemma was extracted via legacy path → entity added
    expect((result?.entities ?? []).some(e => e.name === 'Klotho')).toBe(true);
  });
});

/**
 * #168 follow-up — the lemma guarantee also honours the run's resolved granularity.
 *
 * `exceedsCustomCap` used to read `settings.extractionGranularity` directly. That is
 * the same defect @DocTpoint found at three other readers: under `per-mode` the raw
 * field is a value the panel no longer shows, so the cap either fired when the rows
 * said `standard` or did not fire when they said `custom`.
 *
 * This file cannot inject `ctx.granularity` (the mock context has no engine run), so
 * it pins the cap's behaviour against the settings field, which is the fallback the
 * resolver uses outside a run. The `per-mode` half is covered end to end in
 * `granularity-run.test.ts`.
 */
describe('lemma guarantee — the custom cap', () => {
  it('does not add the lemma when the resolved granularity is custom and the list is full', async () => {
    const analyzer = analyzerWith(
      [EXTRACTION_WITHOUT_LEMMA, EMPTY_BATCH, TYPE_ENTITY],
      { extractionGranularity: 'custom', customEntityLimit: 2, customConceptLimit: 2 },
    );
    const analysis = await run(analyzer);
    // Two entities came back, the cap is two, so the lemma is not appended.
    expect(analysis?.entities.map(e => e.name)).toEqual(['alpha-Klotho', 'FGF23']);
    expect(analysis?.entities.some(e => e.name === 'Klotho')).toBe(false);
  });

  it('sizes the batches by the resolved granularity, not the settings field', async () => {
    // `calculateBatchLimits` gives custom and standard different initial sizes, so the
    // batch size the analyzer logs is the one observable that separates them. The
    // field says custom; the run resolved to standard, so the size must be standard's.
    //
    // Without this assertion the mutant that left `prepareExtraction` on the raw field
    // survived: every other test in the file has the two sources agreeing, and the
    // lemma statement is the same either way.
    const debug = vi.spyOn(console, 'debug').mockImplementation(() => {});
    try {
      const { ctx } = createMockContext({
        vaultFiles: { [NOTE]: BODY },
        llmResponses: [EXTRACTION_WITHOUT_LEMMA, EMPTY_BATCH, TYPE_ENTITY],
        settings: { extractionGranularity: 'custom', customEntityLimit: 5, customConceptLimit: 5 },
      } as Parameters<typeof createMockContext>[0]);
      (ctx as { granularity?: string }).granularity = 'standard';
      await new SourceAnalyzer(ctx).analyzeSource(createMockFile(NOTE) as unknown as TFile);

      const line = debug.mock.calls.map(call => String(call[0])).find(text => text.includes('[Batch limits] Initial size'));
      expect(line).toBeDefined();
      const size = Number(/Initial size: (\d+)/.exec(line ?? '')?.[1]);

      // What standard resolves to for this body, compared against what custom would.
      const content = BODY;
      const expected = calculateBatchLimits(content.length, 'standard', { entityCap: 5, conceptCap: 5 });
      const wrong = calculateBatchLimits(content.length, 'custom', { entityCap: 5, conceptCap: 5 });
      expect(expected.initialBatchSize).not.toBe(wrong.initialBatchSize);
      expect(size).toBe(expected.initialBatchSize);
    } finally {
      debug.mockRestore();
    }
  });

  it('follows the run-resolved granularity when it differs from the settings field', async () => {
    // The case @DocTpoint found: under `per-mode` the settings field is a value the
    // panel no longer shows, and `ctx.granularity` is the one the run resolved. Here
    // the field says custom (cap 2, list already full) but the run resolved to
    // standard, so the cap must not fire and the lemma must be added.
    //
    // This is the only test that can tell the two sources apart: every other case in
    // this file has them agreeing, which is why the mutant that read the raw field
    // survived until this test existed.
    const { ctx } = createMockContext({
      vaultFiles: { [NOTE]: BODY },
      llmResponses: [EXTRACTION_WITHOUT_LEMMA, EMPTY_BATCH, TYPE_ENTITY],
      settings: { extractionGranularity: 'custom', customEntityLimit: 2, customConceptLimit: 2 },
    } as Parameters<typeof createMockContext>[0]);
    (ctx as { granularity?: string }).granularity = 'standard';

    const analysis = await new SourceAnalyzer(ctx).analyzeSource(createMockFile(NOTE) as unknown as TFile);
    expect(analysis?.entities.some(e => e.name === 'Klotho')).toBe(true);
  });

  it('adds the lemma when the granularity is not custom, whatever the list length', async () => {
    const analyzer = analyzerWith(
      [EXTRACTION_WITHOUT_LEMMA, EMPTY_BATCH, TYPE_ENTITY],
      { extractionGranularity: 'standard', customEntityLimit: 1, customConceptLimit: 1 },
    );
    const analysis = await run(analyzer);
    // A non-custom granularity has no cap at all, so the lemma is added even though
    // the custom limits are set and already exceeded.
    expect(analysis?.entities.some(e => e.name === 'Klotho')).toBe(true);
  });
});
