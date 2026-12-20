// Public entry point for pure query-engine helpers.
// QueryView and SuggestSaveModal moved to `src/ui/query/` (#1132) so
// `src/wiki/` never re-exports Obsidian UI classes.

export { renderThinkingBlocksUI } from './renderers/thinking-block';
