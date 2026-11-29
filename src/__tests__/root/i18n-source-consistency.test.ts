// i18n-source-consistency.test.ts — Issue #1067.
//
// The README editorial pass read the i18n source around every string the
// documents quote, and found defects in the source itself: a ceiling that
// contradicts the number the code enforces, a German sentence with Chinese
// characters in it, one concept named two ways in the same file, and menu
// paths that stop one level short of the section the panel renders.
//
// Each rule below is a fact about the panel or about the code, not an
// opinion about a translation — which is what makes it a test rather than a
// review note. A test that a reviewer could argue with is not a guard.

import { describe, it, expect } from 'vitest';
import { TEXTS } from '../../texts';
import { WIKI_LANGUAGES } from '../../types';
import { CUSTOM_LIMIT_MAX } from '../../constants';

const LOCALES = Object.keys(TEXTS) as Array<keyof typeof TEXTS>;

function values(locale: keyof typeof TEXTS): string[] {
  const texts = TEXTS[locale] as unknown as Record<string, string>;
  return Object.values(texts).filter((value): value is string => typeof value === 'string');
}

describe('#1067 — the Custom extraction ceiling the code enforces', () => {
  // `CUSTOM_LIMIT_MAX` is 500 (`src/constants.ts`). The granularity
  // description states a ceiling too, and in five locales it stated 300 while
  // the dropdown beside it said 1~500. A reader who set the ceiling from the
  // description and typed 400 was refused by the control on the same screen.
  it.each(LOCALES)('locale "%s" states the ceiling the code enforces', (locale) => {
    const texts = TEXTS[locale] as unknown as Record<string, string>;
    expect(
      texts.extractionGranularityDesc,
      `${locale} states a ceiling other than ${CUSTOM_LIMIT_MAX} in extractionGranularityDesc`,
    ).toContain(String(CUSTOM_LIMIT_MAX));
  });

  it.each(LOCALES)('locale "%s" states the same number in both places', (locale) => {
    const texts = TEXTS[locale] as unknown as Record<string, string>;
    const described = texts.extractionGranularityDesc.match(/\d+/g) ?? [];
    const labelled = texts.extractionGranularityCustom.match(/\d+/g) ?? [];
    expect(
      labelled,
      `${locale} states no number in extractionGranularityCustom`,
    ).toContain(String(CUSTOM_LIMIT_MAX));
    expect(
      described,
      `${locale} states no number in extractionGranularityDesc`,
    ).toContain(String(CUSTOM_LIMIT_MAX));
  });
});

describe('#1067 — the German file is German', () => {
  // `startupCheckDesc` carried 低级 — Chinese for "low-grade" — inside a
  // German sentence.
  //
  // The language names are exempt: a picker that offers "中文" and "日本語"
  // names them in their own script, in every locale. English holds the same
  // three values, so this is the language name rather than untranslated
  // prose.
  const LANGUAGE_NAME_KEYS = ['languageZh', 'languageZhHant', 'languageJa'];

  it('holds no Chinese characters in any value', () => {
    const texts = TEXTS.de as unknown as Record<string, string>;
    const offenders = Object.entries(texts)
      .filter(([key, value]) =>
        typeof value === 'string'
        && !LANGUAGE_NAME_KEYS.includes(key)
        && /[　-鿿＀-￯]/u.test(value));
    expect(offenders, `de.ts holds Chinese characters in: ${offenders.map(([k]) => k).join(', ')}`).toEqual([]);
  });

  // Eighty German strings address the reader as "Sie" and two as "Du". One
  // of the two forms has to go, and the guard says which.
  it('addresses the reader in one form only', () => {
    const informal = /\b(du|dich|dein|deine|deinem|deinen|deiner|deines)\b/i;
    const offenders = values('de').filter((value) => informal.test(value));
    expect(offenders, `de.ts mixes the two forms of address in: ${offenders.join(' | ')}`).toEqual([]);
  });

  // "tote Links" and "defekte Links" are the same thing in two words.
  it('names the dead-link concept in one way', () => {
    const dead = values('de').filter((value) => /tote Links|defekte Links/.test(value));
    const ways = new Set<string>();
    for (const value of dead) {
      if (value.includes('tote Links')) ways.add('tote Links');
      if (value.includes('defekte Links')) ways.add('defekte Links');
    }
    expect(Array.from(ways).sort(), 'de.ts names the dead-link concept two ways').toEqual(['tote Links']);
  });
});

describe('#1067 — one word for one action', () => {
  // The Chinese file used 摄取 nine times and 摄入 sixty times for the same
  // action, and the settings panel showed both one screen apart.
  it('does not mix the two Chinese words for ingestion', () => {
    const texts = values('zh').join('\n');
    const hasNew = texts.includes('摄入');
    const hasOld = texts.includes('摄取');
    expect(hasNew && hasOld, 'zh.ts uses 摄取 and 摄入 for the same action').toBe(false);
  });
});

describe('#1067 — a menu path that reaches the section the panel renders', () => {
  // The Bedrock settings live inside the LLM-configuration section
  // (`src/ui/settings-sections/provider-section.ts`, whose heading is the
  // `providerSection` string). Every locale's Bedrock path stopped at
  // "Settings → Bedrock" and never named that section, so a reader looking
  // for a "Bedrock" heading found none.
  it.each(LOCALES)('locale "%s" names its LLM-configuration section in the Bedrock path', (locale) => {
    const texts = TEXTS[locale] as unknown as Record<string, string>;
    const section = texts.providerSection;
    expect(section, `${locale} has no providerSection string`).toBeTruthy();
    for (const key of ['bedrockSsoRequired', 'bedrockIamRequired']) {
      expect(
        texts[key],
        `${locale} omits "${section}" from ${key}`,
      ).toContain(section);
    }
  });

  // The Russian sentence told the reader to open the panel "Operation
  // History" — in English, inside a Russian sentence. The window it names is
  // titled in the locale's own words.
  it.each(LOCALES)('locale "%s" names the history panel in its own words', (locale) => {
    const texts = TEXTS[locale] as unknown as Record<string, string>;
    const title = texts.historyModalTitle;
    expect(title, `${locale} has no historyModalTitle string`).toBeTruthy();
    expect(
      texts.logHeaderSubtitle,
      `${locale} does not name the panel as "${title}" in logHeaderSubtitle`,
    ).toContain(title);
  });
});
