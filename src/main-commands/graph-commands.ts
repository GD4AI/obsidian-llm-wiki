// Open Obsidian's native graph view, already filtered to the wiki folder.
//
// The maintainer's problem: the graph ribbon icon opens the whole-vault graph,
// and seeing just the wiki means opening the graph settings and typing a path
// filter by hand every time. The filter is a saved setting (`graph.json` →
// `search`), and this command also merges tag `colorGroups` and upgrades
// untouched default `Forces` for clearer cluster separation (#1179).
//
// Three things this module is careful about.
//
// 1. **The graph plugin's options are not in the public API.** `app.internalPlugins`
//    is undocumented, so every access is feature-detected and every failure is a
//    Notice rather than an exception. A silent no-op would be worse: the user
//    clicks a ribbon icon and the graph opens unfiltered, which is the state they
//    were trying to escape.
// 2. **User-customized settings are preserved.** `search` is always updated;
//    `colorGroups` are merged non-destructively; `Forces` are upgraded only
//    when missing or still at Obsidian's untouched factory defaults (#1179).
// 3. **An already-open graph view is replaced, not reused.** A view reads the
//    options when it is constructed; whether a live view re-reads them after a
//    programmatic write is not documented and cannot be checked from a test. A
//    freshly opened view reads them by construction, so the result does not
//    depend on undocumented behaviour.
//
// What is NOT verified here: that a graph view constructed after this write
// applies the filter. Everything above is reachable from the code, but the last
// step needs a real vault. The command is therefore written to fail loudly.

import type { App, Plugin } from 'obsidian';
import { Notice } from 'obsidian';
import { getText } from '../core/i18n';
import {
  getActiveConceptTags,
  getActiveEntityTags,
} from '../core/tag-vocab';
import type { LLMWikiSettings } from '../types';

/** Subset of the graph plugin's options this module reads and updates. */
interface GraphOptionsLike {
  search?: string;
  /**
   * Typed `unknown` on the way in: the value comes from a JSON file the user can
   * edit, so it is validated by `mergeTagGroups` rather than trusted by the type.
   */
  colorGroups?: unknown;
  centerStrength?: unknown;
  repelStrength?: unknown;
  linkStrength?: unknown;
  linkDistance?: unknown;
}

/** Recommended Graph View forces for clearer cluster separation (#1179). */
export const DEFAULT_WIKI_GRAPH_FORCES = {
  centerStrength: 0.5,
  repelStrength: 20,
  linkStrength: 0.75,
  linkDistance: 500,
} as const;

/** Obsidian's built-in `.obsidian/graph.json` factory defaults. */
const OBSIDIAN_FACTORY_GRAPH_FORCES = {
  centerStrength: 0.518713248970312,
  repelStrength: 10,
  linkStrength: 1,
  linkDistance: 250,
} as const;

const FORCE_EPSILON = 1e-4;

function isUntouchedForce(value: unknown, factoryDefault: number): boolean {
  if (typeof value !== 'number' || !Number.isFinite(value)) return true;
  return Math.abs(value - factoryDefault) <= FORCE_EPSILON;
}

/**
 * Apply {@link DEFAULT_WIKI_GRAPH_FORCES} when all four force fields are either
 * missing or still equal to Obsidian's untouched factory defaults. If the user
 * customized even one slider, all four are left alone.
 */
export function applyDefaultGraphForces(options: GraphOptionsLike): boolean {
  const untouched =
    isUntouchedForce(options.centerStrength, OBSIDIAN_FACTORY_GRAPH_FORCES.centerStrength) &&
    isUntouchedForce(options.repelStrength, OBSIDIAN_FACTORY_GRAPH_FORCES.repelStrength) &&
    isUntouchedForce(options.linkStrength, OBSIDIAN_FACTORY_GRAPH_FORCES.linkStrength) &&
    isUntouchedForce(options.linkDistance, OBSIDIAN_FACTORY_GRAPH_FORCES.linkDistance);
  if (!untouched) return false;
  options.centerStrength = DEFAULT_WIKI_GRAPH_FORCES.centerStrength;
  options.repelStrength = DEFAULT_WIKI_GRAPH_FORCES.repelStrength;
  options.linkStrength = DEFAULT_WIKI_GRAPH_FORCES.linkStrength;
  options.linkDistance = DEFAULT_WIKI_GRAPH_FORCES.linkDistance;
  return true;
}

