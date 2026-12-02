import { describe, it, expect } from 'vitest';
import {
  getActiveEntityTags,
  getActiveConceptTags,
  getActiveSourceTags,
  normalizeVocabularyCsv,
  incomingTypeTag,
  foldToVocabulary,
} from '../../core/tag-vocab';
import { LLMWikiSettings } from '../../types';

describe('getActiveEntityTags / getActiveConceptTags', () => {
  it('returns hardcoded defaults when tagVocabularyMode is "default"', () => {
    const settings: Partial<LLMWikiSettings> = { tagVocabularyMode: 'default' };
    expect(getActiveEntityTags(settings as LLMWikiSettings)).toEqual([
      'person', 'organization', 'project', 'product', 'event', 'place', 'other'
    ]);
    expect(getActiveConceptTags(settings as LLMWikiSettings)).toEqual([
      'theory', 'method', 'field', 'phenomenon', 'standard', 'term', 'other'
    ]);
  });

  it('returns user-customized tags when tagVocabularyMode is "custom" (entity only)', () => {
    const settings: Partial<LLMWikiSettings> = {
      tagVocabularyMode: 'custom',
      customEntityTags: 'person, organization, Medical_Arzneimittel'
    };
    expect(getActiveEntityTags(settings as LLMWikiSettings)).toEqual([
      'person', 'organization', 'Medical_Arzneimittel'
    ]);
  });

  it('trims whitespace and filters empty entries from custom tags', () => {
    const settings: Partial<LLMWikiSettings> = {
      tagVocabularyMode: 'custom',
      customEntityTags: ' person , , organization , Medical_Arzneimittel '
    };
    expect(getActiveEntityTags(settings as LLMWikiSettings)).toEqual([
      'person', 'organization', 'Medical_Arzneimittel'
    ]);
  });

  it('preserves nested-tag syntax (slashes preserved in custom vocabulary)', () => {
    const settings: Partial<LLMWikiSettings> = {
      tagVocabularyMode: 'custom',
      customConceptTags: 'Kardiologie, Arzneimittel/Neurologie'
    };
    expect(getActiveConceptTags(settings as LLMWikiSettings)).toEqual([
      'Kardiologie', 'Arzneimittel/Neurologie'
    ]);
  });

  it('falls back to defaults when tagVocabularyMode is "custom" but custom field is empty', () => {
    const settings: Partial<LLMWikiSettings> = { tagVocabularyMode: 'custom', customEntityTags: '', customConceptTags: '' };
    expect(getActiveEntityTags(settings as LLMWikiSettings)).toEqual([
      'person', 'organization', 'project', 'product', 'event', 'place', 'other'
    ]);
    expect(getActiveConceptTags(settings as LLMWikiSettings)).toEqual([
      'theory', 'method', 'field', 'phenomenon', 'standard', 'term', 'other'
    ]);
  });

  it('deduplicates user custom tags against defaults (no duplicates in result)', () => {
    const settings: Partial<LLMWikiSettings> = {
      tagVocabularyMode: 'custom',
      customEntityTags: 'person, organization, person, organization'
    };
    expect(getActiveEntityTags(settings as LLMWikiSettings)).toEqual(['person', 'organization']);
  });

  it('returns defaults for undefined tagVocabularyMode (backward compat with old settings)', () => {
    const settings: Partial<LLMWikiSettings> = {};
    expect(getActiveEntityTags(settings as LLMWikiSettings)).toEqual([
      'person', 'organization', 'project', 'product', 'event', 'place', 'other'
    ]);
  });
});

