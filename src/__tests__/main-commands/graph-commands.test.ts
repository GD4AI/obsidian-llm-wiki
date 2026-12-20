// The wiki graph command: the filter it writes, the plugin it reaches, and what
// it does when that plugin is not there.
//
// The production module talks to `app.internalPlugins`, which is undocumented.
// That is the reason for most of these tests: an undocumented surface has no
// compiler and no runtime guarantee, so every branch around it — missing
// container, missing plugin, disabled plugin, present plugin — is asserted
// rather than assumed. A silent failure here means the user clicks the ribbon
// icon and gets an unfiltered graph, which is the exact state the command exists
// to escape.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { App } from 'obsidian';
import { Notice } from 'obsidian';
import {
  applyDefaultGraphForces,
  buildWikiGraphFilter,
  buildTagColorGroups,
  DEFAULT_WIKI_GRAPH_FORCES,
  mergeTagGroups,
  openWikiGraph,
  openWikiGraphForPlugin,
  readGraphPlugin,
  registerWikiGraph,
} from '../../main-commands/graph-commands';

/** The suite's `Notice` double records what was constructed; it is not a spy. */
interface NoticeRecord { message: string }
const notices = (Notice as unknown as { instances: NoticeRecord[] }).instances;
const noticeMessages = (): string[] => notices.map(n => n.message);

const translate = (key: string, vars?: { folder?: string }): string => {
  if (key === 'graphFilterApplied') return `filtered:${vars?.folder ?? ''}`;
  return key;
};

interface StubLeaf {
  detach: () => void;
  setViewState: (state: { type: string; active?: boolean }) => Promise<void>;
}

function makeLeaf(): StubLeaf {
  return { detach: vi.fn(), setViewState: vi.fn().mockResolvedValue(undefined) };
}

interface AppStub {
  app: App;
  opened: StubLeaf;
  existing: StubLeaf[];
  options: { search?: string; other?: string };
}

function makeApp(over: { withInternals?: boolean; withInstance?: boolean } = {}): AppStub {
  const opened = makeLeaf();
  const existing = [makeLeaf()];
  const options: { search?: string; other?: string } = { search: 'old-filter', other: 'untouched' };
  const internals = over.withInternals === false
    ? undefined
    : {
        getPluginById: (id: string) => (id === 'graph'
          ? (over.withInstance === false ? { enabled: false } : { enabled: true, instance: { options } })
          : null),
      };
  const app = {
    internalPlugins: internals,
    workspace: {
      getLeavesOfType: () => existing,
      getLeaf: () => opened,
    },
  } as unknown as App;
  return { app, opened, existing, options };
}

describe('wiki graph — the filter string', () => {
  it('quotes the folder and keeps a trailing separator', () => {
    // The trailing slash is what stops `path:"wiki/"` from also matching a
    // `wiki-archive/` folder the user never asked for.
    expect(buildWikiGraphFilter('wiki')).toContain('path:"wiki/"');
  });

  it('excludes the generated files that are not knowledge', () => {
    // `index.md` links every page, so as a graph node it is the largest by an
    // order of magnitude and every page gains an edge to it. The picture becomes
    // a star with the table of contents at the centre, and the real relatedness
    // between pages hides under a link that only means "listed in the index".
    expect(buildWikiGraphFilter('wiki')).toBe(
      'path:"wiki/" -path:"wiki/index.md" -path:"wiki/log.md"',
    );
  });

  it('excludes them inside a nested folder too', () => {
    // A hard-coded `wiki/index.md` would stop working the moment the user moves
    // the folder, and the failure would be an invisible extra blob.
    expect(buildWikiGraphFilter('Notes/Wiki')).toBe(
      'path:"Notes/Wiki/" -path:"Notes/Wiki/index.md" -path:"Notes/Wiki/log.md"',
    );
  });

  it('puts every inclusion before every exclusion', () => {
    // The filter reads the way the search engine applies it, so a reader can
    // check it at a glance.
    const parts = buildWikiGraphFilter('wiki').split(' ');
    expect(parts[0].startsWith('path:')).toBe(true);
    expect(parts.filter(p => p.startsWith('-path:'))).toEqual([
      '-path:"wiki/index.md"',
      '-path:"wiki/log.md"',
    ]);
  });

  it('quotes a folder whose name contains a space', () => {
    expect(buildWikiGraphFilter('My Wiki')).toContain('path:"My Wiki/"');
  });

  it('strips the slashes a user may have typed around the setting', () => {
    expect(buildWikiGraphFilter('/wiki/')).toContain('path:"wiki/"');
    expect(buildWikiGraphFilter('  wiki  ')).toContain('path:"wiki/"');
  });

  it('yields an empty filter for an empty folder, because that is the vault root', () => {
    // `path:""` matches nothing, which would show an empty graph. No filter is
    // the whole vault, and that is what "no folder configured" means. The
    // exclusions go with it: without a folder there is no `index.md` to name.
    expect(buildWikiGraphFilter('')).toBe('');
    expect(buildWikiGraphFilter('   ')).toBe('');
    expect(buildWikiGraphFilter('/')).toBe('');
  });

  it('removes a quote rather than escaping it', () => {
    // A double quote cannot appear in a vault path, and a quote inside a search
    // term has no defined meaning — it would be parsed as the end of the string.
    expect(buildWikiGraphFilter('a"b')).toContain('path:"ab/"');
    expect(buildWikiGraphFilter('a"b')).toContain('-path:"ab/index.md"');
  });
});

