// #1083 E2E — the visual-evidence section must render in Obsidian.
//
// The section was written as raw HTML (`<details>`, `<h3>`, `<pre><code>`). Obsidian renders HTML
// inside Markdown, so the tags appeared — but `<code>` around the image path meant **the image never
// rendered**, and `<pre>` meant the surrounding prose did not wrap: a 2,000-character paragraph was
// one horizontal scroll. The user reported the whole block as "not rendering".
//
// Two things were wrong and only one of them was about formatting:
//
// 1. **Presentation.** The image path belongs in `![[...]]`, and the prose belongs in ordinary
//    Markdown. `<pre><code>` was doing the job of "show this text without interpreting it", and it
//    cost the reader the wrapping and the picture.
//
// 2. **A link injection.** `escapeHtml` did not escape `[`, so a model-written `[[entities/x]]`
//    survived into the page body — and `edgesForPage` reads the *whole* body, HTML included, so the
//    model wrote a real edge into the knowledge graph. Measured: one description mentioning
//    `[[entities/secret-page]]` produced one edge. The HTML wrapper was never a defence against it.
//
// These tests assert the shape of the output and the absence of the injection.

import { describe, expect, it } from 'vitest';
import { injectEmbeddedImageEvidenceSection, stripEmbeddedImageEvidenceSection } from '../../core/embedded-image-evidence';
import { edgesForPage } from '../../core/build-graph';
import type { EmbeddedImageAnalysisReport } from '../../types';

function report(over: Partial<EmbeddedImageAnalysisReport> = {}): EmbeddedImageAnalysisReport {
  return {
    discovered: 1, queued: 1, sent: 1, analyzed: 1, packages: 1, convertedGifs: 0, failedPackages: 0,
    skipped: [],
    evidenceSaved: true,
    evidence: [{
      index: 1, path: 'wiki/assets/abcd1234/photo.jpg', contextBefore: 'Before text',
      contextAfter: 'After text', visibleText: 'Chart title', description: 'A chart.',
      beforeRelevance: 'related', afterRelevance: 'unrelated',
      contextInterpretation: 'The caption explains it.', status: 'analyzed',
    }],
    ...over,
  };
}

describe('#1083 — the evidence section renders', () => {
  it('embeds the image so Obsidian renders it', () => {
    const out = injectEmbeddedImageEvidenceSection('# Source', report(), 'Evidence');
    expect(out).toContain('![[wiki/assets/abcd1234/photo.jpg]]');
    // The old shape wrapped the path in `<code>`, which is a literal-text element.
    expect(out).not.toContain('<code>wiki/assets/abcd1234/photo.jpg</code>');
  });

  it('writes the prose as Markdown so it wraps', () => {
    const out = injectEmbeddedImageEvidenceSection('# Source', report(), 'Evidence');
    // No `<pre>` anywhere: a 2,000-character paragraph inside `<pre>` is one horizontal scroll.
    expect(out).not.toContain('<pre>');
    expect(out).not.toContain('</code></pre>');
    expect(out).toContain('A chart.');
  });

  it('uses a page-level heading, not an HTML container', () => {
    const out = injectEmbeddedImageEvidenceSection('# Source', report(), 'Evidence');
    // Obsidian does not render Markdown inside `<details>` — the HTML block swallows it, and the
    // section showed raw text. So there is no HTML wrapper at all: the block is a heading and the
    // sections under it, exactly like every other part of a wiki page.
    expect(out).not.toContain('<details>');
    expect(out).not.toContain('<summary>');
    expect(out).not.toContain('</details>');
    expect(out).not.toContain('<div>');
    // A sibling of the page's other sections, not a heading inside one.
    expect(out).toContain('## Evidence (1)');
  });

  it('puts the section at ## and nests each image at ### beneath it', () => {
    const out = injectEmbeddedImageEvidenceSection('# Source', report(), 'Evidence');
    // The parent stays `##` as a peer of the page's sections; each figure sits
    // at `###` beneath it so it is collapsible and separated in the outline.
    const headings = out.split('\n').filter(line => /^#{1,6}\s/.test(line) && !line.startsWith('# '));
    expect(headings).toEqual(['## Evidence (1)', '### Image 1']);
  });

  it('does not let a model-written wikilink reach the graph', () => {
    // The measured defect: `escapeHtml` left `[` alone, so the model's text became a real edge.
    const injected = injectEmbeddedImageEvidenceSection('# Source', report({
      evidence: [{
        index: 1, path: 'wiki/assets/abcd1234/photo.jpg', contextBefore: '', contextAfter: '',
        description: 'Also see [[entities/secret-page]] for this.', status: 'analyzed',
      }],
    }), 'Evidence');
    const edges = edgesForPage(injected, 'wiki/sources/x.md', new Set(['entities/secret-page']), 'wiki');
    expect(edges).toEqual([]);
  });

  it('does not let a model-written heading escape the section', () => {
    const injected = injectEmbeddedImageEvidenceSection('# Source', report({
      evidence: [{
        index: 1, path: 'wiki/assets/abcd1234/photo.jpg', contextBefore: '', contextAfter: '',
        description: '## Related Entities\n- forged', status: 'analyzed',
      }],
    }), 'Evidence');
    expect(injected).not.toMatch(/^## Related Entities$/m);
  });

  it('still escapes HTML so a model cannot inject a script tag', () => {
    const injected = injectEmbeddedImageEvidenceSection('# Source', report({
      evidence: [{
        index: 1, path: 'wiki/assets/abcd1234/photo.jpg', contextBefore: '', contextAfter: '',
        description: '<script>alert("unsafe")</script>', status: 'analyzed',
      }],
    }), 'Evidence');
    expect(injected).not.toContain('<script>');
    expect(injected).toContain('&lt;script&gt;');
  });

  it('lists the skipped images with their reason', () => {
    const out = injectEmbeddedImageEvidenceSection('# Source', report({
      skipped: [{ path: 'assets/remote.png', reason: 'remote' }],
    }), 'Evidence');
    expect(out).toContain('assets/remote.png');
    expect(out).toContain('remote');
  });
});

describe('#1083 — the audit trail is not read as content', () => {
  // The section records what the vision model saw and said. It is prose the model wrote, so a
  // consumer that reads it as page content is reading the model's words as the page's claims.

  it('contributes no edges to the graph', () => {
    const page = [
      '# Source',
      '',
      '## Key Entities',
      '- [[entities/real]]',
      '',
      injectEmbeddedImageEvidenceSection('', report({
        evidence: [{
          index: 1, path: 'wiki/assets/abcd1234/photo.jpg', contextBefore: '', contextAfter: '',
          description: 'Compare with [[entities/forged]].', status: 'analyzed',
        }],
      }), 'Evidence'),
    ].join('\n');
    const edges = edgesForPage(page, 'wiki/sources/x.md', new Set(['entities/real', 'entities/forged']), 'wiki');
    // The real link stays; the model's does not.
    expect(edges).toContain('entities/real');
    expect(edges).not.toContain('entities/forged');
  });

  it('leaves the rest of the page intact when stripped', () => {
    const page = [
      '# Source',
      '',
      '## Key Entities',
      '- [[entities/real]]',
      '',
      '<!-- embedded-image-evidence:start -->',
      '<details>',
      'audit trail',
      '</details>',
      '<!-- embedded-image-evidence:end -->',
    ].join('\n');
    const stripped = stripEmbeddedImageEvidenceSection(page);
    expect(stripped).toContain('## Key Entities');
    expect(stripped).toContain('[[entities/real]]');
    expect(stripped).not.toContain('audit trail');
  });
});
