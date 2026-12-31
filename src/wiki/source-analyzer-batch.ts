// Batch response normalization helpers extracted from SourceAnalyzer (#1133).
// LLMs often return irregular JSON: omitted empty arrays, non-array truthy
// values (entities: true), or missing keys entirely. Pure functions (no IO).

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
 * Issue #679: `source_path`, `source_slug`, and `extracted_at` are set here
 * rather than copied from the model output.
 */
function fillMentionsWithProvenance<T extends EntityInfo | ConceptInfo>(item: T, sourcePath: string): T {
  const now = new Date().toISOString();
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
  const quotes = item.mentions_in_source?.filter(q => q?.trim()) ?? [];
  if (quotes.length === 0) return item;
  const provenance: MentionWithProvenance[] = quotes.map(quote => ({
    quote,
    source_path: sourcePath,
    source_slug: '',
    extracted_at: now,
  }));
  return { ...item, mentions_with_provenance: provenance, mentions_in_source: undefined };
}

// Machine-identifier shapes (UUIDs, 12/14-digit timestamps, >=13-digit IDs).
const MACHINE_UUID_RE = /^[0-9a-f]{8}[-_][0-9a-f]{4}[-_][0-9a-f]{4}[-_][0-9a-f]{4}[-_][0-9a-f]{12}$/i;
const MACHINE_TIMESTAMP_RE = /^\d{12}$|^\d{14}$/;
const MACHINE_LONG_DIGIT_ID_RE = /^\d{13,}(?:[_.][0-9a-f]{4,})?$/i;

export function isSourceSelfReference(name: string, sourcePath: string): boolean {
  const n = name?.trim() ?? '';
  if (!n) return false;
  if (MACHINE_UUID_RE.test(n)) return true;
  if (MACHINE_TIMESTAMP_RE.test(n)) return true;
  if (MACHINE_LONG_DIGIT_ID_RE.test(n)) return true;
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
    const bothKeysAbsent = raw.entities === undefined && raw.concepts === undefined;
    return { validity: bothKeysAbsent ? 'unusable' : 'empty', data };
  }

  return { validity: 'valid', data };
}
