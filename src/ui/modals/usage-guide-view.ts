// Issue #668 — the usage guide modal's content, as data.
//
// Separate from the modal class so it can be tested: the class imports
// Obsidian's `Modal`, which the test runner cannot instantiate. Everything that
// decides *what* the modal says lives here; the class only puts it on screen.
//
// The four rows are the four things a new user needs, and their names are the
// same `cmd*` keys the command palette uses — so a renamed command renames
// itself here too, and no second copy of the name exists.
import type { TEXTS } from '../../texts';

/** The slice of the settings tab (or any host) this view needs. */
export interface UsageGuideHost {
	getText(key: keyof (typeof TEXTS)['en']): string;
	/** Resolved at render time so a renamed folder shows its real name. */
	wikiFolder: string;
	/** `manifest.name`, lowercased — the palette filter token. */
	paletteFilter: string;
	/** `Cmd` on macOS, `Ctrl` elsewhere. */
	modifier: string;
}

/** One command row: its palette name and one line about what it does. */
export interface UsageGuideRow {
	name: string;
	desc: string;
}

export interface UsageGuideView {
	intro: string;
	rows: UsageGuideRow[];
	footer: string;
}

/**
 * Pairs first, in the order a new user needs them: one note, then questions,
 * then the graph, then upkeep. The name keys are the palette's own.
 */
const ROWS = [
	{ nameKey: 'cmdIngestActiveFile', descKey: 'usageGuideIngestActiveDesc' },
	{ nameKey: 'cmdIngestSource', descKey: 'usageGuideIngestSourceDesc' },
	{ nameKey: 'cmdIngestFolder', descKey: 'usageGuideIngestFolderDesc' },
	{ nameKey: 'cmdIngestMultipleFiles', descKey: 'usageGuideIngestMultipleDesc' },
	{ nameKey: 'cmdQueryWiki', descKey: 'usageGuideQueryDesc' },
	{ nameKey: 'cmdOpenWikiGraph', descKey: 'usageGuideGraphDesc' },
	{ nameKey: 'cmdLintWiki', descKey: 'usageGuideLintDesc' },
] as const;

export function buildUsageGuideView(host: UsageGuideHost): UsageGuideView {
	return {
		intro: fillTokens(host.getText('usageGuideIntro'), host),
		rows: ROWS.map((row) => ({
			name: host.getText(row.nameKey),
			desc: host.getText(row.descKey),
		})),
		footer: fillTokens(host.getText('usageGuideFooter'), host),
	};
}

/** Substitute the two runtime values the copy refers to. */
function fillTokens(template: string, host: UsageGuideHost): string {
	return template
		.replace('{{filter}}', host.paletteFilter)
		.replace('{{mod}}', host.modifier)
		.replace('{{folder}}', host.wikiFolder);
}

/** Render a built view into `parentEl`. No inline styles; classes carry the look. */
export function renderUsageGuide(parentEl: HTMLElement, view: UsageGuideView): void {
	parentEl.createEl('p', { cls: 'llm-wiki-usage-guide-intro', text: view.intro });
	const list = parentEl.createDiv({ cls: 'llm-wiki-usage-guide-rows' });
	for (const row of view.rows) {
		const el = list.createDiv({ cls: 'llm-wiki-usage-guide-row' });
		// The name is bold in the stylesheet, not in the markup: it is a heading
		// for the row, not emphasis inside a sentence.
		el.createDiv({ cls: 'llm-wiki-usage-guide-name', text: row.name });
		el.createDiv({ cls: 'llm-wiki-usage-guide-desc', text: row.desc });
	}
	parentEl.createEl('p', { cls: 'llm-wiki-usage-guide-footer', text: view.footer });
}
