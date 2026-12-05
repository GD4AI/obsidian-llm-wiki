// Issue #1058 D2-8 — the engine records which stage a failed run was in.
//
// The report's "why it failed" band can only name a step if the engine says
// which step it was in when the error arrived. Without that, the band shows the
// provider's message alone, and a reader cannot tell an analysis rate-limit from
// a rate-limit on the twentieth entity page.
//
// Both cases below are induced at the LLM boundary, which is where these stages
// actually block.

import { describe, it, expect } from 'vitest';
import { TFile } from 'obsidian';
import { createWikiEngineHarness } from '../__support__/wiki-engine-harness';
import type { LLMClient } from '../../types';

const SOURCE_NOTE_PATH = 'Notizen/act-note.md';

function sourceFile(): TFile {
	return Object.assign(new TFile(), {
		path: SOURCE_NOTE_PATH,
		name: 'act-note.md',
		basename: 'act-note',
		extension: 'md',
	});
}

const ANALYSIS_RESPONSE = JSON.stringify({
	source_title: 'ACT Note',
	summary: 'Acceptance and Commitment Therapy.',
	entities: [{ name: 'Steven Hayes', type: 'person', summary: 'founder', mentions_in_source: [] }],
	concepts: [],
	related_pages: [],
	key_points: [],
});

const SUMMARY_RESPONSE = '# ACT Note\n\nAuto-generated source page.';

/** The source page is written at the end of the summary stage. */
function summaryPageWritten(files: Map<string, string>): boolean {
	return [...files.keys()].some(p => /(^|\/)sources\//.test(p) && p.endsWith('.md'));
}

describe('WikiEngine.ingestSource — the report names the stage that failed (#1058)', () => {
	it('says analyze when the extraction call fails', async () => {
		const h = createWikiEngineHarness({
			files: { [SOURCE_NOTE_PATH]: '# ACT\n\nBody text.' },
			llmResponses: [ANALYSIS_RESPONSE, SUMMARY_RESPONSE],
			beforeLLMCall: (callIndex: number) => {
				if (callIndex === 0) throw new Error('429 Too Many Requests');
			},
		});

		await expect(h.engine.ingestSource(sourceFile())).rejects.toThrow('429');

		const report = h.reports.at(-1);
		expect(report?.success).toBe(false);
		expect(report?.failedStage).toBe('analyze');
	});

	it('says summary when the source page call fails', async () => {
		// Answered by prompt, not by call index: the run makes a classification
		// call before the summary, and the index moves when any call retries.
		//
		// Stage 3 errors do NOT reach here on purpose: `runBatchedWithRetry` turns
		// a failed entity or concept page into a `failedItem`, so the run finishes
		// and the report is `partial`, not `failure`. `entity` / `concept` /
		// `retry` are recorded for the case where something outside that
		// per-task catch throws — nothing in the current flow does.
		const client: LLMClient = {
			createMessage: async params => {
				const prompt = JSON.stringify(params.messages);
				if (prompt.includes('Create a summary page')) throw new Error('500 provider error');
				if (prompt.includes('Decide which kind it is')) return 'entity';
				if (prompt.includes('Analyze the following source file')) return ANALYSIS_RESPONSE;
				return '{"entities":[],"concepts":[]}';
			},
		};
		const h = createWikiEngineHarness({
			files: { [SOURCE_NOTE_PATH]: '# ACT\n\nSteven Hayes founded ACT. Body text.' },
			llmClient: client,
		});

		await expect(h.engine.ingestSource(sourceFile())).rejects.toThrow('500');

		const report = h.reports.at(-1);
		expect(report?.success).toBe(false);
		expect(report?.failedStage).toBe('summary');
	});

	it('records no stage when the run succeeds', async () => {
		const h = createWikiEngineHarness({
			files: { [SOURCE_NOTE_PATH]: '# ACT\n\nBody text.' },
			llmResponses: [ANALYSIS_RESPONSE, SUMMARY_RESPONSE],
		});

		await h.engine.ingestSource(sourceFile());

		expect(h.reports.at(-1)?.success).toBe(true);
		expect(h.reports.at(-1)?.failedStage).toBeUndefined();
	});

	it('leaves a cancelled run without a stage, because nothing failed', async () => {
		let h: ReturnType<typeof createWikiEngineHarness> | null = null;
		h = createWikiEngineHarness({
			files: { [SOURCE_NOTE_PATH]: '# ACT\n\nBody text.' },
			llmResponses: [ANALYSIS_RESPONSE, SUMMARY_RESPONSE],
			beforeLLMCall: () => {
				if (h && summaryPageWritten(h.files)) h.engine.cancelIngestion();
			},
		});

		await h.engine.ingestSource(sourceFile());

		const report = h.reports.at(-1);
		expect(report?.cancelled).toBe(true);
		expect(report?.failedStage).toBeUndefined();
	});
});
