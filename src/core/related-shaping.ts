// Related lists: an orphan gets siblings, and a related name the vault
// already answers is written under that page's own title and folder.
//
// The extraction may name anything from the note in `related_entities` /
// `related_concepts`; nothing downstream checks whether a page exists or
// will. Measured on a rebuild of a 413-note vault after 136 notes: 676 dead
// related entries on 870 pages, 93 % of them naming neither a page nor a
// note. In the same vault 101 of 103 pages without a single live outgoing
// link had at least one sibling page born from the same note — an edge the
// engine knew and never wrote. A further 265 dead links were spelling
// variants of pages the vault had (`Interleukin 6` for `Interleukin-6`).
//
// Both are deterministic shaping of the analysis after the candidate gate,
// before any page is planned: no model call, no new setting. A name nothing
// answers is left exactly as it is today — it is counted in the log so the
// gap stays visible, but not removed.

import { slugKeys } from './slug';
import { RELATED_SIBLING_CAP, RELATED_BUDGET } from '../constants';
import type { EntityInfo, ConceptInfo, SourceAnalysis, ExtractionGranularity } from '../types';

export type RelatedKind = 'entity' | 'concept';

export interface RelatedShapingDeps {
  /** A page the vault holds under this name (title or alias): its title and folder kind. */
  resolve: (name: string) => { title: string; kind: RelatedKind } | undefined;
  /** Names that will have a page without being survivors: notes in the watched folders, stubs this run plans. */
  willExist: readonly string[];
  /** Explicit external wikilinks produced by canonical deferral (#326); arbitrary model `[[...]]` stays unaccepted. */
  deferredLinks?: ReadonlySet<string>;
  /** The active tag vocabulary (`Group/Value` or bare values): a tag is not a page. */
  vocabulary?: readonly string[];
  /**
   * Issue #729 Phase 1 (M0): cross-source names for `self`, best first.
   *
   * Absent means today's behaviour, exactly — the shaper adds nothing and every
   * existing caller and test is unaffected. `exclude` carries the keys already
   * placed for this item (its own name, plus every name written for it), so a
   * provider that honours it costs the caller nothing to get right.
   *
   * A name this returns is a **discovery**, which is why it is dropped when the
   * vault does not answer it — the opposite of a note-grounded name, which is the
   * extraction's claim and is kept and counted in `unanswered` even when nothing
   * answers it.
   */
  /**
   * Cross-source candidates for one page.
   *
   * `placed` is what the page will carry as its own links — the note-grounded names
   * that survived, plus any sibling. It is passed because the page does not exist
   * yet when this runs: a projection that reads the subject's links from the vault
   * graph has nothing to read on a rebuild, where every page is new (#1018).
   */
  candidates?: (self: string, exclude: ReadonlySet<string>, placed: readonly string[]) => string[];
  /**
   * The `RELATED_BUDGET` row `candidates` additions are capped by. Defaults to
   * `standard`, which is the tier a caller that does not pass one is behaving as.
   */
  granularity?: ExtractionGranularity;
}

export interface RelatedShapingResult {
  entities: EntityInfo[];
  concepts: ConceptInfo[];
  /** Related names nothing answers yet — kept as written, counted. */
  unanswered: Array<{ on: string; name: string }>;
  /** Sibling edges added (one per list entry). */
  siblings: number;
  /** Cross-source entries added by the `candidates` source (one per list entry). */
  crossSource: number;
  /**
   * The names that source contributed, per page, keyed by `<kind>:<nameKey>` of
   * the page's name — `entities:mercury` / `concepts:mercury` (#664, second half).
   * An entity and a concept may carry the same name; without the namespace the
   * later loop overwrote the earlier one and one of the two pages lost its
   * above-ceiling allowance.
   *
   * They are already inside the returned `related_entities` / `related_concepts`,
   * where they are indistinguishable from a note-grounded name. This map is what
   * lets the renderer hold their slots back: the ceiling refuses by arrival order,
   * and the projection arrives last, so without it the only signal a page carries
   * from other notes is the first thing a full page loses.
   */
  projected: Map<string, { entities: string[]; concepts: string[] }>;
  /** Related names that were tag values, not pages — removed. */
  tags: Array<{ on: string; name: string }>;
}

