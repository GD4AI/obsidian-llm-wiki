// Lint scanner functions — extracted from lint-controller.ts for testability.
// These have no Obsidian API dependencies and can be unit tested directly.

import { parseFrontmatter, extractBody, originNoteRefs } from '../../core/frontmatter';
import { detectHubs } from '../../core/hub-detection';
import { assessHubs, buildUndirectedAdjacency } from '../../core/hub-retirement';
import { hashBody } from '../../core/source-requirements';
import { CONTRADICTIONS_KEY } from '../../core/contradicted-marker';
import { getActiveEntityTags, getActiveConceptTags, getActiveSourceTags } from '../../core/tag-vocab';
import type { VocabularyLists } from '../../core/vocabulary';
import { isDomainTag } from '../../core/domain-axis';
import { normalizeQuote, isQuoteGrounded } from './utils';
import { isStubPage } from '../page-factory/stub-page';
import { LLMWikiSettings } from '../../types';
import { linkReducedBody } from '../../core/ingest-state';
import { stripEmbeddedImageEvidenceSection } from '../../core/embedded-image-evidence';
import { stripPageFiguresSection } from '../../core/page-figures';
import { readSourceRevisions, revisionOfSourcePage, SOURCE_REVISIONS_KEY } from '../../core/source-revisions';

export interface ScannerPage {
  path: string;
  content: string;
  basename: string;
}

// Build a set of all known link targets across the vault for dead link detection.
// Callers feed this from `vault.getFiles()` (every file), not `getMarkdownFiles()`:
// an image embed `![[wiki/assets/<hash>/fig.png]]` is a link the dead-link scanner
// legitimately judges, and it can only be judged against the files that exist.
export function buildKnownTargets(allVaultFiles: Array<{ basename: string; path: string }>): { known: Set<string>; knownLower: Set<string> } {
  const known = new Set<string>();
  const knownLower = new Set<string>();
  const addTarget = (t: string) => { known.add(t); knownLower.add(t.toLowerCase()); };
  for (const file of allVaultFiles) {
    const nameWithoutExt = file.basename.replace('.md', '');
    addTarget(file.basename);
    addTarget(nameWithoutExt);
    const relPath = file.path.replace('.md', '');
    addTarget(relPath);
    addTarget(file.path);
    const parts = relPath.split('/');
    for (let i = 1; i < parts.length; i++) {
      const subPath = parts.slice(i).join('/');
      addTarget(subPath);
      addTarget(subPath + '.md');
    }
  }
  return { known, knownLower };
}

// Detect pages with missing aliases (entities & concepts only).
export function detectAliasDeficiency(
  wikiFiles: Array<{ path: string }>,
  pageMap: Map<string, ScannerPage>
): ScannerPage[] {
  const result: ScannerPage[] = [];
  for (const file of wikiFiles) {
    if (file.path.includes('/entities/') || file.path.includes('/concepts/')) {
      const info = pageMap.get(file.path);
      if (info) {
        const fmMatch = info.content.match(/^---\n([\s\S]*?)\n---/);
        // Issue #827's "at minimum" bar: a stub page must not become a finding.
        // A stub was born from a gate dissent, not from a source, so it carries
        // nothing to curate. Reporting it as alias-deficient asks the user to finish
        // the tool's own artefact, and it asks again on every lint run.
        if (fmMatch && !hasNonEmptyAliases(fmMatch[1]) && !isStubPage(parseFrontmatter(info.content))) {
          result.push(info);
        }
      }
    }
  }
  return result;
}

/**
 * v1.24.0: A page is "alias-deficient" when the frontmatter either
 * lacks an `aliases:` line entirely, OR the aliases line is empty
 * (`aliases: []` or `aliases:\n  - ""`). The previous `includes('aliases:')`
 * check falsely treated empty arrays as "has aliases" — when a user
 * deleted every alias entry in Obsidian, lint missed the deficiency.
 *
 * Inline-style and block-style empty arrays are both detected:
 *   - `aliases: []`                 → empty inline
 *   - `aliases:\n  - ""\n  - ""`    → block with only empty strings
 *   - `aliases:\n` (no entries)     → block with zero entries
 */
