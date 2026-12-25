// Issue #668 — the settings tab bar.
//
// `LLMWikiSettingTab.display()` renders nine section modules into one column.
// This module gives that call site a grouping layer: three tabs, three panels,
// all rendered on every rebuild and only two of them hidden.
//
// Why eager rendering and not lazy: `registerStatusRefresh` is called by
// `renderStatusSection`, and `display()` clears the registered repaint at its
// top. If a panel were built on first reveal, the readiness row would not exist
// until the user opened that tab, and `markLLMConfigStale()` would have nothing
// to call. The row would go stale without an error anywhere.
//
// Why the active tab and the scroll offsets live on the tab object rather than
// in the DOM: `display()` is re-invoked from 28 call sites — every toggle that
// reveals a dependent field rebuilds the whole tab — so anything held only in
// nodes is destroyed by the next checkbox.

/** The three groups, in the order the bar shows them. */
export const SETTINGS_TAB_KEYS = ['llm', 'wiki', 'advanced'] as const;

export type SettingsTabKey = (typeof SETTINGS_TAB_KEYS)[number];

/** Marks a panel that exists but is not the active one. */
export const SETTINGS_PANEL_HIDDEN_CLASS = 'llm-wiki-settings-panel--hidden';

/** One tab's button and the panel it reveals. */
export interface SettingsTabEntry {
	key: SettingsTabKey;
	button: HTMLButtonElement;
	panel: HTMLElement;
}

/** Built tabs plus the bar they sit in, so the caller can append to that row. */
export interface SettingsTabsResult {
	entries: SettingsTabEntry[];
	bar: HTMLElement;
}

const TAB_ID_PREFIX = 'llm-wiki-settings-tab-';
const PANEL_ID_PREFIX = 'llm-wiki-settings-panel-';

/**
 * Build the tab bar and its three panels, and apply the initial visibility.
 *
 * The bar and the panels take different parents: the bar belongs in the sticky
 * header (so it stays reachable while a panel scrolls) and the panels belong in
 * the scrolling container. Returns the entries in `SETTINGS_TAB_KEYS` order.
 *
 * No click wiring here: selecting a tab also moves the scroll offset, and that
 * state belongs to the tab object, so the caller binds clicks.
 */
export function createSettingsTabs(
	barParentEl: HTMLElement,
	panelParentEl: HTMLElement,
	labels: Record<SettingsTabKey, string>,
	active: SettingsTabKey,
): SettingsTabsResult {
	const bar = barParentEl.createDiv({ cls: 'llm-wiki-settings-tabs' });
	bar.setAttribute('role', 'tablist');

	const entries = SETTINGS_TAB_KEYS.map((key): SettingsTabEntry => {
		const button = bar.createEl('button', {
			cls: 'llm-wiki-settings-tab',
			text: labels[key],
			attr: {
				type: 'button',
				role: 'tab',
				id: `${TAB_ID_PREFIX}${key}`,
				'aria-controls': `${PANEL_ID_PREFIX}${key}`,
			},
		});
		const panel = panelParentEl.createDiv({ cls: 'llm-wiki-settings-panel' });
		panel.setAttribute('role', 'tabpanel');
		panel.setAttribute('aria-labelledby', `${TAB_ID_PREFIX}${key}`);
		panel.id = `${PANEL_ID_PREFIX}${key}`;
		panel.dataset.tab = key;
		return { key, button, panel };
	});

	applyActiveSettingsTab(entries, active);
	return { entries, bar };
}

/**
 * Show one panel, hide the rest, and sync the buttons. Idempotent, so the
 * caller can apply it once at build time and again on every click.
 */
export function applyActiveSettingsTab(
	entries: readonly SettingsTabEntry[],
	active: SettingsTabKey,
): void {
	for (const entry of entries) {
		const selected = entry.key === active;
		entry.panel.classList.toggle(SETTINGS_PANEL_HIDDEN_CLASS, !selected);
		entry.button.setAttribute('aria-selected', selected ? 'true' : 'false');
		entry.button.setAttribute('tabindex', selected ? '0' : '-1');
		// Obsidian styles the active item through `.is-active` on several built-in
		// controls; mirroring it keeps the bar consistent with the platform.
		entry.button.classList.toggle('is-active', selected);
	}
}

/**
 * WAI-ARIA tablist keyboard support: ArrowRight/ArrowLeft wrap around, and
 * Home/End jump to the first/last tab, moving both selection and focus.
 */
export function wireSettingsTabKeyboard(
	entries: readonly SettingsTabEntry[],
	onSelect: (key: SettingsTabKey) => void,
): void {
	const last = entries.length - 1;
	entries.forEach((entry, index) => {
		entry.button.addEventListener('keydown', (evt: KeyboardEvent) => {
			let nextIndex = -1;
			if (evt.key === 'ArrowRight') nextIndex = index === last ? 0 : index + 1;
			else if (evt.key === 'ArrowLeft') nextIndex = index === 0 ? last : index - 1;
			else if (evt.key === 'Home') nextIndex = 0;
			else if (evt.key === 'End') nextIndex = last;
			if (nextIndex < 0) return;
			evt.preventDefault();
			const target = entries[nextIndex];
			onSelect(target.key);
			target.button.focus();
		});
	});
}