describe('wiki graph — reaching the graph plugin', () => {
  it('returns the registration when the plugin is present', () => {
    const { app } = makeApp();
    expect(readGraphPlugin(app)?.instance?.options?.search).toBe('old-filter');
  });

  it('returns null when the internals container is absent', () => {
    // A future Obsidian build may rename or remove `app.internalPlugins`. The
    // command has to fail as a Notice, not as a TypeError.
    const { app } = makeApp({ withInternals: false });
    expect(readGraphPlugin(app)).toBeNull();
  });

  it('returns null when the graph plugin has no instance', () => {
    // A disabled core plugin has no instance to write to.
    const { app } = makeApp({ withInstance: false });
    expect(readGraphPlugin(app)).toBeNull();
  });

  it('reads the registration through the `plugins` map when there is no getter', () => {
    const options = { search: '' };
    const app = {
      internalPlugins: { plugins: { graph: { instance: { options } } } },
    } as unknown as App;
    expect(readGraphPlugin(app)?.instance?.options).toBe(options);
  });
});

describe('wiki graph — opening the view', () => {
  let lastNoticeIndex = 0;
  const newNotices = (): string[] => noticeMessages().slice(lastNoticeIndex);

  beforeEach(() => {
    // The double accumulates across the whole suite, so each case starts by
    // reading only what it added.
    lastNoticeIndex = notices.length;
  });

  it('writes the filter and nothing else', () => {
    // Groups, forces and display options are the user's. A filter is the one
    // field this command exists to set.
    const { app, options } = makeApp();
    return openWikiGraph({ app, wikiFolder: 'wiki', text: translate }).then(() => {
      expect(options.search).toBe('path:"wiki/" -path:"wiki/index.md" -path:"wiki/log.md"');
      expect(options.other).toBe('untouched');
    });
  });

  it('replaces an open graph view instead of reusing it', () => {
    // Whether a live view re-reads the options after a programmatic write is
    // undocumented. A new view reads them when it is constructed, so the result
    // does not depend on that behaviour.
    const { app, existing, opened } = makeApp();
    return openWikiGraph({ app, wikiFolder: 'wiki', text: translate }).then(() => {
      expect(existing[0].detach).toHaveBeenCalledTimes(1);
      expect(opened.setViewState).toHaveBeenCalledWith({ type: 'graph', active: true });
    });
  });

  it('reports success so a caller can tell a real open from a Notice', async () => {
    const { app } = makeApp();
    await expect(openWikiGraph({ app, wikiFolder: 'wiki', text: translate })).resolves.toBe(true);
  });

  it('tells the user the filter was applied, naming the folder', async () => {
    // The filter is persisted in the graph plugin's own settings, so the user
    // has to know it is there and how to undo it.
    const { app } = makeApp();
    await openWikiGraph({ app, wikiFolder: 'wiki', text: translate });
    expect(newNotices()).toEqual(['filtered:wiki']);
  });

  it('opens nothing and explains itself when the graph plugin is unavailable', async () => {
    const { app, opened, existing, options } = makeApp({ withInternals: false });
    await expect(openWikiGraph({ app, wikiFolder: 'wiki', text: translate })).resolves.toBe(false);
    expect(newNotices()).toEqual(['graphPluginUnavailable']);
    // Nothing is opened and nothing is written: half an action is worse than
    // none, because the user would see a graph and not know why it is unscoped.
    expect(opened.setViewState).not.toHaveBeenCalled();
    expect(existing[0].detach).not.toHaveBeenCalled();
    expect(options.search).toBe('old-filter');
  });

  it('writes an empty filter when no wiki folder is configured', async () => {
    const { app, options } = makeApp();
    await openWikiGraph({ app, wikiFolder: '', text: translate });
    expect(options.search).toBe('');
  });
});

