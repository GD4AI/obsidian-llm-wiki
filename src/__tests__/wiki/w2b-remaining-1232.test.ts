import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildDuplicatePreview } from '../../ui/modals/duplicate-preview';
import { TEXTS } from '../../texts';

describe('Wave 2B-2 (#1232 remaining) — drifted checklist, duplicate preview, and Settings deep-link', () => {
  const root = process.cwd();

  it('adds selectable checklist support to ConfirmModal and wires it into drifted-note re-ingest (#1194)', () => {
    const confirm = readFileSync(join(root, 'src/ui/modals/ConfirmModal-class.ts'), 'utf8');
    expect(confirm).toContain('renderChecklist');
    expect(confirm).toContain('llm-wiki-confirm-checklist');
    expect(confirm).toContain('onSelectChoice');
    expect(confirm).toContain('confirmBtn.disabled = this.selected.size === 0');

    const drifted = readFileSync(join(root, 'src/main-commands/drifted-ingest-commands.ts'), 'utf8');
    expect(drifted).toContain('items: drifted.map');
    expect(drifted).toContain('onSelectChoice');
    expect(drifted).toContain('selectedFiles = drifted.filter');
    expect(drifted).not.toContain('void label;');
    expect(drifted).toContain('driftedIngestLabel');
  });

  it('previews duplicate pairs as a capped list with an incompleteness note', () => {
    const markdown = Array.from({ length: 12 }, (_, i) => `- [[a${i}]] and [[b${i}]] — same concept`).join('\n');
    expect(buildDuplicatePreview(markdown, 12)).toEqual({
      items: Array.from({ length: 10 }, (_, i) => `[[a${i}]] and [[b${i}]] — same concept`),
      hidden: 2,
    });
    expect(buildDuplicatePreview('- one\n* two', 2)).toEqual({ items: ['one', 'two'], hidden: 0 });
    expect(buildDuplicatePreview(undefined, 3)).toEqual({ items: [], hidden: 0 });

    const lintModal = readFileSync(join(root, 'src/ui/modals/LintReportModal-class.ts'), 'utf8');
    expect(lintModal).toContain('buildDuplicatePreview');
    expect(lintModal).toContain('previewItems: preview.items');
    expect(lintModal).toContain('t.lintMergePreviewMore');

    for (const [locale, t] of Object.entries(TEXTS)) {
      const note = (t as unknown as Record<string, string>).lintMergePreviewMore;
      expect(note, `${locale} missing lintMergePreviewMore`).toContain('{shown}');
      expect(note, `${locale} missing {total} in lintMergePreviewMore`).toContain('{total}');
    }

    const css = readFileSync(join(root, 'styles.css'), 'utf8');
    expect(css).toContain('.llm-wiki-confirm-preview');
    expect(css).toContain('.llm-wiki-confirm-preview-note');
    // The list holds at most 10 pairs. Raise the cap so the rows stay visible,
    // and frame the list so a shorter viewport still shows a scrollable area.
    expect(css).toMatch(/\.llm-wiki-confirm-preview\s*\{[^}]*max-height:\s*min\(440px, 60vh\)/);
    expect(css).toMatch(/\.llm-wiki-confirm-preview\s*\{[^}]*border:\s*1px solid var\(--background-modifier-border\)/);
  });

  it('adds an actionable Open Settings button to requireLLMReady() Notices', () => {
    const conn = readFileSync(join(root, 'src/main-commands/connection-commands.ts'), 'utf8');
    expect(conn).toContain('openSettingsAction');
    expect(conn).toContain('llm-wiki-notice-settings-link');
    expect(conn).toContain('openTabById');
  });
});
