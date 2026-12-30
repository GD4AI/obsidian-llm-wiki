import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('#1232 A11y — Select all outside <summary> & Settings focus restoration', () => {
  const root = process.cwd();

  it('places the folder Select all button outside <summary> in MultiFileSuggestModal', () => {
    const src = readFileSync(join(root, 'src/ui/modals/MultiFileSuggestModal-class.ts'), 'utf8');
    expect(src).not.toContain("summary.createEl('button'");
    expect(src).toContain('llm-wiki-multi-file-folder-actions');
    expect(src).toContain("type: 'button'");
  });

  it('saves and restores keyboard focus across Settings display() rebuilds', () => {
    const src = readFileSync(join(root, 'src/ui/settings.ts'), 'utf8');
    expect(src).toContain('captureFocusAnchor');
    expect(src).toContain('restoreFocusAnchor');
  });
});
