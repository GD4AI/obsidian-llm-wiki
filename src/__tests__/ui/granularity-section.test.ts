// Issue #168 — the granularity group's two shapes.
//
// The scope selector decides how many dropdowns appear under it, and the custom
// limit rows appear only when a `custom` granularity is in force. Both are
// visibility decisions, so they are asserted on what the renderer produced — the
// row names and each row's own `display` — not on internals.

import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../../types';
import type { LLMWikiSettings } from '../../types/settings';
import { renderGranularitySection } from '../../ui/settings-sections/granularity-section';
import type { LLMWikiSettingTab } from '../../ui/settings';

type MockClassList = {
	toggle: (cls: string, force?: boolean) => boolean;
	contains: (cls: string) => boolean;
};

const { rows, dropdowns, changes } = vi.hoisted(() => ({
	rows: [] as Array<{ name: string; el: { classList: MockClassList } }>,
	dropdowns: [] as string[],
	/** One entry per `onChange` registration, in render order. */
	changes: [] as Array<(value: string) => void>,
}));

vi.mock('obsidian', () => {
	class DropdownMock {
		addOption(): this { return this; }
		setValue(value: string): this { dropdowns.push(value); return this; }
		onChange(callback: (value: string) => void): this { changes.push(callback); return this; }
	}
	class SettingMock {
		private readonly classes = new Set<string>();
		settingEl = {
			classList: {
				toggle: (cls: string, force?: boolean) => {
					const shouldAdd = force ?? !this.classes.has(cls);
					if (shouldAdd) this.classes.add(cls);
					else this.classes.delete(cls);
					return shouldAdd;
				},
				contains: (cls: string) => this.classes.has(cls),
			},
		};
		constructor(_containerEl: HTMLElement) { rows.push({ name: '', el: this.settingEl }); }
		private get row() { return rows[rows.length - 1]; }
		setName(value: string): this { this.row.name = value; return this; }
		setDesc(): this { return this; }
		setHeading(): this { return this; }
		addDropdown(callback: (control: DropdownMock) => void): this {
			callback(new DropdownMock());
			return this;
		}
		addText(): this { return this; }
	}
	return { Setting: SettingMock, Notice: class { constructor() {} } };
});

const EN: Record<string, string> = {
	granularityScopeName: 'Granularity Scope',
	granularitySingleName: 'Single-file granularity',
	granularityBatchName: 'Folder and multi-file granularity',
	extractionGranularityName: 'Extraction Granularity',
	extractionGranularityFine: 'Fine',
	extractionGranularityStandard: 'Standard',
	extractionGranularityCoarse: 'Coarse',
	extractionGranularityMinimal: 'Minimal',
	extractionGranularityCustom: 'Custom',
	customEntityLimitName: 'Custom entity limit',
	customConceptLimitName: 'Custom concept limit',
};

function render(over: Partial<LLMWikiSettings>) {
	rows.length = 0;
	dropdowns.length = 0;
	changes.length = 0;
	let displayCalls = 0;
	const tab = {
		tempSettings: { ...DEFAULT_SETTINGS, ...over } as LLMWikiSettings,
		getText: (key: string) => EN[key] ?? key,
		display: () => { displayCalls += 1; },
	} as unknown as LLMWikiSettingTab;
	renderGranularitySection(tab, {} as HTMLElement);
	return {
		names: rows.map(r => r.name),
		hidden: rows.filter(r => r.el.classList.contains('llm-wiki-setting-hidden')).map(r => r.name),
		dropdowns: [...dropdowns],
		changes: [...changes],
		tab,
		displayCalls: () => displayCalls,
	};
}

describe('#168 — one dropdown by default, two when the scope says so', () => {
	it('shows the scope row, then the single granularity row', () => {
		expect(render({}).names).toEqual([
			'Granularity Scope',
			'Extraction Granularity',
			'Custom entity limit',
			'Custom concept limit',
		]);
	});

	it('shows one row per mode when the scope is per-mode', () => {
		expect(render({ granularityScope: 'per-mode' }).names).toEqual([
			'Granularity Scope',
			'Single-file granularity',
			'Folder and multi-file granularity',
			'Custom entity limit',
			'Custom concept limit',
		]);
	});

	it('keeps the uniform row out of the per-mode panel', () => {
		// A third dropdown would offer a value no run reads while the user is in
		// per-mode — the confusion the scope row exists to remove.
		expect(render({ granularityScope: 'per-mode' }).names).not.toContain('Extraction Granularity');
	});

	it('reads each row from the field its ingest path reads', () => {
		// Dropdown values in render order: the selector, then one per row.
		expect(
			render({ granularityScope: 'per-mode', singleFileGranularity: 'fine', batchGranularity: 'minimal' })
				.dropdowns,
		).toEqual(['per-mode', 'fine', 'minimal']);
	});

	it('hides the custom limits unless a visible row is custom', () => {
		expect(render({ extractionGranularity: 'standard' }).hidden).toEqual([
			'Custom entity limit',
			'Custom concept limit',
		]);
		expect(render({ extractionGranularity: 'custom' }).hidden).toEqual([]);
	});

	it('shows the custom limits when only the batch mode is custom', () => {
		// The shared pair serves both modes, so one `custom` in force is enough.
		const shown = render({ granularityScope: 'per-mode', batchGranularity: 'custom' });

		expect(shown.hidden).toEqual([]);
	});

	it('rebuilds the panel through display() when the scope changes', () => {
		// `display()` is the one renderer. Toggling rows by hand is how a panel ends
		// up showing two granularity dropdowns with one of them inert.
		const shown = render({});
		const scopeOnChange = shown.changes[0];

		scopeOnChange('per-mode');

		expect(shown.tab.tempSettings.granularityScope).toBe('per-mode');
		expect(shown.displayCalls()).toBe(1);
	});

	it('writes each row to its own field', () => {
		const shown = render({ granularityScope: 'per-mode' });
		const [, singleOnChange, batchOnChange] = shown.changes;

		singleOnChange('fine');
		batchOnChange('minimal');

		expect(shown.tab.tempSettings.singleFileGranularity).toBe('fine');
		expect(shown.tab.tempSettings.batchGranularity).toBe('minimal');
		// The uniform field is untouched: switching back must keep the old choice.
		expect(shown.tab.tempSettings.extractionGranularity).toBe('standard');
	});

	it('keeps custom limits visible in per-mode when changing one mode while the other is still custom (#1157)', () => {
		const shown = render({
			granularityScope: 'per-mode',
			singleFileGranularity: 'custom',
			batchGranularity: 'standard',
		});
		const [, , batchOnChange] = shown.changes;

		batchOnChange('coarse');

		const customRows = rows.filter(
			r => r.name === 'Custom entity limit' || r.name === 'Custom concept limit',
		);
		expect(customRows.every(r => !r.el.classList.contains('llm-wiki-setting-hidden'))).toBe(true);
	});
});
