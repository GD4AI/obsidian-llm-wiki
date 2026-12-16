// Issues #1129 and #1130 — contributing barrier, private wiki-link removal,
// Apache NOTICE vs CONTRIBUTORS split, DCO reconciliation, and Dependabot hygiene.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { parse as parseYaml } from 'yaml';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = join(__dirname, '..', '..', '..');

describe('Contributing & governance hygiene (#1129, #1130)', () => {
	it('contains zero private feedback_* or project_* wiki-links in git-tracked files (#1129)', () => {
		const tracked = execFileSync('git', ['ls-files'], { cwd: REPO_ROOT, encoding: 'utf8' })
			.split('\n')
			.filter(Boolean);

		const pattern = /\[\[(?:feedback_|project_)[^\]]+\]\]/g;
		const hits: string[] = [];
		for (const relPath of tracked) {
			if (/\.(?:png|webp|jpg|jpeg|gif|ico|pdf|zip)$/i.test(relPath)) continue;
			const fullPath = join(REPO_ROOT, relPath);
			if (!existsSync(fullPath)) continue;
			const content = readFileSync(fullPath, 'utf8');
			const matches = content.match(pattern);
			if (matches) {
				hits.push(`${relPath}: ${matches.join(', ')}`);
			}
		}

		expect(hits).toEqual([]);
	});

	it('documents English-first external PR workflow and removes unenforced DCO requirement in CONTRIBUTING.md (#1129, #1130)', () => {
		const contributing = readFileSync(join(REPO_ROOT, 'CONTRIBUTING.md'), 'utf8');

		expect(contributing).toMatch(/English-first/i);
		expect(contributing).toContain('CONTRIBUTORS.md');
		expect(contributing).not.toContain('Signed-off-by:');
		expect(contributing).not.toContain('Developer Certificate of Origin');
	});

	it('splits contributor credits into CONTRIBUTORS.md and keeps NOTICE focused on Apache-2.0 attribution (#1130)', () => {
		const notice = readFileSync(join(REPO_ROOT, 'NOTICE'), 'utf8');
		const contributorsPath = join(REPO_ROOT, 'CONTRIBUTORS.md');

		expect(existsSync(contributorsPath)).toBe(true);
		const contributors = readFileSync(contributorsPath, 'utf8');

		expect(notice).toContain('Apache License, Version 2.0');
		expect(notice).toContain('THIRD-PARTY-NOTICES.md');
		expect(notice).toContain('CONTRIBUTORS.md');
		expect(notice).not.toContain('CCRRAY-DESIGN');

		expect(contributors).toContain('DocTpoint');
		expect(contributors).toContain('Greener-Dalii');
		expect(contributors).toContain('CCRRAY-DESIGN');
		expect(contributors).toContain('weqoocu');
	});

	it('removes the obsolete TypeScript 6 ignore and updates the brace-expansion comment in .github/dependabot.yml (#1130)', () => {
		const raw = readFileSync(join(REPO_ROOT, '.github', 'dependabot.yml'), 'utf8');
		const pkg = JSON.parse(readFileSync(join(REPO_ROOT, 'package.json'), 'utf8')) as {
			overrides?: Record<string, string>;
		};
		const parsed = parseYaml(raw) as {
			updates?: Array<{
				'package-ecosystem'?: string;
				ignore?: Array<{ 'dependency-name'?: string }>;
			}>;
		};

		const npmUpdate = parsed.updates?.find(u => u['package-ecosystem'] === 'npm');
		const ignoredNames = (npmUpdate?.ignore ?? []).map(i => i['dependency-name']);

		expect(ignoredNames).not.toContain('typescript');
		expect(raw).not.toContain('brace-expansion 5.0.9');
		const pinnedBrace = pkg.overrides?.['brace-expansion'];
		expect(pinnedBrace).toBeTruthy();
		expect(raw).toContain(`brace-expansion ${pinnedBrace}`);
	});
});
