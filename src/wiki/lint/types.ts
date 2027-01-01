// Shared types for the lint pipeline.
// These are internal to src/wiki/lint/. LintController is the only public
// entry point.
//
// History:
//   - v1.18.3: extracted LintContext here so fix-runners.ts can stop
//     importing from lint-controller.ts (cycle risk).

import type { App, TAbstractFile, TFile } from 'obsidian';
import { LLMWikiSettings, LLMClient } from '../../types';
import type { LintCounts, LintFixCallbacks, WikiPageRef } from '../../types';
import { WikiEngine } from '../wiki-engine';

/** Stable identifier per report part, so a renderer can key on it. */
export type LintSectionId =
  | 'aliases'
  | 'duplicates'
  | 'deadLinks'
  | 'ungroundedQuotes'
  | 'emptyPages'
  | 'tagViolations'
  | 'pollutedPages'
  | 'sourcesNormalized'
  | 'orphans'
  | 'hubLinkDensity'
  | 'sourceDrift'
  | 'sourceDriftLinksOnly'
  | 'outdatedPages'
  | 'contradictionMarkers'
  | 'crystallizedHubs'
  | 'noIssues';

/**
 * Severity of one report part. Mirrors the report modal's tone names so the
 * stylesheet needs one vocabulary, not two.
 */
export type LintSectionTone = 'neutral' | 'success' | 'warning' | 'danger';

/** One navigable thing behind a row, so a renderer can jump to it. */
export interface LintRowTarget {
  /** The page the row is about, as a vault path. */
  readonly pagePath: string;
  /** The exact quote text a locator should find in that page, when the row has one. */
  readonly quote?: string;
}

/** One part of the report: a findings group, or a prose line. */
export interface LintReportSection {
  readonly id: LintSectionId;
  /**
   * Heading text as it appears after `## `, or `null` for a prose part that
   * carries no heading of its own (the "no issues" line).
   */
  readonly heading: string | null;
  /** Rows in this part. `0` for prose. */
  readonly count: number;
  readonly tone: LintSectionTone;
  /** Exact markdown this part contributes, heading included. */
  readonly markdown: string;
  /** Per-row navigation targets parallel to the rows. A row without a target is `null`, so the array length always equals `count`. */
  readonly rowTargets?: readonly (LintRowTarget | null)[];
}

/** The whole report as data. */
export interface LintReportModel {
  readonly title: string;
  /** The one-line summary under the title. Plain text, not markdown. */
  readonly summary: string;
  /** The `> aliases missing` lead line, or `''`. */
  readonly lead: string;
  readonly sections: readonly LintReportSection[];
  /** The contradiction-phase block, appended verbatim by the serializer. */
  readonly contradictionsMarkdown: string;
}

export interface OpenLintReportPayload {
  app: App;
  model: LintReportModel;
  fixCallbacks: LintFixCallbacks;
  counts: LintCounts;
  language: string;
}

// Public ctx for the entire lint run. The controller creates one of these
// and passes it down to every phase (preparation, programmatic, llm-assisted,
// fix-runners) and to report-builder / fix-callback assembly.
export interface LintContext {
  app: App;
  settings: LLMWikiSettings;
  llmClient: LLMClient | null;
  wikiEngine: WikiEngine;
  onAnalyzeSchema: (context?: string) => void;
  /**
   * #1132: UI presenter injected by the command layer so `src/wiki/lint/`
   * never imports `src/ui/modals` directly.
   */
  openLintReport?: (payload: OpenLintReportPayload) => void;
  /**
   * #328 Phase 1 follow-up: shared composer used by fix-runners to
   * build the `system` field of their LLM calls. Returns undefined when
   * there is nothing to inject. Pre-Phase-1 only the `LintPhaseContext`
   * carried this getter; it was lifted to `LintContext` when retag
   * (the one remaining user-layer tag-vocab injection path) was
   * migrated to the system layer.
   */
  buildSystemPrompt?: (task: string) => Promise<string | undefined>;
}

