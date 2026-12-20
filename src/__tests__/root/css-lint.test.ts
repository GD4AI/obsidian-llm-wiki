import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const SCRIPT = resolve(__dirname, '../../../scripts/css-lint.mjs');

function runLint(cssPath: string): { code: number; out: string } {
  try {
    const out = execFileSync(process.execPath, [SCRIPT, cssPath], { encoding: 'utf8', stdio: 'pipe' });
    return { code: 0, out };
  } catch (err) {
    const e = err as { status?: number; stdout?: string; stderr?: string };
    return { code: e.status ?? 1, out: `${e.stdout ?? ''}${e.stderr ?? ''}` };
  }
}

describe('css-lint — scoping and Obsidian review rules (#1133)', () => {
  it('passes against the repository styles.css', () => {
    const res = runLint(resolve(__dirname, '../../../styles.css'));
    expect(res.code).toBe(0);
    expect(res.out).toContain('0 violations');
  });

  it('rejects unprefixed top-level selectors', () => {
    const dir = mkdtempSync(join(tmpdir(), 'css-lint-'));
    try {
      const file = join(dir, 'bad.css');
      writeFileSync(file, '.modal-content { padding: 8px; }\n', 'utf8');
      const res = runLint(file);
      expect(res.code).toBe(1);
      expect(res.out).toContain('plugin-prefix-scoping');
      expect(res.out).toContain('.modal-content');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('allows plugin-prefixed selectors and :root / @media blocks', () => {
    const dir = mkdtempSync(join(tmpdir(), 'css-lint-'));
    try {
      const file = join(dir, 'good.css');
      writeFileSync(
        file,
        ':root { --llm-wiki-gap: 8px; }\n.llm-wiki-panel .inner { gap: var(--llm-wiki-gap); }\n@media (max-width: 600px) {\n  .llm-wiki-panel { padding: 4px; }\n}\n',
        'utf8',
      );
      const res = runLint(file);
      expect(res.code).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
