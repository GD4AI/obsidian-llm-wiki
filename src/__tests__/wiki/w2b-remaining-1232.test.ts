import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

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
  });

  it('previews duplicate pairs inside LintReportModal Merge Duplicates confirmation', () => {
    const lintModal = readFileSync(join(root, 'src/ui/modals/LintReportModal-class.ts'), 'utf8');
    expect(lintModal).toContain('previewLines');
    expect(lintModal).toContain('.slice(0, 10)');
  });

  it('adds an actionable Open Settings button to requireLLMReady() Notices', () => {
    const conn = readFileSync(join(root, 'src/main-commands/connection-commands.ts'), 'utf8');
    expect(conn).toContain('openSettingsAction');
    expect(conn).toContain('llm-wiki-notice-settings-link');
    expect(conn).toContain('openTabById');
  });
});
