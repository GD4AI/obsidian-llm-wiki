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
  modelCatalogueProvider,
  isGoogleNativeCatalogueUrl,
  readNextPageToken,
  withCataloguePage,
  GOOGLE_CATALOGUE_PAGE_SIZE,
  MAX_CATALOGUE_PAGES,
  followCataloguePages,
  keepLmStudioChatModels,
  lmStudioCatalogueUrl,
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

// ─── The independent review of the first draft found four defects. Each rule
// below exists because that draft shipped without it. ─────────────────────────

describe('#1062 review — the credential must follow the endpoint, not the id', () => {
  it('keeps Bearer on a gateway, whatever the provider id says', () => {
    // A user fronting Gemini with LiteLLM / one-api / vLLM sets a base URL that
    // is not Google-hosted. That configuration fetched successfully before the
    // fix, because it got `Authorization: Bearer`. Picking the header from the
    // provider id alone sent `x-goog-api-key` and broke it.
    const gateway = 'https://gw.example/v1/models';
    expect(isGoogleNativeCatalogueUrl(gateway)).toBe(false);
    expect(buildModelCatalogueHeaders('gemini', 'sk-abc', gateway))
      .toEqual({ Authorization: 'Bearer sk-abc' });
  });

  it('uses x-goog-api-key when the URL really is Google’s native endpoint', () => {
    const native = 'https://generativelanguage.googleapis.com/v1beta/models';
    expect(isGoogleNativeCatalogueUrl(native)).toBe(true);
    expect(buildModelCatalogueHeaders('gemini', 'AIzaSyKey', native))
      .toEqual({ 'x-goog-api-key': 'AIzaSyKey' });
  });

  it('keeps the gateway path it was given', () => {
    // Stripping `/openai` from a gateway's path moves the request to a route
    // the gateway does not serve. Only Google's own host gets the strip.
    expect(geminiCatalogueUrl('https://gw.example/v1/openai'))
      .toBe('https://gw.example/v1/openai/models');
    expect(geminiCatalogueUrl('https://gw.example/v1')).toBe('https://gw.example/v1/models');
  });

  it('derives both answers from one input, so they cannot disagree', () => {
    for (const base of [
      'https://generativelanguage.googleapis.com/v1beta/openai',
      'https://gw.example/v1',
      'https://gw.example/v1/openai',
    ]) {
      const url = geminiCatalogueUrl(base);
      const headers = buildModelCatalogueHeaders('gemini', 'K', url);
      const google = isGoogleNativeCatalogueUrl(url);
      expect(
        Object.keys(headers),
        `${base} → ${url}: the header does not match the endpoint`,
      ).toEqual(google ? ['x-goog-api-key'] : ['Authorization']);
    }
  });
});

