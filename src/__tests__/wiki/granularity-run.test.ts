// Issue #168 — the engine prices a run by the granularity its mode resolves to.
//
// The unit cases in `core/granularity.test.ts` pin the resolution rules. These
// two drive a real ingest and read the prompt the engine actually built, because
// the failure this protects against is a reader that still consults
// `settings.extractionGranularity` while the panel shows two dropdowns: that run
// succeeds, costs the wrong amount, and says nothing.

import { describe, it, expect } from 'vitest';
import { TFile } from 'obsidian';
import { createWikiEngineHarness } from '../__support__/wiki-engine-harness';

const NOTE_PATH = 'Notizen/act-note.md';

function noteFile(): TFile {
	return Object.assign(new TFile(), {
		path: NOTE_PATH,
		name: 'act-note.md',
		basename: 'act-note',
		extension: 'md',
	});
}

const ANALYSIS = JSON.stringify({
	source_title: 'ACT Note',
	summary: 'Acceptance and Commitment Therapy.',
	entities: [],
	concepts: [],
	related_pages: [],
	key_points: [],
});

/** The extraction instruction the engine put in the prompt it sent. */
function extractionPrompt(requests: Array<{ messages: Array<{ content: unknown }> }>): string {
	const content = requests[0]?.messages?.[0]?.content;
	if (typeof content === 'string') return content;
	// A prompt that carries attachments has parts; the instruction is still text.
	return Array.isArray(content)
		? content.map(part => (typeof part === 'object' && part && 'text' in part ? String((part as { text: unknown }).text) : '')).join(' ')
		: '';
}

const PER_MODE = {
	granularityScope: 'per-mode' as const,
	extractionGranularity: 'coarse' as const,
	singleFileGranularity: 'fine' as const,
	batchGranularity: 'minimal' as const,
};

describe('#168 — a single-file ingest uses the single-file granularity', () => {
	it('puts the fine instruction in the prompt', async () => {
		const h = createWikiEngineHarness({
			files: { [NOTE_PATH]: '# ACT\n\nBody text.' },
			llmResponses: [ANALYSIS],
			settings: PER_MODE,
		});

		await h.engine.ingestSource(noteFile());

		expect(extractionPrompt(h.llmRequests)).toContain('Extract ALL entities');
		expect(extractionPrompt(h.llmRequests)).not.toContain('maximum 5 total items');
	});
});

describe('#168 — a batch ingest uses the batch granularity', () => {
	it('puts the minimal instruction in the prompt', async () => {
		const h = createWikiEngineHarness({
			files: { [NOTE_PATH]: '# ACT\n\nBody text.' },
			llmResponses: [ANALYSIS],
			settings: PER_MODE,
		});

		await h.engine.ingestSource(noteFile(), { batchCtx: h.engine.createBatchContext() });

		expect(extractionPrompt(h.llmRequests)).toContain('maximum 5 total items');
	});
});

describe('#168 — the uniform scope keeps one behaviour for both modes', () => {
	it('ignores the per-mode fields entirely', async () => {
		const h = createWikiEngineHarness({
			files: { [NOTE_PATH]: '# ACT\n\nBody text.' },
			llmResponses: [ANALYSIS],
			settings: { ...PER_MODE, granularityScope: 'uniform' },
		});

		await h.engine.ingestSource(noteFile(), { batchCtx: h.engine.createBatchContext() });

		// `coarse` is the uniform value; neither per-mode field may leak in.
		expect(extractionPrompt(h.llmRequests)).toContain('most essential entities');
		expect(extractionPrompt(h.llmRequests)).not.toContain('maximum 5 total items');
	});
});

/**
 * @DocTpoint's post-merge review of #1092, and he is right.
 *
 * The prompt follows the resolved granularity, but three other readers in the same
 * extraction path still consult `settings.extractionGranularity` directly. Under
 * `uniform` that field IS the answer, so nothing shows. Under `per-mode` it is a
 * field the panel no longer displays, and the run does something the panel does not
 * say.
 *
 * His case: a user on `custom` 5 / 5 switches the scope to `per-mode`. Switching
 * leaves `extractionGranularity` at `custom`, both new rows default to `standard`,
 * and the custom-limit rows are hidden because neither visible row is `custom`. The
 * folder ingest then asks for standard depth while `applyCustomCaps` silently cuts
 * the result to 5 and 5.
 */
