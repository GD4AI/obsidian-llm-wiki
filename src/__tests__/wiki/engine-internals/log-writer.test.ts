/**
 * LogWriter unit tests — wiki operation log appender + size cap.
 *
 * Extracted from WikiEngine (2026-07-19). Verifies:
 *   - appendIngest writes H2 entry with date/time, deduped created pages,
 *     updated pages, contradictions, and metrics suffix
 *   - appendLintFix writes H2 entry with details
 *   - log file size cap (512 KB) trims oldest entries while preserving header
 *   - formatBytes via LogWriter's exposed helper
 */

import { describe, it, expect, vi } from 'vitest';
import { LogWriter } from '../../../wiki/engine-internals/log-writer';
import { buildLogHeader } from '../../../core/log-header';
import { parseLogEntries } from '../../../core/log-parser';
import { TEXTS } from '../../../texts';
import type { SourceAnalysis } from '../../../types';

function makeAnalysis(overrides: Partial<SourceAnalysis> = {}): SourceAnalysis {
  return {
    source_file: 'sources/test.md',
    source_title: 'Test Source',
    summary: '',
    entities: [],
    concepts: [],
    related_pages: [],
    key_points: [],
    created_pages: ['wiki/sources/test.md'],
    updated_pages: ['wiki/concepts/c1.md'],
    source_note_aliases: [],
    ...overrides,
  };
}

