import { describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { installObsidianDomHelpers } from '../__support__/dom-helpers';

const dom = new JSDOM('<!doctype html><html><body></body></html>');
installObsidianDomHelpers(
  { HTMLElement: dom.window.HTMLElement, Document: dom.window.Document },
  dom.window.document,
);

const notices = vi.hoisted(() => [] as string[]);
const openedModals = vi.hoisted(() => [] as unknown[]);

vi.mock('obsidian', () => {
  class Modal {
    app: unknown;
    contentEl: HTMLElement;
    closed = false;
    constructor(app: unknown) {
      this.app = app;
      this.contentEl = dom.window.document.createElement('div');
    }
    open() {
      openedModals.push(this);
      (this as unknown as { onOpen?: () => void }).onOpen?.();
    }
    close() {
      this.closed = true;
      (this as unknown as { onClose?: () => void }).onClose?.();
    }
  }
  class Notice {
    constructor(msg: string) { notices.push(msg); }
  }
  return {
    App: class {},
    Modal,
    Notice,
    Plugin: class {},
    TFile: class {},
    TFolder: class {},
    TAbstractFile: class {},
    FuzzySuggestModal: class {},
    SuggestModal: class {},
    ItemView: class {},
    MarkdownView: class {},
    PluginSettingTab: class {},
    Setting: class {},
    Component: class {},
    normalizePath: (p: string) => p,
    Platform: { isMobile: false, isDesktop: true },
  };
});

import type { App } from 'obsidian';
import { OffPeakQueueModal } from '../../ui/off-peak-queue-modal';
import { registerStatusBarAndCallbacks, type CommandRegistryHost } from '../../main-commands/command-registry';

describe('OffPeakQueueModal (#295 / #1232)', () => {
  it('renders summary, daily cap, paused notice, capped list, and triggers Run now / Clear queue', () => {
    notices.length = 0;
    const onRunNow = vi.fn();
    const onClearQueue = vi.fn(() => 55);
    const paths = Array.from({ length: 55 }, (_, i) => `sources/note-${i}.md`);

    const modal = new OffPeakQueueModal({} as App, {
      language: 'en',
      getStatus: () => ({
        pendingCount: 55,
        waitingForWindow: true,
        nextAllowedAt: Date.UTC(2026, 0, 1, 4, 0),
        spentToday: 3,
        dailyCap: 10,
        errors: [],
        pausedByCancel: true,
      }),
      getPaths: () => paths,
      onRunNow,
      onClearQueue,
    });
    modal.open();

    expect(modal.contentEl.textContent).toContain('55 file(s) queued');
    expect(modal.contentEl.textContent).toContain('Daily budget: 3/10 (UTC)');
    expect(modal.contentEl.textContent).toContain('paused after cancel');
    expect(modal.contentEl.querySelectorAll('li')).toHaveLength(50);
    expect(modal.contentEl.textContent).toContain('…and 5 more');

    const buttons = [...modal.contentEl.querySelectorAll('button')];
    buttons[0].click();
    expect(onRunNow).toHaveBeenCalledTimes(1);
    expect((modal as unknown as { closed: boolean }).closed).toBe(true);

    modal.open();
    openedModals.length = 0;
    const buttons2 = [...modal.contentEl.querySelectorAll('button')];
    buttons2[1].click();
    expect(onClearQueue).not.toHaveBeenCalled();
    expect(openedModals).toHaveLength(1);
    const confirmModal = openedModals[0] as { contentEl: HTMLElement };
    const confirmButtons = [...confirmModal.contentEl.querySelectorAll('button')];
    // Confirm button is the destructive button inside ConfirmModal.
    const destructiveBtn = confirmButtons.find(b => b.classList.contains('mod-warning')) ?? confirmButtons[1];
    destructiveBtn.click();
    expect(onClearQueue).toHaveBeenCalledTimes(1);
    expect(notices.some(n => n.includes('Cleared 55 queued file(s).'))).toBe(true);
  });

  it('opens OffPeakQueueModal when clicking or pressing Enter on the idle off-peak status bar', () => {
    openedModals.length = 0;
    const bar = {
      onclick: null as (() => void) | null,
      onkeydown: null as ((evt: KeyboardEvent) => void) | null,
      addClass: () => {},
      removeClass: () => {},
      setText: () => {},
      empty: () => {},
      createSpan: () => ({}),
      setAttr: () => {},
    };
    const host = {
      app: {} as App,
      settings: { language: 'en', scheduleEnabled: true },
      batchProgress: null,
      activeIngestFilename: undefined,
      ingestStatusBar: null,
      addStatusBarItem: () => bar,
      wikiEngine: {
        isIngesting: () => false,
        isLintRunning: () => false,
        cancelIngestion: vi.fn(),
        cancelLint: vi.fn(),
        setIngestionCallbacks: () => {},
        setLintCallbacks: () => {},
        setStatusBarUpdateCallback: () => {},
      },
      autoMaintainManager: {
        setOffPeakStatusCallback: () => {},
        getOffPeakStatus: () => ({
          pendingCount: 2,
          waitingForWindow: true,
          nextAllowedAt: null,
          spentToday: 0,
          dailyCap: 0,
          errors: [],
          pausedByCancel: false,
        }),
        getDeferredPaths: () => ['sources/a.md', 'sources/b.md'],
        runDeferredNow: vi.fn(),
        clearDeferredQueue: vi.fn(() => 2),
      },
    } as unknown as CommandRegistryHost;

    registerStatusBarAndCallbacks(host);
    bar.onclick?.();
    expect(openedModals).toHaveLength(1);
    bar.onkeydown?.({ key: 'Enter', preventDefault: vi.fn() } as unknown as KeyboardEvent);
    expect(openedModals).toHaveLength(2);
  });
});
