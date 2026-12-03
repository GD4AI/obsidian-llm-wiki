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

describe('#1067 — a locale file is written in its own script', () => {
  // `startupCheckDesc` carried 低级 — Chinese for "low-grade" — inside a German
  // sentence. The same string was carried into the Korean file, which the issue
  // did not name: the defect is "a Han character in a language that has no use
  // for one", so the guard covers every locale whose script is not Han.
  //
  // Japanese is excluded because kanji are Japanese. Chinese is excluded because
  // it is the source of the words. The three language-name values are exempt:
  // a picker that offers 中文 and 日本語 names them in their own script in every
  // locale, and English holds the same three values.
  const LANGUAGE_NAME_KEYS = ['languageZh', 'languageZhHant', 'languageJa'];
  const NON_HAN: Array<keyof typeof TEXTS> = ['en', 'de', 'fr', 'es', 'pt', 'it', 'ru', 'nl', 'pl', 'th', 'ko'];
  // Han characters only, not CJK punctuation. 「」 in Korean is a separate
  // question about quoting that no rule here answers, and folding the two
  // together would make this guard fail for a reason its name does not state.
  const HAN = /[\u3400-\u4dbf\u4e00-\u9fff]/u;

  it.each(NON_HAN)('locale "%s" holds no Han characters in any value', (locale) => {
    const texts = TEXTS[locale] as unknown as Record<string, string>;
    const offenders = Object.entries(texts)
      .filter(([key, value]) =>
        typeof value === 'string'
        && !LANGUAGE_NAME_KEYS.includes(key)
        && HAN.test(value));
    expect(offenders, `${locale}.ts holds Han characters in: ${offenders.map(([k]) => k).join(', ')}`).toEqual([]);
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

describe('#1067 — one word for the wiki’s condition (Thai)', () => {
  // `lintAnalyzingLLM` and `wikiHealthStats` called the wiki's condition
  // `สุขภาพ`, the word for a body's health, while `workflow3Desc` in the same file
  // said `สภาพดี`. Two words for one idea makes the reader wonder whether the
  // panel is talking about two different checks.
  const KEYS = ['lintAnalyzingLLM', 'wikiHealthStats', 'workflow3Desc'] as const;

  it('uses one word for the condition, not two', () => {
    const texts = TEXTS.th as unknown as Record<string, string>;
    const joined = KEYS.map((key) => texts[key]).join('\n');
    const bodyMetaphor = joined.includes('สุขภาพ');
    const condition = joined.includes('สภาพ');
    expect(
      bodyMetaphor && condition,
      'th.ts says both สุขภาพ and สภาพ for the wiki’s condition',
    ).toBe(false);
  });
});

describe('#1067 — one name for one action (Thai)', () => {
  // The setting called the action `ซ่อมอัตโนมัติอัจฉริยะ` and the two buttons that
  // perform the same action called it something else. A reader who looks for one
  // name in the other place does not find it.
  const NAMES = ['autoSmartFixName', 'autoSmartFixNotice', 'lintModalFixAll', 'lintFixAllComplete'] as const;
  const ACTION = 'ซ่อมทั้งหมด';

  it.each(NAMES)('%s names the action the same way', (key) => {
    const texts = TEXTS.th as unknown as Record<string, string>;
    expect(texts[key], `th.ts ${key} does not say ${ACTION}`).toContain(ACTION);
  });
});

describe('#1067 — one word for the granularity setting (Chinese)', () => {
  // `提取颗粒度` is not a term; the setting is `粒度`. The name sat one string
  // above a guidance line that repeated it, so the two agreed with each other
  // and disagreed with the rest of the file.
  it('does not use the non-term 颗粒度', () => {
    const joined = values('zh').join('\n');
    expect(joined.includes('颗粒度'), 'zh.ts uses 颗粒度').toBe(false);
  });

  it('names the setting with 粒度', () => {
    const texts = TEXTS.zh as unknown as Record<string, string>;
    expect(texts.extractionGranularityName).toContain('粒度');
  });
});
