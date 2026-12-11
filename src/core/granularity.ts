// granularity.ts — which granularity this run uses (#168).
//
// One function, because there are four readers: the extraction instruction, the
// fix limits, the related-list budget, and the related-link ceiling. Reading
// `settings.extractionGranularity` directly at each site meant "which granularity"
// had four answers; with a scope setting it would have had four chances to
// disagree, and a folder ingest priced at single-file depth is invisible in a
// report — it just costs more.

import type { ExtractionGranularity } from '../constants';
import type { GranularityScope, LLMWikiSettings } from '../types/settings';

/** How this ingest was started: one file the user chose, or a bulk run. */
export type IngestMode = 'single' | 'batch';

type GranularitySettings = Pick<
  LLMWikiSettings,
  'extractionGranularity' | 'granularityScope' | 'singleFileGranularity' | 'batchGranularity'
>;

/**
 * The granularity for this run.
 *
 * `uniform` (and any older vault with no scope stored) reads the single
 * `extractionGranularity`, which is exactly the behaviour before #168 — the
 * upgrade changes nothing until the user asks for it.
 *
 * `per-mode` reads the field for the mode. A missing field falls back to
 * `standard` rather than to the uniform value: under `per-mode` the uniform
 * dropdown is not on screen, so it is not what the user is choosing.
 */
export function resolveGranularity(
  settings: GranularitySettings,
  mode: IngestMode,
): ExtractionGranularity {
  const scope: GranularityScope = settings.granularityScope ?? 'uniform';
  if (scope !== 'per-mode') return settings.extractionGranularity ?? 'standard';
  const chosen = mode === 'batch' ? settings.batchGranularity : settings.singleFileGranularity;
  return chosen ?? 'standard';
}

/** The mode an ingest call represents: a batch context is what a bulk run has. */
export function ingestModeOf(batchCtx: unknown): IngestMode {
  return batchCtx ? 'batch' : 'single';
}
