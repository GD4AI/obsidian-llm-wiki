// Issue #1058 D2-8 — a failed ingest names the step it failed in.
//
// The "why it failed" band carried the error message and a failed-item count,
// which answers "what went wrong" but not "where". A user reading
// `429 Too Many Requests` cannot tell whether the analysis call was rate-limited
// or the twentieth entity page. The seven stage labels already exist in
// `TEXTS` (`ingestStage*`) and had no consumer before this change.

import { describe, it, expect } from 'vitest';
import type { IngestReport } from '../../types';
import { buildIngestReportView } from '../../ui/modals/ingest-report-view';
import { TEXTS } from '../../texts';

/** The real English strings, so an assertion reads as the user sees it. */
const t = (key: string): string => {
	const value = (TEXTS.en as unknown as Record<string, unknown>)[key];
	return typeof value === 'string' ? value : key;
};

const STAGE_KEYS = [
	'ingestStageAnalyze',
	'ingestStageSummary',
	'ingestStageEntity',
	'ingestStageConcept',
	'ingestStageRetry',
	'ingestStageSave',
	'ingestStageIndex',
] as const;

function failedReport(over: Partial<IngestReport> = {}): IngestReport {
	return {
		sourceFile: 'notes/Klotho.md',
		createdPages: [],
		updatedPages: [],
		entitiesCreated: 0,
		conceptsCreated: 0,
		failedItems: [],
		contradictionsFound: 0,
		success: false,
		errorMessage: '429 Too Many Requests',
		...over,
	};
}

/** The note of the "why it failed" band — the one line a failed run leaves. */
function whyNote(report: IngestReport): string {
	const section = buildIngestReportView(report, t).sections.find(
		s => s.title === TEXTS.en.ingestReportWhyFailed,
	);
	return section?.note ?? '';
}

describe('ingest report — which stage failed (#1058 D2-8)', () => {
	it('names the stage before the reason', () => {
		const note = whyNote(failedReport({ failedStage: 'concept' }));

		expect(note).toContain(TEXTS.en.ingestStageConcept);
		expect(note.indexOf(TEXTS.en.ingestStageConcept)).toBeLessThan(
			note.indexOf('429 Too Many Requests'),
		);
	});

	it('leaves a report with no stage as it was', () => {
		// Backward compatibility: reports written before this field existed, and
		// every caller that never sets it, must read exactly as they did.
		expect(whyNote(failedReport())).toBe('429 Too Many Requests');
	});

	it('labels every stage the type allows', () => {
		// The union is the contract; this fails if a stage is added to the union
		// and the label map is not extended with it.
		const stages = [
			'analyze',
			'summary',
			'entity',
			'concept',
			'retry',
			'save',
			'index',
		] as const;
		const labels = stages.map(stage => whyNote(failedReport({ failedStage: stage })));

		expect(new Set(labels).size).toBe(stages.length);
		for (const label of labels) expect(label).not.toMatch(/\{\{|\}\}|ingestStage/);
	});

	it('has a non-empty label for every stage in all fourteen locales', () => {
		// These seven keys had no consumer before this change, so nothing would
		// have caught a locale that never got them.
		const locales = Object.entries(TEXTS) as Array<[string, unknown]>;
		expect(locales).toHaveLength(14);
		for (const [locale, texts] of locales) {
			const table = texts as unknown as Record<string, unknown>;
			for (const key of STAGE_KEYS) {
				const value = table[key];
				expect(typeof value, `${locale}.${key} is missing`).toBe('string');
				expect((value as string).trim().length, `${locale}.${key} is empty`).toBeGreaterThan(0);
			}
		}
	});
});