describe('normalizeVocabularyCsv (Issue #85 v2 migration)', () => {
  it('trims whitespace and drops empty entries', () => {
    expect(normalizeVocabularyCsv(' person , , organization ')).toBe('person, organization');
  });

  it('dedupes case-insensitively, keeping first casing', () => {
    expect(normalizeVocabularyCsv('Person, person, PERSON')).toBe('Person');
  });

  it('preserves nested tag syntax with /', () => {
    expect(normalizeVocabularyCsv('Arzneimittel/Neurologie')).toBe('Arzneimittel/Neurologie');
  });

  it('returns empty string for empty input', () => {
    expect(normalizeVocabularyCsv('')).toBe('');
  });

  it('returns empty string for only commas/whitespace', () => {
    expect(normalizeVocabularyCsv(',,,')).toBe('');
    expect(normalizeVocabularyCsv('  ,  ,  ')).toBe('');
  });

  it('is idempotent on canonical input', () => {
    const canonical = 'alpha, beta, gamma';
    expect(normalizeVocabularyCsv(canonical)).toBe(canonical);
  });

  it('handles v1 leftover CSV (migrated from textarea input)', () => {
    expect(normalizeVocabularyCsv(' person , person , organization ')).toBe('person, organization');
  });
});

describe('getActiveSourceTags (Issue #85 v7)', () => {
  const baseSettings: LLMWikiSettings = {
    provider: 'anthropic', apiKey: '', openAICodexSecretId: '', providerApiKeySecretId: 'karpathywiki-provider-api-key', baseUrl: '', model: 'claude-sonnet-4-6',
    wikiFolder: 'wiki', language: 'en', wikiLanguage: 'en',
    maxConversationHistory: 30, extractionGranularity: 'standard',
    enableSchema: true, autoWatchSources: false, autoWatchMode: 'notify',
    autoWatchDebounceMs: 5000, watchedFolders: [], periodicLint: 'off',
    startupCheck: false, pageGenerationConcurrency: 3, batchDelayMs: 500,
    llmReady: false,
    maxTokensPerCall: 0,
    tagVocabularyMode: 'default',
    customEntityTags: '',
    customConceptTags: '',
    autoSmartFix: false,
    autoIngestNotificationLevel: 'notice',
    slugCase: 'lower' as const,
    createWelcomeNote: true,
    startupCheckNoticeLevel: 'visible' as const,
  };

  it('returns the hardcoded VALID_SOURCE_TAGS list', () => {
    const tags = getActiveSourceTags(baseSettings);
    expect(tags).toEqual([
      'paper', 'article', 'book', 'transcript', 'clippings',
      'notes', 'other',
    ]);
  });

  it('does NOT honor customEntityTags / customConceptTags (source vocab is static)', () => {
    const customSettings: LLMWikiSettings = { ...baseSettings,
      tagVocabularyMode: 'custom',
      customEntityTags: 'Medical_Arzneimittel, Kardiologie',
    };
    const tags = getActiveSourceTags(customSettings);
    expect(tags).not.toContain('Medical_Arzneimittel');
    expect(tags).not.toContain('Kardiologie');
    expect(tags).toContain('paper');
  });
});

describe('incomingTypeTag', () => {
  const dflt = { tagVocabularyMode: 'default' } as LLMWikiSettings;
  const custom = {
    tagVocabularyMode: 'custom',
    customEntityTags: 'Biochemie, Erkrankung, Arzneimittel',
    customConceptTags: 'Biochemie, Physiologie',
  } as LLMWikiSettings;

  it('passes the extracted type through under the default vocabulary', () => {
    expect(incomingTypeTag(dflt, 'entity', 'person')).toEqual(['person']);
    expect(incomingTypeTag(dflt, 'concept', 'theory')).toEqual(['theory']);
  });

  it('withholds the type when a custom vocabulary does not contain it', () => {
    expect(incomingTypeTag(custom, 'entity', 'other')).toBeUndefined();
    expect(incomingTypeTag(custom, 'concept', 'phenomenon')).toBeUndefined();
  });

  it('passes a type a custom vocabulary happens to contain', () => {
    expect(incomingTypeTag(custom, 'entity', 'Erkrankung')).toEqual(['Erkrankung']);
  });

  it('reads the vocabulary of the kind it was asked about', () => {
    // `Erkrankung` is in the entity list only.
    expect(incomingTypeTag(custom, 'concept', 'Erkrankung')).toBeUndefined();
  });

  it('returns nothing for a missing type', () => {
    expect(incomingTypeTag(dflt, 'entity', undefined)).toBeUndefined();
    expect(incomingTypeTag(dflt, 'entity', '')).toBeUndefined();
  });
});

