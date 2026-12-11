// Issue #326 Track B — the index that lets the plugin recognise a note it did not write.
//
// Track A (v1.25.10) made custom frontmatter survive a re-touch, so a user's own note
// is no longer stripped of its fields. That settled durability. It did not settle
// **duplication**: an ingest that mentions Klotho still creates
// `wiki/entities/klotho-…md` beside `notes/Klotho.md`, and from then on two pages
// answer "what is Klotho" with nothing saying which one the user wrote.
//
// Track B is the deferral: when the extraction names something that already has a note
// in a folder the user nominated, write a redirect stub instead of a summary page.
//
// The decision is **deterministic and made after extraction**, never in the prompt.
// The extraction prompt is every user's entry point; a rule added there has to be
// proven byte-identical for the users who leave the setting empty, and that proof is
// expensive while the benefit is optional. Here the branch is unreachable when the
// folder list is empty, so behaviour is unchanged **by construction**.
//
// Cost paid instead: the model still extracts a candidate whose summary is discarded.
// That is a few hundred tokens against a prompt-wide behaviour risk.

/** One note the user nominated as canonical, as the index sees it. */
export interface CanonicalNote {
  /** Vault path, e.g. `notes/Klotho.md`. */
  readonly path: string;
  /** The display name to match on — normally the basename without `.md`. */
  readonly name: string;
  readonly aliases?: readonly string[];
}

/** Why a lookup missed, so a caller can log an honest reason instead of "no match". */
export type CanonicalMissReason = 'empty-index' | 'no-match';

export interface CanonicalLookup {
  readonly notePath: string | null;
  readonly reason: CanonicalMissReason | null;
  /** The key that matched, when one did. Useful in a log. */
  readonly matchedKey?: string;
}

/**
 * Fold a name to what the index compares on.
 *
 * NFKC first, because a vault mixes composed and decomposed forms: a user types
 * `Klotho` with a precomposed `ö` on one machine and the file is stored with `o` +
 * combining diaeresis on another, and a raw string comparison then says two names for
 * one thing are different.
 *
 * Then case-fold and collapse whitespace, because "Alpha Klotho", "alpha  klotho" and
 * "ALPHA KLOTHO" are one subject and a user will not keep them consistent.
 *
 * Punctuation is **kept**. Unlike the lint quote comparison, a name is an identifier
 * rather than prose: `C++` and `C` are different subjects, and folding punctuation
 * away would merge them.
 */
export function canonicalKey(name: string): string {
  return name
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Build the lookup from the nominated notes.
 *
 * Two names that fold to one key are a real case: an alias of one note equals the
 * display name of another, or two notes both claim "Klotho". The rule is
 * **lexicographically first path wins**, and it is stated rather than discovered,
 * because the alternative outcomes are worse:
 *
 * - last-write-wins makes the result depend on directory read order, which is not
 *   stable across platforms;
 * - dropping both makes the deferral silently unavailable exactly when the user
 *   most needs it explained.
 *
 * A collision is not silent: `collisions` lists the keys and every candidate, so the
 * caller can warn once and the user can rename.
 */
export class CanonicalIndex {
  private readonly byKey: Map<string, string>;
  private readonly collisions: ReadonlyMap<string, readonly string[]>;

  private constructor(byKey: Map<string, string>, collisions: Map<string, readonly string[]>) {
    this.byKey = byKey;
    this.collisions = collisions;
  }

  /** The number of distinct keys, not the number of notes. */
  get size(): number {
    return this.byKey.size;
  }

  /** Keys that more than one note claims, with every candidate in path order. */
  get collisionReport(): ReadonlyMap<string, readonly string[]> {
    return this.collisions;
  }

  /** True when nothing was nominated, which is the default and the unchanged path. */
  get isEmpty(): boolean {
    return this.byKey.size === 0;
  }

  /**
   * Does this name belong to a nominated note?
   *
   * Returns the path when it does. The miss reason exists so a caller can tell "the
   * user nominated nothing" from "the user nominated folders and this name was not
   * there" — the first is normal, the second is a note the user expected to match.
   */
  lookup(name: string): CanonicalLookup {
    if (this.byKey.size === 0) return { notePath: null, reason: 'empty-index' };
    const key = canonicalKey(name);
    if (key.length === 0) return { notePath: null, reason: 'no-match' };
    const hit = this.byKey.get(key);
    return hit === undefined
      ? { notePath: null, reason: 'no-match' }
      : { notePath: hit, reason: null, matchedKey: key };
  }

  static build(notes: readonly CanonicalNote[]): CanonicalIndex {
    const byKey = new Map<string, string>();
    const claimed = new Map<string, string[]>();
    for (const note of notes) {
      for (const raw of [note.name, ...(note.aliases ?? [])]) {
        const key = canonicalKey(raw);
        if (key.length === 0) continue;
        const existing = byKey.get(key);
        if (existing === undefined) {
          byKey.set(key, note.path);
          claimed.set(key, [note.path]);
          continue;
        }
        if (existing === note.path) continue;
        const list = claimed.get(key) ?? [existing];
        if (!list.includes(note.path)) list.push(note.path);
        list.sort();
        claimed.set(key, list);
        // Lexicographically first, applied as we go so the rule holds whatever order
        // the caller supplies.
        if (note.path < existing) byKey.set(key, note.path);
      }
    }
    const collisions = new Map<string, readonly string[]>();
    for (const [key, paths] of claimed) {
      if (paths.length > 1) collisions.set(key, paths);
    }
    return new CanonicalIndex(byKey, collisions);
  }
}
