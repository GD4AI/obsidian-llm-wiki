import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { TFile, type App, type EventRef } from 'obsidian';
import { AutoMaintainManager } from '../../schema/auto-maintain';
import type { WikiEngine } from '../../wiki/wiki-engine';
import { DEFAULT_SETTINGS, type LLMWikiSettings } from '../../types';
import { queryLintCommands, type QueryLintHost } from '../../main-commands/query-lint-commands';

function makeVaultHarness() {
  const vaultHandlers = new Map<string, Array<(...args: unknown[]) => void>>();
  const metaHandlers = new Map<string, Array<(...args: unknown[]) => void>>();
  const offrefVault = vi.fn((ref: { event: string; fn: (...args: unknown[]) => void }) => {
    const list = vaultHandlers.get(ref.event);
    if (list) {
      const idx = list.indexOf(ref.fn);
      if (idx >= 0) list.splice(idx, 1);
    }
  });
  const offrefMeta = vi.fn((ref: { event: string; fn: (...args: unknown[]) => void }) => {
    const list = metaHandlers.get(ref.event);
    if (list) {
      const idx = list.indexOf(ref.fn);
      if (idx >= 0) list.splice(idx, 1);
    }
  });

  const app = {
    workspace: {
      onLayoutReady: (cb: () => void) => cb(),
    },
    vault: {
      configDir: '.obsidian',
      on: vi.fn((event: string, fn: (...args: unknown[]) => void) => {
        const list = vaultHandlers.get(event) ?? [];
        list.push(fn);
        vaultHandlers.set(event, list);
        return { event, fn } as unknown as EventRef;
      }),
      offref: offrefVault,
      getMarkdownFiles: () => [],
    },
    metadataCache: {
      on: vi.fn((event: string, fn: (...args: unknown[]) => void) => {
        const list = metaHandlers.get(event) ?? [];
        list.push(fn);
        metaHandlers.set(event, list);
        return { event, fn } as unknown as EventRef;
      }),
      offref: offrefMeta,
    },
  } as unknown as App;

  return { app, vaultHandlers, metaHandlers, offrefVault, offrefMeta };
}

function makeManager(app: App, settings: LLMWikiSettings, wikiEngine: WikiEngine) {
  const plugin = {
    registerEvent: vi.fn(),
    registerInterval: vi.fn((id: number) => id),
    saveData: vi.fn(async () => {}),
    llmClient: null,
  };
  return new AutoMaintainManager(app, settings, wikiEngine, plugin);
}

describe('A1 (#1221) — AutoMaintainManager lifecycle & concurrency safety', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('unregisters all 4 EventRefs on stopWatching and ignores stray callbacks', () => {
    const { app, vaultHandlers, metaHandlers, offrefVault, offrefMeta } = makeVaultHarness();
    const ingestSource = vi.fn(async () => {});
    const wikiEngine = {
      isIngesting: () => false,
      ingestSource,
      createBatchContext: () => ({}),
    } as unknown as WikiEngine;
    const settings: LLMWikiSettings = {
      ...DEFAULT_SETTINGS,
      language: 'en',
      wikiFolder: 'wiki',
      autoWatchSources: true,
      autoWatchMode: 'auto',
      watchedFolders: ['notes'],
      autoWatchDebounceMs: 50,
    };

    const mgr = makeManager(app, settings, wikiEngine);
    mgr.startWatching();
    expect(vaultHandlers.get('create')?.length).toBe(1);
    expect(vaultHandlers.get('rename')?.length).toBe(1);
    expect(vaultHandlers.get('modify')?.length).toBe(1);
    expect(metaHandlers.get('resolved')?.length).toBe(1);

    // Grab the callback before stopWatching simulates a stray event already queued.
    const strayModify = vaultHandlers.get('modify')![0];

    mgr.stopWatching();
    expect(offrefVault).toHaveBeenCalledTimes(3);
    expect(offrefMeta).toHaveBeenCalledTimes(1);
    expect(vaultHandlers.get('modify')?.length).toBe(0);
    expect(metaHandlers.get('resolved')?.length).toBe(0);

    // Even if a stray callback fires after stopWatching, nothing is queued or ingested.
    const file = new TFile();
    file.path = 'notes/a.md';
    strayModify(file);
    vi.advanceTimersByTime(10_000);
    expect(ingestSource).not.toHaveBeenCalled();
  });

  it('does not invoke ingestSource concurrently when wikiEngine.isIngesting() is true', async () => {
    const { app, vaultHandlers } = makeVaultHarness();
    const ingestSource = vi.fn(async () => {});
    let busy = true;
    const wikiEngine = {
      isIngesting: () => busy,
      ingestSource,
      createBatchContext: () => ({}),
    } as unknown as WikiEngine;
    const settings: LLMWikiSettings = {
      ...DEFAULT_SETTINGS,
      language: 'en',
      wikiFolder: 'wiki',
      autoWatchSources: true,
      autoWatchMode: 'auto',
      watchedFolders: ['notes'],
      autoWatchDebounceMs: 50,
      scheduleEnabled: false,
    };

    const mgr = makeManager(app, settings, wikiEngine);
    mgr.startWatching();
    const file = new TFile();
    file.path = 'notes/a.md';
    vaultHandlers.get('modify')![0](file);

    await vi.advanceTimersByTimeAsync(100);
    expect(ingestSource).not.toHaveBeenCalled();

    // Once ingest completes, the deferred file drains on the next debounce tick.
    busy = false;
    await vi.advanceTimersByTimeAsync(500);
    expect(ingestSource).toHaveBeenCalledTimes(1);
  });

  it('guards lintWiki against overlapping concurrent runs', async () => {
    let lintRunning = false;
    const startLintOperation = vi.fn(() => {
      lintRunning = true;
      return new AbortController().signal;
    });
    const endLintOperation = vi.fn(() => {
      lintRunning = false;
    });
    const host: QueryLintHost = {
      app: {
        vault: { getMarkdownFiles: () => [] },
        workspace: { getLeavesOfType: () => [] },
      } as unknown as App,
      settings: { ...DEFAULT_SETTINGS, language: 'en' },
      llmClient: null,
      wikiEngine: {
        isLintRunning: () => lintRunning,
        startLintOperation,
        endLintOperation,
        buildSystemPrompt: () => '',
      } as unknown as WikiEngine,
      requireLLMReady: () => true,
      suggestSchemaUpdate: async () => {},
    };

    // Simulate an already-running lint.
    lintRunning = true;
    await queryLintCommands.lintWiki.call(host, 'auto');
    expect(startLintOperation).not.toHaveBeenCalled();
    expect(endLintOperation).not.toHaveBeenCalled();
  });
});
