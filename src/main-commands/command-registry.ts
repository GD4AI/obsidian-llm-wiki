/**
 * v1.25.1 Phase C-PR3: Command registry — wires `addCommand`, ribbon
 * icons, status bar, and wiki-engine callbacks.
 *
 * Extracted from main.ts `onload()` to keep the plugin lifecycle
 * hook focused on manager construction and startup orchestration.
 *
 * This is a plain function, NOT a mixin — it takes the plugin
 * instance and applies side effects.
 *
 * Dedicated module to avoid circular deps with main.ts.
 */

import { Notice, TFile } from 'obsidian';
import type { Plugin } from 'obsidian';
import type { AutoMaintainManager, OffPeakStatus } from '../schema/auto-maintain';
import type { BatchProgress } from '../core/status-bar';
import type { IngestQueue } from '../core/ingest-queue';
import { getText } from '../core/i18n';
import { isIngestableSource } from '../core/folder-scope';
import { makeUserIgnorePredicate } from '../core/user-ignore';
import { formatUtcClock } from '../core/schedule-window';
import { buildIngestStatusBarText, composeStatusBarUpdate } from '../core/status-bar';
import { updateStatusBar } from './status-bar-dom';
import { TEXTS } from '../texts';
import { HistoryModal } from '../ui/history-modal';
import { OffPeakQueueModal } from '../ui/off-peak-queue-modal';
import { FolderSuggestModal } from '../ui/modals';
import { registerWikiGraph } from './graph-commands';
import { runReingestDriftedNotes } from './drifted-ingest-commands';
import { LLMWikiSettingTab } from '../ui/settings';
import { VIEW_TYPE_QUERY } from '../ui/query';

/** Minimal host interface — only what registerWikiCommands touches. */
export interface CommandRegistryHost extends Plugin {
  // The whole settings object, not a narrowed view of it: the graph command reads
  // the tag vocabulary from the same place the settings panel writes it, and a
  // narrowed host would force a second, parallel definition of "the settings".
  settings: import('../types').LLMWikiSettings;
  wikiEngine: import('../wiki/wiki-engine').WikiEngine;
  autoMaintainManager: AutoMaintainManager;
  ingestQueue: IngestQueue;
  batchProgress: BatchProgress | null;
  activeIngestFilename: string | undefined;
  ingestStatusBar: HTMLElement | null;
  selectSourceToIngest(): void;
  selectFolderToIngest(): void;
  /** #785 — rebuild the whole wiki from its sources with the current model. */
  startReindex(): void;
  requireLLMReady(): boolean;
  runBatchIngest(
    files: import('obsidian').TFile[],
    jobIds: string[],
    sourceLabel: string,
    run?: import('../types').ReindexRunState,
    options?: { skipExisting?: boolean; sourceSlugByPath?: Map<string, string> },
  ): Promise<void>;
  selectMultipleFilesToIngest(): void;
  ingestActiveFile(): void;
  queryWiki(): void;
  lintWiki(trigger?: 'auto' | 'manual'): void;
  clearPdfCache(): Promise<void>;
  migrateApiKeyToSettings(): Promise<void>;
}

/**
 * The three actions worth a permanent button.
 *
 * Ingest and Query were already here. The graph button earns its place because
 * Obsidian's own graph icon opens the whole vault: narrowing it means opening
 * the graph settings and typing a path filter by hand, which is the step this
 * button removes.
 */
function registerRibbonIcons(
  plugin: CommandRegistryHost,
  t: Record<string, string>,
): void {
  plugin.addRibbonIcon('sticker', t.cmdIngestActiveFile, () => { plugin.ingestActiveFile(); });
  plugin.addRibbonIcon('message-circle', t.cmdQueryWiki, () => { plugin.queryWiki(); });
  registerWikiGraph(plugin, t.cmdOpenWikiGraph);
}

