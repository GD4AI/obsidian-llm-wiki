// Shared AI-SDK error mapping for every provider client (#1231 follow-up).
// Kept apart from `openai-sdk-client.ts` so the Anthropic, OpenAI-compatible
// and Codex clients do not evaluate `@ai-sdk/openai` when they load.

import { APICallError, NoSuchModelError, InvalidPromptError } from 'ai';
import { bodyExcerpt, describeUnreadableBody } from './unreadable-body';


/**
 * Map AI-SDK errors to the plugin's existing error surface.
 *
 * Why this exists:
 *   - The plugin's Notice UI calls `(err as Error).message` everywhere.
 *   - AI-SDK's APICallError already includes the provider response body
 *     in `err.responseBody` and status in `err.statusCode`, but to keep
 *     the existing UI readable we embed those into Error.message.
 *   - This preserves the v1.22.5 behavior where Test Connection Notice
 *     shows e.g. `"status 429: You exceeded your current quota..."`.
 */
export function mapAiSdkError(err: unknown): Error {
  // Issue #892: classify by the SDK's marker, never by `instanceof`.
  //
  // `instanceof` compares class identity, and identity across module
  // boundaries holds only while exactly ONE copy of `@ai-sdk/provider` is in
  // the bundle. `ai` 7.0.142 added a third copy, and this chain silently
  // stopped matching an object that WAS an `APICallError` — so a 403 came
  // through as the provider's bare message with no `status 403:` prefix and no
  // `statusCode`, and `isUrlNotFoundError` downstream lost its first signal.
  //
  // The SDK ships `isInstance` on each error class for exactly this reason: it
  // reads a registered symbol on the value instead of walking the prototype
  // chain, so it answers the same question at any copy count. It is also a
  // type guard, so the narrowing below is the same as before.
  if (APICallError.isInstance(err)) {
    // APICallError.message is "Provider returned error [status]: message"
    // We rebuild it to match the v1.22.5 format exactly:
    //   "status <code>: <provider message>"
    //
    // Issue #916: a 2xx here does not mean the provider failed. The SDK
    // wraps a body it could not parse in an APICallError carrying the HTTP
    // status, so a request that succeeded arrives as an error with a 200.
    // Formatting that as `status 200: {the whole body}` reads as a
    // contradiction and pastes hundreds of characters of raw response into
    // the UI. The 4xx and 5xx format is unchanged — `core/url-fallback.ts`
    // parses `status 404: ...` to find a working base URL.
    const code = err.statusCode ?? 0;
    // A missing status is not "status 0". `APICallError` can carry no numeric
    // status — an error raised before headers arrived, or a gateway that wraps
    // its own error code in the message. Printing `status 0:` invents a fact and
    // buries the provider's sentence behind a number that means nothing.
    //
    // Everything outside 2xx takes this branch, whatever the code: this is the
    // pass-through path, and the provider's own text is what a user needs to
    // read. `status <code>:` is kept for a real status because
    // `core/url-fallback.ts` parses it to find a working base URL.
    const prefix = err.statusCode === undefined ? '' : `status ${code}: `;
    if (code >= 200 && code < 300) {
      const body = err.responseBody ?? '';
      // A 2xx can still carry a provider error object: `{"error":{"message":…}}`
      // with a 200 status is how several gateways say no. That is not an
      // unreadable body, it is a readable one that reports a failure, and the
      // message the provider wrote is more useful than an excerpt of its JSON.
      // `extractProviderMessage` falls back to the raw body, so it is only
      // consulted when it found a message of its own.
      const nestedMsg = providerMessageFromBody(body);
      if (nestedMsg) {
        const enriched = new Error(`HTTP ${code}: the provider reported an error: ${nestedMsg}`);
        (enriched as Error & { statusCode?: number; responseBody?: string }).statusCode = code;
        (enriched as Error & { statusCode?: number; responseBody?: string }).responseBody = body;
        return enriched;
      }
      const enriched = new Error(
        `HTTP ${code}: the request succeeded but the response body could not be read. `
        + `${describeUnreadableBody(body)} `
        + `Body starts: ${bodyExcerpt(body)}`,
      );
      (enriched as Error & { statusCode?: number; responseBody?: string }).statusCode = code;
      (enriched as Error & { statusCode?: number; responseBody?: string }).responseBody = body;
      return enriched;
    }
    const providerMsg = extractProviderMessage(err);
    const enriched = new Error(`${prefix}${providerMsg}`);
    // Attach useful properties for any code that reads them.
    (enriched as Error & { statusCode?: number; responseBody?: string }).statusCode = code;
    (enriched as Error & { statusCode?: number; responseBody?: string }).responseBody = err.responseBody ?? '';
    return enriched;
  }
  if (NoSuchModelError.isInstance(err)) {
    return new Error(`Unknown model: ${err.modelId ?? 'unspecified'} (${err.message})`);
  }
  if (InvalidPromptError.isInstance(err)) {
    return new Error(`Invalid prompt: ${err.message}`);
  }
  if (err instanceof Error) {
    return err;
  }
  return new Error(String(err));
}

/**
 * Pull the provider's diagnostic message out of an APICallError.
 *
 * Mirrors v1.22.5's `extractProviderErrorMessage` behavior:
 *   - OpenAI: `err.responseBody` is JSON `{error: {message: "..."}}`
 *   - Anthropic: `{type: "error", error: {message: "..."}}`
 *   - Gemini: `{error: {message: "..."}}`
 *   - Plain text (rare): raw body as-is
 */
function extractProviderMessage(err: APICallError): string {
  const body = err.responseBody;
  if (!body) return err.message;

  const nested = providerMessageFromBody(body);
  if (nested) return nested;
  return body;
}

/**
 * The provider's own message, or `''` when the body carries none.
 *
 * Split out from `extractProviderMessage` because that one falls back to the
 * raw body — which is right for a 4xx whose body IS the message, and wrong for
 * a 2xx, where a body with no `error` object is simply unreadable text.
 */
function providerMessageFromBody(body: string): string {
  if (!body) return '';
  try {
    const parsed = JSON.parse(body) as Record<string, unknown>;
    // OpenAI / Anthropic / Gemini all nest under `error.message` or `error.error.message`
    const errorObj = (parsed as { error?: { message?: string; error?: { message?: string } } }).error;
    if (errorObj) {
      if (typeof errorObj.message === 'string') return errorObj.message;
      if (errorObj.error && typeof errorObj.error.message === 'string') return errorObj.error.message;
    }
  } catch {
    // Not JSON — no nested message to find.
  }
  return '';
}
