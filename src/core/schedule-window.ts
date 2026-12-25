// #295 — Pure UTC allowed-window parsing, boundary checks,
// next-allowed-window calculation, and UTC daily-cap helpers.
//
// Zero Obsidian runtime imports, zero dependencies.

const MINUTES_PER_DAY = 24 * 60;
const MS_PER_MINUTE = 60 * 1000;
const RANGE_RE = /^(\d{2}):(\d{2})\s*-\s*(\d{2}):(\d{2})$/;

/** Maximum deferred source-note paths persisted on disk for off-peak scheduling (#295). */
export const OFF_PEAK_DEFERRED_CAP = 500;

/** One UTC daily time window using half-open `[startMin, endMin)` semantics. */
export interface UtcTimeWindow {
  /** Start minute of the UTC day (`0..1439`). */
  startMin: number;
  /** End minute of the UTC day (`1..1440`); when `endMin < startMin`, wraps past midnight. */
  endMin: number;
}

export interface ParseUtcWindowsResult {
  windows: UtcTimeWindow[];
  errors: string[];
}

function parseClockMinute(hourStr: string, minStr: string, allow2400: boolean): number | null {
  const hour = Number.parseInt(hourStr, 10);
  const minute = Number.parseInt(minStr, 10);
  if (!Number.isFinite(hour) || !Number.isFinite(minute) || minute < 0 || minute > 59) return null;
  if (hour === 24) {
    return allow2400 && minute === 0 ? MINUTES_PER_DAY : null;
  }
  if (hour < 0 || hour > 23) return null;
  return hour * 60 + minute;
}

/**
 * Parse comma/semicolon/newline-separated UTC `HH:MM-HH:MM` allowed windows.
 * Supports midnight wraparound (`22:00-02:00`) and full-day windows (`00:00-24:00`).
 */
export function parseUtcWindows(raw: string): ParseUtcWindowsResult {
  const windows: UtcTimeWindow[] = [];
  const errors: string[] = [];
  for (const part of raw.split(/[,;\n]+/)) {
    const token = part.trim();
    if (!token) continue;
    const match = RANGE_RE.exec(token);
    if (!match) {
      errors.push(`Invalid UTC window "${token}" (expected HH:MM-HH:MM).`);
      continue;
    }
    const startMin = parseClockMinute(match[1], match[2], false);
    const endMin = parseClockMinute(match[3], match[4], true);
    if (startMin === null || endMin === null || startMin === endMin) {
      errors.push(`Invalid UTC window range "${token}".`);
      continue;
    }
    windows.push({ startMin, endMin });
  }
  return { windows, errors };
}

function minuteInWindow(minuteOfDay: number, window: UtcTimeWindow): boolean {
  if (window.startMin < window.endMin) {
    return minuteOfDay >= window.startMin && minuteOfDay < window.endMin;
  }
  return minuteOfDay >= window.startMin || minuteOfDay < window.endMin;
}