describe('wiki graph — registration', () => {
  it('registers one command and one ribbon icon from the same name', () => {
    // Two habits, not two features: a user who knows the palette and a user who
    // scans the ribbon both have to reach the same action.
    const commands: Array<{ id: string; name: string; icon?: string }> = [];
    const ribbons: Array<{ icon: string; title: string; run: () => void }> = [];
    const plugin = {
      app: makeApp().app,
      settings: { language: 'en', wikiFolder: 'wiki' },
      addCommand: (cmd: { id: string; name: string; icon?: string }) => { commands.push(cmd); },
      addRibbonIcon: (icon: string, title: string, run: () => void) => { ribbons.push({ icon, title, run }); },
    };
    registerWikiGraph(plugin as unknown as Parameters<typeof registerWikiGraph>[0], 'Open wiki graph');
    expect(commands.length).toBe(1);
    expect(commands[0].id).toBe('open-wiki-graph');
    // Not `git-fork` and not `graph`: Obsidian's own graph entry uses the same
    // node-and-branch glyph, so a second identical icon in one ribbon makes the
    // user click to find out which one opens the whole vault.
    expect(commands[0].icon).toBe('book-open');
    expect(ribbons.length).toBe(1);
    expect(ribbons[0].icon).toBe('book-open');
    expect(ribbons[0].title).toBe('Open wiki graph');
  });

  it('reads the folder from the plugin settings at click time, not at registration', async () => {
    // The setting can change while the plugin runs. Reading it when the icon was
    // registered would open the folder configured at startup, and the user would
    // see a graph of a folder they moved away from.
    const options: { search?: string } = { search: '' };
    const host = {
      app: {
        internalPlugins: { getPluginById: () => ({ instance: { options } }) },
        workspace: { getLeavesOfType: () => [], getLeaf: () => makeLeaf() },
      } as unknown as App,
      settings: {
        language: 'en',
        wikiFolder: 'first',
        tagVocabularyMode: 'default',
        customEntityTags: '',
        customConceptTags: '',
      },
    } as unknown as Parameters<typeof openWikiGraphForPlugin>[0];
    await openWikiGraphForPlugin(host);
    expect(options.search).toContain('path:"first/"');

    (host.settings as unknown as { wikiFolder: string }).wikiFolder = 'second';
    await openWikiGraphForPlugin(host);
    expect(options.search).toContain('path:"second/"');
  });

});

describe('wiki graph — tag colour groups', () => {
  const settingsWith = (over: Record<string, unknown> = {}) => ({
    language: 'en',
    wikiFolder: 'wiki',
    tagVocabularyMode: 'default',
    customEntityTags: '',
    customConceptTags: '',
    ...over,
  }) as unknown as Parameters<typeof buildTagColorGroups>[0];

  it('groups every tag the active vocabulary admits', () => {
    // The vocabulary is the plugin's own, not a read of the pages: a tag the user
    // has configured but never used yet must still get a group, or the legend
    // arrives only after the first page that happens to carry it.
    const groups = buildTagColorGroups(settingsWith());
    const tags = groups.map(g => g.query);
    expect(tags).toContain('["tags":method]');
    expect(tags).toContain('["tags":person]');
    expect(tags).toContain('["tags":theory]');
  });

  it('uses the user vocabulary when the setting selects it', () => {
    const groups = buildTagColorGroups(settingsWith({
      tagVocabularyMode: 'custom',
      customEntityTags: 'paper, dataset',
      customConceptTags: 'algorithm',
    }));
    expect(groups.map(g => g.query)).toEqual([
      '["tags":paper]',
      '["tags":dataset]',
      '["tags":algorithm]',
    ]);
  });

  it('ignores the custom text while the mode is still default', () => {
    // The panel keeps the typed text when the user toggles back to Default. Using
    // it anyway would group by a vocabulary that is not in force.
    const groups = buildTagColorGroups(settingsWith({ customEntityTags: 'paper' }));
    expect(groups.map(g => g.query)).toContain('["tags":person]');
    expect(groups.map(g => g.query)).not.toContain('["tags":paper]');
  });

  it('groups a tag once, not once per vocabulary that lists it', () => {
    // `other` is the fallback in both lists. Two groups with the same query would
    // paint the same nodes twice and the later colour would win silently.
    const groups = buildTagColorGroups(settingsWith());
    const queries = groups.map(g => g.query);
    expect(new Set(queries).size).toBe(queries.length);
    expect(queries.filter(q => q === '["tags":other]').length).toBe(1);
  });

  it('gives every tag its own colour, past the length of any fixed palette', () => {
    // A palette of ten would silently repeat once a custom vocabulary names eleven
    // tags, and two tags sharing a colour is the one outcome a legend cannot
    // survive: the reader sees a colour and cannot say which tag it means.
    const groups = buildTagColorGroups(settingsWith({
      tagVocabularyMode: 'custom',
      customEntityTags: Array.from({ length: 24 }, (_, i) => `e${i}`).join(','),
      customConceptTags: '',
    }));
    // 24 custom entity tags plus the concept vocabulary, which falls back to its
    // defaults while the concept field is empty.
    expect(groups.length).toBeGreaterThan(24);
    const rgbs = groups.map(g => g.color.rgb);
    expect(new Set(rgbs).size).toBe(groups.length);
  });

  it('keeps every colour opaque', () => {
    // Obsidian multiplies the alpha against the node fill. A group below 1 renders
    // as a washed node that reads as "unmatched" rather than as its own colour.
    for (const group of buildTagColorGroups(settingsWith())) {
      expect(group.color.a).toBe(1);
    }
  });
});

