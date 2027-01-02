// model-catalogue.ts — how a provider's model catalogue is asked for, and how
// its answer is read.
//
// Issue #1062. The Gemini provider could not list its models: the
// OpenAI-compatible prefix the plugin is configured with
// (`https://generativelanguage.googleapis.com/v1beta/openai`) has no `/models`
// route — measured 2026-11-29, `GET /v1beta/openai/models` answers 404
// NOT_FOUND. The catalogue lives one level up, on Google's native API
// (`GET /v1beta/models` — measured 403 PERMISSION_DENIED without a key, i.e.
// the route exists). That endpoint is a *different API surface*: it wants the
// key in `x-goog-api-key` (measured: `Authorization: Bearer <AIza key>`
// answers 401 UNAUTHENTICATED, and the key never reaches the validator), and it
// answers in Google's own shape, one page at a time.
//
// One rule governs all of it, and it is the rule this module exists to hold:
// **the credential form must follow the endpoint actually called.** An earlier
// draft picked the header from the provider id and the path from the base URL,
// which let them disagree — a user fronting Gemini with an OpenAI-compatible
// gateway (LiteLLM, one-api, vLLM) set a base URL that was *not* Google's, got
// `Bearer` before this change, and would have been sent `x-goog-api-key`
// afterwards. So every function below derives its answer from the URL.
//
// Which means: Google-hosted base → Google's native endpoint and Google's
// header; any other base → the OpenAI-compatible shape and `Bearer`, which is
// what worked before for those gateways and still works.

/** Host of Google's native Generative Language API. */
const GOOGLE_AI_HOST = 'generativelanguage.googleapis.com';

/**
 * The providers whose catalogue needs a shape of its own.
 *
 * `openai` and `anthropic` are named because the plugin treats them as the
 * first-party endpoints; every other id keeps its own name and is handled by
 * the generic OpenAI-compatible branch.
 */
export type ModelCatalogueProvider =
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'openai-compatible'
  | 'anthropic-compatible';

/**
 * Map a settings provider id to the catalogue kind it needs.
 *
 * This is one line of the fix and it used to live inline in the settings tab,
 * where no test could reach it — so deleting it restored the original bug while
 * every other test stayed green. It is a pure function now.
 */
export function modelCatalogueProvider(provider: string): ModelCatalogueProvider {
  if (provider === 'openai') return 'openai';
  if (provider === 'anthropic') return 'anthropic';
  // Issue #1062: Gemini's catalogue is on its own API surface. Casting it into
  // the OpenAI-compatible kind put every candidate URL under the `/openai`
  // prefix, where no `/models` route exists.
  if (provider === 'gemini') return 'gemini';
  return provider as 'openai-compatible' | 'anthropic-compatible';
}

/** Whether a URL is Google's native catalogue endpoint. */
export function isGoogleNativeCatalogueUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.host === GOOGLE_AI_HOST && /\/models$/.test(parsed.pathname);
  } catch {
    return false;
  }
}

/**
 * The URL of a catalogue, derived from the base URL the plugin is configured
 * with.
 *
 * Google-hosted base: drop a trailing `/openai` segment and ask the parent
 * directory's native endpoint. `…/v1beta/openai` → `…/v1beta/models`. A base
 * that is already native (`…/v1beta`) is left alone.
 *
 * Any other base — a gateway — keeps every path segment it has and gets
 * `/models` appended, which is what this code did before the fix and what those
 * gateways implement. Stripping `/openai` from a gateway's path would silently
 * move the request to a route the gateway does not serve.
 */
export function geminiCatalogueUrl(baseUrl: string): string {
  const base = baseUrl.trim().replace(/\/+$/, '');
  const parent = isGoogleHosted(base) ? base.replace(/\/openai$/, '') : base;
  return `${parent}/models`;
}

function isGoogleHosted(url: string): boolean {
  try {
    return new URL(url).host === GOOGLE_AI_HOST;
  } catch {
    return false;
  }
}