describe('foldToVocabulary (Issue #527)', () => {
  const vocab = ['Biochemie', 'Erkrankung', 'Prävention', 'Entzündungsprozesse'];

  it('returns the exact term unchanged', () => {
    expect(foldToVocabulary('Biochemie', vocab)).toBe('Biochemie');
  });

  it('folds case onto the vocabulary spelling', () => {
    expect(foldToVocabulary('biochemie', vocab)).toBe('Biochemie');
    expect(foldToVocabulary('ERKRANKUNG', vocab)).toBe('Erkrankung');
  });

  it('folds diacritics both ways', () => {
    expect(foldToVocabulary('Pravention', vocab)).toBe('Prävention');
    expect(foldToVocabulary('Entzundungsprozesse', vocab)).toBe('Entzündungsprozesse');
  });

  it('does not fold plural or inflection — that is the model\'s call', () => {
    expect(foldToVocabulary('Erkrankungen', vocab)).toBeNull();
    expect(foldToVocabulary('Biochemisch', vocab)).toBeNull();
  });

  it('returns null for the built-in taxonomy under a custom vocabulary, and for blanks', () => {
    expect(foldToVocabulary('person', vocab)).toBeNull();
    expect(foldToVocabulary('other', vocab)).toBeNull();
    expect(foldToVocabulary('   ', vocab)).toBeNull();
  });
});

describe('incomingTypeTag with active domain vocabulary (S139)', () => {
  const settings = { tagVocabularyMode: 'default' } as never;

  it('rejects a settings-list type the harvest does not carry', () => {
    expect(incomingTypeTag(settings, 'concept', 'phenomenon', ['Sorte/Erkrankung'])).toBeUndefined();
  });

  it('admits a type the harvest carries, in the harvest spelling', () => {
    expect(incomingTypeTag(settings, 'concept', 'sorte/erkrankung', ['Sorte/Erkrankung'])).toEqual(['Sorte/Erkrankung']);
  });

  it('falls back to the settings lists when the harvest is empty', () => {
    expect(incomingTypeTag(settings, 'concept', 'phenomenon', [])).toEqual(['phenomenon']);
  });
});

describe('tag-vocab — the mode gates the custom text', () => {
  // The settings panel keeps whatever the user typed after they toggle back to
  // Default, and it shows that text as inactive. If the gate were missing, the
  // prompt would be injected with a vocabulary the panel says is not in force,
  // and the pages would be tagged with something the settings screen denies.
  const withCustom = {
    tagVocabularyMode: 'default',
    customEntityTags: 'paper, dataset',
    customConceptTags: 'algorithm',
  } as unknown as Parameters<typeof getActiveEntityTags>[0];

  it('ignores the custom entity text while the mode is default', () => {
    expect(getActiveEntityTags(withCustom)).not.toContain('paper');
  });

  it('ignores the custom concept text while the mode is default', () => {
    expect(getActiveConceptTags(withCustom)).not.toContain('algorithm');
  });

  it('uses the custom text once the mode selects it', () => {
    const custom = { ...withCustom, tagVocabularyMode: 'custom' } as typeof withCustom;
    expect(getActiveEntityTags(custom)).toEqual(['paper', 'dataset']);
    expect(getActiveConceptTags(custom)).toEqual(['algorithm']);
  });

  it('falls back to the defaults in custom mode with an empty field', () => {
    // Toggling to Custom before typing anything must not leave the plugin with no
    // vocabulary at all — an empty list would accept nothing and tag every page
    // with the fallback.
    const empty = {
      tagVocabularyMode: 'custom',
      customEntityTags: '   ',
      customConceptTags: '',
    } as unknown as Parameters<typeof getActiveEntityTags>[0];
    expect(getActiveEntityTags(empty).length).toBeGreaterThan(0);
    expect(getActiveConceptTags(empty).length).toBeGreaterThan(0);
  });
});
