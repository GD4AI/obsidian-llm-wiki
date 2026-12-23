/**
 * Status bar text composition for ingestion progress.
 *
 * Pure functions — zero IO. Composes the existing localized status-bar label
 * (e.g. "提取中... 点击取消") with the current document name and, during a
 * folder batch run, the [current/total] counter.
 *
 * v1.25.11 PATCH #169: also accepts a fine-grained `stage` label that is
 * sandwiched between the filename and the always-visible base label, so the
 * user sees "My Note · Generating summary · 提取中... 点击取消" instead of
 * just the base label. The base label is preserved (not removed) — the
 * stage is ADD-only emission, never a replacement, so the always-visible
 * cancel hint remains clickable throughout every stage of every long
 * ingest / lint / PDF / batch operation.
 *
 * Examples (label = "提取中... 点击取消"):
 *   single:        "My Note · 提取中... 点击取消"
 *   single+stage:  "My Note · Generating summary · 提取中... 点击取消"
 *   batch:         "[4/10] My Note · 提取中... 点击取消"
 *   batch+stage:   "[4/10] My Note · Generating summary · 提取中... 点击取消"
 *   no info:       "提取中... 点击取消"  (backward-compatible fallback)
 */

export interface BatchProgress {
  current: number;
  total: number;
}

/**
 * Compose the status-bar text.
 *
 * @param label    Always-visible base label (e.g. localized "提取中... 点击取消").
 *                 This is NEVER replaced — `stage` is an additional sandwiched
 *                 segment, not a replacement. Preserves the always-visible
 *                 cancel affordance.
 * @param filename Optional page basename; trimmed, empty/whitespace = omitted.
 * @param batch    Optional batch progress; when set, prefixes "[c/t] ".
 * @param stage    Optional fine-grained stage label (e.g. "Generating summary").
 *                 Sandwiched between filename and the base label. Empty/whitespace
 *                 = omitted (backward-compatible with the v3 plan's "ADD-only emission"
 *                 contract — stage is never a replacement for the base label).
 */
export function buildIngestStatusBarText(
  label: string,
  filename?: string,
  batch?: BatchProgress | null,
  stage?: string
): string {
  const prefix = batch ? `[${batch.current}/${batch.total}] ` : '';
  // Each segment is either present (non-empty after trim) or absent;
  // absent segments drop out via `filter(Boolean)` and the rest join on
  // the uniform ` · ` separator. The base `label` is always last (never
  // a replacement — see v3 plan: ADD-only emission, cancel affordance
  // stays put).
  const body = [filename?.trim(), stage?.trim(), label].filter(Boolean).join(' · ');
  return `${prefix}${body}`;
}

/**
 * B2 fix (v1.26.3 PATCH follow-up): the granular progress text emitted
 * by `wikiEngine.updateStatusBar` must preserve the always-visible
 * "click to cancel" affordance. The update path (command-registry.ts
 * setStatusBarUpdateCallback) used to call setText(raw) which dropped
 * the base label entirely; this helper restores the
 * `buildIngestStatusBarText(label, undefined, undefined, updateText)`
 * contract by picking the right active label and appending it.
 *
 * Pure function — no IO. Caller (command-registry) decides whether to
 * setText the result or hide the bar when null is returned.
 *
 * Precedence: ingest > lint (they are mutex in practice; this is
 * defensive in case a future bug lets them overlap).
 */
/**
 * Internal engine diagnostics emitted on `onProgress` for tests and debug logs.
 * Must not overwrite the user-facing status bar or persistent progress Notice (#1155).
 */
export function isDiagnosticProgressMessage(msg: string): boolean {
  return msg.startsWith('Candidate gate:') || msg.startsWith('Related lists:');
}

export interface ComposeStatusBarUpdateOptions {
  isIngesting: boolean;
  isLintRunning: boolean;
  ingestLabel: string;
  lintLabel: string;
  updateText: string;
  filename?: string;
  batch?: BatchProgress | null;
}

export function composeStatusBarUpdate(opts: ComposeStatusBarUpdateOptions): string | null {
  if (opts.isIngesting) {
    let stage = opts.updateText.trim();
    const fname = opts.filename?.trim();
    if (fname && stage.startsWith(`${fname} · `)) {
      stage = stage.slice(fname.length + 3);
    }
    return buildIngestStatusBarText(opts.ingestLabel, opts.filename, opts.batch, stage);
  }
  if (opts.isLintRunning) {
    return buildIngestStatusBarText(opts.lintLabel, undefined, undefined, opts.updateText);
  }
  return null;
}

/**
 * Split a composed status-bar string into a truncatable leading detail part
 * (batch counter, filename, stage) and a non-truncatable trailing action label
 * (e.g. "Ingesting... click to cancel") so ellipsis never hides the cancel hint.
 */
export interface StatusBarSegments {
  counter: string;
  filename: string;
  stage: string;
  action: string;
}

/**
 * Split a composed status-bar string into independently truncatable segments
 * (#1192): batch counter and trailing cancel hint never truncate, filename
 * truncates at its own width cap, and stage (which may carry a page name)
 * truncates at a wider cap.
 */
export function splitStatusBarSegments(
  fullText: string,
  actionLabel?: string,
  knownFilename?: string,
): StatusBarSegments {
  const { detail, action } = splitStatusBarParts(fullText, actionLabel);
  if (!detail) return { counter: '', filename: '', stage: '', action };

  const counterMatch = /^(\[\d+\/\d+\]\s+)/.exec(detail);
  const counter = counterMatch ? counterMatch[1] : '';
  const rest = detail.slice(counter.length);
  if (!rest) return { counter, filename: '', stage: '', action };

  const sepIdx = rest.indexOf(' · ');
  if (sepIdx !== -1) {
    return {
      counter,
      filename: rest.slice(0, sepIdx),
      stage: rest.slice(sepIdx + 3),
      action,
    };
  }

  const trimmedKnown = knownFilename?.trim();
  if (trimmedKnown && rest === trimmedKnown) {
    return { counter, filename: rest, stage: '', action };
  }
  if (knownFilename === '' || (trimmedKnown && rest !== trimmedKnown)) {
    return { counter, filename: '', stage: rest, action };
  }
  return { counter, filename: rest, stage: '', action };
}

export function splitStatusBarParts(
  fullText: string,
  actionLabel?: string,
): { detail: string; action: string } {
  const text = fullText.trim();
  const label = actionLabel?.trim();
  if (!label) return { detail: text, action: '' };
  if (text === label) return { detail: '', action: label };
  const suffix = ` · ${label}`;
  if (text.endsWith(suffix)) {
    return { detail: text.slice(0, -suffix.length), action: label };
  }
  return { detail: text, action: '' };
}