/** The comparison key two names meet under — `slugKeys`' contract (NFC, never `preserveCase`). */
export function nameKey(name: string): string {
  for (const k of slugKeys(name)) return k;
  return '';
}

/** The folder kind a vault-relative page path denotes. */
export function kindOf(rel: string): RelatedKind {
  return rel.startsWith('concepts/') ? 'concept' : 'entity';
}

/** `Thema/Therapie`, `Th.Therapie`, `Thema: Therapie` → `Therapie`; a bare name stays. */
function tagLeaf(name: string): { leaf: string; prefixed: boolean } {
  const m = /^\s*([\p{L}]+)\s*[/.:]\s*(.+)$/u.exec(name);
  return m ? { leaf: m[2].trim(), prefixed: true } : { leaf: name.trim(), prefixed: false };
}

/** `Interleukin-6 (IL-6)` → also try `Interleukin-6` and `IL-6`. */
function nameVariants(name: string): string[] {
  const m = /^(.*?)\s*\(([^()]+)\)\s*$/.exec(name);
  return m ? [name, m[1].trim(), m[2].trim()].filter(Boolean) : [name];
}

export function shapeRelatedLists(
  analysis: Pick<SourceAnalysis, 'entities' | 'concepts'>,
  deps: RelatedShapingDeps,
): RelatedShapingResult {
  const survivors = new Map<string, { name: string; kind: RelatedKind }>();
  for (const e of analysis.entities) survivors.set(nameKey(e.name), { name: e.name, kind: 'entity' });
  for (const c of analysis.concepts) survivors.set(nameKey(c.name), { name: c.name, kind: 'concept' });
  const willExist = new Set(deps.willExist.map(nameKey));
  const tagLeaves = new Set((deps.vocabulary ?? []).map(v => nameKey(tagLeaf(v).leaf)).filter(Boolean));
  const unanswered: RelatedShapingResult['unanswered'] = [];
  const tags: RelatedShapingResult['tags'] = [];
  let siblings = 0;
  let crossSource = 0;
  // The budget row this phase reads ONE column of. `siblings` stays unread: it is
  // 2 for `coarse` and 1 for `minimal` where the sibling rule above still uses the
  // flat RELATED_SIBLING_CAP, so consuming it belongs to Phase 2, where that change
  // is intended and measured (constants.ts:302).
  const crossSourceCap = deps.candidates
    ? RELATED_BUDGET[deps.granularity ?? 'standard'].crossSource
    : 0;

  const shape = (self: string, ents: string[] | undefined, cons: string[] | undefined) => {
    const outE: string[] = []; const outC: string[] = []; const seen = new Set<string>([nameKey(self)]);
    const projE: string[] = []; const projC: string[] = [];
    let hasLive = false;
    const put = (name: string, kind: RelatedKind | undefined, into: RelatedKind): boolean => {
      const k = nameKey(name);
      if (!k || seen.has(k)) return false;
      seen.add(k);
      ((kind ?? into) === 'concept' ? outC : outE).push(name);
      return true;
    };
    for (const [list, into] of [[ents, 'entity'], [cons, 'concept']] as const) {
      for (const raw of list ?? []) {
        const name = raw.trim();
        if (!name) continue;
        // Pre-resolved external wikilink produced by canonical deferral (#326).
        // Ignore arbitrary `[[...]]` strings emitted by the model when not in `deferredLinks`.
        if (deps.deferredLinks?.has(name) && /^\[\[[^\]|]+(?:\|[^\]]+)?\]\]$/.test(name)) {
          hasLive = put(name, undefined, into) || hasLive;
          continue;
        }
        // A tag value is not a page: `Thema/Therapie`, `Th.Therapie` (the
        // model abbreviates the group) or the bare generic `Therapie` when
        // nothing but the vocabulary knows the word.
        const { leaf, prefixed } = tagLeaf(name);
        const k = nameKey(name);
        if (prefixed && tagLeaves.has(nameKey(leaf))) { tags.push({ on: self, name }); continue; }
        let placed = false;
        for (const v of nameVariants(name)) {
          const vk = nameKey(v);
          const s = survivors.get(vk);
          if (s) { hasLive = put(s.name, s.kind, into) || hasLive; placed = true; break; }
          const r = deps.resolve(v);
          if (r) { hasLive = put(r.title, r.kind, into) || hasLive; placed = true; break; }
        }
        if (placed) continue;
        if (willExist.has(k)) { hasLive = put(name, undefined, into) || hasLive; continue; }
        if (!prefixed && tagLeaves.has(k)) { tags.push({ on: self, name }); continue; }
        if (!seen.has(k)) {
          // The name is information; the link is the wrong carrier. A dead
          // related entry is a guessed folder path, it takes a slot in a capped
          // list, and it does not become live when the page is later born in
          // the other folder. So record the name and do not assert the
          // relation. DocTpoint's question on #729 asked where the name goes
          // once the write stops — it goes to `log.md` as a counted fact and
          // into the lint report as an actionable item, both durable.
          // Previously the name was pushed here AND written as a link, while
          // `unanswered` itself reached a debug line and was dropped.
          unanswered.push({ on: self, name });
          seen.add(k);
        }
        continue;
      }
    }
    // Siblings only rescue an orphan. Written for every page they were 99 %
    // of the live edges on a 537-page rebuild (8562 of 8673), cliques of up
    // to 20 pages per note, 462 pages with no other live edge — a graph of
    // co-birth, not content, and redundant with the source page both
    // siblings already link. A page whose own related names reach nothing
    // alive (a self-link is nothing) gets up to RELATED_SIBLING_CAP siblings.
    if (!hasLive) {
      const before = siblings;
      for (const s of survivors.values()) {
        if (siblings - before >= RELATED_SIBLING_CAP) break;
        if (put(s.name, s.kind, s.kind)) siblings++;
      }
    }
    // M0 cross-source entries (#729 Phase 1). Placed last, after the note-grounded
    // names and the sibling rule have had their turn, so nothing this source adds
    // can displace an entry the page would otherwise have carried — it is a
    // **ceiling, never a quota**, and a page with no candidates is not made
    // emptier. Bounded by the tier because a Related list has no length limit
    // anywhere in the write path and is joined into the page-generation prompt
    // (`create-page.ts:196`), so an unbounded addition is a token regression.
    if (deps.candidates && crossSourceCap > 0) {
      const before = crossSource;
      for (const name of deps.candidates(self, seen, [...outE, ...outC])) {
        if (crossSource - before >= crossSourceCap) break;
        const k = nameKey(name);
        if (!k || seen.has(k)) continue;
        // A discovery must be answerable. Dropping it here — rather than writing it
        // and counting it as unanswered — is what keeps this source from adding to
        // the dead-related-entry count the file header measures.
        const r = deps.resolve(name);
        if (!r) continue;
        if (put(r.title, r.kind, r.kind)) {
          crossSource++;
          (r.kind === 'concept' ? projC : projE).push(r.title);
        }
      }
    }
    return { outE, outC, projE, projC };
  };

  const projected: RelatedShapingResult['projected'] = new Map();
  const entities = analysis.entities.map(e => {
    const { outE, outC, projE, projC } = shape(e.name, e.related_entities, e.related_concepts);
    if (projE.length || projC.length) projected.set(`entities:${nameKey(e.name)}`, { entities: projE, concepts: projC });
    const next: EntityInfo = { ...e };
    if (outE.length || e.related_entities) next.related_entities = outE;
    if (outC.length || e.related_concepts) next.related_concepts = outC;
    return next;
  });
  const concepts = analysis.concepts.map(c => {
    const { outE, outC, projE, projC } = shape(c.name, c.related_entities, c.related_concepts);
    if (projE.length || projC.length) projected.set(`concepts:${nameKey(c.name)}`, { entities: projE, concepts: projC });
    const next: ConceptInfo = { ...c, related_concepts: outC };
    if (outE.length || c.related_entities) next.related_entities = outE;
    return next;
  });
  return { entities, concepts, unanswered, siblings, tags, crossSource, projected };
}