export function registerWikiCommands(plugin: CommandRegistryHost): void {
  const t = (TEXTS as unknown as Record<string, Record<string, string>>)[plugin.settings.language];

  plugin.addCommand({
    id: 'ingest-source',
    name: t.cmdIngestSource,
    callback: () => plugin.selectSourceToIngest()
  });

  plugin.addCommand({
    id: 'ingest-folder',
    name: t.cmdIngestFolder,
    callback: () => plugin.selectFolderToIngest()
  });

  plugin.addCommand({
    id: 'reindex-sources',
    name: t.cmdReindexSources,
    callback: () => plugin.startReindex()
  });

  plugin.addCommand({
    id: 'reingest-drifted-notes',
    name: t.cmdReingestDriftedNotes,
    callback: () => { void runReingestDriftedNotes(plugin); },
  });

  plugin.addCommand({
    id: 'ingest-multiple-files',
    name: t.cmdIngestMultipleFiles,
    callback: () => plugin.selectMultipleFilesToIngest()
  });

  plugin.addCommand({
    id: 'query-wiki',
    name: t.cmdQueryWiki,
    callback: () => plugin.queryWiki()
  });

  plugin.addCommand({
    id: 'lint-wiki',
    name: t.cmdLintWiki,
    callback: () => plugin.lintWiki()
  });

  plugin.addCommand({
    id: 'regenerate-index',
    name: t.cmdRegenerateIndex,
    callback: () => {
      void (async () => {
        new Notice(getText(plugin.settings.language, 'regenerateIndexStarting'));
        try {
          await plugin.wikiEngine.generateIndexFromEngine();
          new Notice(getText(plugin.settings.language, 'regenerateIndexCompleted'));
        } catch (err) {
          console.error('Regenerate index failed:', err);
          new Notice(getText(plugin.settings.language, 'operationFailed') + (err instanceof Error ? err.message : String(err)));
        }
      })();
    }
  });

  plugin.addCommand({
    id: 'cancel-ingestion',
    name: t.cmdCancelIngestion,
    callback: () => {
      if (plugin.wikiEngine.isIngesting()) {
        plugin.wikiEngine.cancelIngestion();
      } else if (plugin.wikiEngine.isLintRunning()) {
        plugin.wikiEngine.cancelLint();
      }
    }
  });

  // Register native Page Preview hover source so Obsidian honors user modifier settings (#1225).
  plugin.registerHoverLinkSource?.(VIEW_TYPE_QUERY, {
    display: 'LLM Wiki Query',
    defaultMod: true,
  });

  plugin.addCommand({
    id: 'ingest-active-file',
    name: t.cmdIngestActiveFile,
    callback: () => plugin.ingestActiveFile()
  });

  plugin.addCommand({
    id: 'view-ingestion-history',
    name: t.cmdViewHistory,
    callback: () => {
      new HistoryModal(plugin.app, {
        language: plugin.settings.language,
        wikiFolder: plugin.settings.wikiFolder || 'wiki',
      }).open();
    }
  });

  plugin.addCommand({
    id: 'recreate-welcome-note',
    name: t.welcomeNoteRecreateCommand,
    callback: () => void plugin.autoMaintainManager.recreateWelcomeNote(),
  });

  plugin.addCommand({
    id: 'clear-pdf-cache',
    name: getText(plugin.settings.language, 'clearPdfCacheCommand'),
    icon: 'trash-2',
    callback: () => void plugin.clearPdfCache(),
  });

  plugin.addCommand({
    id: 'migrate-api-key-to-settings',
    name: getText(plugin.settings.language, 'apiKeyMigrateToSecretStorageButton'),
    callback: () => { void plugin.migrateApiKeyToSettings(); },
  });

  plugin.addCommand({
    id: 'queue-folder-off-peak',
    name: getText(plugin.settings.language, 'cmdQueueFolderOffPeak'),
    callback: () => {
      if (!plugin.settings.scheduleEnabled) {
        const title = getText(plugin.settings.language, 'offPeakEnableName');
        const runNow = getText(plugin.settings.language, 'cmdRunDeferredOffPeakNow');
        new Notice(`${title}: OFF (${runNow})`, 8000);
        return;
      }
      new FolderSuggestModal(plugin.app, plugin.settings.wikiFolder, (folder) => {
        const trimmed = folder.path.replace(/\/+$/, '');
        const isIgnored = makeUserIgnorePredicate(plugin.app.metadataCache);
        const files = plugin.app.vault.getMarkdownFiles().filter((file: TFile) =>
          isIngestableSource(
            file.path,
            trimmed,
            trimmed.length === 0,
            plugin.settings.wikiFolder,
            plugin.app.vault.configDir,
            isIgnored,
          ),
        );
        const { added, capped } = plugin.autoMaintainManager.queueFilesForOffPeak(files, { manual: true });
        const status = plugin.autoMaintainManager.getOffPeakStatus();
        const nextText = status.nextAllowedAt !== null ? formatUtcClock(status.nextAllowedAt) : '—';
        const baseMsg = status.pausedByCancel
          ? getText(plugin.settings.language, 'offPeakPausedNotice')
              .replace('{count}', String(status.pendingCount))
              .replace('{command}', getText(plugin.settings.language, 'cmdRunDeferredOffPeakNow'))
          : getText(plugin.settings.language, 'offPeakQueuedNotice')
              .replace('{count}', String(added))
              .replace('{pending}', String(status.pendingCount))
              .replace('{time}', nextText);
        new Notice(capped > 0 ? `${baseMsg} (+${capped} capped)` : baseMsg, 8000);
      }).open();
    },
  });

  plugin.addCommand({
    id: 'run-deferred-off-peak-now',
    name: getText(plugin.settings.language, 'cmdRunDeferredOffPeakNow'),
    callback: () => { void plugin.autoMaintainManager.runDeferredNow(); },
  });

  registerRibbonIcons(plugin, t);
  registerStatusBarAndCallbacks(plugin);
  plugin.addSettingTab(new LLMWikiSettingTab(plugin.app, plugin as never));
}

