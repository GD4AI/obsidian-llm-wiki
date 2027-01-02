# LLM Wiki Plugin Roadmap

> Feature planning and improvement proposals

**Latest shipped:** v1.36.0 MINOR (2027-01-01, 6,738 tests / 511 passed of 513 files). See [CHANGELOG.md §1.36.0](./CHANGELOG.md#1360---2027-01-01) for the canonical composition record. | **Updated:** 2027-01-01 — `v1.36.0` shipped; remaining Stage B work moved to `v1.37.0`, and `#1242` deferred to `Future work`
**Next open tracks:** `v1.37.0` (unfinished Stage B: `#1227`, `#1230`, `#1231`, `#1232`, `#1241`, `#1255`), `Architecture refactor` (`#925`, `#1133`), and `Future work` (including `#358` and `#729` blind reader-usefulness eval). Live counts come from `gh api` per the rule below. Still deferred with a reason: **#873** (MAJOR trigger 1, needs a migration design) and **#880's second half** (a new defect, needs its own issue, not a row).
**#895's design question is answered: Option A.** A content rule shapes the sections a page already has; it does not add one. The reading that lets a rule own the page structure changes what an existing vault looks like, so it belongs to #873. Shipped in #958, both strings narrowed in all 14 locales.

**Milestone move (2026-10-26).** `v1.29.0 MINOR`'s open items moved to the new `v1.30.0 MINOR`: #895 #886 #781 #729 #787 #822 #873 #880 #896 #677 #668 #664 #568. The `v1.28.x PATCH` line's five open items moved to the new `v1.29.x PATCH`: #792 #816 #825 #891 #882. A released milestone may not carry unstarted work, and both moves happen before the release so the milestone state matches what the tag contains.

**v1.29.0's composition record is the CHANGELOG's, not this file's.** The read side of the retrieval rewrite (BM25F body scoring #837, two-stage Rocchio #855, Related-page shaping #841, `legacyScorer` #842) and its correctness wave (#879 #887 #889 #893) are recorded there in full.

**v1.26.5 PATCH CANCELLED 2026-08-19** — folded into v1.27.0 MINOR to amortize release-cycle overhead (per user direction).

**v1.27.0 MINOR Phase4 (CLI demote) — MERGED 2026-08-22**: PR #511 (`002da74`, closes #507) migrated `tools/llm-wiki-cli/` → `tools/dev-instrument/`. The instrument is UPSTREAM DEV-ONLY, for engine contributors; the move eliminated 49 of ~52 Bot errors, and the round-2 blocking finding produced the shim-bundle smoke test now in Gate 1. Legacy snapshot: `legacy/cli-v1.26.4-snapshot`. Composition record: [CHANGELOG.md](./CHANGELOG.md).

**v1.27.0 MINOR — SHIPPED 2026-08-27**: 36 merge commits (181 files, +11197/-3158 LOC, 3677 tests). Six named items shipped: Bedrock SSO/IAM (#425, PR #540 — awaits the account holder's real-AWS E2E of three constants), MinerU multi-format (#404), source-page verbatim quotes (#496), Fix Dead Links leave-it (#485), ingest candidate gate (#514), per-step taskPolicies UI (#525/#490).

Also shipped: composite-key LLM probe caches (#551/#552/#553), and a community wave of frontmatter / alias / dedup correctness fixes
(#502/#505/#509/#510/#512/#513/#515/#517/#518/#519/#520/#521/#522/#523/#524/#527/#528/#530/#531/#532/#533/#534/#535/#536/#537/#538).
The #501 npm-side `overrides` pin closed the `npm audit HIGH=1` carry-over from v1.26.x. Plan-aligned slider rule honored: all six original MINOR items shipped, none slid to v1.28.0.

## Process notes

Process standards live in [AGENTS.md §"🛡️ Six-Gate Quality Closure"](./AGENTS.md#-six-gate-quality-closure). Release flow lives in the
[`obsidian-plugin-release` skill](~/.agents/skills/obsidian-plugin-release/SKILL.md) (canonical path; legacy aliases `~/.claude/skills/` and `~/.pi/skills/` still resolve).
ROADMAP does not duplicate process standards or shipped-version details — only the **planning decisions** that have not yet shipped. The historical
`[CLAUDE.md](./CLAUDE.md)` file is now a pointer stub to `AGENTS.md`; all new content goes in `AGENTS.md`.

---

## v1.36.0 MINOR, v1.35.1 PATCH, v1.35.0 MINOR, v1.34.1 PATCH and v1.34.0, v1.33.0, v1.32.0 and v1.31.0 MINOR — shipped, composition records in the CHANGELOG

**v1.36.0 MINOR — Stage B foundations (2027-01-01, 28 merged PRs, 6,738 tests passed / 511 passed of 513 files, `main.js` `2,330,516` B).** Ships source revisions and unreached-page lint (`#220`, PR `#1268`), the expansion mass cap with union tail (`#1255`, PR `#1256`), weighted query terms (`#1246`) and body-scoped RIDF (`#1254`), canonical duplicate survivors and exact name/alias blocking (`#1258`), prompt-cache primitives (`#1236`, `#1257`, `#1260`), one shared term table (`#1264`), selective provider SDK loading and the shared error mapper (`#1265`, `#1269`), prompt fences and citation verification (`#1234`, `#1236`), conversation contradictions kept apart from ingest (`#1267`), scheduler retry/cancel controls (`#1250`), log cap size and trim fixes (`#1270`, PR `#1271`), graph-cache and startup IO fixes (`#1248`, `#1249`), and the Wave 1/2 UX, a11y, i18n, and image-budget work (`#1234`, `#1236`, `#1237`, `#1244`, `#1251`, `#1253`, `#1262`, `#1263`). Remaining Stage B issues moved to `v1.37.0`; `#1242` deferred to `Future work`. Composition: [CHANGELOG §1.36.0](./CHANGELOG.md#1360---2027-01-01).

**v1.35.1 PATCH — Stage A stop-the-bleeding audit fixes and security overrides (PR `#1233`).** Closes `#1221`–`#1226`: `savePersistedState()` + `AutoMaintainManager` listener cleanup and ingest/lint serialization (`#1221`); `AbortSignal` wiring across Lint, Fixers, Query retrieval, and PPR seeding (`#1222`); Lint 0-edge graph, hub/orphan resolution, weak connectivity, and no-op write skip (`#1223`); Stage 1 `nameTierTerms` isolation, `legacyScorer` guard, and CJK boundary/normalization fixes (`#1224`); streaming yield removal, truncation guards, `Cmd/Ctrl` hover preview registration, `_turnObserver` disconnect, and prompt cleanup (`#1225`); 14 Dependabot alerts resolved to 0 via matched `moment` / range-scoped `minimatch` overrides (`#1226`). Composition: [CHANGELOG §1.35.1](./CHANGELOG.md#1351---2026-12-26).

**v1.35.0 MINOR — the multimodal query, scheduling, deferral, AI SDK alignment, and UI/UX P1 cycle.** Dynamic multimodal Query Wiki image attachment with adaptive Auto (`64K` cloud / `8K` local) context budget and EMA usage calibration (`#1172`, PR `#1201`); allowed-hours UTC scheduling gate and dropdown UI (`#295`, PR `#1203`); canonical-note deferral outside `wikiFolder` (`#326`, PR `#1104`); deterministic capped `## Figures` injection (`#1173`, PR `#1199`); one-click drifted-note re-ingest (`#1194`, PR `#1195`); dual-bucket ranked Related cap and per-tier sibling limits (`#729` Phase 2, `#664`, PR `#1210`); AI SDK `7.1.20` alignment, `'interrupted'` semantics, and `−272 KB` bundle tree-shaking (`#891`, PR `#1213`); prompt-injection fences across PDF/extraction/query/stance paths (`#1114`, PRs `#1205`, `#1209`, `#1212`); UI/UX P1 ergonomics, a11y, i18n, and CSS hygiene (`#1159`, PRs `#1190`, `#1192`, `#1196`, `#1197`, `#1200`, `#1206`, `#1207`, `#1211`, `#1214`); layering refactor (`#1132` closed, `#1133` slices); Graph View default force parameters (`#1179`, PR `#1181`); offline EPUB conversion recipe (`#822`, PR `#1204`); and fixes `#1165`–`#1171` + German UI polish (`#1198`). Composition: [CHANGELOG §1.35.0](./CHANGELOG.md#1350---2026-12-26).

**v1.34.1 PATCH — the UI/UX P0 correctness patch (`#1155`–`#1158`, PRs `#1160`–`#1163`).** Report modal left alignment, prose wrapping, batch failure aggregation, diagnostic status-bar filtering, and `Delete empty stubs` confirmation (`#1155`, PR `#1160`); `HistoryModal` progressive pagination, 14-locale contradiction detection, and responsive narrow-viewport modal stacking (`#1156`, PR `#1161`); default-mode token fields, Bedrock hint/region/IAM save-rollback fixes, stale LLM status invalidation, and `mineruApiTokenBuffer` keystroke debouncing (`#1157`, PR `#1162`); and Query Wiki `AbortController` Stop wiring, clickable references/retrieved pages with `HoverParent` preview, sticky scroll, error state styling, and table overflow (`#1158`, PR `#1163`). Composition: [CHANGELOG §1.34.1](./CHANGELOG.md#1341---2026-12-17).

**v1.34.0 — the wiki rebuild, settings, image-recovery, and hardening cycle.** Full wiki rebuild from all sources converting one-source pages cleanly and merging shared ones (`#785`, PR `#1134`); three-tab settings UI with hero card and usage guide (`#668`, PR `#1089`); MinerU extracted image recovery and missing-asset audit (`#1083` stages 0–1, PRs `#1096`, `#1098`, `#1106`); task-scoped `granularityScope` (`#168`, PRs `#1092`, `#1102`); Anthropic `createMessageStream` prompt-cache parity (`#468`, PR `#1147`); lazy-compressed locale packs and `@ai-sdk/gateway` bundle stub (`#1128`, PR `#1140`); gate-zero Related pruning (`#729` Phase 2, PR `#1110`); concept-page merge section schema enforcement (`#1087`, `#1094`, PRs `#1088`, `#1095`); untrusted-text prompt fences (`#1114` phase 1 + Option A, PRs `#1118`, `#1149`); P0 runtime/lifecycle/transport/MinerU hardening (`#1119`–`#1125`, PR `#1135`); and governance/CI hardening (`#1126`–`#1131`, PRs `#1136`–`#1139`). Composition: [CHANGELOG §1.34.0](./CHANGELOG.md#1340---2026-12-16).

**v1.33.0 — the surface cycle.** The wiki opens in the native graph view, filtered to the wiki folder and coloured by tag (#1081); the query panel's send button moved into the field and the plugin gained one radius scale (#1080); the three report modals share one skeleton, and the ingest report was rebuilt on it (#1058 part 1); a source note may opt out of the lemma guarantee with `sourceLemma: false` (#787); the verbatim-evidence budget is 3,000 (#1054); Gemini's catalogue is read from the surface that answers it (#1062); the Copy button speaks the interface language and the README review's translation defects are fixed across six locales (#1066, #1067); and `cross-spawn` is pinned past GHSA-ghv9-86vm-4v8m. Composition: [CHANGELOG §1.33.0](./CHANGELOG.md#1330---2026-12-03).

**v1.32.0 — the relation-quality cycle.** The cross-source projection stopped counting same-note pairs (#1017), a rebuild can project again (#1018), a widely cited target stopped counting as evidence (#1028), the Related list respects a page budget (#664's two halves), the runtime-only settings list stopped reaching disk (#1016), a source page stopped carrying `sources:` (#1038), the hub-density scanner reads the headings this plugin writes (#1034), a moved page leaves a record in the log (#677), and three languages joined the interface, the wiki output and the READMEs (#1048). Composition: [CHANGELOG §1.32.0](./CHANGELOG.md#1320---2026-11-17).

**v1.31.0 — the transport and ceiling cycle: #980, #912, #1007, #930, #932.** The generation ceiling became a resolver rather than a number (#1019), and no model-limit table was shipped — it goes stale, and `contextWindow` is a machine fact the user owns. Composition: [CHANGELOG §1.31.0](./CHANGELOG.md#1310---2026-11-13).

## The design track — one window at a time

**Retitled 2026-12-07.** This section was called `## v1.30.0 MINOR — Design track` and had absorbed four later windows, so its heading named a release that shipped two months ago. The latest shipped window is `v1.36.0`; the `v1.37.0` window is open; the design items that outlive a window are §"Design track — the complementary-memory-model items".

**Opened 2026-09-16 for v1.29.0; extended and renamed 2026-10-26 when v1.29.0 shipped.** Two mandates, per user direction. **Feature work and hardening run in the same window** — v1.28.0 is not a feature-only release. Design detail
for the first item lives in [MEMORY.md Appendix A §"Design record — cross-source relations"](./MEMORY.md#design-record--cross-source-relations-729). This section
carries only the planning decisions.

> **The ROI rule is [MEMORY.md §"Work lists — the ROI rule"](./MEMORY.md#work-lists--the-roi-rule)**. [MEMORY.md Appendix B](./MEMORY.md#appendix--shipped-designs-and-dated-sessions-compressed)
> holds the ROI-ordered tier lists, as history. The queue below is what is maintained now. The tier lists are its ancestor, kept for their reasoning only. This section
> is the newer document.

### Scope groups

| Group | Items | Why this window |
|---|---|---|
| **Cross-source relations** (feature) | **#729** — Related sections are intra-source by construction; reserved budget + co-citation projection + local ranker, with multi-hop query decomposition as companion | MINOR-sized and changes default behaviour, so not PATCH-shaped. **Decided 2026-10-05 (direction A)**: @DocTpoint's objection of 2026-09-18 is accepted — it corrects four of the underlying measurements and names a defect in the mechanism itself. The measurement pass runs first, then M0 in a corrected shape |
| **Write-path hardening** (architecture) | **#603** ✅ closed with **#750** · **#662** ✅ closed with **#757** | Both landed 2026-09-20. The gate is split into `rawWrite` / `pageGuard` / `notify` with a defaultless `WriteIntent`, and the page index is held per file. **This was the gate on #729 Phase 1 and it is open** |
| **Read-path behaviour** (architecture) | **#664** (Related lists grow ~2 entries per source and are never pruned), **#677** (a classification move makes untouched notes read as edited), **#668** (settings tab: three tabs over nine sections that already exist) | Behaviour/UX changes rather than defects |
| **Deferred features** | ~~#701~~ closed (premise does not hold) · ~~#741~~ ✅ shipped in v1.28.0 · ~~PR #728~~ closed with #786 | **All three are closed.** The row is kept as a pointer; the reasons are in MEMORY Appendix A §"Design record — #701's premise does not hold" and CHANGELOG §1.28.0 |
| **Community** | **#608** + PR **#687** ✅ **shipped 2026-09-21** (local Markdown image embeds) · **#752** ✅ closed by #794 (the settings tab also jumped back to the top) | Both landed. #752 was fixed by #794 in the order this row predicted: the scroll first, then #668's restructure |

### ⛔ Open decisions — the queue awaiting the maintainer (2026-10-04)

This is the first section to read after a compact. Each row is a decision, not a task.
The work is done or scoped, and the missing piece is a call. Everything here now sits on
`v1.34.0 MINOR`; nothing here blocks a release.

**Milestone map (updated 2027-01-01).** `v1.35.0`, `v1.35.1`, and `v1.36.0` are closed/shipped. Three active windows remain.

| Milestone | What belongs in it |
|---|---|
| `v1.37.0` | Unfinished Stage B foundational work: `#1227`, `#1230`, `#1231`, `#1232`, `#1241`, `#1255` |
| `Architecture refactor` | Stage C structural track (`#925`, `#1133`; `#1132` closed in `v1.35.0`) |
| `Future work` | Ideas with no committed version — experimental, deferred, or awaiting a design conversation (includes `#1242`, `#358`, `#911`, `#184`, `#873`, and `#729` blind reader-usefulness eval) |

**The per-milestone counts are deliberately not carried here.** This table held them until 2026-10-12, when they were found **wrong across all three rows** — the previous figures read 12 / 16 / 16 and `v1.29.0 MINOR` was five items high, because the move of #729's work into PRs (#781, #819) and the closure of #764 #752 #608 #687 by release had never been subtracted. Re-deriving them fixed that, and then they moved again inside the hour as four PRs and one issue arrived. **A number that changes hourly does not belong in a planning document; it belongs in a command.** Read them with `gh api "/repos/GD4AI/obsidian-llm-wiki/milestones?state=open" --jq '.[] | "\(.title): \(.open_issues)"'`.

The invariant that *is* carried: **nothing is unassigned.** On 2026-10-12 thirteen items had drifted in unassigned while this section claimed all three windows held everything. Checking the invariant is one command too, and it is the check that found the drift.

The rule behind those moves: *a released milestone may not carry unstarted work*. It is why `v1.32.0` was closed on 2026-11-29, the day after it shipped, and it is why the map above names only the windows that still hold work.

| # | What it is | Why it is waiting | Recommendation |
|---|---|---|---|
| **#729** | Cross-source relations — the design record is **proposed**, and @DocTpoint's objection is unresolved | **The ordering itself is contested**: the measured loss is at the reader's *lexical seed stage*, and a denser graph cannot repair a wrong seed. The three directions are set out below | **A — chosen 2026-10-05**; the objection was answered 2026-10-28 and @DocTpoint is reviewing that answer |

**Rows removed from this table, each because it stopped being a decision:** **#785** shipped in `v1.34.0` (`#1134`); **#781** merged with #729 Phase 1's branch; **#787** shipped in v1.33.0 as #1075; **#755** closed (#895 shipped; #896 and #902 track the remainder on their own issues); **#677** shipped in v1.32.0; **#668** shipped as #1089; **#168** as #1092 + #1102. A decision row that outlives its decision is the same failure as a frozen "Next:" list.

**Not waiting on a decision, just unstarted:** **#468** (needs its consumer in the same change), **#358** (three scattered records to consolidate).

**Closed since this queue was written, each by a recorded change:** **#793** on 2026-10-22 (command names in ten locales), **#567** on 2026-11-01 (`customEntityLimit`), **#907**, **#872**; **#914** shipped as #919, **#890** merged as the `ai` 7.0.142 bump.

**#664 waits on #729 Phase 2, and it did not read that way before 2026-11-13.** Its ranked cap and `RELATED_BUDGET`'s `total` column describe one budget from two directions, and this file listed it as *unstarted* while the #664 thread said *after #729's design*. Phase 2 is where a Related list is truncated, so that is where the ordering decision is made. Two halves are separable, and only the second waits: the **union-only write path** (`merge-page.ts:356`, `related-page.ts:177`) prunes nothing today and needs no design, so it goes as its own change; the **ranked cap** needs the slot design. **The union-only half is that change and it shipped 2026-11-14 as #1032** — this paragraph predates it. What is still open is the cap, and the decision of 2026-11-17 names the comparator chain while leaving one term undefined ("co-assistants ascending", once in #729 and once in #664, defined in neither), so the evidence model for ranking an entry a page **already carries** is not yet specified — the chain `coCitationCandidates` computes is the one for a candidate the subject does not link to yet.

**Shipped, and where that record lives:** [CHANGELOG.md](./CHANGELOG.md). A "resolved since this queue was written" list used to sit here. It was removed on 2026-10-12: it had been frozen at 2026-10-03, and a frozen resolve list reads as current state long after it stops being true. The per-version composition record is canonical in CHANGELOG, and a second copy here is a second place to be wrong.

### Post-v1.35.0 comprehensive audit plan (opened 2026-12-26, baseline `dc875933`)

A five-domain audit (architecture, graph algorithms, IR/information theory/Karpathy loop, performance/SDK/bundle, UI/UX/a11y/i18n) identified six root causes across `348` non-test modules (`90,106` LOC, `main.js` `2,507,127` B): disconnected full-vault caches ignoring `metadataCache.resolvedLinks`, persistence/lifecycle/concurrency coupling around `saveSettings()`, progressive signal loss in retrieval/context packing, half-closed Karpathy epistemic loops (invisible contradictions, unstratified conversation file-back, CJK guard failures), heavy SDK/Zod bundle weight (`49.7%` of `main.js`) with minimal Prompt Caching, and destructive bulk UX without preview/selection.

**Stage A — `v1.35.1` PATCH (zero breaking changes, stop-the-bleeding):**

| Slice | Issue | Scope | Priority rationale |
|---|---|---|---|
| **A1** | `#1221` | Split `saveData` from `saveSettings`; unregister `AutoMaintainManager` listeners; clear timers; serialize `processBatch` / `ingestSource` / `lintWiki` | Prevents unbounded listener leaks, prober cache wipes, and concurrent run-state clobbering |
| **A2** | `#1222` | Bind `lintAbortController` to lint phases/retries/`WikiEngine` lint fixers; pass `abortSignal` to `QueryView.buildWikiContext` | Restores user cancel semantics and removes ingest→lint cross-signal abort bug |
| **A3** | `#1223` | Fix Lint 0-edge graph (`.md` path mismatch), `ic:` dedup lookup, orphan case mismatch, `isGraphMature` single-seed BFS, unconditional `vault.process`, and `O(V²)` `pathBySlug` rebuild | Restores production Hub/dedup scanners and halves lint prep IO |
| **A4** | `#1224` | Stop Stage 1 `TermIndexCache` bypass/IDF mismatch, honor `legacyScorer` consistently, fix CJK handling in contradiction gates / provenance / section extraction, preserve Unicode in dedup | Removes 2–3× full-body re-tokenization per query and fixes non-ASCII quality gates |
| **A5** | `#1225` | Remove per-chunk `setTimeout(0)` streaming clamp, handle `'interrupted'` in `source-analyzer` and writer `captureFinish()`, register `registerHoverLinkSource`, disconnect `_turnObserver`, fix `prompts/generation.ts` contradictions & `"BERT"` alias example | Uncaps streaming throughput, prevents truncated writes, fixes native hover preview & leak |
| **A6** | `#1226` | Resolve 14 Dependabot alerts (`minimatch`, `fast-uri`, `moment`) across both `package.json` and `pnpm-workspace.yaml` overrides + lockfiles | Clears all medium/low lockfile security advisories |

**Stage B — `v1.36.0` MINOR (foundations, IR/graph, economics, UX):**

| Slice | Issue | Scope | Key trade-off / dependency |
|---|---|---|---|
| **B1** | `#1227` | Unified incremental `VaultGraphAndTermStore` backed by `metadataCache.resolvedLinks`, shared `PageTerms` table, batched startup/index IO, `mtime` cache invalidation, `log.md` cap | Keep pure `edgesForPage` fallback for headless tests/CLI |
| **B2** | `#1228` | End-to-end `WeightedTerm[]`, single-saturation BM25F + `b`, weighted bidirectional ACL Forward Push PPR + bridge boost, Resource Allocation, MinHash LSH dedup, Union-Find merge clustering | Run before `#729` 20-question blind eval so measurements reflect a clean baseline |
| **B3** | `#1229` | Rank 21–40 `pageSummaryHint`, budget history/instructions, IDF-ranked `extractMatchedParagraphs` + `## Mentions in Source` slot, unbiased p50 baseline for image EMA, client-side `1568px` image downscaling | Canvas resize falls back gracefully in headless tests |
| **B4** | `#1230` | Surface `contradicted_by` in Query, stratify conversation file-back (`origin: synthesis`, block `pureLLM`), verify `citeAnswer()` targets, close remaining `#1212` prompt-fence gaps & attribute-tag neutralization | Adds ~30–50 tokens/call for fences; blocks Model Collapse & stored injection |
| **B5** | `#1231` | Prompt Caching on multi-turn Query & batch writes, batched `complementary-appends`, lazy per-provider SDK eval, stub `zod/v4/locales/*` (`-206 KB`), strip `styles.css` comments (`-23.7 KB`), prune 97 dead i18n keys, linear `repetition-loop` detector | Cache writes carry 1.25× cost on Anthropic; gate on prefix ≥ 1024 tokens |
| **B6** | `#1232` | Selectable preview/confirm for `Merge Duplicates`, `Fix All`, and drifted-note re-ingest (`#1194`); surface `#1172` attached images/tokens/truncation; off-peak status bar click & discoverability (`#295`); Settings double-gate cleanup; WCAG/mobile fixes; 11 hardcoded EN sites | Adds 1 confirmation step to irreversible bulk mutations |

**Stage C — `v1.37.0+` / `v2.0.0` MAJOR (tracked by existing issues):**
- `#1133` / `#925`: decompose remaining god-files (`wiki-engine`, `QueryView`, `source-analyzer`, `openai-compat-sdk-client`, `auto-maintain`), resolve 10 `coreObsidian` entries, move DOM renderers out of `src/wiki/`, remove `main.ts` prototype mixins, expand `arch-check.mjs` guards.
- `#911` (`v1.37.0`): 2 read-only query tools × ≤3 iterations (builds on B2 clean retrieval baseline).
- `#184` (`v1.37.0`): Obsidian Bases / Leiden community-sharded index to prevent monolithic `index.md` growth.
- `v2.0.0` MAJOR migration window: bundle MAJOR Trigger 1/4 items (`#873` custom taxonomy, `#112` event type, `#142` multi-wiki, `#358`/`#220` full consolidation kernel, retirement of the 4 long-deferred experimental flags incl. `legacyScorer`) with one vault migrator.

### The v1.35.0 window — shipped 2026-12-26 (milestone closed)

v1.34.0 closed all 18 issues in the `v1.34.0` milestone, shipping `#785`, `#668`, `#168`, `#1083` stages 0–1, `#1058`, `#468`, `#1114` Option A, `#1119`–`#1131`, and `#729` Phase 2's gate-zero prune. The table below tracks the open items moved into or opened under `v1.35.0` alongside `Architecture refactor`.

| # | Item | State |
|---|---|---|
| **1** | **#1083 stage 2** — MinerU's images, the native-PDF question | **Closed out / no open issue.** Stage 0 (`#1096`) and stage 1 (`#1098`) shipped in `v1.34.0`. The native PDF path returns Markdown only (`[figure: ...]`), with no rasteriser dependency added (documented in `docs/PDF-OCR-GUIDE.md`) |
| **2** | **#326 Track B** — deferring to notes outside `wikiFolder` | **Merged on `main` (PR `#1104`).** Track A (custom frontmatter survives a re-touch) shipped in v1.25.10. Track B writes no stub and leaves user notes untouched: links point directly to the user's note inside nominated `canonicalEntityFolders` (empty setting leaves default behavior unchanged) |
| **3** | **#785** — re-run every source | **Shipped in `v1.34.0` (`#1134`).** Follow-up fix `#1167` (only rebuilds single-source pages alone) is merged on `main` for `v1.35.0` (unreleased) |
| **4** | **#729 Phase 2** — the ranked cap that truncates a Related list | Mechanism decided 2026-11-17 (gate-zero prune + co-citation comparator). The completion condition is a 15/20 sign test at p = 0.041, not a code change. **The premise is now measured on two vaults** (PR #1108): the Related graph is 97.7 % / 97.1 % same-note, against the 95 % @DocTpoint recorded on a third vault, and only 30 of 163 / 165 of 811 pages have any cross-note neighbour. The whole-vault link graph reads 77 % same-note — a different graph (provenance edges are same-note by construction), so the Related share is the number that counts |
| **5** | **#664** — the migration half | Two-track decided 2026-11-17: new writes capped, legacy pages pruned only through a lint action with preview and confirm (#1038 precedent). Waits on row 4's ordering, because "which entries rank lowest" is that decision. **The union-only half shipped 2026-11-14 as #1032**, the projection reserve as #1039, and the measurement script fix merged in `#1202` |
| **6** | **#891** — align the four AI SDK packages | Design and `'interrupted'` semantics decided 2026-12-23 (`ai@7.1.18` alignment). Implementation waits until `#1201` merges (`#1199` merged) |
| **7** | **#822** — EPUB format support | **Closed (merged in `#1204`).** Parser declined; offline Pandoc / Calibre conversion recipe added to `docs/PDF-OCR-GUIDE.md` and `docs/PDF-OCR-GUIDE_CN.md` |

**Moved out of `v1.35.0` on 2026-12-24:** `#358` returned to `Future work` until Option D's pre-registered authority-weighting measurement runs.

**Rows that left this window on 2026-12-07, each because it shipped:** #668 as #1089, #1058 D2-8 as #1091, #1058 item 9 as #1097, #168 as #1092 + #1102, #1083 stage 0 as #1096.

**What still blocks the remaining rows:** Rows 4 and 5 wait on the usefulness evaluation / ordering decision; row 6 waits on `#1201` merging. Rows 1, 2, 3, and 7 are closed or merged on `main`.

**Closed on the way (v1.32.0):** #1034 (the density scanner read headings no page carries — an 8-minor-old silent section), #1025 (sections measured, neither implies the other), #91 (nested tags delivered by #569/#673, confirmed against `domain-axis.ts:147`), #822 (**declined as a parser**: `constants.ts:35`/`:43` fix the accepted formats and `pdf-converter.ts:155` sends the file as `mediaType: 'application/pdf'`; nothing here parses PDF, so an EPUB has no media type to ride, and the boundary is a conversion recipe in the docs).

**Not work, so a review does not re-open it.** `arch-check` does not scan `require()` — `src/` holds three, all Node built-ins reached through `createRequire`, so the gap is theoretical and closing it costs more than the risk. **#880's second half** (clamping `max_tokens` to the remaining window, and calibrating the estimate from `usage`) is a new defect and needs its own issue, not a row.

**Blocked:** #873 fires MAJOR trigger 1 and needs a migration design. The refactor track's status lives in #925.

### The lint-fix correctness family (2026-10-12) — shipped 2026-10-22

Six reports from @konstantinopolka against 1.28.0 on ~1,000-page vaults, plus #676. All shipped as PR **#864** (nine commits,
4839 tests): #826, #824 and #827 closed, #825's stale half fixed. History lives in `CHANGELOG.md`; what follows is what is left.

| Left | What | Where it belongs |
|---|---|---|
| `deleteFile`'s return type | `void` where `boolean` would let the caller know the page went | its own change — every caller and every mock follows it |
| The `merged` count | it still increments for a pair whose source was kept, and it reaches the user through `t.lintMergeComplete`, so the count can exceed the pages actually merged | **#835**, with #825's frontmatter clause — correcting it needs a structured outcome from `mergeDuplicatePages` rather than a match on the message text, and the match on the message text is the fragile coupling this whole family is about |
| #827's declined clause | a name appearing only inside a quote is not treated as fiction, because `"[[X]]"` is a real link in Obsidian | on the record, not on the roadmap |

Four lessons outlived the family: **seq 3 named a fix that was rejected, and the real defect sat one layer below the fixer**; **seq 1
needed identity, not string equality**; **the log could say `merged` with the source still on disk**; **two test doubles forgave what
production does not, which is why both defects stayed hidden**. Idempotency is the fifth, and it is a rule: keeping a source must not rewrite it.
**What is still open, in the order it should be taken.** Three of the four rows now meet the issue's own acceptance criteria and say `Closes`; #824's target is rebuilt from the orphan's own path rather than skipped, #827's stub pages no longer return as findings, and #826 compares identity. **#827 has one clause declined on the record** — a name appearing only inside a quote is not treated as fiction, because `"[[X]]"` is a real link in Obsidian. #825 stays `Refs`, because its frontmatter clause reopens #386. Left: `deleteFile`'s return type (`boolean` rather than `void`), and the `merged` count that still increments for a kept-source pair — the latter stays filed under `#835`, per the residual note above, because it needs a structured outcome rather than a match on the message text.

The **idempotency** requirement is worth naming separately because it is not a detail of #825: keeping a source makes the merge re-entrant, so the fallback append had to become a containment check on `## From <title>` in the same change. A fix that keeps a page and then re-merges it on every run trades one silent deletion for slow unbounded growth — both failures of the same kind.

**The dependency decisions in the same window.** Three, and each now has an outcome.

`@typescript-eslint`: PR **#821** took only the parser to 8.71.1 — dependabot's normal one-dependency shape — which left the parser and the plugin, both direct devDependencies, from different versions. **Resolved by #834**, which moves the pair together. Measured while doing it: **the pair bump does not remove the second copy of `@typescript-eslint/types`**, because `eslint-plugin-obsidianmd@0.4.2` pins its own `typescript-eslint` chain at 8.59.1 and the meta-package pins its sub-packages exactly. `pnpm dedupe` does not collapse them and was reverted: it converged nothing on that set while moving `picomatch`, `fdir`, `tinyglobby` and `ignore`. Collapsing the two belongs to the release-time Bot-alignment step, which already raises `eslint-plugin-obsidianmd` to its latest for this reason.

`ai` (**#831**) and `@ai-sdk/openai` (**#830**): both production dependencies, both **held**, and they must be taken together. **#828 exists because of `ai@7.0.x`'s types** — `finalStep` is present at runtime and absent from the declared type, which is why `origin/main` stopped compiling at `f41a39d0` and twelve call sites failed at once. An `ai` patch bump inside the same minor can move that type, so the pair needs `tsc --noEmit` and Gate 1 re-run after it lands, plus a wire-shape check on the OpenAI request body. Merging either one first would leave #828's fix unverified against the version actually installed.

**#816** claims dependabot now ignores TypeScript 6.x, and `.github/dependabot.yml` carries no such entry — confirm or add it, or the bot reopens the same PR.

### The refactor track — status lives in the issues, not here

Plan, re-measured baseline, frozen area and stop conditions are in **#925**; one issue per layer, and each
carries its own current state. This section restated that state until 2026-11-10, by which time three of its
claims were wrong — #929 and #931 had merged, and an item it listed as outstanding had been deleted.

The rule is worth keeping because it decides order rather than status: **a subtraction without the golden
net is a deletion verified by reading**, which is why #926 came first. **A move needs the same net.** #979
moved about 430 lines of lint fix callbacks and cited the net as its guard; the net does not reach them,
three mutations passed the full suite, and PR #981 adds the coverage and re-runs all six. The ratchet in
`eslint.config.mjs` is the enforcement, not the line count: every cut lowers its own ceiling in the same
commit.

Still unstarted, carried over from the superseded 2026-10-16 order: the real-question benchmark (20
hand-labelled answer pages in a synthetic fixture that runs by default — the largest evidence gap) and the
E1 escalation gate.

**#781 is held, not rejected**, and the three debts its `CHANGES_REQUESTED` named are fixed: the tie-break is rarity-weighted,
the strength floor is two shared targets, the hub problem shrinks twice. On two real vaults the "A" share went from 9.1 %
against a 17.1 % pull to 6.9 % against 5.1 % (test8) and 6.1 % against 6.2 % (test10); the floor withholds 49.5 % and 59.5 %
of candidate pairs. It merges when #729's measurement lands, which has still never run. Prerequisites in (**#878**).

- **`hub-link-distinctiveness.ts` — live.** The lint scan runs it, and its PPR reached `Math.random` through `options.pprOptions ?? {}`. The distinctiveness is what the recommendation to strip a link is built from, so the number moved on every run.
- **`hub-detection.ts` — guarded but unreachable in production.** `detectHubs` runs PPR only when `options.pprSeed` is set, and both production callers (`scanHubLinkDensity` and, since #955, `scanCrystallizedHubs`) pass `minInDegree` and no seed — so the hub's `pprScore` is never computed in production and that `Math.random` path was never taken. The guard is still right for the function's other callers; it is not a live defect.
- **`ppr-cascade.ts` (`lexMatch`) — live.** The order decides the seed list (`lex.slice(0, 3)`), the score (`lexScoreOf` reads the position) and the rank (`mergeWithPPR` sets `rank: i + 1`).
- **`index-search.ts` (`localKeywordMatch`) — guarded, and it changes no production behaviour.** Its only caller, `selectCandidateWindow`, turns the result into a `Map` from path to score, so the order is dropped; it then sorts by its own combined score with ties in the caller's pool order, and **that pool order is a documented contract** (ctime-ascending, for the dedup prompt's KV-prefix cache — a path-ascending change was tried and reverted on 2026-10-07). The function is now deterministic on its own; the window's order is not, and deliberately so.

**The remaining objection to #781 is not unexplained — the mechanism is on #781's branch, not on `main`, so a search in `main` finds nothing.** `coCitationCandidates` (`src/core/co-citation.ts`) ranks by the raw count of shared targets and breaks ties by path, and on @DocTpoint's rebuild 80 % of the cuts fall inside a tie — so the path's alphabet decides the cut. That is the "A" skew (9.1 % of pages, 17.1 % of chosen entries). The roadmap said "no mechanism in the tree accounts for it", which was true of `main` and false of the branch; it now names the code.

**And a path tie-break makes an order deterministic, not neutral.** Wherever a tie survives the breadth check, the alphabet decides. For `lexMatch`, with its small integer scores, how often that happens has not been measured.

### #729 — the three directions

**STATUS 2026-10-14: the read-side track is MERGED.** Four PRs went in over one day: #837 (read-side core + tools), #841 (write-side shaping + hub-link distinctiveness), #842 (the `legacyScorer` switch in 11 locales), #840 (the docs). #843 and #844 followed with a term-index cache and its staleness fix. Gate 1 across the merge: 4709 tests / 334 files. The strict layer — pairs sharing under a third of their terms, different sources, truth edge removed — now reads 0.45-0.48 at r@10 on test8 and 0.32-0.36 on test10, up from 0.000 for a lexical channel without the body. self recall@10 is 1.000 in every arm on both vaults.

**What remains open below is the write-side track** — the part where signals get created rather than consumed. The read side can only use what the corpus carries; where two pages share no link and no wording, it has nothing to work with. That is a write-side problem and it is unchanged by the merge.

**Chosen 2026-10-05: A.** M0 proceeds, with one measurement in front of it. #781 stays held until that measurement lands. B and C stay in the table, because their cost is
the reason A was chosen. A later pass that reverses this writes the reason on the issue. It must not quietly re-plan.
**What A commits to measuring.** The prior-driven path is **already running and unmeasured**. `related-shaping.ts:140-141` pushes the extractor's out-of-scope names into
`unanswered`, and then writes them. So they land as dead links. In the control run **79 % of unresolved Related targets had never been a candidate**. That is the number
this pass exists to explain. The run has to separate two classes. One is out-of-scope-and-absent, the extractor's prior. The other is out-of-scope-but-present, where
candidate generation missed a name that is in the text. Only the second points at the reader's lexical seed stage. The Arm-C loss of 3 of 5 questions was measured
there. @DocTpoint's four conditions decide whether the result may be trusted. If any is unmet, the run repeats rather than gets interpreted.
**M0 is built after that run** — and not in the shape #781 carries today. The dissent's second finding is a defect in the mechanism as written, and the defect is worse than
stated: `ppr-cascade.ts:146`, `:348` and `:581` each sort by score alone, so **there is no tie-break, and the cut falls back to the caller's array order**. A whole Chinese
clause becomes one token (`ppr-cascade.ts:235`, the whitespace-split branch), every non-matching page scores zero, and the top-k cut then lands inside a tied group ordered by
that pool. 80 % of the top-3 cuts fall inside such a group. The "A" concentration is the same defect seen from the other side: `coCitationCandidates`
(`src/core/co-citation.ts`) breaks the tie by path, so a cut inside a tie is decided by the alphabet. That is 9.1 % of pages against 17.1 % of chosen entries. That is a change to make on #781. It is also why A reads "measure, then M0" rather than "merge M0 now".

**A second defect makes the run unreadable until it is fixed.** `monte-carlo-ppr.ts:53` defaults `rng` to `Math.random`, over `DEFAULT_NUM_WALKS = 3000`, so the graph arm is
an estimate rather than a function: a rerun moves the numbers. Five runs per arm cannot separate two arms under that variance. Seeding the rng from the query hash is a
prerequisite, not a refinement.

**What the pass runs.** Two prerequisite fixes go into #781 first, each with a test that fails without it: a seeded rng, and a tie-break that is not the caller's pool order —
neutral and reproducible (path-lexicographic) for the measurement, because a recency-biased product policy is a separate decision and must not be smuggled in as a measurement
choice. Then five arms, all with the same model, the same character budget, thinking off, truth from the notes, and a blind rater:

| Arm | Retrieval over | What it isolates |
|---|---|---|
| **A** | raw notes, embedding index | the baseline |
| **B** | wiki pages, same index | notes against wiki |
| **C** | the plugin's query path, today | the measured 3-of-5 loss |
| **C′** | C plus the two fixes | the fixes, apart from the budget |
| **E** | C′ plus a reserved cross-source budget, applied by hand | the proposal itself |

**The decision rule is pre-registered here, before any number exists, and it is @DocTpoint's form with his four clauses.**
It is a rule and not a preference: the run cannot be read afterwards in whichever direction it lands.

| # | Criterion | Pass |
|---|---|---|
| 1 | Recall@K, **paired**, E against C′ | E higher on ≥ 15 of 20, **ties counted as not higher** |
| 2 | Blind preference, E against C′ | E chosen on ≥ 15 of 20 |
| 3 | Cross-source share of the loaded pages, median | E ≥ 3× C′ **and ≥ 1 cross-source page per answer** |

**15, not 13.** 13 of 20 gives p = 0.263 two-sided, so it decides nothing; the smallest count under 0.05 is 15 (0.041),
and 16 gives 0.012. Recomputed here rather than taken on trust.
**Criterion 3 needs the floor** because `3 × 0 = 0`, and **criterion 1 needs the tie rule** because Recall@K with the same K on the
same question often ties: "higher" silently means "higher or equal" unless it is said. Ties count as not higher.
**Rejection is criterion 3 failing**, even when 1 and 2 pass: if C′ already reaches E's cross-source share the reserved budget added
nothing. **The rater is named here too**: a model that wrote neither answer, fixed name and prompt recorded with this table, forced
choice, arms labelled `X`/`Y` in random order, no retrieval label and no citation list.
`n >= 20` multi-source questions, with a CJK subset, because the tokenizer defect is worst in Chinese but is not Chinese-only.
The dissent's four conditions for trusting the run apply unchanged.

**The work splits in two.** The automatable half is a synthetic corpus with known ground truth — N sources against M entities, cross-source links placed by hand — run through
the pipeline deterministically, reporting recall@K and the cross-source share per arm. It is reproducible and needs nobody. The half that decides is the real vault against a
real provider at `n >= 20`, blind-rated, and it needs the maintainer and @DocTpoint.

**A third finding, outside this pass.** For a Chinese query the lexical stage is nearly all-or-nothing, because one clause is one token. It affects every query path, not only
M0, so it belongs in its own issue rather than in the shape of this one.

The decision queue used to say "Three options in MEMORY §'Seed stage'". **That section does not exist**, and no other file held the three options. The row named three and
wrote down one. They are set out here, on the axis of what each one commits to.

| | What it commits to | What it costs |
|---|---|---|
| **A** | **M0, with one measurement in front of it.** Measure where the extractor's out-of-scope names come from, then build the co-citation projection as planned | #729 waits for the measurement pass. If the measurement shows the loss is at the seed stage, M0 is built anyway and may not fix the loss that was reported |
| **B** | **The reader, before any graph work.** Fix how a query picks the pages it starts from, and leave the graph as it is | The premise that opened #729 — 95 % of edges intra-source — stays unfixed for another window. #781 is closed or stays held with no date. The reader work has no design record yet |
| **C** | **Nothing until the measurement lands.** Run it with no commitment to either order, and set the next step from the result | One window ships nothing for #729, because the measurement is the deliverable. It may show both are needed, which is the outcome that costs the most calendar time |

**Why A is the recommendation.** The measurement is cheap: one instrumented run, no product code. B and C each risk a window on a design whose ordering is still disputed.
A spends the same measurement and keeps the plan. Its known weakness is that it can end with M0 built and the reported loss unfixed. That is a real cost, and the reason the
measurement comes first.

@DocTpoint's four conditions for trusting that measurement are on #729 (comment of 2026-09-24):

- it must run on the default regime rather than his local cap,
- it must cover resolved entries as well as dead ones,
- it must carry a positive control that can find a name known to be absent, and
- it must sample by hand the class it attributes to the extractor's prior.

### Query-side track — closed 2026-10-22, and what it decided

The whole track stays inside the corpus: no embedding, no external knowledge, no model call on the
retrieval path. Four levers were measured, three of them are on `main`:

| Lever | Gain | Cost | Status |
|---|---|---|---|
| Body text in the scoring | 29–90× r@20 | one index build | `main` |
| `text` not length-normalised | +0.04 / +0.08 r@10 | zero | `main` |
| Conversation in the retrieval query | 16–33× r@10 on follow-ups | zero | **shipped in #855** |
| Two-stage Rocchio expansion | +0.04 / +0.05 r@10 | two lexical passes | **shipped in #855** |

**The history stays in the retrieval query, and the weighted form is the right one — measured, not
argued.** On the 2,141-page production vault through `planRetrieval` + `selectPprSeeds`:

| family | arm | MRR | r@10 | not in list |
|---|---|---|---|---|
| topic-switch (n=30) | none | **0.615** | **1.000** | 0 |
| | concat | 0.205 | 0.367 | 13 |
| | weighted | 0.550 | 0.967 | 1 |
| follow-up (n=6, hand-written) | none | 0.121 | 0.333 | 3 |
| | concat | **0.650** | **0.833** | 0 |
| | weighted | 0.248 | 0.667 | 0 |
| follow-up (n=30, derived) | none | 0.000 | **0.000** | 30 |
| | concat | **0.622** | **1.000** | 0 |
| | weighted | 0.599 | **1.000** | 0 |

**Without the history the derived follow-up family is not worse, it is unanswerable** — r@10 0.000, the
expected page absent in all 30 cases. The history costs 0.065 MRR on topic-switch and one case in 30
falling out of the top 10: **3.3 % of the topic-switch r@10 against 33–100 % of the follow-up r@10.**
The weighted form beats the concatenated one on break-even mix (34 % / 10 % follow-ups against 44 % / 45 %).

**The baseline is `none`, not `concat`.** On `main` the retrieval query is the question alone, so `none`
is the arm that stands for what ships. Against `concat` the weighted arm looks like a win; against `none`
it costs 0.065 MRR on topic-switch. A number without a stated baseline is not a measurement.

**The coverage gate was designed, measured and refuted.** The idea was to gate the history on the
question's own name-tier coverage: enough coverage, history out. The statistic does **not** separate the
families — the six hand-written follow-ups score 1.000, 0.000, 1.000, 1.000, 0.730, 0.482, median 1.000
— because it measures the question's *aspect* word, not whether the question names its topic. A gate on
it would exclude the history for exactly the cases that need it.

**A flattened parameter arrives by a route nobody can attribute.** I had written on the PR that the
weight "has no effect on the ranking at all". The harness says otherwise: `twoStageExpand` flattens
`WeightedTerm[]` to strings, both ends delete repetition, so the weight cannot reach the ranking *as a
weight* — but it still changes which terms the expansion adds, and those reach it. **The claim that was
false was the attribution, not the magnitude.** The tell was a comment: *"The WEIGHTS score; they do not
travel"* beside the parameter that was supposed to carry them. When a comment explains why a value cannot
travel, that is a design decision that was never made — read it as a question.

**The weight barely matters, and 0.3 is inside the flat part.** The sweep (0.1 through 0.5, same harness)
puts 0.1–0.3 on a plateau and degrades the topic-switch case from 0.4 upward, so the shipped value is not a
tuned one.

**`tools/dev-instrument/run-conversation-eval.mjs` is the reusable part and it landed first.** It runs
three arms through the production pipeline, derives topic-switch and derived follow-up cases from the
vault's own pages, and keeps the hand-written follow-ups in `conversation-cases.json` because anaphora is
not derivable from a link graph. Two caveats it carries: the topic-switch question is the page's own title,
a controlled displacement rather than a natural utterance; and the derived follow-up is a bare anaphora
with no aspect word, so it is a lower bound on the realistic shape.

**Still open on this track, and why each is not a task.** The 16–33× r@10 claim in older notes is about
the **expansion's** effect on synthetic corpora, not the **history's** on the production vault — different
intervention, never reconciled, so quote it as a claim about the expansion. `maxFuse` of lexical and PPR
scores measures worse than PPR alone on both vaults (0.850 vs 0.923 test8, 0.826 vs 0.926 test10), but the
eval set builds its questions from `a → b` links and PPR walks those links, so the number needs
`--exclude-asker` before it means anything (#854). Answers' inline citations reading too loud was #756 and
shipped in #857 together with the composer growth, clickable bibliography, the "clear history" record
reset, and the retrieval label naming the pipeline that actually ran.

### Still open

- #855 awaits a second review from @DocTpoint. The six fixes from the independent review are on the branch at `e3dc1c38`.
- Five PRs to triage: #836, #831, #830, #781, #755.
- `wiki/` vault PPR times out on 2,145 pages.
- The E1 trigger gate fires 0% of the time in production (`coverage < 0.5` never holds).
- The write-side re-plan after @DocTpoint's seven points.

### Backlog carried out of those cycles — six items still open

The 2026-09-12 ROI board and the wider priority table that used to sit here are gone. 18 of their rows shipped, and the rest are enumerated below. **Every other
open item is tracked by its GitHub milestone**, which is the authority. This table exists only for the rows whose *next action* is not obvious from the issue itself.

| # | What | Next action |
|---|---|---|
| **#568** | Domain-axis write side follow-ups (post-#569-merge) | File follow-up issues as they surface; the merged base is the reference |
| **#567** | `customEntityLimit` / `customConceptLimit` ceiling-vs-denominator coupling lowers yield as the limit rises | Needs a contract decision (ceiling-only + its own stop signal sibling to `checkEmptyBatch`), then a PR |
| **#604** | Contradiction resolution loop is dead — nothing sets `review_ok` | Design call: remove the dead branch, keep the review field on record |
| **#542** | `isSourceBorneLoop` suppresses the halve-retry on common-word degenerate input | Small fix, self-owned |
| **#407 Stage 2** | 7 silent-failure sites in `conversation-ingest.ts` and neighbours | Split into ~3 PRs, one per blast radius |
| **#528** | Type-repair fan-out — bound concurrency to 2–4 chunks | Review-thread follow-up; defer to mid-cycle |
| **#539 follow-ups** | codex-client `outputModeOverride` honouring, exhaustion-arm test, hardcoded-EN placeholder i18n | Six filed items from the PR #539 simplify pass |

**One sequencing constraint worth stating once:** #653 and #676 both edit `fix-dead-link.ts`, and #592's fix was already reviewed on #653. Landing them in one pass avoids
editing the same function twice and re-reviewing the alias logic. (#653 and #592 have since shipped; #676 has not.)

### Review-thread debts carried into v1.27.x PATCH

- **#528** type-repair fan-out (concurrent → 2-4 chunks)
- **#521** zh/ja candidate-gate measurement on a Chinese vault (DocTpoint → maintainer follow-up)
- Alias-floor unification (#537×#532) — **DONE via PR #559**, but `filterRedundantAliases` cross-page gate still needs the wiring follow-up tracked separately
- codex-client `outputModeOverride` honoring + exhaustion arm + i18n placeholders (from PR #525 / #539 review)

### Research bookmarks (NOT in PATCH cycle)

- **#479** Coverage measurement denominator — "no edge" readability (DocTpoint, 2026-08-18). 30.1% omission rate measured.
  On `Future work` milestone 2026-08-28. Reopen when LLM-side probe ready.
- **#480** "PPR ≈ kNN" is a property of co-occurrence edges. It depends on typed relations #285 emitting before a re-test is meaningful. On `Future work` milestone 2026-08-28.

### Carried out of the v1.27.x PATCH ROI board — one item still open

The 2026-09-12 ROI board sat here with three tiers and ten rows. **Nine of them shipped.** Tier 1: #673, #684, #681, #653, #656. Tier 2: #688, #678, #665, and #657, whose residency question lives in the research track below.
Its tier 3 was a milestone reconciliation that the 2026-10-04 milestone move resolved. Only one row survives:

- **#676** — Fix Dead Links can resolve a dead link to the page it lives on. That turns a known gap into a false "resolved" (24 pages / 27 list items measured). Needs a minimal
  reproduction first. **It shares `fix-dead-link.ts` with #653**, which has since shipped. So the conflict that made them a pair is gone. It is now a standalone fix.

---

### Other follow-ups

- **#872 — CLOSED; the design decision survives, and one branch does not.** The auto-maintain watcher now takes the exclusion predicate PR #865 introduced. The decision worth keeping: **the related-shaping note-title count (`wiki-engine.ts:1279`) must not take that predicate** — it answers "which note names already exist?", and a file excluded from ingestion is still a note, so a link to it is still true. Existence and ingest intent are two functions (`isInSourceScope`, `isIngestableSource`), and the predicate is required rather than optional so a call site cannot forget it. **What closed without a net:** `makeUserIgnorePredicate` (`user-ignore.ts:42`) returns `() => false` when the cache exposes no `isUserIgnored`, with no warning and no test. The branch where the predicate *throws* has both (`user-ignore.test.ts:53`), and its fail-open is deliberate. Queue item 3.
- **#876 — the log header's command hint is never refreshed.** `migrateLogHeader` returns early once the marker is present, so every existing vault's `log.md` keeps the old, wrong hint — the drifted string, and for a vault whose interface language and wiki language differ, a name the palette does not carry. The fix in PR #866 reaches headers written from now on. The open design question is how to refresh an existing one: the header's language is not recoverable from its content without guessing, so the surgical option is to replace only the quoted name inside the first bullet, leaving the title, the subtitle, the second bullet and the quote characters untouched.
- **#407 Stages 2** — `conversation-ingest.ts:337` and remaining 7 silent-failure sites, one PR per blast radius.
- **#438 Finding 2** — `extractPassthroughLines` whole-class passthrough (separate commit on `fix/438-frontmatter-...`, filed as new issue to track).
- **#449 Direction 2** — cross-run caching (v1.26.4 PATCH shipped Direction 1 + #452; cross-run is #449 D2).
- **PR #404 follow-up backlog (post-MinerU-merge)** — items deferred from the v1.27.0 MINOR follow-up, per simplify + code-review. They ship in a later PATCH/MINOR.
  - **Native backend image / Office input** — the native conversion branch is PDF-only by design, because of the provider PDF input surface. Images and Office files under
    native are rejected as `incompatible-type`, so multi-format routing is MinerU-only. Extending native means new provider-path work: image parts per provider, plus
    capability detection. MinerU covers those formats meanwhile, so switch backend.
  - **`PdfConversionContext` → `MarkdownConversionContext` rename** — the interface still predates the multi-format wiring. The `pdfFile` field name is misleading now,
    because MinerU accepts images and Office files.
  - **Settings migrations registry** — `src/core/settings-migrations.ts` is at its inline-if-block ceiling (5 migrations, each adds a gate field + scaffolding). A
    `MIGRATIONS: Migration[]` registry would replace linear append with array-iteration. Pair it with two-phase post-IO hooks.
  - **Move MinerU SecretStorage migration into `settings-migrations.ts`** — currently inline in `src/main.ts:216-231`, the only migration bypassing the established
    two-phase pattern. It should mirror v1.25.3's pure-stash + `commitSettingsMigration*` orchestration.
  - **PDF branch abortController lifecycle duplication** — `src/wiki/wiki-engine.ts:900-911` has a try/catch/finally for the conversion branch. That duplicates cleanup the
    main `ingestSource` finally already does. Hoist AbortError handling into the outer try/catch, so one finally owns lifecycle.
  - **`validateRemoteUrl` dedupe** — `src/core/mineru-converter.ts:99-109` reinvents `isLocalBaseURL`'s local-host detection (security-sensitive classifier duplicated).
    Extract a shared `isLocalHost(hostname)` helper. Both callers consume it.
  - **Test infrastructure consolidation** — `src/__tests__/core/mineru-converter.test.ts` re-mocks `SubtleCrypto`, but the `__support__/setup.ts` already provides a
    deterministic `crypto.subtle` global. The `pdf-converter.test.ts` `context()` helper duplicates `mineru-converter.test.ts`'s. `SettingMock`/`ControlMock` is
    re-declared in `settings-mineru-section.test.ts` and `settings-codex-sections.test.ts`. Consolidate into shared harnesses.
  - **Test the MinerU multi-format routing on real file extensions** — current unit tests use PNG/DOCX `TFile` mocks. Add an integration test (or manual E2E) for the Office
    + image types.
  - **i18n key rename for completion Notice** — `markdownConversionComplete` / `markdownConversionCompleteSaved` are now backend-agnostic. Re-key and re-translate if naming
    alignment with future HTML ingest surfaces warrants it.

---

## Design track — the complementary-memory-model items (#358 / #330)

These were listed under a `v1.27.0 MINOR — Design track` heading, which was wrong. They are not that release's work and never were. They are the **unbuilt half of the
complementary memory model** (MEMORY §"Complementary memory model"). Each is a design decision rather than a task. The ingest path, the query path and the write-path
contract are on `main`. What follows is what the model still needs in order to be whole.

| Item | Issue | What it needs |
|---|---|---|
| **Identity ambiguity record** | #358 item 4 / #330 §7 | The core invariant: record when a name could mean two things, rather than silently picking one |
| **Preview-Confirm gate** | #358 item 6 / #330 §2 | UX cost evaluation is still pending discussion — the gate is named as the smallest kernel of the Karpathy cycle |
| **Stable mutation interface** | #358 item 7 / #330 §8 | Prerequisite for the external CLI sibling project |
| **Per-type registration via Settings** | #358 item 1 / #328 Phase 2 | Strongly coupled to cross-type dedup |
| **User-defined types** (events / risks / issues) | #873, joint with #491 / #330 / #358 | Adds an `event` page type beside entity/concept; the type list becomes **runtime-driven through the injection layer** — a setting, never the schema file, per the three-layer split. **Not yet built, and five questions are open**: the options, the costs and the recommendations are in the #873 thread, one question per line, each closable with a one-line reply. Q1 (a setting or a file) settles the rest; Q3 and Q4 (the entity/concept asymmetry, and #330) must be answered together. #317's *other* half — a direct edit of `schema/config.md` being ignored — was a cache bug and is fixed in #874 |
| **User-extensible typed edges** (frontmatter `relations:`) | #358 item 2 / #285 | Community-pending |
| **Bidirectional frontmatter** (`derived_from` + `wiki_pages`) | #358 item 3 / #220 | Source-revision awareness is the foundation |
| **Source-revision awareness for merge** | #220 | Distinguishing "the page changed because its source changed" from "the page changed because a different source now affects it" |
| **External canonical pages defer** | #326 | How the wiki defers to People/Companies notes outside `wikiFolder` |

**Correction recorded 2026-10-04, because the old table claimed otherwise:** it said "Phase 4 (Demote) ships in v1.27.0 via PR #511". The same table still listed the CLI split as
an open design item, but it shipped. The in-tree CLI is gone and `tools/dev-instrument/` replaced it, so the row was removed rather than carried. The `config.md` "list of types
becomes runtime-driven" claim is an **#317 dependency, not a shipped feature**: the schema layer still takes its reported types from code today.

---

## Future work track (NOT committed)

- Computable schema (`rules.ts`) — depends on typed edges.
- Query profile selector (4 modes) — depends on rules.ts.
- Periodic consolidation pass — depends on ambiguity records accumulating.
- Multi-vault isolation (#142) — long-term; `wikiFolder` provides folder-scope substitute.
- Explicit event type (#112) — folds into user-defined types (#317).
- Scheduled ingest (#295) — moved to `v1.35.0` as an opt-in allowed-hours scheduling gate (PR `#1203`).
- Obsidian Bases for index (#184) — Obsidian Bases still experimental; post-PPR integration.
- OKF Bundle export (#285) — typed-edges output standard; community-pending.
- 'auto' granularity mapping (#168) — needs benchmark + equation; community-pending.
- **PPR ≈ kNN co-occurrence (#480)** — research bookmark. Reopened 2026-08-28 with a self-correction on symmetric-vs-directed adjacency. Re-test only meaningful after typed relations #285.
- **Coverage measurement denominator (#479)** — research bookmark. Reopened 2026-08-28 with 30.1% omission rate measured. Needs an LLM-side per-edge probe before instrumentation.
- Lint details in user README — partial via Advanced settings UI; full section TBD.
- **EU-hosted document OCR (#657)** — the conversion backends send the document somewhere the user cannot choose. The native path sends it to the configured provider:
  Anthropic / OpenAI / Google / Bedrock, all US-hosted. MinerU sends it to `mineru.net`, operated by OpenDataLab on Aliyun, which publishes no retention statement. Two
  shapes are possible, both MINOR-sized and neither scoped. One is a self-hosted MinerU endpoint; the base URL is a hardcoded constant, `MINERU_API_BASE_URL` in
  `src/constants.ts`, with no setting or secret overriding it, and #404 tracks that. The other is a pluggable OCR backend. Residency per path is now documented in
  `docs/PDF-OCR-GUIDE.md`. This entry is the option, not a promise for a window.
- OS-async observation window policy — formalize SecretStorage 5-version stabilization pattern.
