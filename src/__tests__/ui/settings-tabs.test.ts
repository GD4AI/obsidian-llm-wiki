// Issue #668 — nine settings sections, three tabs.
//
// The tests below are written against behaviour, not against the shape of the
// implementation: every section renderer is mocked to drop a named marker into
// whatever container it receives, so "which panel did this section land in"
// and "in what order" are observable without asserting on Obsidian's Setting
// DOM.
//
// Three properties are load-bearing and each has its own case, because each
// one fails silently and looks fine:
//
//   1. All three panels render on every `display()` call. Lazy rendering would
//      leave `statusRefresh` unset whenever the Model tab had not been opened,
//      and the readiness row would then never repaint (#will not throw, will
//      just go stale).
//   2. The active tab survives a rebuild. `display()` is re-invoked from 28
//      call sites — every toggle that reveals a dependent field — so a tab
//      held only in the DOM is lost on the first checkbox a user ticks.
//   3. Each tab keeps its own scroll offset. One shared offset restores a
//      deep offset onto a short tab and the user lands at its bottom.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { installObsidianDomHelpers } from '../__support__/dom-helpers';
import { DEFAULT_SETTINGS } from '../../types';
import { LLMWikiSettingTab } from '../../ui/settings';

const h = vi.hoisted(() => ({ calls: [] as string[] }));

vi.mock('../../ui/settings-sections/language-section', () => ({
	renderLanguageSection: (_tab: unknown, container: HTMLElement) => {
		marker(container, 'language');
	},
	renderInterfaceLanguageRow: (_tab: unknown, container: HTMLElement) => {
		marker(container, 'interface-language');
	},
}));
vi.mock('../../ui/settings-sections/status-section', () => ({
	renderStatusSection: (_tab: unknown, container: HTMLElement) => {
		marker(container, 'status');
	},
}));
vi.mock('../../ui/settings-sections/provider-section', () => ({
	renderProviderSection: (_tab: unknown, container: HTMLElement) => {
		marker(container, 'provider');
	},
}));
vi.mock('../../ui/settings-sections/model-section', () => ({
	renderModelSection: (_tab: unknown, container: HTMLElement) => {
		marker(container, 'model');
	},
}));
vi.mock('../../ui/settings-sections/advanced-section', () => ({
	renderAdvancedSection: (_tab: unknown, container: HTMLElement) => {
		marker(container, 'advanced');
	},
}));
vi.mock('../../ui/settings-sections/test-connection-section', () => ({
	renderTestConnectionSection: (_tab: unknown, container: HTMLElement) => {
		marker(container, 'test-connection');
	},
}));
vi.mock('../../ui/settings-sections/wiki-config-section', () => ({
	renderWikiConfigSection: (_tab: unknown, container: HTMLElement) => {
		marker(container, 'wiki-config');
	},
}));
vi.mock('../../ui/settings-sections/auto-maintain-section', () => ({
	renderAutoMaintainSection: (_tab: unknown, container: HTMLElement) => {
		marker(container, 'auto-maintain');
	},
}));
vi.mock('../../ui/settings-sections/advanced-settings-section', () => ({
	renderAdvancedSettingsSection: (_tab: unknown, container: HTMLElement) => {
		marker(container, 'advanced-settings');
	},
}));

import { SETTINGS_PANEL_HIDDEN_CLASS, SETTINGS_TAB_KEYS } from '../../ui/settings-sections/settings-tabs';

function marker(container: HTMLElement, name: string): void {
	const el = container.ownerDocument.createElement('div');
	el.className = `marker marker-${name}`;
	el.textContent = name;
	container.appendChild(el);
	h.calls.push(name);
}

function createTab(overrides: Partial<typeof DEFAULT_SETTINGS> = {}): LLMWikiSettingTab {
	const dom = new JSDOM('<!DOCTYPE html><div></div>');
	installObsidianDomHelpers(
		{ HTMLElement: dom.window.HTMLElement, Document: dom.window.Document },
		dom.window.document,
	);
	// The `obsidian` mock's PluginSettingTab base class builds its container from
	// `activeDocument`, which the global setup aliases to `document` — undefined
	// under the node environment this file runs in.
	(globalThis as Record<string, unknown>).activeDocument = dom.window.document;
	const settings = { ...DEFAULT_SETTINGS, ...overrides };
	// Construct for real: the tab's own state (active tab, per-tab offsets) is
	// set by field initializers, and `Object.create` would skip them.
	const tab = new LLMWikiSettingTab(
		{} as ConstructorParameters<typeof LLMWikiSettingTab>[0],
		// The hero renders the plugin name from the manifest, so the double must
		// carry one — the real plugin always does.
		{ settings, manifest: { name: 'Karpathy LLM Wiki' }, ribbonEntries: [] } as unknown as ConstructorParameters<
			typeof LLMWikiSettingTab
		>[1],
	);
	tab.tempSettings = settings;
	tab.containerEl = dom.window.document.createElement('div');
	// The Save action in the tab row calls both; the double records the order.
	tab.commitTempSettings = vi.fn(() => true);
	(tab.plugin as unknown as { saveSettings: () => Promise<void> }).saveSettings = vi.fn(
		async () => undefined,
	);
	// jsdom has no layout, so `scrollTop` needs a backing store that behaves
	// like a browser's: writes land, reads return what was written.
	let offset = 0;
	Object.defineProperty(tab.containerEl, 'scrollTop', {
		get: () => offset,
		set: (value: number) => {
			offset = Math.max(0, value);
		},
	});
	tab.containerEl.empty = () => {
		tab.containerEl.replaceChildren();
		offset = 0;
	};
	return tab;
}

