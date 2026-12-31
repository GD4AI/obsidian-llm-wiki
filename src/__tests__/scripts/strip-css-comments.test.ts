import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { stripCssComments } from '../../../scripts/strip-css-comments.mjs';

describe('stripCssComments (#1231)', () => {
  it('removes single-line and multi-line comments while preserving rules', () => {
    const input = [
      '/* header comment */',
      '.a {',
      '  /* inline',
      '     multi-line */',
      '  color: var(--text-normal); /* trailing */',
      '}',
    ].join('\n');
    const out = stripCssComments(input);
    expect(out).not.toContain('/*');
    expect(out).not.toContain('header comment');
    expect(out).not.toContain('multi-line');
    expect(out).not.toContain('trailing');
    expect(out).toContain('.a {');
    expect(out).toContain('color: var(--text-normal);');
    expect(stripCssComments(out)).toBe(out);
  });

  it('preserves comment-like sequences inside quoted strings and escaped quotes', () => {
    const input = '.b::before { content: "keep /* not a comment */ \\"still in string\\""; } /* drop */';
    const out = stripCssComments(input);
    expect(out).toContain('keep /* not a comment */');
    expect(out).toContain('\\"still in string\\"');
    expect(out).not.toContain('drop');
  });

  it('shrinks the real repository styles.css significantly without leaving open comments', () => {
    const css = readFileSync('styles.css', 'utf8');
    const stripped = stripCssComments(css);
    expect(Buffer.byteLength(stripped, 'utf8')).toBeLessThan(Buffer.byteLength(css, 'utf8') - 15000);
    expect(stripped).not.toContain('/* ');
  });
});
