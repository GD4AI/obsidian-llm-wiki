import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { citeAnswer, renderReferenceList } from '../../core/citation-format';

const read = (rel: string) => readFileSync(join(process.cwd(), rel), 'utf8');

describe('Wave 2A (#1230): prompt fences & citeAnswer target verification', () => {
  it('fences untrusted content in source-analyzer, merge-triage, merge-page, related-page, and complementary-appends', () => {
    expect(read('src/wiki/source-analyzer.ts')).toContain("wrapUntrustedBlock('source-document'");
    expect(read('src/wiki/page-factory/merge-triage.ts')).toContain("wrapUntrustedBlock('existing-wiki-page'");
    expect(read('src/wiki/page-factory/merge-page.ts')).toContain("wrapUntrustedBlock('existing-wiki-page'");
    expect(read('src/wiki/page-factory/related-page.ts')).toContain("wrapUntrustedBlock('existing-wiki-page'");
    expect(read('src/wiki/page-factory/related-page.ts')).toContain("wrapUntrustedBlock('new-source-info'");
    expect(read('src/wiki/page-factory/complementary-appends.ts')).toContain("wrapUntrustedBlock('existing-section'");
    expect(read('src/wiki/page-factory/complementary-appends.ts')).toContain("wrapUntrustedBlock('source-facts'");
  });

  it('marks unverified citations when resolveTarget returns false and keeps verified links clickable', () => {
    const out = citeAnswer('Backed by [[entities/real|Real]] and hallucinated [[entities/fake|Fake]].', {
      resolveTarget: (path) => path === 'entities/real',
    });

    expect(out.references).toHaveLength(2);
    expect(out.references[0].unverified).toBeUndefined();
    expect(out.references[1].unverified).toBe(true);

    // Verified link stays an internal-link anchor; unverified becomes a plain span.
    expect(out.text).toContain('<a class="llm-wiki-citation internal-link" data-href="entities/real" href="entities/real">[1]</a>');
    expect(out.text).toContain('<span class="llm-wiki-citation llm-wiki-citation-unverified" data-unverified="true">[2]</span>');
    expect(out.text).not.toContain('href="entities/fake"');

    const refList = renderReferenceList(out.references);
    expect(refList).toContain('data-href="entities/real"');
    expect(refList).not.toContain('data-href="entities/fake"');
    expect(refList).toContain('llm-wiki-citation-unverified');
  });

  it('preserves existing clickable behavior when resolveTarget is omitted', () => {
    const out = citeAnswer('See [[entities/any|Any]].');
    expect(out.references[0].unverified).toBeUndefined();
    expect(out.text).toContain('data-href="entities/any"');
  });

  it('wires metadataCache.getFirstLinkpathDest target verification in QueryView', () => {
    const qv = read('src/ui/query/QueryView-class.ts');
    expect(qv).toContain('getFirstLinkpathDest');
    expect(qv).toContain('resolveTarget');
  });
});
