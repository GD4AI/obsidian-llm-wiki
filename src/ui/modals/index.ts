// Public entry point for the modals/ directory (replaces the old
// `src/ui/modals.ts` god file).
//
// Re-exports the 6 modal classes + 2 shared types originally declared
// in the monolith. `FixReportModal` left this list with its caller: the Smart
// Fix All report has gone to a Notice since v1.22.2 (`0490f71f`), so the class
// had no construction site and the project's dead-code rule allows one release
// cycle, not two. External callers (`main.ts`, `settings.ts`,
// `lint/controller.ts`) keep importing from `./modals` / `../../ui/modals`
// and TypeScript's directory import resolution automatically picks up
// this `index.ts` — zero caller changes needed.

export { FileSuggestModal, FolderSuggestModal } from './suggest-modals';
export { ConfirmModal } from './ConfirmModal-class';
export { LintReportModal } from './LintReportModal-class';
export { IngestReportModal } from './IngestReportModal-class';
export { MultiFileSuggestModal } from './MultiFileSuggestModal-class';

export type { LintFixCallbacks, LintCounts } from './types';