// Issue #1058 D1 — the ingest report's decisions, as data.
//
// The mapping from `IngestReport` to what the modal shows was inside `onOpen()`,
// interleaved with DOM calls, so the only way to test it was to construct an
// Obsidian `Modal` — which the runner cannot do, because that class imports the
// real `obsidian` package. These tests exercise the decisions directly: which
// status the header claims, which numbers reach the strip, which sections exist
// and in what order, and which rows are navigable.
//
// The rendering itself is covered by `report-view.test.ts`.

import { describe, it, expect, vi, afterEach } from 'vitest';
import type { IngestReport } from '../../types';
import {
  buildIngestReportView,
  ingestStatus,
  formatElapsed,
  pageItem,
  rejectionReasonLabelKey,
} from '../../ui/modals/ingest-report-view';

/**
 * The MinerU shape: 30 embeds discovered, 0 resolved, so `evidence` is empty and the analyzer
 * still reports `evidenceSaved: true` because the user had the setting on.
 */
function emptyEvidenceReport(): NonNullable<IngestReport['embeddedImageAnalysis']> {
  return {
    sent: 0, discovered: 30, queued: 0, analyzed: 0, packages: 0,
    convertedGifs: 0, failedPackages: 0, evidenceSaved: true, evidence: [],
    skipped: Array.from({ length: 30 }, (_, i) => ({ path: `images/${i}.jpg`, reason: 'missing' })),
  };
}

/** Real English strings for the keys the builder reads, so assertions read as sentences. */
const EN: Record<string, string> = {
  ingestReportSourceFile: 'Source',
  ingestReportCreated: 'Created',
  ingestReportUpdated: 'Updated',
  ingestReportFailedTitle: 'Failed to ingest',
  ingestReportRejectedFiles: 'Rejected files',
  ingestReportSkippedFiles: 'Skipped files',
  ingestReportEmbeddedImageSkipped: 'Embedded images skipped',
  ingestReportWhyFailed: 'Why it failed',
  ingestReportCopyError: 'Copy the reason',
  copyButtonCopied: 'Copied!',
  copyButtonFailed: 'Copy failed',
  ingestReportEntityType: 'Entity',
  ingestReportConceptType: 'Concept',
  ingestReportFailedGuidance: 'These items could not be automatically created.',
  ingestReportEmbeddedImages: 'Embedded images: {analyzed}/{discovered} analyzed; {failed} package(s) failed',
  ingestReportEmbeddedEvidenceSaved: 'Visual evidence saved to the source page',
  ingestReportEntitiesCount: '{count} entities',
  ingestReportConceptsCount: '{count} concepts',
  reportMetricContradictions: 'Contradictions',
  reportMetricFailed: 'Failed',
  reportStatusFailed: 'Failed',
  rejectionReasonEmpty: 'Empty',
  rejectionReasonDuplicate: 'Duplicate',
  timeMinutes: 'min',
  timeSeconds: 'sec',
};
const t = (key: string): string => EN[key] ?? key;

function report(over: Partial<IngestReport> = {}): IngestReport {
  return {
    sourceFile: 'notes/Klotho.md',
    createdPages: ['wiki/entities/Klotho.md', 'wiki/concepts/Aging.md'],
    updatedPages: ['wiki/entities/FGF23.md'],
    entitiesCreated: 1,
    conceptsCreated: 1,
    failedItems: [],
    contradictionsFound: 0,
    success: true,
    elapsedSeconds: 8,
    ...over,
  };
}

const titlesOf = (r: IngestReport): string[] =>
  buildIngestReportView(r, t).sections.map(s => s.title);

describe('ingest report — the status the header claims', () => {
  it('is success only when nothing inside the run failed', () => {
    expect(ingestStatus(report())).toBe('success');
  });

  it('is partial when an item failed inside a run that otherwise finished', () => {
    // The old title derived one emoji from `report.success` alone, so this case
    // showed ✅ above a list of failures.
    expect(ingestStatus(report({ failedItems: [{ name: 'X', type: 'entity', reason: 'boom' }] })))
      .toBe('partial');
  });

  it('is partial when a file was refused before extraction', () => {
    expect(ingestStatus(report({ rejectedFiles: [{ path: 'notes/Empty.md', reason: 'empty' }] })))
      .toBe('partial');
  });

  it('is failure when the run itself failed, even with no item list', () => {
    expect(ingestStatus(report({ success: false }))).toBe('failure');
  });
});

