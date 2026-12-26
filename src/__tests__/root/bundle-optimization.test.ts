// Issue #1128 — verify esbuild-meta.json and production main.js reflect:
//   1. Non-English locale packs compressed and lazily inflated via locale-codec
//   2. Unused @ai-sdk/gateway and @vercel/oidc omitted from the shipped bundle
//   3. Significant production bundle size reduction under the 3-file release contract

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..', '..', '..');
const bundleText = readFileSync(join(ROOT, 'main.js'), 'utf8');
const bundleBytes = Buffer.byteLength(bundleText, 'utf8');
const isDevBuild = bundleText.includes('sourceMappingURL=data:application/json');

interface EsbuildMeta {
  inputs: Record<string, { bytes: number }>;
  outputs: Record<string, { bytes: number; inputs: Record<string, { bytesInOutput: number }> }>;
}

function readMeta(): EsbuildMeta {
  return JSON.parse(readFileSync(join(ROOT, 'esbuild-meta.json'), 'utf8')) as EsbuildMeta;
}

describe('Bundle size optimization (#1128)', () => {
  it('excludes unused @ai-sdk/gateway and @vercel/oidc packages from esbuild-meta.json', () => {
    const meta = readMeta();
    const inputPaths = Object.keys(meta.inputs);

    const nodeModulesGateway = inputPaths.filter(
      p => p.startsWith('node_modules/') && (p.includes('@ai-sdk/gateway') || p.includes('@ai-sdk+gateway')),
    );
    const nodeModulesOidc = inputPaths.filter(
      p => p.startsWith('node_modules/') && (p.includes('@vercel/oidc') || p.includes('@vercel+oidc')),
    );
    expect(nodeModulesGateway).toEqual([]);
    expect(nodeModulesOidc).toEqual([]);

    const stubEntry = meta.inputs['stub-ai-sdk-gateway:@ai-sdk/gateway'];
    expect(stubEntry).toBeDefined();
    expect(stubEntry.bytes).toBeLessThan(1_000);
  });

  it('bundles only en.ts eagerly and routes non-English locales through locale-codec', () => {
    const meta = readMeta();
    const inputPaths = Object.keys(meta.inputs);

    expect(inputPaths).toContain('src/texts/en.ts');
    expect(inputPaths).toContain('src/core/locale-codec.ts');

    const nonEnSourceFiles = inputPaths.filter(
      p => /^src\/texts\/.+\.ts$/.test(p) && p !== 'src/texts/en.ts',
    );
    expect(nonEnSourceFiles).toEqual([]);
  });

  // #891 aligned ai@7.1.20 + @ai-sdk/* and switched dynamic `await import('ai')`
  // calls to static `import { streamText } from 'ai'` so esbuild tree-shakes
  // unused realtime/websocket/UI chunks (-272 KB). Production main.js is ~2.51 MB
  // (~2.49 MB below Obsidian Sync's 5 MB hard cap).
  it.skipIf(isDevBuild)('shrinks production main.js below 2.6 MB', () => {
    expect(bundleBytes).toBeLessThan(2_600_000);
  });
});
