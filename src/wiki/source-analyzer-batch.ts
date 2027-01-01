// ── Batch response normalization ─────────────────────────────────
// Extracted from SourceAnalyzer (#1133). LLMs often return irregular JSON:
// omitted empty arrays, non-array truthy values (entities: true), or missing
// keys entirely. This module centralizes all input validation so the main
// extraction loop doesn't need scattered `|| []` fallbacks. Pure functions
// (no IO) — fully unit-testable.

import type {
  SourceAnalysis,
  EntityInfo,
  ConceptInfo,
  MentionWithProvenance,
} from '../types';
import { coerceToArray } from '../core/arrays';

export type BatchValidity = 'valid' | 'empty' | 'unusable';

/**
 * Issue #244 — auto-fill mentions_with_provenance from legacy
 * mentions_in_source when the LLM did not return the structured form.
 * This enables the page-factory to always use mentions_with_provenance
 * for programmatic Mentions writes, even when ingesting from older models
 * that only output the legacy string[] format.
 *
 * Manual-test fix: when we synthesize provenance from legacy, ALSO clear the
 * legacy `mentions_in_source` field so the LLM doesn't see both arrays in
 * the analysis log (and so downstream code that prefers the structured form
 * never accidentally falls back to a stale legacy array).
 *
 * Issue #679: `source_path`, `source_slug`, and `extracted_at` are set here
 * rather than copied from the model output.
 * Downstream `m.source_path || defaultSourcePath` let a model copy win, and
 * measured copies were a typo, a control character for `α`, and a
 * translation of the file name. The same holds for `extracted_at`, which the
 * Mentions formatter sorts by, and `source_slug`: the prompt no longer asks
 * for either, and whatever a model still sends is replaced.
 */
function fillMentionsWithProvenance<T extends EntityInfo | ConceptInfo>(item: T, sourcePath: string): T {
  const now = new Date().toISOString();
  // If the LLM already returned structured provenance, keep its quotes
  // but clear the legacy field when both are present (avoids duplicate output).
  if (item.mentions_with_provenance?.length) {
    return {
      ...item,
      mentions_with_provenance: item.mentions_with_provenance.map(m => ({
        ...m,
        source_path: sourcePath,
        source_slug: '',
        extracted_at: now,
      })),
      ...(item.mentions_in_source?.length ? { mentions_in_source: undefined } : {}),
    };
  }
  // Otherwise, synthesize provenance from the legacy string[].
  const quotes = item.mentions_in_source?.filter(q => q?.trim()) ?? [];
  if (quotes.length === 0) return item;
  const provenance: MentionWithProvenance[] = quotes.map(quote => ({
    quote,
    source_path: sourcePath,
    source_slug: '',      // filled by page-factory at write time
    extracted_at: now,
  }));
  return { ...item, mentions_with_provenance: provenance, mentions_in_source: undefined };
}

// "Shadow source" guard (2026-09-15, live vault report): when the source note's
// own filename is a machine identifier (a dinox UUID like
// `01988c6e_86e9_7b79_83b5_c8c4b354fdc9`, an ob timestamp like `202511042307`),
// the LLM sometimes extracts the source DOCUMENT ITSELF as an entity and lifts
// the filename as its name. The result is an `entities/<uuid>.md` page whose
// body merely re-narrates the source summary — a shadow of the sources/ page.
// Names matching these machine shapes are never valid knowledge-item names, so
// we drop them at normalization time. Semantic filenames are NOT affected: when
// the source is `庆余年_8a53fa.md`, an extracted `庆余年` entity is legitimate
// and passes through untouched.
const MACHINE_UUID_RE = /^[0-9a-f]{8}[-_][0-9a-f]{4}[-_][0-9a-f]{4}[-_][0-9a-f]{4}[-_][0-9a-f]{12}$/i;
// Pure-digit timestamps: YYYYMMDDHHmm (12) or YYYYMMDDHHmmss (14). Shorter runs
// (years, counters) stay allowed — only the note-tool naming shapes are gated.
const MACHINE_TIMESTAMP_RE = /^\d{12}$|^\d{14}$/;
// Long pure-digit machine IDs (2026-09-18, live vault report): IM/voice-note
// message IDs (`1921147873752416344`, 19 digits) and snowflake-style keys slip
// past the 12/14-digit timestamp gate. Any run of >=13 digits — optionally with
// a `_`/`.` + hex hash tail — is never a valid knowledge-item name. Phone-sized
// runs (<=11 digits) and years stay allowed.
const MACHINE_LONG_DIGIT_ID_RE = /^\d{13,}(?:[_.][0-9a-f]{4,})?$/i;