export interface LintPhaseContext {
  app: {
    vault: {
      // The real Obsidian signatures. `strictFunctionTypes` (#816) rejected the
      // hand-written wider forms: `App` provides `read(file: TFile)` and
      // `process(file: TFile, fn: (data: string) => string)`, so a narrow type saying
      // `{ path: string }` or `fn: … => string | Promise<string>` is wider than the
      // real vault and cannot be satisfied by it.
      getMarkdownFiles: () => TFile[];
      // #1083: every vault file, not only Markdown — an image embed `![[wiki/assets/…]]`
      // is a link the dead-link scanner judges, and it can only be judged against the
      // files that exist. Fed to `buildKnownTargets` in the preparation phase.
      getFiles: () => TFile[];
      read: (file: TFile) => Promise<string>;
      getAbstractFileByPath: (path: string) => TAbstractFile | null;
      process: (file: TFile, fn: (data: string) => string) => Promise<string>;
    };
    workspace: {
      onLayoutReady: (cb: () => void) => void;
    };
    metadataCache: {
      // `App.metadataCache.on` is an overload set whose first member names the event
      // literally, so a single `(event: string, cb: unknown)` signature is *wider*
      // than the real method and rejects it under `strictFunctionTypes`. Naming the
      // caller's event keeps the narrow surface and matches the real overload.
      on: (event: 'changed', cb: (file: TFile, data: string, cache: unknown) => unknown, ctx?: unknown) => unknown;
      /** The vocabulary harvest (core/vocabulary.ts) reads every page's frontmatter tags through it. */
      getFileCache: (file: TFile) => { frontmatter?: Record<string, unknown> } | null;
    };
  };
  settings: LLMWikiSettings;
  /**
   * v1.24.0: added for the LLM-assisted phases (dedup / analysis) extracted
   * from controller.ts:runLintWiki into `llm-phases/`. The LLM was previously
   * read off `LintContext`; phases now consume it via this phase ctx field so
   * the phase functions are self-contained and can be unit-tested by injecting
   * a stub LLMClient without standing up a full LintContext.
   *
   * B3 fix (v1.24.0 review): typed as a getter closure (NOT a direct ref)
   * so settings changes mid-lint (e.g. user flips API key in Settings during
   * a long dedup run) are observed on the next phase LLM call. The OLD
   * controller.ts inlined `ctx.llmClient.createMessage(...)` at each LLM
   * call site, which had this liveness for free. The phase extraction
   * initially captured a snapshot, which is the wrapper-correctness defect
   * the v1.24.0 review caught.
   *
   * May return null — the dedup-phase and analysis-phase treat null as
   * a fast-skip signal.
   */
  llmClient: () => LLMClient | null;
  wikiEngine: {
    updateStatusBar: (text: string) => void;
    getExistingWikiPages: () => Promise<WikiPageRef[]>;
    tryReadFile: (path: string) => Promise<string | null>;
    getOpenContradictions: () => Promise<Array<{ path: string; status: string; claim: string }>>;
  };
  checkCancelled: () => void;
  /** Lint operation abort signal for LLM calls and retry backoff delays (#1222). */
  abortSignal?: AbortSignal;
  stageNotice: {
    setMessage: (message: string) => void;
  } | null;
  totalPages: number;
  /**
   * v1.24.0: compose the `system` prompt for LLM-assisted lint phases.
   * Mirrors `EngineContext.buildSystemPrompt` — the shared composer that
   * injects the language directive + schema context + active tag vocabulary.
   * Phases call it (e.g. with 'lint') and use the result as the `system`
   * field, matching fill-empty-page / fix-dead-link / link-orphan /
   * merge-duplicates. Returns undefined when there is nothing to inject.
   */
  buildSystemPrompt: (task: string) => Promise<string | undefined>;
}

export interface ScannerPage {
  path: string;
  content: string;
  basename: string;
}

export interface ProgrammaticFindings {
  aliasDeficientPages: ScannerPage[];
  emptyPages: Array<{ path: string; content: string }>;
  orphans: string[];
  tagViolations: import('./scanners').TagViolation[];
  pollutedPages: Array<{ path: string; title: string; cleanTitle: string }>;
  deadLinks: Array<{ source: string; target: string }>;
  ungroundedQuotes: import('./scanners').QuoteGroundingIssue[];
  /** v1.23.0 P1-6 — hub pages with redundant links in ## Related (Issue #157 / #175). */
  hubLinkDensityIssues: import('./scanners').HubLinkDensityIssue[];
  /** Issue #954 — hubs whose neighbourhood crystallized; report-only, nothing is written. */
  crystallizedHubs: import('./scanners').CrystallizedHub[];
  /** Issue #220 Tier 0 (read half) — source pages whose origin note changed since ingest. */
  sourceDriftIssues: import('./scanners').SourceDriftIssue[];
  /** Issue #220 — pages written from an older revision of a source than the wiki holds now. */
  outdatedPageIssues: import('./scanners').OutdatedPageIssue[];
  /** #575 read half — pages carrying the triage-stamped `contradictions:` marker. */
  contradictionMarkerIssues: import('./scanners').ContradictionMarkerIssue[];
  sourcesNormalizedFiles: number;
  sourcesNormalizedEntries: number;
  doubleNestFixes: number;
}

export interface DuplicateResult {
  target: string;
  source: string;
  reason: string;
}

export interface LlmAssistedResults {
  duplicates: DuplicateResult[];
  contradictionsReport: string;
  llmReport: string;
}
