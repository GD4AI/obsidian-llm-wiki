import { describe, it, expect, vi } from 'vitest';
import { scorePagesByNeedles, lexMatchByTitleAndAliases, type PageRef } from '../../core/ppr-cascade';
import { buildPageTerms, buildCorpusTerms } from '../../core/term-index';
import { statementOnPage, verifySourceStance } from '../../wiki/page-factory/contradiction-gates';
import { preserveSourcedParagraphs } from '../../core/paragraph-provenance';
import { extractSummaryFromPage } from '../../core/section-extractor';
import { normalizeForMatch } from '../../wiki/lint/duplicate-detection';
import { DEFAULT_SETTINGS, type LLMClient } from '../../types';
import { selectPprSeeds } from '../../wiki/query-engine/pipeline/select-seeds';

describe('A4 (#1224) — cache bypass, IDF mismatch, legacyScorer, and CJK/Unicode guards', () => {
  it('reuses prebuilt pageTerms inside scorePagesByNeedles and prevents body leakage into name-tier Stage 1', () => {
    const pages: PageRef[] = [
      {
        path: 'entities/alpha.md',
        title: 'Alpha',
        aliases: [],
        summary: 'Summary mentioning unicorn',
        text: 'Body text mentioning unicorn ten times unicorn unicorn unicorn',
      },
      {
        path: 'entities/beta.md',
        title: 'Unicorn Guide',
        aliases: [],
        summary: '',
        text: '',
      },
    ];
    const nameTierTerms = pages.map(p => buildPageTerms({ title: p.title, aliases: p.aliases, summary: '', text: '' }));
    const nameCorpus = buildCorpusTerms(nameTierTerms);

    const hits = lexMatchByTitleAndAliases('unicorn', pages, {
      corpus: nameCorpus,
      pageTerms: nameTierTerms,
    });
    // Name-tier only: Alpha's title/aliases do NOT contain "unicorn".
    expect(hits.map(h => h.page.path)).toEqual(['entities/beta.md']);
  });

  it('honors settings.legacyScorer across Stage 3 (omits BM25F fullTier tables)', async () => {
    const pages: PageRef[] = [
      { path: 'entities/alpha.md', title: 'Alpha Beta', aliases: [], summary: '', text: 'alpha beta' },
      { path: 'entities/gamma.md', title: 'Gamma', aliases: [], summary: '', text: 'alpha beta' },
    ];
    const result = await selectPprSeeds(
      'alpha beta',
      pages,
      null,
      undefined,
      { ...DEFAULT_SETTINGS, legacyScorer: true },
      { queryPhaseSearching: 'searching', queryPhaseFoundPages: 'found {count} {pages}' },
    );
    expect(result.matches[0]?.page.path).toBe('entities/alpha.md');
    // Under legacy scorer, title match score (3+3+2=8) differs from BM25F; exact direct score check on lexMatch:
    const directLegacy = lexMatchByTitleAndAliases('alpha beta', pages, { scorer: 'legacy' });
    expect(directLegacy[0]?.score).toBe(8);
  });

  it('detects CJK partial matches in statementOnPage (Gate 1)', () => {
    const pageBody = '深度学习模型在自然语言处理任务中采用了自注意力机制来捕捉长距离依赖关系。';
    const trimmedQuote = '模型采用了自注意力机制来捕捉长距离依赖';
    expect(statementOnPage(trimmedQuote, pageBody)).toBe('partial');
  });

  it('accepts CJK evidence sentences in verifySourceStance (Gate 2)', async () => {
    const excerpt = '有学者声称该方法完全消除了模型幻觉，但作者认为尚需进一步验证。';
    const client = {
      createMessage: vi.fn(async () =>
        JSON.stringify({ holds: 'no', evidence: '有学者声称该方法完全消除了模型幻觉' }),
      ),
    } as unknown as LLMClient;

    const verdict = await verifySourceStance(
      { settings: { ...DEFAULT_SETTINGS, language: 'zh' }, getClient: () => client },
      { pageName: 'LLM', claim: '该方法完全消除了模型幻觉', sourceExcerpt: excerpt },
    );
    expect(verdict.holds).toBe('no');
  });

  it('protects single-clause CJK sourced paragraphs and avoids duplicating edited ones', () => {
    const existing = '## Description\n神经网络通过反向传播算法更新权重参数。^[来源：[[sources/paper]]]\n';
    const edited = '## Description\n神经网络通过反向传播算法逐步更新权重参数。\n';
    const out = preserveSourcedParagraphs(existing, edited, 'other', ['Description'], 'Mentions in Source');
    // Should reattach the footnote to the edited paragraph rather than inserting a duplicate line.
    const matches = out.match(/神经网络通过反向传播算法/g) ?? [];
    expect(matches).toHaveLength(1);
    expect(out).toContain('[[sources/paper]]');
  });

  it('truncates CJK summaries at 。！？ boundaries instead of mid-clause ellipsis', () => {
    const body = '## Description\n第一句话介绍背景信息。第二句话描述核心算法和主要实验结果非常详细而且很长。';
    const summary = extractSummaryFromPage(body, {
      descriptionLabel: 'Description',
      definitionLabel: 'Definition',
      pageType: 'entity',
      maxChars: 24,
    });
    expect(summary).toBe('第一句话介绍背景信息。');
  });

  it('preserves German diacritics, Cyrillic, Japanese kana, and Korean hangul in normalizeForMatch', () => {
    expect(normalizeForMatch('München')).toBe('münchen');
    expect(normalizeForMatch('Привет мир')).toBe('приветмир');
    expect(normalizeForMatch('ニューラル')).toBe('ニューラル');
    expect(normalizeForMatch('신경망')).toBe('신경망');
  });

  it('scorePagesByNeedles accepts prebuilt pageTerms without rebuilding', () => {
    const pages: PageRef[] = [{ path: 'a.md', title: 'Foo', aliases: [], summary: '', text: '' }];
    const prebuilt = [buildPageTerms({ title: 'InjectedNeedle', aliases: [], summary: '', text: '' })];
    const scored = scorePagesByNeedles(pages, ['injectedneedle'], { pageTerms: prebuilt });
    expect(scored).toHaveLength(1);
    expect(scored[0].page.path).toBe('a.md');
  });
});