/**
 * The request headers a catalogue endpoint expects, decided by the endpoint.
 *
 * `anthropic`-style providers take the key in `x-api-key` with a version
 * header. Google's native catalogue wants `x-goog-api-key`, and sending
 * `Authorization` *as well* is worse than sending neither — measured
 * 2026-11-29, a request carrying both answers 401 UNAUTHENTICATED, because the
 * Bearer header is evaluated first and a Gemini API key is not an OAuth2
 * access token. Everything else takes `Authorization: Bearer`.
 *
 * The URL is the only thing that can decide this correctly: the same provider
 * id reaches Google's native endpoint directly and a gateway's `/models`
 * through a user-set base URL, and those two want different credentials.
 * `url` is optional only so the provider/id form stays available for callers
 * that have no URL yet; when it is absent the provider decides.
 *
 * The key is omitted entirely when it is empty, so a request is not made with
 * `Bearer ` and an empty token.
 */
export function buildModelCatalogueHeaders(
  provider: string,
  apiKey: string,
  url?: string,
): Record<string, string> {
  const key = apiKey.trim();
  if (key.length === 0) return {};

  if (url !== undefined && isGoogleNativeCatalogueUrl(url)) {
    return { 'x-goog-api-key': key };
  }
  if (provider === 'anthropic' || provider === 'anthropic-compatible') {
    return { 'x-api-key': key, 'Anthropic-Version': '2023-06-01' };
  }
  if (provider === 'gemini' && url === undefined) {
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
 * - Google-shaped: `{ "models": [ { "name": "models/gemini-3.8-flash",
 *   "supportedGenerationMethods": ["generateContent"] } ] }`.
 *
 * Two corrections apply to the Google shape, and both are load-bearing:
 *
 * Google's `name` carries the resource prefix `models/`, which is not part of
 * the model id: the chat endpoint takes `gemini-3.8-flash`, and a catalogue
 * entry that kept the prefix would offer an id the provider rejects. The
 * prefix is stripped, which also keeps the id inside the filter's rules —
 * `models/gemini-3.8-flash` contains a `/`, and the filter drops any id with a
 * `/` except for the two providers whose catalogues use a namespace.
 *
 * Google's list is every model the key can see: embeddings, `imagen`, `veo`,
 * `aqa`, text-to-speech, `learnlm`. Only some of them can answer a chat
 * completion. Offering the rest is not cosmetic: the settings tab sorts the
 * list and seeds the first entry when the user has not chosen one, so an
 * unfiltered list hands a first-time user `aqa` — the alphabetically first
 * entry, which cannot generate content — and their first ingest fails. When an
 * entry declares `supportedGenerationMethods`, only `generateContent` entries
 * are kept. Entries that do not declare the field are kept, so a Google-shaped
 * response from an older or thinner endpoint still lists something.
 *
 * A response in neither shape yields no ids, which the caller treats as "this
 * endpoint lists nothing" and moves on.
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
      if (!canGenerateContent(entry)) continue;
      ids.push(name.startsWith('models/') ? name.slice('models/'.length) : name);
    }
    return ids;
  }

  return [];
}

/**
 * Whether an entry can answer a chat completion.
 *
 * `true` when the entry declares no `supportedGenerationMethods` at all — an
 * absent field is "unknown", and unknown must not empty the list.
 */
function canGenerateContent(entry: unknown): boolean {
  if (entry === null || typeof entry !== 'object') return true;
  const methods = (entry as { supportedGenerationMethods?: unknown }).supportedGenerationMethods;
  if (!Array.isArray(methods)) return true;
  return methods.includes('generateContent');
}

/**
 * The token for the next page of a Google-shaped catalogue, or `null`.
 *
 * Google answers at most 50 models per page by default and never more than
 * 1000, so a single GET returns a subset of an account's catalogue and says so
 * only here. Ignoring this token reported a truncated list as a complete one.
 */
export function readNextPageToken(payload: unknown): string | null {
  if (payload === null || typeof payload !== 'object') return null;
  const token = (payload as { nextPageToken?: unknown }).nextPageToken;
  if (typeof token !== 'string') return null;
  const trimmed = token.trim();
  return trimmed.length === 0 ? null : trimmed;
}

/**
 * The page size to ask Google for. 1000 is the documented maximum, so a
 * catalogue of ordinary size arrives in one page and the token loop below is a
 * safety net rather than the normal path.
 */
export const GOOGLE_CATALOGUE_PAGE_SIZE = 1000;

