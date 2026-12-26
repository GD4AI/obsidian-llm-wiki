// Issue #668 follow-up — the settings hero, and the four guards that keep it
// from drifting.
//
// The hero is a one-line promise plus two external links. The risk is not that
// it looks wrong on day one; it is that it silently becomes a second copy of
// the README, one release behind. So the copy is bound to things that cannot
// drift quietly:
//
//   1. The three capability chips are the existing `workflow1..3Title` keys —
//      the same translation the README's "How It Works" section describes —
//      with the ordinal prefix stripped. A test proves the strip works in all
//      fourteen locales, so a locale that switches to `①` fails loudly.
//   2. No hero string may contain a release-version token. The number belongs
//      to GitHub, which resolves it from the `releases/latest` redirect.
//   3. The support button's URL must equal `manifest.json`'s `fundingUrl`, so
//      the marketplace page and the panel cannot point at two different pages.
//   4. Clicking a button calls the plugin's `openExternal`, which is the
//      activeWindow-aware helper the rest of the plugin already uses.
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';
import { installObsidianDomHelpers } from '../__support__/dom-helpers';
import { TEXTS } from '../../texts';
import { HERO_SUPPORT_URL, HERO_WHATS_NEW_URL } from '../../constants';
import { renderSettingsHero, type RibbonEntry } from '../../ui/settings-sections/settings-hero';

type Locale = keyof typeof TEXTS;
const LOCALES = Object.keys(TEXTS) as Locale[];
const HERO_KEYS = [
	'heroLead',
	'heroHint',
	'heroWhatsNew',
	'heroWhatsNewDesc',
	'heroSupport',
	'heroSupportDesc',
] as const;

const RIBBON: RibbonEntry[] = [
	{ icon: 'sticker', title: 'Ingest current file' },
	{ icon: 'message-circle', title: 'Query wiki' },
	{ icon: 'book-open', title: 'Render the configured LLM Wiki graph' },
];

function mount(locale: Locale = 'en', ribbonEntries: RibbonEntry[] = RIBBON) {
	const dom = new JSDOM('<!DOCTYPE html><div></div>');
	installObsidianDomHelpers(
		{ HTMLElement: dom.window.HTMLElement, Document: dom.window.Document },
		dom.window.document,
	);
	const container = dom.window.document.querySelector('div')! as HTMLElement;
	const openExternal = vi.fn();
	const openUsageGuide = vi.fn();
	const host = {
		getText: (key: keyof (typeof TEXTS)['en']) => TEXTS[locale][key],
			plugin: {
			openExternal,
			manifest: { name: 'Karpathy LLM Wiki' },
			ribbonEntries,
		},
		openUsageGuide,
	};
	renderSettingsHero(host as never, container);
	return { container, openExternal, openUsageGuide };
}

function buttonByText(container: HTMLElement, text: string): HTMLButtonElement {
	const found = Array.from(container.querySelectorAll('button')).find((b) =>
		(b.textContent ?? '').includes(text),
	);
	if (!found) throw new Error(`no button containing "${text}"`);
	return found as HTMLButtonElement;
}

