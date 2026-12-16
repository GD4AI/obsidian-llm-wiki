import { deflateRawSync } from 'node:zlib';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createLazyTexts, decodeLocalePack, LOCALE_FN1_SENTINEL } from '../../core/locale-codec';
import { TEXTS } from '../../texts';
import { buildCompressedLocalePacks } from '../../../scripts/esbuild-bundle-plugins.mjs';

const REPO_ROOT = join(__dirname, '..', '..', '..');

function encodeValues(values: readonly unknown[]): string {
  return deflateRawSync(Buffer.from(JSON.stringify(values), 'utf8'), { level: 9 }).toString('base64');
}

describe('locale-codec (#1128)', () => {
  it('round-trips UTF-8 strings, numbers, nested objects, and 1-arg template functions', () => {
    const keys = ['title', 'desc', 'limit', 'nested', 'shortcut'] as const;
    const values = [
      'Karpathy LLM Wiki — 知识库',
      '日本語と한국어の説明 "quoted" \nnewline',
      50,
      { entities: 'Entities', concepts: 'Concepts' },
      { __fn1: `Cmd+P → «${LOCALE_FN1_SENTINEL}»` },
    ];

    const decoded = decodeLocalePack<{
      title: string;
      desc: string;
      limit: number;
      nested: { entities: string; concepts: string };
      shortcut: (cmd: string) => string;
    }>(keys, encodeValues(values));

    expect(decoded.title).toBe(values[0]);
    expect(decoded.desc).toBe(values[1]);
    expect(decoded.limit).toBe(50);
    expect(decoded.nested).toEqual({ entities: 'Entities', concepts: 'Concepts' });
    expect(decoded.shortcut('Ingest')).toBe('Cmd+P → «Ingest»');
    // Dollar signs ($&, $$) in runtime args must be inserted verbatim, not expanded as replace patterns.
    expect(decoded.shortcut('Cost $& $$100')).toBe('Cmd+P → «Cost $& $$100»');
  });

  it('throws on mismatched value count, null entries, or malformed payloads', () => {
    expect(() => decodeLocalePack(['a', 'b'], encodeValues(['only-one']))).toThrow(/length/i);
    expect(() => decodeLocalePack(['a'], encodeValues([null]))).toThrow(/null/i);
    expect(() => decodeLocalePack(['a'], 'not-valid-base64-deflate!!!')).toThrow();
  });

  it('keeps en eager, lists all locales without inflating, and caches each locale on first read', () => {
    const en = { hello: 'Hello', bye: 'Bye' };
    const lazy = createLazyTexts(en, {
      zh: encodeValues(['你好', '再见']),
      ja: encodeValues(['こんにちは', 'さようなら']),
      // Corrupt payload proves untouched locales are NEVER inflated during setup or Object.keys().
      ru: 'corrupt-payload-must-not-be-inflated',
    });

    // Listing keys or checking membership must not trigger decompression.
    expect(Object.keys(lazy)).toEqual(['en', 'zh', 'ja', 'ru']);
    expect('ru' in lazy).toBe(true);
    expect(lazy.en).toBe(en);

    // Before first read, zh is backed by a lazy getter.
    expect(typeof Object.getOwnPropertyDescriptor(lazy, 'zh')?.get).toBe('function');

    // First read inflates zh and replaces the getter with a cached value property.
    const zhFirst = lazy.zh;
    expect(zhFirst).toEqual({ hello: '你好', bye: '再见' });
    expect(Object.getOwnPropertyDescriptor(lazy, 'zh')?.get).toBeUndefined();
    expect(lazy.zh).toBe(zhFirst);

    // Switching to ja inflates ja independently; ru remains dormant.
    expect(lazy.ja).toEqual({ hello: 'こんにちは', bye: 'さようなら' });
    expect(typeof Object.getOwnPropertyDescriptor(lazy, 'ru')?.get).toBe('function');
  });

  it('round-trips all 13 production non-English locale packs via the real esbuild compressor with 100% fidelity', () => {
    const { packs } = buildCompressedLocalePacks(REPO_ROOT);
    const lazy = createLazyTexts<typeof TEXTS.en, keyof typeof TEXTS>(
      TEXTS.en,
      packs as Record<Exclude<keyof typeof TEXTS, 'en'>, string>,
    );
    const nonEnLocales = (Object.keys(TEXTS) as Array<keyof typeof TEXTS>).filter(l => l !== 'en');

    expect(Object.keys(lazy).sort()).toEqual(Object.keys(TEXTS).sort());

    for (const locale of nonEnLocales) {
      const actual = lazy[locale] as Record<string, unknown>;
      const expected = TEXTS[locale] as Record<string, unknown>;
      expect(Object.keys(actual).sort()).toEqual(Object.keys(expected).sort());

      for (const key of Object.keys(expected)) {
        if (typeof expected[key] === 'function') {
          expect(typeof actual[key], `${locale}.${key} must be a function`).toBe('function');
          const actualFn = actual[key] as (arg: string) => string;
          const expectedFn = expected[key] as (arg: string) => string;
          expect(actualFn('Ingest Note'), `${locale}.${key} output mismatch`).toBe(
            expectedFn('Ingest Note'),
          );
        } else {
          expect(actual[key], `${locale}.${key} value mismatch`).toEqual(expected[key]);
        }
      }
    }
  });
});
