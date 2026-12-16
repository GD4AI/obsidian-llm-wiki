// Issue #1127 — verify repository security policy, private Code of Conduct
// reporting path, PR template, CODEOWNERS, and structured YAML issue forms.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = join(__dirname, '..', '..', '..');
const ISSUE_TEMPLATES_DIR = join(REPO_ROOT, '.github', 'ISSUE_TEMPLATE');

const VALID_REPO_LABELS = new Set([
	'bug',
	'dependencies',
	'docs',
	'documentation',
	'duplicate',
	'enhancement',
	'future work',
	'github_actions',
	'good first issue',
	'help wanted',
	'invalid',
	'javascript',
	'question',
	'refactor',
	'wontfix',
]);

describe('Repository governance files and GitHub templates (#1127)', () => {
	it('provides a root SECURITY.md linked to GitHub Private Vulnerability Reporting', () => {
		const securityPath = join(REPO_ROOT, 'SECURITY.md');
		expect(existsSync(securityPath)).toBe(true);
		const content = readFileSync(securityPath, 'utf8');
		expect(content).toContain('https://github.com/GD4AI/obsidian-llm-wiki/security/advisories/new');
		expect(content).toMatch(/Supported Versions/i);
		expect(content).toMatch(/Response/i);
	});

	it('directs CODE_OF_CONDUCT.md reports to private channels instead of public GitHub Issues', () => {
		const coc = readFileSync(join(REPO_ROOT, 'CODE_OF_CONDUCT.md'), 'utf8');
		expect(coc).not.toContain('GD4AI/obsidian-llm-wiki/issues');
		expect(coc).toContain('https://github.com/GD4AI/obsidian-llm-wiki/security/advisories/new');
		expect(coc).toMatch(/private/i);
	});

	it('provides .github/PULL_REQUEST_TEMPLATE.md aligned with Gate 1 and Gate 4', () => {
		const prTplPath = join(REPO_ROOT, '.github', 'PULL_REQUEST_TEMPLATE.md');
		expect(existsSync(prTplPath)).toBe(true);
		const content = readFileSync(prTplPath, 'utf8');
		expect(content).toContain('pnpm gate:1');
		expect(content).toContain('Gate 4');
	});

	it('provides .github/CODEOWNERS with current maintainers', () => {
		const codeownersPath = join(REPO_ROOT, '.github', 'CODEOWNERS');
		expect(existsSync(codeownersPath)).toBe(true);
		const content = readFileSync(codeownersPath, 'utf8');
		expect(content).toContain('@green-dalii');
		expect(content).toContain('@DocTpoint');
	});

	it('migrates issue templates to YAML forms without legacy Markdown, assignee locks, or console.debug asks', () => {
		const entries = readdirSync(ISSUE_TEMPLATES_DIR).filter(f => !f.startsWith('.'));
		expect(entries).not.toContain('bug_report.md');
		expect(entries).not.toContain('feature_request.md');
		expect(entries).toContain('config.yml');
		expect(entries).toContain('bug_report.yml');
		expect(entries).toContain('feature_request.yml');

		const config = parseYaml(readFileSync(join(ISSUE_TEMPLATES_DIR, 'config.yml'), 'utf8')) as {
			blank_issues_enabled?: boolean;
			contact_links?: Array<{ name: string; url: string; about: string }>;
		};
		expect(config.blank_issues_enabled).toBe(false);
		expect(Array.isArray(config.contact_links)).toBe(true);
		expect(config.contact_links?.some(l => l.url.includes('/security/advisories/new'))).toBe(true);
		expect(config.contact_links?.some(l => l.url.includes('/discussions'))).toBe(true);

		for (const formName of ['bug_report.yml', 'feature_request.yml']) {
			const raw = readFileSync(join(ISSUE_TEMPLATES_DIR, formName), 'utf8');
			expect(raw).not.toContain('console.debug');
			expect(raw).not.toContain('1.7.17');
			expect(raw).not.toContain('1.6.6');

			const parsed = parseYaml(raw) as {
				name?: string;
				description?: string;
				labels?: string[];
				assignees?: unknown;
				body?: Array<Record<string, unknown>>;
			};
			expect(parsed.name).toBeTruthy();
			expect(parsed.description).toBeTruthy();
			expect(parsed.assignees).toBeUndefined();
			expect(Array.isArray(parsed.body)).toBe(true);
			expect((parsed.body ?? []).length).toBeGreaterThanOrEqual(3);
			for (const label of parsed.labels ?? []) {
				expect(VALID_REPO_LABELS.has(label), `${formName} uses unknown label "${label}"`).toBe(true);
			}
		}
	});
});