export function isSourceSelfReference(name: string, sourcePath: string): boolean {
  const n = name?.trim() ?? '';
  if (!n) return false;
  // Machine-identifier shapes, regardless of what the source file is called.
  if (MACHINE_UUID_RE.test(n)) return true;
  if (MACHINE_TIMESTAMP_RE.test(n)) return true;
  if (MACHINE_LONG_DIGIT_ID_RE.test(n)) return true;
  // Verbatim copy of the source basename INCLUDING a plugin-style hash suffix
  // (`庆余年_8a53fa`) — a semantic name plus a 6+ hex-digit tail is never a
  // natural entity name, so an exact-basename match in that shape means the
  // model transcribed the filename. A bare semantic match (TNF-α from
  // TNF-α.md) is a legitimate topical entity and must survive.
  const base = (sourcePath.split('/').pop() || '').replace(/\.md$/i, '');
  if (base && n === base && /[_.][0-9a-f]{6,}$/i.test(n)) return true;
  return false;
}

export interface NormalizedBatch {
  entities: EntityInfo[];
  concepts: ConceptInfo[];
  sourceTitle: string | null;
  summary: string | null;
  relatedPages: string[];
  keyPoints: string[];
}

function emptyBatch(): NormalizedBatch {
  return {
    entities: [],
    concepts: [],
    sourceTitle: null,
    summary: null,
    relatedPages: [],
    keyPoints: [],
  };
}

// Normalize a raw LLM batch response into a well-formed NormalizedBatch.
// Returns a validity flag so callers can distinguish:
//   'unusable' — both arrays absent/unfilled ⟹ abort first batch or skip
//   'empty'    — both arrays present but zero items ⟹ signal to stop iteration
//   'valid'    — at least one extractable item found ⟹ continue processing
export function normalizeBatchResponse(
  raw: Partial<SourceAnalysis> | null,
  sourcePath: string,
): { validity: BatchValidity; data: NormalizedBatch } {
  if (!raw) {
    return { validity: 'unusable', data: emptyBatch() };
  }

  const entities = coerceToArray<EntityInfo>(raw.entities)
    .filter(e => e?.name?.trim())
    .filter(e => !isSourceSelfReference(e.name, sourcePath))
    .map(e => fillMentionsWithProvenance(e, sourcePath));
  const concepts = coerceToArray<ConceptInfo>(raw.concepts)
    .filter(c => c?.name?.trim())
    .filter(c => !isSourceSelfReference(c.name, sourcePath))
    .map(c => fillMentionsWithProvenance(c, sourcePath));

  // Strip wiki-link formatting if LLM outputs [[path|name]] instead of plain name
  const relatedPages = coerceToArray<string>(raw.related_pages).map(p => {
    const match = String(p).match(/^\[\[(?:[^\]|]+\|)?([^\]]+)\]\]$/);
    return match ? match[1] : p;
  });

  const data: NormalizedBatch = {
    entities,
    concepts,
    sourceTitle: typeof raw.source_title === 'string' ? raw.source_title : null,
    summary: typeof raw.summary === 'string' ? raw.summary : null,
    relatedPages,
    keyPoints: coerceToArray<string>(raw.key_points),
  };

  if (entities.length === 0 && concepts.length === 0) {
    // Both absent at key level → truly unusable; both present but empty → empty signal
    const bothKeysAbsent = raw.entities === undefined && raw.concepts === undefined;
    return { validity: bothKeysAbsent ? 'unusable' : 'empty', data };
  }

  return { validity: 'valid', data };
}
