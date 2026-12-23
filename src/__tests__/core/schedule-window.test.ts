import { describe, expect, it } from 'vitest';
import {
  OFF_PEAK_DEFERRED_CAP,
  classifyUtcWindow,
  formatLocalRangeForUtcWindow,
  formatMinuteClock,
  formatUtcClock,
  formatUtcWindows,
  hasAutomaticOffPeakTarget,
  isInAllowedWindow,
  isWithinDailyCap,
  nextAllowedWindowStart,
  parseUtcWindows,
  resolveDailyCount,
  utcDateStamp,
} from '../../core/schedule-window';

function utc(iso: string): number {
  return Date.parse(iso);
}

describe('parseUtcWindows (#295 Slice 1)', () => {
  it('returns empty windows and no errors for blank input', () => {
    expect(parseUtcWindows('')).toEqual({ windows: [], errors: [] });
    expect(parseUtcWindows('   , \n  ')).toEqual({ windows: [], errors: [] });
  });

  it('parses multiple windows including DeepSeek UTC peak ranges', () => {
    const result = parseUtcWindows('01:00-04:00, 06:00-10:00');
    expect(result.errors).toEqual([]);
    expect(result.windows).toEqual([
      { startMin: 60, endMin: 240 },
      { startMin: 360, endMin: 600 },
    ]);
  });

  it('accepts semicolons, newlines, 24:00 end, and midnight wraparound', () => {
    const result = parseUtcWindows('22:00-02:00;\n00:00-24:00');
    expect(result.errors).toEqual([]);
    expect(result.windows).toEqual([
      { startMin: 1320, endMin: 120 },
      { startMin: 0, endMin: 1440 },
    ]);
  });

  it('reports explicit errors for malformed or zero-length ranges', () => {
    for (const bad of ['bad', '01:00-01:00', '25:00-26:00', '01:60-02:00', '24:00-02:00', '01:00-24:30']) {
      const result = parseUtcWindows(bad);
      expect(result.windows, `expected "${bad}" to produce no valid windows`).toEqual([]);
      expect(result.errors.length, `expected "${bad}" to report an error`).toBe(1);
    }
  });
});

describe('isInAllowedWindow (#295)', () => {
  it('allows all hours when empty and uses [start, end) semantics in UTC otherwise', () => {
    expect(isInAllowedWindow(utc('2026-12-23T02:00:00Z'), [])).toBe(true);
    const { windows } = parseUtcWindows('01:00-04:00, 06:00-10:00');
    expect(isInAllowedWindow(utc('2026-12-23T00:59:59Z'), windows)).toBe(false);
    expect(isInAllowedWindow(utc('2026-12-23T01:00:00Z'), windows)).toBe(true);
    expect(isInAllowedWindow(utc('2026-12-23T03:59:59Z'), windows)).toBe(true);
    expect(isInAllowedWindow(utc('2026-12-23T04:00:00Z'), windows)).toBe(false);
    expect(isInAllowedWindow(utc('2026-12-23T06:00:00Z'), windows)).toBe(true);
    expect(isInAllowedWindow(utc('2026-12-23T10:00:00Z'), windows)).toBe(false);
  });

  it('handles midnight wraparound windows', () => {
    const { windows } = parseUtcWindows('22:00-02:00');
    expect(isInAllowedWindow(utc('2026-12-23T21:59:59Z'), windows)).toBe(false);
    expect(isInAllowedWindow(utc('2026-12-23T22:00:00Z'), windows)).toBe(true);
    expect(isInAllowedWindow(utc('2026-12-23T23:59:59Z'), windows)).toBe(true);
    expect(isInAllowedWindow(utc('2026-12-24T00:00:00Z'), windows)).toBe(true);
    expect(isInAllowedWindow(utc('2026-12-24T01:59:59Z'), windows)).toBe(true);
    expect(isInAllowedWindow(utc('2026-12-24T02:00:00Z'), windows)).toBe(false);
  });
});

