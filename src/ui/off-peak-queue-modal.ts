import { Modal, Notice, type App } from 'obsidian';
import type { OffPeakStatus } from '../schema/auto-maintain';
import { formatUtcClock } from '../core/schedule-window';
import { TEXTS } from '../texts';
import type { LLMWikiSettings } from '../types';
import { NOTICE_SHORT } from '../constants';
import { ConfirmModal } from './modals/ConfirmModal-class';

const MAX_VISIBLE_PATHS = 50;

export interface OffPeakQueueModalOptions {
  language: LLMWikiSettings['language'];
  getStatus: () => OffPeakStatus;
  getPaths: () => string[];
  onRunNow: () => void | Promise<void>;
  onClearQueue: () => number;
}

/**
 * Action and inspection modal opened when clicking the off-peak status-bar
 * badge while scheduled files are waiting (#295 / #1232).
 */
export class OffPeakQueueModal extends Modal {
  private readonly opts: OffPeakQueueModalOptions;

  constructor(app: App, opts: OffPeakQueueModalOptions) {
    super(app);
    this.opts = opts;
  }

  onOpen(): void {
    const { contentEl } = this;
    const t = TEXTS[this.opts.language];
    const status = this.opts.getStatus();
    const paths = this.opts.getPaths();

    contentEl.empty();
    contentEl.addClass('llm-wiki-off-peak-queue-modal');
    contentEl.createEl('h2', { text: t.offPeakModalTitle });

    const nextText = status.nextAllowedAt !== null
      ? formatUtcClock(status.nextAllowedAt)
      : '—';
    contentEl.createEl('p', {
      cls: 'llm-wiki-off-peak-queue-summary',
      text: t.offPeakModalSummary
        .replace('{count}', String(status.pendingCount))
        .replace('{time}', nextText),
    });

    if (status.dailyCap > 0) {
      contentEl.createEl('p', {
        cls: 'llm-wiki-off-peak-queue-meta',
        text: t.offPeakModalDailyCap
          .replace('{spent}', String(status.spentToday))
          .replace('{cap}', String(status.dailyCap)),
      });
    }

    if (status.pausedByCancel) {
      contentEl.createEl('p', {
        cls: 'llm-wiki-off-peak-queue-paused',
        text: t.offPeakPausedNotice
          .replace('{count}', String(status.pendingCount))
          .replace('{command}', t.cmdRunDeferredOffPeakNow),
      });
    }

    if (paths.length === 0) {
      contentEl.createEl('p', {
        cls: 'llm-wiki-off-peak-queue-empty',
        text: t.offPeakQueueEmptyNotice,
      });
    } else {
      const list = contentEl.createEl('ul', { cls: 'llm-wiki-off-peak-queue-list' });
      const visible = paths.slice(0, MAX_VISIBLE_PATHS);
      for (const path of visible) {
        list.createEl('li', { text: path });
      }
      if (paths.length > visible.length) {
        contentEl.createEl('p', {
          cls: 'llm-wiki-off-peak-queue-meta',
          text: t.offPeakModalMore.replace('{count}', String(paths.length - visible.length)),
        });
      }
    }

    const actions = contentEl.createDiv({ cls: 'llm-wiki-off-peak-queue-actions' });
    const runBtn = actions.createEl('button', {
      text: t.offPeakModalRunNow,
      cls: 'mod-cta',
    });
    runBtn.disabled = paths.length === 0;
    runBtn.addEventListener('click', () => {
      this.close();
      void this.opts.onRunNow();
    });

    const clearBtn = actions.createEl('button', {
      text: t.offPeakModalClear,
      cls: 'mod-warning',
    });
    clearBtn.disabled = paths.length === 0;
    clearBtn.addEventListener('click', () => {
      new ConfirmModal(this.app, {
        title: t.offPeakModalClear,
        body: t.offPeakModalSummary
          .replace('{count}', String(paths.length))
          .replace('{time}', nextText),
        confirmText: t.offPeakModalClear,
        cancelText: t.historyCloseButton,
        destructive: true,
        onChoice: (confirmed) => {
          if (!confirmed) return;
          const cleared = this.opts.onClearQueue();
          new Notice(
            t.offPeakModalClearedNotice.replace('{count}', String(cleared)),
            NOTICE_SHORT,
          );
          this.close();
        },
      }).open();
    });

    const closeBtn = actions.createEl('button', { text: t.historyCloseButton });
    closeBtn.addEventListener('click', () => this.close());
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
