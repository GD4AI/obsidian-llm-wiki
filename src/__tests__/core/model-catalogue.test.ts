// model-catalogue.test.ts — Issue #1062.
//
// The Gemini provider could not list its models at all. The OpenAI-compatible
// prefix the plugin is configured with has no `/models` route (measured
// 2026-11-29: `GET /v1beta/openai/models` → 404 NOT_FOUND), the catalogue
// lives one level up on Google's native API (`GET /v1beta/models` → 403
// PERMISSION_DENIED without a key, so the route exists), that endpoint wants
// the key in `x-goog-api-key` (a Bearer header answers 401 UNAUTHENTICATED),
// and it answers in Google's shape rather than OpenAI's.
//
// Each of those three rules is a pure function in `core/model-catalogue.ts`,
// so a test can reach it. They used to live inline in the settings tab's
// fetch callback, where no test could reach them.

import { describe, it, expect } from 'vitest';
import {
  geminiCatalogueUrl,
  buildModelCatalogueHeaders,
  parseModelCatalogueIds,
} from '../../core/model-catalogue';

describe('#1062 — where Gemini keeps its catalogue', () => {
  it('asks the parent directory, not the OpenAI-compatible prefix', () => {
    // GET /v1beta/openai/models → 404 NOT_FOUND (measured 2026-11-29)
    // GET /v1beta/models        → 403 PERMISSION_DENIED, i.e. the route exists
    expect(geminiCatalogueUrl('https://generativelanguage.googleapis.com/v1beta/openai'))
      .toBe('https://generativelanguage.googleapis.com/v1beta/models');
  });

  it('tolerates a trailing slash on the base URL', () => {
    expect(geminiCatalogueUrl('https://generativelanguage.googleapis.com/v1beta/openai/'))
      .toBe('https://generativelanguage.googleapis.com/v1beta/models');
  });

  it('leaves a base URL without the /openai prefix alone', () => {
    // A custom base keeps the ordinary shape every other provider uses.
    expect(geminiCatalogueUrl('https://proxy.example/v1')).toBe('https://proxy.example/v1/models');
  });

  it('does not strip a segment that only looks like a prefix', () => {
    expect(geminiCatalogueUrl('https://proxy.example/openai/v1'))
      .toBe('https://proxy.example/openai/v1/models');
  });
});

describe('#1062 — how the key is presented per provider', () => {
  it('gives Gemini the key in x-goog-api-key and no Authorization header', () => {
    // Sending both answers 401 UNAUTHENTICATED (measured 2026-11-29): the
    // Bearer header is evaluated first and a Gemini API key is not an OAuth2
    // access token.
    const headers = buildModelCatalogueHeaders('gemini', 'AIzaSyKey');
    expect(headers).toEqual({ 'x-goog-api-key': 'AIzaSyKey' });
    expect(Object.keys(headers)).not.toContain('Authorization');
  });

  it('gives OpenAI-style providers a Bearer header', () => {
    expect(buildModelCatalogueHeaders('openai', 'sk-abc'))
      .toEqual({ Authorization: 'Bearer sk-abc' });
    expect(buildModelCatalogueHeaders('openai-compatible', 'sk-abc'))
      .toEqual({ Authorization: 'Bearer sk-abc' });
  });

  it('gives Anthropic-style providers the key and the version header', () => {
    expect(buildModelCatalogueHeaders('anthropic', 'sk-ant-abc'))
      .toEqual({ 'x-api-key': 'sk-ant-abc', 'Anthropic-Version': '2023-06-01' });
  });

  it('sends no key at all when there is none', () => {
    expect(buildModelCatalogueHeaders('openai', '')).toEqual({});
    expect(buildModelCatalogueHeaders('openai', '   ')).toEqual({});
  });
});

describe('#1062 — how the catalogue answer is read', () => {
  it('reads an OpenAI-shaped catalogue', () => {
    expect(parseModelCatalogueIds({ data: [{ id: 'gpt-4o' }, { id: 'gpt-4o-mini' }] }))
      .toEqual(['gpt-4o', 'gpt-4o-mini']);
  });

  it("reads Google's catalogue and strips the resource prefix", () => {
    // The chat endpoint takes `gemini-3.8-flash`; the catalogue entry is
    // `models/gemini-3.8-flash`. Keeping the prefix would offer an id the
    // provider rejects.
    expect(parseModelCatalogueIds({
      models: [
        { name: 'models/gemini-3.8-flash', displayName: 'Gemini 3.8 Flash' },
        { name: 'models/gemini-3.8-pro' },
      ],
    })).toEqual(['gemini-3.8-flash', 'gemini-3.8-pro']);
  });

  it('keeps a name that carries no prefix', () => {
    expect(parseModelCatalogueIds({ models: [{ name: 'gemini-3.8-flash' }] }))
      .toEqual(['gemini-3.8-flash']);
  });

  it('skips entries that carry no usable id', () => {
    expect(parseModelCatalogueIds({
      data: [{ id: 'gpt-4o' }, { id: '' }, { id: 42 }, {}, null, 'gpt-5'],
    })).toEqual(['gpt-4o']);
  });

  it('yields nothing for a response in neither shape', () => {
    expect(parseModelCatalogueIds({})).toEqual([]);
    expect(parseModelCatalogueIds({ object: 'list' })).toEqual([]);
    expect(parseModelCatalogueIds(null)).toEqual([]);
    expect(parseModelCatalogueIds('nonsense')).toEqual([]);
  });
});