function hasNonEmptyAliases(frontmatter: string): boolean {
  // Match `aliases:` followed by everything up to end-of-line (no \n).
  // Use [^\n]* for the trailing content to avoid consuming newlines
  // that belong to subsequent block entries.
  const aliasesLineMatch = frontmatter.match(/^aliases:[ \t]*(.*)$/m);
  if (!aliasesLineMatch) return false;

  const inlineContent = aliasesLineMatch[1].trim();

  // Inline-style: `aliases: []` or `aliases: [a, b, ...]`.
  if (inlineContent.startsWith('[')) {
    const innerMatch = inlineContent.match(/^\[(.*)\]$/);
    if (innerMatch) {
      const items = innerMatch[1]
        .split(',')
        .map(s => s.trim())
        .filter(Boolean)
        .map(s => s.replace(/^['"](.*)['"]$/, '$1'));
      return items.some(item => item.length > 0);
    }
  }

  // Inline empty OR block-style: look for indented `-` entries
  // on subsequent lines and check whether they have content.
  const aliasesLineIdx = aliasesLineMatch.index ?? 0;
  const afterAliases = frontmatter.substring(aliasesLineIdx + aliasesLineMatch[0].length);
  const blockEntries = afterAliases.match(/^[ \t]+-[ \t]*(.*)$/gm) || [];

  let blockHasContent = false;
  for (const rawEntry of blockEntries) {
    const m = rawEntry.match(/^[ \t]+-[ \t]*(.*?)[ \t]*$/);
    if (!m) continue;
    const entryValue = m[1].replace(/^['"](.*)['"]$/, '$1');
    if (entryValue.length > 0) {
      blockHasContent = true;
      break;
    }
  }

  // If `aliases: foo` had inline content but no brackets, treat it
  // as a single-entry list with content.
  if (!blockHasContent && inlineContent.length > 0) {
    return true;
  }

  return blockHasContent;
}

const FENCE = /^\s*(```|~~~)/;

/**
 * Obsidian does not read a `[[link]]` inside inline code or a fenced block as a
 * link, and neither may the scanners.
 *
 * Issue #827's root cause is here rather than in the fixer. A page that documents
 * the syntax, or quotes a tool's manual, otherwise reports its own examples as
 * dead links — and the fixer then creates a page for `Name` or `MyFile`. Masking
 * needs only the page's text, with no link positions and no new contract between
 * scanning and repair, which is why the two earlier attempts (a word list in the
 * fixer, then a prompt rule there) were aimed a layer too high.
 *
 * Length is preserved so a caller that ever wants offsets still can. Quotation is
 * deliberately NOT masked: `"[[X]]"` is a real link in Obsidian, so blanking it
 * would delete real references, and the reporter's `"[[entities/name|Name]]"`
 * example is instruction text that leaked into a page — a judging problem for the
 * model, not a markup one.
 */
export function maskCodeRegions(content: string): string {
  let inFence = false;
  return content
    .split('\n')
    .map(line => {
      if (FENCE.test(line)) {
        inFence = !inFence;
        return ' '.repeat(line.length);
      }
      if (inFence) return ' '.repeat(line.length);
      return line.replace(/`[^`]*`/g, m => ' '.repeat(m.length));
    })
    .join('\n');
}

// Scan wiki pages for dead links ([[wikilinks]] pointing to non-existent targets).
// Uses Map<string, {path, content, basename}> which requires no Obsidian types.
export function scanDeadLinks(
  pageMap: Map<string, ScannerPage>,
  knownTargets: Set<string>,
  knownTargetsLower: Set<string>,
  wikiFolder: string
): Array<{ source: string; target: string }> {
  const deadLinks: Array<{ source: string; target: string }> = [];
  // Per-(source,target) dedup so a page referencing the same missing target
  // 4 times shows up as 1 entry, not 4. Diff against (source, target) across
  // pages intentionally stays (different source pages should each list the
  // missing targets they reference, so users can see which sources are affected).
  const seen = new Set<string>();
  const linkRegex = /\[\[([^\]|#]+)(?:[|#][^\]]+)?\]\]/g;
  for (const { path, content } of pageMap.values()) {
    // #827: scan the masked text, so a link written as an example is not a target.
    // #1083: strip the visual-evidence audit trail for the same reason. It is prose
    // the vision model wrote, not the page asserting a link — and its `![[assets/…]]`
    // embeds are images, which `buildKnownTargets` (now fed from `getFiles()`) knows,
    // but a model-written `[[entities/x]]` inside a description is not an assertion
    // the page made. `edgesForPage` already strips it; the scanners must agree.
    const scannable = maskCodeRegions(stripPageFiguresSection(stripEmbeddedImageEvidenceSection(content)));
    let match: RegExpExecArray | null;
    while ((match = linkRegex.exec(scannable)) !== null) {
      const target = match[1].trim();
      const targetLower = target.toLowerCase();
      if (!knownTargets.has(target) && !knownTargetsLower.has(targetLower)) {
        // Slug-normalized fallback: "entities/Claude Code" matches "entities/Claude-Code"
        const parts = target.split('/');
        const sluggedBasename = parts[parts.length - 1].replace(/\s+/g, '-');
        const sluggedTarget = [...parts.slice(0, -1), sluggedBasename].join('/');
        const isSlugMatch =
          sluggedTarget !== target &&
          (knownTargets.has(sluggedTarget) || knownTargetsLower.has(sluggedTarget.toLowerCase()));
        if (!isSlugMatch) {
          const source = path.replace(wikiFolder + '/', '').replace('.md', '');
          const key = `${source}::${target}`;
          if (!seen.has(key)) {
            seen.add(key);
            deadLinks.push({ source, target });
          }
        }
      }
    }
    linkRegex.lastIndex = 0;
  }
  return deadLinks;
}

// Detect orphan pages (no incoming links from any wiki page, alias-aware).
export function scanOrphans(
  pageMap: Map<string, ScannerPage>,
  wikiFolder: string
): string[] {
  const incomingLinks = new Map<string, string[]>();
  const linkRegex = /\[\[([^\]|#]+)(?:[|#][^\]]+)?\]\]/g;
  for (const { path, content } of pageMap.values()) {
    const sourceRel = path.replace(wikiFolder + '/', '').replace('.md', '');
    // #827: an incoming link written as a code example does not un-orphan a page.
    // #1083: a link inside the evidence audit trail does not either — it is a mention
    // the vision model wrote in a description, not a link the page asserts. (`scanDeadLinks`
    // strips it for the same reason; keep the two in step.)
    const scannable = maskCodeRegions(stripPageFiguresSection(stripEmbeddedImageEvidenceSection(content)));
    let match: RegExpExecArray | null;
    while ((match = linkRegex.exec(scannable)) !== null) {
      const target = match[1].trim().toLowerCase();
      if (!incomingLinks.has(target)) incomingLinks.set(target, []);
      incomingLinks.get(target)!.push(sourceRel);
    }
    linkRegex.lastIndex = 0;
  }
  const orphans: string[] = [];
  for (const { path, basename, content } of pageMap.values()) {
    const fm = parseFrontmatter(content);
    // Issue #827's "at minimum": a stub is born from a gate dissent rather than from
    // a source, so it has no natural inbound link and would be re-reported forever.
    // It still counts as a link *source* above — it is a real page, and Obsidian's
    // graph would count it — but it is never an orphan.
    if (isStubPage(fm)) continue;
    const aliases = Array.isArray(fm?.aliases) ? fm.aliases : [];
    const relPath = path.replace(wikiFolder + '/', '').replace('.md', '');
    const nameWithoutExt = basename.replace('.md', '');
    const forms = [basename, nameWithoutExt, relPath, ...aliases];
    const parts = relPath.split('/');
    for (let i = 1; i < parts.length; i++) {
      const subPath = parts.slice(i).join('/');
      forms.push(subPath);
      forms.push(subPath + '.md');
    }
    const hasIncoming = forms.some(f => incomingLinks.has(f) || incomingLinks.has(f.toLowerCase()));
    if (!hasIncoming) orphans.push(path);
  }
  return orphans;
}

// ── Quote grounding scanner (Issue #126) ──────────────────────

export interface QuoteGroundingIssue {
  pagePath: string;
  sourcePath?: string;
  quote: string;
  hasSourceLink: boolean;
}

/**
 * Split a link target into its path-without-`.md` and a flag indicating
 * whether the original ended in `.md`. Used by the Mentions scanner to
 * support both `[[path/to/note]]` and `[[path/to/note.md]]` forms.
 */
function splitMdExtension(target: string): { basePath: string; hasMd: boolean } {
  if (target.endsWith('.md')) {
    return { basePath: target.slice(0, -3), hasMd: true };
  }
  return { basePath: target, hasMd: false };
}

function extractMentionsSection(content: string, mentionsLabel: string): string | undefined {
  // Match the localized "## <label>" section up to the next ## heading.
  // Caller MUST pass the resolved label from getSectionLabels(settings).
  const escaped = mentionsLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = content.match(new RegExp(`##\\s+${escaped}\\s*\\n([\\s\\S]*?)(?=\\n##\\s|\\n*$)`, 'i'));
  return match?.[1];
}

function extractSourceBody(content: string): string {
  // Strip YAML frontmatter.
  return content.replace(/^---\n[\s\S]*?\n---\n?/, '');
}

/**
 * Issue #126: programmatic quote-grounding audit. Verifies that every quote
 * listed under a page's `## Mentions in Source` section can be found in the
 * linked (or, for legacy bare quotes, any) source file.
 *
 * Two tolerance tiers:
 *   1. Exact substring match against the source body.
 *   2. Normalized match (case-folded, punctuation stripped, whitespace collapsed).
 *
 * Mentions may have either of these forms:
 *   - "quote text" — [[sources/slug]]     (current format)
 *   - "quote text"                          (legacy format without source link)
 *
 * Legacy bare quotes are accepted if they appear in ANY source file under
 * `wiki/sources/`. This avoids false positives on older pages generated before
 * the source-link suffix was added.
 *
 * Returns a sorted list of ungrounded issues. No file IO, no LLM.
 */

// Shared with collectCitedRawNoteTargets — same line shape the scanner parses.
const MENTION_LINE_REGEX = /^[-*]\s+"([^"]+)"(?:\s*[—-]\s*\[\[([^\]]+)\]\])?\s*$/gm;

/**
 * Issue #496: unique primary-note paths cited from Mentions sections across
 * the wiki — the targets the grounding scanner must be able to see. Wiki-
 * internal `sources/` targets are skipped (the caller's map already holds
 * those pages); raw vault paths are normalized to keep their `.md`.
 */
export function collectCitedRawNoteTargets(
  pageMap: Map<string, ScannerPage>,
  wikiFolder: string,
  mentionsLabel: string = 'Mentions in Source',
): string[] {
  const targets = new Set<string>();
  for (const [path, page] of pageMap) {
    if (!path.startsWith(wikiFolder + '/')) continue;
    const mentionsBlock = extractMentionsSection(page.content, mentionsLabel);
    if (!mentionsBlock) continue;
    MENTION_LINE_REGEX.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = MENTION_LINE_REGEX.exec(mentionsBlock)) !== null) {
      const linkTarget = match[2]?.trim();
      if (!linkTarget) continue;
      const bareTarget = linkTarget.split('|')[0].trim();
      if (bareTarget.startsWith('sources/') || bareTarget.startsWith(wikiFolder + '/sources/')) continue;
      const { basePath } = splitMdExtension(bareTarget);
      targets.add(basePath + '.md');
    }
  }
  return [...targets];
}

export function scanQuoteGrounding(
  pageMap: Map<string, ScannerPage>,
  sourceMap: Map<string, ScannerPage>,
  wikiFolder: string,
  mentionsLabel: string = 'Mentions in Source',
): QuoteGroundingIssue[] {
  const issues: QuoteGroundingIssue[] = [];

  // E2/E3: pre-build source-body lookup + pre-normalize once for legacy fallback.
  // Avoids re-stripping frontmatter per quote and re-normalizing per source per quote.
  const sourceBodyMap = new Map<string, string>();
  const normalizedSourceBodies: string[] = [];
  for (const [p, s] of sourceMap) {
    const body = extractSourceBody(s.content);
    sourceBodyMap.set(p, body);
    normalizedSourceBodies.push(normalizeQuote(body));
  }

  for (const [path, page] of pageMap) {
    if (!path.startsWith(wikiFolder + '/')) continue;

    const mentionsBlock = extractMentionsSection(page.content, mentionsLabel);
    if (!mentionsBlock) continue;

    MENTION_LINE_REGEX.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = MENTION_LINE_REGEX.exec(mentionsBlock)) !== null) {
      const quote = match[1].trim();
      const linkTarget = match[2]?.trim();

      if (linkTarget) {
        // Strip any display-name suffix: [[path|name]] → path
        const bareTarget = linkTarget.split('|')[0].trim();
        // Current format: exact source link. Three supported target forms:
        //   1. wiki/sources/<slug>     → resolvedPath = `wiki/sources/<slug>.md`
        //      (legacy: `sources/<slug>` form was prepended with wikiFolder;
        //      preserve this for the existing call sites and tests).
        //   2. <raw-note-path>          → look up by raw vault path
        //      (Issue #244 — Mentions citations link to the original source
        //      note, which lives outside the wiki/ folder).
        let source: ScannerPage | undefined;
        let resolvedPath: string;

        const sourcesPrefix = wikiFolder + '/sources/';
        if (bareTarget.startsWith('sources/') || bareTarget.startsWith(sourcesPrefix)) {
          // Legacy wiki-internal sources/ path. Always prepend wikiFolder.
          const slug = bareTarget.replace(/^sources\//, '').replace(/^wiki\/sources\//, '');
          resolvedPath = `${wikiFolder}/sources/${slug}.md`;
          source = sourceMap.get(resolvedPath);
        } else {
          // Raw-note path. Try as-is, with and without .md.
          const { basePath, hasMd } = splitMdExtension(bareTarget);
          const candidates = [
            bareTarget,
            basePath + (hasMd ? '' : '.md'),
          ];
          resolvedPath = bareTarget;
          for (const p of candidates) {
            const found = sourceMap.get(p);
            if (found) {
              source = found;
              resolvedPath = p;
              break;
            }
          }
        }

        const body = source ? sourceBodyMap.get(source.path) ?? '' : '';
        const grounded = body ? isQuoteGrounded(quote, body) : false;
        if (!grounded) {
          issues.push({
            pagePath: path,
            sourcePath: resolvedPath,
            quote,
            hasSourceLink: true,
          });
        }
      } else {
        // Legacy format: accept if quote appears in any source file.
        // E3: pre-normalized once, so this is O(Q) not O(Q*S).
        const normalizedQuote = normalizeQuote(quote);
        const grounded = normalizedQuote.length > 0 &&
          normalizedSourceBodies.some(nb => nb.includes(normalizedQuote));
        if (!grounded) {
          issues.push({
            pagePath: path,
            quote,
            hasSourceLink: false,
          });
        }
      }
    }
  }

  issues.sort((a, b) => {
    const pathCmp = a.pagePath.localeCompare(b.pagePath);
    if (pathCmp !== 0) return pathCmp;
    return a.quote.localeCompare(b.quote);
  });

  return issues;
}

// ── Tag vocabulary violation scanner (Issue #85 v7) ───────────

export type TagViolationPageType = 'entity' | 'concept' | 'source';

export interface TagViolation {
  path: string;
  pageType: TagViolationPageType;
  title: string;
  currentTags: string[];
  invalidTags: string[];   // subset of currentTags that are NOT in the active vocabulary
}

/**
 * Issue #85 v7: programmatic tag-vocabulary audit. Pure function. Walks
 * the same pageMap used by the other Lint scanners and reports every
 * entity / concept / source page whose frontmatter `tags` array
 * contains at least one value that is not in the active vocabulary.
 *
 * Active vocabulary is resolved via the existing getActive*Tags
 * helpers so this scanner automatically tracks Issue #85 v6 settings
 * (default vs custom mode, plus the new static source-page taxonomy
 * VALID_SOURCE_TAGS).
 *
 * Returns an empty array when everything is clean. No file IO, no LLM.
 * Sort: by path, so the Lint report is deterministic.
 */
export function scanTagViolations(
  pageMap: Map<string, ScannerPage>,
  settings: LLMWikiSettings,
  vocabulary?: VocabularyLists,
): TagViolation[] {
  // One vocabulary (vocabulary.ts): the lint judges against the same lists
  // the prompt offers and the gate enforces. Without them, the settings list.
  const validEntity = new Set(vocabulary?.entities ?? getActiveEntityTags(settings));
  const validConcept = new Set(vocabulary?.concepts ?? getActiveConceptTags(settings));
  // A source page carries the form list next to the `Group/Value` view of the
  // vocabulary; the flat identity types belong to entity and concept pages.
  const validSource = new Set([
    ...getActiveSourceTags(settings),
    ...(vocabulary ? [...vocabulary.entities, ...vocabulary.concepts].filter(isDomainTag) : []),
  ]);
  const violations: TagViolation[] = [];

  for (const [path, page] of pageMap) {
    const fm = parseFrontmatter(page.content);
    if (!fm) continue;
    const pageType = fm.type as TagViolationPageType | 'comparison' | 'overview' | undefined;
    if (pageType !== 'entity' && pageType !== 'concept' && pageType !== 'source') continue;

    const validSet =
      pageType === 'entity' ? validEntity :
      pageType === 'concept' ? validConcept :
      validSource;

    // tags can be a string (YAML scalar) or array. parseFrontmatter
    // returns a string for scalar and string[] for array. Accept both.
    // (The runtime type is broad; tsc narrows it to never here, so we
    // explicitly cast to unknown then back to the union we actually
    // handle below.)
    const rawTags: unknown = (fm as Record<string, unknown>).tags;
    let currentTags: string[];
    if (Array.isArray(rawTags)) {
      currentTags = rawTags.map(t => String(t).trim()).filter(t => t.length > 0);
    } else if (typeof rawTags === 'string' && rawTags.length > 0) {
      currentTags = [rawTags.trim()];
    } else {
      currentTags = [];
    }

    // An empty list is a violation too: it is what the write gate leaves
    // behind when it stripped every tag the model wrote (69 of 903 pages on
    // one rebuild), and the retag runner is the only repair path that does
    // not re-ingest. Skipping it here made the gate's output invisible. The
    // domains axis may legitimately be empty; the identity value may not, and
    // `tags:` carries both — a page without any tag has no identity.
    const invalidTags = currentTags.filter(t => !validSet.has(t));
    if (invalidTags.length > 0 || currentTags.length === 0) {
      violations.push({
        path,
        pageType,
        title: typeof fm.title === 'string' ? fm.title : page.basename.replace(/\.md$/, ''),
        currentTags,
        invalidTags,
      });
    }
  }

  violations.sort((a, b) => a.path.localeCompare(b.path));
  return violations;
}

// ── Hub link density scanner (Issue #157 / #175, v1.23.0 P1-6) ──────────
// Re-exported from core/ because the scanner needs a Graph (wiki-link
// structure), which the other scanners don't. Keeping the
// implementation in core/ preserves the pure-function convention and
// makes the algorithm unit-testable without an Obsidian dependency.

export { scanHubLinkDensity, type HubLinkDensityIssue, type HubLinkDensityOptions } from '../../core/hub-link-distinctiveness';

// ── Crystallized-hub scanner (Issue #954, the wiring of #215) ────────────────

/**
 * A hub whose neighbourhood has interconnected, so its developmental role has
 * ended. **Report-only**: nothing is written, and the untag stays with the user.
 *
 * This is the wiring @DocTpoint specified on #215 — "one-shot via Lint Wiki,
 * report-only … surface crystallized candidates in the Lint Wiki report, leave
 * the actual untag to the user". Crystallization is slow and monotonic, so a
 * periodic run would buy nothing and the background cost would not come back.
 */
export interface CrystallizedHub {
  path: string;
  /** Undirected degree, the noise guard's input. */
  degree: number;
  /** Local clustering coefficient: how interconnected its neighbours are. */
  clustering: number;
  /** Clustering percentile within the assessed hub set, 0..1. */
  clusteringPercentile: number;
}

/**
 * Hubs that have crystallized, most crystallized first.
 *
 * `topN` is explicit and the caller reports it: the percentile is computed over
 * the assessed set, so a verdict whose meaning depends on an unstated constant
 * is a verdict nobody can read. A hub below the module's degree floor is
 * `building` and never reported — clustering variance scales with 1/degree.
 */
export function scanCrystallizedHubs(
  graph: import('../../core/build-graph').Graph,
  options: { topN: number; minInDegree?: number },
): CrystallizedHub[] {
  const adjacency = buildUndirectedAdjacency(graph.edges);
  const hubs = detectHubs(graph, { topN: options.topN, ...(options.minInDegree !== undefined ? { minInDegree: options.minInDegree } : {}) });
  const assessed = assessHubs(adjacency, hubs.map(h => h.node));
  return assessed
    .filter(a => a.verdict === 'crystallized')
    .map(a => ({
      path: a.id,
      degree: a.degree,
      clustering: a.clustering,
      clusteringPercentile: a.clusteringPercentile,
    }));
}

// ── Source drift scanner (Issue #220 Tier 0, read half) ──────────────────────

export interface SourceDriftIssue {
  /** Wiki source page whose stored fingerprint no longer matches. */
  sourcePage: string;
  /** Origin note (first listed, normalized) whose current body was compared. */
  note: string;
  storedHash: string;
  currentHash: string;
  /**
   * `links-only` when the body is unchanged apart from link paths (#677).
   *
   * A page move rewrites inbound links through Obsidian, so a note nobody touched gains
   * eight characters per link and its stored `contentHash` stops matching. The link
   * fingerprint tells that apart from an edit; the two findings carry different text
   * because they ask the user for different things.
   */
  kind: 'edited' | 'links-only';
}

/**
 * Detect source drift: a `sources/` page stores the `contentHash` of the note
 * body it was built from (#164). When the note is edited afterwards, nothing
 * re-reads that hash — the wiki silently keeps summarizing a body that no
 * longer exists (Issue #220, Tier 0). This scanner is the read half: recompute
 * the fingerprint of each origin note and flag mismatches.
 *
 * Report-only by design — a re-ingest is additive, so acting on drift
 * automatically would duplicate content rather than revise it. Conservative on
 * multi-source pages: the stored hash belongs to whichever note was written
 * last, so a page is only flagged when NO listed, readable note matches it.
 * Pages without a `contentHash` (pre-#164) and notes that cannot be read are
 * skipped — absence of evidence is not drift.
 */
export function scanSourceDrift(
  pageMap: Map<string, ScannerPage>,
  noteContents: Map<string, string>,
  wikiFolder: string,
): SourceDriftIssue[] {
  const issues: SourceDriftIssue[] = [];
  const sourcesPrefix = `${wikiFolder}/sources/`;

  for (const [path, page] of pageMap) {
    if (!path.startsWith(sourcesPrefix)) continue;
    const fm = parseFrontmatter(page.content);
    if (!fm) continue;
    const storedHash = (fm as Record<string, unknown>).contentHash;
    if (typeof storedHash !== 'string' || !storedHash) continue;

    // Canonical source pages carry a scalar `source_file:` wikilink
    // (generation.ts template); a `sources:` list only appears on pages
    // written through the entity/concept path. `originNoteRefs` reads the
    // scalar first and falls back to the list — reading only `sources:`
    // would make the scanner blind on every canonical page (found by
    // probing a real vault: 35/35 source pages carried source_file, none
    // sources:).
    const notePaths = originNoteRefs(fm);
    if (notePaths.length === 0) continue;

    const storedLinkHash = (fm as Record<string, unknown>).linkHash;
    let anyReadable = false;
    let anyMatch = false;
    let firstMismatch: { note: string; currentHash: string; kind: 'edited' | 'links-only' } | null = null;
    for (const notePath of notePaths) {
      const noteContent = noteContents.get(notePath);
      if (noteContent === undefined) continue;
      anyReadable = true;
      const body = extractBody(noteContent);
      const currentHash = hashBody(body);
      if (currentHash === storedHash) {
        anyMatch = true;
        break;
      }
      if (!firstMismatch) {
        // #677: a body that matches once link paths are reduced only moved its links.
        const linksOnly =
          typeof storedLinkHash === 'string' &&
          storedLinkHash !== '' &&
          hashBody(linkReducedBody(body)) === storedLinkHash;
        firstMismatch = { note: notePath, currentHash, kind: linksOnly ? 'links-only' : 'edited' };
      }
    }

    if (anyReadable && !anyMatch && firstMismatch) {
      issues.push({
        sourcePage: path,
        note: firstMismatch.note,
        storedHash,
        currentHash: firstMismatch.currentHash,
        kind: firstMismatch.kind,
      });
    }
  }
  return issues;
}

// ── Outdated page scanner (Issue #220) ─────────────────────────────────

export interface OutdatedPageIssue {
  /** Entity or concept page written from an older revision. */
  path: string;
  /** The `sources/<slug>` refs whose recorded revision differs from the source page's. */
  sources: string[];
}

/**
 * Pages written from a source revision other than the one the wiki holds now.
 *
 * `scanSourceDrift` compares the note with its source page, so it goes quiet once the
 * note is re-ingested. This compares the source page with the pages built from it: one
 * the re-ingest did not reach still carries the old revision. A source without a
 * recorded revision, or a source page without one, is unknown and not reported.
 */
export function scanOutdatedPages(pageMap: Map<string, ScannerPage>, wikiFolder: string): OutdatedPageIssue[] {
  const issues: OutdatedPageIssue[] = [];
  for (const [path, page] of pageMap) {
    if (!page.content.includes(SOURCE_REVISIONS_KEY)) continue;
    const fm = parseFrontmatter(page.content);
    if (!fm) continue;
    const sources: string[] = [];
    for (const [ref, recorded] of readSourceRevisions(fm)) {
      const sourcePage = pageMap.get(`${wikiFolder}/${ref}.md`);
      const current = sourcePage ? revisionOfSourcePage(sourcePage.content) : null;
      if (current !== null && current !== recorded) sources.push(ref);
    }
    if (sources.length > 0) issues.push({ path, sources });
  }
  return issues;
}

// ── Contradiction marker scanner (#575 read half) ──────────────────────

export interface ContradictionMarkerIssue {
  /** Wiki page carrying a non-empty `contradictions:` frontmatter list. */
  path: string;
  /** Source paths whose triage flagged a conflict with this page. */
  sources: string[];
}

/**
 * Surface pages whose frontmatter carries the `contradictions:` marker that
 * the merge triage stamps when it routes a conflicted rewrite (#575). The
 * marker module wrote the field for exactly this consumer ("Lint can later
 * scan this field to surface pages that need editorial review") — without
 * this scanner the durable half of the contradiction lane is write-only.
 *
 * Pure and IO-free: the marker accumulates across re-touches, so this is a
 * frontmatter read over the pages the lint already holds. A page leaves the
 * report when the user removes the marker after review — the inline
 * "Potential Contradiction" body block is NOT required to still exist (it
 * falls to section pruning on later rewrites; the frontmatter is the
 * durable signal).
 */
export function scanContradictionMarkers(
  pageMap: Map<string, ScannerPage>,
): ContradictionMarkerIssue[] {
  const issues: ContradictionMarkerIssue[] = [];
  for (const [path, page] of pageMap) {
    const fm = parseFrontmatter(page.content);
    if (!fm) continue;
    const raw = (fm as Record<string, unknown>)[CONTRADICTIONS_KEY];
    if (!Array.isArray(raw)) continue;
    const sources = raw.map(s => String(s).trim()).filter(s => s.length > 0);
    if (sources.length === 0) continue;
    issues.push({ path, sources });
  }
  return issues;
}