describe('#168 — the custom caps follow the resolved granularity, not the raw field', () => {
	it('does not cut the result when the mode resolved to standard but the raw field says custom', async () => {
		const entities = Array.from({ length: 8 }, (_, i) => ({
			name: `Entity ${i}`, type: 'other', summary: 's', mentions_in_source: [],
		}));
		const h = createWikiEngineHarness({
			files: { [NOTE_PATH]: '# ACT\n\nBody text.' },
			llmResponses: [
				JSON.stringify({
					source_title: 'ACT', summary: 's', entities, concepts: [], related_pages: [], key_points: [],
				}),
			],
			settings: {
				// The stale field, exactly as the scope switch leaves it.
				extractionGranularity: 'custom',
				customEntityLimit: 5,
				customConceptLimit: 5,
				granularityScope: 'per-mode' as const,
				singleFileGranularity: 'standard' as const,
				batchGranularity: 'standard' as const,
			},
		});

		await h.engine.ingestSource(noteFile());

		// The prompt asked for standard depth, so all eight must survive. Before the
		// fix `applyCustomCaps` sliced this to five and reported success.
		const entityPages = [...h.files.keys()].filter(path => path.includes('/entities/'));
		expect(entityPages).toHaveLength(8);
	});

	it('does cut the result when the mode resolved to custom', async () => {
		const entities = Array.from({ length: 8 }, (_, i) => ({
			name: `Entity ${i}`, type: 'other', summary: 's', mentions_in_source: [],
		}));
		const h = createWikiEngineHarness({
			files: { [NOTE_PATH]: '# ACT\n\nBody text.' },
			llmResponses: [
				JSON.stringify({
					source_title: 'ACT', summary: 's', entities, concepts: [], related_pages: [], key_points: [],
				}),
			],
			settings: {
				// The other direction: the raw field says standard, the resolved value
				// for a single-file ingest says custom. The cap must now apply.
				extractionGranularity: 'standard',
				customEntityLimit: 5,
				customConceptLimit: 5,
				granularityScope: 'per-mode' as const,
				singleFileGranularity: 'custom' as const,
				batchGranularity: 'standard' as const,
			},
		});

		await h.engine.ingestSource(noteFile());

		const entityPages = [...h.files.keys()].filter(path => path.includes('/entities/'));
		expect(entityPages).toHaveLength(5);
	});
});

/**
 * @DocTpoint's second finding on #1092: `ctx.granularity` is set once and never
 * cleared, so the **conversation** path inherited the last file ingest's value.
 *
 * The Related ceiling on a page saved from chat was `total` 5 after a `coarse`
 * folder ingest and 12 after a `fine` single-file one, and nothing on the panel said
 * which. That is the same class as the four readers, with run order added.
 *
 * A conversation is one source written in one pass, so it resolves as `single`.
 */
describe('#168 — the conversation path resolves its own granularity', () => {
	it('does not inherit the previous file ingest\'s granularity', async () => {
		const h = createWikiEngineHarness({
			files: { [NOTE_PATH]: '# ACT\n\nBody text.' },
			llmResponses: [
				ANALYSIS,
				// The conversation extraction.
				JSON.stringify({ source_title: 'Chat', summary: 's', entities: [], concepts: [] }),
			],
			settings: {
				granularityScope: 'per-mode' as const,
				extractionGranularity: 'coarse' as const,
				singleFileGranularity: 'minimal' as const,
				batchGranularity: 'fine' as const,
			},
		});

		// A batch ingest would leave `fine` on the shared context.
		await h.engine.ingestSource(noteFile(), { batchCtx: h.engine.createBatchContext() });
		const inherited = (h.engine as unknown as { ctx: { granularity?: string } }).ctx.granularity;
		expect(inherited).toBe('fine');

		await h.engine.ingestConversation({
			messages: [{ role: 'user', content: 'Sample conversation', timestamp: Date.now() }],
		});

		// `minimal` is the single-file row, not the batch row that ran before it.
		expect((h.engine as unknown as { ctx: { granularity?: string } }).ctx.granularity).toBe('minimal');
	});
});

describe('#168 — the headless extraction path resolves its own granularity', () => {
	it('does not extract by the raw field under per-mode', async () => {
		const h = createWikiEngineHarness({
			files: { [NOTE_PATH]: '# ACT\n\nBody text.' },
			llmResponses: [ANALYSIS],
			settings: {
				granularityScope: 'per-mode' as const,
				extractionGranularity: 'coarse' as const,
				singleFileGranularity: 'fine' as const,
				batchGranularity: 'minimal' as const,
			},
		});
		(h.engine as unknown as { ctx: { granularity?: string } }).ctx.granularity = 'minimal';

		await h.engine.runExtractionOnly(noteFile());

		// One file, one pass: `fine`, not the `minimal` left behind and not the raw
		// `coarse`.
		expect((h.engine as unknown as { ctx: { granularity?: string } }).ctx.granularity).toBe('fine');
		// And the prompt the analyzer actually built follows that value, which is what
		// `getGranularityFixLimits` already assumed.
		expect(extractionPrompt(h.llmRequests)).toContain('Extract ALL entities');
	});
});