describe('ingest report — the metrics strip', () => {
  it('puts the four headline numbers in reading order', () => {
    const view = buildIngestReportView(
      report({ contradictionsFound: 2, failedItems: [{ name: 'X', type: 'entity', reason: 'b' }] }),
      t,
    );
    expect(view.metrics.map(m => m.label)).toEqual(['Created', 'Updated', 'Contradictions', 'Failed']);
    expect(view.metrics.map(m => m.value)).toEqual([2, 1, 2, 1]);
  });

  it('keeps the entity/concept breakdown the old sentence carried', () => {
    const view = buildIngestReportView(report({ entitiesCreated: 3, conceptsCreated: 4 }), t);
    expect(view.metrics[0].detail).toBe('3 entities · 4 concepts');
  });

  it('omits the breakdown when there is nothing to break down', () => {
    const view = buildIngestReportView(report({ entitiesCreated: 0, conceptsCreated: 0 }), t);
    expect(view.metrics[0].detail).toBeUndefined();
  });

  it('leaves a zero count neutral instead of red', () => {
    // A red zero reports a problem that does not exist.
    const view = buildIngestReportView(report({ contradictionsFound: 0, failedItems: [] }), t);
    expect(view.metrics[2].tone).toBeDefined();
    expect(view.metrics[2].tone).toBe('neutral');
    expect(view.metrics[3].tone).toBe('neutral');
  });

  it('marks a non-zero failure count as danger', () => {
    const view = buildIngestReportView(
      report({ failedItems: [{ name: 'X', type: 'entity', reason: 'b' }] }),
      t,
    );
    expect(view.metrics[3].tone).toBe('danger');
  });
});

