// Issue #668 — the settings hero.
//
// A card above the tabs: the plugin's name, one plain sentence about what it
// does, one hint saying where to start, one sentence saying what to do first,
// and two ways out (what is new, and one support link).
//
// Three shapes were tried before this one, and each was cut for a reason worth
// keeping:
//
//   - Sticky. Pinning the header made it a slab the panel content slid
//     underneath. A settings page is read once and then used, so a header that
//     follows the reader spends vertical space on every visit and buys nothing.
//   - A feature list. Three capabilities, each with an icon and a sentence, read
//     as a feature sheet inside a settings panel: it repeated the README in more
//     words and pushed the first real setting below the fold.
//   - A hardcoded icon list. The hint draws the ribbon's icons, and naming them
//     here would make this file a second declaration of the same three things.
//     `plugin.ribbonEntries` records what `addRibbonIcon` actually registered,
//     title included, so the hint shows the sidebar's own icons and cannot
//     advertise one that is not there.
//
// The rest is bound to things that cannot drift:
//
//   - The name comes from `manifest.json`, the same string Obsidian shows.
//   - The palette filter token is that name lowercased, and a test checks the
//     rendered hint contains it, so a rename cannot leave a stale token.
//   - The modifier comes from `Platform.isMacOS`, not from a hardcoded "Ctrl".
//   - Nothing names a version. "What's new" opens `releases/latest` and GitHub
//     resolves the number, so a release cannot leave a stale number here.
//   - The support destination is one constant, bound to `manifest.json`'s
//     `fundingUrl` by test.
//
// Nothing in this module reads the vault, the network, or a timer.
import { Platform, setIcon } from 'obsidian';
import { HERO_SUPPORT_URL, HERO_WHATS_NEW_URL } from '../../constants';
import type { TEXTS } from '../../texts';

/** A ribbon entry as the plugin recorded it at registration time. */
export interface RibbonEntry {
	icon: string;
	title: string;
}

/** The slice of the settings tab this renderer needs. */
export interface SettingsHeroHost {
	getText(key: keyof (typeof TEXTS)['en']): string;
	plugin: {
		openExternal(url: string): void;
		manifest: { name: string };
		ribbonEntries: readonly RibbonEntry[];
	};
	/** Opens the usage guide modal. Owned by the settings tab, which has the app. */
	openUsageGuide(): void;
}

/**
 * The hint's three tokens. Named rather than positional so a translator can put
 * them where their language needs them without breaking the substitution.
 */
const ICONS_TOKEN = '{{icons}}';
const FILTER_TOKEN = '{{filter}}';
const MODIFIER_TOKEN = '{{mod}}';

/** `Karpathy LLM Wiki` → `karpathy llm wiki`, the string the palette matches. */
export function paletteFilterFor(pluginName: string): string {
	return pluginName.toLowerCase();
}

/** `Cmd` on macOS, `Ctrl` everywhere else. */
export function commandModifier(): string {
	return Platform?.isMacOS === true ? 'Cmd' : 'Ctrl';
}

/**
 * Short names for the ribbon icons, in registration order. Paired with
 * `ribbonEntries` by index, and a test checks the two lists have the same
 * length — a fourth ribbon icon fails that test rather than silently arriving
 * without a name.
 */
const RIBBON_SHORT_NAME_KEYS = ['heroIconIngest', 'heroIconQuery', 'heroIconGraph'] as const;

/** Draw one ribbon icon inline, followed by its short name. */
function renderInlineIcon(
	parentEl: HTMLElement,
	entry: RibbonEntry,
	shortName: string | undefined,
): void {
	const wrap = parentEl.createSpan({ cls: 'llm-wiki-settings-hero-icon' });
	wrap.dataset.icon = entry.icon;
	// The visible name replaces a tooltip: what the icon means should not need a
	// hover to discover.
	const glyph = wrap.createSpan({ cls: 'llm-wiki-settings-hero-icon-glyph' });
	setIcon(glyph, entry.icon);
	if (shortName !== undefined) {
		wrap.createSpan({ cls: 'llm-wiki-settings-hero-icon-name', text: shortName });
	}
}

