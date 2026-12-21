import { describe, expect, it } from 'vitest';
import {
  formatSelectableImageEvidence,
  injectPageFiguresSection,
  mergePageFigures,
  parsePageFigures,
  resolveRelevantImages,
  stripPageFiguresSection,
} from '../../core/page-figures';
import { edgesForPage } from '../../core/build-graph';
import { scanDeadLinks, scanOrphans } from '../../wiki/lint/scanners';
import { generateDuplicateCandidates } from '../../wiki/lint/duplicate-detection';
import {
  SourceAnalysisLLMSchema,
  SourceAnalysisWithImagesLLMSchema,
} from '../../llm-sdk/output-schemas';
import { z } from 'zod';
import type { EmbeddedImageAnalysisReport } from '../../types';

function makeReport(overrides: Partial<EmbeddedImageAnalysisReport> = {}): EmbeddedImageAnalysisReport {
  return {
    discovered: 4,
    queued: 4,
    sent: 4,
    analyzed: 3,
    packages: 1,
    convertedGifs: 0,
    failedPackages: 0,
    skipped: [],
    evidenceSaved: false,
    evidence: [
      {
        index: 1,
        path: 'wiki/assets/fig-a.png',
        contextBefore: '',
        contextAfter: '',
        description: 'Architecture diagram showing [[entities/fake-target]] flow.',
        status: 'analyzed',
      },
      {
        index: 2,
        path: 'wiki/assets/fig-b.png',
        contextBefore: '',
        contextAfter: '',
        description: 'Bar chart comparing latency across tiers.',
        status: 'analyzed',
      },
      {
        index: 3,
        path: 'wiki/assets/fig-c.png',
        contextBefore: '',
        contextAfter: '',
        description: 'State machine diagram for retry logic.',
        status: 'analyzed',
      },
      {
        index: 4,
        path: 'wiki/assets/fig-d.png',
        contextBefore: '',
        contextAfter: '',
        status: 'failed',
        reason: 'timeout',
      },
    ],
    ...overrides,
  };
}

describe('#1173 — dynamic image-aware extraction schema', () => {
  it('keeps relevant_images OUT of the shared base SourceAnalysisLLMSchema', () => {
    const baseJson = z.toJSONSchema(SourceAnalysisLLMSchema) as {
      properties?: Record<string, { items?: { properties?: Record<string, unknown> } }>;
    };
    expect(baseJson.properties?.entities?.items?.properties).not.toHaveProperty('relevant_images');
    expect(baseJson.properties?.concepts?.items?.properties).not.toHaveProperty('relevant_images');
  });

  it('declares optional integer relevant_images on SourceAnalysisWithImagesLLMSchema', () => {
    const imgJson = z.toJSONSchema(SourceAnalysisWithImagesLLMSchema) as {
      properties?: Record<string, { items?: { properties?: Record<string, unknown> } }>;
    };
    expect(imgJson.properties?.entities?.items?.properties).toHaveProperty('relevant_images');
    expect(imgJson.properties?.concepts?.items?.properties).toHaveProperty('relevant_images');

    const parsed = SourceAnalysisWithImagesLLMSchema.parse({
      entities: [{ name: 'Alpha', relevant_images: [1, 2] }],
      concepts: [{ name: 'Beta' }],
    });
    expect(parsed.entities[0].relevant_images).toEqual([1, 2]);
  });
});