describe('ingest report — the sections', () => {
  it('starts with the source note, so the report says what it is about', () => {
    expect(titlesOf(report())[0]).toBe('Source');
  });

  it('puts created before failed', () => {
    const titles = titlesOf(report({ failedItems: [{ name: 'X', type: 'entity', reason: 'b' }] }));
    expect(titles.indexOf('Created')).toBeLessThan(titles.indexOf('Failed to ingest'));
  });

  it('omits the created and updated sections when nothing was created or updated', () => {
    const titles = titlesOf(report({ createdPages: [], updatedPages: [] }));
    expect(titles).not.toContain('Created');
    expect(titles).not.toContain('Updated');
  });

  it('omits the failed and rejected sections when neither happened', () => {
    const titles = titlesOf(report());
    expect(titles).not.toContain('Failed to ingest');
    expect(titles).not.toContain('Rejected files');
  });

  it('shows a page name as the label and its parent folder as the detail (Layout 1)', () => {
    const view = buildIngestReportView(report(), t);
    const created = view.sections.find(s => s.title === 'Created');
    expect(created?.items[0].label).toBe('Klotho');
    expect(created?.items[0].detail).toBe('wiki/entities/');
    expect(created?.items[0].detailKind).toBe('path');
    expect(created?.items[0].target).toBe('wiki/entities/Klotho.md');
  });

  it('omits folder detail for a vault-root file instead of duplicating its filename', () => {
    const item = pageItem('Standalone.md');
    expect(item).toEqual({
      label: 'Standalone',
      detail: undefined,
      detailKind: 'path',
      target: 'Standalone.md',
    });
  });

  it('guards trailing-slash paths in pageItem so label is never blank', () => {
    expect(pageItem('Notes/')).toEqual({
      label: 'Notes/',
      detail: undefined,
      detailKind: 'path',
      target: 'Notes/',
    });
  });

  it('falls back to localized reportStatusFailed when a failedSource has an empty reason', () => {
    const view = buildIngestReportView(
      report({
        isBatch: true,
        sourceFile: '2 files from Notes',
        success: false,
        failedSources: [{ path: 'Notes/EmptyErr.md', reason: '' }],
      }),
      t,
    );
    const failedSection = view.sections.find(s => s.title === 'Failed to ingest');
    expect(failedSection?.items[0].detail).toBe('Failed');
  });

  it('marks embeddedImageAnalysis.skipped details as prose', () => {
    const view = buildIngestReportView(
      report({
        embeddedImageAnalysis: {
          discovered: 1,
          queued: 1,
          sent: 0,
          analyzed: 0,
          packages: 0,
          convertedGifs: 0,
          failedPackages: 0,
          skipped: [{ path: 'assets/img.png', reason: 'Too large / >20MB' }],
          evidence: [],
          evidenceSaved: false,
        },
      }),
      t,
    );
    const diag = view.sections.find(s => s.title === t('ingestReportEmbeddedImageSkipped'));
    expect(diag?.items[0].detailKind).toBe('prose');
  });

  it('renders batch source labels as plain non-link text without path splitting', () => {
    const view = buildIngestReportView(
      report({ isBatch: true, sourceFile: '5 files from Notes/Research' }),
      t,
    );
    const source = view.sections.find(s => s.title === 'Source');
    expect(source?.items).toEqual([{ label: '5 files from Notes/Research' }]);
  });

  it('counts batch failedSources in the Failed metric and renders clickable failed-source rows', () => {
    const view = buildIngestReportView(
      report({
        isBatch: true,
        sourceFile: '3 files from Notes',
        success: false,
        failedItems: [],
        errorMessage: 'HTTP 429 from https://api.example.com/v1',
        failedSources: [
          { path: 'Notes/Paper.pdf', reason: 'HTTP 429 from https://api.example.com/v1', stage: 'analyze' },
        ],
      }),
      t,
    );
    const failedMetric = view.metrics.find(m => m.label === 'Failed');
    expect(failedMetric?.value).toBe(1);
    expect(failedMetric?.tone).toBe('danger');

    const failedSection = view.sections.find(s => s.title === 'Failed to ingest');
    expect(failedSection?.items[0]).toEqual({
      label: 'Paper.pdf',
      detail: 'HTTP 429 from https://api.example.com/v1',
      detailKind: 'prose',
      target: 'Notes/Paper.pdf',
      tone: 'danger',
    });
  });

  it('carries the failure guidance as the section note', () => {
    const view = buildIngestReportView(
      report({ failedItems: [{ name: 'X', type: 'concept', reason: 'boom' }] }),
      t,
    );
    const failed = view.sections.find(s => s.title === 'Failed to ingest');
    expect(failed?.note).toContain('could not be automatically created');
    expect(failed?.items[0].detail).toBe('Concept — boom');
    expect(failed?.tone).toBe('danger');
  });

  it('names the rejection reason instead of printing the raw enum', () => {
    const view = buildIngestReportView(
      report({ rejectedFiles: [{ path: 'notes/Dup.md', reason: 'duplicate' }] }),
      t,
    );
    const rejected = view.sections.find(s => s.title === 'Rejected files');
    expect(rejected?.items[0]).toEqual({
      label: 'Dup.md',
      detail: 'Duplicate',
      detailKind: 'prose',
      target: 'notes/Dup.md',
    });
  });

  it('states the failure once, in a band at the top', () => {
    // Three bands used to say it in fragments — "Error detail" held the message,
    // "Skipped files" a bare ratio, the failed-items band the guidance — and the
    // reader had to assemble the reason from three places.
    const view = buildIngestReportView(report({ success: false, errorMessage: 'HTTP 429' }), t);
    const why = view.sections.find(s => s.title === 'Why it failed');
    expect(why?.tone).toBe('danger');
    expect(why?.items).toEqual([]);
    expect(why?.note).toBe('HTTP 429');
    // First thing under the strip, because that is the question a failed run
    // raises.
    expect(view.sections[0].title).toBe('Why it failed');
    expect(view.sections.some(s => s.title === 'Error detail')).toBe(false);
  });

  it('offers to copy the reason, because that is what the user takes away', () => {
    const view = buildIngestReportView(report({ success: false, errorMessage: 'HTTP 429' }), t);
    const why = view.sections.find(s => s.title === 'Why it failed');
    expect(why?.action?.label).toBe('Copy the reason');
  });

  it('adds the failed-page count to the reason when both are known', () => {
    const view = buildIngestReportView(report({
      success: false,
      errorMessage: 'HTTP 429',
      failedItems: [{ name: 'Klotho', type: 'entity', reason: 'empty' }],
    }), t);
    const why = view.sections.find(s => s.title === 'Why it failed');
    expect(why?.note).toContain('HTTP 429');
    expect(why?.note).toContain('Failed: 1');
  });

  it('shows no failure band on a clean run', () => {
    // A band that appears at zero would report a problem that does not exist.
    expect(titlesOf(report({ errorMessage: '' }))).not.toContain('Why it failed');
  });

  it('shows no failure band when only a file was refused', () => {
    // A refused source is not a broken run: the file was rejected for a stated
    // reason, and its own band lists the reasons. Calling that "why it failed"
    // would misdescribe a run that finished.
    const view = buildIngestReportView(report({
      errorMessage: '',
      rejectedFiles: [{ path: 'a.pdf', reason: 'duplicate' }],
    }), t);
    expect(view.sections.some(s => s.title === 'Why it failed')).toBe(false);
  });
});

