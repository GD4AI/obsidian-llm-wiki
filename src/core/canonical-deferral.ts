// Issue #326 Track B — decide, after extraction, which candidates the wiki should not write.
//
// The index (`canonical-index.ts`) answers "does a note the user nominated already own this
// name". This module turns that answer into a plan: which candidates to drop from the
// extraction, where each one's redirect stub goes, and which names collided so the caller can
// warn once.
//
// **Why after extraction and not in the prompt.** The extraction prompt is every user's entry
// point. A rule added there has to be proven byte-identical for the users who leave the setting
// empty, and that proof is expensive while the benefit is optional. Here the branch is
// unreachable when the folder list is empty, so behaviour is unchanged *by construction*.
//
// **Cost paid instead:** the model still extracts a candidate whose summary is discarded. A few
// hundred tokens against a prompt-wide behaviour risk.

import type { SourceAnalysis, EntityInfo, ConceptInfo } from '../types';
import type { CanonicalIndex } from './canonical-index';

/** One candidate the wiki will not write a summary page for. */
export interface DeferredCandidate {
  readonly name: string;
  readonly kind: 'entity' | 'concept';
  /** The note the page defers to, as a vault path. */
  readonly notePath: string;
  /**
   * The extraction's own record, so a failed stub write can put it back.
   *
   * Without this the caller only knows a name was dropped, and restoring it means rebuilding an
   * `EntityInfo` from a name — which loses the summary, the aliases and the structured mentions
   * the extraction already paid for.
   */
  readonly item: EntityInfo | ConceptInfo;
}

export interface CanonicalDeferralPlan {
  /** What survives, in the extraction's own order. */
  readonly entities: EntityInfo[];
  readonly concepts: ConceptInfo[];
  readonly deferred: readonly DeferredCandidate[];
  /** Keys more than one nominated note claims, so the caller can warn once. */
  readonly collisions: ReadonlyMap<string, readonly string[]>;
}

export interface CanonicalDeferralOptions {
  /**
   * Note paths that must never be the target.
   *
   * The source note itself is the case this exists for: a user who nominates the folder their
   * sources live in would otherwise make every source defer to itself, and the page would
   * redirect to the note it was built from.
   */
  readonly excludePaths?: readonly string[];
}

const EMPTY: ReadonlyMap<string, readonly string[]> = new Map();

/**
 * Split an extraction into what the wiki writes and what it defers.
 *
 * **The empty-index case returns the input arrays by identity.** They are the common path — every
 * user who never touches the setting — and rebuilding them would be a copy of a structure whose
 * other fields (`aliases`, structured mentions, domain hints) this module has no business
 * touching. Identity is also what makes the "unchanged by construction" claim testable: a caller
 * that gets the same array back cannot have had a field dropped.
 *
 * **A name claimed by both an entity and a concept defers once, but drops twice.** The two entries
 * are the same subject seen from two angles, so one stub carries it — and *both* must leave the
 * write lists, because leaving either one in would write a full summary page beside the stub. One
 * `deferred` entry, zero written pages. The alternative (keep the concept, write its page) puts two
 * answers to one question back in the vault, which is the defect this whole change removes.
 */
export function planCanonicalDeferrals(
  analysis: SourceAnalysis,
  index: CanonicalIndex,
  options: CanonicalDeferralOptions = {},
): CanonicalDeferralPlan {
  if (index.isEmpty) {
    return {
      entities: analysis.entities,
      concepts: analysis.concepts,
      deferred: [],
      collisions: EMPTY,
    };
  }

  const excluded = new Set(options.excludePaths ?? []);
  const deferred: DeferredCandidate[] = [];
  const claimed = new Set<string>();
  const entities: EntityInfo[] = [];
  const concepts: ConceptInfo[] = [];

  // Three outcomes, and the middle one is why this is not a boolean: an item is written, dropped
  // in favour of a stub it also creates, or dropped because its name is already stubbed.
  const consider = (item: EntityInfo | ConceptInfo, kind: 'entity' | 'concept'): 'write' | 'stub' | 'drop' => {
    const name = item.name;
    const lookup = index.lookup(name);
    if (lookup.notePath === null) return 'write';
    if (excluded.has(lookup.notePath)) return 'write';
    const key = lookup.matchedKey ?? name;
    if (claimed.has(key)) return 'drop';
    claimed.add(key);
    deferred.push({ name, kind, notePath: lookup.notePath, item });
    return 'stub';
  };

  for (const item of analysis.entities) {
    if (consider(item, 'entity') === 'write') entities.push(item);
  }
  for (const item of analysis.concepts) {
    if (consider(item, 'concept') === 'write') concepts.push(item);
  }

  return { entities, concepts, deferred, collisions: index.collisionReport };
}

export interface RedirectStubArgs {
  readonly name: string;
  readonly targetNotePath: string;
  readonly kind: 'entity' | 'concept';
  /** `YYYY-MM-DD`. Passed in rather than read from the clock, so the output is testable. */
  readonly date: string;
}

/**
 * The markdown for a redirect stub.
 *
 * Four decisions are in this shape, and each has a reason:
 *
 * - **`redirect_to:`** is the field the page exists for. `frontmatter.ts` treats it as an unknown
 *   key and passes it through verbatim on every later merge, which is what makes a one-line page
 *   survive a re-touch.
 * - **`reviewed: true`** is what stops the next ingest from seeing a thin page and rewriting it
 *   into a full summary. Without it the stub would last exactly until the second source.
 * - **The target is the note's vault path, with the basename as the label.** `[[notes/Klotho.md]]`
 *   resolves exactly; a bare `[[Klotho]]` would also match other files named `Klotho.md`, which is
 *   the ambiguity the stub exists to remove.
 * - **A heading and one body line.** The heading gives the graph and any search over titles a name
 *   to index; the body line is what a reader sees when they open the page without frontmatter
 *   visible.
 */
export function buildRedirectStub(args: RedirectStubArgs): string {
  const { name, targetNotePath, kind, date } = args;
  const basename = (targetNotePath.split('/').pop() ?? targetNotePath).replace(/\.md$/i, '');
  const link = `[[${targetNotePath}|${basename}]]`;
  return [
    '---',
    `type: ${kind}`,
    `created: ${date}`,
    `redirect_to: "[[${targetNotePath}]]"`,
    'reviewed: true',
    '---',
    '',
    `# ${name}`,
    '',
    `> This subject is covered by your own note: ${link}`,
    '',
  ].join('\n');
}
