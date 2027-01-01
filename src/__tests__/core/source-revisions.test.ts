import { describe, expect, it } from 'vitest';
import { mergeFrontmatter, parseFrontmatter } from '../../core/frontmatter';
import { readSourceRevisions, revisionOfSourcePage, stampSourceRevision } from '../../core/source-revisions';

const page = (sources: string[], extra: string[] = []) => [
  '---', 'type: entity', ...extra, 'sources:', ...sources.map(s => `  - "[[${s}]]"`), '---', '', '# Klotho', '', 'Text.', '',
].join('\n');
const read = (content: string) => Object.fromEntries(readSourceRevisions(parseFrontmatter(content) ?? {} as never));

describe('source_revisions (#220)', () => {
  it('keeps one revision per source', () => {
    const one = stampSourceRevision(page(['sources/a_1', 'sources/b_2']), 'sources/a_1', '5-aaaa');
    const two = stampSourceRevision(one, 'sources/b_2', '7-bbbb');
    expect(read(two)).toEqual({ 'sources/a_1': '5-aaaa', 'sources/b_2': '7-bbbb' });
    expect(read(stampSourceRevision(two, 'sources/a_1', '6-cccc'))).toEqual({ 'sources/a_1': '6-cccc', 'sources/b_2': '7-bbbb' });
  });

  it('leaves the body and the other fields alone, and is idempotent', () => {
    const before = page(['sources/a_1'], ['redirect_to: "[[X]]"']);
    const after = stampSourceRevision(before, 'sources/a_1', '5-aaaa');
    expect(after.replace(/source_revisions:\n {2}- .*\n/, '')).toBe(before);
    expect(stampSourceRevision(after, 'sources/a_1', '5-aaaa')).toBe(after);
  });

  it('does not record a source the page does not list', () => {
    const before = page(['sources/a_1']);
    expect(stampSourceRevision(before, 'sources/other', '5-aaaa')).toBe(before);
  });

  it('drops the revision of a source that left the list', () => {
    const before = page(['sources/a_1'], ['source_revisions:', '  - "sources/gone 1-dead"']);
    expect(read(stampSourceRevision(before, 'sources/a_1', '5-aaaa'))).toEqual({ 'sources/a_1': '5-aaaa' });
  });

  it('reads a slug that contains spaces', () => {
    expect(read(stampSourceRevision(page(['sources/My note']), 'sources/My note', '5-aaaa'))).toEqual({ 'sources/My note': '5-aaaa' });
  });

  it.each(['sources/Cost-$&-Benefit_1', 'sources/A$$_1'])('replaces the value of a slug with `$`: %s', ref => {
    const once = stampSourceRevision(page([ref]), ref, '5-aaaa');
    expect(stampSourceRevision(once, ref, '6-bbbb')).toBe(once.replace('5-aaaa', '6-bbbb'));
  });

  it('replaces a list whose items are not indented', () => {
    const before = '---\ntype: entity\nsource_revisions:\n- sources/a_1 1-old\nsources:\n- "[[sources/a_1]]"\n---\n\nText.\n';
    expect(stampSourceRevision(before, 'sources/a_1', '5-aaaa'))
      .toBe(before.replace('- sources/a_1 1-old', '  - "sources/a_1 5-aaaa"'));
  });

  it('keeps an unindented source_revisions list through mergeFrontmatter', () => {
    const before = '---\ntype: entity\nsource_revisions:\n- sources/a_1 1-old\n- sources/b_2 2-old\nsources:\n- "[[sources/a_1]]"\n- "[[sources/b_2]]"\n---\n\nText.\n';
    const { frontmatter } = mergeFrontmatter(before, 'sources/c_3');
    expect(frontmatter).toContain('- sources/a_1 1-old');
    expect(frontmatter).toContain('- sources/b_2 2-old');
  });

  it('survives a merge by another source', () => {
    const stamped = stampSourceRevision(page(['sources/a_1']), 'sources/a_1', '5-aaaa');
    const { frontmatter } = mergeFrontmatter(stamped, 'sources/b_2');
    expect(read(`${frontmatter}\n\nText.`)).toEqual({ 'sources/a_1': '5-aaaa' });
  });

  it('has no revision for a source page without linkHash', () => {
    expect(revisionOfSourcePage('---\ntype: source\ncontentHash: 5-aaaa\n---\n')).toBeNull();
    expect(revisionOfSourcePage('---\ntype: source\nlinkHash: 5-bbbb\n---\n')).toBe('5-bbbb');
  });
});
