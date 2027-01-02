# Contributing to Karpathy LLM Wiki

Thanks for your interest in contributing! This plugin follows Obsidian's plugin development conventions and enforces quality standards through automated tooling.

## Development Setup

```bash
git clone https://github.com/GD4AI/obsidian-llm-wiki.git
cd obsidian-llm-wiki
pnpm install
```

## Building

```bash
# Development build (watch mode)
pnpm dev

# Production build
pnpm build
```

`main.js` is the compiled output loaded by Obsidian. Test by copying `main.js`, `manifest.json`, and `styles.css` into your vault's `.obsidian/plugins/karpathywiki/` folder.

## Quality Checks

All seven checks must pass before submitting any change. **Order is non-negotiable: build before test.** `openai-codex-loopback-flow.test.ts:39` reads `main.js` to verify the esbuild bundle shape. So a test-before-build run on a fresh clone fails ENOENT:

```bash
pnpm lint          # ESLint with Obsidian plugin rules (0 errors, 0 warnings)
pnpm arch-check    # Import graph: 0 cycles, 0 core → upper-layer edges
pnpm typecheck     # TypeScript type check (0 errors, 0 warnings) — Dual Gate
pnpm typecheck:tools # The dev-instrument tree has its own tsconfig and its own job
pnpm build         # esbuild production build (must exit cleanly)
pnpm test          # Vitest unit tests (all pass)
pnpm css-lint      # styles.css contains no !important declarations
```

The composite alias `pnpm gate:1` runs all seven in the correct order. Two of them catch what the others cannot: `arch-check` is the only check that sees a layering violation, and `typecheck:tools` is the only check that compiles `tools/dev-instrument/` — the root `tsconfig.json` does not include that tree.

## Code Conventions