/**
 * Render a sentence carrying tokens: the ribbon icons, the palette filter in
 * `<code>`, and the modifier key in `<kbd>` so both are recognisable at a glance.
 */
function renderHint(
	parentEl: HTMLElement,
	template: string,
	icons: readonly RibbonEntry[],
	shortNames: readonly string[],
	filter: string,
	modifier: string,
): void {
	const parts = template.split(/(\{\{icons\}\}|\{\{filter\}\}|\{\{mod\}\})/);
	for (const part of parts) {
		if (part === ICONS_TOKEN) {
			for (const [index, entry] of icons.entries()) {
				renderInlineIcon(parentEl, entry, shortNames[index]);
			}
		} else if (part === FILTER_TOKEN) {
			parentEl.createEl('code', { text: filter });
		} else if (part === MODIFIER_TOKEN) {
			parentEl.createEl('kbd', { text: modifier });
		} else if (part.length > 0) {
			parentEl.createSpan({ text: part });
		}
	}
}

function renderAction(
	parentEl: HTMLElement,
	icon: string,
	label: string,
	description: string,
	url: string,
	openExternal: (url: string) => void,
): void {
	const button = parentEl.createEl('button', { cls: 'llm-wiki-settings-hero-action' });
	const iconEl = button.createSpan({ cls: 'llm-wiki-settings-hero-action-icon' });
	setIcon(iconEl, icon);
	button.createSpan({ cls: 'llm-wiki-settings-hero-action-label', text: label });
	// Keep the visible label as the accessible name (WCAG 2.5.3 Label-in-Name);
	// expose the longer explanation via aria-description + title (#1232).
	button.setAttribute('aria-description', description);
	button.setAttribute('title', description);
	button.addEventListener('click', () => {
		openExternal(url);
	});
}

/**
 * Render the hero into `parentEl`, and return the slot for global settings — the
 * caller fills it between the hint and the actions, because those rows are
 * Obsidian `Setting`s and this module does not import the settings tab.
 */
export function renderSettingsHero(tab: SettingsHeroHost, parentEl: HTMLElement): HTMLElement {
	const openExternal = (url: string): void => {
		tab.plugin.openExternal(url);
	};

	const hero = parentEl.createDiv({ cls: 'llm-wiki-settings-hero' });

	hero.createDiv({ cls: 'llm-wiki-settings-hero-name', text: tab.plugin.manifest.name });
	hero.createDiv({ cls: 'llm-wiki-settings-hero-lead', text: tab.getText('heroLead') });

	const hint = hero.createDiv({ cls: 'llm-wiki-settings-hero-hint' });
	renderHint(
		hint,
		tab.getText('heroHint'),
		tab.plugin.ribbonEntries,
		RIBBON_SHORT_NAME_KEYS.map((key) => tab.getText(key)),
		paletteFilterFor(tab.plugin.manifest.name),
		commandModifier(),
	);
	// Global settings live in the card, above the actions: the interface language
	// changes the whole panel, so it does not belong to any one tab.
	const globalSlot = hero.createDiv({ cls: 'llm-wiki-settings-hero-global' });

	const actions = hero.createDiv({ cls: 'llm-wiki-settings-hero-actions' });
	// Read the guide before the two exits: it is the only action that stays inside
	// the plugin.
	const guide = actions.createEl('button', { cls: 'llm-wiki-settings-hero-action' });
	const guideIcon = guide.createSpan({ cls: 'llm-wiki-settings-hero-action-icon' });
	setIcon(guideIcon, 'help-circle');
	guide.createSpan({ cls: 'llm-wiki-settings-hero-action-label', text: tab.getText('heroUsageGuide') });
	guide.addEventListener('click', () => {
		tab.openUsageGuide();
	});
	renderAction(
		actions,
		'sparkles',
		tab.getText('heroWhatsNew'),
		tab.getText('heroWhatsNewDesc'),
		HERO_WHATS_NEW_URL,
		openExternal,
	);
	renderAction(
		actions,
		'coffee',
		tab.getText('heroSupport'),
		tab.getText('heroSupportDesc'),
		HERO_SUPPORT_URL,
		openExternal,
	);

	return globalSlot;
}