export function registerStatusBarAndCallbacks(plugin: CommandRegistryHost): void {
  const bar = plugin.addStatusBarItem();
  plugin.ingestStatusBar = bar;
  bar.addClass('llm-wiki-status-bar');
  bar.addClass('mod-clickable');
  bar.addClass('llm-wiki-status-bar-hidden');
  bar.setText('LLM wiki');
  bar.setAttr('role', 'button');
  bar.setAttr('tabindex', '0');
  bar.setAttr('aria-label', getText(plugin.settings.language, 'ingestionStatusBar'));

  const handleStatusBarActivate = (): void => {
    if (plugin.wikiEngine.isIngesting()) {
      plugin.wikiEngine.cancelIngestion();
    } else if (plugin.wikiEngine.isLintRunning()) {
      plugin.wikiEngine.cancelLint();
    } else if (
      plugin.settings.scheduleEnabled
      && (plugin.autoMaintainManager?.getOffPeakStatus().pendingCount ?? 0) > 0
    ) {
      new OffPeakQueueModal(plugin.app, {
        language: plugin.settings.language,
        getStatus: () => plugin.autoMaintainManager.getOffPeakStatus(),
        getPaths: () => plugin.autoMaintainManager.getDeferredPaths(),
        onRunNow: () => plugin.autoMaintainManager.runDeferredNow(),
        onClearQueue: () => plugin.autoMaintainManager.clearDeferredQueue(),
      }).open();
    }
  };
  bar.onclick = handleStatusBarActivate;
  bar.onkeydown = (evt: KeyboardEvent) => {
    if (evt.key === 'Enter' || evt.key === ' ') {
      evt.preventDefault();
      handleStatusBarActivate();
    }
  };

  plugin.wikiEngine.setIngestionCallbacks(
    (filename?: string) => {
      plugin.activeIngestFilename = filename;
      const label = getText(plugin.settings.language, 'ingestionStatusBar');
      if (plugin.ingestStatusBar) {
        const text = buildIngestStatusBarText(label, filename, plugin.batchProgress);
        updateStatusBar(plugin.ingestStatusBar, text, label, filename ?? '');
      }
    },
    () => {
      plugin.activeIngestFilename = undefined;
      if (plugin.ingestStatusBar) {
        plugin.ingestStatusBar.addClass('llm-wiki-status-bar-hidden');
      }
    }
  );

  plugin.wikiEngine.setLintCallbacks(
    (filename?: string) => {
      const label = getText(plugin.settings.language, 'lintStatusBar');
      if (plugin.ingestStatusBar) {
        const text = filename
          ? `${filename} · ${label}`
          : label;
        updateStatusBar(plugin.ingestStatusBar, text, label, filename ?? '');
      }
    },
    () => {
      if (plugin.ingestStatusBar) {
        plugin.ingestStatusBar.addClass('llm-wiki-status-bar-hidden');
      }
    }
  );

  plugin.wikiEngine.setStatusBarUpdateCallback(
    (text: string) => {
      if (plugin.ingestStatusBar) {
        const ingestLabel = getText(plugin.settings.language, 'ingestionStatusBar');
        const lintLabel = getText(plugin.settings.language, 'lintStatusBar');
        const isIngesting = plugin.wikiEngine.isIngesting();
        const isLintRunning = plugin.wikiEngine.isLintRunning();
        // B2 fix (v1.26.3 PATCH follow-up): route the granular progress
        // text through composeStatusBarUpdate so the always-visible
        // "click to cancel" base label is preserved.
        const composed = composeStatusBarUpdate({
          isIngesting,
          isLintRunning,
          ingestLabel,
          lintLabel,
          filename: plugin.activeIngestFilename,
          batch: plugin.batchProgress,
          updateText: text,
        });
        if (composed === null) {
          plugin.ingestStatusBar.addClass('llm-wiki-status-bar-hidden');
        } else {
          updateStatusBar(
            plugin.ingestStatusBar,
            composed,
            isIngesting ? ingestLabel : lintLabel,
            isIngesting ? (plugin.activeIngestFilename ?? '') : '',
          );
        }
      }
    }
  );

  plugin.autoMaintainManager?.setOffPeakStatusCallback((status: OffPeakStatus) => {
    if (!plugin.ingestStatusBar) return;
    if (plugin.wikiEngine.isIngesting() || plugin.wikiEngine.isLintRunning()) return;
    if (plugin.settings.scheduleEnabled && status.pendingCount > 0) {
      const label = status.pausedByCancel
        ? getText(plugin.settings.language, 'offPeakStatusBarPausedLabel')
            .replace('{count}', String(status.pendingCount))
            .replace('{command}', getText(plugin.settings.language, 'cmdRunDeferredOffPeakNow'))
        : getText(plugin.settings.language, 'offPeakStatusBarLabel')
            .replace('{count}', String(status.pendingCount))
            .replace('{time}', status.nextAllowedAt !== null ? formatUtcClock(status.nextAllowedAt) : '—');
      updateStatusBar(plugin.ingestStatusBar, label, label, '');
    } else {
      plugin.ingestStatusBar.addClass('llm-wiki-status-bar-hidden');
    }
  });
}