interface GraphPluginInstanceLike {
  options?: GraphOptionsLike;
}

interface GraphPluginRegistrationLike {
  enabled?: boolean;
  instance?: GraphPluginInstanceLike;
}

/** The sliver of `app.internalPlugins` this module needs. */
interface InternalPluginsLike {
  getPluginById?: (id: string) => GraphPluginRegistrationLike | null;
  plugins?: Record<string, GraphPluginRegistrationLike | undefined>;
}

/** The icon both entry points use. See `registerWikiGraph` for why not `graph`. */
const WIKI_GRAPH_ICON = 'book-open';

/** The graph view's type string, as Obsidian registers it. */
const GRAPH_VIEW_TYPE = 'graph';

/**
 * Files under the wiki folder that the plugin generates and maintains.
 *
 * They are excluded from the graph because they are not knowledge, and because
 * including them does not merely add a node — it changes the shape of the whole
 * picture.
 *
 * `index.md` links every page in the wiki, so in a graph whose node size is the
 * link count it becomes the largest node by an order of magnitude, and every
 * page acquires an edge to it. The result is a star with the table of contents
 * at the centre: the layout pulls toward that hub, clusters collapse, and the
 * actual relatedness between pages — the thing the graph exists to show — sits
 * underneath a link that only means "this page is listed in the index".
 *
 * That is the same reason the retrieval side treats hub link density as a
 * finding rather than a signal (#157 / #175): a link from a hub says nothing
 * about whether two ideas belong together. Showing the index in the graph would
 * make the picture argue the opposite of what the engine believes.
 *
 * `log.md` is excluded for a weaker version of the same reason: it is a run
 * record, appended to on every ingest, and its edges are "this run touched this
 * page" rather than "these pages relate".
 *
 * Add a generated file here and it leaves the graph; a user who wants to see one
 * can clear the filter in the graph settings.
 */
const GENERATED_WIKI_FILES = ['index.md', 'log.md'] as const;

/**
 * The search query that shows only the wiki folder.
 *
 * A quoted value, because a vault folder may contain spaces. `path:` matches the
 * path as a substring, so the trailing separator is what stops `wiki-archive/`
 * from matching a filter meant for `wiki/` — without it the operator would show
 * a folder the user did not ask for, which looks like the filter being ignored.
 *
 * A double quote cannot appear in a vault path on any platform Obsidian runs on,
 * so it is stripped rather than escaped: an escaped quote inside a search term
 * has no defined meaning, and this string is parsed by the search engine, not by
 * the file system.
 */
