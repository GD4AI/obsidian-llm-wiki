import { isSelfReplacement } from './dead-link-detector';

// The Related sections are written from the shaped lists, not transcribed
// by the model.
//
// After shaping (core/related-shaping.ts) the analysis's related_entities /
// related_concepts are exact: vault pages under their title, siblings,
// unanswered names as written. The model was still asked to render them into
// the two sections and misspelt what it had been handed (`H₂O₂` re-encoded,
// `Vitamine/Vitamin C` as an invented path, underscores, a parenthetical
// appended) — every one a dead link the list had answered. So the list
// writes the section: deterministic link per name (vault path when the vault
// has the page, planned path otherwise), display text the name itself. On a
// rewrite the entries the page already had are kept in front — re-resolved
// against the vault, so a link that has since moved folders follows the page
// — and one target is listed once across both sections. The two sections
// belong to the list; everything else on the page is left byte-identical.

import { slugify } from './slug';
import { snapHeaderToCanonical } from './section-header-canonicalizer';
import { nameKey } from './related-shaping';
import { compareCoCitationScores } from './co-citation';
import type { CoCitationScore } from './co-citation';

/**
 * Dual-bucket ranked cap (#729 Phase 2 + #664): note-grounded / same-note
 * entries and cross-source entries are capped independently so same-note hubs
 * cannot evict cross-source links.
 */
export interface RelatedDualBucketCap {
  total: number;
  crossSource: number;
  isCrossSource: (rel: string) => boolean;
  score: (rel: string) => CoCitationScore;
}

/**
 * The cross-source names one write adds to one page (#664, second half).
 *
 * Shaped by `core/related-shaping.ts` and carried to the renderer, because the
 * identity of a projected name is the only thing that separates it from a
 * note-grounded one by the time both are plain strings in one list.
 */
export interface RelatedProjection {
  entities?: readonly string[];
  concepts?: readonly string[];
}

export interface RelatedRenderOpts {
  /** `slugCase: 'preserve'` — the planned path of a page not yet in the vault. */
  preserveCase: boolean;
  /** Vault path (`entities/X`) for a name the vault answers, else undefined. */
  resolve: (name: string) => string | undefined;
  /** Body before the rewrite: its list entries are kept in front of the new ones. */
  keepFrom?: string;
  /**
   * Most **note-grounded** entries one page's two Related sections may hold
   * (#664, first half).
   *
   * Additions stop at this number. Entries already in the file are never dropped — a
   * cut needs an ordering, and the ordering is #729 Phase 2's, because ranking by
   * shared sources keeps a dead name and drops the cross-source page. So a list over
   * the ceiling stays over it until that step runs; what changes today is that it
   * stops growing.
   *
   * `projectedBudget` extends this for the projection, which has its own allowance
   * rather than a share of this one — a page may therefore hold `ceiling +
   * projectedBudget` entries in total.
   *
   * Absent means no bound, which is the union path this renders when the caller has
   * no budget to apply.
   */
  ceiling?: number;
  /**
   * The names this write adds from the cross-source projection (#664, second half).
   *
   * They are already present in `relatedEntities` / `relatedConcepts`; naming them
   * again is what lets the ceiling tell them apart. A projection is the only entry
   * on the page that carries information from **another** note, and the shaper places
   * it last, so an arrival-ordered ceiling always refuses it first — on a page whose
   * kept entries fill the budget, #729 Phase 1 added nothing, on that ingest and
   * every later one (@DocTpoint's replay of `9237a1b6`).
   *
   * With this set, the note-grounded additions stop at the full note ceiling and the
   * projection may exceed it by at most `reserve` entries. `ceiling` still bounds the
   * note side: this decides who is refused, and the reserve decides how much the
   * projected entries may pass it by.
   */
  projected?: RelatedProjection;
  /**
   * Most entries `projected` may add **beyond** `ceiling` — `RELATED_BUDGET[tier]
   * .crossSource`.
   *
   * A projection does not take a slot the note's own names could have used. It is an
   * addition on top, and the page total is `ceiling + min(projectedBudget, projection
   * size)`, which is what keeps this bounded: without a hard total the projection
   * would add up to its budget on every write, and #664 was filed about exactly that
   * growth (18.4 entries at eight or more sources, 73 at the worst).
   */
  projectedBudget?: number;
  /**
   * The vault's page paths, relative and without the extension —
   * `entities/Metformin`.
   *
   * **Absent means no prune.** The prune needs to know what the vault holds,
   * and this is what tells it. Without it a kept entry cannot be told apart
   * from one that points at nothing.
   */
  paths?: ReadonlySet<string>;
  /**
   * Called with the names the ceiling refused, per section.
   *
   * A refusal writes nothing, so it leaves no trace on the page. Without this the only
   * way to learn why a name never appeared is to read the code — and the caller is the
   * only place that knows whether a line is worth writing (a debug build, not a user
   * notice). `renderRelatedSections` stays pure; it reports, it does not log.
   *
   * `reason` says **why** the name was refused: `ceiling` for a name that did not
   * fit under the budget, `unresolvable` for a kept entry that points at nothing
   * (#729 Phase 2's gate-zero prune). The two are different facts — one is a
   * budget decision and the other is a removal — and a caller that words its
   * trace for the first would misreport the second.
   */
  onRefused?: (section: Folder, names: string[], reason?: 'ceiling' | 'unresolvable' | 'cap') => void;
  /**
   * Dual-bucket ranked cap over kept + new wiki entries (#729 Phase 2 + #664).
   * Absent preserves ceiling-only additive bounding.
   */
  cap?: RelatedDualBucketCap;
  /** Which Related section the page's schema puts first — decides where a missing one is inserted. */
  firstSection?: Folder;
  /**
   * The page being rendered, as a vault path. A name that RESOLVES to this page
   * is dropped: #676. `related-shaping.ts` already excludes the page's own name
   * key, but that runs before resolution, so an alias or a differently-spelled
   * title slipped past it and the renderer wrote a self-link one stage later.
   * The renderer is the last place that knows both sides, so the guard lives
   * here rather than in the shaper.
   */
  selfPath?: string;
  /**
   * Nominated user-note folders (#326 Track B). Only targets inside one of
   * these folders are preserved verbatim without re-resolution against the
   * wiki vault index; empty/absent preserves `main`'s repair behaviour for all
   * other links (including `wiki/entities/...` and `sources/...`).
   */
  canonicalFolders?: readonly string[];
}