function panels(tab: LLMWikiSettingTab): HTMLElement[] {
	return Array.from(tab.containerEl.querySelectorAll<HTMLElement>('[role="tabpanel"]'));
}

function panelFor(tab: LLMWikiSettingTab, key: string): HTMLElement {
	const found = panels(tab).find((p) => p.dataset.tab === key);
	if (!found) throw new Error(`no panel for tab ${key}`);
	return found;
}

function tabs(tab: LLMWikiSettingTab): HTMLElement[] {
	return Array.from(tab.containerEl.querySelectorAll<HTMLElement>('[role="tab"]'));
}

function tabButton(tab: LLMWikiSettingTab, index: number): HTMLElement {
	const button = tabs(tab)[index];
	if (!button) throw new Error(`no tab button at index ${index}`);
	return button;
}

function visibleTabs(tab: LLMWikiSettingTab): string[] {
	return panels(tab)
		.filter((p) => !p.classList.contains(SETTINGS_PANEL_HIDDEN_CLASS))
		.map((p) => p.dataset.tab ?? '?');
}

function markersIn(panel: HTMLElement): string[] {
	return Array.from(panel.querySelectorAll<HTMLElement>('.marker')).map((m) => m.textContent ?? '');
}

beforeEach(() => {
	h.calls.length = 0;
});

