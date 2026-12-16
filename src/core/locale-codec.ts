// Lazy runtime decompression for build-time compressed UI locale packs (#1128).
//
// Imported by the virtual `src/texts.ts` module emitted by `compressLocalesPlugin`
// in `scripts/esbuild-bundle-plugins.mjs` (both production and dev bundles).
// `en` stays eager; each of the 13 non-English locales is stored as a keyless
// raw-DEFLATE + base64 JSON array aligned to `Object.keys(enTexts)` and inflated
// at most once on first access, using `fflate` (already bundled for MinerU ZIPs)
// and standard Web `atob` (mobile-safe, zero Node built-ins, zero eval).

import { inflateSync, strFromU8 } from 'fflate';

export const LOCALE_FN1_SENTINEL = '__LOCALE_FN1_ARG0__';

function decodeBase64(encoded: string): Uint8Array {
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function isEncodedFn1(value: unknown): value is { __fn1: string } {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).length === 1 &&
    typeof (value as Record<string, unknown>).__fn1 === 'string'
  );
}

/**
 * Inflate a single keyless locale payload into a plain object aligned to
 * `keys` (the canonical key order of `EN_TEXTS`). Restores 1-arg string
 * template functions (e.g. `logHeaderShortcut`) without `eval`.
 */
export function decodeLocalePack<T extends Record<string, unknown>>(
  keys: readonly string[],
  encoded: string,
): T {
  const compressed = decodeBase64(encoded);
  const json = strFromU8(inflateSync(compressed));
  const parsed: unknown = JSON.parse(json);

  if (!Array.isArray(parsed) || parsed.length !== keys.length) {
    const actual = Array.isArray(parsed) ? parsed.length : 'non-array';
    throw new Error(
      `Corrupt locale pack: expected array of length ${keys.length}, got ${actual}.`,
    );
  }

  const out: Record<string, unknown> = {};
  for (let i = 0; i < keys.length; i++) {
    const value: unknown = parsed[i];
    if (value === null || value === undefined) {
      throw new Error(`Corrupt locale pack: entry ${i} (${keys[i]}) is null or undefined.`);
    }
    if (isEncodedFn1(value)) {
      const template = value.__fn1;
      out[keys[i]] = (arg: string): string => template.replace(LOCALE_FN1_SENTINEL, () => arg);
    } else {
      out[keys[i]] = value;
    }
  }
  return out as T;
}

/**
 * Build a `TEXTS`-compatible locale map whose `en` entry is eager and whose
 * non-English entries inflate lazily on first property access and self-cache
 * by replacing their getter with a plain value property.
 */
export function createLazyTexts<
  TEnglish extends Record<string, unknown>,
  TLocale extends string,
>(
  enTexts: TEnglish,
  compressedPacks: Record<Exclude<TLocale, 'en'>, string>,
): Record<TLocale, TEnglish> {
  const keys = Object.keys(enTexts);
  const texts = { en: enTexts } as Record<string, TEnglish>;

  for (const [locale, payload] of Object.entries<string>(compressedPacks)) {
    Object.defineProperty(texts, locale, {
      enumerable: true,
      configurable: true,
      get(): TEnglish {
        const decoded = decodeLocalePack<TEnglish>(keys, payload);
        Object.defineProperty(texts, locale, {
          value: decoded,
          enumerable: true,
          configurable: false,
          writable: false,
        });
        return decoded;
      },
    });
  }

  return texts;
}
