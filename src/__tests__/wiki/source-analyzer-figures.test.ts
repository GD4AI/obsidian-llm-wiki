import { describe, expect, it, vi } from 'vitest';
import type { TFile } from 'obsidian';
import { DEFAULT_SETTINGS, type EngineContext, type LLMClient } from '../../types';
import {
  SourceAnalysisLLMSchema,
  SourceAnalysisWithImagesLLMSchema,
} from '../../llm-sdk/output-schemas';
import { SourceAnalyzer } from '../../wiki/source-analyzer';
import * as imageAnalyzer from '../../wiki/source-image-analyzer';
import { assembleFinalContent } from '../../wiki/page-factory/mentions-integration';
import { parsePageFigures } from '../../core/page-figures';

function makeContext(overrides: Partial<EngineContext['settings']> = {}, rawContent = 'Alpha discusses [[Beta]] in depth.'): {
  ctx: EngineContext;
  schemasSeen: unknown[];
  promptsSeen: string[];
} {
  const schemasSeen: unknown[] = [];
  const promptsSeen: string[] = [];
  const client: LLMClient = {
    createMessage: vi.fn(async (params) => {
      schemasSeen.push(params.response_format?.schema);
      promptsSeen.push(String(params.messages[0]?.content ?? ''));
      return JSON.stringify({
        source_title: 'Test Note',
        summary: 'Summary.',
        entities: [{ name: 'Alpha', type: 'product', summary: 'Alpha desc.', mentions_in_source: ['Alpha'], relevant_images: [1, 99] }],
        concepts: [{ name: 'Beta', type: 'method', summary: 'Beta desc.', mentions_in_source: ['Beta'], relevant_images: [2] }],
      });
    }),
  } as unknown as LLMClient;

  const ctx = {
    settings: { ...DEFAULT_SETTINGS, wikiFolder: 'wiki', wikiLanguage: 'en', ...overrides },
    app: {
      vault: { read: vi.fn(async () => rawContent), getMarkdownFiles: () => [] },
      metadataCache: { getFileCache: () => null },
    },
    getClient: () => client,
    buildSystemPrompt: vi.fn(async () => 'system'),
    getExistingWikiPages: vi.fn(async () => []),
  } as unknown as EngineContext;

  return { ctx, schemasSeen, promptsSeen };
}

const NOTE_FILE = {
  path: 'notes/Test Note.md',
  basename: 'Test Note',
  extension: 'md',
} as unknown as TFile;

describe('#1173 — SourceAnalyzer schema gating & figure wiring', () => {
  it('sends unchanged SourceAnalysisLLMSchema for an image-less ingest', async () => {
    const { ctx, schemasSeen, promptsSeen } = makeContext({ analyzeEmbeddedImages: false });
    const analyzer = new SourceAnalyzer(ctx);

    const analysis = await analyzer.analyzeSource(NOTE_FILE);
    expect(schemasSeen.length).toBeGreaterThan(0);
    expect(schemasSeen[0]).toBe(SourceAnalysisLLMSchema);
    expect(promptsSeen[0]).not.toContain('[img:');
    expect(analysis?.entities[0].figures).toBeUndefined();
    expect(analysis?.concepts[0].figures).toBeUndefined();
  });

  it('sends SourceAnalysisWithImagesLLMSchema and attaches validated figures when captions exist', async () => {
    const spy = vi.spyOn(imageAnalyzer, 'analyzeEmbeddedImages').mockResolvedValueOnce({
      evidence: '### Image 1\nChart one.\n\n### Image 2\nDiagram two.',
      report: {
        discovered: 2,
        queued: 2,
        sent: 2,
        analyzed: 2,
        packages: 1,
        convertedGifs: 0,
        failedPackages: 0,
        skipped: [],
        evidenceSaved: false,
        evidence: [
          { index: 1, path: 'wiki/assets/one.png', contextBefore: '', contextAfter: '', description: 'Chart one.', status: 'analyzed' },
          { index: 2, path: 'wiki/assets/two.png', contextBefore: '', contextAfter: '', description: 'Diagram two.', status: 'analyzed' },
        ],
      },
    });
    try {
      const { ctx, schemasSeen, promptsSeen } = makeContext({ analyzeEmbeddedImages: true });
      const analyzer = new SourceAnalyzer(ctx);
      const analysis = await analyzer.analyzeSource(NOTE_FILE);

      expect(schemasSeen[0]).toBe(SourceAnalysisWithImagesLLMSchema);
      expect(promptsSeen[0]).toContain('[img:1]');
      expect(promptsSeen[0]).toContain('[img:2]');
      expect(analysis?.entities[0].figures).toEqual([
        { path: 'wiki/assets/one.png', caption: 'Chart one.' },
      ]);
      expect(analysis?.concepts[0].figures).toEqual([
        { path: 'wiki/assets/two.png', caption: 'Diagram two.' },
      ]);
    } finally {
      spy.mockRestore();
    }
  });

  it('assembleFinalContent merges existing and incoming figures across sources and caps at 3', async () => {
    const existingBody = [
      '## Description',
      '',
      'Alpha description.',
      '',
      '<!-- entity-figures:start -->',
      '## Figures',
      '',
      '![[wiki/assets/a.png]]',
      '',
      'Existing A.',
      '',
      '![[wiki/assets/b.png]]',
      '',
      'Existing B.',
      '<!-- entity-figures:end -->',
    ].join('\n');

    const assembled = await assembleFinalContent(
      { settings: { ...DEFAULT_SETTINGS, wikiFolder: 'wiki', wikiLanguage: 'en' } },
      '---\ntype: entity\n---',
      '## Description\n\nUpdated Alpha description.',
      {
        name: 'Alpha',
        type: 'product',
        summary: 'Alpha',
        mentions_in_source: [],
        figures: [
          { path: 'wiki/assets/b.png', caption: 'Dup B.' },
          { path: 'wiki/assets/c.png', caption: 'New C.' },
          { path: 'wiki/assets/d.png', caption: 'Overflow D.' },
        ],
      },
      { path: 'notes/Second.md', basename: 'Second' },
      existingBody,
    );

    expect(parsePageFigures(assembled)).toEqual([
      { path: 'wiki/assets/a.png', caption: 'Existing A.' },
      { path: 'wiki/assets/b.png', caption: 'Existing B.' },
      { path: 'wiki/assets/c.png', caption: 'New C.' },
    ]);
  });
});