describe('wiki graph — merging tag groups into existing ones', () => {
  const ours = [
    { query: '["tags":method]', color: { a: 1, rgb: 0x112233 } },
  ];

  it('keeps a group the user made', () => {
    const existing = [{ query: 'path:"journal"', color: { a: 1, rgb: 0xffffff } }];
    const { groups } = mergeTagGroups(existing, ours);
    expect(groups.map(g => g.query)).toContain('path:"journal"');
  });

  it('does not overwrite the colour of a tag the user already grouped', () => {
    // The user picked a colour for `method` by hand. Replacing it on every click
    // would make the graph look different each time the command ran.
    const existing = [{ query: '["tags":method]', color: { a: 1, rgb: 0xff0000 } }];
    const { groups, added } = mergeTagGroups(existing, ours);
    expect(added).toBe(0);
    expect(groups).toEqual(existing);
  });

  it('recognises the older tag syntax as the same tag', () => {
    // A user who wrote `tag:#method` before this command existed grouped the same
    // nodes. Adding `["tags":method]` beside it would paint them twice.
    for (const query of ['tag:#method', '[tags:method]', '["tags":"method"]']) {
      const { added } = mergeTagGroups([{ query, color: { a: 1, rgb: 0xff0000 } }], ours);
      expect(added, query).toBe(0);
    }
  });

  it('is idempotent: a second run adds nothing', () => {
    const first = mergeTagGroups([], ours);
    expect(first.added).toBe(1);
    const second = mergeTagGroups(first.groups, ours);
    expect(second.added).toBe(0);
    expect(second.groups).toEqual(first.groups);
  });

  it('treats a missing or malformed list as empty rather than throwing', () => {
    // `colorGroups` is not guaranteed to exist on a fresh install, and a settings
    // file edited by hand can hold anything.
    for (const value of [undefined, null, 'nonsense', 42, {}]) {
      const { groups, added } = mergeTagGroups(value, ours);
      expect(added).toBe(1);
      expect(groups.length).toBe(1);
    }
  });

  it('drops an entry that has no query, rather than writing it back', () => {
    const { groups } = mergeTagGroups([{ color: { a: 1, rgb: 1 } }], ours);
    expect(groups.length).toBe(1);
  });
});

describe('wiki graph — default Forces preset (#1179)', () => {
  it('applies the recommended preset when force fields are missing', () => {
    const options: Record<string, unknown> = { search: 'old' };
    const applied = applyDefaultGraphForces(options);
    expect(applied).toBe(true);
    expect(options).toMatchObject({
      centerStrength: 0.5,
      repelStrength: 20,
      linkStrength: 0.75,
      linkDistance: 500,
    });
  });

  it('upgrades Obsidian untouched factory defaults as a group', () => {
    const options: Record<string, unknown> = {
      centerStrength: 0.518713248970312,
      repelStrength: 10,
      linkStrength: 1,
      linkDistance: 250,
    };
    const applied = applyDefaultGraphForces(options);
    expect(applied).toBe(true);
    expect(options).toEqual(DEFAULT_WIKI_GRAPH_FORCES);
  });

  it('preserves all four forces when the user customized even one slider', () => {
    const custom = {
      centerStrength: 0.5,
      repelStrength: 15,
      linkStrength: 1,
      linkDistance: 250,
    };
    const options: Record<string, unknown> = { ...custom };
    const applied = applyDefaultGraphForces(options);
    expect(applied).toBe(false);
    expect(options).toEqual(custom);
  });

  it('is idempotent and leaves the applied preset untouched on repeat runs', () => {
    const options: Record<string, unknown> = {};
    expect(applyDefaultGraphForces(options)).toBe(true);
    expect(applyDefaultGraphForces(options)).toBe(false);
    expect(options).toEqual(DEFAULT_WIKI_GRAPH_FORCES);
  });

  it('wires default forces into openWikiGraph without touching unrelated options', async () => {
    const { app, options } = makeApp();
    await openWikiGraph({ app, wikiFolder: 'wiki', text: translate });
    expect(options).toMatchObject(DEFAULT_WIKI_GRAPH_FORCES);
    expect(options.other).toBe('untouched');
  });
});