function utcMinuteOfDay(nowMs: number): number {
  const d = new Date(nowMs);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

/**
 * True when `nowMs` is allowed to run under `allowedWindows` (`[start, end)` in UTC).
 * An empty list imposes no restriction and returns `true`.
 */
export function isInAllowedWindow(nowMs: number, allowedWindows: readonly UtcTimeWindow[]): boolean {
  if (allowedWindows.length === 0) return true;
  const minute = utcMinuteOfDay(nowMs);
  return allowedWindows.some(w => minuteInWindow(minute, w));
}

/**
 * Return `nowMs` when already inside an allowed window (or when no windows are
 * configured), or the exact epoch ms of the next allowed UTC minute boundary.
 * Returns `null` only if no valid minute exists.
 */
export function nextAllowedWindowStart(
  nowMs: number,
  allowedWindows: readonly UtcTimeWindow[],
): number | null {
  if (isInAllowedWindow(nowMs, allowedWindows)) return nowMs;
  const currentMinute = utcMinuteOfDay(nowMs);
  const floorMinuteMs = Math.floor(nowMs / MS_PER_MINUTE) * MS_PER_MINUTE;
  for (let offset = 1; offset <= MINUTES_PER_DAY; offset++) {
    const candidateMinute = (currentMinute + offset) % MINUTES_PER_DAY;
    if (allowedWindows.some(w => minuteInWindow(candidateMinute, w))) {
      return floorMinuteMs + offset * MS_PER_MINUTE;
    }
  }
  return null;
}

/** UTC calendar date stamp as `YYYY-MM-DD`, used for daily scheduling quotas. */
export function utcDateStamp(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

/** Resolve today's UTC scheduled count, resetting to `0` on day rollover or bad input. */
export function resolveDailyCount(
  storedDate: string | undefined,
  storedCount: number | undefined,
  nowMs: number,
): number {
  if (storedDate !== utcDateStamp(nowMs)) return 0;
  if (typeof storedCount !== 'number' || !Number.isFinite(storedCount) || storedCount < 0) return 0;
  return Math.floor(storedCount);
}

/** True when another scheduled item may run under `cap` (`cap <= 0` means unlimited). */
export function isWithinDailyCap(spentToday: number, cap: number): boolean {
  if (!Number.isFinite(cap) || cap <= 0) return true;
  return spentToday < cap;
}

/** Format an epoch timestamp as `HH:MM UTC` for notices, settings hints, and status bar. */
export function formatUtcClock(epochMs: number): string {
  const d = new Date(epochMs);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm} UTC`;
}

/** Format a minute-of-day (`0..1440`) as `HH:MM`. */
export function formatMinuteClock(minuteOfDay: number): string {
  if (minuteOfDay === MINUTES_PER_DAY) return '24:00';
  const clamped = ((Math.floor(minuteOfDay) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

/** Serialize structured UTC windows back into canonical `HH:MM-HH:MM` comma-separated form. */
export function formatUtcWindows(windows: readonly UtcTimeWindow[]): string {
  return windows
    .filter(w => w.startMin !== w.endMin)
    .map(w => `${formatMinuteClock(w.startMin)}-${formatMinuteClock(w.endMin)}`)
    .join(', ');
}

/** Classify a UTC window for clear inline UI badges (wraparound, full-day, empty). */
export function classifyUtcWindow(window: UtcTimeWindow): 'normal' | 'wraparound' | 'full-day' | 'empty' {
  if (window.startMin === window.endMin) return 'empty';
  if (window.startMin === 0 && window.endMin === MINUTES_PER_DAY) return 'full-day';
  if (window.startMin > window.endMin) return 'wraparound';
  return 'normal';
}

/** Format today's equivalent local wall-clock range for a UTC `[startMin, endMin)` window. */
export function formatLocalRangeForUtcWindow(
  window: UtcTimeWindow,
  refMs = Date.now(),
): string {
  const ref = new Date(refMs);
  const offsetMin = -ref.getTimezoneOffset();
  const toLocal = (utcMin: number): string => formatMinuteClock(utcMin + offsetMin);
  if (window.startMin === 0 && window.endMin === MINUTES_PER_DAY) return '00:00–24:00';
  return `${toLocal(window.startMin)}–${toLocal(window.endMin)}`;
}

/**
 * True when at least one automatic LLM trigger is enabled (`autoWatchSources`
 * in `auto` mode, or `periodicLint` != `off`). Controls whether off-peak
 * scheduling settings are shown in the Auto Maintenance tab.
 */
export function hasAutomaticOffPeakTarget(settings: {
  autoWatchSources?: boolean;
  autoWatchMode?: 'notify' | 'auto';
  periodicLint?: 'off' | 'daily' | 'weekly' | 'monthly';
}): boolean {
  const autoWatchActive = settings.autoWatchSources === true && settings.autoWatchMode === 'auto';
  const periodicLintActive = settings.periodicLint !== undefined && settings.periodicLint !== 'off';
  return autoWatchActive || periodicLintActive;
}
