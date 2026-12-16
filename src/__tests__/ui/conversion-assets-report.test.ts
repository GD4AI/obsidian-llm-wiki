// Issue #1083 stage 2 — the conversion's dropped images must reach the report.
//
// Stage 1 persists the images MinerU returned and rewrites the references it can prove exist. Two
// halves of that were silent, and both are asserted here:
//
//   1. An image the caps refused (`assetsDropped`) is counted only in a `console.debug`. The type
//      comment claims the count reaches the ingest report; the report type has no such field, so a
//      run that carried 30 of 52 images said nothing, and a user saw four `![](images/…)` links
//      resolve to nothing with no explanation anywhere in the UI.
//   2. A `createBinary` failure is counted in the same console line. `persistConversionAssets`
//      reports `failed`, `resolveConversionAssets` drops it, and the page keeps a reference to a
//      file that was never written — which is exactly the defect #1083 reports.

import { describe, expect, it } from 'vitest';
import type { ConversionAssetDrop, ConversionResult } from '../../core/pdf-conversion-types';
import type { IngestReport } from '../../types';
import { buildIngestReportView } from '../../ui/modals/ingest-report-view';

// A translator that actually substitutes, because the section builds its detail by replacing
// `{dropped}` / `{reasons}` / `{writeFailed}` inside the localized string. An identity stub would
// let a broken replacement pass — the placeholders would simply survive as text.
const STRINGS: Record<string, string> = {
  ingestReportAssetsDropped: 'Images not saved',
  ingestReportAssetsDroppedDesc: 'The conversion produced {dropped} image(s) that could not be saved: {reasons}. {writeFailed} could not be written.',
  ingestReportAssetsWritten: 'image(s) written',
};
const t = (key: string) => STRINGS[key] ?? key;

function report(over: Partial<IngestReport> = {}): IngestReport {
  return {
    sourceFile: 'paper.pdf',
    createdPages: [], updatedPages: [],
    entitiesCreated: 0, conceptsCreated: 0,
    failedItems: [], contradictionsFound: 0, success: true,
    ...over,
  };
}

const drops: ConversionAssetDrop[] = [
  { archivePath: 'images/a.jpg', reason: 'count-limit' },
  { archivePath: 'images/b.jpg', reason: 'per-image-size' },
  { archivePath: 'images/c.jpg', reason: 'per-image-size' },
  { archivePath: 'images/d.jpg', reason: 'document-size' },
];

describe('#1083 — dropped images reach the report', () => {
  it('the report type can carry what the conversion dropped', () => {
    // Compile-time contract: this is the field the type comment promises.
    const r = report({ conversionAssets: { written: 30, dropped: drops } });
    expect(r.conversionAssets?.dropped.length).toBe(4);
  });

  it('says how many images it could not carry, grouped by reason', () => {
    const view = buildIngestReportView(
      report({ conversionAssets: { written: 30, dropped: drops } }),
      t,
    );
    const section = view.sections.find(s => s.title === 'Images not saved');
    expect(section).toBeDefined();
    // The note reports what reached the vault; the detail reports what did not and why.
    expect(section?.note).toBe('30 image(s) written');
    // One row per reason, not per image: 22 rows of `images/…` is a listing, not a report.
    expect(section?.items).toHaveLength(1);
    const detail = section?.items[0].detail ?? '';
    expect(detail).toContain('4 image(s) that could not be saved');
    expect(detail).toContain('per-image-size ×2');
    expect(detail).toContain('count-limit ×1');
    expect(detail).toContain('document-size ×1');
  });

  it('says nothing at all when nothing was dropped', () => {
    const view = buildIngestReportView(
      report({ conversionAssets: { written: 12, dropped: [] } }),
      t,
    );
    expect(view.sections.find(s => s.title === 'Images not saved')).toBeUndefined();
  });

  it('counts a failed write as dropped, so a reference to nothing is explained', () => {
    const view = buildIngestReportView(
      report({ conversionAssets: { written: 28, dropped: drops, writeFailed: 2 } }),
      t,
    );
    const section = view.sections.find(s => s.title === 'Images not saved');
    expect(section?.items[0].detail).toContain('2 could not be written');
  });
});
