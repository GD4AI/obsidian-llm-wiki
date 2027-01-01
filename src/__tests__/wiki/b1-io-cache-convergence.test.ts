import { describe, it, expect, vi } from 'vitest';
import { TFile, type App } from 'obsidian';
import { buildLogHeader } from '../../core/log-header';
import { LogWriter } from '../../wiki/engine-internals/log-writer';
import { findIncompletePages } from '../../core/incomplete-page-cleaner';
import { buildPageTerms } from '../../core/term-index';

describe('B1 (#1227) — log cap, metadataCache fast path, and unique-term wordGrams', () => {
  it('trims log.md at 512 KB during appendIngest just like appendLintFix', async () => {
    const writes: string[] = [];
    const header = '# Wiki Operation Log\n\n';
    const entry = (name: string) => `## [2026-01-01 00:00] ${name}\n\n${'x'.repeat(300_000)}\n\n`;
    const bigBody = entry('Old entry') + entry('Newer entry');
    const writer = new LogWriter({
      wikiFolder: 'wiki',
      wikiLanguage: 'en',
      commandName: 'Ingest',
      readFile: async () => header + bigBody,
      writeFile: async (_p, c) => { writes.push(c); },
    });

    await writer.appendIngest('Ingest', {
      source_file: 'notes/new.md',
      source_title: 'New note',
      created_pages: [],
      updated_pages: [],
      related_pages: [],
      key_points: [],
      entities: [],
      concepts: [],
      summary: 'summary',
    }, []);

    expect(writes).toHaveLength(1);
    expect(writes[0].startsWith(buildLogHeader('en', 'Ingest'))).toBe(true);
    expect(writes[0]).not.toContain('Old entry');
    expect(writes[0]).toContain('Newer entry');
    expect(writes[0]).toContain('New note');
  });

  it('uses metadataCache frontmatter without reading disk in findIncompletePages', async () => {
    const f1 = new TFile();
    f1.path = 'wiki/entities/done.md';
    const f2 = new TFile();
    f2.path = 'wiki/entities/incomplete.md';
    const readSpy = vi.fn(async () => '');
    const app = {
      vault: {
        getMarkdownFiles: () => [f1, f2],
        read: readSpy,
        cachedRead: readSpy,
      },
      metadataCache: {
        getFileCache: (f: TFile) => ({
          frontmatter: f === f2 ? { generation_complete: false } : { generation_complete: true },
        }),
      },
    } as unknown as App;

    const incomplete = await findIncompletePages(app, 'wiki');
    expect(incomplete).toEqual([f2]);
    expect(readSpy).not.toHaveBeenCalled();
  });

  it('counts character trigrams accurately when computing wordGrams once per unique term', () => {
    const pt = buildPageTerms({
      title: 'transformer transformer transformer',
      aliases: [],
      summary: '',
      text: '',
    });
    expect(pt.fields.title.tf.get('transformer')).toBe(3);
    expect(pt.fields.title.gramTf.get('tra')).toBe(3);
  });
});
