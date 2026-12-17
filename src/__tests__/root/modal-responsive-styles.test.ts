// Issue #1156 — modal responsive layout, MultiFile truncation, and CSS hygiene.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const css = readFileSync(resolve('styles.css'), 'utf8');
const cssNoComments = css.replace(/\/\*[\s\S]*?\*\//g, '');

function rulesFor(selector: string): string[] {
  const bodies: string[] = [];
  const pattern = /([^{}]+)\{([^{}]*)\}/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(cssNoComments)) !== null) {
    const parts = match[1].split(',').map(part => part.trim());
    if (parts.includes(selector)) bodies.push(match[2]);
  }
  return bodies;
}

function mediaBlocksFor(query: string): string[] {
  const blocks: string[] = [];
  const headerRe = new RegExp(`@media\\s*\\(\\s*${query}\\s*\\)\\s*\\{`, 'g');
  let match: RegExpExecArray | null;
  while ((match = headerRe.exec(cssNoComments)) !== null) {
    const start = match.index + match[0].length;
    let depth = 1;
    let i = start;
    while (i < cssNoComments.length && depth > 0) {
      if (cssNoComments[i] === '{') depth++;
      else if (cssNoComments[i] === '}') depth--;
      i++;
    }
    if (depth === 0) blocks.push(cssNoComments.slice(start, i - 1));
  }
  return blocks;
}

describe('modal responsive & layout CSS contracts (#1156)', () => {
  it('does not hardcode min-width: 720px on SchemaDiffModal or MultiFileSuggestModal', () => {
    for (const sel of ['.llm-wiki-schema-diff-modal', '.llm-wiki-multi-file-modal']) {
      const rules = rulesFor(sel);
      expect(rules.length).toBeGreaterThan(0);
      expect(rules.some(body => body.includes('min-width: 720px'))).toBe(false);
    }
  });

  it('stacks dual-pane modals vertically with bounded flex heights on narrow viewports (max-width: 680px)', () => {
    const blocks = mediaBlocksFor('max-width:\\s*680px');
    expect(blocks.length).toBeGreaterThan(0);
    const combined = blocks.join('\n');
    expect(combined).toContain('.llm-wiki-schema-diff-panes');
    expect(combined).toContain('.llm-wiki-multi-file-panes');
    expect(combined).toContain('flex-direction: column');
    expect(combined).toContain('min-height: 0');
    expect(combined).toContain('.llm-wiki-multi-file-left');
    expect(combined).toContain('.llm-wiki-multi-file-right');
  });

  it('truncates long filenames in MultiFileSuggestModal with ellipsis', () => {
    const rules = rulesFor('.llm-wiki-multi-file-basename');
    expect(rules.length).toBe(1);
    expect(rules[0]).toContain('min-width: 0');
    expect(rules[0]).toContain('overflow: hidden');
    expect(rules[0]).toContain('text-overflow: ellipsis');
    expect(rules[0]).toContain('white-space: nowrap');
  });

  it('positions .llm-wiki-date-input relatively so its calendar indicator stays anchored', () => {
    const rules = rulesFor('.llm-wiki-date-input');
    expect(rules.length).toBe(1);
    expect(rules[0]).toContain('position: relative');
  });

  it('uses logical border-inline-start-color on report section severity variants', () => {
    for (const tone of ['is-success', 'is-warning', 'is-danger']) {
      const rules = rulesFor(`.llm-wiki-report-section.${tone}`);
      expect(rules.length).toBe(1);
      expect(rules[0]).toContain('border-inline-start-color');
      expect(rules[0]).not.toContain('border-left-color');
    }
  });
});