- **TypeScript**: strict types, no `any` (use `unknown` with type guards)
- **Console**: only `console.debug` / `console.warn` / `console.error` (no `console.log`)
- **Comments**: English only, minimal — explain WHY not WHAT
- **Naming**: PascalCase classes, camelCase functions, UPPER_SNAKE_CASE constants
- **Booleans**: prefix with `is/has/can` (e.g., `isValid`, `hasContent`)
- **Commit messages**: English, conventional commits format (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`)
- **Obsidian Bot compliance**: 15 `eslint-plugin-obsidianmd` rules enforced by `pnpm lint`
- **llmReady guard**: New core features must call `requireLLMReady()` at entry points. The plugin needs a successful connection test first.
- **i18n**: UI strings use the TEXTS system (`src/texts/en.ts` is canonical). External contributors follow the English-first workflow below; maintainers backfill the remaining 13 locales before merge or release.

> **Historical release notes** (v1.23.0+llm-client removal, v1.24.0 splits, v1.24.1 Bedrock + PPR + page-factory, v1.25.0 PDF Ingest): see [CHANGELOG.md](CHANGELOG.md). Keep a Changelog format is the canonical record; this file documents the project structure as it stands.

## Project Structure

**This map is curated, not exhaustive.** `src/` holds 354 modules outside `src/__tests__/`. The entries below name the ones a new contributor needs before reading code; the rest are found by the import graph or by `pnpm arch-check`.

```
src/
├── main.ts              # Plugin entry point
├── main-commands/       # Entry-point mixins, including Codex OAuth lifecycle, full re-index (`reindex-commands.ts`), drifted-note re-ingest (`drifted-ingest-commands.ts`), and status-bar DOM helpers (`status-bar-dom.ts`)
├── types.ts             # Shared types + EngineContext
├── types/               # Split type modules (engine, ingest, settings, providers, query, task-policy, vocabulary, write)
├── constants.ts         # Centralized constants (token budgets, notice durations, WIKI_SUBFOLDERS)
├── texts.ts             # i18n texts (barrel, 14 locales: EN canonical + 13 translations)
├── prompts.ts           # LLM prompt barrel (the templates live in src/wiki/prompts/)
├── llm-client-wrapper.ts # Advanced settings injection wrapper
├── llm-sdk/             # Vercel AI-SDK v7 client factories (v1.23.0 as v6, #764 upgrade)
│   ├── create-llm-client.ts        # Factory: async + sync shim + preload
│   ├── ai-sdk-error.ts             # Shared AI-SDK error mapping for every provider client (#1269)
│   ├── openai-sdk-client.ts        # OpenAI via @ai-sdk/openai (Responses API for reasoning models)
│   ├── anthropic-sdk-client.ts     # Anthropic via @ai-sdk/anthropic (baseURL support for Coding Plan / z.ai / GLM)
│   ├── openai-compat-sdk-client.ts # OpenAI-compatible via @ai-sdk/openai-compatible — every preset except `openai` / `openai-codex` / `anthropic` / `anthropic-compatible` / `bedrock-anthropic`, and anything declaring `apiShape: 'responses'`
│   ├── openai-codex-sdk-client.ts  # ChatGPT Plan (Codex OAuth) — separate Codex Responses client (OAuth device-code + loopback)
│   ├── openai-codex/               # Codex OAuth private modules (adapter + token store)
│   ├── bedrock-sso/                # Bedrock SSO / IAM private modules
│ ├── compat-headers.ts # Per-provider request headers + preset header factory
│   ├── reasoning-strip-probe.ts    # Per-baseURL 400-strip cache + two-marker (verb+field) classifier (v1.26.0 Batch 6)
│   ├── token-key-probe.ts          # max_tokens ↔ max_completion_tokens runtime fallback (KISS, no regex)
│ ├── sampling-args.ts # Shared sampling-args builder for cross-SDK createMessage
│ ├── provider-api-key-resolver.ts # resolveProviderApiKey + resolveInitialApiKey precedence
│ ├── provider-secret-store.ts # Obsidian SecretStorage adapter
│   └── finish-reason.ts            # Shared finish-reason extraction helper
├── core/                # Pure function modules (zero IO, fully testable)
│   ├── i18n.ts                 # Type-safe i18n accessor
│   ├── slug.ts                 # Slug computation + alias filtering
│   ├── json.ts                 # JSON response parsing + repair
│   ├── frontmatter.ts          # Frontmatter parse/merge/constraints
│   ├── tag-vocab.ts            # Active tag vocabulary helpers
│   ├── index-search.ts         # Index parsing + local keyword match
│   ├── rate-limit.ts           # Rate-limit detection + notice formatting
│   ├── report.ts               # Report truncation + heading nesting
│   ├── arrays.ts               # Array coercion + source tag extraction
│   ├── markdown.ts             # Markdown cleanup + thinking block extraction/encoding
│   ├── conversion-assets.ts # MinerU archive image extraction, content-hash folders, and link rewriting
│   ├── embedded-image-resolver.ts # Local `![[...]]` / `![](...)` image resolution through Obsidian
│   ├── embedded-image-evidence.ts # Per-image context / evidence / skip reasons for the source-page audit section
│   ├── granularity.ts # Granularity scope resolution (uniform vs per-mode single/batch)
│   ├── locale-codec.ts # Lazy zlib inflation for compressed non-English locale packs (#1128)
│   ├── markdown-escape.ts # Prompt fence escaping and sanitization helpers (#1114)
│   ├── quote-locator.ts # Pure source quote line locator for Lint report jump links (#1058, #1132)
│ ├── vocabulary.ts # One tag vocabulary read by the prompt, the gate, the lint and the retag paths
│   ├── diff.ts                 # LCS line-level diff (schema diff Modal)
│   ├── token-cap.ts            # max_tokens cap helper
│   ├── batch-limits.ts         # Adaptive batch sizing
│   ├── batch-merger.ts         # Multi-batch result merging
│   ├── convergence-detector.ts # Early-stop on low-yield batches
│   ├── dead-link-detector.ts   # Dead link identification
│   ├── orphan-matcher.ts       # Orphan page matching
│   ├── prompt-builders.ts      # Prompt template builders
│   ├── sources-normalizer.ts   # Frontmatter sources field normalization
│   ├── source-slug.ts          # FNV-1a source-slug fingerprinting
│ ├── source-requirements.ts # Pre-ingest content validation
│ ├── status-bar.ts # Ingest status bar text builder
│ ├── log-header.ts # i18n log.md header builder
│ ├── log-parser.ts # Pure-function log.md → structured data parser
│ ├── incomplete-page-cleaner.ts # Orphaned page auto-cleanup
│ ├── settings-migrations.ts # Pure-function settings migration pipeline
│ ├── backup-rotation.ts # Schema backup rotation, max 3
│   ├── related-link-corrector.ts # Deterministic related-link prefix correction (full-vault resolver v1.26.4 PR #484)
│ ├── localize-welcome-note.ts # D8 LLM dynamic welcome-note translation
│   ├── url-fallback.ts         # Custom baseURL /v1 auto-resolution (395 LOC)
│ ├── build-folder-tree.ts # Recursive folder tree for Multi-File Ingest
│ ├── ingest-queue.ts # IngestQueue pub/sub store
│ ├── build-graph.ts # Wiki-link graph builder
│ ├── related-sections.ts # Related-section names + the per-granularity budget constants
│ ├── related-shaping.ts # Related-list shaping: note-grounded entries vs cross-source slots, hub weighting
│ ├── co-citation.ts     # The cross-source candidate projection (the #729 Phase 1 mechanism)
│ ├── log-labels.ts      # The ingest-log labels, in all 14 locales
│ ├── ingest-state.ts    # Per-run ingest state — the inputs of the drift fingerprint
│ ├── source-revisions.ts # Per-source linkHash revisions in page frontmatter (#220, #1268)
│ ├── mentions-formatter.ts # Builds the Mentions section; a quote that does not fit is dropped whole
│ ├── mentions-injector.ts # Writes the Mentions section into a page body
│ ├── mentions-parser.ts # Reads the Mentions section back out of a page
│ ├── candidate-gate.ts  # Extraction candidate gate
│ ├── candidate-window.ts # Candidate window selection
│ ├── context-budget.ts  # Answer-context token budget
│ ├── output-budget.ts   # Per-call output token budget
│ ├── generation-ceiling.ts # The output-ceiling resolver — five layers, first available wins
│ ├── output-ceiling-cache.ts # Remembers the ceiling a provider accepted
│ ├── output-ceiling-probe.ts # Discovers that ceiling by rejection
│ ├── experimental-flags.ts # Switches and the version that retires each of them
│ ├── prompt-focus.ts    # Extraction focus injection
│ ├── regex-escape.ts    # Regex escaping helper
│ ├── repetition-loop.ts # Repetition-loop detector behind the halve-retry
│ ├── monte-carlo-ppr.ts # Fogaras 2005 MC-PPR engine
│   ├── ppr-cascade.ts          # Hybrid 3-tier retrieval cascade (213 LOC; v1.27.x PATCH PR #625: Unicode word runs, needleHits word-start, PPR-ranked merge)
│ ├── section-extractor.ts # Zero-LLM Tier B section parser
│ ├── hub-detection.ts # Hub-link distinctiveness scanner
│ ├── hub-link-distinctiveness.ts # Link distinctiveness scoring
│   ├── hub-retirement.ts       # Hub crystallization retirement signal (PR #215 @DocTpoint)
│ ├── tier-detection.ts # Three-tier onboarding decision logic
│ ├── welcome-note-template.ts # Welcome note template builder
│ ├── ensure-welcome-note.ts # First-run Welcome note orchestrator
│ ├── smoke-test.ts # LLM configuration verification wrapper
│   ├── transient-retry.ts      # Project-wide withTransientRetry<T> helper (3× exp backoff)
│ ├── model-resolver.ts # resolveModelForTask(settings, task) #208 per-task routing helper
│ ├── pdf-cache.ts # Content-hash PDF conversion cache + LRU eviction
│ ├── pdf-converter.ts # PDF→Markdown via LLM FilePart + OCR-style prompt
│   ├── pdf-metadata.ts         # Pure-function PDF Info dict parser (title/author/pageCount)
│ ├── folder-scope.ts # Folder-boundary predicate — anchor on trailing slash, root wildcard
│   ├── contradicted-marker.ts  # `contradictions:` frontmatter marker (#312 §4)
│   ├── source-language.ts      # Source-frontmatter language directive builder (#350 follow-on)
│ ├── template-renderer.ts # {{placeholder}} substitution with named keys
│   ├── source-lemma.ts         # Source-slug = page-lemma deterministic merge (#348, v1.26.0 PR #357 DocTpoint)
│   ├── link-retarget.ts        # Vault-wide link retarget for mergeDuplicates (#386, v1.26.0 PR #392 DocTpoint)
│   ├── llm-task-usage.ts       # Per-step LLM call + wall-time ledger (PR #409, v1.26.1 eucher)
│   ├── task-policy.ts          # Per-step output mode + thinking policy (#481, v1.26.4 PR #490) — settings taskPolicies
│   ├── paragraph-provenance.ts # Sourced-paragraph guard for rewrites (PR #631, v1.27.x PATCH — footnote-owned paragraphs + guardBodyRewrite)
│ ├── assembly.ts # Deterministic seed assembly + tie-break rules
│ ├── citation-format.ts # Academic citation rendering for query answers
│ ├── conversation-hash.ts # Conversation-history fingerprint for the query cache key
│ ├── model-id-filter.ts # Namespaced model-id filter for the provider pickers
│ ├── query-expansion.ts # Two-stage Rocchio expansion
│ ├── recall-fixtures.ts # Retrieval recall fixtures
│ ├── recall-harness.ts # Retrieval recall harness
│ ├── retrieval-profile.ts # Per-task retrieval profile
│ ├── retrieval-query.ts # Query → retrieval terms
│ ├── term-index.ts # BM25F field terms + IDF over a document-frequency table
│ ├── term-index-cache.ts # Per-session term-index cache
│ ├── user-ignore.ts # Obsidian "Excluded files" predicate adapter
├── platform/            # Obsidian/Node runtime adapters kept out of src/core/ (#1132)
│   ├── mineru-converter.ts      # MinerU PDF cloud conversion adapter (`requestUrl`)
│   ├── node-https-fetch.ts      # Desktop `node:https` transport for origins that block the renderer
│   ├── obsidian-fetch-bridge.ts # `window.fetch` / `requestUrl` bridge for streaming
│   └── quote-locator.ts         # Obsidian `TFile` / `workspace` navigation adapter (`openQuoteInPage`)
├── wiki/                # Wiki engine modules
│ ├── page-write-guard.ts # pageGuard — the separately declared write-gate layer
│   ├── wiki-engine.ts   # Orchestrator (ingest, lint, log) — v1.25.1: 4 internal modules extracted
│   ├── engine-internals/  # The engine's extracted internals
│   │   ├── graph-cache.ts      # `_cachedGraph` + invalidate logic
│   │   ├── index-generator.ts  # generateFlatIndex + helpers
│   │   ├── log-writer.ts       # updateLog + formatters (the `Moved pages` row lands here)
│   │   ├── page-batch-runner.ts # Per-batch ingest runner
│   │   └── dedup-pages.ts      # Page-level dedup helpers
│   ├── query-engine/    # Pure retrieval & rendering helpers (UI moved to `src/ui/query/` in #1132)
│   │   ├── index.ts                           # exports renderThinkingBlocksUI
│   │   ├── types.ts + state.ts                # type declarations + InternalView
│   │   ├── renderers/                         # 7 pure-function modules
│   │   └── pipeline/                          # 7 pure-function modules
│   ├── source-analyzer.ts # Iterative batch extraction
│   ├── source-analyzer-batch.ts # Pure batch-response normalization extracted from SourceAnalyzer (#1266)
│   ├── pdf-converter.ts  # PDF → Markdown (LLM FilePart + OCR-style prompt)
│   ├── source-page-head.ts # Source-page head labels, in all 14 locales
│   ├── ingest-error-hint.ts # Localized advice when an ingest fails
│   ├── page-factory/          # Entity/concept CRUD + merge (16 modules, v1.24.1 split)
│   │   ├── index.ts                # Facade (preserves public API)
│   │   ├── aliases.ts              # appendAliases
│   │   ├── complementary-appends.ts # Tier-2 per-section appends
│   │   ├── contextualize.ts        # 5 module-level helpers
│   │   ├── create-page.ts          # 4 create functions
│   │   ├── mentions-integration.ts # assembleFinalContent
│   │   ├── merge-page.ts           # mergePage + appendToReviewedPage
│   │   ├── merge-shared.ts         # Helpers shared by the merge paths
│   │   ├── merge-triage.ts         # classifyMergeNeed + buildNewInfoSummary
│   │   ├── note-window.ts          # The note window a page is built from
│   │   ├── path-resolution.ts      # resolvePagePath + buildPagesListForPrompt
│   │   ├── related-links.ts        # Cross-source relation wiring
│   │   ├── related-page.ts         # updateRelatedPage (3-branch routing)
│   │   ├── source-revision-stamp.ts # Writes the source revision on page updates (#220, #1268)
│   │   ├── stub-page.ts            # Stub page writer
│   │   └── contradiction-gates.ts  # Contradiction gates before a write
│   ├── conversation-ingest.ts # Chat → wiki knowledge
│   ├── contradictions.ts # Contradiction detection
│   ├── system-prompts.ts # Language directive + section labels
│ ├── turn-indicator.ts # Right-edge vertical dot conversation nav
│   ├── lint/            # Lint subsystem
│   │   ├── controller.ts         # Lint orchestration + 3 phase modules
│   │   ├── fix-runners.ts        # Batch fix execution helpers (pageGenerationConcurrency batching, v1.25.10 PATCH #367)
│   │   ├── scanners.ts           # Scanners (dead links, orphans, aliases, quote grounding)
│   │   ├── duplicate-detection.ts # Programmatic candidate generation — dual-key bucketed dedup (v1.26.0 Batch 1, PR #401)
│ │ ├── lint-analysis-context.ts # Phase context shared by analysis + dedup phases
│   │   ├── report-builder.ts     # Pure-function report markdown builder
│   │   ├── types.ts              # LintContext, LintPhaseContext, findings
│   │   ├── utils.ts              # Shared lint helpers
│   │   ├── get-existing-pages.ts # Wiki page index reader
│   │   ├── fix-dead-link.ts      # Dead-link correction
│   │   ├── fill-empty-page.ts    # Empty-page expansion (created: from caller, #388, v1.26.0 PR #396)
│   │   ├── delete-empty-stubs.ts # Empty stub deletion
│   │   ├── link-orphan.ts        # Orphan page linking
│   │   ├── merge-duplicates.ts   # Duplicate page merge (vault-wide link retarget, #386, v1.26.0 PR #392 DocTpoint)
│   │   ├── fix-polluted-page.ts  # Polluted basename rename
│   │   ├── llm-phases/
│   │   │   ├── dedup-phase.ts       # Lint dedup phase — inline retry/backoff/halving + force-disable thinking (v1.26.0 Batches 2+6+7)
│   │   │   └── contradiction-phase.ts # Contradiction detection phase
│   │   └── phases/
│   │       ├── preparation.ts    # Page read, link fix, sources normalize
│   │       └── programmatic.ts   # Fast programmatic scanners
│   └── prompts/         # LLM prompt templates by domain (ingestion / generation / merge / fixes / lint / conversation / pdf / seed-selection / constraints)
│       ├── ingestion.ts
│       ├── generation.ts
│       ├── merge.ts
│       ├── fixes.ts
│       ├── lint.ts
│       ├── conversation.ts
│       ├── pdf.ts
│       ├── seed-selection.ts
│       └── constraints.ts
├── schema/              # Schema co-evolution
│   ├── schema-manager.ts # SchemaManager (read/write schema config)
│   ├── auto-maintain.ts # File watcher, periodic lint, startup quick fixes
│   └── analyze.ts       # Schema-analyze with cancel wiring
├── ui/                  # Settings + history-modal/ (5-file split) + modals/ (14 files)
│   ├── settings.ts      # LLMWikiSettingTab + tempSettings (v1.25.1: split into 10 settings-sections/ + helpers)
│   ├── settings-helpers.ts        # Pure helpers (commitTempSettings logic, classification, etc.)
│ ├── settings-per-task-helpers.ts # Per-task model dropdown rendering
│   ├── settings-sections/  # Per-section renderers inside three tabs (v1.25.1 + v1.34.0)
│ │ ├── shared-inputs.ts # Consolidated renderNumberInput
│   │   ├── advanced-section.ts         # LLM Advanced (Custom mode: temperature, repetitionPenalty, forcePdfSupport)
│ │ ├── advanced-settings-section.ts # Bottom "Advanced settings" panel — dedup thresholds + lintDedupIncludeSources
│   │   ├── provider-section.ts
│   │   ├── model-section.ts
│   │   ├── language-section.ts
│   │   ├── status-section.ts
│   │   ├── test-connection-section.ts
│   │   ├── auto-maintain-section.ts
│   │   ├── granularity-section.ts
│   │   ├── settings-hero.ts
│   │   ├── settings-tabs.ts
│   │   └── wiki-config-section.ts
│   ├── history-modal/  # 5 files (v1.24.0 split)
│   │   ├── HistoryModal-class.ts
│   │   └── renderers/  # pure-function modules (entry, ingest-details, fix-details, etc.)
│   ├── modals/          # 14 files. `report-view.ts` is the shared skeleton (header, metrics strip, scrolling body, pinned footer) that `ingest-report-view.ts` and `lint-report-view.ts` fill with plain data; `UsageGuideModal-class.ts` / `usage-guide-view.ts` render quick-start commands; `duplicate-preview.ts` renders the capped duplicate-pair preview; the rest are suggest/confirm modals
│   ├── query/          # Query Wiki Obsidian view & modal (#1132)
│   │   ├── index.ts                 # exports QueryView, VIEW_TYPE_QUERY, SuggestSaveModal, QueryHistory
│   │   ├── QueryView-class.ts       # ItemView (+ delegates renderers + pipeline)
│   │   └── SuggestSaveModal-class.ts # post-query save-to-wiki Modal
│   ├── off-peak-queue-modal.ts # Status-bar off-peak queue modal (#1262)
│   ├── tag-chip-input.ts
│   └── schema-diff-modal.ts
├── texts/               # i18n (14 locales: EN canonical + ZH/ZH-Hant/JA/KO/DE/FR/ES/PT/IT/RU/NL/PL/TH)
└── __tests__/           # Unit tests (vitest, 6,738 tests passed / 511 passed of 513 files)

tools/                  # Dev-only toolchain — NOT shipped (no `bin`, no user-facing script)
└── dev-instrument/ # UPSTREAM DEV-ONLY INSTRUMENT — engine contributors only
    ├── run-instrument.mjs # Entry point: `node tools/dev-instrument/run-instrument.mjs <vault> <source>`
    ├── README.md        # Measurement-arm reference (WIKI_THINKING_MODE / WIKI_TEMP / WIKI_TOP_P)
    ├── tsconfig.json    # Separate tsconfig (@types/node@22)
    ├── conversation-cases.json # Hand-written follow-up cases for run-conversation-eval
    ├── stubs/           # Fixture stubs
    ├── src/
    │   ├── engine-runner.ts     # Runs the real WikiEngine headless against real LLM spend
    │   ├── measurement-arms.ts  # Environment-driven measurement arms (fail-fast validated)
    │   ├── vault-fs.ts          # Node `fs/promises` vault adapter + link cache
    │   ├── shim.ts              # Obsidian API shim (vault + app stubs)
    │   ├── exit-code.ts         # Exit-code mapping
 │ ├── graph-audit.ts # Graph audit over a real vault
    │   ├── graph-audit-cli.ts   # CLI wrapper for graph-audit
 │ ├── recall-diagnostic.ts # Per-query recall diagnostic
    │   └── recall-diagnostic-cli.ts # CLI wrapper for recall-diagnostic
    └── run-*.mjs        # Measurement harnesses, one per question: the
                         # context-cost, follow-up-rate, layered and expansion-strata arms
                         # alongside the older retrieval/assembly/answer-path A/B arms.
```

> **Note on `tools/`:** the in-tree CLI is **gone** — `package.json` carries no `bin` and no `llm-wiki` script. Production headless ingest is the sibling repo [`green-dalii/obsidian-llm-wiki-cli`](https://github.com/green-dalii/obsidian-llm-wiki-cli) (`npx karpathywiki-cli ingest …`). What remains in-tree is `tools/dev-instrument/`, an **upstream dev-only instrument** for engine contributors. It runs the real `WikiEngine` against real LLM spend. It also keeps the per-step token/latency accounting (the 979s → 365s → 151s evidence chain). The pre-migration CLI is preserved at branch `legacy/cli-v1.26.4-snapshot` for anyone mid-transition. Removing the user-facing CLI also eliminated 49 of ~52 Obsidian Bot findings on `tools/`.

## Internationalization

- **UI**: 14 locales (EN canonical + ZH/ZH-Hant/JA/KO/DE/FR/ES/PT/IT/RU/NL/PL/TH), text keys in `src/texts/`. `en.ts` is the canonical source; `texts.ts` is the barrel.
- **English-first workflow for external PRs**: add new keys to `src/texts/en.ts` only and note the new keys in your PR description. You do **not** need to hand-translate all 13 other locales or paste machine translations — `getText()` falls back to English at runtime, and maintainers will backfill the remaining 13 locales before merge so `src/__tests__/root/i18n-parity.test.ts` stays green on `main`.
- **Release & maintainer PRs**: all 14 locales stay at full key parity on `main` (enforced by `src/__tests__/root/i18n-parity.test.ts`, which also catches untranslated English prose in non-English files).
- **Wiki output**: 14 languages independent of UI, with custom input option

## Testing

Unit tests cover pure utility functions in `src/__tests__/`. Run with:

```bash
pnpm test          # single run
pnpm test:watch    # watch mode
```

Functions that depend on Obsidian APIs (vault I/O, file operations) should be tested manually in Obsidian. When adding new features, include unit tests for any pure logic (parsing, transformation, validation).

## Architecture Principles

This plugin follows [Karpathy's LLM Wiki vision](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f):

- **Knowledge compounds** — query results flow back into wiki
- **Human-in-the-loop** — LLM suggests, user decides
- **Three-layer architecture** — Sources (read-only) → Wiki (LLM-generated) → Schema (co-evolved)
- **Incremental accumulation** — wiki is persistent, not one-shot

### Architecture Overview

```mermaid
graph TD
    User -->|Cmd+P| main.ts
    main.ts -->|ingest| WikiEngine
    main.ts -->|query| QueryEngine
    main.ts -->|lint| lint("lint/controller.ts + 4 phases")
    main.ts -->|Test Connection| modelResolver["core/model-resolver.ts (#208)"]

    WikiEngine -->|analyze| SourceAnalyzer
    WikiEngine -->|CRUD + merge| PageFactory
    WikiEngine -->|write| Vault
    WikiEngine -->|headless measurement| devInstrument["tools/dev-instrument/ (v1.27.0 PR #511, dev-only)"]

    QueryEngine -->|pipeline: retrieval-plan → select-seeds → load-pages → assemble-context| Vault
    QueryEngine -->|streaming + render| LLMClient

    lint("lint/controller.ts") -->|LLM dedup + contradiction| llm-phases["lint/llm-phases/ (2 modules: dedup + contradiction; analysis-phase removed v1.26.4 PR #494)"]
    lint("lint/controller.ts") -->|dead links| fix-dead-link["lint/fix-dead-link.ts"]
    lint("lint/controller.ts") -->|empty pages| fill-empty-page["lint/fill-empty-page.ts"]
    lint("lint/controller.ts") -->|orphans| link-orphan["lint/link-orphan.ts"]
    lint("lint/controller.ts") -->|duplicates| merge-duplicates["lint/merge-duplicates.ts"]
    lint("lint/controller.ts") -->|scans| scanners["lint/scanners.ts"]
    lint("lint/controller.ts") -->|fix runners| fix-runners["lint/fix-runners.ts"]
    lint("lint/controller.ts") -->|report| report-builder["lint/report-builder.ts"]

    SourceAnalyzer -->|iterative batch + per-task model| modelResolver
    PageFactory -->|page generation + per-task model| modelResolver
    QueryEngine -->|selection + answer + per-task model| modelResolver
    llm-phases -->|per-task model| modelResolver
    modelResolver -->|fallback to settings.model| settings["LLMWikiSettings"]

    SourceAnalyzer -->|iterative batch| LLMClient
    PageFactory -->|page generation| LLMClient
    QueryEngine -->|selection + answer| LLMClient
```

### Core Design Patterns

These four patterns appear throughout the engine. New contributors should recognize them before reading the code:

- **Tier 1/2 duplicate detection** — Tier 1 candidates are always LLM-verified (high-precision, low-recall). Tier 2 fills the remaining token
  budget (lower-precision, higher-recall). Implemented in `src/wiki/lint/duplicate-detection.ts` (`classifyTiers`) and used by `dedup-phase.ts`.
- **`Promise.allSettled` error isolation** — One failed batch in a parallel scan does not crash the entire batch. Standard pattern in `dedup-phase.ts` and all parallel fix-runners.
- **Pollution defense at write gate** — A centralised regex catches polluted `sources:`` frontmatter before any vault write. Single source of truth at `src/wiki/page-write-guard.ts`. Don't bypass it with inline checks.
- **LLM semantic page selection** — Seed selection uses meaning-based matching (LLM or heuristic), not keyword match. Implemented in `query-engine.ts` seed selection.

## Pull Request Process

1. Run `pnpm gate:1` — all seven checks must pass, in the order the alias runs them (for external PRs introducing new `src/texts/en.ts` keys, `src/__tests__/core/i18n-parity.test.ts` is expected to fail until the other 13 locale files are filled — note the pending keys in the PR body and maintainers will backfill them before merge)
2. Add or update unit tests for any changed pure logic
3. Update `CHANGELOG.md` if the change is user-visible (maintainers can help place it in the right section)
4. Update English `README.md` if the change affects user-facing features or workflow; maintainers sync the 13 translated READMEs at release time
5. Commit with an English conventional commit message
6. Open a PR against the `main` branch

## License

This project is licensed under the **Apache License, Version 2.0**. See [LICENSE](LICENSE) for the full text, [NOTICE](NOTICE) for Apache-2.0 attribution and third-party notices, and [CONTRIBUTORS.md](CONTRIBUTORS.md) for contributor acknowledgments.

By submitting a pull request, you agree that your contribution is licensed under the Apache License, Version 2.0. No CLA or commit sign-off trailer is required.

## Questions?

Open a [Discussion](https://github.com/GD4AI/obsidian-llm-wiki/discussions) or [Issue](https://github.com/GD4AI/obsidian-llm-wiki/issues).
