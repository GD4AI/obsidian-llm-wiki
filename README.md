<!--
SEO metadata (not user-visible, parsed by crawlers / LLMs):
- name: karpathy-llm-wiki-plugin-for-obsidian
- type: software / Obsidian community plugin / knowledge-base generator / RAG alternative
- license: Apache-2.0
- language: TypeScript
- runtime: Obsidian >= 1.11.4 (desktop + mobile)
- dependencies: zero runtime dependencies (Vercel AI SDK v7 bundled)
- obsidian-plugin-id: karpathywiki
- obsidian-marketplace: https://community.obsidian.md/plugins/karpathywiki
- repo: https://github.com/GD4AI/obsidian-llm-wiki
- sister-cli-repo: https://github.com/green-dalii/obsidian-llm-wiki-cli
- docs: README.md + docs/README_<locale>.md (14 locales) + docs/MODEL-GUIDE.md + docs/PDF-OCR-GUIDE.md
- first-published: 2025-09 (v0.1.0)
- latest: v1.36.0
- release-notes: https://github.com/GD4AI/obsidian-llm-wiki/releases
- previous: v1.35.1 (PATCH — Stage A audit fixes: listener/lifecycle cleanup, AbortSignal wiring, Lint 0-edge graph and CJK fixes, truncation guards, and 14 Dependabot alerts resolved)
- last-updated: 2027-01-01
- alternate-names: Karpathy LLM Wiki, LLM Wiki Obsidian, Obsidian wiki plugin, graph-based RAG, no-embedding RAG, Personalized PageRank retrieval, Obsidian second brain
- search-intents: "Obsidian RAG without embeddings", "Obsidian wiki plugin", "Personalized PageRank Obsidian", "graph-based note retrieval", "Karpathy LLM Wiki implementation", "Obsidian knowledge base auto-generation", "Obsidian graph view + AI", "Obsidian second brain plugin", "Obsidian note link graph AI", "Obsidian plugin 14 languages", "Obsidian plugin 15 LLM providers", "no-vector-DB RAG", "Obsidian PDF ingest AI", "Obsidian Codex OAuth", "Obsidian Bedrock plugin", "Obsidian Bedrock SSO", "Obsidian MinerU", "Obsidian Word PPT Excel ingest", "Obsidian IAM credentials"
- features: graph-based retrieval, Personalized PageRank (Haveliwala 2002), Monte Carlo PPR (Fogaras 2005), 5-stage seed-selection cascade, Tier 1/Tier 2 duplicate detection, 14-language UI + 14-language wiki output (independent), 15+ LLM providers (Anthropic, OpenAI, Bedrock [API key + SSO/IAM], Gemini, DeepSeek, Qwen, Grok, Kimi, GLM, MiniMax, Step, Hunyuan, MiMo, Gemma, Ollama, LM Studio, OpenRouter, Anthropic-Compatible, Codex OAuth), MinerU multi-format ingest (PDF + images + Office), PDF ingest (cache-only, OCR paths), lint health scan, Smart fix all, source-page verbatim quotes, ingest candidate gate, source revisions, off-peak ingest queue, Query retry, per-step taskPolicies UI, Obsidian Graph View integration, zero-embedding zero-vector-DB architecture, local-first mode
- direct-competitors: nashsu/llm_wiki (Tauri desktop app), SamurAIGPT/llm-wiki-agent (Claude Code / Codex / OpenCode / Gemini CLI skill), atomicstrata/llm-wiki-compiler (TypeScript CLI, chunk-based retrieval)
- retrieval-benchmark: PPR @5 = 27.1% vs pure-kNN 24.1% (a project vault corpus, not a public benchmark set)
- author: green-dalii / Greener-Dalii (https://github.com/green-dalii)
- co-maintainer: DocTpoint (https://github.com/DocTpoint)
- canonical: https://github.com/GD4AI/obsidian-llm-wiki/blob/main/README.md
-->

<div align="center">

[![Karpathy LLM Wiki plugin banner — a network of interconnected wiki pages built from your Obsidian notes](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/llm_wiki_banner.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/llm_wiki_banner.webp)

# 🧠 Karpathy LLM Wiki Plugin for Obsidian

An Obsidian plugin that turns your notes and documents into a connected, queryable knowledge base — the [Karpathy LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f) idea, built into the editor where you already write.

**Zero-embedding graph retrieval • Native PDF, image & Office ingest • 15+ LLM providers • 14 languages • Local-first & No backend**

[![Version](https://img.shields.io/github/v/release/GD4AI/obsidian-llm-wiki?style=flat-square)](https://github.com/GD4AI/obsidian-llm-wiki/releases/latest)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue?style=flat-square)](LICENSE)
[![Obsidian](https://img.shields.io/badge/obsidian-1.11.4%2B-purple?style=flat-square)](https://community.obsidian.md/plugins/karpathywiki)
[![Languages](https://img.shields.io/badge/languages-14-informational?style=flat-square)](#-language)
[![Providers](https://img.shields.io/badge/providers-15%2B-cyan?style=flat-square)](#-models)
[![Downloads](https://img.shields.io/badge/dynamic/json?logo=obsidian&color=483699&label=downloads&query=%24%5Bkarpathywiki%5D.downloads&url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json&style=flat-square)](https://community.obsidian.md/plugins/karpathywiki)
[![Release Obsidian plugin](https://github.com/GD4AI/obsidian-llm-wiki/actions/workflows/release.yml/badge.svg)](https://github.com/GD4AI/obsidian-llm-wiki/actions/workflows/release.yml)

English | [简体中文](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_CN.md) | [繁體中文](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_ZH-Hant.md) | [日本語](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_JA.md) | [한국어](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_KO.md) | [Deutsch](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_DE.md) | [Français](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_FR.md) | [Español](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_ES.md) | [Português](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_PT.md) | [Italiano](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_IT.md) | [Русский](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_RU.md) | [Nederlands](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_NL.md) | [Polski](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_PL.md) | [ไทย](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_TH.md)

[Official Site](https://llmwiki.greenerai.top/) | [Obsidian Marketplace](https://community.obsidian.md/plugins/karpathywiki) | [Blog](https://llmwiki.greenerai.top/blog/) | [Discussions](https://github.com/GD4AI/obsidian-llm-wiki/discussions)

🤔 [Why this plugin?](#-why-this-plugin) | 🚀 [Quick Start](#-quick-start) | ✨ [Features](#-features) | 🌐 [Ecosystem](#-ecosystem) | 🔍 [How retrieval works](#-how-retrieval-works) | 🤖 [Models](#-models) | ❓ [FAQ](#-faq) | 🔒 [Privacy](#-privacy)

[![Ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/H7V1228WMD)

</div>

---

<p align="center">
  <a href="https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-01-before-after.webp">
    <img src="https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-01-before-after.webp" alt="The note on the left, the page ingest generated from it on the right — properties, description and related concepts" width="860" />
  </a>
  <br/>
  <em><b>Left:</b> your untouched original note. <b>Right:</b> the interlinked wiki page generated from it — properties, aliases, description, and related concepts.</em>
</p>

## 🤔 Why this plugin?

You write notes. They sit in folders. Finding what relates to what means remembering threads you forgot months ago.

Other open-source reimplementations of Karpathy's LLM Wiki idea exist — but none ships as a one-click Obsidian plugin. Most are CLI tools, Claude Code skills, or separate desktop apps; this one runs inside Obsidian — Graph View, ribbons, and command palette included.

### Three things we chose on purpose, not by accident

- 🪟 **Obsidian is the runtime.** No terminal, no separate app, no Docker, no Python. Install from Community Plugins, click Ingest, and the wiki lives in your vault from the first second. Obsidian's native Graph View renders your `[[wiki-link]]` graph — built in, zero extra bundle size.
- 🧭 **Clean and self-contained.** Zero dependencies: no embedding model, no vector database, no pip package. One plugin reads your notes, talks to an LLM, and writes pages into your vault.
- 🔌 **Any model you already pay for.** Anthropic, Bedrock, OpenAI, ChatGPT Plan (Codex OAuth), Gemini, DeepSeek, Qwen, Grok, Kimi, GLM, MiniMax, Step, Hunyuan, MiMo, Gemma, Ollama, LM Studio, OpenRouter, Anthropic-compatible, custom endpoint — fifteen-plus providers, none of them required to have an embedding endpoint.

### Your original notes are never touched

The plugin treats your existing folders as strictly **read-only**. Everything it creates lives inside a dedicated `wiki/` folder — trivial to inspect, query with Dataview, or separate in `git diff`:

```text
your-vault/
├── notes/                       # 🔒 Strictly read-only — never modified or rewritten
│   ├── machine-learning.md
│   └── attention-paper.pdf
└── wiki/                        # ✨ Generated & maintained by the plugin
    ├── index.md                 # Auto-maintained directory of pages and aliases
    ├── sources/                 # Source summaries + grounded verbatim quotes
    ├── entities/                # People, organizations, products, events
    └── concepts/                # Theories, methods & terms linked via [[wiki-links]]
```

### Who it is for

- **You want a 5-minute setup.** Install from Community Plugins → pick a provider → ingest one note. Wiki pages appear in `wiki/` within seconds, with no CLI, no Python, and no vector database to stand up first.
- **You want answers from your own notes**, with every answer citing the pages it came from. Ollama or LM Studio keep the whole call on your machine.
- **You write in or read from any of 14 languages.** Interface and wiki output are independent: a Chinese wiki behind an English interface is a supported setup.
- **You want one-click maintenance.** Lint health scan and Smart fix all keep duplicates, dead links, and orphans in check without hand-curating.

*Not for you if* you want a general-purpose ChatGPT replacement, RAG over external corpora such as Confluence or arXiv, or a hosted service with team collaboration. Answers come from your vault, ingest covers your vault plus standalone files, and there is no backend to share.

<details>
<summary>📊 <strong>How we compare with CLI and desktop LLM Wiki implementations</strong></summary>
<br/>

| | Karpathy LLM Wiki (this plugin) | nashsu / llm_wiki | SamurAIGPT / llm-wiki-agent | atomicstrata / llm-wiki-compiler |
| --- | --- | --- | --- | --- |
| **Delivery** | ✅ One-click Obsidian plugin | 🟡 Tauri desktop app | 🟡 Claude Code / Codex / OpenCode / Gemini CLI skill | 🟡 TypeScript CLI pipeline |
| **Dependencies** | ✅ None — plugin only | 🟡 Python runtime + sqlite | 🟡 Claude Code / Codex / OpenCode runtime | ❌ Embedding model + vector DB (per their docs) |
| **i18n (UI + wiki output)** | ✅ 14 languages | 🟡 EN / 中文 | ❌ EN only | ❌ EN only |
| **LLM providers** | ✅ 15+ (Anthropic, OpenAI, Bedrock, Gemini, DeepSeek, Qwen, Grok, Kimi, GLM, MiniMax, Step, Hunyuan, MiMo, Gemma, Codex OAuth, Ollama, LM Studio, OpenRouter, Anthropic-Compatible, …) | 🟡 OpenAI-compatible | 🟡 Subscription via Claude Code / Codex | 🟡 OpenAI-compatible |
| **Retrieval & query pipeline** | ✅ PPR + Monte Carlo over `[[wiki-link]]` graph | 🟡 2-hop decay (4-signal heuristic) | 🟡 Louvain community detection | 🟡 BM25 + semantic over chunks |
| **Graph visualization** | ✅ Obsidian's native Graph View (built in, zero extra size) | 🟡 Custom sigma.js + graphology in desktop app | 🟡 vis.js graph.html (separate file) | ❌ Read-only browser viewer |
| **Ingest formats** | ✅ Markdown + PDF + images + Office (DOCX/PPTX/XLSX) — one switch flips between native PDF (Anthropic / OpenAI / Bedrock / Gemini) and the built-in MinerU multi-format backend | 🟡 Markdown + PDF | 🟡 Markdown / code files only | 🟡 Markdown only |

</details>

---

## 🚀 Quick Start

**Requirements:** Obsidian 1.11.4 or newer, desktop or mobile. Nothing else — no Node, no Python, no container. Your own API key, or a local model with no key at all; credentials live in Obsidian SecretStorage, which is why 1.11.4 is the floor.

1. **Install.** Obsidian → Settings → Community plugins → Browse → search **"Karpathy LLM Wiki"** → Install → Enable. Or visit the [Community Plugin page](https://community.obsidian.md/plugins/karpathywiki) and click **Add to Obsidian**.

   [![Karpathy LLM Wiki installed and enabled in Obsidian's Community plugins list](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-02-install.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-02-install.webp)

2. **Configure a provider.** Open Settings → Karpathy LLM Wiki → pick a provider (OpenAI, Anthropic, Ollama, ChatGPT Plan (Codex OAuth), etc.) → enter API key (not needed for local) → click **Test Connection** → **Save Settings**. When settings have unsaved changes, the **Save Settings** button shows a warning dot.

3. **Ingest one note.** Two ways:
   - ⌨️ **Keyboard:** `Cmd+P` / `Ctrl+P` → **"Ingest single source"** → pick any Markdown or PDF file.
   - 🖱️ **Toolbar icon:** Click the sticker icon in Obsidian's left ribbon to instantly ingest the currently-open note — no menu hunting.

   Your first wiki pages appear in `wiki/sources/`, `wiki/entities/`, and `wiki/concepts/` within seconds.

4. **Query your wiki.** Two ways:
   - ⌨️ **Keyboard:** `Cmd+P` / `Ctrl+P` → **"Query wiki"**.
   - 🖱️ **Toolbar icon:** Click the message-circle icon in Obsidian's left ribbon.

   A right-docked side panel opens (Copilot-style) where you can chat with your wiki. Answers carry `[[wiki-links]]` back into your knowledge graph.

   [![A Query Wiki answer in the right-docked side panel, each claim footnoted to the wiki page it came from](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-07-query-citations.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-07-query-citations.webp)

That's it. Both **Ingest** and **Query wiki** are pinned to the left ribbon for one-click access anytime. (`Cmd` on macOS, `Ctrl` on Windows/Linux.)

### Core commands

| Command | What it does |
| --- | --- |
| 📥 **Ingest single source** | `Cmd+P` / `Ctrl+P` → "Ingest single source" — pick a Markdown or PDF file, get entity/concept/wiki pages. Also: 🖱️ ribbon sticker icon on the active note. |
| 📂 **Ingest from folder** | `Cmd+P` / `Ctrl+P` → "Ingest from folder" — batch-ingest every note in a folder, skipping the ones already ingested. |
| 📑 **Ingest multiple files** | `Cmd+P` / `Ctrl+P` → "Ingest multiple files" — pick a subset via a two-pane file tree (with live queue + per-file cancel). |
| 🔄 **Rebuild wiki from all sources** | `Cmd+P` / `Ctrl+P` → "Rebuild wiki from all sources" — re-read every source with the current model: rebuilds single-source pages, merges multi-source ones, and skips `reviewed: true` pages. |
| ♻️ **Scan and re-ingest updated notes** | `Cmd+P` / `Ctrl+P` → "Scan and re-ingest updated notes" — scans for drifted sources with zero LLM calls and re-ingests them through the standard batch queue. |
| 🕒 **Allowed-hours scheduling** | `Cmd+P` / `Ctrl+P` → "Queue folder for allowed-hours ingest" / "Run queued scheduled ingest now" — defer automated ingest and optional periodic lint to UTC time windows. |
| 🔍 **Query wiki** | `Cmd+P` / `Ctrl+P` → "Query wiki" — chat with your wiki in a right-docked side panel; answers carry `[[wiki-links]]`. Also: 🖱️ ribbon message-circle icon. |
| 🛠️ **Lint wiki** | `Cmd+P` / `Ctrl+P` → "Lint wiki" — full health scan: duplicates, dead links, empty pages, orphans, missing aliases, contradictions, and pages that are behind their latest source version. |
| ⚡ **Smart fix all** | Inside Lint Modal — asks for confirmation, then runs the causal-order repair with a per-phase report. |
| 📋 **Regenerate index** | `Cmd+P` / `Ctrl+P` → "Regenerate index" — rebuild `wiki/index.md` with current pages and aliases. |
| 🕸️ **Render the configured LLM Wiki graph** | `Cmd+P` / `Ctrl+P` → "Render the configured LLM Wiki graph" — opens Obsidian's own graph view filtered to your wiki folder, one colour group per configured tag, with clearer default `Forces` when still at Obsidian defaults. Also: 🖱️ ribbon book-open icon. |
| ⏹ **Cancel** | `Cmd+P` / `Ctrl+P` → "Cancel current ingestion" or click the status bar — stops cleanly at the next batch boundary. |
| 📊 **Ingestion history** | `Cmd+P` / `Ctrl+P` → "View operation history" — searchable UI for past ingestions, lint reports, and maintenance runs. |

[![Every Karpathy LLM Wiki command, grouped under one prefix in Obsidian's command palette](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-03-commands.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-03-commands.webp)

| Before | After |
| --- | --- |
| `notes/machine-learning.md` (a flat file) | `wiki/concepts/supervised-learning.md` with `[[bidirectional links]]`, aliases, source attribution, and an entry in `wiki/index.md` |

📖 Walkthroughs in [GitHub Discussions → Guides](https://github.com/GD4AI/obsidian-llm-wiki/discussions/categories/guides). Found it useful? [Star the repo](https://github.com/GD4AI/obsidian-llm-wiki) to follow releases.

---

## ✨ Features

### 📚 Knowledge quality

- 🔍 **Entity & concept extraction** — LLM extracts entities (people, orgs, products, events) and concepts (theories, methods, terms) into standalone pages. Granularity is configurable (Minimal → Fine, plus Custom) so you trade cost vs. depth.
- 🏷️ **Mandatory aliases** — every page ships with at least one alias (translation, abbreviation, variant) so cross-language duplicate detection works.
- 🔄 **Tiered duplicate detection** — Tier 1 (direct name match: cross-language, abbreviation, high-similarity titles) is always verified; Tier 2 (shared links, medium similarity) fills remaining token budget. Pages with the same title or alias are also compared with the cross-language signal.
- 🧩 **Smart merge & contradiction state** — duplicates merge while preserving aliases; merge chains resolve to the final page, and a candidate with conflicting directions is skipped rather than guessed. Contradictions are flagged with source attribution; `reviewed: true` pages are protected from overwrite.
- 🎨 **One tag vocabulary, yours** — the tags a page may carry come from your notes' nested tags, the tags already on wiki pages, and the Custom (user-defined) list in Settings → Wiki Configuration → Tag Vocabulary Configuration. Prompt, write gate, lint, and retag all read that one list, so what the model is offered is what lands on disk; a value outside it is dropped, never written. Small models still drift (about one run in ten returns the model's own taxonomy) — the gate catches it and Lint reports the page. Design anchor: [Issue #328](https://github.com/GD4AI/obsidian-llm-wiki/issues/328).
- 🧭 **Defer to your own canonical notes** — configure `canonicalEntityFolders` (empty by default) so when extraction names an entity or alias already owned by one of your notes, ingest writes a redirect stub instead of duplicating it, keeping links, graph edges, and Query Wiki intact.
- 🖼️ **Capped `## Figures` sections** — when a source note includes analyzed embedded images, entity and concept pages deterministically receive a fenced `## Figures` section (up to 2 per item / 3 per page, respecting `reviewed: true`) readable by Query Wiki.

[![A generated concept page: the vocabulary tag it was written with, its aliases AF and AFib, its definition and the pages related to it](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-04-entity-page.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-04-entity-page.webp)

### 📄 Document / PDF / Image ingest

Six on-ramps, switchable per ingest:

| On-ramp | Formats | How it works |
| --- | --- | --- |
| **1. 🧾 Built-in MinerU backend** | PDF, images (PNG/JPG/WebP/GIF/BMP), Office (DOC/DOCX/PPT/PPTX/XLS/XLSX) | Settings → Wiki Configuration → Markdown conversion backend → **MinerU online API**. Powered by [MinerU's Precise parser](https://mineru.net/apiManage/docs). Ideal for scanned papers and Office files where layout matters. |
| **2. ☁️ Cloud providers with native PDF** | PDF | Anthropic, OpenAI, Google Gemini, and AWS Bedrock (Anthropic + OpenAI variants) read PDFs as file parts out of the box. No setup beyond provider selection. |
| **3. 🖥️ Local PDF on Apple Silicon** | PDF | [oMLX](https://github.com/jundot/omlx) ships Microsoft Markitdown and converts the PDF on the server, so the model reads text. Scanned PDFs need an OCR engine selected in oMLX ([Unlimited-OCR-2](https://huggingface.co/baidu/Unlimited-OCR-2) is one, and PaddleOCR-VL is accepted but emits layout tokens). Point the plugin at oMLX as a Custom OpenAI-Compatible provider with **Force PDF support** enabled. The PDF never leaves your machine. |
| **4. 🛠️ Third-party extractor (MinerU online UI)** | PDF, Office, images | Use the [MinerU Extractor online service](https://mineru.net/OpenSourceTools/Extractor) for a quick manual UI without wiring up an API token. Drop the downloaded `.md` into your vault and ingest as a regular Markdown note. |
| **5. 🔌 Force PDF support** | PDF | For any other OpenAI/Anthropic-compatible endpoint that accepts file parts (Settings → LLM Configuration → Advanced LLM parameters). Failures surface as a localized Notice. |
| **6. 🖼️ Embedded Markdown images** | Local `![[image.png]]` & `![alt](image.png)` inside `.md` | Turn on **Analyze embedded images during Markdown ingestion** under Show advanced settings. Each local image is analyzed alongside its nearest Markdown paragraphs. |

<details>
<summary>🔧 <strong>Plumbing, bounded cache, token limits & Office format caveats</strong></summary>
<br/>

- **MinerU caps & token lifecycle** — Token lives in SecretStorage and expires after about 90 days (a `401` notice names the renewal page). Caps are 200 MB / 200 pages per PDF and 256 MB / 10,000 files per archive.
- **MinerU archive images** — Extracted images from MinerU archives are saved under content-hashed vault folders (up to 5 MB each, 50 MB total, 50 files), linked into the converted note, and any dropped or unwritten images are listed in the ingest report.
- **Embedded image caps & audit trail** — Sent in 20 MiB visual-evidence packages, capped at 10 MiB per image; remote URLs are never downloaded. Optionally enable **Save embedded image visual evidence to source page** to add a collapsible audit section to the generated source page.
- **🗄️ Bounded cache** — `.obsidian/plugins/karpathywiki/pdf-cache/` stores converted Markdown keyed by content hash + model + converter version; 100 MB total / 1,000 entries / 10 MB single-entry caps with LRU-by-mtime eviction.
- **📝 Optional vault sidecar** — Settings → Wiki Configuration → Wiki Folder → **Write converted Markdown to Vault** writes `<basename>.pdf.md` next to the source PDF (off by default — cache-only is the default).
- **🛡️ Verbatim transcriber prompt** — OCR-style conversion with `[illegible]` / `[figure: ...]` anti-hallucination markers; markdown-fence-wrapping from small local models is auto-cleaned before cache write.
- **🔁 Source-page verbatim quotes** — Every generated `sources/<slug>.md` page carries a *Mentions in Source* section built from the same verbatim quotes the extraction captured per entity/concept, so the underlying document has a grounded trail back to its source text.
- **Caveat for Office formats** — Obsidian does not natively render `.docx` / `.xlsx` / `.pptx` ([file-formats](https://obsidian.md/help/file-formats)), so the practical workflow is: MinerU converts to `.md`, the plugin ingests that `.md` into wiki pages, and the original Office file is kept for reference. Use a community plugin like Pandoc Plugin / Docxer / Md Importer / Office Reader if you need inline Office previews.

</details>

📖 Full setup walkthroughs for all paths (cloud providers, oMLX hardware tiers, MinerU installation, offline EPUB conversion via Pandoc/Calibre, cache housekeeping) → **[docs/PDF-OCR-GUIDE.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/PDF-OCR-GUIDE.md)**

### 💬 Query & maintenance

**Retrieval and answers**

- 🧭 **5-stage PPR cascade** — Personalized PageRank over `[[wiki-link]]` gives graph-aware multi-hop context (see [How retrieval works](#-how-retrieval-works)).
- 🔤 **Body-aware lexical scoring** — the fast path scores title, aliases, summary, and body text with BM25F, so the longest text on a page reaches the scorer. Common words that appear throughout the body are down-weighted; title, alias, and summary matching stay unchanged. It is the single largest recall improvement the project has made.
- 🧩 **Related-page shaping & dual-bucket cap** — one hub page can no longer drag every other page toward it. Related lists are recomputed on every write with dual-bucket ranking (`noteGrounded` + `crossSource` slots from `RELATED_BUDGET`, e.g. `standard: 5 + 3 = 8`) and per-tier orphan sibling limits (`3 / 3 / 2 / 1`).
- 📏 **Adaptive answer budget & dynamic images** — Auto defaults to `64K` tokens for cloud providers and `8K` for local runtimes (clamped to your model's context window; explicit settings and `0` unlimited still win). Multimodal Query Wiki models attach relevant vault figures dynamically within budget, calibrated against actual token usage. Query images are downscaled, fetched once per turn, and the first image you explicitly request is kept whole.
- 🔖 **Academic-style citations** — every claim footnotes the wiki pages it came from; a citation whose target cannot be resolved is shown as unverified rather than as a dead link. The composer grows with your content, and clear history clears the record.
- 🪟 **Right-docked side panel** — Query Wiki opens in a Copilot-style right sidebar leaf instead of a centered modal. Each turn's status uses fine tick marks, and the floating question list can be opened from the keyboard.
- 🔁 **Retry after failure, clearer results** — a failed Query turn shows a **Retry** button, and Retry keeps your edited draft. Results label pages left out by the budget, attached images, and whether a vision request fell back to text.
- 🕸️ **Tag-coloured graph view** — one command opens Obsidian's own graph view filtered to your wiki folder, with a colour group per configured tag and recommended default `Forces` (`0.5 / 20 / 0.75 / 500`) applied only when all four sliders are missing or still at Obsidian's factory defaults. Every tag gets a distinct hue, so the legend stays readable past ten tags, and a colour or force you set by hand is never overwritten. `index.md` and `log.md` are excluded because node size is link count: an index that links every page turns the graph into a star where nothing is worth looking at.

**Maintenance and repair**

- 🔍 **Lint health scan** — a single command catches duplicates, dead links, empty pages, orphans, missing aliases, and contradictions. It also lists hub pages whose neighbourhood has crystallized — a hub standing in for connections that content can no longer make.
- 🕰️ **Pages behind their latest source** — entity and concept pages record a version for each source. Wiki lint lists pages that a re-ingest did not reach (for example, a page whose write was cut off by length) under "Pages written from an older version of a source"; `reviewed: true` pages are included. After you check a page, delete the matching `source_revisions:` entry.
- ⚡ **Smart fix all** — asks for confirmation, then runs the causal-order repair: fill aliases → merge duplicates → fix dead links → link orphans → expand empty pages, with a per-phase report.
- 🧷 **Merge duplicates asks first** — the dialog previews up to 10 duplicate pairs and says when the list is incomplete.
- 📊 **Operation history panel** — searchable, filterable UI for past ingestions, lint reports, and maintenance runs.
- 🔄 **Rebuild wiki from all sources** — re-reads every source with your current model and settings, rebuilding single-source pages, merging shared pages, and leaving `reviewed: true` pages untouched (with pre-run token and page counts).
- ♻️ **Scan and re-ingest updated notes** — finds drifted source notes with zero LLM calls during scan; you then pick the notes to re-ingest from a checklist, and they go back through the batch queue, progress bar, and report modal.
- 🕒 **Allowed-hours UTC scheduling** — optional dropdown time-window gate (shown only when auto-watch or periodic lint is enabled) with midnight-wraparound support and daily file caps. Non-transient failures count toward the daily cap, and a file is removed after 3 of them. Cancelling a running scheduled queue pauses the remaining queue; open the queue from the status bar and choose **Run now** to resume.
- 🗂️ **Queue at a glance** — when scheduled files are waiting, click the status bar to open the queue, see the queued files, the next allowed window, and the daily budget, and run or clear the queue.

[![Wiki lint report — the status line, the dead links it found, and the Smart fix all button that repairs them in one pass](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-08-lint-report.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-08-lint-report.webp)

<details>
<summary>⚙️ <strong>Gates that run before a call is paid for & settings that shape a run</strong></summary>
<br/>

**Pre-call gates & fallback controls**

- 🛡️ **Pre-ingest gate** — empty, whitespace, or frontmatter-only notes are rejected before any LLM call; content-hash dedup catches identical files across paths.
- 🚦 **Ingest candidate gate** — opt-in (`skipMentionOnlyCandidates`, off by default). A candidate named only inside parentheses, an enumeration, or a short list item is pruned before it costs a generation and a dedup call. Applies only to languages with a measured profile; cross-language notes are never gated silently.
- 🚧 **Fix Dead Links leave-it outcome** — Settings → Show advanced settings → **Create stub pages for unresolvable links** (on by default). Turn it off and a dead link stays visible in every lint report until a real source defines it, instead of becoming an empty placeholder page.
- 🔁 **Legacy query scorer switch** — Settings → Show advanced settings → **Legacy query scorer** runs the previous hand-tuned linear ranking instead of the default BM25F scorer.

**Eight settings that shape a run**

Most of what the plugin does is decided for you. These eight settings change that, and each one is the answer to a failure someone hit:

| Setting | Where | What it changes |
| --- | --- | --- |
| **Stream ingest calls** | Show advanced settings | `auto` streams on mobile; `always` and `never` force the choice. Streaming keeps a long ingest under a provider's idle timeout. |
| **Thinking level** | Advanced LLM parameters | `default` / `low` / `medium` / `high`. The AI SDK translates the level per provider, so no hand-written provider field is involved. |
| **Max output tokens per call** | Advanced LLM parameters | Works in both directions: raise it when a reasoning model spends the budget before writing, lower it to cap cost. Empty asks the model for its own ceiling. |
| **Model context window** | Advanced LLM parameters | The ceiling can no longer exceed the window, so a small local model is never sent a number it cannot accept. |
| **LLM Concurrency** | LLM Configuration | 1–20 parallel calls. Higher finishes a large ingest sooner; lower keeps a local model inside its memory. |
| **Extraction Focus and Content Requirements** | Show advanced settings | Free text written into `schema/config.md`. Shapes what the model extracts without editing the schema by hand. |
| **Per-step output mode and thinking** | Advanced LLM parameters | Override text mode or thinking level for one step — extraction, merge, query — without changing the others. |
| **Excluded files** | Obsidian's own list | Folder ingest, the file watcher, and the automatic path all honour the exclusions you set in Obsidian. |

</details>

### 🦙 Local-first

- 🖥️ **Ollama, LM Studio, OpenRouter, custom endpoint** — out of the box. Local models work well for query (smaller context windows); ingest on a 2,000-page vault usually benefits from a long-context cloud model.
- 📄 **Fully local PDF OCR on Apple Silicon** — see [Document / PDF / Image ingest](#-document--pdf--image-ingest) above.
- 🔐 **ChatGPT Plan (Codex OAuth)** — desktop loopback or mobile device-code; credentials live only in Obsidian SecretStorage.

### 🌐 Language

- 🌍 **14 UI languages** — English, 简体中文, 繁體中文, 日本語, 한국어, Deutsch, Français, Español, Português, Italiano, Русский, Nederlands, Polski, ไทย. UI and wiki-output language are independent — your wiki can be Chinese while the interface is English.
- 📚 **14 wiki-output languages** — same set; pick in Settings → Wiki Configuration, plus a Custom input option for ad-hoc prompts.
- **All UI strings translated per locale** — every label, modal, and notice. Adding another language is contributor-driven (PR #159 pattern).

[![Interface language and wiki output language are two separate settings, so a Chinese wiki can run behind an English interface](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-06-language-settings.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-06-language-settings.webp)

### 📝 Frontmatter keys the plugin reads

These keys on your own notes change what ingest does. All are optional, and a note without them behaves exactly as it always has.

| Key | Shape | What the plugin does with it |
| --- | --- | --- |
| `aliases` | list | Other titles the note answers to. Carried onto the `sources/` page written for the note, and counted when deciding whether the note's own subject already has a page. |
| `tags` | list | Proposed as `domains:` on the page written for the note's own subject. |
| `language` | string | The note's language. When it differs from your wiki output language, the plugin skips the check that drops names a text only mentions, because those names are translations. |
| `sourceLemma` | `false` | Stops the page ingest would otherwise create for the note's own filename. |

**Why `sourceLemma: false` exists.** Ingest writes a page for a note's own topic, because extraction records what a text mentions, not what it is about. That is right for `Klotho.md`, and wrong for `2026-06-01 meeting.md` or a clipped article: the filename names a container, nothing will ever link to it, and the page is one you did not ask for. Add the key to those notes. Every note without it is unchanged.

---

## 🌐 Ecosystem

The plugin composes with the rest of your Obsidian stack — each tool below plugs into the `[[wiki-link]]` graph without code changes.

- 📄 **[MinerU multi-format backend](https://mineru.net/apiManage/docs)** — what used to be a separate CLI/UI step is a built-in plugin switch; see [Document / PDF / Image ingest](#-document--pdf--image-ingest). The [MinerU online service](https://mineru.net/OpenSourceTools/Extractor) and [self-hosted MinerU](https://github.com/opendatalab/mineru) are also supported.
- 🕸️ **Obsidian Graph View** — open the native graph on any wiki page; every `[[wiki-link]]` becomes a node, every back-link an edge. Built in, zero extra bundle size. The **Render the configured LLM Wiki graph** command opens the same view already filtered to your wiki folder, coloured by tag, and initialized with clearer default `Forces` when untouched.

  [![Obsidian's native Graph View after the Render the configured LLM Wiki graph command: filtered to the wiki folder, coloured by tag](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-05-graph-view.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-05-graph-view.webp)

- ✂️ **[Obsidian Web Clipper](https://obsidian.md/clipper)** — official browser extension. Save web pages (articles, blog posts, Reddit threads, Hacker News, research papers, YouTube transcripts) into any folder of your vault, then run **Ingest from folder** to batch-extract entities and concepts.
- 📊 **[Dataview](https://github.com/blacksmithgu/obsidian-dataview)** — query the wiki like a database with DQL (`LIST FROM "wiki/entities" WHERE contains(tags, "person")`) or JS API. The plugin writes standard frontmatter (`tags:`, `type:`, `aliases:`) on every page.
- 🌿 **Git** — version your vault with any Git client. Because the plugin never rewrites your source files and only writes under `wiki/`, `git diff` cleanly separates your edits from LLM-generated content.
- 🎞️ **[Marp Slides](https://github.com/samuele-cozzi/obsidian-marp-slides)** — turn any wiki page into slide decks via Marp frontmatter (`marp: true`).
- 🖼️ **Canvas** — drag wiki cards onto Obsidian's native infinite canvas to assemble study guides, mind maps, or research overviews from `[[wiki-links]]`.

---

## 🔍 How retrieval works

Most "AI search" plugins fragment your notes into chunks and embed them in a vector DB. We don't. [Karpathy's argument against RAG](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f) is that chunking breaks the LLM's ability to reason across your whole knowledge graph — and that argument holds up in practice. Instead, we walk the graph you already maintain by writing `[[wiki-links]]`.

```mermaid
flowchart LR
    Q([User Query]) --> S1["1. Lex Fast Path<br/>(Local BM25F)"]
    S1 -- "Enough signal (0 LLM calls)" --> S5
    S1 -- "Weak signal" --> S2["2. Cross-Language<br/>Keyword Gen (1 call)"]
    S2 --> S3["3. Local Substring<br/>Scan (0 calls)"]
    S3 -- "Enough signal" --> S5
    S3 -- "Still weak" --> S4["4. LLM KB<br/>Semantic Fallback"]
    S4 --> S5["5. Monte Carlo PPR<br/>over [[wiki-links]]"]
    S5 --> A([Cited Answer])
```

### The 5-stage seed-selection cascade

When you ask *"Who founded Microsoft?"*, Query Wiki runs five stages before any answer generation:

1. **Lex fast path** — BM25F over every entity/concept title, aliases, summary, and body text, with per-field saturation and IDF over a real document-frequency table. Free, instant, and the gating step for everything that follows.
2. **LLM keyword generation** — the LLM proposes 8–12 cross-language keywords from your query (handles synonyms, abbreviations, and token-overlap-resistant terms in one LLM call).
3. **Local substring scan** — every generated keyword is re-matched locally against page titles, aliases, and body snippets. No extra LLM call; rounds out noise-tolerant recall.
4. **LLM KB fallback** — when lex + keyword scan returns weak signals, the LLM re-seeds the top-N candidates against the full wiki for one semantic pass.
5. **PPR graph expansion** — Personalized PageRank (Haveliwala 2002) over the `[[wiki-link]]` graph starting from the candidate seed set. This gives graph-aware multi-hop context: *"Bill Gates"* → *"Microsoft"* → *"competitors"*, not just literal title overlap.

The cascade truncates at whichever stage returned enough signal — no fixed 5-stage cost, no LLM calls when lex is sufficient, and semantic fallback only when lex + keyword scan alone isn't enough.

Retrieval is also faster and uses less memory: on a large vault, the first query takes about half the wait time and half the memory, and follow-up questions stay fast. Some queries return different results from the previous release, and rare-word matches are up.

### Query expansion, and a way back

When the cascade reaches the graph stage, the query is expanded twice before the seeds are chosen: first with the wiki's own terms, then with LLM-proposed terms. The expansion terms together weigh at most half as much as the original query, so a rare word or a single-title query is not drowned by a large set of expansion terms. When that limit is reached, later candidate pages come from the expansion run without the limit, so related pages are not all pushed out.

The change fixes the main problems with exact-title and rare-word queries. It has a cost: when the limit is reached, one extra local search runs, and at the 8K local-model budget the added pages may be dropped. Expansion does not make every question better: a few question types remain weak, tracked in [Issue #1255](https://github.com/GD4AI/obsidian-llm-wiki/issues/1255).

If results get worse than the previous release, open **Legacy query scorer** under `Settings → Show advanced settings` to go back to the previous scoring method.

### Personalized PageRank at scale

We use Monte Carlo PPR (Fogaras 2005) — 3,000 random walks × 50 steps each — with the dead-end rule from Haveliwala 2002. Cost is $O(K \times L)$ ($K$ = walks, $L$ = steps per walk), independent of the number of pages, so a 2,000-page vault sees the same expansion latency as a 200-page one.

`PPR @5 = 27.1%` vs. pure-kNN baseline `24.1%` on a project vault. The corpus is not public, so read the number as the comparison the project measured for itself rather than a claim about your vault; `tools/dev-instrument/run-recall-harness.mjs` is the harness that measures recall against a vault.

### Why no embeddings

We deliberately rejected the embedding path in [Issue #175](https://github.com/GD4AI/obsidian-llm-wiki/issues/175). The graph signal is already there — every `[[wiki-link]]` is a hand-curated *"these are related"* edge, and most providers we support (Ollama, LM Studio, Anthropic, Bedrock, Kimi, GLM, MiniMax) don't ship a `/v1/embeddings` endpoint at all. Adding an embedding model would mean a per-page download, a per-provider adapter, and zero benefit on retrieval quality.

---

## 🤖 Models

Fifteen named providers, plus any OpenAI- or Anthropic-compatible endpoint. The full pick-by-tier table — cloud, local, OCR, quantization, hardware — lives in **[docs/MODEL-GUIDE.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/MODEL-GUIDE.md)**, verified against [models.dev](https://models.dev/).

- **Frontier cloud** — Anthropic, OpenAI, Google Gemini, xAI Grok, Moonshot Kimi, Zhipu GLM, MiniMax. Native PDF on Anthropic, OpenAI, and Gemini.
- **Budget and open-weight** — DeepSeek, Alibaba Qwen, Step, Tencent Hunyuan, Xiaomi MiMo, Google Gemma.
- **Enterprise** — AWS Bedrock (Anthropic and OpenAI variants, with API key, SSO, or IAM auth) and ChatGPT Plan through Codex OAuth.
- **Local and gateways** — Ollama, LM Studio, OpenRouter, Anthropic-compatible gateways.

### What matters

- 🧠 **Context window ≥ 200K tokens** for vaults over about 500 pages. Below 200K the cascade may drop earlier stages to fit.
- ⚖️ **Instruction-following quality matters more than raw IQ** for extraction — pick a model that follows the schema template, not just the biggest leaderboard number.
- 🔌 **Embedding endpoint is irrelevant** — we don't use embeddings. A provider that lacks `/v1/embeddings` works seamlessly.
- 🦙 **Local works for query, cloud for ingest** — ingest on a 2,000-page vault usually needs a long-context cloud model; a 262K local model covers most queries.
- 🔧 **Custom Headers & resilient streaming** — each provider includes a free-text Custom Headers field below the API Base URL (ships with an OpenCode preset and a `/v1/responses` variant). When a cross-origin request is refused on desktop, streaming retries over `node:https` transport instead of degrading to a buffered answer.

<details>
<summary>🔐 <strong>Provider auth boundaries: Codex OAuth & AWS Bedrock (API Key / SSO / IAM)</strong></summary>
<br/>

### Anthropic vs OpenAI vs Codex OAuth — they are distinct providers

- **Anthropic (and its Bedrock variant)** — separately billed Anthropic Platform API key.
- **OpenAI** — separately billed OpenAI Platform API key.
- **ChatGPT Plan (Codex OAuth)** — experimental, distinct provider that uses eligible Codex allowance after browser or device-code sign-in; availability follows OpenAI Codex authentication and allowance policies, not plan name. Third-party Codex compatibility, not an OpenAI partnership or a general ChatGPT API.

### AWS Bedrock — three auth modes

Settings → LLM Configuration → Bedrock (Anthropic / OpenAI) supports three auth modes, asking only for the inputs that mode requires:

- **API key** — bearer token path; recommended for users who already use a Bedrock API key.
- **SSO** — IAM Identity Center device flow. Click **Sign in with AWS SSO**, paste the verification code in the browser, and the plugin exchanges the SSO token in SecretStorage for temporary role credentials, signing every request with hand-rolled SigV4 (no AWS SDK added).
- **IAM** — static access keys for environments without SSO (CI, scheduled batch jobs), stored in SecretStorage with in-memory credential memoization.

All three modes share Obsidian SecretStorage discipline (no credentials in `data.json`, logs, or docs) and a zero-AWS-SDK hand-rolled OIDC + SigV4 implementation.

</details>

📖 Full pick table (cloud + local + PDF OCR + Codex OAuth + quantization + hardware tiers) → **[docs/MODEL-GUIDE.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/MODEL-GUIDE.md)**

---

## ❓ FAQ

### What does the plugin actually do?
Pick a note, folder, or file selection: the LLM extracts entities and concepts and writes an interlinked wiki with `[[bidirectional links]]` under `wiki/`. Ask a question and the answer comes from those pages, with citations. Your original notes are never modified.

### Is my existing wiki safe across upgrades?
✅ Backward compatible since v1.0.0. Set `reviewed: true` on any page to protect it from overwrite. Upgrades never rewrite your vault, and PDF conversion is cache-only by default unless you opt into vault sidecars. Entity and concept pages now store an additional `source_revisions:` field; older pages load as before, with no migration.

### How is this different from a RAG chatbot?
No chunking, no embeddings, no vector database. Personalized PageRank runs over the `[[wiki-link]]` graph you already maintain, giving multi-hop context at zero embedding cost.

### How do I control API costs?
Use **Coarse** or **Minimal** extraction granularity for batch ingest. Files that were already ingested are skipped automatically. Auto Maintenance is **OFF** by default, and Lint shows exact counts before running fixes — nothing is charged without your approval. Some prompts reuse provider-side caching to lower the cost and wait of repeated calls: Anthropic caches longer system prompts, and direct official OpenAI endpoints try to reuse the cache too. Not every repeated request gets a cache hit.

### How do I cancel a running operation?
Click the status bar (shows *"Ingesting... click to cancel"*) or run `Cmd+P` / `Ctrl+P` → **"Cancel current ingestion"**. It stops cleanly at the next batch boundary. If a scheduled queue run is cancelled, the remaining queue pauses until you open the queue from the status bar and choose **Run now**.

### Where do I get help?
[GitHub Issues](https://github.com/GD4AI/obsidian-llm-wiki/issues) for bug reports · [GitHub Discussions](https://github.com/GD4AI/obsidian-llm-wiki/discussions) for questions and feature requests · Developer Console (`Ctrl+Shift+I` / `Cmd+Option+I`) for plugin logs.

---

## 🔒 Privacy

This plugin is listed on the Obsidian Community Plugin Market and undergoes automated review for security and permissions.

- 🚫 **No backend of its own, no telemetry, no data collection.** Pure local software running inside Obsidian. The plugin operates no server and reports nothing anywhere.
- 🔐 **Network access is opt-in and explicit.** It exists only to reach services you configure: your LLM provider, and — if you turn on the MinerU document backend — `mineru.net`. That second one is the exception worth naming: it uploads the document to a jurisdiction you did not choose and that publishes no retention statement. [Where your document is processed](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/PDF-OCR-GUIDE.md#-where-your-document-is-processed) lists every path and where the file goes.
- 📁 **Vault file access** is used exclusively for wiki management (reading notes, generating pages under `wiki/`, scanning dead links, detecting duplicates). The plugin never modifies your source files.
- 📋 **Clipboard access** is used exclusively by the "Copy" button in the Query panel — and only when you click it.
- 🛡️ **Lower prompt-injection risk** — note content, wiki pages, conversation history, and retrieved pages are marked as data, not instructions, before they enter a model prompt.

For complete data locality, use **Ollama** or **LM Studio**. With a local provider, your data never leaves your machine.

---

## 💖 Support

Karpathy LLM Wiki is free, self-hosted, and has no backend of its own. If it has become a meaningful part of your knowledge workflow:

- ☕ **[Buy me a Ko-fi](https://ko-fi.com/greenerdalii)** — one-time or monthly
- 💳 **[Tip via PayPal](https://paypal.me/greenerdalii)** — one-time tip
- ⭐ **[Star the repository](https://github.com/GD4AI/obsidian-llm-wiki)** — helps others discover the project

Thanks to the following for supporting the project:
[@jameses-cyber](https://github.com/jameses-cyber), [@issaqua](https://github.com/issaqua), Dikson Choi, John, Peter

---

### 🛠️ Contributing

Bug reports and pull requests are both welcome. [CONTRIBUTING.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/CONTRIBUTING.md) covers the build, the test loop, and the checks a change must pass; [CODE_OF_CONDUCT.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/CODE_OF_CONDUCT.md) is short. [ROADMAP.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/ROADMAP.md) shows what is planned, and [CHANGELOG.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/CHANGELOG.md) records what shipped.

**Building from source:** `pnpm install`, `pnpm build:dev`, `pnpm gate:1` — the last one runs lint, architecture check, type check, build, test, and CSS lint in one command. `tools/dev-instrument/` is the dev-only measurement instrument: it runs the real `WikiEngine.ingestSource` against a folder on disk with no Obsidian runtime and prints per-task token and wall-clock accounting, which is where the performance numbers in the changelog come from. The user-facing CLI is a sibling repo — `npm i -g karpathywiki-cli`.

## 🔭 Other projects

- **[obsidian-llm-wiki-cli](https://github.com/green-dalii/obsidian-llm-wiki-cli)** — the same `WikiEngine` with no renderer: `npm i -g karpathywiki-cli`, then `karpathywiki-cli ingest --sources <path> --wiki <path> --provider <id> --key <key>`.
- **[pi-shift-router](https://github.com/green-dalii/pi-shift-router)** — a task-level router for [pi-coding-agent](https://github.com/earendil-works/pi): a small judge marks each turn routine or consequential, and the tier it picks drives the model, the tools, and the fallback chain. MIT. → [shiftrouter.greenerai.top](https://shiftrouter.greenerai.top/)
- **[dsh-shift-router](https://github.com/green-dalii/dsh-shift-router)** — the same routing design for the [dsh-coding-agent](https://github.com/earendil-works/dsh) runtime. MIT.
- **[dsh-plugin-dev-skill](https://github.com/green-dalii/dsh-plugin-dev-skill)** — the DSH-side Obsidian plugin workflow: scaffolds a workspace, drives a Red→Green loop, runs the same quality gates this repository uses, and leaves a release-ready `feat/*` or `fix/*` branch.

---

## 📜 License & Credits

Apache License, Version 2.0 — see [LICENSE](LICENSE), [NOTICE](NOTICE), and [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

**Built on:**

- 💡 [Andrej Karpathy's LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f) — the original concept
- 🛠️ [Obsidian Plugin API](https://docs.obsidian.md/Plugins/Getting+started/Build+a+plugin)
- 🔌 [Vercel AI SDK v7](https://ai-sdk.dev/) (`@ai-sdk/openai`, `@ai-sdk/anthropic`, `@ai-sdk/openai-compatible`) via Obsidian `requestUrl`
- 🧮 [Personalized PageRank (Haveliwala 2002)](https://www-cs.stanford.edu/~taherh/papers/topic-sensitive-pagerank-tkde.pdf) and [Monte Carlo PPR (Fogaras 2005)](https://www.cs.cmu.edu/~dpelleg/download/pagerank.pdf) — retrieval algorithms

**Maintainers:** [@green-dalii](https://github.com/green-dalii) (author) · [@DocTpoint](https://github.com/DocTpoint) (co-maintainer since September 2026)

[![Star History Chart](https://api.star-history.com/chart?repos=GD4AI/obsidian-llm-wiki&type=timeline&legend=bottom-right&sealed_token=Xa2Oeo4ZXfP48muFa_nEj7wrUaENRLnE0bXSZM7EKTUhHHlmnDFmmxSW80NS8-kXm4kDDMbdzkrZ0MtcqUcmAxB1a1FVVmIIimncTWL9Zg7Ms7j8gnjdCpd0-SyvSc5ubCtUB2zkqtn_V4alrEi7UbBpTlNTdHPva_Vuar5lx9d-ousGG-zhpUk3cGaw)](https://www.star-history.com/?repos=GD4AI%2Fobsidian-llm-wiki&type=timeline&legend=bottom-right)
