// Shared fixtures for the lint report's serialized format.
//
// `SERIALIZED` is not hand-written. It is the output of the pre-refactor
// `buildLintReport`, recorded by running that implementation and the new one
// side by side over these fixtures and asserting they matched, then deleting
// the old implementation and keeping its output. If a future change alters one
// character of the log format, the comparison against these strings fails.
import { DEFAULT_SETTINGS } from '../../types';
import type { ReportInput } from '../../wiki/lint/report-builder';

export function reportInput(over: Partial<ReportInput> = {}): ReportInput {
  const base: ReportInput = {
    settings: { ...DEFAULT_SETTINGS, language: 'en', wikiFolder: 'wiki' },
    findings: emptyFindings(),
    duplicates: [],
    contradictionsReport: '',
    elapsedSeconds: 3,
    totalPages: 10,
  };
  return { ...base, ...over };
}

export function emptyFindings(): ReportInput['findings'] {
  return {
    aliasDeficientPages: [],
    deadLinks: [],
    emptyPages: [],
    orphans: [],
    pollutedPages: [],
    tagViolations: [],
    ungroundedQuotes: [],
    hubLinkDensityIssues: [],
    sourceDriftIssues: [],
    outdatedPageIssues: [],
    contradictionMarkerIssues: [],
    sourcesNormalizedFiles: 0,
    sourcesNormalizedEntries: 0,
    crystallizedHubs: [],
  } as unknown as ReportInput['findings'];
}

/** Every finding kind at once, so every section reaches the serializer. */
export const FULL_FINDINGS: ReportInput = {
  settings: { ...DEFAULT_SETTINGS, language: 'en', wikiFolder: 'wiki' },
  findings: {
    aliasDeficientPages: [{ path: 'wiki/entities/Klotho.md' }],
    deadLinks: [
      { source: 'entities/A', target: 'concepts/B' },
      { source: 'entities/C', target: 'concepts/D' },
    ],
    emptyPages: [{ path: 'wiki/concepts/Empty.md' }],
    orphans: ['wiki/entities/Lonely.md'],
    pollutedPages: [{ path: 'wiki/concepts/Polluted.md', cleanTitle: 'Clean' }],
    tagViolations: [{ path: 'wiki/entities/Tagged.md', invalidTags: ['weird/tag'] }],
    ungroundedQuotes: [{
      pagePath: 'wiki/concepts/Quote.md',
      sourcePath: 'wiki/sources/src.md',
      quote: 'a claim',
      hasSourceLink: true,
    }],
    hubLinkDensityIssues: [
      {
        pagePath: 'wiki/entities/Hub.md',
        inDegree: 12,
        totalRelatedLinks: 40,
        distinctivenessScore: 0.31,
        recommendation: 'strip',
        lowDistinctivenessTargets: ['wiki/entities/Thin.md'],
      },
      {
        pagePath: 'wiki/entities/Hub2.md',
        inDegree: 9,
        totalRelatedLinks: 25,
        distinctivenessScore: 0.55,
        recommendation: 'review',
        lowDistinctivenessTargets: [],
      },
      {
        pagePath: 'wiki/entities/Healthy.md',
        inDegree: 5,
        totalRelatedLinks: 6,
        distinctivenessScore: 0.9,
        recommendation: 'keep',
        lowDistinctivenessTargets: [],
      },
    ],
    sourceDriftIssues: [
      { sourcePage: 'wiki/sources/one.md', note: 'notes/one.md', kind: 'edited' },
      { sourcePage: 'wiki/sources/two.md', note: 'notes/two.md', kind: 'links-only' },
    ],
    outdatedPageIssues: [],
    contradictionMarkerIssues: [{ path: 'wiki/concepts/Disputed.md', sources: ['src/a.md', 'src/b.md'] }],
    sourcesNormalizedFiles: 2,
    sourcesNormalizedEntries: 7,
    crystallizedHubs: [{ path: 'wiki/entities/Crystal.md', degree: 30, clusteringPercentile: 0.97 }],
  } as unknown as ReportInput['findings'],
  duplicates: [
    { source: 'wiki/entities/A.md', target: 'wiki/entities/A2.md', reason: 'same-name' },
    { source: 'wiki/concepts/B.md', target: 'wiki/concepts/B2.md', reason: 'high-similarity' },
  ] as unknown as ReportInput['duplicates'],
  contradictionsReport: '\n## Contradictions\n\n- something\n',
  elapsedSeconds: 3,
  totalPages: 214,
};

/** The lead-line path: aliases deficiency plus nothing else. */
export const ALIASES_FINDINGS: ReportInput = {
  ...reportInput(),
  findings: {
    ...emptyFindings(),
    aliasDeficientPages: [{ path: 'wiki/entities/Klotho.md' }, { path: 'wiki/entities/FGF23.md' }],
  } as unknown as ReportInput['findings'],
};

/** A non-English report: the headings come from the locale. */
export const GERMAN_DUPLICATES: ReportInput = {
  ...reportInput(),
  settings: { ...DEFAULT_SETTINGS, language: 'de', wikiFolder: 'wiki' },
  duplicates: FULL_FINDINGS.duplicates,
};