describe('#1062 review — an entry that cannot answer a chat is not offered', () => {
  // Google's catalogue lists every model the key can see. The settings tab sorts
  // the list and seeds the first entry when the user has chosen none, so an
  // unfiltered list hands a first-time user `aqa` — alphabetically first, and
  // unable to generate content.
  const googlePayload = {
    models: [
      { name: 'models/aqa', supportedGenerationMethods: ['generateAnswer'] },
      { name: 'models/embedding-001', supportedGenerationMethods: ['embedContent'] },
      { name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent', 'countTokens'] },
      { name: 'models/imagen-4.0-generate', supportedGenerationMethods: ['predict'] },
      { name: 'models/veo-3.0-generate', supportedGenerationMethods: ['predictLongRunning'] },
    ],
  };

  it('keeps only the entries that declare generateContent', () => {
    expect(parseModelCatalogueIds(googlePayload)).toEqual(['gemini-3.8-flash']);
  });

  it('would have seeded a non-chat model before this rule', () => {
    // The defect in one assertion: every id the payload offers, sorted the way
    // the settings tab sorts it. `aqa` wins, and it cannot chat.
    const all = googlePayload.models.map((m) => m.name.replace(/^models\//, '')).sort();
    expect(all[0]).toBe('aqa');
    expect(parseModelCatalogueIds(googlePayload).sort()[0]).toBe('gemini-3.8-flash');
  });

  it('keeps entries that declare no methods at all', () => {
    // An absent field is "unknown", and unknown must not empty the list.
    expect(parseModelCatalogueIds({ models: [{ name: 'models/gemini-x' }] }))
      .toEqual(['gemini-x']);
  });

  it('does not filter the OpenAI shape, which has no such field', () => {
    expect(parseModelCatalogueIds({ data: [{ id: 'text-embedding-3-small' }] }))
      .toEqual(['text-embedding-3-small']);
  });
});

describe('#1062 review — a paged catalogue is followed, not truncated', () => {
  it('reads the token', () => {
    expect(readNextPageToken({ models: [], nextPageToken: 'abc' })).toBe('abc');
  });

  it('reports no token when there is none', () => {
    expect(readNextPageToken({ models: [] })).toBeNull();
    expect(readNextPageToken({ nextPageToken: '   ' })).toBeNull();
    expect(readNextPageToken({ nextPageToken: 42 })).toBeNull();
    expect(readNextPageToken(null)).toBeNull();
  });

  it('asks for the largest documented page', () => {
    expect(withCataloguePage('https://x.example/v1beta/models'))
      .toBe(`https://x.example/v1beta/models?pageSize=${GOOGLE_CATALOGUE_PAGE_SIZE}`);
  });

  it('adds the token when there is one', () => {
    expect(withCataloguePage('https://x.example/models', 'tok'))
      .toBe(`https://x.example/models?pageSize=${GOOGLE_CATALOGUE_PAGE_SIZE}&pageToken=tok`);
  });

  it('keeps a query string the user already had', () => {
    // A Google API key may arrive as `?key=…` on a user-set base URL; a naive
    // `?` append would produce two question marks.
    const url = withCataloguePage('https://x.example/models?key=abc');
    expect(url).toContain('key=abc');
    expect(url.split('?').length).toBe(2);
  });

  it('does not duplicate a pageSize the URL already carries', () => {
    expect(withCataloguePage('https://x.example/models?pageSize=5'))
      .toBe('https://x.example/models?pageSize=5');
  });
});

describe('#1062 review — the provider mapping must not coerce gemini', () => {
  // What this catches, stated exactly: the fallback in
  // `modelCatalogueProvider` is a passthrough cast, so an id it does not name
  // comes back unchanged. The assertion therefore does NOT catch "the explicit
  // gemini line was deleted" — deleting that line still returns 'gemini' — and
  // claiming otherwise would be a green test that cannot fail. What it catches
  // is the plausible tidy-up: giving the fallback a default branch
  // (`return 'openai-compatible'`), which would put every Gemini candidate URL
  // back under the `/openai` prefix. That is the original bug.
  //
  // The load-bearing behaviour — that Gemini's catalogue URL is Google's native
  // endpoint — is pinned in `url-fallback.test.ts`, where removing
  // `buildModelsPaths`'s gemini branch makes the fetch miss the native URL.
  it('never returns a compat kind for gemini', () => {
    expect(modelCatalogueProvider('gemini')).not.toBe('openai-compatible');
    expect(modelCatalogueProvider('gemini')).not.toBe('anthropic-compatible');
  });

  it('passes an id it does not name through unchanged', () => {
    // Load-bearing: `buildModelsPaths` decides by this value, so coercing an
    // unknown id would silently change which URL a gateway is asked for.
    for (const id of ['ollama', 'lmstudio', 'custom', 'openrouter', 'bedrock-anthropic']) {
      expect(modelCatalogueProvider(id)).toBe(id);
    }
  });
});

describe('#1062 review — the paging loop is bounded and deduplicated', () => {
  it('collects every page and asks for the next token', async () => {
    const asked: Array<string | null> = [];
    const pages: Record<string, unknown> = {
      first: { models: [{ name: 'models/gemini-a', supportedGenerationMethods: ['generateContent'] }], nextPageToken: 'p2' },
      p2: { models: [{ name: 'models/gemini-b', supportedGenerationMethods: ['generateContent'] }] },
    };
    const ids = await followCataloguePages(async (token) => {
      asked.push(token);
      return pages[token ?? 'first'];
    });
    expect(ids).toEqual(['gemini-a', 'gemini-b']);
    expect(asked).toEqual([null, 'p2']);
  });

  it('stops at the page bound when a gateway echoes the same token forever', async () => {
    // Without the bound this never returns, and the settings panel runs it on
    // the main thread.
    let calls = 0;
    const ids = await followCataloguePages(async () => {
      calls += 1;
      return { models: [{ name: `models/gemini-${calls}` }], nextPageToken: 'always-the-same' };
    });
    expect(calls).toBe(MAX_CATALOGUE_PAGES);
    expect(ids.length).toBe(MAX_CATALOGUE_PAGES);
  });

  it('yields one id when two pages repeat it', async () => {
    const ids = await followCataloguePages(async (token) => (
      token === null
        ? { models: [{ name: 'models/gemini-a' }], nextPageToken: 'p2' }
        : { models: [{ name: 'models/gemini-a' }, { name: 'models/gemini-b' }] }
    ));
    expect(ids).toEqual(['gemini-a', 'gemini-b']);
  });

  it('yields nothing for a response in neither shape', async () => {
    expect(await followCataloguePages(async () => ({}))).toEqual([]);
  });
});

describe('LM Studio: only chat models reach the dropdown', () => {
  const BASE = 'http://localhost:1234/v1';
  // Ids and answer as LM Studio 0.4.32 gave them, reduced to the fields read.
  const ids = [
    'qwen/qwen4-35b-a3b',
    'text-embedding-bge-m3',
    'qwen4-35b-a3b-dflash2',
    'qwen/qwen3.8-27b',
  ];
  const answer = {
    models: [
      { type: 'llm', key: 'qwen/qwen4-35b-a3b', variants: ['qwen/qwen4-35b-a3b@4bit'], loaded_instances: [{ id: 'qwen/qwen4-35b-a3b' }] },
      { type: 'llm', key: 'qwen/qwen3.8-27b', variants: [], loaded_instances: [] },
      { type: 'embedding', key: 'text-embedding-bge-m3', loaded_instances: [{ id: 'my-embedder' }] },
    ],
  };
  const keep = (list: string[], payload: unknown) => keepLmStudioChatModels(list, BASE, async () => payload);

  it('asks the native endpoint beside the configured base URL', async () => {
    const asked: string[] = [];
    await keepLmStudioChatModels(ids, `${BASE}/`, async (url) => { asked.push(url); return answer; });
    expect(asked).toEqual(['http://localhost:1234/api/v1/models']);
    expect(lmStudioCatalogueUrl('http://localhost:1234')).toBe('http://localhost:1234/api/v1/models');
    expect(lmStudioCatalogueUrl('https://host/lm/v1')).toBe('https://host/lm/api/v1/models');
  });

  it('drops embedding models and draft models, and keeps the order', async () => {
    expect(await keep(ids, answer)).toEqual(['qwen/qwen4-35b-a3b', 'qwen/qwen3.8-27b']);
  });

  it('keeps a variant and the identifier of a loaded instance', async () => {
    const named = { models: [{ ...answer.models[0], loaded_instances: [{ id: 'my-qwen' }] }, answer.models[2]] };
    expect(await keep(['my-qwen', 'qwen/qwen4-35b-a3b@4bit', 'my-embedder'], named)).toEqual(['my-qwen', 'qwen/qwen4-35b-a3b@4bit']);
  });

  it.each([
    ['an older version', { error: 'Unexpected endpoint or method. (GET /api/v1/models)' }],
    ['no entries', { models: [] }],
    ['entries without a type', { models: [{ key: 'x' }, null] }],
    ['no object', null],
  ])('keeps the whole list on an unusable answer: %s', async (_name, payload) => {
    expect(await keep(ids, payload)).toEqual(ids);
  });

  it('keeps the whole list when the request fails', async () => {
    expect(await keepLmStudioChatModels(ids, BASE, async () => { throw new Error('HTTP 404'); })).toEqual(ids);
  });
});
