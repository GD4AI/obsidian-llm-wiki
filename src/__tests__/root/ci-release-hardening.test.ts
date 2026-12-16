// Issue #1126 — supply-chain and release-integrity checks for GitHub Actions.
//
// Two surfaces are verified here:
//   1. The workflow files themselves (.github/workflows/*.yml): immutable 40-char
//      commit SHAs on every `uses:`, PR concurrency cancellation, deterministic
//      npm install matching #907, build-before-test verification gate, and
//      provenance attestation covering all three shipped release files.
//   2. `scripts/verify-release-tag.mjs`: driven as a real subprocess against
//      temporary fixtures so every tag/version parity failure path is exercised.

import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = join(__dirname, '..', '..', '..');
const WORKFLOWS_DIR = join(REPO_ROOT, '.github', 'workflows');
const VERIFY_SCRIPT = join(REPO_ROOT, 'scripts', 'verify-release-tag.mjs');

function readWorkflow(name: string): string {
	return readFileSync(join(WORKFLOWS_DIR, name), 'utf8');
}

describe('GitHub Actions supply-chain and release hardening (#1126)', () => {
	it('pins every uses: entry across all workflow files to a 40-character commit SHA', () => {
		const files = readdirSync(WORKFLOWS_DIR).filter(f => f.endsWith('.yml') || f.endsWith('.yaml'));
		expect(files.length).toBeGreaterThanOrEqual(3);

		const usesEntries: Array<{ file: string; line: string }> = [];
		for (const file of files) {
			const content = readWorkflow(file);
			for (const rawLine of content.split('\n')) {
				const trimmed = rawLine.trim();
				if (trimmed.startsWith('#')) continue;
				const match = trimmed.match(/^(?:-\s+)?uses:\s*(.+)$/);
				if (match) {
					usesEntries.push({ file, line: match[1].trim() });
				}
			}
		}

		expect(usesEntries.length).toBeGreaterThan(0);
		for (const entry of usesEntries) {
			expect(
				entry.line,
				`${entry.file} has unpinned action reference: ${entry.line}`,
			).toMatch(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*@[0-9a-f]{40}\s+#\s+v\d+/);
		}
	});

	it('configures event-scoped concurrency that only cancels pull_request runs in pr-ci.yml', () => {
		const ci = readWorkflow('pr-ci.yml');

		expect(ci).toMatch(
			/^concurrency:\n {2}group:\s*.*\$\{\{\s*github\.event_name\s*\}\}.*\n {2}cancel-in-progress:\s*\$\{\{\s*github\.event_name == 'pull_request'\s*\}\}$/m,
		);
	});

	it('hardens release.yml with pnpm --frozen-lockfile, tag parity, full gate, and 3-artifact attestation', () => {
		const release = readWorkflow('release.yml');

		// Lockfile-pinned pnpm install matches pr-ci.yml and produces the `.pnpm/`
		// virtual-store layout required by `tools/generate-third-party-notices.mjs`.
		expect(release).toContain('pnpm/action-setup@');
		expect(release).toContain("cache: 'pnpm'");
		expect(release).toContain('pnpm install --frozen-lockfile');
		expect(release).not.toMatch(/\bnpm (?:ci|install)/);

		// Tag parity script runs before build and release creation.
		const tagCheckIdx = release.indexOf('node scripts/verify-release-tag.mjs');
		const buildIdx = release.indexOf('pnpm build');
		const testIdx = release.indexOf('pnpm test');
		const createIdx = release.indexOf('gh release create');

		expect(tagCheckIdx).toBeGreaterThan(-1);
		expect(buildIdx).toBeGreaterThan(tagCheckIdx);
		// Build MUST run before test (suite reads main.js).
		expect(testIdx).toBeGreaterThan(buildIdx);
		expect(createIdx).toBeGreaterThan(testIdx);

		// Full verification commands present before release creation.
		for (const cmd of [
			'pnpm lockfile-check',
			'pnpm lint',
			'pnpm arch-check',
			'pnpm typecheck',
			'pnpm typecheck:tools',
			'pnpm css-lint',
		]) {
			const idx = release.indexOf(cmd);
			expect(idx, `release.yml missing ${cmd}`).toBeGreaterThan(-1);
			expect(idx, `${cmd} must run before gh release create`).toBeLessThan(createIdx);
		}

		// Provenance attestation covers all three shipped release artifacts.
		expect(release).toMatch(/subject-path:\s*main\.js/);
		expect(release).toMatch(/subject-path:\s*manifest\.json/);
		expect(release).toMatch(/subject-path:\s*styles\.css/);
	});
});

interface FixtureFiles {
	manifest: Record<string, unknown>;
	pkg: Record<string, unknown>;
	versions: Record<string, string>;
}

function runVerifyTag(tag: string, fixture?: FixtureFiles): { status: number | null; output: string } {
	let cwd = REPO_ROOT;
	let tempDir: string | null = null;
	if (fixture) {
		tempDir = mkdtempSync(join(tmpdir(), 'verify-release-tag-'));
		writeFileSync(join(tempDir, 'manifest.json'), JSON.stringify(fixture.manifest, null, 2));
		writeFileSync(join(tempDir, 'package.json'), JSON.stringify(fixture.pkg, null, 2));
		writeFileSync(join(tempDir, 'versions.json'), JSON.stringify(fixture.versions, null, 2));
		cwd = tempDir;
	}
	try {
		const res = spawnSync(process.execPath, [VERIFY_SCRIPT, tag], {
			cwd,
			encoding: 'utf8',
		});
		return { status: res.status, output: `${res.stdout}${res.stderr}` };
	} finally {
		if (tempDir) rmSync(tempDir, { recursive: true, force: true });
	}
}

describe('scripts/verify-release-tag.mjs (#1126)', () => {
	const validFixture: FixtureFiles = {
		manifest: { id: 'karpathywiki', version: '1.34.0', minAppVersion: '1.11.4' },
		pkg: { name: 'karpathywiki', version: '1.34.0' },
		versions: { '1.34.0': '1.11.4', '1.33.0': '1.11.4' },
	};

	it('passes when tag matches manifest.json, package.json, and versions.json', () => {
		const res = runVerifyTag('1.34.0', validFixture);
		expect(res.status).toBe(0);
		expect(res.output).toContain('1.34.0');
	});

	it('accepts prerelease semver tags when all three files match', () => {
		const preFixture: FixtureFiles = {
			manifest: { version: '1.34.0-beta.1', minAppVersion: '1.11.4' },
			pkg: { version: '1.34.0-beta.1' },
			versions: { '1.34.0-beta.1': '1.11.4' },
		};
		expect(runVerifyTag('1.34.0-beta.1', preFixture).status).toBe(0);
	});

	it('passes against the repository root for the current manifest version', () => {
		const manifest = JSON.parse(readFileSync(join(REPO_ROOT, 'manifest.json'), 'utf8')) as { version: string };
		expect(runVerifyTag(manifest.version).status).toBe(0);
	});

	it('rejects a v-prefixed tag', () => {
		const res = runVerifyTag('v1.34.0', validFixture);
		expect(res.status).toBe(1);
		expect(res.output).toContain('semver');
	});

	it('rejects a non-semver tag', () => {
		const res = runVerifyTag('legacy/cli-v1.26.4-snapshot', validFixture);
		expect(res.status).toBe(1);
		expect(res.output).toContain('semver');
	});

	it('rejects when manifest.json version disagrees with tag', () => {
		const res = runVerifyTag('1.34.0', {
			...validFixture,
			manifest: { version: '1.33.0', minAppVersion: '1.11.4' },
		});
		expect(res.status).toBe(1);
		expect(res.output).toContain('manifest.json');
	});

	it('rejects when package.json version disagrees with tag', () => {
		const res = runVerifyTag('1.34.0', {
			...validFixture,
			pkg: { version: '1.33.0' },
		});
		expect(res.status).toBe(1);
		expect(res.output).toContain('package.json');
	});

	it('rejects when versions.json is missing the tag entry', () => {
		const res = runVerifyTag('1.34.0', {
			...validFixture,
			versions: { '1.33.0': '1.11.4' },
		});
		expect(res.status).toBe(1);
		expect(res.output).toContain('versions.json');
	});

	it('rejects when versions.json minAppVersion disagrees with manifest.json', () => {
		const res = runVerifyTag('1.34.0', {
			...validFixture,
			versions: { '1.34.0': '1.11.0' },
		});
		expect(res.status).toBe(1);
		expect(res.output).toContain('minAppVersion');
	});
});