export function buildWikiGraphFilter(wikiFolder: string): string {
  const cleaned = wikiFolder.trim().replace(/^\/+|\/+$/g, '').replace(/"/g, '');
  // An empty folder is the vault root, and `path:""` matches nothing. The whole
  // vault is what an unfiltered graph already shows, so an empty filter is both
  // the correct result and the honest expression of "no folder configured".
  if (cleaned.length === 0) return '';
  // The inclusions first, then the exclusions: a reader of the filter string
  // reads it the way the search engine applies it, and a negation in front of
  // the term it negates is harder to check at a glance.
  const excluded = GENERATED_WIKI_FILES.map(file => `-path:"${cleaned}/${file}"`);
  return [`path:"${cleaned}/"`, ...excluded].join(' ');
}

/**
 * One entry of the graph plugin's `colorGroups`.
 *
 * `a` is an alpha multiplier and `rgb` an `0xRRGGBB` integer, which is the shape
 * the plugin stores — not CSS. The alpha has to be 1: the plugin multiplies it
 * against the node fill, so a lower value renders as a washed node that reads as
 * "no group matched" instead of as its own colour.
 */
export interface GraphColorGroup {
  query: string;
  color: { a: number; rgb: number };
}

/**
 * A colour for tag number `index`, distinct from every other index.
 *
 * The hue advances by the golden angle, which is the arrangement that keeps
 * consecutive values furthest apart on the wheel. A fixed palette is the obvious
 * alternative and it is the wrong one: with eleven custom tags and ten colours,
 * two tags share a colour, and that is the single outcome a legend cannot
 * survive — the reader sees a colour and cannot say which tag it means. Saturation
 * and lightness are fixed so no tag wins attention by being brighter.
 */
export function tagGroupColor(index: number): { a: number; rgb: number } {
  const hue = (index * 137.508) % 360;
  const saturation = 0.62;
  const lightness = 0.55;
  const c = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lightness - c / 2;
  const [r, g, b] =
    hue < 60 ? [c, x, 0]
      : hue < 120 ? [x, c, 0]
        : hue < 180 ? [0, c, x]
          : hue < 240 ? [0, x, c]
            : hue < 300 ? [x, 0, c]
              : [c, 0, x];
  const channel = (value: number): number => Math.round((value + m) * 255);
  return { a: 1, rgb: (channel(r) << 16) | (channel(g) << 8) | channel(b) };
}

/**
 * One colour group per tag the active vocabulary admits.
 *
 * The list comes from the settings, not from the pages. Reading the pages would
 * build a legend out of what has already been written, so a tag the user has
 * configured but not used yet would be missing, and its nodes would be the ones
 * that look ungrouped once it does appear.
 */
export function buildTagColorGroups(settings: LLMWikiSettings): GraphColorGroup[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  // `other` is the fallback in both vocabularies. Emitting it twice would paint
  // the same nodes with two colours and the later one would silently win.
  for (const tag of [...getActiveEntityTags(settings), ...getActiveConceptTags(settings)]) {
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tags.push(tag);
  }
  return tags.map((tag, index) => ({
    query: `["tags":${tag}]`,
    color: tagGroupColor(index),
  }));
}

/** The tag a group query targets, whichever of the accepted spellings it uses. */
function queryTag(query: string): string {
  const trimmed = query.trim();
  const propertyForm = /^\[\s*"?tags"?\s*:\s*"?([^"\]]+)"?\s*\]$/i.exec(trimmed);
  if (propertyForm) return propertyForm[1].trim().toLowerCase();
  const operatorForm = /^tag:\s*#?(.+)$/i.exec(trimmed);
  if (operatorForm) return operatorForm[1].trim().toLowerCase();
  return '';
}

/**
 * Add our groups to whatever the user already has.
 *
 * A group is kept when it is already there, including one the user coloured by
 * hand: this command's job is to make the legend exist, not to overrule a choice
 * made in the settings panel. An existing group is recognised under any of the
 * accepted spellings — `tag:#method` and `["tags":method]` select the same nodes,
 * so adding the second beside the first would paint them twice.
 */
export function mergeTagGroups(
  existing: unknown,
  ours: readonly GraphColorGroup[],
): { groups: GraphColorGroup[]; added: number } {
  const kept: GraphColorGroup[] = [];
  const groupedTags = new Set<string>();
  for (const entry of Array.isArray(existing) ? existing : []) {
    if (typeof entry !== 'object' || entry === null) continue;
    const { query, color } = entry as Partial<GraphColorGroup>;
    // An entry without a query matches nothing and cannot be kept, and writing it
    // back would carry forward something the plugin will not honour.
    if (typeof query !== 'string' || query.length === 0) continue;
    kept.push({ query, color: (color ?? tagGroupColor(0)) });
    const tag = queryTag(query);
    if (tag) groupedTags.add(tag);
  }
  const additions = ours.filter(group => !groupedTags.has(queryTag(group.query)));
  return { groups: [...kept, ...additions], added: additions.length };
}

/** The graph plugin's registration, or null when it is missing or disabled. */
export function readGraphPlugin(app: App): GraphPluginRegistrationLike | null {
  const internals = (app as unknown as { internalPlugins?: InternalPluginsLike }).internalPlugins;
  if (internals === undefined) return null;
  const byId = internals.getPluginById?.('graph');
  const registration = byId ?? internals.plugins?.graph;
  if (registration === undefined || registration === null) return null;
  // `enabled` is absent on some Obsidian builds; `instance` is the real signal,
  // because a disabled plugin has no instance to write to.
  if (registration.instance === undefined) return null;
  return registration;
}

export interface OpenWikiGraphDeps {
  readonly app: App;
  readonly wikiFolder: string;
  /**
   * The colour groups to merge in, or `undefined` to leave `colorGroups` alone.
   *
   * Separate from `wikiFolder` because they are built from settings the graph code
   * has no business reading, and a caller that only wants the filter should not
   * have to invent a vocabulary.
   */
  readonly tagGroups?: readonly GraphColorGroup[];
  readonly text: (key: string, vars?: { folder?: string; count?: string }) => string;
}

