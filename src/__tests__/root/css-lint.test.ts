import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const SCRIPT = resolve(__dirname, '../../../scripts/css-lint.mjs');

function runLintContent(css: string): { code: number; out: string } {
  const dir = mkdtempSync(join(tmpdir(), 'css-lint-'));
  try {
    const file = join(dir, 'test.css');
    writeFileSync(file, css, 'utf8');
    const out = execFileSync(process.execPath, [SCRIPT, file], { encoding: 'utf8', stdio: 'pipe' });
    return { code: 0, out };
  } catch (err) {
    const e = err as { status?: number; stdout?: string; stderr?: string };
    return { code: e.status ?? 1, out: `${e.stdout ?? ''}${e.stderr ?? ''}` };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('css-lint — scoping and Obsidian review rules (#1133 / #1178)', () => {
  it('passes against the repository styles.css', () => {
    const out = execFileSync(process.execPath, [SCRIPT, resolve(__dirname, '../../../styles.css')], {
      encoding: 'utf8',
      stdio: 'pipe',
    });
    expect(out).toContain('0 violations');
  });

  it('rejects unprefixed top-level selectors', () => {
    const res = runLintContent('.modal-content { padding: 8px; }\n');
    expect(res.code).toBe(1);
    expect(res.out).toContain('plugin-prefix-scoping');
    expect(res.out).toContain('.modal-content');
  });

  it('rejects multi-line selector lists with an unprefixed entry', () => {
    const res = runLintContent('.modal-content,\n.llm-wiki-panel {\n  padding: 8px;\n}\n');
    expect(res.code).toBe(1);
    expect(res.out).toContain('.modal-content');
  });

  it('rejects an unprefixed selector when opening brace is on the next line', () => {
    const res = runLintContent('.modal-content\n{\n  padding: 8px;\n}\n');
    expect(res.code).toBe(1);
    expect(res.out).toContain('.modal-content');
  });

  it('rejects unprefixed selectors nested inside @media and @supports', () => {
    const mediaRes = runLintContent('@media (max-width: 600px) {\n  .modal-content { padding: 4px; }\n}\n');
    expect(mediaRes.code).toBe(1);
    expect(mediaRes.out).toContain('.modal-content');

    const supportsRes = runLintContent('@supports (display: grid) {\n  .modal-content { display: grid; }\n}\n');
    expect(supportsRes.code).toBe(1);
    expect(supportsRes.out).toContain('.modal-content');
  });

  it('rejects host-only scopes (.theme-dark, .is-mobile, :root descendant)', () => {
    expect(runLintContent('.theme-dark .modal-content { color: red; }\n').code).toBe(1);
    expect(runLintContent('.is-mobile .modal-content { color: red; }\n').code).toBe(1);
    expect(runLintContent(':root .modal-content { color: red; }\n').code).toBe(1);
  });

  it('allows valid plugin-prefixed selectors with commas inside :is() / :not()', () => {
    const res = runLintContent(
      ':root { --llm-wiki-gap: 8px; }\n' +
      '.llm-wiki-panel:is(.a, .b) { gap: var(--llm-wiki-gap); }\n' +
      '.llm-wiki-panel button:not(.a, .b) { padding: 4px; }\n' +
      '@media (max-width: 600px) {\n  .llm-wiki-panel { padding: 4px; }\n}\n' +
      '@keyframes llm-wiki-spin {\n  from { transform: rotate(0deg); }\n  to { transform: rotate(360deg); }\n}\n',
    );
    expect(res.code).toBe(0);
  });
});
