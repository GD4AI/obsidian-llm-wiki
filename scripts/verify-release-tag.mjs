#!/usr/bin/env node
// Verify release tag semver format and exact version parity across
// manifest.json, package.json, and versions.json before building or publishing.
// Issue #1126.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const SEMVER_NO_V = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

function fail(message) {
	console.error(`::error::${message}`);
	process.exit(1);
}

function readJson(filename) {
	try {
		return JSON.parse(readFileSync(resolve(process.cwd(), filename), 'utf8'));
	} catch (error) {
		const reason = error instanceof Error ? error.message : String(error);
		fail(`Failed to read ${filename}: ${reason}`);
	}
}

const tag = (process.argv[2] ?? '').trim();

if (!tag || !SEMVER_NO_V.test(tag)) {
	fail(
		`Release tag "${tag}" is not a valid semver string without a leading "v" (expected e.g. 1.34.0).`,
	);
}

const manifest = readJson('manifest.json');
const pkg = readJson('package.json');
const versions = readJson('versions.json');

if (manifest.version !== tag) {
	fail(`manifest.json version (${manifest.version}) does not match release tag (${tag}).`);
}

if (pkg.version !== tag) {
	fail(`package.json version (${pkg.version}) does not match release tag (${tag}).`);
}

if (typeof manifest.minAppVersion !== 'string' || manifest.minAppVersion.length === 0) {
	fail('manifest.json is missing a non-empty minAppVersion.');
}

if (!Object.prototype.hasOwnProperty.call(versions, tag)) {
	fail(`versions.json is missing an entry for release tag (${tag}).`);
}

if (versions[tag] !== manifest.minAppVersion) {
	fail(
		`versions.json["${tag}"] (${versions[tag]}) does not match manifest.json minAppVersion (${manifest.minAppVersion}).`,
	);
}

console.log(
	`Release tag ${tag} matches manifest.json, package.json, and versions.json (minAppVersion ${manifest.minAppVersion}).`,
);