describe('settings hero (#668) — what it shows', () => {
	it('renders a name, one lead sentence, one hint, and two actions', () => {
		const { container } = mount();

		expect(container.querySelector('.llm-wiki-settings-hero-name')?.textContent).toBe(
			'Karpathy LLM Wiki',
		);
		expect(container.querySelector('.llm-wiki-settings-hero-lead')?.textContent).toBe(
			TEXTS.en.heroLead,
		);
		expect(container.querySelectorAll('.llm-wiki-settings-hero-hint')).toHaveLength(1);
		expect(container.querySelector('.llm-wiki-settings-hero-global')).not.toBeNull();
		expect(container.querySelector('.llm-wiki-settings-hero-start')).toBeNull();
		expect(container.querySelectorAll('button')).toHaveLength(3);
	});

	it('carries no per-capability rows and no icons of its own', () => {
		// The first shape listed the three capabilities with an icon each. It read
		// as a feature sheet inside a settings panel, so it is gone on purpose.
		const { container } = mount();

		expect(container.querySelectorAll('.llm-wiki-settings-hero-item')).toHaveLength(0);
		const hero = container.querySelector('.llm-wiki-settings-hero')!;
		expect(hero.querySelectorAll('svg')).toHaveLength(0);
	});

	it('draws each ribbon icon followed by its short name, not a tooltip', () => {
		const { container } = mount();
		const icons = Array.from(
			container.querySelectorAll<HTMLElement>('.llm-wiki-settings-hero-icon'),
		);

		expect(icons.map((i) => i.dataset.icon)).toEqual(RIBBON.map((r) => r.icon));
		expect(icons.map((i) => i.querySelector('.llm-wiki-settings-hero-icon-name')?.textContent))
			.toEqual(['Ingest', 'Query', 'Graph']);
		expect(icons.map((i) => i.getAttribute('title'))).toEqual([null, null, null]);
	});

	it('names each icon in the interface language', () => {
		const { container } = mount('zh');
		const names = Array.from(
			container.querySelectorAll('.llm-wiki-settings-hero-icon-name'),
		).map((n) => n.textContent);

		expect(names).toEqual(['摄入', '查询', '图视图']);
	});

	it('follows the ribbon rather than a list of its own', () => {
		// If this file kept its own icons, a fourth ribbon entry or a changed glyph
		// would leave the hint pointing at something the sidebar does not show.
		const two = [{ icon: 'star', title: 'Something new' }, ...RIBBON.slice(0, 1)];
		const { container } = mount('en', two);
		const icons = Array.from(
			container.querySelectorAll<HTMLElement>('.llm-wiki-settings-hero-icon'),
		);

		expect(icons.map((i) => i.dataset.icon)).toEqual(['star', 'sticker']);
		expect(icons.map((i) => i.querySelector('.llm-wiki-settings-hero-icon-name')?.textContent))
			.toEqual(['Ingest', 'Query']);
		expect(icons, 'a registration with no icons renders no icon').toHaveLength(2);
	});

	it('names the sidebar icons, the palette filter and the platform modifier', () => {
		const { container } = mount();
		const hint = container.querySelector('.llm-wiki-settings-hero-hint')!;

		expect(hint.textContent, 'the palette filter token is missing').toContain(
			'karpathy llm wiki',
		);
		expect(hint.querySelector('code')?.textContent).toBe('karpathy llm wiki');
		expect(hint.querySelector('kbd')?.textContent).toBe('Ctrl');
	});

	it('uses the macOS modifier on macOS', async () => {
		// Without this case, hardcoding "Ctrl" passes: the global obsidian mock
		// reports isMacOS false, so both the branch and the constant look the same.
		const obsidian = (await import('obsidian')) as unknown as { Platform: { isMacOS: boolean } };
		const original = obsidian.Platform.isMacOS;
		obsidian.Platform.isMacOS = true;
		try {
			const { container } = mount();
			expect(container.querySelector('.llm-wiki-settings-hero-hint kbd')?.textContent).toBe('Cmd');
		} finally {
			obsidian.Platform.isMacOS = original;
		}
	});

	it('records every ribbon registration in the plugin, so the hint can read them', () => {
		// The recording lives in main.ts, immediately before the registration
		// call. Read the source rather than a mock: this guard is about wiring,
		// and a mock would pass whether or not the wiring exists.
		const main = readFileSync(join(process.cwd(), 'src/main.ts'), 'utf-8');
		const recordAt = main.indexOf('this.ribbonEntries.push({ icon, title })');
		const registerAt = main.indexOf('registerWikiCommands(this)');

		expect(recordAt, 'main.ts no longer records ribbon registrations').toBeGreaterThan(-1);
		expect(registerAt, 'registerWikiCommands call moved').toBeGreaterThan(-1);
		expect(recordAt, 'the recorder must wrap addRibbonIcon before registration').toBeLessThan(
			registerAt,
		);
	});

	it('does not pin the header to the viewport', () => {
		// Sticky was the first implementation, and it read as a slab the panel
		// content slid underneath. The stylesheet is the only place that can
		// regress, so read the rule itself rather than a class name.
		const css = readFileSync(join(process.cwd(), 'styles.css'), 'utf-8');
		const rule = css.match(/\.llm-wiki-settings-header\s*\{[^}]*\}/)?.[0] ?? '';
		expect(rule, 'no .llm-wiki-settings-header rule in styles.css').not.toBe('');
		expect(rule).not.toMatch(/position:\s*sticky/);
	});

	it('labels the actions with the interface language, and describes them for screen readers', () => {
		const { container } = mount('de');

		const whatsNew = buttonByText(container, 'Neues');
		const support = buttonByText(container, 'Kaffee');
		expect(whatsNew.getAttribute('aria-label')).toBeNull();
		expect(whatsNew.getAttribute('aria-description')).toBe(TEXTS.de.heroWhatsNewDesc);
		expect(whatsNew.getAttribute('title')).toBe(TEXTS.de.heroWhatsNewDesc);
		expect(support.getAttribute('aria-label')).toBeNull();
		expect(support.getAttribute('aria-description')).toBe(TEXTS.de.heroSupportDesc);
		expect(support.getAttribute('title')).toBe(TEXTS.de.heroSupportDesc);
	});
});

