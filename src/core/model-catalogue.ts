// model-catalogue.ts — how a provider's model catalogue is asked for, and how
// its answer is read.
//
// Issue #1062. The Gemini provider could not list its models at all: the
// OpenAI-compatible prefix the plugin is configured with
// (`https://generativelanguage.googleapis.com/v1beta/openai`) has no
// `/models` route — measured 2026-11-29, `GET /v1beta/openai/models` answers
// 404 NOT_FOUND. The catalogue lives one level up, on Google's native API
// (`GET /v1beta/models` — measured 403 PERMISSION_DENIED without a key, i.e.
// the route exists). That endpoint is a *different API surface*: it wants the
// key in `x-goog-api-key` (measured: `Authorization: Bearer <AIza key>`
// answers 401 UNAUTHENTICATED, and the key never reaches the validator), and
// it answers in Google's own shape.
//
// Three rules therefore had to move together, and each is a pure function here
// so a test can reach it. The rules used to live inline in the settings tab's
// fetch callback, where no test could reach them — the same mistake Issue
// #758 recorded for the id filter.
//
// The three rules:
//
//   1. `geminiCatalogueUrl` — where Gemini's catalogue actually is.
//   2. `buildModelCatalogueHeaders` — how the key is presented per provider.
//   3. `parseModelCatalogueIds` — how the answer is read back into ids.

/**
 * The URL of Google's native model catalogue, derived from the base URL the
 * plugin is configured with.
 *
 * The plugin's Gemini base URL is the OpenAI-compatible prefix
 * (`…/v1beta/openai`); the catalogue is the parent directory's native
 * endpoint (`…/v1beta/models`). Only a trailing `/openai` segment is dropped,
 * so a base URL that does not carry one is left alone and gets `/models`
 * appended — the same shape every other provider uses.
 */
export function geminiCatalogueUrl(baseUrl: string): string {
  const base = baseUrl.trim().replace(/\/+$/, '');
  const parent = base.replace(/\/openai$/, '');
  return `${parent}/models`;
}

/**
 * The request headers a provider's catalogue endpoint expects.
 *
 * Anthropic-style providers take the key in `x-api-key` with a version
 * header; OpenAI-style ones take it in `Authorization: Bearer`. Gemini is the
 * third case: its native catalogue wants the key in `x-goog-api-key`, and
 * sending `Authorization` *as well* is worse than sending neither — measured
 * 2026-11-29, a request carrying both answers 401 UNAUTHENTICATED, because
 * the Bearer header is evaluated first and a Gemini API key is not an OAuth2
 * access token.
 *
 * The key is omitted entirely when it is empty, so a request is not made
 * with `Bearer ` and an empty token.
 */
export function buildModelCatalogueHeaders(
  provider: string,
  apiKey: string,
): Record<string, string> {
  const key = apiKey.trim();
  if (key.length === 0) return {};

  if (provider === 'anthropic' || provider === 'anthropic-compatible') {
    return { 'x-api-key': key, 'Anthropic-Version': '2023-06-01' };
  }
  if (provider === 'gemini') {
    return { 'x-goog-api-key': key };
  }
  return { Authorization: `Bearer ${key}` };
}

/**
 * Read a catalogue response into the model ids it offers.
 *
 * Two shapes are in the wild:
 *
 * - OpenAI-shaped: `{ "data": [ { "id": "gpt-4o" } ] }`.
 * - Google-shaped: `{ "models": [ { "name": "models/gemini-3.8-flash" } ] }`.
 *
 * Google's `name` carries the resource prefix `models/`, which is not part of
 * the model id: the chat endpoint takes `gemini-3.8-flash`, and a catalogue
 * entry that kept the prefix would offer an id the provider rejects. The
 * prefix is therefore stripped, which also keeps the id inside the filter's
 * rules — `models/gemini-3.8-flash` contains a `/`, and the filter drops any
 * id with a `/` except for the two providers whose catalogues use a namespace.
 *
 * A response that carries neither shape yields no ids, which the caller
 * treats as "this endpoint lists nothing" and moves on.
 */
export function parseModelCatalogueIds(payload: unknown): string[] {
  if (payload === null || typeof payload !== 'object') return [];
  const body = payload as { data?: unknown; models?: unknown };

  if (Array.isArray(body.data)) {
    const ids: string[] = [];
    for (const entry of body.data) {
      const id = readStringField(entry, 'id');
      if (id !== null) ids.push(id);
    }
    return ids;
  }

  if (Array.isArray(body.models)) {
    const ids: string[] = [];
    for (const entry of body.models) {
      const name = readStringField(entry, 'name');
      if (name === null) continue;
      ids.push(name.startsWith('models/') ? name.slice('models/'.length) : name);
    }
    return ids;
  }

  return [];
}

function readStringField(entry: unknown, field: string): string | null {
  if (entry === null || typeof entry !== 'object') return null;
  const value = (entry as Record<string, unknown>)[field];
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}
