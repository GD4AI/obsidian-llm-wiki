# LLM Wiki Plugin Project Development Standards

**Last Updated:** 2026-12-03

**Current state pointer:** [ROADMAP.md](./ROADMAP.md) holds the active plan and the decision queue; [CHANGELOG.md](./CHANGELOG.md) holds shipped history.
AGENTS.md is the single canonical source and carries process standards only; the historical mirror at `CLAUDE.md` is now a pointer stub to this file, and all new content goes here. **Latest shipped:** v1.33.0 MINOR (2026-12-03, 5,964 tests / 423 files). v1.32.0 MINOR (2026-11-17, 5,654 tests / 413 files).

## 🗣️ Communication standard — write so the reader can decide

Use **ASD-STE100 Simplified Technical English at about 80% strength** in every reply to the maintainer. Keep the meaning exact. Drop the ceremony.

The maintainer reads a reply to make a decision. A dense reply hides that decision. A clear reply lets them answer in one reading.

| Rule | Write this | Not this |
|---|---|---|
| One idea per sentence | Stop at about 20 words. | Chain four clauses with dashes and semicolons. |
| Active voice | "The guard reads the raw field." | "The raw field is read by the guard." |
| One word, one meaning | Pick one word for one thing, then reuse it. | Call the same thing a guard, a predicate, a check, and a gate. |
| Verbs, not nouns | "The code strips the tags." | "Tag-stripping behaviour occurs." |
| No idiom or metaphor | "This breaks the LMStudio case." | "This is a footgun", "whack-a-mole", "the hole". |
| No hedge | "I did not measure this." State what is measured. | "probably", "seems", "arguably", "should be fine". |
| Numbers, not adjectives | "8 commits touched this file." | "many commits", "a lot of churn". |
| Symbols are labels | State the fact in words, then mark it `✓` or `✗`. | Let `✗` carry the meaning alone. |
| Show the trade-off | Name each option and its cost. | Present one option as obviously correct. |

**The 20% you may drop:** the full STE-100 dictionary and its approved-word list.
The project keeps its domain terms (`slug`, `frontmatter`, `Gate 1`), and explains each one in plain words the first time it appears in a reply.

**This applies to every reply to the maintainer, in any language.** For Chinese: keep sentences short.
Put one idea in each sentence. Avoid 成语 and unusual compounds. Prefer the common word.

## 🛡️ Six-Gate Quality Closure

| Gate | Constraint | How |
|------|-----------|-----|
| **1. Code correct** | `pnpm lint` 0/0 + `pnpm arch-check` clean + `npx tsc --noEmit` 0/0 + `pnpm typecheck:tools` 0/0 + `pnpm build` clean + `pnpm test` all pass + `pnpm css-lint` 0 | Six-Gate script (build BEFORE test — see §"Gate 1: Six-Gate automated") |
| **2. No side effects** | Call-site audit + data flow + state mutation + error propagation | Structured review |
| **3. No breaking changes** | API/Schema/File format/Default behavior/Command IDs/Obsidian API | Breaking-change matrix |
| **4. No performance regression** | CPU/memory/IO/network/token — 5-dim written assessment | `/review` (pi-review) + Gate 4 table |
| **5. Docs complete** | 10 READMEs + ROADMAP + AGENTS + CHANGELOG + memory | pre-release-gate |
| **6. Release clean** | Supersets 1-5 + TOC + i18n + Release Notes + Contributors + git hygiene | pre-release-gate |

### Gate 1: Six-Gate automated

```bash
pnpm lint && pnpm arch-check && npx tsc --noEmit && pnpm typecheck:tools && pnpm build && pnpm test && pnpm css-lint
```