/**
 * Write the filter and open the view.
 *
 * Returns `true` when a graph view was opened, so a caller (and a test) can tell
 * a working invocation from one that only showed a Notice.
 */
export async function openWikiGraph(deps: OpenWikiGraphDeps): Promise<boolean> {
  const { app, text } = deps;
  const registration = readGraphPlugin(app);
  const options = registration?.instance?.options;
  if (options === undefined) {
    new Notice(text('graphPluginUnavailable'));
    return false;
  }

  const filter = buildWikiGraphFilter(deps.wikiFolder);
  options.search = filter;
  applyDefaultGraphForces(options);

  // `undefined` on the deps means "the caller has no tag vocabulary to offer".
  // Merging into what is already there keeps every group the user made, so the
  // command sets a legend instead of replacing one.
  let addedGroups = 0;
  if (deps.tagGroups !== undefined) {
    const merged = mergeTagGroups(options.colorGroups, deps.tagGroups);
    options.colorGroups = merged.groups;
    addedGroups = merged.added;
  }

  // Replace rather than focus: a live view may or may not re-read the options,
  // and a command whose result depends on an undocumented refresh path is a
  // command that works until it does not.
  for (const leaf of app.workspace.getLeavesOfType(GRAPH_VIEW_TYPE)) {
    leaf.detach();
  }
  const leaf = app.workspace.getLeaf('tab');
  await leaf.setViewState({ type: GRAPH_VIEW_TYPE, active: true });

  const applied = text('graphFilterApplied', { folder: deps.wikiFolder });
  // One Notice, not two: the filter and the legend are one action, and a second
  // message would push the first out of view before it was read.
  new Notice(
    addedGroups > 0
      ? `${applied}\n${text('graphTagGroupsApplied', { folder: '', count: String(addedGroups) })}`
      : applied,
  );
  return true;
}

/** The host shape `openWikiGraphForPlugin` needs — a plugin, narrowed. */
export interface WikiGraphHost {
  readonly app: App;
  readonly settings: LLMWikiSettings;
}

/**
 * Localized text with `{folder}` and `{count}` substituted.
 *
 * `getText` falls back to English and then to `undefined`, so a key that exists in
 * no locale reaches here as a non-string. Substituting into `undefined` throws
 * inside a command handler, and the user sees nothing at all — the failure is a
 * silent button, which is worse than a visible one. An empty string keeps the
 * Notice on screen with its real message.
 */
function localize(
  host: WikiGraphHost,
  key: string,
  vars?: { folder?: string; count?: string },
): string {
  const raw = getText(host.settings.language, key as Parameters<typeof getText>[1]);
  return (raw ?? '')
    .replace('{folder}', vars?.folder ?? '')
    .replace('{count}', vars?.count ?? '');
}

/** Wire the plugin's settings into {@link openWikiGraph}. */
export function openWikiGraphForPlugin(host: WikiGraphHost): Promise<boolean> {
  return openWikiGraph({
    app: host.app,
    wikiFolder: host.settings.wikiFolder ?? '',
    tagGroups: buildTagColorGroups(host.settings),
    text: (key, vars) => localize(host, key, vars),
  });
}

/** Register the command and the ribbon icon. */
export function registerWikiGraph(plugin: Plugin & WikiGraphHost, commandName: string): void {
  // Both entry points do the same thing: a user who knows the command palette
  // and a user who scans the ribbon are two habits, not two features.
  const run = () => { void openWikiGraphForPlugin(plugin); };
  // Not `graph` and not `git-fork`: Obsidian's own graph entry uses a node-and-
  // branch glyph, and a second identical one in the same ribbon means the user
  // has to click to find out which opens the vault. A book says "the wiki"; the
  // command name says the rest. `book-open` is a long-standing icon name, which
  // matters because an unknown name is a blank button, not an error.
  plugin.addCommand({
    id: 'open-wiki-graph',
    name: commandName,
    icon: WIKI_GRAPH_ICON,
    callback: run,
  });
  plugin.addRibbonIcon(WIKI_GRAPH_ICON, commandName, run);
}