/**
 * The exact strings the pre-refactor builder produced. Generated, not typed by
 * hand — see the file header.
 */
export const SERIALIZED: Record<'noFindings' | 'everything' | 'aliasesLead' | 'germanDuplicates', string> = {
  noFindings: "# Wiki lint report\n\n> Wiki status overview: 10 pages total, 0 pages missing aliases, 0 duplicate pages, 0 dead links (0 involve duplicates), 0 orphan pages (0 are duplicates), 0 empty pages, 0 ungrounded quotes, 0 out-of-vocabulary tags. Lint elapsed: 3s\n\nNo duplicates, dead links, empty pages, orphan pages, or ungrounded quotes detected.\n\n",
  everything: "# Wiki lint report\n\n> Wiki status overview: 214 pages total, 1 pages missing aliases, 2 duplicate pages, 2 dead links (1 involve duplicates), 1 orphan pages (0 are duplicates), 1 empty pages, 1 ungrounded quotes, 1 out-of-vocabulary tags. Lint elapsed: 3s\n\n> Aliases missing: 1 page(s) without aliases\n\n## Pages missing aliases [1]\n\n- [[entities/Klotho]]\n\n## Duplicate pages (detected)\n\n- [[entities/A2]] and [[entities/A]] — same-name\n- [[concepts/B2]] and [[concepts/B]] — high-similarity\n\n## Dead links (detected) [2]\n\n- [[entities/A]] → **concepts/B** (page does not exist) (⚠️ involves duplicate page)\n- [[entities/C]] → **concepts/D** (page does not exist)\n\n## Ungrounded quotes (detected) [1]\n\n- [[concepts/Quote]] → [[sources/src]]: \"a claim\"\n\n## Empty pages (detected) [1]\n\n- [[concepts/Empty]] — less than 50 characters of substantive content\n\n## Pages with out-of-vocabulary tags [1]\n\n- [[entities/Tagged]] — invalid: weird/tag\n\n## Polluted pages (detected) [1]\n\n- [[concepts/Polluted]] → should be \"Clean\"\n\n## Sources normalized (auto-fixed) [{files} files / {entries} entries]\n\nCleaned 7 polluted sources entries across 2 file(s) (external paths, .md extensions, alias pipes removed and deduplicated).\n\n## Orphan pages (detected) [1]\n\n- [[entities/Lonely]] — no other Wiki pages link here\n\n## Hub link density issues (Issue #157 / #175) [2]\n\nThis measures the hub's out-links: do they point at pages its neighbours already cover. Crystallized hub candidates measures a different thing — whether the neighbours link each other. The two lists can name different pages, and neither implies the other.\n\n- [[entities/Hub]] — 12 in-degree, 40 related links, distinctiveness 0.31 → ⚠️ stripentities/Thin\n- [[entities/Hub2]] — 9 in-degree, 25 related links, distinctiveness 0.55 → 🔍 review\n\nSummary: 1 page(s) recommended for strip, 1 page(s) recommended for review.\n\n## Source notes changed since ingest [1]\n\n- [[sources/one]] — origin note [[notes/one]] was edited after ingest; the page may be stale\n\n## Source notes whose links changed, content did not [1]\n\n- [[sources/two]] — only link paths changed in [[notes/two]] (a page moved); the summary is not stale\n\n## Pages flagged with contradictions (merge triage) [1]\n\n- [[concepts/Disputed]] — conflicting source(s): [[src/a]], [[src/b]]; review and remove the contradictions: marker when settled\n\n## Crystallized hub candidates [1]\n\nTheir neighbours now link to each other, so the hub is no longer load-bearing. If you mark hubs by hand, this hub's role has ended. The plugin ignores that marker and changes nothing. Assessed the top 50 hubs by degree.\n\n- entities/Crystal — degree 30, clustering percentile 97%\n\n\n## Contradictions\n\n- something\n",
  aliasesLead: "# Wiki lint report\n\n> Wiki status overview: 10 pages total, 2 pages missing aliases, 0 duplicate pages, 0 dead links (0 involve duplicates), 0 orphan pages (0 are duplicates), 0 empty pages, 0 ungrounded quotes, 0 out-of-vocabulary tags. Lint elapsed: 3s\n\n> Aliases missing: 2 page(s) without aliases\n\n## Pages missing aliases [2]\n\n- [[entities/Klotho]]\n- [[entities/FGF23]]\n\nNo duplicates, dead links, empty pages, orphan pages, or ungrounded quotes detected.\n\n",
  germanDuplicates: "# Wiki-Prüfbericht\n\n> Wiki-Statusübersicht: 10 Seiten gesamt, 0 Seiten ohne Aliase, 2 Duplikate, 0 tote Links (0 betreffen Duplikate), 0 verwaiste Seiten (0 sind Duplikate), 0 leere Seiten, 0 unbelegte Zitate, 0 Tags außerhalb des Vokabulars. Lint-Dauer: 3s\n\n## Doppelte Seiten (erkannt)\n\n- [[entities/A2]] und [[entities/A]] — same-name\n- [[concepts/B2]] und [[concepts/B]] — high-similarity\n\n",
};