describe('LogWriter', () => {
  it('appendIngest writes H2 entry with date + time + source_title + metrics', async () => {
    const writeFile = vi.fn().mockResolvedValue(undefined);
    const readFile = vi.fn().mockResolvedValue('# Wiki Operation Log\n');
    const writer = new LogWriter({
      wikiFolder: 'wiki',
      wikiLanguage: 'en',
      commandName: TEXTS.en.cmdViewHistory,
      readFile,
      writeFile,
    });

    await writer.appendIngest('ingest', makeAnalysis({ source_title: 'Paper X' }), [], {
      durationSec: 28,
      model: 'claude-sonnet-4-5-20250929',
      sourceBytes: 4400,
    });

    expect(writeFile).toHaveBeenCalledTimes(1);
    const [path, content] = writeFile.mock.calls[0] as [string, string];
    expect(path).toBe('wiki/log.md');
    expect(content).toContain('## [');
    expect(content).toContain('ingest | Paper X');
    expect(content).toContain(' · 28s');
    expect(content).toContain(' · claude-sonnet-4-5'); // trailing 8-digit date stripped
    expect(content).toContain(' · 4.3KB'); // 4400 bytes → 4.3KB
  });

  it('appendIngest stamps the local calendar date, not the UTC one', async () => {
    // 00:30 local on 3 Sep. East of UTC the ISO date is still 2 Sep at this
    // hour; the log is read in local time, so the header must say 3 Sep.
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 8, 3, 0, 30));
    try {
      const writeFile = vi.fn().mockResolvedValue(undefined);
      const writer = new LogWriter({
        wikiFolder: 'wiki',
        wikiLanguage: 'en',
        commandName: TEXTS.en.cmdViewHistory,
        readFile: vi.fn().mockResolvedValue('# Wiki Operation Log\n'),
        writeFile,
      });
      await writer.appendIngest('ingest', makeAnalysis(), [], {});
      const [, content] = writeFile.mock.calls[0] as [string, string];
      expect(content).toContain('## [2026-09-03 00:30] ingest');
    } finally {
      vi.useRealTimers();
    }
  });

  it('appendIngest with no metrics omits the suffix entirely', async () => {
    const writeFile = vi.fn().mockResolvedValue(undefined);
    const readFile = vi.fn().mockResolvedValue('# Header\n');
    const writer = new LogWriter({
      wikiFolder: 'wiki',
      wikiLanguage: 'en',
      commandName: TEXTS.en.cmdViewHistory,
      readFile,
      writeFile,
    });

    await writer.appendIngest('ingest', makeAnalysis({ source_title: 'X' }), []);

    const content = (writeFile.mock.calls[0] as [string, string])[1];
    expect(content).toContain('ingest | X\n');
    expect(content).not.toContain(' · ');
  });

  it('appendIngest deduplicates created_pages', async () => {
    const writeFile = vi.fn().mockResolvedValue(undefined);
    const readFile = vi.fn().mockResolvedValue('');
    const writer = new LogWriter({
      wikiFolder: 'wiki',
      wikiLanguage: 'en',
      commandName: TEXTS.en.cmdViewHistory,
      readFile,
      writeFile,
    });

    await writer.appendIngest('ingest', makeAnalysis({
      created_pages: ['wiki/sources/p.md', 'wiki/sources/p.md', 'wiki/sources/q.md'],
    }), []);

    const content = (writeFile.mock.calls[0] as [string, string])[1];
    // LogWriter strips the `wiki/` prefix; the wiki link keeps the `.md`
    // suffix (the rendered log link points to the on-disk path).
    expect(content).toContain('[[sources/p.md]]');
    expect(content).toContain('[[sources/q.md]]');
    // Two occurrences of [[sources/p.md]], NOT three
    const occurrences = (content.match(/\[\[sources\/p\.md\]\]/g) ?? []).length;
    expect(occurrences).toBe(1);
  });

  it('appendIngest with contradictions includes them', async () => {
    const writeFile = vi.fn().mockResolvedValue(undefined);
    const readFile = vi.fn().mockResolvedValue('');
    const writer = new LogWriter({
      wikiFolder: 'wiki',
      wikiLanguage: 'en',
      commandName: TEXTS.en.cmdViewHistory,
      readFile,
      writeFile,
    });

    await writer.appendIngest('ingest', makeAnalysis(), [
      { claim: 'Sky is blue', source_page: 'page-a', contradicted_by: 'page-b', resolution: '' },
      { claim: 'Sky is green', source_page: 'page-c', contradicted_by: 'page-d', resolution: '' },
    ]);

    const content = (writeFile.mock.calls[0] as [string, string])[1];
    expect(content).toContain('Contradictions found');
    expect(content).toContain('- Sky is blue vs page-a');
    expect(content).toContain('- Sky is green vs page-c');
  });

  it('appendIngest writes header when log file does not exist', async () => {
    const writeFile = vi.fn().mockResolvedValue(undefined);
    const readFile = vi.fn().mockResolvedValue(null); // file missing
    const writer = new LogWriter({
      wikiFolder: 'wiki',
      wikiLanguage: 'en',
      commandName: TEXTS.en.cmdViewHistory,
      readFile,
      writeFile,
    });

    await writer.appendIngest('ingest', makeAnalysis(), []);
    const content = (writeFile.mock.calls[0] as [string, string])[1];
    // buildLogHeader produces a header line; we just verify it doesn't crash
    // and the entry is appended after the header
    expect(content).toContain('## [');
    expect(content).toContain('ingest | Test Source');
  });

  // A page updated both as an entity/concept and as a related page reached
  // this list twice, in two shapes — `wiki/concepts/X.md` and `X`. The list
  // carries vault paths now, so the two are the same string and dedup catches
  // them; the wikiFolder prefix is stripped so the link resolves in Obsidian.
  it('appendIngest renders an updated page once, as a resolvable link', async () => {
    const writeFile = vi.fn().mockResolvedValue(undefined);
    const writer = new LogWriter({
      wikiFolder: 'wiki', wikiLanguage: 'en',
      commandName: TEXTS.en.cmdViewHistory,
      readFile: vi.fn().mockResolvedValue('# Wiki Operation Log\n'), writeFile,
    });

    await writer.appendIngest('ingest', makeAnalysis({
      updated_pages: ['wiki/concepts/Warburg-Effekt.md', 'wiki/concepts/Warburg-Effekt.md', 'wiki/entities/LTBR.md'],
    }), []);

    const [, content] = writeFile.mock.calls[0] as [string, string];
    const line = content.split('\n').find(l => l.startsWith('**Updated pages**'))!;
    expect(line).toBe('**Updated pages**：[[concepts/Warburg-Effekt.md]], [[entities/LTBR.md]]');
    expect(line).not.toContain('[[wiki/');
  });

  // #677: a classification decision moves a page between the entity and concept
  // folders, and `fileManager.renameFile` rewrites the links pointing at it in
  // other files. The log named neither the move nor the rewrite, so the user
  // found changed notes and no record of why. The moved page's OLD address is
  // written as plain text on purpose: that path no longer exists, and a
  // wikilink to it would be a dead link in the log from the moment it is written.
  it('appendIngest names a moved page by its live address and its old one', async () => {
    const writeFile = vi.fn().mockResolvedValue(undefined);
    const writer = new LogWriter({
      wikiFolder: 'wiki', wikiLanguage: 'en',
      commandName: TEXTS.en.cmdViewHistory,
      readFile: vi.fn().mockResolvedValue('# Wiki Operation Log\n'), writeFile,
    });

    await writer.appendIngest('ingest', makeAnalysis(), [], undefined, undefined, [
      { from: 'wiki/concepts/Alzheimer-Demenz.md', to: 'wiki/entities/Alzheimer-Demenz.md', classification: 'entity' },
    ]);

    const [, content] = writeFile.mock.calls[0] as [string, string];
    const line = content.split('\n').find(l => l.startsWith('**Moved pages**'))!;
    expect(line).toBe(
      '**Moved pages**：1 — [[entities/Alzheimer-Demenz.md]] ← concepts/Alzheimer-Demenz.md · entity',
    );
  });

  it('appendIngest writes no moved-pages line when nothing moved', async () => {
    const writeFile = vi.fn().mockResolvedValue(undefined);
    const writer = new LogWriter({
      wikiFolder: 'wiki', wikiLanguage: 'en',
      commandName: TEXTS.en.cmdViewHistory,
      readFile: vi.fn().mockResolvedValue('# Wiki Operation Log\n'), writeFile,
    });

    await writer.appendIngest('ingest', makeAnalysis(), []);

    const [, content] = writeFile.mock.calls[0] as [string, string];
    expect(content).not.toContain('Moved pages');
  });

  it('appendLintFix writes H2 entry with details', async () => {
    const writeFile = vi.fn().mockResolvedValue(undefined);
    const readFile = vi.fn().mockResolvedValue('# Header\n');
    const writer = new LogWriter({
      wikiFolder: 'wiki',
      wikiLanguage: 'en',
      commandName: TEXTS.en.cmdViewHistory,
      readFile,
      writeFile,
    });

    await writer.appendLintFix('fix: dead link', 'Resolved [[broken]] → [[fixed]]');
    const [path, content] = writeFile.mock.calls[0] as [string, string];
    expect(path).toBe('wiki/log.md');
    expect(content).toContain('## [');
    expect(content).toContain('fix: dead link');
    expect(content).toContain('Resolved [[broken]] → [[fixed]]');
  });

  it('appendLintFix trims log when projected size exceeds 512 KB', async () => {
    // Build a "fat" existing log that's well over the 512 KB threshold.
    // We need fatLog.length + entry.length * 2 > 512 KB to engage the trim path.
    // Each chunk is ~600 bytes; 1200 chunks ≈ 720 KB.
    const fatHeader = '# Wiki Operation Log\n\n';
    const chunk = '## [2026-01-01 12:00] old entry\n\nLorem ipsum dolor sit amet, consectetur adipiscing elit. '.padEnd(600, 'x') + '\n\n';
    const chunks: string[] = [];
    for (let i = 0; i < 1200; i++) chunks.push(chunk);
    const fatLog = fatHeader + chunks.join('');

    const writeFile = vi.fn().mockResolvedValue(undefined);
    const readFile = vi.fn().mockResolvedValue(fatLog);
    const writer = new LogWriter({
      wikiFolder: 'wiki',
      wikiLanguage: 'en',
      commandName: TEXTS.en.cmdViewHistory,
      readFile,
      writeFile,
    });

    await writer.appendLintFix('fix: fresh entry', 'small content');
    const content = (writeFile.mock.calls[0] as [string, string])[1];
    // Trim happened — header preserved
    expect(content).toContain('# Wiki Operation Log');
    // Fresh entry appended
    expect(content).toContain('fix: fresh entry');
    // Old entries trimmed (size shrunk substantially)
    expect(content.length).toBeLessThan(fatLog.length);
  });

  describe('size cap', () => {
    const CAP = 512 * 1024;
    const bytes = (text: string) => new TextEncoder().encode(text).length;
    const entriesIn = (log: string) => parseLogEntries(log).length;
    const header = buildLogHeader('en', TEXTS.en.cmdViewHistory);
    /** A log of numbered entries, at least `size` bytes long. */
    const logOf = (size: number, body: string) => {
      const entry = (i: number) => `\n\n## [2026-01-01 12:00] entry ${String(i).padStart(5, '0')}\n\n${body}\n`;
      return header + Array.from({ length: Math.ceil(size / bytes(entry(0))) }, (_, i) => entry(i)).join('');
    };
    /** Append `times` small entries; returns the log after each write. */
    const append = async (log: string, times = 1) => {
      const states: string[] = [];
      const writer = new LogWriter({
        wikiFolder: 'wiki',
        wikiLanguage: 'en',
        commandName: TEXTS.en.cmdViewHistory,
        readFile: () => Promise.resolve(states[states.length - 1] ?? log),
        writeFile: (_path, content) => { states.push(content); return Promise.resolve(); },
      });
      for (let i = 0; i < times; i++) await writer.appendLintFix(`fresh ${i}`, 'small');
      return states;
    };

    it.each([['Latin', 'x'.repeat(600)], ['Chinese', '中'.repeat(200)]])(
      'measures the file in bytes: %s text is kept below the cap and trimmed above it',
      async (_script, body) => {
        const below = logOf(CAP * 0.9, body);
        expect((await append(below))[0].startsWith(below)).toBe(true);

        const [trimmed] = await append(logOf(CAP * 1.1, body));
        expect(bytes(trimmed)).toBeLessThan(CAP * 0.55);
        expect(bytes(trimmed)).toBeGreaterThan(CAP * 0.45);
      },
    );

    it('frees half the cap, so the writes that follow drop nothing', async () => {
      const states = await append(logOf(CAP * 1.1, 'x'.repeat(600)), 20);
      const counts = states.map(entriesIn);
      expect(counts).toEqual(counts.map((_, i) => counts[0] + i));
    });

    it('keeps the whole header and the newest entries, starting at an entry', async () => {
      const log = logOf(CAP * 1.1, '中'.repeat(200));
      const [trimmed] = await append(log);
      expect(trimmed.startsWith(`${header}\n## [2026-01-01 12:00] entry `)).toBe(true);
      expect(trimmed).toContain(log.slice(-5000));
      expect(trimmed).not.toContain('\uFFFD');
    });

    it('keeps the newest entry whole when it alone is larger than what a trim leaves', async () => {
      const big = `\n\n## [2026-01-02 12:00] big\n\n${'x'.repeat(CAP * 0.7)}\n`;
      const [trimmed] = await append(logOf(CAP * 0.5, 'x'.repeat(600)) + big);
      expect(trimmed).toContain(big.trimStart());
      expect(entriesIn(trimmed)).toBe(2);
    });

    it('leaves a file without entries as it is', async () => {
      const text = `# Notes\n\n${'x'.repeat(CAP)}`;
      expect((await append(text))[0].startsWith(text)).toBe(true);
    });
  });

  it('appendLintFix re-throws write errors (caller surfaces)', async () => {
    const writeFile = vi.fn().mockRejectedValue(new Error('disk full'));
    const readFile = vi.fn().mockResolvedValue('');
    const writer = new LogWriter({
      wikiFolder: 'wiki',
      wikiLanguage: 'en',
      commandName: TEXTS.en.cmdViewHistory,
      readFile,
      writeFile,
    });

    await expect(writer.appendLintFix('op', 'details')).rejects.toThrow('disk full');
  });
});

// Issue #793, second review: the log header's language and the command
// palette's language are different settings. The palette is registered from
// the INTERFACE language, so the header has to quote the command as it is
// registered there — a wiki-language header quoting a wiki-language command
// name points at a command the palette does not carry.
describe('LogWriter names the command as the palette registers it (#793)', () => {
  it('writes the registered command name even when the log language differs', async () => {
    const writeFile = vi.fn().mockResolvedValue(undefined);
    const readFile = vi.fn().mockResolvedValue(null);
    const writer = new LogWriter({
      wikiFolder: 'wiki',
      wikiLanguage: 'de',
      commandName: TEXTS.en.cmdViewHistory,
      readFile,
      writeFile,
    });

    await writer.appendLintFix('op', 'details');

    const [, content] = writeFile.mock.calls[0] as [string, string];
    expect(content).toContain(TEXTS.en.cmdViewHistory);
    expect(content).not.toContain(TEXTS.de.cmdViewHistory);
    // The rest of the header is still the log language's.
    expect(content).toMatch(/# Wiki Betriebsprotokoll/);
  });
});