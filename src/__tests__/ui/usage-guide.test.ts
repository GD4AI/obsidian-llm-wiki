// Issue #668 — the usage guide modal's content, as data plus rendering.
//
// Two properties matter more than the layout:
//
//   1. Every row name comes from the palette's own `cmd*` key. The modal teaches
//      commands, so a command must not have two names — the ones shown when the
//      user types into the palette, and the ones printed here.
//   2. Three values in the copy are runtime, not text: the palette filter (the
//      manifest name lowercased), the modifier key, and the wiki folder. The
//      folder is a setting, so writing "wiki/" would be wrong for anyone who
//      changed it.
import { describe, expect, it } from 'vitest';
import { JSDOM } from 'jsdom';
import { installObsidianDomHelpers } from '../__support__/dom-helpers';
import { TEXTS } from '../../texts';
import { buildUsageGuideView, renderUsageGuide } from '../../ui/modals/usage-guide-view';

type Locale = keyof typeof TEXTS;
const LOCALES = Object.keys(TEXTS) as Locale[];

/** `TEXTS[locale][key]` is typed as a union that includes nested objects. */
function text(locale: Locale, key: keyof (typeof TEXTS)['en']): string {
	return TEXTS[locale][key] as string;
}

function view(locale: Locale = 'en', wikiFolder = 'wiki') {
	return buildUsageGuideView({
		getText: (key) => text(locale, key),
		paletteFilter: 'karpathy llm wiki',
		modifier: 'Ctrl',
		wikiFolder,
	});
}

function mount(locale: Locale = 'en', wikiFolder = 'wiki') {
	const dom = new JSDOM('<!DOCTYPE html><div></div>');
	installObsidianDomHelpers(
		{ HTMLElement: dom.window.HTMLElement, Document: dom.window.Document },
		dom.window.document,
	);
	const container = dom.window.document.querySelector('div')! as HTMLElement;
	const built = view(locale, wikiFolder);
	renderUsageGuide(container, built);
	return { container, built };
}

describe('usage guide (#668) — rows', () => {
	it('lists the seven commands in the order a new user needs them', () => {
		expect(view().rows.map((r) => r.name)).toEqual([
			TEXTS.en.cmdIngestActiveFile,
			TEXTS.en.cmdIngestSource,
			TEXTS.en.cmdIngestFolder,
			TEXTS.en.cmdIngestMultipleFiles,
			TEXTS.en.cmdQueryWiki,
			TEXTS.en.cmdOpenWikiGraph,
			TEXTS.en.cmdLintWiki,
		]);
	});

	it('takes every name from the palette key, so both surfaces agree', () => {
		// A hardcoded name would drift the moment a command is renamed. This checks
		// the identity directly: each rendered name is the palette's own string.
		for (const locale of LOCALES) {
			const built = view(locale);
			expect(built.rows.map((r) => r.name)).toEqual([
				TEXTS[locale].cmdIngestActiveFile,
				TEXTS[locale].cmdIngestSource,
				TEXTS[locale].cmdIngestFolder,
				TEXTS[locale].cmdIngestMultipleFiles,
				TEXTS[locale].cmdQueryWiki,
				TEXTS[locale].cmdOpenWikiGraph,
				TEXTS[locale].cmdLintWiki,
			]);
		}
	});

	it('explains each row with its own sentence, never a shared one', () => {
		const descs = view().rows.map((r) => r.desc);
		expect(new Set(descs).size, 'two rows share a description').toBe(descs.length);
		for (const desc of descs) expect(desc.trim().length).toBeGreaterThan(10);
	});
});

describe('usage guide (#668) — the runtime values', () => {
	it('names the palette shortcut and the filter token from the host', () => {
		const built = view();

		expect(built.intro).toContain('Ctrl+P');
		expect(built.intro).toContain('karpathy llm wiki');
		expect(built.intro).not.toContain('{{');
	});

	it('names the configured wiki folder rather than a hardcoded one', () => {
		const built = view('en', 'my-notes/wiki');

		expect(built.footer).toContain('my-notes/wiki');
		expect(built.footer).not.toContain('{{');
	});

	it('leaves no token unfilled in any locale', () => {
		for (const locale of LOCALES) {
			const built = view(locale);
			for (const text of [built.intro, built.footer]) {
				expect(text, `${locale} kept a token`).not.toMatch(/\{\{\w+\}\}/);
			}
		}
	});
});

describe('usage guide (#668) — rendering', () => {
	it('puts a bold-able name above each description, and the footer last', () => {
		const { container } = mount();
		const rows = Array.from(container.querySelectorAll('.llm-wiki-usage-guide-row'));

		expect(rows).toHaveLength(7);
		expect(rows[0].querySelector('.llm-wiki-usage-guide-name')?.textContent).toBe(
			TEXTS.en.cmdIngestActiveFile,
		);
		expect(rows[0].querySelector('.llm-wiki-usage-guide-desc')?.textContent).toBe(
			TEXTS.en.usageGuideIngestActiveDesc,
		);
		expect(container.lastElementChild?.className).toBe('llm-wiki-usage-guide-footer');
	});

	it('renders no emoji, matching the command palette it teaches', () => {
		const { container } = mount();
		const text = container.textContent ?? '';

		expect(text).not.toMatch(/\p{Extended_Pictographic}/u);
	});

	it('moves the folder name, not the word "wiki", when the setting changes', () => {
		const { container } = mount('en', 'vault-wiki');

		expect(container.textContent).toContain('vault-wiki');
	});
});