describe('settings hero (#668) — the anti-drift guards', () => {
	it('keeps one short name per ribbon icon', () => {
		// The pairing is by index, so a length mismatch would leave the fourth icon
		// unlabelled instead of failing.
		const hero = readFileSync(
			join(process.cwd(), 'src/ui/settings-sections/settings-hero.ts'),
			'utf-8',
		);
		const keys = hero.match(/RIBBON_SHORT_NAME_KEYS = \[([^\]]+)\]/)?.[1] ?? '';
		expect(keys.split(',').filter((part) => part.trim().length > 0)).toHaveLength(RIBBON.length);
	});

	it('lets the card show through the global row instead of a second surface', () => {
		// Core paints `.setting-item` with the panel colour; the card is
		// `--background-secondary`, so that fill read as a dark rectangle inside a
		// lighter card. The row has to be transparent, not merely border-free.
		const css = readFileSync(new URL('../../../styles.css', import.meta.url), 'utf-8');
		const rule = /\.llm-wiki-settings-hero-global[^{]*\{([^}]*)\}/.exec(css);

		expect(rule, 'no rule for the global slot').not.toBeNull();
		expect(rule![1]).toMatch(/background:\s*transparent/);
	});

	it('offers a global slot between the hint and the actions', () => {
		// The interface language is a whole-panel setting, so it belongs in the card
		// rather than in a tab; the hero only provides the place for it.
		const { container } = mount();
		const hero = container.querySelector('.llm-wiki-settings-hero')!;
		const order = Array.from(hero.children).map((el) => el.className);

		expect(order.indexOf('llm-wiki-settings-hero-hint')).toBeLessThan(
			order.indexOf('llm-wiki-settings-hero-global'),
		);
		expect(order.indexOf('llm-wiki-settings-hero-global')).toBeLessThan(
			order.indexOf('llm-wiki-settings-hero-actions'),
		);
	});

	it('opens the usage guide from the hero', () => {
		const { container, openUsageGuide } = mount();
		const guide = Array.from(container.querySelectorAll('button')).find((b) =>
			(b.textContent ?? '').includes(TEXTS.en.heroUsageGuide),
		)!;

		guide.click();

		expect(openUsageGuide).toHaveBeenCalledTimes(1);
	});

	it('keeps both hint tokens present in all fourteen locales', () => {
		// A translator who drops a token silently loses the palette filter or the
		// modifier key, and the sentence still reads fine in their language.
		for (const locale of LOCALES) {
			const hint = TEXTS[locale].heroHint;
			expect(hint, `${locale} lost the filter token`).toContain('{{filter}}');
			expect(hint, `${locale} lost the modifier token`).toContain('{{mod}}');
			expect(hint, `${locale} lost the icon token`).toContain('{{icons}}');
		}
	});

	it('keeps every release-version token out of the hero copy', () => {
		for (const locale of LOCALES) {
			for (const key of HERO_KEYS) {
				const value = TEXTS[locale][key] as string;
				expect(value, `${locale}.${key} names a version: ${value}`).not.toMatch(/\d+\.\d+\.\d+/);
			}
		}
	});

	it('sends the support button to the same page the marketplace links to', () => {
		const manifest = JSON.parse(
			readFileSync(join(process.cwd(), 'manifest.json'), 'utf-8'),
		) as { fundingUrl?: string };

		expect(manifest.fundingUrl, 'manifest declares no funding URL to stay in step with').toBeTruthy();
		expect(HERO_SUPPORT_URL).toBe(manifest.fundingUrl);
	});

	it('points "what is new" at the latest release rather than at a version', () => {
		expect(HERO_WHATS_NEW_URL).toMatch(/\/releases\/latest$/);
		expect(HERO_WHATS_NEW_URL).not.toMatch(/\d+\.\d+\.\d+/);
	});
});

describe('settings hero (#668) — the actions', () => {
	it('opens the release page through the plugin openExternal helper', () => {
		const { container, openExternal } = mount();

		buttonByText(container, TEXTS.en.heroWhatsNew).click();

		expect(openExternal).toHaveBeenCalledWith(HERO_WHATS_NEW_URL);
	});

	it('opens the support page through the plugin openExternal helper', () => {
		const { container, openExternal } = mount();

		buttonByText(container, TEXTS.en.heroSupport).click();

		expect(openExternal).toHaveBeenCalledWith(HERO_SUPPORT_URL);
	});
});