describe('#1173 — page-figures pure helpers', () => {
  it('formats only analyzed images with non-empty descriptions using [img:N] markers', () => {
    const formatted = formatSelectableImageEvidence(makeReport());
    expect(formatted.validIndices).toEqual([1, 2, 3]);
    expect(formatted.evidence).toContain('[img:1]');
    expect(formatted.evidence).toContain('[img:2]');
    expect(formatted.evidence).toContain('[img:3]');
    expect(formatted.evidence).not.toContain('[img:4]');
    expect(formatted.evidence).toContain('relevant_images');
  });

  it('validates, deduplicates, and caps resolved figures at 2 per item per source', () => {
    const report = makeReport();
    const figures = resolveRelevantImages(
      [99, -1, 1.5, '2', 4, 1, 1, 2, 3],
      report,
    );
    expect(figures).toHaveLength(2);
    expect(figures.map(f => f.path)).toEqual([
      'wiki/assets/fig-a.png',
      'wiki/assets/fig-b.png',
    ]);
    expect(resolveRelevantImages('not-an-array', report)).toEqual([]);
    expect(resolveRelevantImages([1], undefined)).toEqual([]);
  });

  it('injects, parses, merges, deduplicates, and caps figures at 3 per page', () => {
    const first = injectPageFiguresSection(
      '## Description\n\nAlpha is a system.',
      [
        { path: 'wiki/assets/fig-a.png', caption: 'Caption A.' },
        { path: 'wiki/assets/fig-b.png', caption: 'Caption B.' },
      ],
      { sectionLabel: 'Figures' },
    );
    expect(first).toContain('<!-- entity-figures:start -->');
    expect(first).toContain('## Figures');
    expect(first).toContain('![[wiki/assets/fig-a.png]]');
    expect(first).toContain('Caption A.');
    expect(first).toContain('<!-- entity-figures:end -->');

    const parsed = parsePageFigures(first);
    expect(parsed).toEqual([
      { path: 'wiki/assets/fig-a.png', caption: 'Caption A.' },
      { path: 'wiki/assets/fig-b.png', caption: 'Caption B.' },
    ]);

    const merged = mergePageFigures(parsed, [
      { path: 'Wiki/Assets/fig-a.png', caption: 'Duplicate should drop.' },
      { path: 'wiki/assets/fig-c.png', caption: 'Caption C.' },
      { path: 'wiki/assets/fig-d.png', caption: 'Caption D exceeds cap.' },
    ]);
    expect(merged.map(f => f.path)).toEqual([
      'wiki/assets/fig-a.png',
      'wiki/assets/fig-b.png',
      'wiki/assets/fig-c.png',
    ]);

    // Re-injecting is idempotent (only one ## Figures block).
    const twice = injectPageFiguresSection(first, merged, { sectionLabel: 'Figures' });
    expect((twice.match(/## Figures/g) || [])).toHaveLength(1);
    expect(stripPageFiguresSection(twice)).toBe('## Description\n\nAlpha is a system.');

    // Reviewed pages are left untouched.
    const reviewed = injectPageFiguresSection('## Description\n\nManual.', merged, {
      sectionLabel: 'Figures',
      pageIsReviewed: true,
    });
    expect(reviewed).toBe('## Description\n\nManual.');
  });

  it('strips ## Figures captions from graph edges, dead-link/orphan scans, and dedup', async () => {
    const pageWithFigures = injectPageFiguresSection(
      '---\ntype: entity\n---\n\n## Description\n\nReal content.',
      [{ path: 'wiki/assets/fig-a.png', caption: 'Caption naming [[entities/ghost]] and [[entities/lonely]].' }],
      { sectionLabel: 'Figures' },
    );
    const lonelyPage = '---\ntype: entity\n---\n\n## Description\n\nNo real inbound links.';

    // Graph builder ignores wikilinks in ## Figures.
    const edges = edgesForPage(
      pageWithFigures,
      'entities/alpha.md',
      new Set(['entities/alpha.md', 'entities/lonely.md']),
      'wiki',
    );
    expect(edges).toEqual([]);

    // Dead-link & orphan scanners ignore wikilinks in ## Figures.
    const pageMap = new Map([
      ['wiki/entities/alpha.md', { path: 'wiki/entities/alpha.md', basename: 'alpha', content: pageWithFigures }],
      ['wiki/entities/lonely.md', { path: 'wiki/entities/lonely.md', basename: 'lonely', content: lonelyPage }],
    ]);
    const known = new Set(['entities/alpha', 'entities/lonely']);
    expect(scanDeadLinks(pageMap, known, known, 'wiki')).toEqual([]);
    expect(scanOrphans(pageMap, 'wiki')).toContain('wiki/entities/lonely.md');

    // Dedup ignores identical figure captions across two distinct pages.
    const otherPageWithSameFigure = injectPageFiguresSection(
      '---\ntype: entity\n---\n\n## Description\n\nCompletely unrelated beta content.',
      [{ path: 'wiki/assets/fig-a.png', caption: 'Caption naming [[entities/ghost]] and [[entities/lonely]].' }],
      { sectionLabel: 'Figures' },
    );
    const candidates = await generateDuplicateCandidates([
      { path: 'wiki/entities/alpha.md', title: 'Alpha', content: pageWithFigures },
      { path: 'wiki/entities/beta.md', title: 'Beta', content: otherPageWithSameFigure },
    ]);
    expect(candidates).toEqual([]);
  });
});
