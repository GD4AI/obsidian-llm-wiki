// ConfirmModal — small yes/no confirmation modal (#164).
//
// `onChoice` fires exactly once:
//   - true on confirm
//   - false on cancel / Escape / dismiss / onClose.
//
// Extracted from the original `src/ui/modals.ts` god file (PR split).
// No behavior change — pure code movement.

import { App, Modal } from 'obsidian';

export interface ConfirmModalItem {
  id: string;
  label: string;
  checked?: boolean;
}

export class ConfirmModal extends Modal {
  private decided = false;
  private readonly selected = new Set<string>();

  constructor(
    app: App,
    private opts: {
      title: string;
      body: string;
      /** Optional row list rendered under the body (e.g. duplicate pairs). */
      previewItems?: readonly string[];
      /** Optional muted note under the list, e.g. when the list is capped. */
      previewNote?: string;
      confirmText: string;
      cancelText: string;
      destructive?: boolean;
      items?: readonly ConfirmModalItem[];
      selectAllText?: string;
      deselectAllText?: string;
      onChoice: (confirmed: boolean) => void;
      onSelectChoice?: (selectedIds: string[] | null) => void;
    }
  ) {
    super(app);
    for (const item of opts.items ?? []) {
      if (item.checked !== false) this.selected.add(item.id);
    }
  }

  onOpen() {
    this.contentEl.createEl('h2', { text: this.opts.title });
    this.contentEl.createEl('p', { text: this.opts.body });
    if (this.opts.previewItems && this.opts.previewItems.length > 0) {
      const list = this.contentEl.createEl('ul', { cls: 'llm-wiki-confirm-preview' });
      for (const item of this.opts.previewItems) list.createEl('li', { text: item });
    }
    if (this.opts.previewNote) {
      this.contentEl.createEl('p', {
        cls: 'llm-wiki-confirm-preview-note',
        text: this.opts.previewNote,
      });
    }
    let confirmBtn: HTMLButtonElement | null = null;
    const syncConfirmDisabled = () => {
      if (confirmBtn && this.opts.items && this.opts.items.length > 0) {
        confirmBtn.disabled = this.selected.size === 0;
      }
    };
    if (this.opts.items && this.opts.items.length > 0) {
      this.renderChecklist(this.opts.items, syncConfirmDisabled);
    }
    const btnRow = this.contentEl.createDiv({ cls: 'llm-wiki-confirm-actions' });
    btnRow.createEl('button', { text: this.opts.cancelText })
      .addEventListener('click', () => this.decide(false));
    confirmBtn = btnRow.createEl('button', {
      text: this.opts.confirmText,
      cls: `${this.opts.destructive ? 'mod-warning' : 'mod-cta'} llm-wiki-confirm-action-primary`,
    });
    confirmBtn.addEventListener('click', () => this.decide(true));
    syncConfirmDisabled();
  }

  private renderChecklist(items: readonly ConfirmModalItem[], onChange: () => void): void {
    const checkboxes: HTMLInputElement[] = [];
    const header = this.contentEl.createDiv({ cls: 'llm-wiki-confirm-checklist-header' });
    const countEl = header.createSpan({
      cls: 'llm-wiki-confirm-checklist-count',
      text: `${this.selected.size}/${items.length}`,
    });
    const toggleBtn = header.createEl('button', {
      cls: 'llm-wiki-confirm-checklist-toggle',
      text: this.selected.size === items.length
        ? (this.opts.deselectAllText ?? 'Deselect all')
        : (this.opts.selectAllText ?? 'Select all'),
      attr: { type: 'button' },
    });
    const list = this.contentEl.createDiv({ cls: 'llm-wiki-confirm-checklist' });
    const syncHeader = () => {
      countEl.setText(`${this.selected.size}/${items.length}`);
      toggleBtn.setText(
        this.selected.size === items.length
          ? (this.opts.deselectAllText ?? 'Deselect all')
          : (this.opts.selectAllText ?? 'Select all'),
      );
      onChange();
    };
    toggleBtn.addEventListener('click', () => {
      const selectAll = this.selected.size < items.length;
      checkboxes.forEach((cb, idx) => {
        cb.checked = selectAll;
        if (selectAll) this.selected.add(items[idx].id);
        else this.selected.delete(items[idx].id);
      });
      syncHeader();
    });
    items.forEach((item) => {
      const row = list.createEl('label', { cls: 'llm-wiki-confirm-checklist-row' });
      const cb = row.createEl('input', { type: 'checkbox' });
      cb.checked = this.selected.has(item.id);
      cb.addEventListener('change', () => {
        if (cb.checked) this.selected.add(item.id);
        else this.selected.delete(item.id);
        syncHeader();
      });
      row.createSpan({ text: item.label, cls: 'llm-wiki-confirm-checklist-label' });
      checkboxes.push(cb);
    });
  }

  private decide(confirmed: boolean) {
    this.decided = true;
    if (this.opts.onSelectChoice) {
      this.opts.onSelectChoice(confirmed ? [...this.selected] : null);
    } else {
      this.opts.onChoice(confirmed);
    }
    this.close();
  }

  onClose() {
    this.contentEl.empty();
    // Escape / X / click-outside → treat as cancel, exactly once.
    if (!this.decided) {
      this.decided = true;
      if (this.opts.onSelectChoice) this.opts.onSelectChoice(null);
      else this.opts.onChoice(false);
    }
  }
}