describe('ingest report — diagnostics last', () => {
  it('renders the embedded-image counts once, as a note', () => {
    // `evidence` must be non-empty for the "saved" claim to hold: the injector writes no
    // section without it (#1083), so this assertion needs a run that produced something.
    const evidence = Array.from({ length: 3 }, (_, i) => ({
      index: i + 1, path: `assets/${i}.png`, contextBefore: '', contextAfter: '',
      status: 'analyzed' as const,
    }));
    const view = buildIngestReportView(report({
      embeddedImageAnalysis: {
        sent: 3, discovered: 5, queued: 4, analyzed: 3, packages: 2,
        convertedGifs: 1, failedPackages: 0, evidence, evidenceSaved: true, skipped: [],
      },
    }), t);
    const diag = view.sections.find(s => s.title === 'Embedded images skipped');
    expect(diag?.note).toContain('3/5 analyzed');
    expect(diag?.note).toContain('Visual evidence saved');
    expect(diag?.items).toEqual([]);
  });

  it('does not claim evidence was saved when no image produced any (#1083)', () => {
    // The analyzer sets `evidenceSaved` from `discovered > 0`, so a MinerU note whose
    // `images/*.jpg` embeds point at files that were never written arrives here with
    // `discovered: 30` and an empty `evidence` array. The page then carries no evidence
    // block, and this note used to send the user looking for one.
    const ev = emptyEvidenceReport();
    const view = buildIngestReportView(report({ embeddedImageAnalysis: ev }), t);
    const diag = view.sections.find(s => s.title === 'Embedded images skipped');
    expect(diag?.note).toContain('0/30 analyzed');
    expect(diag?.note).not.toContain('Visual evidence saved');
  });

  it('lists the skipped images with their reasons, and tones the section', () => {
    const view = buildIngestReportView(report({
      embeddedImageAnalysis: {
        sent: 0, discovered: 1, queued: 0, analyzed: 0, packages: 0,
        convertedGifs: 0, failedPackages: 0, evidence: [], evidenceSaved: false,
        skipped: [{ path: 'assets/diagram.png', reason: 'too large' }],
      },
    }), t);
    const diag = view.sections.find(s => s.title === 'Embedded images skipped');
    expect(diag?.tone).toBe('warning');
    expect(diag?.items[0]).toEqual({ label: 'diagram.png', detail: 'too large', detailKind: 'prose' });
  });

  it('keeps the batch skip count', () => {
    const view = buildIngestReportView(report({ skippedFiles: 7, totalFilesInFolder: 20 }), t);
    const skipped = view.sections.find(s => s.title === 'Skipped files');
    expect(skipped?.note).toBe('7/20');
  });

  it('falls back to the skipped count when the folder total is missing', () => {
    const view = buildIngestReportView(report({ skippedFiles: 3 }), t);
    expect(view.sections.find(s => s.title === 'Skipped files')?.note).toBe('3/3');
  });
});

describe('ingest report — small conversions', () => {
  it('keeps the filename when a page has no extension to strip', () => {
    expect(pageItem('wiki/concepts/Aging').label).toBe('Aging');
  });

  it('formats minutes and seconds, and keeps seconds alone below a minute', () => {
    expect(formatElapsed(95, t)).toBe('1 min 35 sec');
    expect(formatElapsed(8, t)).toBe('8 sec');
    expect(formatElapsed(undefined, t)).toBe('');
  });

  it('maps each rejection reason to its own key', () => {
    const keys = (['incompatible-type', 'duplicate', 'unsupported-pdf', 'mineru-page-limit', 'mineru-size-limit', 'empty'] as const)
      .map(rejectionReasonLabelKey);
    expect(new Set(keys).size).toBe(6);
  });
});

describe('ingest report — copy error button feedback (#1159)', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('swaps the button label to copied on success and restores it after 1.5s', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    const btn = { textContent: 'Copy the reason' } as HTMLButtonElement;
    const view = buildIngestReportView(report({ success: false, errorMessage: 'HTTP 429' }), t);
    const why = view.sections.find(s => s.title === 'Why it failed');
    why?.action?.onActivate(btn);
    await Promise.resolve();
    expect(writeText).toHaveBeenCalledWith('HTTP 429');
    expect(btn.textContent).toBe('Copied!');
    vi.advanceTimersByTime(1500);
    expect(btn.textContent).toBe('Copy the reason');
  });

  it('swaps the button label to failed when clipboard write rejects and restores it after 1.5s', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockRejectedValue(new Error('denied'));
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    const btn = { textContent: 'Copy the reason' } as HTMLButtonElement;
    const view = buildIngestReportView(report({ success: false, errorMessage: 'HTTP 429' }), t);
    const why = view.sections.find(s => s.title === 'Why it failed');
    why?.action?.onActivate(btn);
    await Promise.resolve();
    await Promise.resolve();
    expect(btn.textContent).toBe('Copy failed');
    vi.advanceTimersByTime(1500);
    expect(btn.textContent).toBe('Copy the reason');
  });
});