describe('#668 — three tabs over the nine sections', () => {
	it('renders one tablist with three tabs and one panel each', () => {
		const tab = createTab();

		tab.display();

		expect(tab.containerEl.querySelectorAll('[role="tablist"]')).toHaveLength(1);
		expect(tabs(tab).map((t) => t.textContent)).toEqual(['LLM Settings', 'Wiki Settings', 'Advanced settings']);
		expect(panels(tab).map((p) => p.dataset.tab)).toEqual([...SETTINGS_TAB_KEYS]);
	});

	it('puts every section in the panel the proposal names, and no section twice', () => {
		const tab = createTab();

		tab.display();

		expect(markersIn(panelFor(tab, 'llm'))).toEqual([
			'status',
			'provider',
			'model',
			'advanced',
			'test-connection',
		]);
		expect(markersIn(panelFor(tab, 'wiki'))).toEqual(['language', 'wiki-config', 'auto-maintain']);
		expect(markersIn(panelFor(tab, 'advanced'))).toEqual(['advanced-settings']);
		// The interface-language row is rendered from the hero (#668), so it is in the
		// call list but in no panel.
		expect(h.calls.slice().sort()).toEqual(
			[
				'advanced',
				'advanced-settings',
				'auto-maintain',
				'interface-language',
				'language',
				'model',
				'provider',
				'status',
				'test-connection',
				'wiki-config',
			].sort(),
		);
	});

	it('keeps the two ordering promises the display() comment makes', () => {
		const tab = createTab();

		tab.display();

		const model = markersIn(panelFor(tab, 'llm'));
		expect(model.indexOf('status'), 'Status must precede LLM Provider').toBeLessThan(
			model.indexOf('provider'),
		);
		expect(model.indexOf('test-connection'), 'Test Connection must follow the Advanced block').toBe(
			model.indexOf('advanced') + 1,
		);
	});

	it('renders all three panels eagerly, so Status exists whichever tab is open', () => {
		const tab = createTab();

		tab.display();
		tabButton(tab, 2).click();
		h.calls.length = 0;
		tab.display();

		expect(visibleTabs(tab)).toEqual(['advanced']);
		expect(h.calls, 'Status was skipped because its tab was hidden').toContain('status');
		expect(markersIn(panelFor(tab, 'llm'))).toContain('status');
	});

	it('shows exactly one panel at a time and marks its tab selected', () => {
		const tab = createTab();

		tab.display();

		expect(visibleTabs(tab)).toEqual(['llm']);
		expect(tabs(tab).map((t) => t.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false']);

		tabButton(tab, 1).click();

		expect(visibleTabs(tab)).toEqual(['wiki']);
		expect(tabs(tab).map((t) => t.getAttribute('aria-selected'))).toEqual(['false', 'true', 'false']);
	});

	it('renders the interface language in the hero card, not in a tab panel', () => {
		const tab = createTab();

		tab.display();

		const hero = tab.containerEl.querySelector('.llm-wiki-settings-hero')!;
		const slot = hero.querySelector('.llm-wiki-settings-hero-global')!;
		expect(markersIn(slot as HTMLElement)).toEqual(['interface-language']);
		expect(visibleTabs(tab), 'the language row must not take a panel').toEqual(['llm']);
	});

	it('puts the single Save action in the tab row, after the last tab', () => {
		const tab = createTab();

		tab.display();

		const bar = tab.containerEl.querySelector('[role="tablist"]')!;
		const save = bar.querySelector('.llm-wiki-settings-tabbar-save');
		expect(save, 'no Save action in the tab row').not.toBeNull();
		expect(save?.textContent).toBe('Save Settings');
		expect(bar.lastElementChild).toBe(save);
	});

	it('saves only after the pending edits are committed', async () => {
		const tab = createTab();
		tab.display();
		const save = tab.containerEl.querySelector<HTMLButtonElement>(
			'.llm-wiki-settings-tabbar-save',
		)!;

		save.click();
		await Promise.resolve();

		expect(tab.commitTempSettings).toHaveBeenCalledTimes(1);
		expect(
			(tab.plugin as unknown as { saveSettings: () => Promise<void> }).saveSettings,
		).toHaveBeenCalledTimes(1);
	});

	it('skips saving when the commit fails, so a typed key survives for retry', async () => {
		const tab = createTab();
		tab.commitTempSettings = vi.fn(() => false);
		tab.display();
		const save = tab.containerEl.querySelector<HTMLButtonElement>(
			'.llm-wiki-settings-tabbar-save',
		)!;

		save.click();
		await Promise.resolve();

		expect(
			(tab.plugin as unknown as { saveSettings: () => Promise<void> }).saveSettings,
			'a failed flush must not save, or the typed key is lost',
		).not.toHaveBeenCalled();
	});

	it('keeps the active tab across the rebuilds the 28 call sites trigger', () => {
		const tab = createTab();
		tab.display();
		tabButton(tab, 1).click();

		tab.display();

		expect(visibleTabs(tab)).toEqual(['wiki']);
		expect(tabButton(tab, 1).getAttribute('aria-selected')).toBe('true');
	});

	it('remembers each tab own scroll offset instead of one shared offset', () => {
		const tab = createTab();
		tab.display();
		tab.containerEl.scrollTop = 640;

		tabButton(tab, 1).click();
		expect(tab.containerEl.scrollTop, 'General was opened at the Model offset').toBe(0);

		tab.containerEl.scrollTop = 200;
		tabButton(tab, 0).click();
		expect(tab.containerEl.scrollTop, 'Model did not get its own offset back').toBe(640);

		tabButton(tab, 1).click();
		expect(tab.containerEl.scrollTop).toBe(200);
	});

	it('labels the tabs in the interface language, not in English', () => {
		const tab = createTab({ language: 'zh' });

		tab.display();

		expect(tabs(tab).map((t) => t.textContent)).toEqual(['LLM 设置', 'Wiki 设置', '高级设置']);
	});

	it('points each tab at its panel for screen readers', () => {
		const tab = createTab();

		tab.display();

		for (const [index, button] of tabs(tab).entries()) {
			const controls = button.getAttribute('aria-controls');
			expect(controls, `tab ${index} does not name its panel`).toBeTruthy();
			expect(panels(tab)[index].id).toBe(controls);
			expect(panels(tab)[index].getAttribute('aria-labelledby')).toBe(button.id);
		}
	});

	it('uses WAI-ARIA roving tabindex and Arrow/Home/End keys on the tab bar (#1159)', () => {
		const tab = createTab();
		tab.containerEl.ownerDocument.body.appendChild(tab.containerEl);
		try {
			tab.display();

			const buttons = tabs(tab);
			expect(buttons.map((b) => b.getAttribute('tabindex'))).toEqual(['0', '-1', '-1']);

			const fireKey = (el: HTMLElement, key: string): void => {
				const win = el.ownerDocument.defaultView!;
				el.dispatchEvent(new win.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
			};

			buttons[0].focus();
			fireKey(buttons[0], 'ArrowRight');
			expect(visibleTabs(tab)).toEqual(['wiki']);
			expect(tabs(tab).map((b) => b.getAttribute('tabindex'))).toEqual(['-1', '0', '-1']);
			expect(tabs(tab)[1].ownerDocument.activeElement).toBe(tabs(tab)[1]);

			fireKey(buttons[1], 'End');
			expect(visibleTabs(tab)).toEqual(['advanced']);
			expect(tabs(tab).map((b) => b.getAttribute('tabindex'))).toEqual(['-1', '-1', '0']);
			expect(tabs(tab)[2].ownerDocument.activeElement).toBe(tabs(tab)[2]);

			fireKey(buttons[2], 'ArrowRight');
			expect(visibleTabs(tab)).toEqual(['llm']);
			expect(tabs(tab).map((b) => b.getAttribute('tabindex'))).toEqual(['0', '-1', '-1']);

			fireKey(buttons[0], 'ArrowLeft');
			expect(visibleTabs(tab)).toEqual(['advanced']);
			expect(tabs(tab).map((b) => b.getAttribute('tabindex'))).toEqual(['-1', '-1', '0']);

			fireKey(buttons[2], 'Home');
			expect(visibleTabs(tab)).toEqual(['llm']);
			expect(tabs(tab).map((b) => b.getAttribute('tabindex'))).toEqual(['0', '-1', '-1']);
		} finally {
			tab.containerEl.remove();
		}
	});

	it('marks the tab-bar Save button dirty on unsaved changes and clears after save (#1232)', async () => {
		const tab = createTab();
		tab.tempSettings = { ...tab.plugin.settings };
		tab.commitTempSettings = () => {
			tab.plugin.settings = { ...tab.tempSettings };
			return true;
		};
		tab.display();
		const saveBtn = tab.containerEl.querySelector<HTMLButtonElement>('.llm-wiki-settings-tabbar-save');
		expect(saveBtn).not.toBeNull();
		expect(saveBtn?.textContent).toBe('Save Settings');
		expect(saveBtn?.classList.contains('is-dirty')).toBe(false);
		expect(saveBtn?.getAttribute('data-dirty')).toBe('false');

		// Simulate an in-panel edit that mutates tempSettings and bubbles `input`.
		tab.tempSettings.wikiFolder = 'notes-wiki';
		tab.containerEl.dispatchEvent(new tab.containerEl.ownerDocument.defaultView!.Event('input', { bubbles: true }));
		await Promise.resolve();
		expect(saveBtn?.classList.contains('is-dirty')).toBe(true);
		expect(saveBtn?.getAttribute('data-dirty')).toBe('true');

		// Clicking Save commits tempSettings and clears the dirty indicator.
		saveBtn?.click();
		await new Promise((r) => setTimeout(r, 0));
		expect(saveBtn?.classList.contains('is-dirty')).toBe(false);
		expect(saveBtn?.getAttribute('data-dirty')).toBe('false');
	});

	it('does not flag or overwrite runtime-owned fields mutated on plugin.settings (#1263)', async () => {
		const tab = createTab();
		const realCommit = LLMWikiSettingTab.prototype.commitTempSettings.bind(tab);
		tab.commitTempSettings = realCommit;
		tab.tempSettings = { ...tab.plugin.settings };
		// Mutate runtime-owned fields directly on plugin.settings after construction.
		tab.plugin.settings.customQueryInstructions = 'Answer in bullets.';
		tab.plugin.settings.queryHistory = [{ role: 'user', content: 'hi' }] as typeof tab.plugin.settings.queryHistory;
		tab.plugin.settings.lastPeriodicLintAt = 123456;
		tab.plugin.settings.scheduledDeferredPaths = ['sources/a.md'];

		tab.display();
		const saveBtn = tab.containerEl.querySelector<HTMLButtonElement>('.llm-wiki-settings-tabbar-save');
		expect(saveBtn?.classList.contains('is-dirty')).toBe(false);
		expect(saveBtn?.getAttribute('data-dirty')).toBe('false');

		// A real user edit still triggers dirty state, and saving preserves runtime-owned fields.
		tab.tempSettings.wikiFolder = 'custom-wiki';
		tab.containerEl.dispatchEvent(new tab.containerEl.ownerDocument.defaultView!.Event('input', { bubbles: true }));
		await Promise.resolve();
		expect(saveBtn?.classList.contains('is-dirty')).toBe(true);

		saveBtn?.click();
		await new Promise((r) => setTimeout(r, 0));
		expect(saveBtn?.classList.contains('is-dirty')).toBe(false);
		expect(tab.plugin.settings.wikiFolder).toBe('custom-wiki');
		expect(tab.plugin.settings.customQueryInstructions).toBe('Answer in bullets.');
		expect(tab.plugin.settings.queryHistory).toEqual([{ role: 'user', content: 'hi' }]);
		expect(tab.plugin.settings.lastPeriodicLintAt).toBe(123456);
		expect(tab.plugin.settings.scheduledDeferredPaths).toEqual(['sources/a.md']);
	});
});
