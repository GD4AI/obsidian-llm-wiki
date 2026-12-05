// Issue #168 — which granularity a run uses.
//
// The setting was promised as two dropdowns (`singleFileGranularity` +
// `batchGranularity`) and never shipped. A scope selector is what landed: the
// default keeps one dropdown and one behaviour, and only a user who asks for it
// sees two. These cases pin the resolution rules, because four readers depend on
// them and a folder priced at single-file depth is invisible in a report.

import { describe, it, expect } from 'vitest';
import { DEFAULT_SETTINGS } from '../../types';
import type { LLMWikiSettings } from '../../types/settings';
import { resolveGranularity, ingestModeOf } from '../../core/granularity';
import { getGranularityInstruction, getGranularityFixLimits } from '../../wiki/system-prompts';

const settings = (over: Partial<LLMWikiSettings> = {}): LLMWikiSettings =>
	({ ...DEFAULT_SETTINGS, ...over } as LLMWikiSettings);

describe('#168 — the granularity scope decides which field is read', () => {
	it('reads the single granularity under the default scope', () => {
		// The upgrade path: an existing vault that never chose a scope must behave
		// exactly as it did, for both ingest modes.
		const s = settings({ extractionGranularity: 'coarse' });

		expect(resolveGranularity(s, 'single')).toBe('coarse');
		expect(resolveGranularity(s, 'batch')).toBe('coarse');
	});

	it('reads one field per mode under per-mode', () => {
		const s = settings({
			granularityScope: 'per-mode',
			extractionGranularity: 'coarse',
			singleFileGranularity: 'fine',
			batchGranularity: 'minimal',
		});

		expect(resolveGranularity(s, 'single')).toBe('fine');
		expect(resolveGranularity(s, 'batch')).toBe('minimal');
	});

	it('ignores the uniform field under per-mode', () => {
		// The uniform dropdown is not on screen then, so it is not what the user is
		// choosing — falling back to it would apply a hidden value.
		const s = settings({ granularityScope: 'per-mode', extractionGranularity: 'custom' });

		expect(resolveGranularity(s, 'single')).toBe('standard');
		expect(resolveGranularity(s, 'batch')).toBe('standard');
	});

	it('treats a settings object with no scope as uniform', () => {
		// Older data.json carries no `granularityScope`, and loadSettings' merge is
		// not the only path that builds a settings object (tests, the CLI shim).
		const legacy = { extractionGranularity: 'fine' } as unknown as LLMWikiSettings;

		expect(resolveGranularity(legacy, 'batch')).toBe('fine');
	});

	it('reads a batch context as bulk, and its absence as one file', () => {
		expect(ingestModeOf({ files: 20 })).toBe('batch');
		expect(ingestModeOf(undefined)).toBe('single');
	});
});

describe('#168 — the prompt and the fix limits read the resolved value', () => {
	it('builds the extraction instruction from the value it is handed', () => {
		const s = settings({ extractionGranularity: 'fine' });

		expect(getGranularityInstruction(s, 'minimal')).toContain('maximum 5 total items');
		expect(getGranularityInstruction(s)).toContain('Extract ALL entities');
	});

	it('keeps the custom limits working from either mode', () => {
		const s = settings({
			granularityScope: 'per-mode',
			singleFileGranularity: 'custom',
			customEntityLimit: 7,
			customConceptLimit: 9,
		});

		expect(getGranularityFixLimits(s, resolveGranularity(s, 'single'))).toEqual({
			maxEntities: 7,
			maxConcepts: 9,
		});
	});

	it('prices a lint repair as a single-file task', () => {
		// Lint fixes one page at a time, so it reads the single-file granularity.
		const s = settings({
			granularityScope: 'per-mode',
			singleFileGranularity: 'minimal',
			batchGranularity: 'fine',
		});

		expect(getGranularityFixLimits(s)).toEqual(getGranularityFixLimits(s, 'minimal'));
	});
});