/**
 * How many catalogue pages one fetch will follow.
 *
 * Ten pages at the maximum page size is ten thousand models — far past any real
 * account. The bound exists so a gateway that echoes a `nextPageToken` forever
 * cannot hang the settings panel, which runs this loop on the main thread.
 */
export const MAX_CATALOGUE_PAGES = 10;

/**
 * Follow a catalogue's pages and return every id it offers, once each.
 *
 * `fetchPage` receives the token to ask for (null on the first call) and returns
 * the raw payload; this function reads the ids, reads the next token, and stops
 * when the token runs out or `MAX_CATALOGUE_PAGES` is reached.
 *
 * It exists as a function rather than a loop inside the settings tab's click
 * handler for the reason the first review of #1062 gave: code that only runs on
 * a button click is code no test reaches, and a paging loop that never
 * terminates hangs the panel on the main thread. A `fetchPage` that always
 * returns the same token exercises exactly that bound.
 */
export async function followCataloguePages(
  fetchPage: (pageToken: string | null) => Promise<unknown>,
): Promise<string[]> {
  const ids: string[] = [];
  let token: string | null = null;
  for (let page = 0; page < MAX_CATALOGUE_PAGES; page++) {
    const payload = await fetchPage(token);
    for (const id of parseModelCatalogueIds(payload)) {
      if (!ids.includes(id)) ids.push(id);
    }
    token = readNextPageToken(payload);
    if (token === null) break;
  }
  return ids;
}

/**
 * Add catalogue paging parameters to a URL that may already carry a query
 * string.
 *
 * `URL`/`URLSearchParams` rather than string concatenation, because a Google
 * API key may arrive as `?key=…` on a user-set base URL and a naive `?` append
 * would produce two question marks.
 */
export function withCataloguePage(url: string, pageToken?: string | null): string {
  try {
    const parsed = new URL(url);
    if (!parsed.searchParams.has('pageSize')) {
      parsed.searchParams.set('pageSize', String(GOOGLE_CATALOGUE_PAGE_SIZE));
    }
    if (pageToken) parsed.searchParams.set('pageToken', pageToken);
    else parsed.searchParams.delete('pageToken');
    return parsed.toString();
  } catch {
    return url;
  }
}

/**
 * LM Studio's own catalogue, derived from the OpenAI-compatible base URL:
 * `http://localhost:1234/v1` → `http://localhost:1234/api/v1/models`.
 *
 * LM Studio's `/v1/models` names every model without its type. This endpoint
 * has the type, and it does not list draft models for speculative decoding.
 */
export function lmStudioCatalogueUrl(baseUrl: string): string {
  const root = baseUrl.trim().replace(/\/+$/, '').replace(/\/v1$/, '');
  return `${root}/api/v1/models`;
}

/**
 * The ids from LM Studio's `/v1/models` that can answer a chat request.
 *
 * `/v1/models` names a model by its key, by a variant of it, or by the
 * identifier the user gave a loaded instance, so all three are accepted.
 *
 * This only narrows a list the user already had. Without a usable answer — an
 * LM Studio version without the endpoint answers 200 with an `error` field —
 * the ids come back unchanged.
 */
export async function keepLmStudioChatModels(
  ids: string[],
  baseUrl: string,
  fetchJson: (url: string) => Promise<unknown>,
): Promise<string[]> {
  let payload: unknown;
  try {
    payload = await fetchJson(lmStudioCatalogueUrl(baseUrl));
  } catch {
    return ids;
  }
  const models = (payload as { models?: unknown } | null)?.models;
  if (!Array.isArray(models) || !models.some(m => readStringField(m, 'type') !== null)) return ids;

  const chat = new Set<unknown>();
  for (const model of models) {
    if (readStringField(model, 'type') !== 'llm') continue;
    const { variants, loaded_instances: instances } = model as { variants?: unknown; loaded_instances?: unknown };
    chat.add(readStringField(model, 'key'));
    if (Array.isArray(variants)) for (const variant of variants) chat.add(variant);
    if (Array.isArray(instances)) for (const instance of instances) chat.add(readStringField(instance, 'id'));
  }
  return ids.filter(id => chat.has(id));
}

function readStringField(entry: unknown, field: string): string | null {
  if (entry === null || typeof entry !== 'object') return null;
  const value = (entry as Record<string, unknown>)[field];
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}
