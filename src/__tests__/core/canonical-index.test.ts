// Issue #326 Track B — the canonical index, tested as data.
//
// The index decides whether an extraction result is deferred to a note the user
// already wrote. Every case below is one a real vault produces, and the two that
// matter most are the ones where a naive implementation is silently wrong:
// composition (`ö` as one code point or two) and a collision (two notes claiming
// one name).

import { describe, expect, it } from 'vitest';
import { CanonicalIndex, canonicalKey, type CanonicalNote } from '../../core/canonical-index';

function index(notes: CanonicalNote[]): CanonicalIndex {
  return CanonicalIndex.build(notes);
}

describe('canonicalKey', () => {
  it('folds case and collapses whitespace', () => {
    expect(canonicalKey('Alpha  Klotho ')).toBe('alpha klotho');
  });

  it('folds the composed and decomposed forms of one character to one key', () => {
    // `ö` as U+00F6 against `o` + U+0308. A vault syncs between machines that write
    // different forms, and a raw comparison says these are two subjects.
    const composed = 'Kl\u00f6tho';
    const decomposed = 'Klo\u0308tho';
    expect(composed).not.toBe(decomposed);
    expect(canonicalKey(composed)).toBe(canonicalKey(decomposed));
  });

  it('keeps punctuation, because a name is an identifier and not prose', () => {
    // `C++` and `C` are different subjects. Folding punctuation away merged them,
    // which is right for a quote comparison and wrong for a name.
    expect(canonicalKey('C++')).not.toBe(canonicalKey('C'));
  });
});

describe('CanonicalIndex.build', () => {
  it('indexes the name and every alias', () => {
    const idx = index([
      { path: 'notes/Klotho.md', name: 'Klotho', aliases: ['alpha-Klotho', 'Klotho protein'] },
    ]);
    expect(idx.size).toBe(3);
    expect(idx.lookup('Klotho').notePath).toBe('notes/Klotho.md');
    expect(idx.lookup('alpha-klotho').notePath).toBe('notes/Klotho.md');
    expect(idx.lookup('KLOTHO PROTEIN').notePath).toBe('notes/Klotho.md');
  });

  it('reports an empty index as its own reason, not as a miss', () => {
    // The distinction is the whole default path: an empty folder list means the
    // feature is off, and a caller must not log "note not found" for a user who
    // never turned it on.
    const empty = CanonicalIndex.build([]);
    expect(empty.isEmpty).toBe(true);
    expect(empty.lookup('Klotho')).toEqual({ notePath: null, reason: 'empty-index' });
  });

  it('reports a miss with a reason when the index has content', () => {
    const idx = index([{ path: 'notes/Klotho.md', name: 'Klotho' }]);
    expect(idx.lookup('FGF23')).toEqual({ notePath: null, reason: 'no-match' });
  });

  it('ignores an entry whose name folds to nothing', () => {
    const idx = index([{ path: 'notes/blank.md', name: '   ', aliases: [''] }]);
    expect(idx.size).toBe(0);
    expect(idx.isEmpty).toBe(true);
  });

  it('ignores an empty alias without dropping the note', () => {
    const idx = index([{ path: 'notes/Klotho.md', name: 'Klotho', aliases: ['', '  '] }]);
    expect(idx.size).toBe(1);
    expect(idx.lookup('Klotho').notePath).toBe('notes/Klotho.md');
  });
});

describe('CanonicalIndex — two notes claiming one name', () => {
  it('picks the lexicographically first path and says the key is contested', () => {
    // The rule is stated, not discovered. Last-write-wins would make the outcome
    // depend on directory read order, which differs across platforms; dropping both
    // would make the deferral silently unavailable exactly when a user needs it
    // explained.
    const idx = index([
      { path: 'notes/zeta.md', name: 'Klotho' },
      { path: 'notes/alfa.md', name: 'Klotho' },
    ]);
    expect(idx.lookup('Klotho').notePath).toBe('notes/alfa.md');
    expect(idx.collisionReport.get('klotho')).toEqual(['notes/alfa.md', 'notes/zeta.md']);
  });

  it('applies the same rule whichever order the notes arrive in', () => {
    const forward = index([
      { path: 'notes/alfa.md', name: 'Klotho' },
      { path: 'notes/zeta.md', name: 'Klotho' },
    ]);
    const backward = index([
      { path: 'notes/zeta.md', name: 'Klotho' },
      { path: 'notes/alfa.md', name: 'Klotho' },
    ]);
    expect(forward.lookup('Klotho').notePath).toBe(backward.lookup('Klotho').notePath);
  });

  it('catches a collision between one note’s alias and another’s name', () => {
    const idx = index([
      { path: 'notes/klotho.md', name: 'Klotho', aliases: ['FGF23 receptor'] },
      { path: 'notes/fgf23.md', name: 'FGF23 receptor' },
    ]);
    expect(idx.collisionReport.get('fgf23 receptor')).toEqual(['notes/fgf23.md', 'notes/klotho.md']);
  });

  it('does not report a note colliding with itself', () => {
    const idx = index([{ path: 'notes/k.md', name: 'Klotho', aliases: ['Klotho'] }]);
    expect(idx.collisionReport.size).toBe(0);
    expect(idx.size).toBe(1);
  });
});