describe('nextAllowedWindowStart (#295)', () => {
  it('returns nowMs when currently inside an allowed window or when empty', () => {
    const now = utc('2026-12-23T02:12:34Z');
    const { windows } = parseUtcWindows('01:00-04:00, 06:00-10:00');
    expect(nextAllowedWindowStart(now, windows)).toBe(now);
    expect(nextAllowedWindowStart(now, [])).toBe(now);
  });

  it('returns the next allowed UTC minute boundary including across midnight', () => {
    const windows = parseUtcWindows('01:00-04:00, 06:00-10:00').windows;
    expect(nextAllowedWindowStart(utc('2026-12-23T04:30:45Z'), windows)).toBe(utc('2026-12-23T06:00:00Z'));
    expect(nextAllowedWindowStart(utc('2026-12-23T12:00:00Z'), windows)).toBe(utc('2026-12-24T01:00:00Z'));

    const wrap = parseUtcWindows('22:00-02:00').windows;
    expect(nextAllowedWindowStart(utc('2026-12-23T10:15:10Z'), wrap)).toBe(utc('2026-12-23T22:00:00Z'));
  });

  it('returns nowMs for full-day allowed windows', () => {
    const now = utc('2026-12-23T12:00:00Z');
    expect(nextAllowedWindowStart(now, parseUtcWindows('00:00-24:00').windows)).toBe(now);
  });
});

describe('UTC daily cap helpers (#295 Slice 1)', () => {
  it('formats UTC calendar dates and resets counters on day rollover or invalid data', () => {
    const t = utc('2026-12-23T00:05:00Z');
    expect(utcDateStamp(t)).toBe('2026-12-23');
    expect(resolveDailyCount('2026-12-23', 4, t)).toBe(4);
    expect(resolveDailyCount('2026-12-22', 4, t)).toBe(0);
    expect(resolveDailyCount('2026-12-23', -2, t)).toBe(0);
    expect(resolveDailyCount('2026-12-23', Number.NaN, t)).toBe(0);
    expect(resolveDailyCount(undefined, 9, t)).toBe(0);
  });

  it('treats cap <= 0 as unlimited and enforces strict upper bound otherwise', () => {
    expect(isWithinDailyCap(100, 0)).toBe(true);
    expect(isWithinDailyCap(100, -1)).toBe(true);
    expect(isWithinDailyCap(4, 5)).toBe(true);
    expect(isWithinDailyCap(5, 5)).toBe(false);
    expect(isWithinDailyCap(6, 5)).toBe(false);
  });

  it('formats UTC clock strings and exposes the 500-path cap', () => {
    expect(formatUtcClock(utc('2026-12-23T04:05:00Z'))).toBe('04:05 UTC');
    expect(formatUtcClock(utc('2026-12-23T23:59:59Z'))).toBe('23:59 UTC');
    expect(OFF_PEAK_DEFERRED_CAP).toBe(500);
  });

  it('serializes, classifies, and formats structured dropdown windows cleanly', () => {
    expect(formatMinuteClock(0)).toBe('00:00');
    expect(formatMinuteClock(1440)).toBe('24:00');
    expect(formatUtcWindows([
      { startMin: 60, endMin: 240 },
      { startMin: 300, endMin: 300 }, // empty filtered out
      { startMin: 1320, endMin: 120 },
    ])).toBe('01:00-04:00, 22:00-02:00');

    expect(classifyUtcWindow({ startMin: 60, endMin: 240 })).toBe('normal');
    expect(classifyUtcWindow({ startMin: 1320, endMin: 120 })).toBe('wraparound');
    expect(classifyUtcWindow({ startMin: 0, endMin: 1440 })).toBe('full-day');
    expect(classifyUtcWindow({ startMin: 120, endMin: 120 })).toBe('empty');

    expect(formatLocalRangeForUtcWindow({ startMin: 0, endMin: 1440 })).toBe('00:00–24:00');
    expect(formatLocalRangeForUtcWindow({ startMin: 60, endMin: 240 })).toMatch(/^\d{2}:\d{2}–\d{2}:\d{2}$/);
  });

  it('gates off-peak settings visibility on active automatic LLM triggers', () => {
    expect(hasAutomaticOffPeakTarget({ autoWatchSources: false, autoWatchMode: 'auto', periodicLint: 'off' })).toBe(false);
    expect(hasAutomaticOffPeakTarget({ autoWatchSources: true, autoWatchMode: 'notify', periodicLint: 'off' })).toBe(false);
    expect(hasAutomaticOffPeakTarget({ autoWatchSources: true, autoWatchMode: 'auto', periodicLint: 'off' })).toBe(true);
    expect(hasAutomaticOffPeakTarget({ autoWatchSources: false, autoWatchMode: 'notify', periodicLint: 'daily' })).toBe(true);
  });
});
