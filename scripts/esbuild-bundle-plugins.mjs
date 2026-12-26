// Issue #1128 — esbuild plugins for production/dev bundle size reduction:
//   1. `compressLocalesPlugin`: compresses the 13 non-English locale packs in
//      `src/texts/*.ts` as keyless raw-DEFLATE + base64 value arrays aligned to
//      `EN_TEXTS`, decoded lazily on first access via `src/core/locale-codec.ts`.
//   2. `stubUnusedAiGatewayPlugin`: stubs `@ai-sdk/gateway` (and transitively
//      drops `@vercel/oidc`), which `ai` imports solely as its fallback for
//      bare string model IDs — a path this plugin never invokes.

import { join, resolve, dirname } from 'node:path';
import { readFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import esbuild from 'esbuild';

export const NON_ENGLISH_LOCALES = [
  ['zh', 'src/texts/zh.ts'],
  ['zh-Hant', 'src/texts/zh-hant.ts'],
  ['ja', 'src/texts/ja.ts'],
  ['ko', 'src/texts/ko.ts'],
  ['de', 'src/texts/de.ts'],
  ['fr', 'src/texts/fr.ts'],
  ['es', 'src/texts/es.ts'],
  ['pt', 'src/texts/pt.ts'],
  ['it', 'src/texts/it.ts'],
  ['ru', 'src/texts/ru.ts'],
  ['nl', 'src/texts/nl.ts'],
  ['pl', 'src/texts/pl.ts'],
  ['th', 'src/texts/th.ts'],
];

function loadLocaleObject(absPath) {
  const result = esbuild.buildSync({
    entryPoints: [absPath],
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node',
  });
  const mod = { exports: {} };
  const evaluate = new Function('exports', 'module', result.outputFiles[0].text);
  evaluate(mod.exports, mod);
  const exported = Object.values(mod.exports);
  if (exported.length !== 1 || typeof exported[0] !== 'object' || exported[0] === null) {
    throw new Error(`Expected single locale object export from ${absPath}`);
  }
  return exported[0];
}

export const LOCALE_FN1_SENTINEL = '__LOCALE_FN1_ARG0__';
const LOCALE_FN1_VERIFY = '__LOCALE_FN1_VERIFY__';

function serializeLocaleValue(locale, key, value) {
  if (typeof value === 'function') {
    const sample1 = value(LOCALE_FN1_SENTINEL);
    const sample2 = value(LOCALE_FN1_VERIFY);
    if (
      typeof sample1 !== 'string' ||
      typeof sample2 !== 'string' ||
      !sample1.includes(LOCALE_FN1_SENTINEL) ||
      sample1.replace(LOCALE_FN1_SENTINEL, LOCALE_FN1_VERIFY) !== sample2
    ) {
      throw new Error(
        `Locale "${locale}" key "${key}" is a function that cannot be represented as a 1-arg string template.`,
      );
    }
    return { __fn1: sample1 };
  }
  return value;
}

export function buildCompressedLocalePacks(repoRoot = process.cwd()) {
  const enPath = resolve(repoRoot, 'src/texts/en.ts');
  const enObj = loadLocaleObject(enPath);
  const enKeys = Object.keys(enObj);
  const enKeySet = new Set(enKeys);
  /** @type {string[]} */
  const watchFiles = [enPath];
  /** @type {Record<string, string>} */
  const packs = {};

  for (const [locale, relPath] of NON_ENGLISH_LOCALES) {
    const absPath = resolve(repoRoot, relPath);
    watchFiles.push(absPath);
    const obj = loadLocaleObject(absPath);
    const localeKeys = Object.keys(obj);

    const missing = enKeys.filter(k => !Object.prototype.hasOwnProperty.call(obj, k));
    const extra = localeKeys.filter(k => !enKeySet.has(k));
    if (missing.length > 0 || extra.length > 0) {
      throw new Error(
        `Locale "${locale}" (${relPath}) key parity drift: missing=[${missing.join(', ')}] extra=[${extra.join(', ')}]`,
      );
    }

    const values = enKeys.map(k => serializeLocaleValue(locale, k, obj[k]));
    const jsonBytes = Buffer.from(JSON.stringify(values), 'utf8');
    packs[locale] = deflateRawSync(jsonBytes, { level: 9 }).toString('base64');
  }

  return { packs, watchFiles };
}

export function compressLocalesPlugin(repoRoot = process.cwd()) {
  return {
    name: 'compress-locales',
    setup(build) {
      build.onLoad({ filter: /[\\/]src[\\/]texts\.ts$/ }, () => {
        const { packs, watchFiles } = buildCompressedLocalePacks(repoRoot);
        const contents = [
          "import { EN_TEXTS } from './texts/en';",
          "import { createLazyTexts } from './core/locale-codec';",
          `export const TEXTS = createLazyTexts(EN_TEXTS, ${JSON.stringify(packs)});`,
        ].join('\n');
        return {
          contents,
          loader: 'ts',
          resolveDir: join(repoRoot, 'src'),
          watchFiles,
        };
      });
    },
  };
}

const GATEWAY_STUB_SOURCE = `
function unsupportedGateway() {
  throw new Error('Vercel AI Gateway is not bundled in karpathywiki. Pass an explicit provider model instance.');
}
export class GatewayError extends Error {
  static isInstance() { return false; }
}
export class GatewayAuthenticationError extends GatewayError {
  static isInstance() { return false; }
}
export class GatewayWebhookVerificationError extends GatewayError {
  static isInstance() { return false; }
}
export const verifyGatewayWebhook = unsupportedGateway;
export const createGateway = unsupportedGateway;
export const gateway = Object.assign(unsupportedGateway, {
  languageModel: unsupportedGateway,
  textEmbeddingModel: unsupportedGateway,
  embeddingModel: unsupportedGateway,
  imageModel: unsupportedGateway,
  transcriptionModel: unsupportedGateway,
  speechModel: unsupportedGateway,
  rerankingModel: unsupportedGateway,
  videoModel: unsupportedGateway,
  speechTranslationModel: unsupportedGateway,
});
`;

export function stubUnusedAiGatewayPlugin() {
  return {
    name: 'stub-unused-ai-gateway',
    setup(build) {
      build.onResolve({ filter: /^@ai-sdk\/gateway$/ }, () => ({
        path: '@ai-sdk/gateway',
        namespace: 'stub-ai-sdk-gateway',
      }));
      build.onLoad({ filter: /.*/, namespace: 'stub-ai-sdk-gateway' }, () => ({
        contents: GATEWAY_STUB_SOURCE,
        loader: 'js',
      }));
    },
  };
}

/**
 * #1231 — Stub `zod/v4/locales/index.js` so esbuild excludes 63 unused Zod
 * error-message locale files (~206 KB / 8.2% of `main.js`). `zod/v4/locales/en.js`
 * stays bundled untouched and backs every re-exported locale name.
 */
export function stubUnusedZodLocalesPlugin() {
  return {
    name: 'stub-unused-zod-locales',
    setup(build) {
      build.onLoad({ filter: /zod[\\/]v4[\\/]locales[\\/]index\.js$/ }, (args) => {
        const src = readFileSync(args.path, 'utf8');
        const names = [];
        for (const m of src.matchAll(/export\s+\{\s*default\s+as\s+([A-Za-z0-9_$]+)\s*\}/g)) {
          if (m[1] !== 'en') names.push(m[1]);
        }
        const aliases = names.map((n) => `en as ${n}`).join(', ');
        const contents = [
          `import en from './en.js';`,
          `export { en${aliases ? `, ${aliases}` : ''} };`,
        ].join('\n');
        return {
          contents,
          loader: 'js',
          resolveDir: dirname(args.path),
        };
      });
    },
  };
}
