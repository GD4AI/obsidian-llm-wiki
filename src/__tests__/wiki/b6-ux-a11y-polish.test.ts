import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('B6 (#1232) — WCAG button semantics, Label-in-Name, localized blur validation, and responsive CSS', () => {
  const root = process.cwd();

  it('uses native <button> with aria-label for copy button and turn dots', () => {
    const historyMsg = readFileSync(join(root, 'src/wiki/query-engine/renderers/history-message.ts'), 'utf8');
    expect(historyMsg).toContain("createEl('button'");
    expect(historyMsg).toContain("'aria-label': text.copy");

    const turnInd = readFileSync(join(root, 'src/wiki/turn-indicator.ts'), 'utf8');
    expect(turnInd).toContain("createEl('button'");
    expect(turnInd).toContain("'aria-label': ariaLabel");
  });

  it('adds aria-label to the Query composer textarea and preserves hero button accessible names', () => {
    const composer = readFileSync(join(root, 'src/wiki/query-engine/composer.ts'), 'utf8');
    expect(composer).toContain("'aria-label': opts.placeholder");

    const hero = readFileSync(join(root, 'src/ui/settings-sections/settings-hero.ts'), 'utf8');
    expect(hero).not.toContain("button.setAttribute('aria-label', description)");
  });

  it('replaces hardcoded English canonical-folder Notice with canonicalFoldersInvalid on blur', () => {
    const adv = readFileSync(join(root, 'src/ui/settings-sections/advanced-settings-section.ts'), 'utf8');
    expect(adv).toContain("tab.getText('canonicalFoldersInvalid')");
    expect(adv).toContain("addEventListener('blur'");
    expect(adv).not.toContain('Skipped folder(s) overlapping');
  });

  it('adds auto-fit grids, narrow-pane query padding, and prefers-reduced-motion in styles.css', () => {
    const css = readFileSync(join(root, 'styles.css'), 'utf8');
    expect(css).toContain('repeat(auto-fit, minmax(120px, 1fr))');
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    expect(css).toContain('padding-inline-end: 12px');
  });

  it('resets native <button> chrome on .llm-wiki-turn-dot and builds a Gemini-style popover list', () => {
    const css = readFileSync(join(root, 'styles.css'), 'utf8');
    expect(css).toContain('.llm-wiki-turn-indicator button.llm-wiki-turn-dot');
    expect(css).toContain('.llm-wiki-turn-popover-wrap');
    expect(css).toContain('.llm-wiki-turn-popover button.llm-wiki-turn-popover-item');
    expect(css).toMatch(/button\.llm-wiki-turn-dot\.clickable-icon\s*\{[^}]*appearance:\s*none;/);
    expect(css).toMatch(/button\.llm-wiki-turn-dot\.clickable-icon\s*\{[^}]*box-shadow:\s*none;/);
    expect(css).toMatch(/button\.llm-wiki-turn-dot\.clickable-icon\s*\{[^}]*background-color:\s*transparent;/);
    expect(css).toContain('button.llm-wiki-turn-dot::before');
    expect(css).toMatch(/button\.llm-wiki-turn-popover-item\.clickable-icon\s*\{[^}]*flex:\s*0 0 auto;/);
    expect(css).toMatch(/button\.llm-wiki-turn-popover-item\.clickable-icon\s*\{[^}]*overflow:\s*hidden;/);
    expect(css).toMatch(/\.llm-wiki-turn-indicator\s*\{[^}]*gap:\s*6px;/);
    expect(css).toMatch(/\.llm-wiki-turn-dot-wrapper\s*\{[^}]*height:\s*2px;/);

    const turnInd = readFileSync(join(root, 'src/wiki/turn-indicator.ts'), 'utf8');
    expect(turnInd).toContain('clickable-icon');
    expect(turnInd).toContain('aria-current');
    expect(turnInd).toContain('llm-wiki-turn-popover');
    expect(turnInd).toContain("ev.key === 'ArrowDown'");
  });
});
