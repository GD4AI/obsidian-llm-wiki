// Shared types for the modals/ directory.
//
// Re-exported from `src/types/lint.ts` (#1132) so existing modal callers keep
// importing from `./modals` while `src/wiki/lint/` depends only on `src/types/`.

export type { LintFixCallbacks, LintCounts } from '../../types';