All seven must pass, and the checks are complementary, so one tool passing is not enough: ESLint checks style, `arch-check` checks the import graph (`scripts/arch-check.mjs`, added by #927 — it fails by name on a new cycle or a new `core/` → upper-layer edge), TypeScript checks types, `typecheck:tools` checks the instrument tree under `tools/dev-instrument/tsconfig.json` — a separate program the root `tsconfig` does not include, which stayed broken on `main` because nothing ran it (#1022) — and css-lint checks Obsidian review compliance. Never use `@ts-ignore` or `eslint-disable` to silence a failure.

**Order is non-negotiable**: `pnpm build` MUST run before `pnpm test`.
The suite reads build artifacts — `src/__tests__/llm-sdk/openai-codex/openai-codex-loopback-flow.test.ts:39` reads `main.js` to assert the esbuild bundle shape — so a test-first run fails with ENOENT on a fresh clone. Local Gate 1 usually has `main.js` from a prior `pnpm build:dev`, so the bug was missed before PR #487's first CI run on 2026-08-18.

**Bot alignment (pre-release):** local `pnpm lint` ≠ Obsidian review bot. Bot runs newer `eslint-plugin-obsidianmd`. Before each release:
```bash
LOCAL=$(node -p "require('./node_modules/eslint-plugin-obsidianmd/package.json').version")
LATEST=$(npm view eslint-plugin-obsidianmd version)
[ "$LOCAL" != "$LATEST" ] && pnpm add -D "eslint-plugin-obsidianmd@$LATEST" && rm -f pnpm-lock.yaml && pnpm install && npm install --legacy-peer-deps --package-lock-only && pnpm lint
```

### Gate 2: No Side Effects

For each modified function, trace: **call-site audit** (`grep -rn "<fn>" src/`) → **data flow** (input origin → output destination → side effects) → **state mutation** (concurrent safety? overwrite vs append?) → **error propagation** (new error paths caught by all callers?). Deliverable: 3-5 sentence assessment.

### Gate 3: No Breaking Changes

| Dimension | Check | Pass criteria |
|-----------|-------|---------------|
| API signature | `git diff` + `grep` | All call-sites updated; no new required params without defaults |
| Settings schema | `types.ts` + `settings.ts` | New fields have defaults; removed fields ignored |
| File format | Generation templates | Old files load without error |
| Default behavior | Constructor / config init | Old behavior preserved unless opted in |
| Command/setting IDs | `grep` for IDs | IDs unchanged |
| Obsidian API | `manifest.json` | `minAppVersion` >= current |

Deliverable: "None detected" or specific migration plan.

#### Which of the three numbers moves

Added 2026-10-27, when v1.29.0 raised the question of whether the next release should be 1.30.0 or 2.0.0. The answer is a rule, not a feeling about 30 being a large number — SemVer has no ceiling on the minor field.

MAJOR means an incompatible change. This plugin ships no API that another plugin consumes; Obsidian loads `export default LLMWikiPlugin`, and `createLLMClient` is used by the in-repo `tools/` only. So the contracts that can break are four: `data.json`, the generated wiki files, the command and setting IDs, and the Obsidian version floor. `grep -i BREAKING CHANGELOG.md` returns nothing across 1100+ lines, and CHANGELOG §1.25.0 says "No breaking changes since v1.0.0".

**Move to MAJOR only when one of these is true:**

1. **Wiki file migration.** Existing pages must be rewritten before the new version reads them correctly — frontmatter shape, section labels, or folder layout.
2. **A `data.json` field that cannot be defaulted.** A removed or renamed setting whose old value would be silently misread.
3. **A command or setting ID rename.** It breaks hotkeys the user already bound.
4. **A behaviour removed with no way back.** Taking out the escape hatch — `legacyScorer` is the current example — without a replacement.
5. **The `minAppVersion` floor rises past a platform still supported.** A mobile floor bump is the usual shape.

Otherwise the minor field moves for user-visible capability, and the patch field for everything else. A release whose content is "the same product, better retrieval" is a MINOR however large its diff is; a release that makes somebody rewrite their vault is a MAJOR however small its diff is.

**`minAppVersion` is a real break and has never been labelled as one.** It rose five times (1.4.0, 1.7.10, 1.18.0, 1.25.2, and the 0.2.0 baseline), each shipped as MINOR or PATCH. A user on an older Obsidian simply cannot install the new version, which is a harder stop than most API changes. Any release that raises it now carries one line at the top of its CHANGELOG entry naming the new floor and who loses access — the version number does not have to change for that line to be required.

The condition is a rule, so the number is decided by evidence rather than by the minor field reaching a value that feels large. As of 2026-10-27 no MAJOR trigger has ever fired, and the two shapes that would fire one are already visible: #873 (user-defined page-type taxonomy and folder layout) and #902's Option B (user-declared sections). Both change what an existing vault must look like, which is trigger 1.

### Gate 4: No Performance Regression

Procedure: run `/review` on the change, then walk the dimensions below. On a regression, mitigate or escalate. If N/A, say so.

| # | Dimension | Project-specific signal |
|---|-----------|-------------------------|
| 1 | CPU | `O(n²) candidate generation` is known risk — do not regress |
| 2 | Memory | `thinkingControlCache` bounded by user count; `Map<string, PageMeta>` in `generateDuplicateCandidates` holds all pages |
| 3 | IO | `vault.read()` per page in loops is expensive |
| 4 | Network | `OpenAICompatibleClient.createMessage` should cache 400-fallback (Issue #245); lint dedup budget 500 |
| 5 | Token | Ingest 1-3K; lint dedup 100 × ~30 = 3K/batch; retries = full prompt |

**Deliverable** (mandatory in commit body — bare "no regression" is **not acceptable**):
```
## Gate 4: Performance

| Dim | Status | Notes |
|-----|--------|-------|
| CPU | ✅/⚠️/N/A | ... |
| Memory | ✅/⚠️/N/A | ... |
| IO | ✅/⚠️/N/A | ... |
| Network | ✅/⚠️/N/A | ... |
| Token | ✅/⚠️/N/A | ... |
```

### Gate 5 + Gate 6

Gate 6 supersets Gates 1-5 plus release hygiene. `pre-release-gate` skill (release Step 4a) re-runs Gate 1 + all Gate 4 dimensions (Gate 6 must re-verify perf at release time, not trust commit-time).

### ⚠️ Anti-patterns

- "The tests pass, so it's fine" → Tests only cover what you thought to test
- "It's just a one-line change" → Most dangerous
- "I'll add tests later" → Tests must accompany change
- "The PR review will catch it" → Reviewer has less context than you
- "ESLint passes, TypeScript errors are fine" → ESLint does NOT check type safety

## 🧪 Development Quality Closure (TDD + Planning)

Mandatory loop for every code change. This is a closure, not a checklist — each step depends on the previous.

```
1. Deep thinking    → What is the problem? Edge cases? Failure modes?
2. Plan             → Files to change, function signatures, side effects
3. Write test       → Failing test that defines expected behavior
4. Confirm RED      → Run test, verify it fails for the right reason
5. Implement        → Minimum code to make the test pass
6. Confirm GREEN    → Run test, verify it passes
7. Refactor         → Clean up; tests must still pass
8. 4-Gate verify    → lint + tsc + test + build + css-lint all clean
9. Six-Gate review  → side effects + breaking + performance + doc + release
```

**Tests required** for: any new exported function/class/module, and any new behavior branch (new if/else).
**Bug fixes** also need a test — the test reproduces the bug, and the fix makes it pass. A refactor with observable behavior change needs a test.
Tests optional for: pure config, type-only, docs. Pre-existing code with zero tests: add one test for the changed path first.

**Shell-test anti-pattern (2026-06-02, Issue #81):** tests that pass without verifying real behavior are **worse than no test**. Rules:
1. Cover ALL production code paths (inline vs multi-line, JSON vs YAML, etc.)
2. Assert content mutation, not just return values (`output !== input` AND `output` contains new content)
3. Re-scan assertion for idempotency tests (re-invoke detector on output)
4. Inspect actual output during debugging — don't trust GREEN without seeing it

Reference: [[feedback_tdd_standard]].

## 🔀 Git Branch Workflow (enforced since v1.20.2)

**Core principle:** Never develop directly on main. Main only accepts PR merges.

```
main (protected) ────► tag → release
  │
  ├── feat/xxx ── PR → review → merge
  └── fix/xxx  ── PR → review → merge
```

**Per-fix E2E handoff + explicit push approval (added 2026-08-14, post #456 incident):**

1. Branch from main (`git checkout -b feat/xxx` or `fix/xxx`)
2. RED test → GREEN fix → 4-Gate green (per TDD closure)
3. **Local commit** (`git commit`, no push yet)
4. **`pnpm build:dev`** → verify artifacts (`tail -1 main.js` ends with sourcemap; `console.debug` preserved; 3 output files exist)
5. **Report to user** — root cause + file:line + diff + test delta + 6-Gate table
6. **Wait for explicit "可以 push" / "push it" / "ship it"** before `git push` + `gh pr create`
7. **Wait for explicit "merge it" / "合并"** before `gh pr merge`

**Prohibited:** committing directly on main; pushing a PR without user confirmation; mixing unrelated changes; fragmented commits (amend instead).
**`git push` + `gh pr create` immediately after Gate 1 passes** must wait for the E2E handoff and explicit approval. **`gh pr merge` after PR created** must wait for the explicit signal.

**When to amend vs new commit:** fixing a problem in previous commit → `--amend`; new feature/fix → new commit; pre-release doc updates → can amend into version bump commit.

### ⚠️ Git Safety Protocol

- **NEVER commit or push without explicit user permission.** Non-negotiable.
- **NEVER auto-merge PRs.** Not even when Gate 1 passed in CI, or the fix looks "obviously correct", or user said "handle it".
- **Mandatory pre-merge workflow:** (1) The user must say "merge it" / “合并” before `gh pr merge`, cherry-pick or PR-creation.
  (2) `/review` runs on the PR diff. It is the `pi-review` extension; `review` is the command it registers, and it carries the modes the old pair needed separately.
  (3) Report findings as `file:line + concrete issue + suggested fix`, and do NOT modify the PR. (5) Wait for approval before any destructive action.
- **Bypass merges are for three cases only.** `rulesets/16884813` bypass is permitted when the PR is EXPLICITLY AUTHORISED by name, or the user has said "merge it" for that specific PR, or the change is DOCUMENTATION ONLY. Everything else — including work produced in the same session, including work the user asked to be BUILT — needs its own approval before it merges. Asking to build a thing is not asking to ship a thing. Caught 2026-10-14: a term-index cache the user asked for inside a "do P0/P1/P2" instruction was built and merged in one motion, and only the review afterwards found it went stale on body edits. Held for approval, the defect would have been caught before it reached main.
- **Dissent runs before the build, not after it.** When a design asks for dissent, the record must say "proposed" until the dissent has arrived and been answered. Recording "concluded" first and building meanwhile answers the dissent with momentum, and momentum is not review. Caught 2026-10-15 on #729: the issue asked for dissent at 10:42 UTC, #730 recorded the design as "concluded" at 11:19 and merged at 11:23 — thirty-one minutes, no comment on the issue in between — and seventeen PRs landed before the dissent arrived. The dissent then found that the mechanism it was asked to review picks by iteration order. Had the build waited, that finding would have cost a comment instead of a track. **Quick agreement is not review.** The right reply to "send dissent" is to hold the build until the dissent has run.
- **Approval is not the last gate — it is the first.** After the user approves and before `gh pr merge`, the change must pass an audit in four dimensions. Any FAIL blocks the merge and goes back to the user.

  | Gate | Question | Evidence |
  |------|----------|----------|
  | **1. Gate 1** | lint 0 / arch-check clean / tsc 0 / build clean / tests all pass / css-lint 0 | the six-command run, build BEFORE test |
  | **2. Side effects** | call-site audit, data flow, state mutation, error propagation | 3-5 sentences, per §Gate 2 |
  | **3. Breaking changes** | API signature, settings schema, file format, default behaviour, command IDs, Obsidian API | "none detected" or a migration plan, per §Gate 3 |
  | **4. Performance** | CPU / memory / IO / network / token | the Gate 4 table with measured numbers, per §Gate 4 |

  A PR that passes Gate 1 alone is NOT mergeable. Gate 1 checks that the code compiles and its tests pass; it says nothing about whether a cache goes stale, whether a caller now receives the wrong table, or whether a hot path got slower. The 2026-10-14 case passed Gate 1 with 4707 tests and still shipped a stale-index defect that only a side-effect audit found.
- **Anti-patterns:** "the PR is small, let me cherry-pick to local main first while we discuss" violates the workflow and creates commits ahead of approval.
  "Gate 1 passes, so I can `git push` + `gh pr create` immediately" skips the E2E handoff — see the #456 incident above.

### Maintainer tooling: two failure modes that read as something else (2026-09-13)

**`gh auth refresh` needs `--hostname` when not running interactively.** Without it the command prints **usage text**.
The real error (`--hostname required when not running interactively`) sits above the flags list, so it is easy to read as "the flags were wrong". Run the correct form in the background, so the device code is visible before the browser step:

```bash
nohup gh auth refresh --hostname github.com -s workflow > /tmp/ghauth.log 2>&1 &
sleep 10 && cat /tmp/ghauth.log   # → one-time code + https://github.com/login/device
```

The device flow needs the human; the code expires in ~15 min. Once authorised, `gh auth status` shows the added scope and the merge can proceed.

**A workflow-file merge reports branch policy, not the scope problem.** Merging a PR that touches `.github/workflows/*` fails with the message `the base branch policy prohibits the merge`. That message is not a missing requirement. Add `--admin`, or use the REST `PUT /pulls/<N>/merge` endpoint, to see the real cause: `refusing to allow an OAuth App to create or update workflow ... without 'workflow' scope`, HTTP 403.
The ruleset has no bypass actors (`rulesets/16884813`, "Protect main branch", active), so `--admin` does **not** bypass it. It only stops masking it. **The cause is that admin bypass needs a bypass actor to exist.** Adding a temporary one for your own user id makes `--admin` effective again, which is the own-PR merge path documented in [MEMORY.md §"PR self-approve & maintainer passby"](./MEMORY.md#pr-self-approve--maintainer-passby); it must then be restored, with `bypass_actors` re-read as the only accepted proof.

The variable is **whether the token carried `workflow` at that moment**. The shape of the change does not matter. #693 added a step and merged. #639 changed a step and sat on the wall. #698 added a trigger and sat on the wall. The two that failed were merged nine seconds apart, six hours after the one that did not. That is the signature of one unblocking event. So the error is the only reliable signal. Do not report a PR as merge-ready until one of the two paths has returned a merge commit.

### Per-PR discipline

For contributor PRs that need rebase after base-branch move: use `gh pr update-branch --rebase` — NEVER locally fork + push + create a new PR. See [[feedback_pr_merge_credit_preservation]].

A **bot** PR (Dependabot) has no contributor credit to preserve, so the fork-and-new-PR ban does not reach it — but its rebase route can be closed as well. When a lockfile conflict blocks `gh pr update-branch --rebase` (it answers `Cannot update PR branch due to conflicts`), re-make the bump on a branch from `main`: `pnpm add -D <pkg>@<ver>`, then `npm install --legacy-peer-deps --package-lock-only` in the project directory, then open the replacement and close the bot PR with a pointer to it. Verified on #1061 → #1068, 2026-11-29. The bot's own lockfile-sync job is skipped on a hand-made PR — its condition is `github.actor == 'dependabot[bot]'` — so run that command locally instead.

**Mandatory merge sequence (added 2026-08-18):** every merge MUST follow this exact order. Skipping any step is a procedural miss even when content review passed:

```
gh pr view <N> --json title,body --jq '.title, .body' | grep -inE '\b(closes?|closed|fix(es|ed)?|resolve[sd]?)\s+#[0-9]+'   # ← scan FIRST; every hit must be an issue you mean to close
gh pr review <N> --body "<file>"   # ← MANDATORY. Formal review event lands on the PR.
gh pr merge <N> --admin --squash --delete-branch   # ← ONLY after user said "merge it"
```

- **A PR body is not the commit-message file.** `git log` wants ~80-column wrapping. GitHub renders one newline in a PR or issue body as a **hard break**, so a wrapped paragraph arrives as a column of ~80-character fragments. Write the body with one long line per paragraph, and keep the commit message wrapped. The symptom returns when `--body-file` gets the same file that was passed to `git commit -F`; caught 2026-09-16 on #733.
  Check before posting — `awk 'length>0 && length<88' <body-file>` must return only markdown-structure lines (headings, list items, table rows), never prose.
- **Scan the body before merging.** A closing keyword needs no intent, and it does not have to aim at an issue. "Its fix #684" parsed as `fix #684` and closed **PR #684** one second after the PR carrying that sentence merged. The author never touched it, and the ROI board merged in that same PR listed #684 as an unblock-first item. Recover with `gh pr reopen <N>`; see MEMORY.md §"Issue close keyword".
- **`gh pr review --approve` (or `--request-changes`) MUST be posted BEFORE `gh pr merge`.** This lands the formal review verdict on the PR timeline. Downstream tooling (release notes, contributor credit, audit trail) reads that event, not the comments.
- For architect-level contributor PRs (e.g. @DocTpoint), per [[feedback_reply_brevity_for_architect_contributors]]: review body should be **decision + ≤5 sentences** + concrete `file:line` findings, not a long-form audit.
- **Post-merge audit trail:** if a `gh pr merge` ran without the matching `--approve` event (procedural miss, not content miss), immediately post `gh pr comment <N> --body <audit-note>` recording what was skipped. Do not rebase, re-merge or amend — the merge commit hash stands; only the audit trail is patched. Incident reference: PR #478 (2026-08-18, merge `2806d24`).
- Anti-pattern: "`gh pr merge --admin` doesn't enforce reviews, so I can skip --approve." Wrong — `--admin` bypasses the **requirement** rule, not the **review event** rule. Two separate audit surfaces.

**Reviewing PRs (added 2026-09-12, after #570):** a PR decided against is **closed** once the contributor has had a fair window to answer — roughly two weeks of silence.
The decision comment names in one line what would reopen it. An open PR states that merging is still possible; a closed one cannot collect a stray review at all.

**Filing issues (added 2026-09-17, after #735 / #736):** an issue whose premise is a *missing capability* must name that capability as its acceptance criteria. If it cannot, do not file it yet. Filing "X has no Y path" and then building Y in the next PR without linking them produces an issue that reads as unstarted work. The work is under review at the time. A PR body written in between even called the delivered capability "the open question" here.
Link at the moment implementation starts (`Closes #N` in the body).

**Reading an issue (added 2026-11-13, after #822):** an issue is its body **plus every comment**, and no decision is made from the body alone. Earlier comments routinely carry the facts that settle the question — #822's body is one sentence; its 2026-10-12 comment already held the accepted-format list, the MinerU gap and the position that Obsidian renders no EPUB. Two failures follow from skipping them: a reply that restates what is already there, and a decision that answers a question the thread answered months ago. Read the whole thread, then write **only what it does not already say**; if the new answer overlaps an old comment, edit the new one to point at the old rather than repeat it. The same applies to a pull request's review comments, not just its description.

When an issue's own analysis turns out to be wrong, **record the correction on the issue rather than editing it away**. The route that was not needed is information: it shows why the right one was cheap. #735 proposed a bespoke adapter; the bundled `@ai-sdk/openai.responses()` meant the work was a routing decision.

Every review submission MUST begin with the signal check:

```
gh pr view <N> --json labels,comments --jq '{labels: [.labels[].name], last_comments: [.comments[] | "\(.author.login) \(.createdAt[0:10]): \(.body[0:120])"][-3:]}'   # ← check FIRST
gh pr review <N> --body "<file>"   # ← ONLY when the check above returned no signal
```

Two ways to get that check wrong, both caught in review of its first version — take the last few comments from **any** author:

- `.[0:1]` returns the **oldest** comment, not the latest. Decisions arrive late, so it hides exactly what it looks for.
- Filtering on one account's login makes a decision written by any other maintainer invisible.

If a signal is present, post a short comment asking instead of a review. To undo a misfired review: dismiss it (`PUT .../pulls/<N>/reviews/<id>/dismissals`) and, if the PR is `wontfix`, convert it to draft via `convertPullRequestToDraft` (REST's `draft` field is GitHub-App-only; `gh` has no `pr draft`). MEMORY.md §"Declined PRs are closed, not left open".

## 📦 Development Workflow

```bash
pnpm gate:1                    # Gate 1: lint + arch-check + typecheck + typecheck:tools + build + test + css-lint (preferred)
pnpm lint && pnpm test && pnpm typecheck && pnpm build && pnpm css-lint   # WRONG ORDER — see §"Gate 1: Six-Gate automated"; build must precede test
```

`pnpm gate:1` is a composite alias added 2026-08-18; both forms are equivalent. Prefer `pnpm gate:1` for one-shot local verification.

### Gate 1 CI (added 2026-08-18)

`.github/workflows/pr-ci.yml` runs the full Six-Gate on every PR to `main` and on every push to `main`; the second trigger was added 2026-09-12. `arch-check` joined the CI job on 2026-11-06 — before that, the ratchet from #927 existed only in the local alias, so `main` was gated by five commands while the standards said six. A PR is green against the base it branched from, so a break that exists only in the merged pair is invisible until a later PR reports it.
Status check: `Gate 1 / Five-Gate`. Branch protection requires it (`strict: false`, `require_last_push_approval: false`) **by that exact string**, which is why the job name still says Five-Gate while it runs six: renaming it would silently unrequire the check instead of tightening it.

CI is a **defense-in-depth** layer on top of the per-fix E2E handoff manual Gate 1, which is still required before `git push`. CI does NOT enable auto-merge — explicit "merge it" / "合并" is still required per §"⚠️ Git Safety Protocol".

Obsidian Bot review remains a separate pipeline (not a GitHub status check); CI green ≠ Bot-approved. See `feedback_obsidian_bot_double_lint` for the double-lint invariant.

Lockfile-pinned install (`pnpm install --frozen-lockfile`) prevents `eslint-plugin-obsidianmd` drift between local Gate 1 and CI. The Bot alignment step at release time remains the final word on plugin version per "Bot alignment (pre-release)" under §"Gate 1: Six-Gate automated". `npm ci` is intentionally NOT used — the project pins `pnpm@10.14.0`, and pnpm `overrides` are flat, so npm cannot honor them per `feedback_pnpm_vs_npm_overrides_incompatibility`.

**Dependency pins live in two files, and neither package manager reads the other's (Issue #907).** `package.json` → `overrides` is npm's home; `.github/workflows/release.yml` builds the released `main.js` from the npm tree. `pnpm-workspace.yaml` → `overrides` is pnpm's home — #557 (`bd992f8c`) moved pnpm settings out of `package.json` because pnpm ≥ 11 stopped reading the `pnpm` field, and Gate 1 runs on the pnpm tree. Adding `pnpm.overrides` back to `package.json` works on pnpm 10 and would break on 11; do not do it.

**The npm tree is the one that ships, so `package-lock.json` is not removable.** Two facts at their real strength. **Verified here:** `.github/workflows/release.yml` builds the released `main.js` from the npm tree (`npm install --legacy-peer-deps` → `npm run build`), and `.npmrc` records that a lockfile resolved against the China mirror produced a `main.js` whose hash differed from the published asset, which demotes the review score. **Second-hand, not verified here:** that the store scanner rebuilds each release with `npm ci` + `npm run build` and byte-diffs it — reported by three plugins (`carrel` 0.10.3, `obsidian-voice` #74, `athena` 1.8.1) and consistent with the `.npmrc` warning, but there is no first-party source. **#907's Option B — delete the file — is rejected either way**, because without it npm re-resolves and the reproducibility `.npmrc` exists for is gone. `MEMORY.md §"Lockfile rule"` carries the same rule and the sources.

Two blocks in `src/__tests__/root/override-parity.test.ts` enforce the pin side, and they cover different failures. The first fails when the two `overrides` maps differ, naming the side you missed. The second reads `package-lock.json` and fails when a pinned package is installed zero times, more than once, at the wrong version, or from a tarball of another version. `copies > 1` is the duplicate-class problem that made `instanceof APICallError` stop matching, and it counts copies even when both are the same version — `new Set` on the versions would collapse those, which is how the first draft of this block missed it. `scripts/check-lockfile-sync.mjs` does **not** cover any of this: it compares the four dependency sections of `packages[""]` and ignores `overrides` entirely.

**What the second block does not claim.** `release.yml` runs `npm install`, not `npm ci`, and `npm install` reconciles `package.json` into the lockfile — so a release would pick up a new pin even from a stale lockfile. The guarantee is that the committed lockfile agrees with the pins, which is what a frozen install needs. Also measured: `npm ci` currently **fails** on this tree, because `@types/node@16.18.126` does not satisfy `vite@8.3.5`'s `peerOptional @types/node@^20.19.0 || >=22.12.0`; only `--legacy-peer-deps` resolves it. If the scanner uses plain `npm ci`, that is a separate shipping risk, and it is recorded on #907.

### Build modes

- `pnpm build` — **production** build (console.debug stripped, no sourcemap). For release.
- `pnpm build:dev` — **debug** build (inline sourcemap + console.debug preserved). When user requests local test build.
- `pnpm dev` — **watch** mode.

When user says "build local debug file for testing":
1. Run `pnpm build:dev` → outputs `main.js`, `manifest.json`, `styles.css`
2. Verify `main.js` ends with `//# sourceMappingURL=data:application/json;base64,...`
3. Confirm `console.debug` is NOT replaced

For full release workflow (commit + push + tag + release notes), use the `obsidian-plugin-release` skill. Canonical path: `~/.agents/skills/obsidian-plugin-release/SKILL.md`. Legacy aliases `~/.claude/skills/obsidian-plugin-release/SKILL.md` and `~/.pi/skills/obsidian-plugin-release/SKILL.md` still resolve. **Main branch is protected** — direct pushes rejected with `GH013`.

## ✅ Pre-Release Checklist

Use `obsidian-plugin-release` skill for the full workflow (Steps 1-8). Gate 1 must all pass before any commit. Pre-release hardening (lockfile regen, CI consistency, AI-SDK drift): [[feedback_build_verification_root_cause]]. Doc review sweep: `doc-review` skill (PASS/WARN/FAIL).

## ⚠️ Development Protocol: Plan First, Then Execute

**Before any significant change** (refactoring, new modules, prompt modification, architectural decisions, anything touching core engine files):

1. Present your plan — explain what, why, how
2. Wait for explicit user approval before writing code or committing
3. For multi-phase work: pause and report after each phase

**Exceptions** (no prior approval needed): trivial one-line fixes, running lint/test/build, reading files, documenting existing code.

Full protocol: [[feedback_development_protocol]].

## ⚠️ Editor Discipline — No Bulk Scripts for Code or Documents

Every change via `Read` + `Edit` — no sed/awk/python for code or document editing. (2026-06-11: a brace-matching Python script broke 3 sites that 4-Gate passed — wrong lexical block in `query-engine.ts`, unsafe `this: any` in lint modules.)

**Document editing rules (2026-06-24 post-mortem):**
- **Read before Edit — always.** Know exact 5+ lines context before constructing `old_string`.
- **Verify with `git diff`** after every multi-file edit pass (check unintended deletions).
- **grep alone is NOT sufficient** — grep tells you *where* a pattern exists, not what surrounds it. Always Read full context before Edit.
- **Verify idempotency** — surrounding content intact, no swallowed bullets, no broken headings.

**Large-function extraction — read, classify, write, then verify (2026-11-09, #932).**
A block of 400+ lines cannot be moved by scripted line slicing. On `runLintWiki` the first two cuts
worked because each block had one role. The third failed and was reverted: that block holds three
roles at once — lines the caller owns (`logReport`, `logLintFix`), preludes the callbacks share
(`runFixPhase`, the analysis summary), and the callbacks themselves. A slicer cannot tell them
apart, and the repair pass then patched the wrong occurrence and declared one const twice.
Fixed order: (1) read the whole block, (2) write down each line's role, (3) derive the parameter
list from that classification, (4) write the function in one piece, (5) golden snapshot, then the
full suite. Never `tsc`-guided trial and error at this size: the compiler names what is *missing*
and says nothing about what was captured wrongly.

## 📋 Karpathy Philosophy Compliance

- **Knowledge compounds** — query results flow back into wiki
- **Human-in-the-loop** — LLM suggests, user decides
- **Three-layer architecture** — Sources → Wiki → Schema
- **Incremental accumulation** — wiki is persistent, not one-shot

## 🎯 Python Zen Design Principles

- **Simple > Complex** — comment not framework
- **Flat > Nested** — linear code beats micro-methods
- **Solve when it hurts** — don't optimize before measuring
- **Explicit > Implicit** — function types ARE documentation

## 🌍 Internationalization

- **UI**: 14 locales (EN canonical + 13 translations: ZH/ZH-Hant/JA/KO/DE/FR/ES/PT/IT/RU/NL/PL/TH), 797 fields per locale. Locale list lives in `src/texts/`.
- **Wiki output**: 14 languages independent of UI + custom input option
- **Code**: English only, minimal comments
- **User-facing strings** = user language, not implementation language

## 📋 Git Commit Standards

English, conventional commits: `feat:` `fix:` `docs:` `refactor:` `test:` `chore:`

**Auto-close:** append `Closes #N` (or `Fixes #N` / `Resolves #N`) to commit body. NEVER use `gh issue close` or UI close — let the commit message do it.

**Author identity:** canonical `green-dalii <654534332@qq.com>`. NEW commits (incl. `--amend` and squash) MUST use lowercase canonical form.
**Maintainer commits DO NOT include any AI-generated trailer** — no `Co-Authored-By:`, no `Generated with`, no equivalent marker from **any** AI agent (Claude Code, Codex, Cursor, Pi, …).
AI tooling may assist authoring, but the commit's audit trail must read as a single human author (per [[feedback_co_authored_by_format]]). External contributors write their own trailers — preserve them verbatim on merge.

**A squash merge is how a contributor's trailer reaches a maintainer commit** (2026-09-20). GitHub's squash message concatenates the branch's commit messages, so any trailer on any branch commit lands in the squash commit. Its `author` is the **PR author**, not the merger. So the rule is "**read the message you are about to commit**", not "do not write a trailer".
Auditing `main` found three maintainer-authored commits carrying `Co-Authored-By: Claude Code`. All three are squash merges of his own PRs from 2026-08-30/31, and all three are unrewritable (protected `main`, released history). One is `e054012d` — *"docs: remove Claude residue from process docs; AGENTS.md becomes canonical"* — the commit whose subject is clearing Claude residue.
So before `gh pr merge --squash`, run the trailer scan against the **draft message**, not the branch. When the branch carries one and the contributor owns it, prefer `--subject`/`--body` (or edit in the UI), so the trailer stays off the merger's commit.

```bash
git log origin/main..HEAD --format=%B | grep -inE '^(co-authored-by|generated with|signed-off-by|assisted-by):'   # → must be empty for YOUR commits
```

**A maintainer-invoked `gh pr update-branch --rebase` rewrites the contributor's commit identity.** It rebases with the invoker's credentials, so every rebased commit keeps its `author` but takes `committer = maintainer`. Verified on #656 (2026-09-20): five commits went from `committer=Jan Heldal` to `committer=Greener-Dalii`.
Credit is not lost — `author` drives the contributors graph and `git log --author` — and a squash merge discards it entirely, so this is not a correctness problem. It is still a visible artifact on someone else's commits, and merging `main` into the branch leaves their identity untouched. Choose deliberately rather than by habit.

**Verify the commit, not the command.** A commit that reports success can still carry the wrong content. `git commit --amend -F <msg>` without a prior `git add` commits the *message* plus whatever was already staged, so a fix made just before it is left behind while the message announces it. That is worse than a missing commit: the description disagrees with the contents, so a reader who diffs the change concludes they misread, and the audit trail itself got corrupted.
Two habits close it — `git status --porcelain` must be **empty** immediately after every commit, and amending to change content means `git add` first (use `--no-edit` when the message is already right).
Confirm with `git show HEAD:<path>`, or re-read the branch from GitHub, rather than trusting the exit code. Caught 2026-09-17 on #736, whose body announced a preset-ordering fix its diff did not contain.

## 🔑 Key Design Decisions (rules + pointers)

The following rules are documented as **canonical references** (memory files / specific commits). Brief statement here; full detail in pointer.

### 🚫 Dead-code-as-docs policy (v1.26.0 Batch 4)

Dead code (exported symbols with zero production importers) has a **half-life of one release cycle**. Wire or delete before the next MINOR ships. Do not ship dead code across two releases. `pre-release-gate` Phase 2g enforces this. Hard rule: "ship it dead, wire it next release" = you've already lost — file the wire-up in the same PR or wait. Memory: [[feedback_dead_code_as_docs]].

### ⚠️ Settings panel scope rule (v1.26.0 Batch 2 lesson)

Two settings panels:
1. **LLM Advanced section** (`src/ui/settings-sections/advanced-section.ts`, gated by `advancedSettingsMode`) — `temperature`, `repetitionPenalty`, `forcePdfSupport`, `taskPolicies` (per-task output-mode/thinking spec, PR #525), `disableThinking`, `thinkingEffort`, `maxTokensPerCall` and `contextWindow` ONLY. The last four are the #904 group: thinking costs tokens, so the level and the ceiling that pays for it are one decision and sit together. `maxTokensPerCall` and `contextWindow` render in **both** modes, above the `custom` gate, because the output ceiling was already visible to local-model users before #904 and is not a sampling preference; switching modes must not hide it or reset it.
2. **Bottom "Advanced settings" panel** (`src/ui/settings-sections/advanced-settings-section.ts`, gated by `showAdvancedSettings`) — lint dedup thresholds, `maxConversationHistory`, `writePdfMarkdownToVault`, `slugCase`, `createWelcomeNote`, `lintDedupIncludeSources`, all per-source-file/UI/storage toggles.

**Hard rule:** when adding a setting toggle, decide FIRST which scope. LLM Advanced = LLM sampling + provider overrides ONLY. Everything else → bottom panel. Post-mortem: [[feedback_settings_panel_naming_collision]].

### ⚠️ Force-disable thinking (v1.26.0 Batches 2/6/7 + PR #411)

Use `enableThinking: false` on `createMessage` call. Layer 1 (`reasoningEffort: 'none'`) + Layer 3 (400-retry via `reasoning-strip-probe.ts`) + Layer 4 (prompt-level "do not reason step by step") cover all known backends. **Never write `thinking.type` or `chat_template_kwargs` into provider options on the openai-compat path today** — AI SDK zod silently drops them. Wire-body regression test: `openai-compat-request-body.test.ts` asserts `reasoning_effort: 'none'` IS on the body.

Per-call policy (PR #411 F5-B): source-analyzer parent (`source-analyzer.ts:386`) honors; **JSON-repair (`source-analyzer.ts:417`) does NOT honor** — repair needs reasoning budget to understand broken-JSON semantics, disabling produces structurally-valid-but-wrong content. Regression guard in `source-analyzer-thinking.test.ts` (inverted).

Full post-mortem chain (979s → 365s → 151s on 2141-page vault): [[feedback_force_disable_thinking_openai_compat_noop]] + [[feedback_force_disable_thinking_dedup_wiring]] + [[feedback_dedup_phase_halving_dead_code]] + [[feedback_dedup_phase_truncation_vs_empty_conflation]].

### ⚠️ LLM empty-response retry

v1.26.0 Batch 2 added empty-response retry + transient concurrency halving inline in `runDedupPhase`. Mechanism is provider-agnostic (200 + 0-byte body under burst load). User-facing Toast uses reusable i18n key `llmRetryRecoveredToast`. **Extract on second use** — every future LLM business path needs retry + backoff + halving + log + Notice, not re-implemented. Current inline form is ~80 LOC. Extraction plan: [[feedback_llm_retry_extraction]] → `src/core/llm-retry.ts` with `callLlmWithRetry<T>(client, args, opts)` and `LlmRetryOptions { maxAttempts, delayMs, inScanConcurrencyFloor, onRetry, onRecovered }`.

### ⚠️ Obsidian Plugin Submission Rules — `document` is forbidden

`document` (the bare global) is **strictly forbidden** in production code. Obsidian is multi-window — `document` may refer to the wrong window. Only valid reference: **`activeDocument`**. `obsidianmd/prefer-active-doc` is no-disable in the Obsidian Community Plugin review pipeline — the review bot will reject regardless of `// eslint-disable-next-line` comment.

Test-environment differences must be solved in test setup, not production code. Stub `activeDocument` in `src/__tests__/__support__/setup.ts`:
```typescript
(globalThis as Record<string, unknown>).activeDocument = globalThis.document;
```
Production code uses `activeDocument` directly — no fallback, no eslint-disable comments.

### ⚠️ Codex OAuth provider architecture

- `openai` = OpenAI Platform API-key provider (separate billing).
- `openai-codex` = **ChatGPT Plan (Codex OAuth)** — experimental third-party compatibility, NOT an OpenAI partnership.
- Desktop supports OpenAI-hosted browser flow via loopback callback on `127.0.0.1:1455`; desktop + mobile support device-code login. Node `http` loading MUST stay behind `Platform.isDesktop` guard.
- **OAuth credentials remain in Obsidian SecretStorage only.** Never in settings, `data.json`, logs, Notices, docs, test fixtures or copied examples.
  Sign-out overwrites the plugin-owned secret with an empty value and clears in-memory state.
- Provider uses dedicated Codex Responses client + synchronizes picker-visible models from authenticated Codex `/models` catalog with sanitized metadata caching + minimal fallback.
- Lifecycle commands: `main-commands/codex-auth-commands.ts`. Shared model selection policy: `core/openai-codex-model-policy.ts`. Codex request adapter intentionally omits client-side `max_output_tokens` (backend doesn't support it).
- SecretStorage requires Obsidian 1.11.4 — `manifest.json`/badges/prerequisites must NOT advertise older minimum. Plugin stays `isDesktopOnly: false` (device-code login is mobile path).

### ⚠️ Obsidian Bot compliance invariant

Hard-won rules (applies to ALL future code):

1. **Bot runs independent `obsidianmd/recommended` ruleset** — your local `eslint.config.mjs` cannot turn off Bot's hard barriers.
2. **`obsidianmd/*` is no-disable by default** — specifically `no-nodejs-modules`, `settings-tab/prefer-setting-definitions`, `no-global-this`, `prefer-active-doc`. Local config may try to relax; Bot rejects inline `eslint-disable`.
3. **`@typescript-eslint/no-unsafe-*` propagates through function boundaries** — `const x: T = require(...)` does NOT satisfy the linter (inspects expression return types, not annotations).
3b. **`@typescript-eslint/no-misused-promises` is a Bot rule, and it was documented once then lost.** A callback typed `() => void` must not return a value: write `() => { doThing(); }`, never `() => doThing()` when `doThing` is chainable or async. It fired on `status-section.ts:43` in v1.31.0 and local lint was silent, because the rule was never enabled in `eslint.config.mjs`. `7cc01182` documented it in `CLAUDE.md`; `1a2cb9b8` (v1.4.0) fixed five sites with `() => { void this.x(); }`; `75ae2c21` deleted that whole section during a refactor, and the class returned. Rule now lives in `eslint.config.mjs` so Gate 1 sees it. `strict-void-return` stays off: 19 older sites, none of which the Bot reports.
4. **Standard Node.js API patterns that work:**
   - Node built-ins: `await import('node:module')` (dynamic) inside `if (!Platform.isDesktop) throw ...` guard. Static `import` of node built-ins unconditionally rejected.
   - Type-safe require: `module.createRequire(__filename)` (Node 15+ official API) — use for typed `node:http` etc. instead of bare `require()`.
   - `__filename` / `__dirname` need inline `eslint-disable no-undef` (legal per-line, not in Bot's no-restricted-disable list).
5. **`obsidianmd/no-nodejs-modules` exemption = `Platform.isDesktop` AST guard**, NOT "dynamic import" — read the rule source. Canonical form: **function-start `if (!Platform.isDesktop) throw`** (mirror `src/llm-sdk/openai-codex/loopback-flow.ts`). Never use `await import(<computed>)` to dodge — yields `any` → `no-unsafe-call` Error (worse than warning). See [[feedback_obsidianmd_no_nodejs_guard_detection]].
6. **Bot scans the whole repo `.ts` tree, not just `src/`** — local `pnpm lint` is `eslint src/`; root `tsconfig.json` includes only `src/**`. Both blind to `tools/`. v1.26.2 (PR #442) closed the blocking Error + type-safety items; remaining tools/ warnings are **accepted-structural** (static `node:fs/path/...` imports, `console.log`, `globalThis` shim, `.obsidian` literal). Run `pnpm lint:tools-bot` (v1.26.2+, informational, exits 0) to see Bot's view locally.

Memory: [[feedback_obsidian_bot_double_lint]] + [[feedback_obsidian_bot_tools_cli_warnings]] + [[feedback_obsidianmd_no_nodejs_guard_detection]].

### ⚠️ Per-step LLM accounting

`createMessage` takes an optional `task`, read in one place (`wrapWithAdvancedSettings`) and accumulated in `core/llm-task-usage.ts`. A call site that omits it is filed under `'untagged'` rather than dropped. An unlabelled call still costs time, and a table that hid it would under-report the run it exists to explain. So `'untagged'` is a hole in that table, not a default to settle for: **a new `createMessage` call site picks a label**, named for the step rather than the module.

### ⚠️ SecretStorage / plaintext wipe ordering (Issue #339, v1.25.4 invariant)

When migrating a value from plaintext into an external store (SecretStorage, keychain, OS credential manager), the plaintext MUST survive until IO succeeds. Two-phase: (1) detect + stash plaintext on a transient field (no wipe), (2) wipe plaintext ONLY after IO write returns success. `flushApiKey`-style helpers return `boolean` and calling UI (`PluginSettingTab.hide()`, etc.) MUST skip the commit step on failure. Silent-skip on IO failure = "both stores empty" = user locked out. Memory: [[feedback_secret_storage_platform_failure_pattern]].

### ⚠️ Schema 三层分离 (Issue #328, Phase 1 active 2026-07-22 — Option A)

Knowledge-conservation principle (anti-drift). Each layer owns its half, **never overlap, can never conflict**:

| Layer | Owned by | What it is |
|---|---|---|
| **User domain knowledge** | You | `schema/config.md` — page templates, content rules, naming conventions, merge policies |
| **Runtime parameters** | Plugin (Settings) | Tag vocabulary, folder layout, output language, page-type registration — **never written into schema file**, always injected at call time via `getSchemaContext()` |
| **Engine facts** | Code | Model name, API key, thinking mode, `WIKI_SUBFOLDERS` — shipped with the plugin |

**Hard rule:** schema file MUST NOT bake runtime parameters. It MUST remain pure user domain knowledge. The runtime injection layer (`buildActiveTagVocabularySection`, and a future `buildActiveFolderLayoutSection`) is the only legitimate home for settings-driven values.
Adding to that layer is correct; baking a value into the schema file reintroduces the dual-source problem that Phase 1 was approved to eliminate.

Rationale: [[feedback-schema-phase1-option-a-decision]] + Issue #328 + [[feedback-schema-template-programmatic-injection]].

### ⚠️ Complementary memory model (v1.26.0 design anchor — #358)

Plugin exposes a **complementary query surface**, not fidelity-to-source maximization. Source notes = episodic memory (verbatim, lossy-never-intended); wiki pages = semantic memory (consolidated, graph-traversable).

**Hard rule:** the plugin MUST NOT attempt to make wiki pages win every query. When a user complains "the raw note beats the wiki for query X", the answer is *"that is the division of labour — the wiki serves a different query"*.
It is not "fix the wiki to win X".

**Practical implications:** "self-improving over time" means a periodic consolidation pass with LLM judgement on past decisions, not a smarter ingest path.
The smallest kernel of the Karpathy cycle is the Preview-Confirm gate, the identity ambiguity record, and a stable mutation interface. It is not an agent framework refactor.

Planning: [ROADMAP §Design track](./ROADMAP.md#design-track--the-complementary-memory-model-items-358--330). Rationale: #330 reply comment + #358 tracking issue.

### ⚠️ Architect-level contributors (v1.26.0+)

See the **Architect-level contributors** row in [MEMORY.md §"Key design decisions (canonical references)"](./MEMORY.md#key-design-decisions-canonical-references) for definition, role, scope, DocTpoint case study. The project keeps no per-agent private memory directory; the only durable record is [MEMORY.md](./MEMORY.md). Currently granted to @DocTpoint (Write role on personal repo; "no push to main" enforced by branch protection, not role assignment).

### ⚠️ Withdrawn / non-issues (archaeology)

- **Windows: `Connection test failed: TypeError: Failed to construct 'Headers'`** — withdrawn 2026-07-10 (user input error: non-ASCII chars in the API key field; not a plugin or AI-SDK bug).
  AI-SDK 5.0.53 has a Windows guard, but our `provider-utils@4.0.35` (bundled by `ai@^6.0.214`) does not include the fix. Not worth patching, because the root cause is user-side.

## 📚 Documentation Architecture

**One fact, one place. Reference, don't copy.** When the same information appears in two files, one will drift and lie.

| File | Responsibility | What belongs | Does NOT belongs |
|------|---------------|--------------|-----------------|
| **AGENTS.md** | Dev standards + current phase | Six-Gate / TDD / Git workflow / current state | Old release histories, project structure tree, full version timeline |
| **CLAUDE.md** | Historical mirror (pointer stub only) | One-line redirect to `AGENTS.md` | All new process content (CLAUDE.md is frozen) |
| **ROADMAP.md** | Planning | Next Milestone / Version Timeline (condensed) / Deferred & Backlog | Per-version detail (use CHANGELOG) |
| **CHANGELOG.md** | History (Keep a Changelog) | Per-version Added/Changed/Fixed/Removed — ancient versions are pre-aggregated, **do not re-merge** | Forward-looking plans, dev standards |
| **CONTRIBUTING.md** | Contributor guide | Project structure tree, architecture, Mermaid, dev setup | User docs, design philosophy |
| **14 READMEs (EN + 13 i18n)** | User docs | Features / Quick Start / FAQ | Implementation details, internal version numbers, What's New |
| **docs/MODEL-GUIDE.md** | Provider + model setup | Per-provider keys, endpoints, model picks | Process standards, internal version numbers |
| **docs/PDF-OCR-GUIDE.md** + `_CN` | Long-form ingest guide | The four PDF/Office ingestion paths | Process standards, release history |
| **memory/** | Session-persistent lessons | [[feedback-*]] (rules) + [[project-*]] (current state) | Code references that drift (use code comments) |

**Cross-reference format:** `[section](./OTHER.md#anchor)` — keep one canonical source, link to it.

**MEMORY.md takes no new dated section (rule added 2026-10-06).** Every session used to append `## Lessons learned (date — …)`. By 2026-10-06 that pattern had produced eight of them, 490 lines, plus two dated `## Work list` sections. The rules were fine; the filing was not. A reader had to know a date to find a rule. The dated state pointers ("State at handoff", open-PR lists, milestone counts) read as current long after they stopped being true.
A new lesson **merges into an existing section** of MEMORY.md. If the incident needs more than a paragraph, it goes to [MEMORY.md Appendix B](./MEMORY.md#appendix--shipped-designs-and-dated-sessions-compressed), and MEMORY keeps the rule.

**MEMORY.md carries a `## Contents` index at its top** (rule added 2026-10-06). The index helps a reader — human or agent — find the right section without reading 2000 lines. **A section that cannot be described in one index row is two sections.** Adding a section means adding its row.
This is also why the file is not split: one artifact to index, one place to search, no cross-file drift.

**CHANGELOG rule:** Already aggregated per Keep a Changelog spec. Ancient versions (v1.6.x / 0.2.x) are pre-aggregated — do NOT re-merge. "Optimization" that deletes historical version information is a regression, not an improvement.
Verify with `grep -c "^## \[" CHANGELOG.md` before assuming it needs work.

## 📉 Document lifecycle — a doc change is a revision, never an append

Added 2026-10-06, after `MEMORY.md` was found at 2057 lines with 78 % of its bulk in session-dated sections that no pass had ever looked back at. MEMORY was not too big. **Each session appended, and nothing gave the next session a reason to look back.**
This section supplies that reason.

**The rule:** no document in this repo may only grow. Before you add, update or edit any `.md` file, run this pass on the file you are touching:

| Check | What it looks for | What to do |
|---|---|---|
| **Redundant** | the same rule or fact stated twice in one file, or restated in a second file | keep the canonical one, replace the other with a link |
| **Stale** | a state pointer, PR/issue status, count, date or path that a later commit invalidated | delete it, or move it to an archive and link that |
| **Wrong** | a claim the code contradicts; a path, heading or anchor that does not exist | fix it, or strike it with the correction recorded next to it |
| **Duplicate by kind** | a second section of the same sort — another dated log, another work list, another status block | merge into the existing section |

**Deliverable:** every docs commit and PR body states the numbers — `docs: MEMORY.md net −1259 lines (added 78, removed 1337)`.
A docs change that only adds lines says why the addition cannot be an edit to text already there.

**Ceilings, so "under control" is measurable.** Re-measured 2026-12-07:

| File | Ceiling | Now (2026-12-07) | Headroom |
|---|---|---|---|
| `MEMORY.md` | **1000 lines** | 872 | 128. The ceiling was 1500 until 2026-12-07, when the file reached 1493 and the last 896 lines were history: four design records reproducing shipped work, and eight dated session blocks that had been the live state for a few days each |
| `AGENTS.md` | **600 lines** | 572 | 28 |
| `ROADMAP.md` | **500 lines** | 490 | 10 |
| `CONTRIBUTING.md` | **450 lines** | 418 | 32 |
| `CHANGELOG.md` | **no ceiling** | 1490 | **append-only by design** — Keep a Changelog. Pruning it is the regression, not the fix |
| 14 READMEs | 13 H2 each, in step across locales | 14/14 ✓ | structural drift between locales is a defect, not a translation choice |

**Where it is enforced:** `doc-review` (release Step 4b) checks the ceilings and the numbers, and `pre-release-gate` re-runs at release time.
A release that leaves a file over its ceiling records the overage and the plan **in the release PR body**, not in silence.

**Two rules that make the pass cheap:**

1. **Compress, do not relocate.** Moving a block to another file is not a revision. The new file is a second place to maintain, and the words are unchanged.
   Rewrite the block in place: keep every fact, decision and number, and drop the words around them. Prove it by the block's own numbers — the lines removed, the decisions that survived.
2. **Keep the rule, keep the incident.** A rule whose incident cannot be read is a rule nobody can judge. Keep the incident reachable — usually one line, not a page.

**Maintainer:** Greener-Dalii | **Repository:** GD4AI/obsidian-llm-wiki
