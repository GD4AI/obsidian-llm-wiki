# LLM Wiki Plugin — Project Memory

> **Audience:** anyone landing on this repo (collaborators, reviewers, future
> maintainers). Not an LLM-agent session log. The only durable,
> externally-checked-in, single-source-of-truth record for this project
> is **this file** ([MEMORY.md](./MEMORY.md)); there is no per-agent private
> memory directory checked in to the repository.

## Contents

One file, indexed. Read the row you need. Do not read this file top to bottom.

| Need | Where |
|---|---|
| What is true **today** — released, open, blocked, and the next action | [Current state — 2027-01-01](#current-state--2027-01-01) |
| The rule for choosing what to work on, and the ranked queue it produces | [Work lists — the ROI rule](#work-lists--the-roi-rule) → [ROADMAP §"Open decisions"](./ROADMAP.md#-open-decisions--the-queue-awaiting-the-maintainer-2026-10-04) |
| Rules that bind any change | [Process invariants](#process-invariants-non-negotiable) |
| The decision list — one line per decision, with pointers | [Key design decisions](#key-design-decisions-canonical-references) |
| Invariants that must never change | [Architectural invariants](#architectural-invariants-write-once) |
| A rule from a past session, and the incident behind it | [Lessons learned](#lessons-learned-from-session-memory) |
| Why a shipped decision looks odd, before reopening it | [Appendix § Design record](#design-record--cross-source-relations-729) |
| Where the other documents live | [Where to look](#where-to-look) |

**The appendix** holds the four design records and the dated sessions, compressed to their verdicts
and to the one measurement that decided each. It sits at the end of this file, so there is one artifact
to index and one place to search. None of it is current state.

## Current state — 2027-01-01

**Preparing release:** v1.36.0 MINOR (2027-01-01) on branch `chore/v1.36.0-release` (base `origin/main` `17d71608`, 6,738 tests / 511 passed of 513 files, `main.js` `2,330,516` B, `0` npm/pnpm vulnerabilities). Previous shipped: v1.35.1 PATCH (2026-12-26). Ruleset `16884813` is active and `bypass_actors: []`; this cycle's merges used no bypass. The open plan is [ROADMAP.md](./ROADMAP.md); shipped history is [CHANGELOG.md](./CHANGELOG.md); the rules those older sessions produced are in §"Lessons learned".

| Track | Where it stands |
|---|---|
| **v1.36.0 MINOR** | Stage B foundations, 28 merged PRs: source revisions and unreached-page lint (`#220`, `#1268`) · expansion mass cap with union tail (`#1255`, `#1256`) · weighted terms (`#1246`) and body RIDF (`#1254`) · duplicate survivors (`#1258`) · prompt-cache primitives (`#1236`, `#1257`, `#1260`) · shared term table (`#1264`) · selective SDK loading and error mapper (`#1265`, `#1269`) · fences and citations (`#1234`, `#1236`) · conversation contradictions (`#1267`) · scheduler (`#1250`) · log cap size and trim fixes (`#1270`, `#1271`) · graph-cache and startup IO (`#1248`, `#1249`) · UX/a11y/i18n/image budget (`#1234`, `#1236`, `#1237`, `#1244`, `#1251`, `#1253`, `#1262`, `#1263`). Remaining Stage B is in v1.37.0; `#1242` is in Future work |
| **Shipped in v1.35.1 PATCH** | Stage A audit wave (`#1221`–`#1226`, PR `#1233`): `savePersistedState()` & `AutoMaintainManager` listener cleanup, `AbortSignal` wiring, Lint 0-edge graph fix, Stage 1 `nameTierTerms` isolation & CJK guards, hover preview / streaming / truncation / prompt fixes, and 14 Dependabot alerts → 0 |
| **Shipped in v1.35.0 MINOR** | `#1172` multimodal query images + 64K/8K Auto budget (`#1201`) · `#295` allowed-hours UTC scheduling gate (`#1203`) · `#326` canonical-note deferral (`#1104`) · `#1173` capped `## Figures` injection (`#1199`) · `#1194` drifted-note re-ingest command (`#1195`) · `#729` Phase 2 + `#664` dual-bucket Related cap (`#1210`) · `#891` AI SDK `7.1.20` alignment & −272 KB tree-shake (`#1213`) · `#1114` prompt fences (`#1205`, `#1209`, `#1212`) · `#1159` UI/UX P1, a11y, i18n, CSS hygiene (`#1190`, `#1192`, `#1196`, `#1197`, `#1200`, `#1206`, `#1207`, `#1211`, `#1214`) · `#1132` layering refactor (`#1175`–`#1177`, `#1180`) + `#1133` slices · `#1179` Graph View default forces (`#1181`) · `#822` EPUB offline recipe (`#1204`) · fixes `#1165`–`#1171` + DE i18n (`#1198`) · deps `fflate` / `eslint` / `ts-eslint` / `vite` / `jsdom` (`#1184`, `#1186`, `#1191`, `#1215`, `#1217`, `#1218`) |
| **Shipped in v1.34.1 PATCH** | `#1155` report modals, batch failure aggregation, status-bar filter & lint confirm (`#1160`) · `#1156` `HistoryModal` pagination/14-locale filter & responsive modals (`#1161`) · `#1157` settings token fields, Bedrock/IAM rollback, stale status & `mineruApiTokenBuffer` (`#1162`) · `#1158` Query Wiki Stop abort, clickable citations/retrieval links, sticky scroll, error state & table overflow (`#1163`) |
| **Shipped in v1.34.0 MINOR** | `#785` rebuild wiki from all sources (`#1134`) · `#668` three-tab settings & usage guide (`#1089`) · `#1083` MinerU image recovery (`#1096`, `#1098`, `#1106`) · `#168` task-scoped granularity (`#1092`, `#1102`) · `#1058` failed stage + quote locator (`#1091`, `#1097`) · `#468` Anthropic stream `cacheBreakpoint` (`#1147`) · `#1128` lazy locale compression & `@ai-sdk/gateway` stub −23% bundle (`#1140`) · `#1087` / `#1094` concept-merge section schema (`#1088`, `#1095`) · `#729` Phase 2 gate-zero prune (`#1110`) · `#1114` vision fence + untrusted-data clause (`#1118`, `#1149`) · `#1119`–`#1125` P0 hardening (`#1135`) · `#1126`–`#1131` CI & governance (`#1136`–`#1139`) |
| **Open PRs** | None. `v1.36.0` has 0 open issues at freeze; `v1.37.0` has 6 and `Future work` has 13 (2027-01-01) |
| **Architecture refactor** | Two open issues (`#925`, `#1133`); `#1132` closed in `v1.35.0` |
| **Future work** (renamed from `v1.27.0+ research`) | 13 open issues, including `#1242` (ACL-PPR deferred), `#358`, and `#729` (reader-usefulness blind evaluation) |
| **Blocked on a decision** | `#873` (MAJOR — page-type taxonomy, also the home of `#902` Option B) |

**#1098 merged 2026-12-08 as `8e12839f`, without a bypass** — `reviewDecision=APPROVED` after four
review rounds satisfies ruleset `16884813`, so the merge needed no bypass actor and the ruleset was
never touched (`bypass_actors: []` before and after). The four rounds each found a real defect in the
previous fix; the pattern they share is a folder name mixing a path-derived part with a content-derived
part, against a cache keyed by content.

**The six dated state blocks (2026-10-15 → 2026-10-29) are compressed into the appendix** — the rules
they produced are in §"Lessons learned", and the incidents remain in the issues each one names.

## Work lists — the ROI rule

**ROI = (impact × certainty) / effort.** A high-impact item with unknown reproduction cost ranks below a
medium-impact one that is measured, because the second actually ships. Certainty is how confident we are
the fix lands *and* stays landed.

**The queue itself is [ROADMAP §"Open decisions"](./ROADMAP.md#-open-decisions--the-queue-awaiting-the-maintainer-2026-10-04)** —
one row per decision, with a recommendation each. The tier tables that used to sit here were that queue's
ancestor and disagreed with it within two weeks, so they were compressed rather than kept: **a stale
"Next:" list reads as current.** Per-version composition is canonical in [CHANGELOG.md](./CHANGELOG.md).

---

## Process invariants (non-negotiable)

**[AGENTS.md](./AGENTS.md) is the single canonical source for process standards.**
This section deliberately does not restate them: a duplicated rule drifts, and
the AGENTS.md copy is the one the release skill reads.

| Invariant | Canonical home |
|---|---|
| Six-Gate Quality Closure; `pnpm gate:1`; the **build → test** order (test reads `main.js`, so the reverse fails with ENOENT on a fresh clone) | AGENTS.md §"🛡️ Six-Gate Quality Closure" |
| Git branch workflow; the 7-step per-fix E2E handoff; the explicit "可以 push" / "merge it" gates | AGENTS.md §"🔀 Git Branch Workflow (enforced since v1.20.2)" |
| `gh pr review` before `gh pr merge` — two separate audit surfaces; `--admin` bypasses the requirement rule, never the review-event rule | AGENTS.md §"Git Branch Workflow" → "Mandatory merge sequence" |
| Obsidian Bot double-lint — local `pnpm lint` covers `src/` only, the Bot scans the whole `.ts` tree incl. `tools/`, `pnpm lint:tools-bot` is the local pre-check | AGENTS.md §"⚠️ Obsidian Bot compliance invariant" |

### Lockfile rule

- **Never** use `mktemp -d` for npm `--package-lock-only` (v1.23.2 lesson:
  re-resolves from registry and drifts from pnpm).
- **Always** `rm -f pnpm-lock.yaml && pnpm install && npm install
  --legacy-peer-deps --package-lock-only` in the project directory. The
  project pins `pnpm@10.14.0`; the flat pnpm overrides live in
  `pnpm-workspace.yaml` (the `pnpm` field in package.json is deprecated and
  pnpm >= 11 no longer reads it, Issue #556) — npm `overrides` has different
  semantics, so `package.json` keeps the top-level key with the same flat
  values to keep both lockfiles aligned.
- **`package-lock.json` is load-bearing — do NOT delete it.** **Verified here:** `.github/workflows/release.yml` builds the released `main.js` from the npm tree (`npm install --legacy-peer-deps` → `npm run build`), and `.npmrc` records that a mirror-resolved lockfile produced a `main.js` whose hash differed from the published asset. **Second-hand:** that the community store scanner rebuilds each release with `npm ci` + `npm run build` and byte-diffs it — reported by `alas-poor-ophelia/carrel` 0.10.3, `chrisurf/obsidian-voice` #74 and `polleoai/athena` 1.8.1, with no first-party source. Issue #907's Option B proposed deleting this file and is **rejected** either way: without it npm re-resolves, which is the problem `.npmrc` exists for. The correction is on the issue.
- **Dependabot cannot update both lockfiles, and never will.** This repo
  declares `packageManager: pnpm@10.14.0` plus a `pnpm-workspace.yaml`, so its
  npm ecosystem resolves to pnpm and every PR it opens changes exactly
  `package.json` + `pnpm-lock.yaml` (#652, #706, #707, #708 — all four).
  `dependabot-lockfile.yml` (PR #727, 2026-09-16) regenerates
  `package-lock.json` on the PR branch with `npm install --legacy-peer-deps
  --package-lock-only` and pushes it. That command is **idempotent (SHA-256
  verified)**, which is what keeps the workflow from looping. The push lands as
  `github-actions[bot]`, so its Gate 1 run arrives as `action_required` — one
  click, and it is the same click the ruleset's required review already asks
  for, so do not add `actions: write` to self-approve it.

### Issue close keyword — and its inverse hazard

`Closes #N` / `Fixes #N` / `Resolves #N` in the commit body, never `Refs` /
`See` / `Related to`; the squash commit must carry the keyword. (Verified
2026-08-07: PRs #401/#406/#410/#411 used non-closing keywords and 5 issues
drifted.)

**A keyword does not have to be deliberate, and it does not have to aim at an
issue.** PR #689's body described the milestone in prose — "…#604 sits on
`v1.28.0 MINOR` while its **fix #684** sits on the PATCH line" — and GitHub read
`fix #684` as a closing directive, so merging #689 closed **PR #684** one second
after it landed. `ClosedEvent.closer` was the PR, the author had never touched
it, and a closed PR reads to a contributor as *rejected*.

- Never let `close[sd]?` / `fix(es|ed)?` / `resolve[sd]?` sit immediately before
  `#N` in prose. "The fix for #604 is PR #684" breaks the match; so does a bare
  "PR #684".
- **Negation does not protect it.** GitHub's parser has no notion of "not".
  *"It does not close #741"* closes #741. The first draft of PR #744's body said
  exactly that — announcing that the issue would stay open — and the pre-merge
  scan caught it at 0 hits only after the sentence was rewritten to "#741 stays
  open". This is the same hazard as #689 above, one step further in: there the
  keyword was unintended, here it was **deliberately negated and still armed**.
- **The target decides the damage:** aimed at an issue it closes the issue
  (intended); aimed at a PR it closes the PR.
- **A comment is a surface too.** GitHub parses closing keywords in issue and PR
  **comments**, not only in a body and a commit. A reply to a reporter can close the issue
  it replies to, so the same scan runs on the comment before it is posted.
- **Print the number, never the verdict.** 2026-10-04: a scan ran with `grep -c -inE`, found
  one hit, and the next line of the same command printed "（空 ✓）" — a verdict typed by hand
  beside a count that contradicted it. The output read clean while the hit sat two lines
  above. The count decides the branch and the branch prints the conclusion; the shell never
  asserts a result the grep did not produce.
- **Fix the sentence, not the check.** The hit was `I did not close #792.` — the #744
  hazard again, a sentence denying the action. Rewritten to `I left the issue open.`, the
  scan re-run to 0, and the **remote** body read back and re-scanned, because the local file
  is not what GitHub merges.
- Scan before merging:
  `gh pr view <N> --json title,body --jq '.title, .body' | grep -inE '\b(closes?|closed|fix(es|ed)?|resolve[sd]?)\s+#[0-9]+'`
- **Count it, do not eyeball the grep.** `grep ... | sed` in a pipeline exits with
  *sed's* status, so `|| echo "clean"` never fires and an empty result is
  indistinguishable from a match that was swallowed. Use `grep -c` and read the
  number; re-run it against the **PR body as GitHub holds it**, not the local draft.
- Recover with `gh pr reopen <N>`, and read `ClosedEvent` before assuming the
  mechanism: `commit_id` present ⇒ a commit message did it; empty ⇒ API/PR-level.

### Declined PRs are closed, not left open

A PR decided against is **closed** once the contributor has had a fair window to
answer — about two weeks of silence is enough. An open pull request asserts that
merging is still possible, which is exactly what a decline denies; a closed one
cannot collect a stray review. Nothing is lost — branch, diff and thread stay
readable and linkable, which is all "preserved as a reference implementation"
needs. A close means "not now", not "never", so the decision comment **names in
one line what would reopen it.**

**Read the signals before any review.** #570 (2026-09-12) carried three signals
of one decision — a `wontfix` label, a decision comment, draft status — while
staying open, so a `CHANGES_REQUESTED` review landed anyway, contradicting the
decision and inviting work that had already been declined. Recovered by
dismissing the review (`PUT .../reviews/<id>/dismissals`), posting a correction
comment, and converting to draft via `convertPullRequestToDraft` (`gh` has no
`pr draft`; REST's `draft` field is GitHub-App-only). Two ways that check was
built wrong, both caught in review of its first version:

- **Latest, not first** — decisions arrive late on a thread that opened with a
  greeting, and `.[0:1]` returns the *oldest* comment, so it happens to look
  right on the one case it was built against and hides the decision elsewhere.
- **Any maintainer, not one account** — keying on `.author.login ==
  "green-dalii"` makes a decision written by anyone else invisible.

```
gh pr view <N> --json labels,comments \
  --jq '{labels: [.labels[].name], last_comments: [.comments[] | "\(.author.login) \(.createdAt[0:10]): \(.body[0:120])"][-3:]}'
```

Any `wontfix` / `duplicate` / `do not merge` label, or a maintainer comment
recording a decision, means the PR is decided — **stop** and ask, do not review.

---

## Key design decisions (canonical references)

| Decision | Pointer |
|----------|---------|
| **Schema 三层分离** (Issue #328 Phase 1) — `schema/config.md` owns user domain knowledge, settings panel injects runtime params at call time, engine ships facts in code. Adding user params to schema file = dual-source drift. | ROADMAP §"Schema 三层分离"; AGENTS.md §"Schema 三层分离" |
| **Complementary memory model** (Issue #358) — wiki pages serve *different* queries than raw notes; do NOT try to make wiki win every query. "Self-improving" = periodic consolidation pass with LLM judgement on past decisions, NOT a smarter ingest path. | AGENTS.md §"Complementary memory model"; ROADMAP §"Design track — the complementary-memory-model items" |
| **Codex OAuth discipline** — credentials in Obsidian SecretStorage ONLY, never in `data.json` / logs / Notices / docs / test fixtures. Sign-out overwrites secret with empty value + clears in-memory state. SecretStorage requires Obsidian 1.11.4 — `manifest.json`/badges MUST NOT advertise older minimum. | AGENTS.md §"Codex OAuth provider architecture" |
| **Bedrock SSO/IAM** (v1.27.0 #425) — three auth modes (API key / SSO / IAM), zero AWS SDK, hand-rolled IAM Identity Center OIDC + SigV4, secrets in `karpathywiki-bedrock-sso` / `karpathywiki-bedrock-iam` SecretStorage only. Three isolated constants (`BEDROCK_MANTLE_SIGNING_SERVICE='bedrock'`, content-sha256 switch, portal-host bearer scheme) are the only dials a real-AWS E2E would need. | CHANGELOG §1.27.0 — Bedrock Stage 2 |
| **Force-disable thinking** (v1.26.0 Batch 6 + PR #411) — Layer 1 `reasoningEffort: 'none'` + Layer 3 400-strip retry via `reasoning-strip-probe.ts` + Layer 4 prompt-level "do not reason step by step". Never write `thinking.type` or `chat_template_kwargs` into provider options — AI SDK zod silently drops them. | AGENTS.md §"Force-disable thinking" |
| **Dead-code-as-docs policy** (v1.26.0 Batch 4) — exported symbols with zero production importers have a **half-life of one release cycle**. Wire or delete before next MINOR ships. `pre-release-gate` Phase 2g enforces. | AGENTS.md §"Dead-code-as-docs policy" |
| **Settings panel scope rule** (v1.26.0 Batch 2 lesson) — `advanced-section.ts` = LLM sampling + provider overrides ONLY. Bottom `advanced-settings-section.ts` = dedup thresholds + per-source toggles + storage flags. New toggle? Decide FIRST which scope. | AGENTS.md §"Settings panel scope rule" |
| **Architect-level contributors** (v1.26.0+) — currently @DocTpoint with Write role on personal repo; "no push to main" enforced by branch protection, not role. | AGENTS.md §"Git Branch Workflow" |
| **Floor / ceiling asymmetry** (2026-09-16, **proposed** on #729 — not "decided", see that section's status banner) — a `source → LLM → wiki` flow means the model always affects wiki quality; that is unavoidable and not worth pretending otherwise. What the architecture controls is *which parts* depend on it. Model-independent mechanisms hold the **floor** (a user on a small local model still gets real structure, and upgrading a model cannot retroactively improve a graph that is meant to accumulate); model-dependent mechanisms exist to explore the **ceiling** and are **deferred, never rejected** — closing that door is its own defect. `docs/MODEL-GUIDE.md` already commits to the same asymmetry from the model side: "instruction-following quality matters more than raw IQ for the extraction task". **@DocTpoint argues the ceiling should come from the notes too, i.e. M2 rejected rather than deferred; the maintainer agrees and the issue still says "deferred".** | ROADMAP §"v1.29.0 MINOR — Design track"; MEMORY §"Design record — cross-source relations" |

---

## Design records — see the appendix

Four records sit at the end of this file, compressed to their verdict and to the one
measurement or objection that decided each. They record **shipped** work, so the per-version
composition stays in [CHANGELOG.md](./CHANGELOG.md) and the planning view stays in
[ROADMAP.md](./ROADMAP.md).

- [Cross-source relations (#729)](#design-record--cross-source-relations-729) — read side shipped; write side held on a measurement that has never run
- [The query-side measurements](#measurement-record--the-query-side-2026-10-16) — and three defects in the tool that produced them
- [Write path and page index (#603 / #662)](#design-record--write-path-and-page-index-603--662) — why one gate for every write was the wrong shape
- [The streaming fallback (#741)](#design-record--the-streaming-fallback-741) — a classifier that was a proxy for the wrong variable
- [#701's premise does not hold](#design-record--701s-premise-does-not-hold) — and what would reopen it

**Read one before reopening its decision.** What nothing else reproduces is the *argument*: which option
was rejected, what the measurement showed, which objection was right. The standing decisions themselves
are one section above, in §"Key design decisions (canonical references)".

## Architectural invariants (write-once)

- **`document` is forbidden in production code** — Obsidian is multi-window,
  `document` may refer to wrong window. Use `activeDocument`. Bot
  `prefer-active-doc` is no-disable. (v1.25.x incident)
- **No `ts-ignore` / `eslint-disable` to silence failures** — fix the root cause
  instead. (v1.20.x rule)
- **LLM calls carry an explicit `task` label** — a call site that omits it
  files under `'untagged'` (a hole in the per-step accounting table), not dropped.
  New `createMessage` call site picks a label named for the step.
- **Per-step `taskPolicies` baseline is `extract`/`extract-retry` in text mode**
  (v1.27.0 #525) — the wire shape every user had before 1.26.3 for the one
  long-output step. Short judgement calls keep the prober's default.
- **Cache bounded growth (every cache)** — hard caps + LRU eviction. No
  unbounded `Set`/`Map`. `thinkingControlCache` bounded by user count;
  `getExistingWikiPages` retained text bounded by 2KB/page.
- **Only `OpenAICompatSdkClient` carries the reasoning-shape guard** (#799, 2026-10-03). A gateway that
  inlines its reasoning into `content` inside a thinking block is a compat-client shape.
  `create-llm-client.ts` sends `openai` (and `useOfficialOpenAI`, and `apiShape: 'responses'`) to
  `OpenAISdkClient`, `anthropic`/`anthropic-compatible` to `AnthropicSdkClient`, and **everything else**
  to the compat client. The other two do not need it: the Responses API returns reasoning as its own item
  type, Chat Completions returns none inline, and Anthropic separates `thinking` from `text`. **One
  counter-example was found and not fixed** — Anthropic returns the reasoning as a `text` block with
  literal `<thinking>` tags for a thinking-only response followed by a tool call, and this plugin sends
  no tools, so the trigger is unreachable. If a report arrives on one of those clients, the predicate is
  shared in `finish-reason.ts` and each call site needs `result.text` plus one branch.
- **A 2xx on an error object means the request succeeded and the body could not be read** (#916). The
  plugin now sends `stream: false` explicitly, because a gateway that reads `body.stream !== false` treats
  an **absent** field as "stream". Rendering that as `status 200` reads as a contradiction; it is not a
  provider error.

---

## Lessons learned (from session memory)

**A bypass is for a PR that cannot satisfy the rule, not for a PR you own (2026-12-07).** `rulesets/16884813` requires `required_approving_review_count: 1`. I merged #1102 with `--admin` after adding a temporary bypass actor, out of habit: earlier own-PR merges needed exactly that, because nobody had approved them. This one had `reviewDecision: APPROVED` from @DocTpoint at 09:12, after my last push, and plain `gh pr merge --squash` would have gone through — `require_last_push_approval` is false. Nothing was damaged (the squash tree matches the branch head) and the cost was still real: three extra API calls, a ruleset edit, and a window where the only thing stopping a bypass was my own restore step. **Check `reviewDecision` before reaching for `--admin`.** The habit was correct while own PRs were unapproved by definition and stops being correct the moment somebody approves one.

**A rule you break under time pressure is a rule you have not read (2026-10-22).** AGENTS.md's editor discipline says every change goes through `Read` + `Edit`, and names the incident: a brace-matching Python script broke three sites that the gate had passed. While resolving a nested merge conflict in `MEMORY.md` I deleted five lines with a Python one-liner — the exact shape the rule forbids — because the conflict markers were stacked and the `Edit` anchors were hard to see. The deletion was correct and the gate did not catch it, which is precisely why the rule is a rule rather than a check. **The pressure that produced it was a false one:** the conflict was five lines of a duplicated paragraph, and the two `Read` calls I had already made would have shown it. A rule broken once for a small job is a rule broken next time for a large one.
**A measurement that describes an artefact must be measured on the artefact** (2026-10-24). The context budget's estimator went through three wrong versions, and each was caught by running it, not by reading it. The first used one global character-per-token ratio, wrong by 1.7× between Chinese and English. The second took a ratio from the wiki language and applied it to the whole string, so the page-summary hint — fifty lines of ASCII vault paths — was estimated at the Chinese ratio and looked twice its real cost; answers came back at 5,246 real tokens against an 8,192 ceiling, a third of the budget wasted. The third omitted the reserve entirely, so 20 of 30 answers exceeded the very limit being applied. **The lesson is not "test your code".** It is that the quantity being bounded (the assembled context) is not the quantity being counted (the page bodies) unless you count the whole thing. Fit the constants to the assembled artefact with a real tokenizer, then bias them until the worst case breaks even — the fitted values were optimistic on 17 % of cases, which is the direction that overflows a window.

**A tool that empties the list it is sampling reports a data problem** (2026-10-24). `run-expansion-eval.mjs` did `const sampled = stride > 1 ? questions.filter(...) : questions; questions.length = 0; questions.push(...sampled)`. When `stride === 1` — every run without `--limit` — `sampled` WAS `questions`, so the array was emptied before it was spread, and the run reported zero questions with the message "the graph carries no resolvable (asker → truth) pair". **That message was the real defect**: it named the corpus, and it was wrong, and it is why the bug survived. Full sets are 688 / 1,572 / 12,013 questions; before the fix the tool could only produce `--limit` samples. Two regression assertions now pin it — and **the first version of the first one matched `: [...all]` from an unrelated line ten lines above and reported PASS against the defect it was written to catch.** A structural assertion has to target the line, not the file.

**A fitted number and a safe number are different numbers** (2026-10-24). The least-squares fit for the token estimator was 1.52 / 3.20, and using it directly would have been wrong in the dangerous direction on 17 % of cases. The rule that came out of this is worth keeping: when one direction of error is recoverable and invisible (a shorter answer) and the other is a provider error at request time, bias the constant until the recoverable direction is the only one reachable, then state the cost — here, a typical answer fills ~72 % of the budget.

**Reach is not the same as relevance, and the stratum that proves it is the one you did not look at** (2026-10-24). The tool's own closing text said a gain concentrated in the "first stage already found it" stratum would mean the expansion only re-ranks. Measured, the opposite held: +0.159 where the first stage MISSED against +0.075 where it reached. The written conclusion was a guess dressed as a reading, and the stratification existed to test exactly that guess.

**An old vault's numbers are not evidence about the code** (2026-10-24). Two vaults written by the current release and one written by an earlier one gave +0.086, +0.113 and +0.022 for the same intervention. The third was not a weaker effect, it was different material: 24 % of its index summaries are shared with another page, its summaries carry type labels where the current one writes a description, and the same code reaches the answer in the top-20 for 26 % of its questions against 87 % and 72 %. **Quote the vault you measured and say which release wrote it**, and never average the three.

**The same statistic can be measured on the wrong thing twice** (2026-10-24). A coverage gate on the question's own name-tier coverage was designed, measured, and refuted — the statistic measures whether a question carries an aspect word, not whether it names its topic. Called out and documented. Then a follow-up classifier was written that used the same statistic, and it mislabelled a colloquial follow-up (`也就是说是不是用token换智力？`) as self-sufficient because `token` appears in a page title. **Knowing a statistic is unfit, and still reaching for it, is the failure mode worth naming**, because the second use felt like a different question.

**Configuration that must be kept "in step" will not be** (2026-10-24). `pnpm audit` went red on `main` and every open PR inherited it, because CI runs the audit before the five checks. Two overrides needed raising. The list exists in `package.json` and again in `pnpm-workspace.yaml`, the workspace file carries a comment saying to keep them in step, and **pnpm resolves from the workspace file**: editing `package.json` alone raised `zod` (a direct dependency, so it resolved either way) and left `undici` pinned, while `pnpm install` reported success both times. The lockfile's own `overrides:` block was the only place the stale value showed. A comment is not a mechanism.

**A rule that lives only in a document will be broken by the person who wrote it, within the hour** (2026-10-24). MEMORY already carried the rule that pnpm overrides exist in two files and that pnpm 10 resolves from `pnpm-workspace.yaml`. Twenty minutes after writing that lesson, an experiment removed the entry from `package.json` and measured nothing, because the workspace file still held it. The same session produced a second instance: `git checkout <ref> -- <paths>` requires `<ref>` to contain the commit. It was used with a branch that had never been committed, so it restored `main`'s files over the edits instead of the branch's, and the follow-up force-push put `main` on a dependabot branch, which closed that PR permanently. **Both failures share a shape: the mechanism was in the document and not in the path.** The fix is a check that fails, not a sentence that warns — a grep for the second overrides block, a `git rev-parse --verify` before a `checkout --`, a script that refuses to push when the branch has no commits of its own.

**An error path that sits downstream of the throw is not an error path** (2026-10-28). `QueryView.sendMessage` builds the answer context at `QueryView-class.ts:545` and opens its own `try` at `:577`, so a throw in the context build — where the retrieval-phase LLM calls live — never reaches the `catch` at `:781` that renders `llm-wiki-query-error`. The two call sites are `void this.sendMessage(...)` at `:301` and `:332`, so the rejection had no handler either. The rendering code was correct and complete; it was simply downstream. **The user-visible result of a 429 was a query that appeared to vanish** — no spinner, no message, and the natural reading is "the plugin is broken" rather than "the provider rate-limited you". The general shape: a `try` block is an error boundary, and a statement placed above it is outside the boundary no matter how much error handling the block contains. Put the boundary first, or the code above it is unprotected however careful the code below.

**An acceptance criterion written on a wrong premise is not a test** (2026-10-28). #908's criterion 5 read "the base prompt … must not hardcode English section headings into the answer body", and the shipped code names the native heading first with the English one as a fallback. The criterion's premise was that the base prompt is localised; it is not — it is English throughout, with a `Respond in {language}` directive — so the criterion forbids the very thing that makes the rule usable: a vault ingested in English and switched to another keeps `## Mentions in Source` on the page while the prompt is built from the current setting. **A criterion has to be checked against the code it describes, and rewritten when the premise was wrong** — the alternative is changing correct code to satisfy a sentence that was never about the code.

**A duplicate dependency is not only bytes** (2026-10-24). Bumping `ai` brought a third copy of `@ai-sdk/provider` into the bundle and cost 104.5 KB, which was measurable and expected. It also broke `err instanceof APICallError` — the class came from a different copy than the one `ai` re-exports — and that silently disabled the plugin's entire error normalization: the `status 403:` prefix, the `statusCode` field, the `responseBody` field, and every other AI SDK error class the function matched. Four tests caught it, and the tempting reading was "the upstream message wording changed, so update the assertions". **Updating them would have deleted the only signal that normalization had stopped.** Probe the thrown object (`constructor.name` against `instanceof`) before deciding that an error-shape test is stale.

**A consumer that hardcodes a localized string measures the wrong thing** (2026-11-17). The value-survival counter matched the quote heading by literal text, and the literals were English and Chinese. On a German vault it reported `quoted 0 / prose 16` while the source page carried 11 quotes. The arithmetic was right and the pattern was wrong, because it recognised two of the fourteen languages. **This is the third instance of one class in three releases:** #793 let the command names drift in ten of eleven locales, and #1034's scanner compared the Related heading against three names no page writes. Every fix had the same shape — read the string from the locale table instead of naming it. **A string a user can see belongs in exactly one place, and every consumer reads it there.**

**A threshold is only pinned by the case that sits on it** (2026-11-17). The specificity gate drops a target cited by `K` pages or more. The tests before #1028's second phase used targets cited 60 times against a gate of 25, so `>=` and `>` both passed them and the gate was free to move by one. The fixture that pins it is the one at exactly `K`; the hub-weight fixture sits one above the boundary, so a leak reads as a leak and not as the boundary. **A guard that compares a table against itself finds nothing:** the log-label check walked each locale's own values, so a locale missing a key still matched. It compares against English's key set now, and the reference must be the canonical side.

Distilled from 75 session-level feedback entries. Full text lives in this
file ([MEMORY.md](./MEMORY.md)); there is no separate per-agent private
memory directory for this project.

### A cache's lifetime belongs to the file, not to the command that wrote it (#317, 2026-10-18)

`SchemaManager` cached the body of `wiki/schema/config.md`. The cache was invalidated from exactly one place — the plugin's own "apply suggestion" flow. So a user who opened the schema file in the Obsidian editor, changed it, and ran an ingest saw **the old body**, and the edit stayed invisible until Obsidian was restarted. The issue's title, "Schema.md changes are ignored", was literally true.

Two things made it easy to miss.

- **The cache was invalidated somewhere, so it looked maintained.** `invalidateCache()` existed, was tested, and was called. It was called by the one flow that *wrote* the file through the plugin. Every path that *edited* the file by hand went around it.
- **The invalidation was tied to a command rather than to the file.** A command is one way a file can change; a sync, a file drop and a git checkout are others. An event listener would have caught the editor and missed the rest.

**The fix keys the cache on the file's mtime.** No event wiring, no lifecycle, and it catches every way a file can change. The cost is one `getAbstractFileByPath` call — an in-memory lookup, not a read — on the path that was already calling it.

**The general rule: when a cache holds a file's content, the cache key must include something that changes when the file changes.** A boolean "have I loaded this?" is only correct when the file is written exclusively by the code that owns the cache. The moment a user can edit the file, the cache needs a content-derived key — mtime, a hash, or an explicit invalidation wired to the file's own lifecycle.

**Same family, three instances in this repo.** The schema body (this), the term index (#843/#844 — keyed on the index file, so an edited page body left it stale), and the frontmatter alias map that `fix-runners.ts:138` already had to watch with `vault.on('modify')`. Each is a cache whose key did not follow the file it described.

### A repair's target comes from the operation, not from what the model guessed (#824, 2026-10-18)

The orphan-link repair kept the model's guessed target whenever the guess "resolved". Resolving meant "names some page that exists" — a link-hygiene question. The question that decides the repair is "does this target name the orphan?" — a link-identity question. The check answered the first one and was used to decide the second.

Two things made it invisible for months.

- **The model cannot know the orphan's real path.** It sees the orphan's content and the wiki index, never its file name. It guesses a path from the display name. Every guess is wrong by construction — whether or not it happens to hit a page that exists. "The guess resolved" was never evidence that the guess was right.
- **The failure reported success.** The run wrote the link, pushed the page onto the "linked" list, and told the user it was linked — while the orphan gained no inbound link and was reported again on the next run. That is worse than a plain failure: it hides the loop from the user and from the next lint. A report that says "fixed" while the file says otherwise is a false success, and it is worth treating a report and the file as two independent claims that must both hold.

**The rule: name the question the operation must answer, then check that the code asks it.** A guard that answers a nearby question is worse than no guard, because it looks like protection.

**The second-order cost was performance.** The resolver scanned every markdown file and its frontmatter aliases — once per orphan, per run — to answer a question whose answer did not change the outcome. A check whose answer cannot change the result should not exist; it is pure cost. Deleting it also deleted a vault-wide scan.

**Corollary for the duplicate check.** Once the target is always the orphan, "is this link already there?" is a question about *identity*, not spelling. `[[page]]` and `[[page|Label]]` are the same page, and a page linked under the vault path and under the wiki-relative path is the same page too. Comparing whole strings let one page be linked twice under two spellings — the label is presentation, the target is identity.

### Tests that pin the implementation instead of the intent (#793, 2026-10-18)

Two assertions had to be rewritten while fixing a defect, and both were written to match what the code produced rather than what it promised. That is the failure mode worth naming.

- **`log-header.test.ts` asserted a hardcoded list of the *drifted* strings.** It matched `/查看操作历史|操作履歴|작업 기록|…/` — every one of them the wrong name. It was added to check that the header mentions the history command, and it did the job of "the code does what the code does". It would have passed forever while the bug lived, and it is why eleven locales drifted unnoticed. The replacement reads `cmdViewHistory` from the locale, which fails on the day drift appears. **When a test spells out the expected value instead of deriving it, ask which copy it is spelling out.**
- **The new guard's first version was value-aligned and wrong within one run.** It asserted "no English command name after `Cmd+P`" and failed on `README_IT.md` for `cmdLintWiki`, because Italian registers that command as `Lint wiki` — identical to English by design. The fix is to align on the **key**, not the value: an English string is only evidence when the locale's own registered value differs from it. Any cross-locale assertion needs the same shape, because shared spellings are normal (numbers, product names, loanwords) and not defects.

**Corollary for translation work:** the same pattern produced `#793` in the first place. `cmdViewHistory` and `logHeaderShortcut` were two independent copies of one fact, so they drifted in ten of eleven locales and `ru` ended up quoting English inside Russian guillemets. A function of the shared value makes drift impossible; a convention to keep them equal does not.
### A flattened parameter arrives by a route nobody can attribute (#855, 2026-10-18 — corrected 2026-10-21)

The two-stage expansion computes a history weight of 0.3, uses it to choose which terms the expansion adds, and then flattens the weighted terms to strings. The ranking path reads a flat string, where the only way to express a weight is repetition — and both ends delete repetition: `bm25fScore` counts "a repeated query term … once (the query is a set of terms, not a bag)" and `tokenizeQuery` collects into a `Set`. So the weight cannot reach the ranking *as a weight*.

**What I got wrong, and the measurement that corrected it.** I wrote, and posted on the PR, that the weighting "has no effect on the ranking at all". The harness I then built says otherwise. The weight changes which terms the expansion adds, and those terms do reach the ranking — so the effect is real, but it arrives **by a route the parameter does not own**: not as a weight on the history's terms, but as a change to the expansion's output. Measured on the 2,141-page production vault, the weighted arm lands at MRR 0.550 on the topic-switch family against 0.205 for plain concatenation. The claim that was false was the *attribution*, not the magnitude. **And the baseline has to be chosen before the number means anything:** on `main` the retrieval query is the question alone, so `none` — not `concat` — is the arm that stands for what ships today, and against `none` the same weighted arm is 0.615 → 0.550 on topic-switch, i.e. *worse* than shipping nothing. A number without a stated baseline is not a measurement; the baseline is the part that decides the conclusion.

**The corrected rule: flattening a parameter makes its effect indirect and unattributable, which is worse than either carrying it or removing it.** Carrying it is honest and measurable; removing it is honest and measurable; flattening it produces a number nobody can explain, because the parameter's contribution and the expansion's contribution are indistinguishable in the output. The question to ask of "the weighting is applied" is not *is the value computed* but *can the output tell me what the value did* — and after a flattening, it cannot.

**The tell was a comment.** The code carried the line *"The WEIGHTS score; they do not travel"* next to the parameter that was supposed to carry them. When a comment explains why a value cannot travel, that is not a limitation to accept — it is a design decision that was never made. Read it as a question. Here the honest answer turned out to be "it does not travel, and its effect arrives elsewhere, and that is why nobody could say which one was responsible for the number".

**The second obstacle was a representation mismatch.** The weighted terms are segmented by `segment()` and the ranking re-tokenizes the joined string with `tokenizeQuery()` — **two separate implementations** with different rules. A `string[]` on both sides of a boundary is not agreement about the representation.

**And the lesson about the harness is the one worth keeping.** The repo had no harness for the two conversation cases that decide this — the *topic-switch* case (the question plus unrelated history turns; the question's own page must stay at rank 1) and the *follow-up* case (the question refers back to the history; the words that identify the page live in the history). The r@10 gain had been measured over a corpus; the thing that had to hold was about *conversations*. **Write the harness before the fix, and let it correct you.** It did: it overturned a claim I had already published, and it overturned the option I had already recommended.

>### GitHub hygiene

- **Issue state can drift from merge history.** A PR that fixes Issue N but uses `Refs #N` / `See #N` / no link in its commit message → GitHub does NOT auto-close on merge. Verify with `gh issue view N --json state` before declaring an issue "solved". 5 such state-drift issues found on 2026-08-07 in v1.26.0 alone; remediation is `gh issue close N --comment "Closed by PR #XXX (merged ...)"`. (`feedback_issue_tracker_state_vs_merge_history`)
- **`gh release delete` is irreversible.** v1.25.8 incident: deleted the published release body; recovery required re-publishing from a local `/tmp/release-body-*.md` backup. Rule: edit in place with `gh release edit <tag> --notes-file --draft=false`, never delete. Always verify `tagName + isDraft + body` before editing. (`feedback_gh_release_edit_delete_safety`)

### External communication

- **Never append `🤖 Generated with <AI agent>` (Claude Code, Codex, Cursor, Pi, or any AI marker) to GitHub replies, release notes, or Discussions.** Violates `obsidian-plugin-release` skill; an AI marker breaks voice consistency and reads as spam. If posted, fix via REST PATCH on the comment body. (`feedback_no_ai_marker_in_reply`)
- **Public content (Issues, PRs, Release Notes, tracked docs) must NOT include private `feedback_*` / `project_*` Obsidian wiki-link pointers** — session-private wiki-link notation does NOT render in GitHub markdown and is unreadable by other developers. Reference public docs (AGENTS.md / CHANGELOG.md / MEMORY.md) instead.
- **GitHub comments: no hard single-`\n` linebreaks between sentences** — they render as `<br>` which is jarring. Use `\n\n` for proper paragraph spacing. (`feedback_github_comment_no_hard_linebreaks`)

### Provider / config reality check

- **Don't doubt existing LLM providers based on name unfamiliarity.** v1.18.2 incident: called MiniMax a typo; user proved it ships in production with a real `baseUrl` (`api.minimaxi.com`). Always verify by baseUrl + live response, never by name recognition. (`feedback_dont_doubt_existing_providers`)
- **A gateway that breaks the spec can be indistinguishable from a gateway that is fine (#916).** The AI SDK omits `stream` on the non-streaming path, which is correct — OpenAI's default is `stream: false`. 9router reads `body.stream !== false`, so an **absent** field means "stream", and its own issues #3492 and #1396 record the body it then produces: a JSON object with `data: [DONE]` appended. The SDK parses a non-streaming body as JSON, the parse fails, and the failure arrives as an `APICallError` carrying the **200**. **A 2xx on an error object means the request succeeded and the body could not be read** — it is not a provider error, and rendering it as `status 200` reads as a contradiction. The plugin now sends `stream: false` explicitly, and renders a 2xx as "the request succeeded but the body could not be read".

### Build / release mechanics

- **Lockfile regeneration: never `npm install --package-lock-only` in an isolated directory.** v1.23.2 incident: AI-SDK patch versions silently drifted the npm lockfile while pnpm stayed clean. Correct sequence: (1) `rm -f pnpm-lock.yaml && pnpm install`, (2) `npm install --legacy-peer-deps --package-lock-only` in the project dir (where `node_modules` already exists), (3) commit both lockfiles in the same release commit. (`feedback_lockfile_regeneration_procedure`)
- **Post-compaction re-hydration.** After every context compaction, re-read AGENTS.md → CHANGELOG.md → ROADMAP.md → `git log --oneline -20` → open Issues/PRs before continuing any non-trivial change. 
- **A release artifact can cross an external platform limit while every local gate is green (2026-10-27, v1.29.0).** `main.js` reached 5,188,175 bytes, over the 5 MB per-file cap Obsidian Sync Standard documents on four official pages, and nothing in the release chose it: the AI SDK v6→v7 upgrade added 678 KB against the cycle's own 63 KB of code. `charset: 'utf8'` recovered 323,637 bytes with no behaviour change — non-ASCII had been shipping as `\uXXXX`, six bytes where UTF-8 needs two or three, so `src/texts/ru.ts` was 98 KB on disk and 205 KB in the bundle. `src/__tests__/root/bundle-size.test.ts` holds the line at 5,000,000. The lesson is not "check the size": the limit had no owner because the docs describe Sync transport, not plugin submission, so no gate was ever going to ask the question.
- **A check that ends with `|| true` can be broken for months and still look present (2026-10-27).** `pnpm lint:tools-bot` threw an ESLint `ConfigError` on every invocation, because `eslint-plugin-obsidianmd`'s recommended already registers `@typescript-eslint` and the config registered it a second time. Reproduced on 10.10.0 and 10.12.0, so it predated the version bump that was blamed for it. The scan exists to catch Bot-visible errors and had never once run; its first real run found 15 findings. When a script swallows its own failure, the absence of output is the symptom.
- **Prove a build-flag change changes nothing by comparing ASTs, not by trusting the flag (2026-10-27).** Parse both builds with acorn, walk in lockstep, skip `start`/`end`/`loc`/`range`/`raw`: 1,904,515 nodes compared with no difference, and 9,251 literals with a different `raw` spelling and an identical `value`. `Uint8Array.toString('utf8')` ignores the argument and returns comma-joined bytes, which parses as a giant sequence expression and reports a false difference — use `TextDecoder`.Compaction erases decisions that look obvious only with full context. (`feedback_post_compact_rehydration`)

### GitHub heuristics & review-event surfaces

- **`Refs #N` semantic can auto-close issues on doc-only PRs.** 2026-07-14: PR #278 (doc-only AGENTS.md/ROADMAP.md) body said "to close #255" and GitHub's heuristic closed #255 even though the PR had zero runtime change. Use "tracked by" / "see" / "blocked by" in doc PR body text. Verify issue state right after merge; `gh issue reopen N` if unexpectedly closed. (`feedback_github_refs_heuristic_close`)
- **Local lint is blind to whole-repo issues.** `pnpm lint` = `eslint src/` only; Obsidian review Bot scans the entire repo `.ts` tree including `tools/`. v1.26.1 shipped a blocking `unsafe-call` Error in `tools/llm-wiki-cli/src/obsidian.ts` (that CLI has since been removed from the repo; the lesson is the scanner's reach, not the file). Run `pnpm lint:tools-bot` before every release. (`feedback_obsidian_bot_tools_cli_warnings`)

### CLI surface (post-PR #511 demote)

- **`pnpm llm-wiki` script no longer exists.** PR #511 (v1.27.0) demoted `tools/llm-wiki-cli/` → `tools/dev-instrument/` (dev-only measurement instrument, NOT a user CLI). The `package.json` `bin` field was removed. **User-facing CLI now lives in the sibling repo [`green-dalii/obsidian-llm-wiki-cli`](https://github.com/green-dalii/obsidian-llm-wiki-cli)** (`npm i -g karpathywiki-cli`). This repo's `tools/dev-instrument/` is for engine contributors only — do not point users at it. (`project_v1_27_0_cli_demote_done`)

### Engine invariants (engine contributors)

- **Dedup halving was dead code.** v1.26.0 Batch 2: counter reset inside the for-loop so concurrency halving never actually halved; `null` and `{"duplicates":[]}` both routed to `[]` conflated truncation with success. Fix PR #411 (Batches 6+7). Future LLM business paths need retry + backoff + halving + log + Notice — extract `callLlmWithRetry<T>()` from `runDedupPhase` before adding a 6th caller. (`feedback_dedup_phase_halving_dead_code`, `feedback_dedup_phase_truncation_vs_empty_conflation`, `feedback_llm_retry_extraction`)
- **`schema/config.md` MUST stay pure user-domain knowledge.** v1.26.0 Batch 1 (Issue #328) fixed the dual-source tag-vocab problem: schema file owns user domain knowledge (page templates, content rules, naming conventions, merge policies); runtime parameters (tag vocabulary, folder layout, output language, page-type registration) MUST be injected at call time via `getSchemaContext()`, never baked into the schema file. Violating reintroduces the dual-source drift Phase 1 was designed to eliminate. (`feedback-schema-phase1-option-a-decision`, `feedback_schema_template_programmatic_injection`)

### PR self-approve & maintainer passby

- **GitHub blocks self-approve on own PR.** Platform hard restriction: `gh pr review <N> --approve` on your own PR fails with `GraphQL: Review Can not approve your own pull request`. **Corrected 2026-10-12: `--admin` alone is NOT enough.** `gh pr merge <N> --admin --squash --delete-branch` is refused with `At least 1 approving review is required by reviewers with write access` **because the ruleset's `bypass_actors` is `[]`** (`current_user_can_bypass: never`), and admin bypass needs a bypass actor to exist. The working sequence is: add a temporary bypass actor for the maintainer's user id, merge with `--admin`, then **restore `bypass_actors: []` and re-read the ruleset as the proof** (§"The ruleset restore can fail, and only the re-read catches it"). A `COMMENTED` review event (`gh pr review <N> --comment --body-file`) is what lands the audit trail, because `--approve` is impossible; document the procedural miss there and do NOT rebase or amend. (`feedback_pr_merge_workflow`, `feedback_pr_review_vs_comment`)
- **Architect-level contributor PRs do NOT need `--admin`.** `@DocTpoint` PRs (and any future architect-level Write-role contributor) can be merged via standard `gh pr merge <N> --squash --delete-branch` once a **cross-account** `--approve` lands — the approver simply must not be the PR author, and `--admin` is only for the own-PR case above. Habitually adding `--admin` to every merge creates branch protection audit noise. **Confirmed 2026-10-12 on #818** (DocTpoint's own PR, approved by the maintainer, merged with plain `--squash`). (`feedback_architect_pr_merge_no_bypass`)
- **The squash merge author is `Greener-Dalii`, and AGENTS.md asks for lowercase `green-dalii`.** GitHub sets the squash commit's author from the account display name, so the canonical-lowercase rule cannot be satisfied through `gh pr merge`. **316 of main's commits carry `Greener-Dalii` against 708 `green-dalii`** (2026-10-12). The rule binds locally-authored commits; treat the squash-merge casing as an accepted platform artifact or amend the rule — do not re-litigate it per merge.
- **A rebased dependabot lockfile is not a lockfile (2026-12-03).** `gh pr update-branch --rebase` replays a lockfile-only patch against a base whose lockfile has moved, and the result parses as `ERR_PNPM_BROKEN_LOCKFILE: duplicated mapping key` — on #1073 the whole `packages:` block appeared twice, 236 duplicated keys. Do not patch the duplicate: take `origin/main`'s lockfile, apply the one version change, and let pnpm write it (`pnpm update <pkg>@<ver> --lockfile-only`), then restore the importer `specifier:` to the declared range so `--frozen-lockfile` agrees with `package.json`. Verify with `pnpm install --frozen-lockfile` **and** `scripts/check-lockfile-sync.mjs` — they check different halves.
- **A maintainer push to a dependabot branch produces no `synchronize` run (2026-12-03).** Pushing the rebuilt lockfile left the required check unattached, so the merge needed the documented bypass route. Get the evidence with `gh workflow run pr-ci.yml --ref <branch>` and read the run by head sha; the merge then proceeds with `--admin` and the temporary bypass actor.

### GraphQL stale-read & reply language

- **`gh issue view --json` returns stale state after `gh issue edit --add-label` or `--milestone`.** GraphQL EOF is intermittent; audit MUST use REST (`gh api /repos/.../issues/N/labels` + `gh api /repos/.../issues/N` for milestone). Repeat retries on a "stale-looking" edit usually just spam GitHub's rate limit — first confirm with REST, then retry if needed. (`feedback_gh_cli_graphql_eof_stale_reads`)
- **Reply drafts MUST match the submitter's language.** English Issue → English reply; Chinese Issue → Chinese reply. The report body can be Chinese (maintainer-facing), but the `#### ✉️ 5. 回复草稿` boxes must match the contributor's language. Drafting all 12 replies in Chinese for an English-submitter pool is condescending to architect-level contributors and breaks codebase convention. (`feedback_reply_language_match_submitter`)

### Cross-release hidden coupling (v1.27.0 ship-day bugs)

- **Path-changing PRs must sync-audit the `readme-links` guard.** v1.27.0 PR #511 demoted `tools/llm-wiki-cli/` → `tools/dev-instrument/`, introducing new paths; PR #560 then added `](tools/dev-instrument/README.md)` relative links to 11 READMEs, which v1.25.11 PATCH #375 (`src/__tests__/root/readme-links.test.ts`) forbids. CI was 11× red from `bd0da25` until a maintainer-passby merge shipped #566 the same day. **Rule:** when a PR moves/renames any repo path that appears in any README, the PR must sync-update every README link to the new path AND verify locally with `pnpm test src/__tests__/root/readme-links.test.ts`. (`feedback_gh_cli_graphql_eof_stale_reads` -- related audit pattern)
- **`pnpm.overrides` is deprecated; pnpm >= 11 silently drops it.** Issue #556 / PR #557: the `pnpm.overrides` and `pnpm.onlyBuiltDependencies` fields in `package.json` print a deprecation warning on pnpm 10.14 and are not read by pnpm 11. Move both keys to `pnpm-workspace.yaml`, keep the top-level `overrides` for npm-side pinning, drop the deprecated `pnpm` block. Future `packageManager` upgrades will silently lose the pin otherwise — same failure class as #501 but on the pnpm half. (`feedback_lockfile_regeneration_procedure` -- related lockfile rule)

---

### Durable rules from the dated sessions (merged 2026-10-06, compressed 2026-12-07)

The eight dated session sections produced these. **The rules that survive are here; the incidents are
in the issues each one names.** Anything already stated in §"Process invariants", §"PR self-approve",
or §"Architectural invariants" was dropped rather than repeated — a rule kept in two places drifts.

#### A rule whose mechanism is in a document and not in the path will be broken by the person who wrote it

**Four instances, one shape.** MEMORY carried the rule that pnpm overrides exist in two files; twenty
minutes later an experiment removed the entry from `package.json` and measured nothing, because
`pnpm-workspace.yaml` still held it. The uncommitted-work rule was violated by the person recording it:
`git checkout main` and `git reset --hard origin/main` ran in one command while the draft sat unstaged,
and there was no stash to recover from. `git checkout <ref> -- <paths>` was used with a branch that had
never been committed, so it restored `main`'s files over the edits. And `--exclude-asker` is a no-op
because `loadVault` is called with `false` and its filter never runs.

**The fix is a check that fails, not a sentence that warns** — a grep for the second overrides block, a
`git rev-parse --verify` before a `checkout --`, a script that refuses to push when the branch has no
commits of its own. A rule broken once for a small job is broken next time for a large one.

#### Read the number, and read its scope

**A correct number read as a stale one.** A doc sweep found `4372 tests / 313 files` in five files and I
called all five stale because `main` reported 4402 / 317. Reading the context reversed it: every one is
scoped to v1.28.0 — two carry the date inline, three sit under "latest shipped". Had I "fixed" them,
five correct numbers would have become five wrong ones. **A number is not stale until its scope is read.**
Paths and counts-of-things-that-exist are checkable; numbers nailed to a dated release are not.

**Doc-sync arithmetic must be recomputed from `git log`, not carried forward.** A CHANGELOG header said
"21 PRs … 3677 → 3830" from waves A+B while the true post-wave-C count was 26 PRs / 3975 tests.

**`AGENTS.md`'s "Latest shipped" pointer is the first line every agent reads**, so it needs the same
update pass as CHANGELOG and ROADMAP — it was two releases behind once.

#### Drift is structural before it is numerical

**CONTRIBUTING.md carried a whole stale section, not just stale numbers:** its `tools/llm-wiki-cli/` tree,
described as "the current user-facing install path", had been deleted a release earlier, and its Mermaid
diagram still pointed at the removed directory. **Numerical drift is visible; structural drift is not.**
Sweep the tree and the diagram, not only the counts.

**A path-changing PR must sync-audit the `readme-links` guard.** Demoting `tools/llm-wiki-cli/` →
`tools/dev-instrument/` and then adding relative links to it turned CI red 11 times, because a guard
added two releases earlier forbids exactly that. When a PR moves a path that appears in any README, that
PR updates every link and runs `pnpm test src/__tests__/root/readme-links.test.ts`.

#### Verify the artifact, not the command

**An `edit` that silently removed a line.** One `oldText` ended inside a comment, so the line above the
anchor was dropped and the remaining comment began mid-sentence. **Read the file after an edit, not only
before it.** `git diff` is the check.

**A push that succeeded at the wrong ref.** A fix went to `fix/lmstudio-hub-model-ids` while the PR head
was `fix/758-lmstudio-model-ids`. The push exited 0, the PR head did not move, and a stray branch had to
be deleted. Read the PR's `head.ref` before pushing and re-read the head SHA after.

**A test that passed for the wrong reason, caught by reading its output.** A test asserted that no prompt
contained a placeholder; it passed because the harness replaces the page factory with a stub, so the
prompt never existed to be asserted on. Deleted rather than kept — a green test that cannot fail is worse
than no test.

**A queue that named three options and wrote one.** A ROADMAP row said the options were in a MEMORY
section that existed in no file, so the decision could not be taken and three planning passes read the
row and moved on. **A decision row contains the options it asks someone to choose between, or names a
destination that exists.**

**A plan's `file:line` anchors have a shelf life.** A five-day-old plan pointed at two paths that had
moved and a third that had drifted 17 lines. Nothing had gone wrong — a plan is a snapshot — but the
failure it invites is specific: a picker-up opens the path, finds nothing, and either writes the plan off
wholesale or greps for a near-miss and edits the wrong file. Verifying the plan before executing it is
cheapest at the first commit.

#### A test can protect a spelling and stop protecting the property

Three instances in one week, two authors, three files: a bundle test asserting `toContain('import("node:module")')`
while its own comment named laziness as the requirement; `toContain('updated:')` in the schema-audit test,
which passes for the old value and so cannot tell an apply from a no-op; and a fourth assertion caught in
review. **The check is one question: what would this assertion still pass on?**

**And when you remove a wrong check, ask what it was incidentally holding shut.** `LINT_WRITE_INTENT`
stopped reading the ingest controller, which was right — and the old wiring had *also* been preventing a
lint write from resurrecting the page the cancelled-ingest cleanup had just deleted. Removing a wrong
reason left a right effect unprotected; the fix is `create: false` plus a test that fails without it.

**Mutations cover the wiring; a correctness finding can live elsewhere.** A slice passed all three of its
own mutations and still shipped two behaviour regressions, and a guard passed two of three mutations on
its first version because the assertion matched the method's own *definition* through a lazy span. The
assertion now sits inside one block, bound by `[^}]*`.

#### Two PRs touching one file are reviewed together, and the runtime half is worse

**#705 added a guard to `related-page.ts` as `return true`; #714 changed that function's return type to
`string | null`.** Each passed Gate 1 on its own branch; merged, they left `main` failing `TS2322` for
five consecutive commits. **Before merging into a file another queued PR also touches, diff the two
against each other, not just against `main`.**

**The runtime half is often worse than the type error.** `updatedPath` became the boolean `true`, so a
list gained an entry that a `p.endsWith('.md')` filter drops **silently**. A red type check is the lucky
outcome; the same mistake in an untyped position ships unnoticed.

**A push-triggered CI failure on `main` has no surface.** `push: branches: [main]` worked as designed and
five runs reported `failure` with no PR page carrying a red mark. **Coverage is not visibility.** Verify
by query: `gh run list --branch main --limit 5 --json headSha,conclusion`.

**A released milestone never receives new open items.** A released milestone is closed to new work by
definition, and the scale of a PR is a code-size observation rather than a release-window argument.

#### The remaining one-liners, each still load-bearing

- **A graceful-degradation path must name exactly which error it swallows.** `catch { /* no evidence */ }`
  converts auth failures, rate limits and network errors into "the model found nothing". The narrow swallow
  re-throws cancel and everything unrecognised, counts the failure, and degrades last.
- **The bundle is the authority on what is bundled — read the artifact.** Ten third-party packages were
  claimed and the shipped `main.js` held twelve, the two extra transitive two levels below anything
  `package.json` names. The generator now reads esbuild's own markers, and a test fails on disagreement.
- **An optional dependency a required feature needs is a silent capability hole.** It installs as a skip,
  nothing complains, and the error text blames something that does not exist.
- **Absence of evidence in vendor documentation is not absence of a constraint.** A research pass found no
  lockfile requirement in Obsidian's docs and recommended deleting it; the real constraint was in this
  repo's own `.npmrc` post-mortem. Internal post-mortems outrank external docs.
- **Test the mechanism before merging it.** A workflow was validated on the real branch in a throwaway
  worktree — failure reproduced, regeneration verified, idempotency proven by SHA-256 — then merged.
- **A machine-generated artifact read back as input is a view-as-data bug.** `build-graph.ts` parses links
  from page bodies without knowing the Related sections were written by the plugin itself, so the graph is
  largely a render of the ingest's own co-occurrence decisions.
- **The constraint may be in the prompt, not the architecture.** A shape that looked like an inevitable
  property of "one note → one star" was a literal instruction in `prompts/ingestion.ts`.
- **A log grep can identify the wrong CI step.** `gh run view <id> --json jobs --jq '.jobs[].steps[]'` is
  the only trustworthy source for which step failed.
- **Two rewrites are guarded and two are not.** `merge-page` and `related-page` go through `guardBodyRewrite`;
  `mergeDuplicatePages` and `resolveContradiction` do not. The next person touching either reads the review
  comment first.
- **DocTpoint's write-audit methodology is the best bug-discovery instrument this project has.** Park the
  previous version before every write, then compare. It surfaced three data-corruption classes no fuzz test
  would find.
- **`shazam_verify` after every edit is a hard requirement, markdown included.**
- **A slash command can move the working tree under you.** `/review pr <N>` checks the PR out locally, so
  the session's branch silently changed mid-edit and the next anchor failed to match. **After `/review`,
  check `git branch --show-current` before editing**, and treat a suddenly-unmatchable anchor as a branch
  signal rather than a text problem.
- **A retry loop whose *read* is unreliable duplicates the write.** Five identical APPROVED events landed
  because the guard re-read the reviews list after each attempt and that read was itself empty. **Loop on
  the read alone** — write once, then poll the read until it answers.
- **Two providers with the same wire format are still two providers.** A four-package upgrade is four
  MAJORs plus wire behaviour across 29 files; a contributor having done the work is not the same as the
  work being safe.
- **A 404 on a low number near the current maximum is "not yet", not "does not exist".** One check returned
  404 and the same number was a live PR the next day. Say which one you checked and when.
- **A PR with no CI status may be waiting for maintainer approval.** Five runs sat in `action_required` and
  the absence read as "CI is broken" or "the change is fine"; `gh api 'repos/.../actions/runs?status=action_required'`
  lists them and `POST .../runs/<id>/approve` releases one.
- **A push to a fork PR goes to the fork, and its ref name is not your branch name.** `git push origin
  pr-687:refs/heads/<their-ref>` printed `[new branch]` — success, zero effect — and created a stray branch
  in **our** repo. `git ls-remote --heads origin <ref>` returning nothing is the tell.
- **A green `gate:1` is not evidence that CI will be green.** `main` was red for weeks on `pnpm audit` and
  nothing in the tree caused it; three PRs merged on a green local gate against a red CI. The only signal
  that the two gates differ is CI's colour.
- **Two test doubles were more forgiving than production, which is why both defects stayed hidden.** Check
  what the double forgives before trusting a green test on a write path.
- **Compare page identity, not path spelling** — and the read/delete asymmetry is why it matters: a string
  compare caught the literal form and missed the aliased one.
- **Read the prompt before writing the matcher.** A reference-list detector broke because it matched a fixed
  set of heading names while the model wrote whatever the prompt asked, in the answer's language.
- **`merge-then-label` works but verify per item, not per batch** — GraphQL EOF flaked a 3-of-5 batch verify
  and the remaining two needed an individual retry.
- **Zero-file-overlap across a same-author wave is one command and worth running** before choosing a merge
  order: confirming the file sets are disjoint rules out cross-PR conflicts without a rebase.
- **Merge-stack conflicts on shared files are the norm for same-author waves, not the exception.** Keep both
  sides for complementary changes, then force-push to the fork.
- **`listModels()` has four implementations and three of them are literal `return []`.** A "an empty array
  silently passes" finding must check which implementation the caller reaches.
- **A call-graph tool's orphans in `tools/dev-instrument/` are live and must not be "fixed"** — esbuild
  plugin methods, first-class functions, object-shorthand exports.
- **A word list is the wrong shape for a rule that must hold in fourteen languages.** The principle that
  replaced it — read the string from the locale table — is what made the fix durable.
  `#827`'s root cause was in the scanner, and the first answer ("it cannot be fixed there") was wrong.
- **Explaining a technical dispute twice is part of the work, not a failure of the audience.** The signal
  is not "did they understand the code" but "can they make the decision". If a summary does not end in a
  choice the reader can make, it is more of the dispute.
- **`converged with the maintainer`, written 37 minutes after asking for dissent, is a false record rather
  than an optimistic one** — and the damage is that the record then outranked the dissent: the work was
  built against "settled" while the objection sat unanswered in the thread the record pointed at. **The only
  evidence a decision is a decision is a reply.** Absent one, the word is `proposed`.
- **A duplicated fix is a decision, not a queue entry.** Two PRs fixing one bug in two shapes is a choice
  about which property is worth more, not a merge of both.
- **This environment's reads are intermittently empty, not wrong.** A blank read is a retry, not a fact;
  `gh api repos/.../pulls/<N>` is more reliable than `gh pr view`.

---

## Hermes cross-reference (2026-08-30) — the standing judgments

A cross-read of `NousResearch/hermes-agent`'s bundled `llm-wiki` skill, triggered by #575 and #220.
Two findings were executed that week: **#575** (`merge` contained "contradicts", so
`strategy: "contradictory"` was unreachable) and **#577** (`contentHash` read back, drifted sources
flagged, report-only). Hermes' PR #13700 had reached both independently, which is what made them
worth acting on rather than debating.

| Where we differ, deliberately | Why |
|---|---|
| The fingerprint lives on the derived `wiki/sources/*.md`, never on the user's note | the plugin never writes user notes; `hashBody(extractBody())` is body-only either way, so it cannot hash itself |
| A `Mentions:` block, not paragraph-level `^[raw/…]` markers | parses more reliably for an LLM, and already satisfies human traceability |
| Contradictions stay a structured record | never LLM-readable prose |

| Judgment | State |
|---|---|
| Drift detection is intrinsic to wiki-mode | `contentHash` + read-back lint is a requirement of the pattern, not a feature of it |
| Auto-revise on drift is harmful | report it, route it to the user; never auto-re-ingest or auto-revise |
| #220 Tier 2 (recency ≠ correctness) | open by design — "newest wins" collapses editorial disagreement into recency |
| #220 Tier 1 (`supersedes:` frontmatter) | deferred, not dropped; its contract waits on #577 |
| #220 Tier 3 (review-queue UI) | product surface — a MINOR design discussion, not a fix |

## Release cadence (since v1.20.2)

- v1.20.2–v1.24.x: PATCH cadence every 1-2 weeks, occasional MINOR (v1.24.0)
- v1.25.x: 11 PATCH releases in 6 weeks (eucher-era hot-fix cadence)
- v1.26.x: 5 releases (v1.26.0 MINOR + v1.26.1–v1.26.4 PATCH)
- **v1.27.0 MINOR** ships 2026-08-27; **in** v1.27.x PATCH (wave A 09-02: 12 PRs; wave B 09-04: 9 PRs; next release after #569/#607 or community PRs land)

MINOR cadence is roughly every 3-4 PATCH releases or when an architect-level
contributor lands a ≥5-PR cluster. Decision documented in AGENTS.md "PR merge
workflow".

---

## Where to look

- **Project standards & process:** [AGENTS.md](./AGENTS.md) (canonical; the historical [CLAUDE.md](./CLAUDE.md) is now a pointer stub only)
- **Roadmap & planning:** [ROADMAP.md](./ROADMAP.md)
- **Per-version history:** [CHANGELOG.md](./CHANGELOG.md)
- **Contributor guide:** [CONTRIBUTING.md](./CONTRIBUTING.md)
- **Architect-level attribution:** [NOTICE](./NOTICE)
- **Release workflow skill:** `~/.agents/skills/obsidian-plugin-release/SKILL.md` (canonical; legacy aliases `~/.claude/skills/...` and `~/.pi/skills/...` still resolve)
- **Durable rules and current state:** this file ([MEMORY.md](./MEMORY.md)). No per-agent private memory directory is maintained in the repository.
- **History moved out of the live sections:** the appendix at the end of this file holds the four design records and the dated sessions, compressed to what a reader can act on. None of it is current state.

---

**Maintainer:** [@green-dalii](https://github.com/green-dalii) ·
**Repository:** [GD4AI/obsidian-llm-wiki](https://github.com/GD4AI/obsidian-llm-wiki)

---
## Appendix — shipped designs and dated sessions, compressed

896 lines of history sat here until 2026-12-07: four design records (verbatim reproductions of shipped
work) and eight dated session blocks. **They were compressed in place rather than moved, because moving
a block is not a revision** — the new file is a second place to maintain and the words are unchanged.

What survives is what a reader can act on: **each decision's verdict, and the one measurement or
objection that decided it.** What is gone is the walk: the phase plan already executed, the code
line numbers (all stale), the merge narrative, and the incidents a rule in §"Lessons learned" already
carries. The full text is in git — `git show 3c5686fb:MEMORY.md` — and in the issues each record names.

### Design record — cross-source relations (#729)

**Verdict: the read side shipped in v1.28.0; the write side is held.** Four PRs on 2026-10-14 (#837
read-side core, #841 write-side shaping, #842 the `legacyScorer` switch, #840 docs), plus #843/#844
for the term-index cache. The strict layer now reads 0.45–0.48 at r@10 on test8 and 0.32–0.36 on
test10, up from 0.000 for a lexical channel without the body.

**The premise holds on `main`:** ~95 % of edges are intra-source and 9 in 10 pages have no cross-source
incoming link. Measured twice, stock code, July 2026 and the rebuild.

**Three findings that reopened the original plan, and each changed a phase:**

| Finding | Why it matters |
|---|---|
| Acceptance criterion 1 cannot fail | M0 creates cross-source edges by definition, so the intra-source share must fall whether the pairs are useful or not. Success has to be measured at the reader |
| M0 decides by tie-break, not by signal | 80 % of the top-3 cuts fall inside a group of equally scored candidates, median 12 in the group; 79 % of chosen entries rest on one shared target; titles beginning "A" are 9.1 % of pages but 17.1 % of chosen entries. A repeatable arbitrary cut is worse than a random one |
| The root cause is named and left in place | `prompts/ingestion.ts:33` still asks the intra-source question, and the names it volunteers beyond the source land as dead links through `related-shaping.ts:140-141` — a prior-driven path running in the open, unmeasured |

**The tie-break was fixed 2026-11-02:** equal scores order by `1/(1+incoming)` target weight, and one
shared target is no longer a relation (`minShared = 2`). The alphabet bias is gone; what remains is
same-source pairs (#1017) and is recorded under that issue.

**Decision rule, pre-registered before any number existed** (so the run cannot be read afterwards in
whichever direction it lands): paired Recall@K E against C′ must be higher on ≥ 15 of 20 with ties
counted as not higher (13 of 20 gives p = 0.263 and decides nothing; the smallest count under 0.05 is
15, p = 0.041); blind preference ≥ 15 of 20; cross-source share of loaded pages ≥ 3× C′ **and** ≥ 1
cross-source page per answer. **Rejection is criterion 3 failing** even when 1 and 2 pass.

**Two constraints bind Phase 2 today, and neither is in the issue.** `RELATED_BUDGET.siblings` must
**not** be read yet — it is 3/3/2/1/3 where every granularity currently gets a flat 3, so consuming it is
not behaviour-preserving; Phase 0 shipped it unread on purpose. And `keepFrom` (`related-sections.ts:124`)
**keeps existing entries in front**, so neither reserved nor additive allocation reaches an existing vault
without a migration — Phase 2's pass conditions are not testable on a rebuild until that is decided.

**The cross-source column is a ceiling, never a quota:** a page with no cross-source candidates is not made
emptier by the feature.

**The five-arm pass has never run.** The premise measurement ran; the blind evaluation needs a person
who does not know which arm is which. That is the whole reason #781 is held.

**Numbers that are not `main` baselines, so do not quote them as one:** "676 dead related entries on
870 pages" is a stock control run on 136 notes, alphabetical; the rebuild's own count is 374 on 2,135
pages (5 %); "Related cap of five, zero violations" is the local stack, and `main` has no cap at all;
the micro-embedding dedup figures are an opt-in local build.

**Why not embeddings, once and for all:** "zero-embedding graph retrieval" is a load-bearing identity
claim in the README badge, the SEO intents, the competitor table and `docs/MODEL-GUIDE.md`. It is also
a model-dependent dependency paid by every install, including users who chose this plugin because it
runs fully local. Reopen only if the lexical residual proves material *after* the floor is raised.

### Measurement record — the query side, 2026-10-16

**The answer-path scorer ships.** `pprCascade` called `lexMatch(query, pages)` with no tables, so the
BM25F branch had no production caller and the hand-tuned weight table scored every answer.
`PPRCascadeOptions.tables` carries them now. Measured **after** the segmentation fix, not before:
@DocTpoint measured the BM25F branch returning no page at all for 深度学习 while the weight table
returned the right one, so wiring it earlier would have been a regression on exactly the vaults this
plugin is used on. Gain: +0.013 to +0.033 r@20, small and positive on both Chinese vaults.

**The production vault reads nothing like the test vaults.** Baseline r@10 is 0.152 against 0.504–0.645
on the test corpora, three to four times lower, and the expansion's gain there is +0.030 against
+0.078 to +0.130. Every relative comparison survives; every absolute figure is a property of a small
generated vault, not of the plugin in use.

**Three defects in the measuring tool itself, each caught by reading a number rather than the code:**

- **`--limit` sampled the FIRST n questions in page order.** The production vault's first pages are
  entities whose index summary is a type label (`- 类型: 产品`), so the first 400 questions were
  literally `"类型 产品"` — it read 0.007 where an even stride sample gives 0.152. A 20× error.
- **The cross-source rule counted unmarked pages as a different source.** `a.sourceSlug !==
  b.sourceSlug` treats `undefined !== 'some-source'` as true, so a pair with one marked side counted —
  2,967 pairs on the production vault alone. Under the strict rule the CROSS baseline sits **below**
  the ALL baseline on all four test vaults, which restores the premise the work was opened on. I had
  briefly concluded from the loose rule that the premise was wrong.
- **The tool that empties the list it is sampling reports a data problem.** `run-expansion-eval.mjs`
  did `const sampled = stride > 1 ? filter(...) : questions; questions.length = 0; questions.push(...sampled)`,
  so at `stride === 1` — every run without `--limit` — `sampled` WAS `questions` and was emptied before
  it was spread. It reported zero questions. **That message was the real defect**: it named the corpus.

**The production vault's 25.1 % `source:` marker coverage is its age, not a write-side defect.** A
true cross-source pair needs both sides marked, so a 400-question sample yields 15 such pairs — no data,
not a zero. `test10` is the control: regenerated through the current generator it reaches 96.6 %, and
its only 12 unmarked pages are its 12 source notes, which cannot link to themselves.

**The context has no total budget, and that pass only bounded its growth.** The summary cap is
`MAX_PAGE_CONTENT_CHARS / 3` per page, so 20 pages carried 85,320 characters of summaries before
anything was added. **No constant governs the assembled context at all** — `TOKENS_QUERY_ANSWER` is the
answer's budget.

### Design record — write path and page index (#603 / #662)

**Verdict: shipped as #748, #750, #757. The gate is now three declared layers, not one funnel, and the
page index is updated by its writer rather than invalidated around it.**

**The gate bundled four concerns, and callers want different subsets:** pollution correction; heading
and provenance normalisation; IO with retry and path resolution; notification and cache invalidation.
It offered "all four" or "none", and nothing between.

**The decisive evidence was already in the codebase.** A comment at the PDF sidecar documented a
deliberate bypass — going through the gate "would fire `onFileWrite` + `invalidatePageCaches`, which
could trigger auto-ingest cascades if the source folder is watched". One gate for every write is the
wrong shape, because concern 4 is sometimes actively harmful.

**Both issues enumerated the violations inaccurately, and re-measuring found the real shape:**

- #603 claimed six bypassing writers and **`log-writer.ts` is not one** — it goes through the gate.
- #603 missed `lint/fix-runners.ts`'s two `vault.adapter.write` calls, which sit below Obsidian's own
  eventing and are the worst mechanism in the tree; `markPageComplete`, which writes a page's
  frontmatter outside the engine's own gate; and `preparation.ts:68`.
- #662 claimed eight direct importers of `getExistingWikiPages`; `contradictions.ts:37` does not exist,
  so the count is **7**. It also missed `wiki-engine.ts:1104` calling the module function directly,
  bypassing the engine's own cached wrapper — **the same self-bypass pattern in a second subsystem,
  which is the real finding: the engine does not consistently use its own front doors.**

**`pageGuard` is harmful for a log, not merely meaningless.** Slice 2 measured it: `LogWriter.pageLinks`
builds links from real page paths, so `concepts布局优化` is written as `[[concepts/concepts布局优化]]`
(correct), and the guard's path-prefix repair rewrote it to `[[concepts/布局优化]]` — a dead link. So
the guard became a separately declared layer rather than a superset.

**Two findings from the shipped slices, both about tests rather than about the gate:**

- **A test was passing on a race.** `wiki-engine-ingest.test.ts` asserted a created file's content
  equalled the raw input, which also excluded the `generation_complete` stamp — and that only held
  while `markPageComplete`'s fire-and-forget write lost the race. The split added one async frame and
  it started failing. Replaced with a stronger pair (content present *and* stamp present), not relaxed.
- **A test protected a behaviour production no longer had.** `write-gate-layers.test.ts` claimed to
  protect "pollution correction outside the content folders" while writing through `createOrUpdateFile`,
  which production **no longer uses for the log**. The behaviour was gone and the test still passed.

**Evaluated and not taken: `app.metadataCache.resolvedLinks`.** Zero disk reads and updated on write, and
my first reason for rejecting it was wrong (`wiki-engine.ts:505` already reads `getFileCache`). Not taken
because its shape differs from the query path's PPR graph, which the record says to reuse.

**Mutation testing scoped the gap precisely:** disabling the guard call failed exactly 4 wiring tests
while all 10 pure-unit tests stayed green — the same split that made the #736 gap invisible.

**A global regex keeps `lastIndex` between calls.** Both pollution patterns carry `g`, and the inline
form was safe only because it rebuilt the literals per call; hoisting them to module scope would make
every **second** write skip its correction.

### Design record — the streaming fallback (#741)

**Verdict: shipped in two steps.** Step 1 records a cross-origin failure per origin and warns once per
origin per session on `console.warn`; step 2 gives desktop a streaming transport (`node:https` behind
the `Platform.isDesktop` early-exit guard) for those origins. **Mobile is unchanged and that is the
end of it**, not pending work.

**The classifier was a proxy for the wrong variable.** The capability required is "this method + URL +
header set is permitted cross-origin by this server" — a server-side property per request. The code
decided on `isLocalBaseURL(url)`, a client-side property of the host. That proxy was approximately true
when the population was **bimodal** (cloud hosts returned `ACAO`; local servers returned nothing), and a
bimodal population hides proxy errors.

**Extending the host list cannot fix it, and not because of maintenance burden — it is a type error.**
A preflight succeeds only if the server echoes every name from `Access-Control-Request-Headers`, so the
outcome is a function of `(host, method, header set)`, and the header set became **user data** with the
free-form custom-headers field. A table keyed on host cannot represent a function of two variables.

**In production the fallback is unobservable**, which is why it took so long to find: the `TypeError` is
caught deliberately, every diagnostic is `console.debug`, the production build neutralises
`console.debug` as `main.js`'s first statement, and `requestUrl` is an IPC call that does not appear in
DevTools Network at all. **An empty Network panel is not evidence nothing was sent.**

**#736's `User-Agent` premise was inverted, and so was its reason.** It is not a fetch-forbidden header
— the Fetch standard removed it — but Chromium implemented that and then reverted it. The correct
statement is *spec-permitted, Chromium-policy-suppressed*, so the plugin's identity reaches the wire
**only on the `requestUrl` branch**, which is exactly the hosts that are not the default.

**Electron's `net` was rejected on paper-perfect grounds:** Chromium's stack, therefore proxy-aware and
streaming. Its documented process list is "Main, Utility" and a plugin runs in the renderer. That is why
`node:https` is all that is left, even though it cannot see Obsidian's proxy configuration.

**The pattern to reuse:** when a fallback transport has a known environmental failure mode, remember the
failure rather than predicting it — record it per origin, then let the old transport take over.

### Design record — #701's premise does not hold

**Verdict: deferred pending a product decision, and the deferral is about the premise, not the code.**
#701 writes a `wiki-ingested:` marker into the user's own source notes.

**"This note has been ingested" is a derived fact, so it has three possible homes**, and the middle one
is where it already lives: plugin state (survives neither a reset nor deleting the wiki), **the wiki's
own artifact** — `wiki/sources/*.md` carrying `contentHash` — and the user's note (survives both).

**Both cited failure modes are already handled.** When `ingestedHashesCache` expires, `buildIngestedHashes()`
**recomputes the set from the wiki pages** — the cache is not the record. And a note re-added under a
different name is already deduped, because `hashBody` is FNV-1a over the trimmed, whitespace-normalised
**body only**: no path, no filename, no frontmatter. **No case was found that the marker fixes and the
hash does not.**

**Two problems the marker introduces.** It writes a derived fact into the user's input, against
`README.md`'s promise that "the plugin modifies nothing in your original notes"; and its failure mode is
also the user's main recovery action — deleting a source page is how someone forces a rebuild, which the
hash cooperates with and the marker opposes. **A second source of truth does not stay in agreement.**

**What would reopen this:** a specific, demonstrated case the hash mechanism misses — an observation,
not a reasoning chain.

### Dated sessions — what survives

Eight session blocks (2026-09-04 → 2026-10-29) plus two ROI work lists were the live state for a few
days each. Their rules are in §"Lessons learned"; their incidents are in the issues they name. Three
things survive here because no rule captures them:

**The merge mechanics that are still load-bearing.**

- **A push dismisses an approval, because the ruleset says so.** `ruleset 16884813` carries
  `dismiss_stale_reviews_on_push: true` inside its `pull_request` rule; the repository-level attribute
  reads `null`, which is why checking the repo settings finds nothing. Commit everything, push once,
  then ask for review.
- **The bypass endpoint does not exist.** `GET`/`PUT` on `/rulesets/{id}/bypass_actors` return 404. Read
  the whole ruleset, set `bypass_actors`, `PUT` it back, merge with `--admin`, restore `[]`, and compare
  all six fields against the snapshot.
- **Two shapes work and a third is not needed.** `{"actor_type": "OrganizationAdmin", "role_name":
  "admin"}` succeeds; `RepositoryRole` wants a numeric `actor_id` and is refused with 422 whatever you
  send. Three rejected payloads is not a proof the fourth is impossible.

**What was never verified, so a continuation must not assume it.** #886's `CHARS_PER_TOKEN_OTHER = 2.6`
is fitted on Chinese vaults only, where Latin characters appear as wikilinks and paths. #879's fail-open
direction is deliberate: a throwing `isUserIgnored` means "not excluded". #855's real follow-up rate rests
on 7 turns — a shape, not a rate. #916's gateway was never reached; what was reproduced is the plugin's
behaviour given that body. #914's cause was read, not reproduced.

**Operational notes that cost time to rediscover.**

- **Never run a long measurement in the foreground** (`nohup … & disown`, then poll the log), and size
  it first: `selectPprSeeds` costs ~0.33 s/query on 172 pages and **~4.3 s on 2,141** — the cost is the
  graph, so a 12,013-question set on the big vault is 14 hours.
- **Gate 1 takes over 30 minutes** and times out in the foreground. Do not switch branches while it runs:
  the suite reads the live working tree.
- **A branch from a stale `origin/main` fails `third-party-notices.test.ts`** after any dependency merge,
  because `node_modules` is fresh and the bundle is not. Fetch and rebase first.
- **Scan the commit range for foreign trailers before pushing**, not just the PR body — a branch built on
  a dependabot branch carries that branch's `Signed-off-by`.
- **The production vault path is `/Users/greener/Documents/Obsidian Vault/wiki`** (2,141 pages), but its
  `wikiFolder` setting is `test10`. Check `data.json` before quoting either as "the production vault".