export type Folder = 'entities' | 'concepts';

const HEADING_RE = /^## (.+?)\s*$/;
const LINK_RE = /\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]/;

/**
 * The section under one of `labels`, tolerant of the spelling drift the
 * header canonicalizer tolerates. `universe` holds every label the page may
 * carry for either Related section, so a garbled header snaps to the nearer
 * of the two rather than to whichever section is asked for first.
 */
function findSection(lines: string[], labels: string[], universe: string[]): { start: number; end: number } | undefined {
  const wanted = new Set(labels.map(l => l.trim()));
  for (let i = 0; i < lines.length; i++) {
    const m = HEADING_RE.exec(lines[i]);
    if (!m) continue;
    const snapped = snapHeaderToCanonical(m[1].trim(), universe);
    if (snapped === null || !wanted.has(snapped)) continue;
    let end = i + 1;
    while (end < lines.length && !HEADING_RE.test(lines[end])) end++;
    return { start: i, end };
  }
  return undefined;
}

interface Entry { rel: string; name: string }

function isInCanonicalFolder(target: string, folders?: readonly string[]): boolean {
  if (!folders || folders.length === 0) return false;
  const normalized = target.trim().replace(/\\/g, '/').replace(/^\/+/, '');
  return folders.some(f => {
    const prefix = f.trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    return prefix.length > 0 && normalized.startsWith(`${prefix}/`);
  });
}

