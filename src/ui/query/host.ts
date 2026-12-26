// Narrow host contract for QueryView and SuggestSaveModal (#1133).
// Decouples Query UI classes from the concrete LLMWikiPlugin class in main.ts,
// breaking the type-only dependency cycle around main.ts.

import type { LLMClient, LLMWikiSettings } from '../../types';
import type { WikiEngine } from '../../wiki/wiki-engine';

export interface QueryPluginHost {
  settings: LLMWikiSettings;
  wikiEngine: WikiEngine;
  llmClient: LLMClient | null;
  saveSettings(): Promise<void>;
  /** Persist state-only fields without rebuilding LLMClient or restarting watchers (#1221). */
  savePersistedState(): Promise<void>;
}
