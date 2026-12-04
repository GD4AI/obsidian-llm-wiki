// Issue #668 — the usage guide modal.
//
// A thin shell: it puts `buildUsageGuideView()` on screen and nothing else. The
// view is a separate module because this file imports Obsidian's `Modal`, which
// the test runner cannot instantiate — the same split as the report modals.
import { App, Modal } from 'obsidian';
import { getText } from '../../core/i18n';
import { buildUsageGuideView, renderUsageGuide } from './usage-guide-view';

export interface UsageGuideModalOptions {
	language: string;
	/** `manifest.name`, shown lowercased as the palette filter token. */
	pluginName: string;
	/** `settings.wikiFolder` — the footer names the folder the user configured. */
	wikiFolder: string;
	modifier: string;
}

export class UsageGuideModal extends Modal {
	private options: UsageGuideModalOptions;

	constructor(app: App, options: UsageGuideModalOptions) {
		super(app);
		this.options = options;
	}

	onOpen(): void {
		const { contentEl, titleEl } = this;
		const { language, pluginName, wikiFolder, modifier } = this.options;
		titleEl.setText(getText(language, 'heroUsageGuide'));
		contentEl.empty();
		contentEl.addClass('llm-wiki-usage-guide');
		renderUsageGuide(
			contentEl,
			buildUsageGuideView({
				getText: (key) => getText(language, key),
				paletteFilter: pluginName.toLowerCase(),
				wikiFolder,
				modifier,
			}),
		);
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