/** The list links of one Related section, re-resolved: the page's current path when the vault knows the name. */
function keptEntries(
  lines: string[],
  labels: string[],
  universe: string[],
  resolve: RelatedRenderOpts['resolve'],
  canonicalFolders?: readonly string[],
): Entry[] {
  const sec = findSection(lines, labels, universe);
  if (!sec) return [];
  const out: Entry[] = [];
  for (const line of lines.slice(sec.start + 1, sec.end)) {
    if (!/^\s*[-*]\s+\[\[/.test(line)) continue;
    const m = LINK_RE.exec(line);
    if (!m) continue;
    const target = m[1].trim();
    const name = (m[2] ?? target.slice(target.lastIndexOf('/') + 1)).trim();
    const preserveVerbatim = isInCanonicalFolder(target, canonicalFolders);
    out.push({ rel: preserveVerbatim ? target : (resolve(name) ?? target), name });
  }
  return out;
}

/**
 * The bullet lines of both Related sections, verbatim — a cheap "did this
 * write touch the list" check for callers that only sometimes have to run the
 * rendering pass, which reads every page in the vault.
 */
export function relatedListLines(content: string, entitiesLabel: string, conceptsLabel: string): string {
  const lines = content.split('\n');
  const universe = [entitiesLabel, 'Related Entities', conceptsLabel, 'Related Concepts'];
  const out: string[] = [];
  for (const labels of [[entitiesLabel, 'Related Entities'], [conceptsLabel, 'Related Concepts']]) {
    const sec = findSection(lines, labels, universe);
    if (sec) out.push(...lines.slice(sec.start + 1, sec.end).filter(l => /^\s*[-*]\s+\[\[/.test(l)));
  }
  return out.join('\n');
}

function folderOf(rel: string, fallback: Folder): Folder {
  return rel.startsWith('concepts/') ? 'concepts' : rel.startsWith('entities/') ? 'entities' : fallback;
}

interface CandidateEntry {
  rel: string;
  name: string;
  section: Folder;
  isProjected: boolean;
  isExternal: boolean;
  isKept: boolean;
}

function applyDualBucketCap(
  entries: readonly CandidateEntry[],
  cap: RelatedDualBucketCap,
  onRefused?: RelatedRenderOpts['onRefused'],
): CandidateEntry[] {
  const norm = (rel: string) => rel.replace(/\.md$/i, '');
  const rankable = entries.filter(e => !e.isExternal && /^(entities|concepts)\//.test(e.rel));
  const sameBucket = rankable.filter(e => !e.isProjected && !cap.isCrossSource(norm(e.rel)));
  const crossBucket = rankable.filter(e => e.isProjected || cap.isCrossSource(norm(e.rel)));
  const dropped = new Set<CandidateEntry>();

  const pruneBucket = (bucket: CandidateEntry[], limit: number) => {
    const bound = Math.max(0, limit);
    if (bucket.length <= bound) return;
    const ordered = [...bucket].sort((a, b) => {
      const aKey = norm(a.rel);
      const bKey = norm(b.rel);
      return compareCoCitationScores(aKey, cap.score(aKey), bKey, cap.score(bKey));
    });
    for (const item of ordered.slice(bound)) dropped.add(item);
  };

  pruneBucket(sameBucket, cap.total);
  pruneBucket(crossBucket, cap.crossSource);

  if (dropped.size > 0 && onRefused) {
    const bySection: Record<Folder, string[]> = { entities: [], concepts: [] };
    for (const item of entries) {
      if (dropped.has(item)) bySection[item.section].push(item.name);
    }
    for (const section of ['entities', 'concepts'] as const) {
      if (bySection[section].length > 0) onRefused(section, bySection[section], 'cap');
    }
  }

  return entries.filter(e => !dropped.has(e));
}

function parseIncomingEntry(
  raw: string,
  folder: Folder,
  opts: RelatedRenderOpts,
  projectedKeys: ReadonlySet<string>,
): CandidateEntry | null {
  const name = raw.trim();
  if (!name) return null;
  // Pre-resolved wikilink inside a nominated user-note folder (e.g. a #326 deferred note `[[notes/Klotho.md|Klotho]]`).
  const explicitMatch = /^\[\[([^\]|]+)(?:\|([^\]]+))?\]\]$/.exec(name);
  const rawExplicitTarget = explicitMatch ? explicitMatch[1].trim() : undefined;
  const isExternal = rawExplicitTarget !== undefined
    && isInCanonicalFolder(rawExplicitTarget, opts.canonicalFolders);
  const explicitTarget = isExternal ? rawExplicitTarget : undefined;
  const label = explicitTarget ? (explicitMatch![2]?.trim() || explicitTarget) : name;
  const rel = explicitTarget ?? opts.resolve(name) ?? `${folder}/${slugify(name, opts.preserveCase)}`;
  const isProjected = projectedKeys.size > 0
    && projectedKeys.has(nameKey(rel.slice(rel.lastIndexOf('/') + 1)));
  return { rel, name: label, section: folder, isProjected, isExternal, isKept: false };
}

function renderWithDualBucketCap(
  kept: CandidateEntry[],
  incoming: CandidateEntry[],
  add: (rel: string, name: string, into: Folder) => void,
  cap: RelatedDualBucketCap,
  onRefused?: RelatedRenderOpts['onRefused'],
): void {
  const pool: CandidateEntry[] = [];
  const poolByKey = new Map<string, CandidateEntry>();
  const pushUnique = (item: CandidateEntry) => {
    const base = item.rel.slice(item.rel.lastIndexOf('/') + 1).replace(/\.md$/i, '');
    const k = nameKey(base);
    if (!k) return;
    const existing = poolByKey.get(k);
    if (existing) {
      if (item.isProjected) existing.isProjected = true;
      return;
    }
    poolByKey.set(k, item);
    pool.push(item);
  };
  for (const item of kept) pushUnique(item);
  for (const item of incoming) pushUnique(item);
  const survivors = applyDualBucketCap(pool, cap, onRefused);
  // B1: write kept survivors first in their original relative order, then new arrivals.
  for (const item of survivors) {
    if (item.isKept) add(item.rel, item.name, folderOf(item.rel, item.section));
  }
  for (const item of survivors) {
    if (!item.isKept) add(item.rel, item.name, folderOf(item.rel, item.section));
  }
}

/**
 * Replace (or insert) the two Related sections with lists rendered from the
 * typed related names. Everything outside the two sections is left byte-identical.
 */
export function renderRelatedSections(
  content: string,
  relatedEntities: string[] | undefined,
  relatedConcepts: string[] | undefined,
  relatedEntitiesLabel: string,
  relatedConceptsLabel: string,
  opts: RelatedRenderOpts,
): string {
  const labelsOf: Record<Folder, string[]> = {
    entities: [relatedEntitiesLabel, 'Related Entities'],
    concepts: [relatedConceptsLabel, 'Related Concepts'],
  };
  const headingOf: Record<Folder, string> = { entities: relatedEntitiesLabel.trim(), concepts: relatedConceptsLabel.trim() };
  const universe = [...labelsOf.entities, ...labelsOf.concepts];

  // Kept entries first, in the section their page lives in today; then the
  // list. One target once, whichever section names it first.
  const lists: Record<Folder, string[]> = { entities: [], concepts: [] };
  const seen = new Set<string>();
  const add = (rel: string, name: string, into: Folder) => {
    const base = rel.slice(rel.lastIndexOf('/') + 1).replace(/\.md$/i, '');
    const k = nameKey(base);
    if (!k || seen.has(k)) return;
    seen.add(k);
    lists[into].push(`- [[${rel}|${name}]]`);
  };
  // Kept first, unconditionally: the ceiling bounds additions, never removals.
  //
  // #729 Phase 2, step 1 — the gate-zero prune. An entry that points at nothing is
  // noise whatever its rank, so it goes before the comparator ever sees it. "Points at
  // nothing" needs **both** halves to fail:
  //
  //   - the name answers to no page in the vault, and
  //   - the path is not a page either.
  //
  // Either half alone is not enough. A page whose title changed still answers to its
  // path, and a name the vault holds answers to a page even when the path beside it
  // is stale — the writer re-resolves the path on the next write.
  //
  // A **planned** entry is not noise: the writer emits `${folder}/${slugify(name)}`
  // for a name the vault does not hold, because that page is coming. Dropping it
  // would break a relation the current ingest is about to create, so a target that
  // is exactly that planned shape is kept.
  //
  // A target outside `entities/` and `concepts/` is not judged at all. `paths` holds
  // only those two folders, so a link to the user's own note would look dead while
  // the note exists.
  //
  // Both slug cases are accepted, not only the configured one. A user who changes
  // `slugCase` from `preserve` to `lower` would otherwise lose every planned entry
  // on the next write, because the shape the file carries is the one the old
  // setting produced.
  const keptLines = opts.keepFrom ? opts.keepFrom.split('\n') : [];
  const keptPool: CandidateEntry[] = [];
  const plannedFor = (name: string): string[] => (['entities', 'concepts'] as const)
    .flatMap(folder => [slugify(name, false), slugify(name, true)].map(slug => `${folder}/${slug}`));
  for (const folder of ['entities', 'concepts'] as const) {
    const pruned: string[] = [];
    for (const e of keptEntries(keptLines, labelsOf[folder], universe, opts.resolve, opts.canonicalFolders)) {
      const unresolved = opts.paths !== undefined
        && /^(entities|concepts)\//.test(e.rel)
        && opts.resolve(e.name) === undefined
        && !opts.paths.has(e.rel)
        && !plannedFor(e.name).includes(e.rel);
      if (unresolved) {
        pruned.push(e.name);
        continue;
      }
      const isExternal = isInCanonicalFolder(e.rel, opts.canonicalFolders);
      if (opts.cap) {
        keptPool.push({ rel: e.rel, name: e.name, section: folder, isProjected: false, isExternal, isKept: true });
      } else {
        add(e.rel, e.name, folderOf(e.rel, folder));
      }
    }
    if (pruned.length) opts.onRefused?.(folder, pruned, 'unresolvable');
  }
  // Counted after the kept entries, because they are what the page already carries.
  // #664, second half: the projection keeps `reserve` slots, and the note-grounded
  // side stops there. Resolution runs through the same `opts.resolve` the write uses,
  // so a name and its projected copy meet under one key.
  const projectedKeys = new Set<string>();
  for (const [names, folder] of [[opts.projected?.entities, 'entities'], [opts.projected?.concepts, 'concepts']] as const) {
    for (const raw of names ?? []) {
      const name = raw.trim();
      if (!name) continue;
      const rel = opts.resolve(name) ?? `${folder}/${slugify(name, opts.preserveCase)}`;
      projectedKeys.add(nameKey(rel.slice(rel.lastIndexOf('/') + 1)));
    }
  }
  if (opts.cap) {
    const incomingPool: CandidateEntry[] = [];
    for (const [names, folder] of [[relatedEntities, 'entities'], [relatedConcepts, 'concepts']] as const) {
      for (const raw of names ?? []) {
        const entry = parseIncomingEntry(raw, folder, opts, projectedKeys);
        if (!entry || (opts.selfPath && isSelfReplacement(opts.selfPath, entry.rel))) continue;
        incomingPool.push(entry);
      }
    }
    renderWithDualBucketCap(keptPool, incomingPool, add, opts.cap, opts.onRefused);
  } else {
    // #664, second half: the projection gets its own allowance above the note ceiling,
    // sized by what it actually produced, so a page whose note side is full still gains
    // its cross-source entries and no note-grounded name loses a slot to them.
    const reserve = Math.min(opts.projectedBudget ?? 0, projectedKeys.size);
    const noteCeiling = opts.ceiling;
    const atNoteCeiling = () => noteCeiling !== undefined && seen.size >= noteCeiling;
    const pageCeiling = noteCeiling === undefined ? undefined : noteCeiling + reserve;
    for (const [names, folder] of [[relatedEntities, 'entities'], [relatedConcepts, 'concepts']] as const) {
      const refused: string[] = [];
      for (const raw of names ?? []) {
        const entry = parseIncomingEntry(raw, folder, opts, projectedKeys);
        if (!entry) continue;
        const refusedNow = entry.isProjected
          ? pageCeiling !== undefined && seen.size >= pageCeiling
          : atNoteCeiling();
        if (refusedNow) { refused.push(entry.name); continue; }
        // #676: a name that resolves to the page being written must not become a
        // self-link. The shaper excludes the page's own name key before this, but
        // an alias or a differently-spelled title gets past that and only the
        // resolver knows where the name actually points.
        if (opts.selfPath && isSelfReplacement(opts.selfPath, entry.rel)) continue;
        add(entry.rel, entry.name, folderOf(entry.rel, folder));
      }
      if (refused.length) opts.onRefused?.(folder, refused);
    }
  }

  // Sections in the order the page's schema lists them: a missing second
  // section goes right after the first, a missing first one at the end.
  const first: Folder = opts.firstSection ?? 'entities';
  const second: Folder = first === 'entities' ? 'concepts' : 'entities';
  let lines = content.split('\n');
  const put = (folder: Folder, after?: Folder) => {
    const block = [`## ${headingOf[folder]}`, '', ...lists[folder], ''];
    const sec = findSection(lines, labelsOf[folder], universe);
    if (sec) {
      lines = [...lines.slice(0, sec.start), ...block, ...lines.slice(sec.end)];
      return;
    }
    const anchor = after ? findSection(lines, labelsOf[after], universe) : undefined;
    const at = anchor ? anchor.end : lines.length;
    const tail = lines.slice(at);
    const head = lines.slice(0, at);
    while (head.length && head[head.length - 1].trim() === '') head.pop();
    lines = [...head, '', ...block, ...tail];
  };
  put(first);
  put(second, first);
  return lines.join('\n').replace(/\n{3,}/g, '\n\n');
}
