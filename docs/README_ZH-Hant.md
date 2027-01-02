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

[![Karpathy LLM Wiki 外掛橫幅：由你的 Obsidian 筆記長出的一張互聯 Wiki 頁面網路](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/llm_wiki_banner.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/llm_wiki_banner.webp)

# 🧠 Obsidian 的 Karpathy LLM Wiki 外掛

一個把筆記與文件變成互聯、可查詢知識庫的 Obsidian 外掛。[Karpathy 的 LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f) 的構想，就在你平常寫作的那個編輯器裡。

**零嵌入圖譜檢索 • 原生 PDF、圖片與 Office 攝入 • 15 種以上 LLM 供應商 • 14 種語言 • 本機優先且無後端**

[![Version](https://img.shields.io/github/v/release/GD4AI/obsidian-llm-wiki?style=flat-square)](https://github.com/GD4AI/obsidian-llm-wiki/releases/latest)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue?style=flat-square)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/LICENSE)
[![Obsidian](https://img.shields.io/badge/obsidian-1.11.4%2B-purple?style=flat-square)](https://community.obsidian.md/plugins/karpathywiki)
[![Languages](https://img.shields.io/badge/languages-14-informational?style=flat-square)](#-語言)
[![Providers](https://img.shields.io/badge/providers-15%2B-cyan?style=flat-square)](#-模型)
[![Downloads](https://img.shields.io/badge/dynamic/json?logo=obsidian&color=483699&label=downloads&query=%24%5Bkarpathywiki%5D.downloads&url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json&style=flat-square)](https://community.obsidian.md/plugins/karpathywiki)
[![Release Obsidian plugin](https://github.com/GD4AI/obsidian-llm-wiki/actions/workflows/release.yml/badge.svg)](https://github.com/GD4AI/obsidian-llm-wiki/actions/workflows/release.yml)

[English](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/README.md) | [简体中文](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_CN.md) | **繁體中文** | [日本語](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_JA.md) | [한국어](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_KO.md) | [Deutsch](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_DE.md) | [Français](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_FR.md) | [Español](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_ES.md) | [Português](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_PT.md) | [Italiano](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_IT.md) | [Русский](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_RU.md) | [Nederlands](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_NL.md) | [Polski](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_PL.md) | [ไทย](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_TH.md)

[官網](https://llmwiki.greenerai.top/) | [Obsidian 插件市集](https://community.obsidian.md/plugins/karpathywiki) | [部落格](https://llmwiki.greenerai.top/zh/blog/) | [討論區](https://github.com/GD4AI/obsidian-llm-wiki/discussions)

🤔 [為什麼選擇這個外掛？](#-為什麼選擇這個外掛) | 🚀 [快速開始](#-快速開始) | ✨ [核心特性](#-核心特性) | 🌐 [生態](#-生態) | 🔍 [檢索原理](#-檢索原理) | 🤖 [模型](#-模型) | ❓ [常見問題](#-常見問題-faq) | 🔒 [隱私](#-隱私)

[![Ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/H7V1228WMD)

</div>

---

<p align="center">
  <a href="https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-01-before-after.webp">
    <img src="https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-01-before-after.webp" alt="左邊是原始筆記，右邊是由它生成的頁面：屬性、描述與相關概念" width="860" />
  </a>
  <br/>
  <em><b>左：</b>你原始的筆記，一字未動。<b>右：</b>由它生成的互聯 Wiki 頁面——屬性、別名、描述與相關概念。</em>
</p>

## 🤔 為什麼選擇這個外掛？

你寫筆記。筆記躺在資料夾裡。要找出哪些內容彼此相關，就得想起幾個月前就已經忘掉的線索。

Karpathy 的 LLM Wiki 構想已有其他開源實作，但沒有一個是一鍵安裝的 Obsidian 外掛。大多是 CLI 工具、Claude Code 技能或獨立的桌面應用；這個外掛直接跑在 Obsidian 裡——圖譜檢視、左側工具列與命令面板一應俱全。

### 我們刻意選擇的三件事

- 🪟 **Obsidian 就是執行環境。** 不用終端機、不用另一個應用、不用 Docker、不用 Python。從社群外掛安裝，按一下攝入，Wiki 從第一秒就存在你的 vault 裡。Obsidian 原生圖譜檢視負責畫出你的 `[[wiki-link]]` 圖譜——內建功能，零額外體積。
- 🧭 **乾淨且自包含。** 零依賴：沒有嵌入模型、沒有向量資料庫、沒有 pip 套件。一個外掛讀你的筆記、呼叫 LLM、把頁面寫進你的 vault。
- 🔌 **你已經付費的模型都能用。** Anthropic、Bedrock、OpenAI、ChatGPT Plan (Codex OAuth)、Gemini、DeepSeek、Qwen、Grok、Kimi、GLM、MiniMax、Step、Hunyuan、MiMo、Gemma、Ollama、LM Studio、OpenRouter、Anthropic 相容、自訂端點——十五種以上供應商，沒有一個必須提供嵌入端點。

### 你的原始筆記永遠不會被動到

外掛把你既有的資料夾嚴格視為**唯讀**。它建立的內容全都在專屬的 `wiki/` 資料夾裡——要檢查、用 Dataview 查詢，或在 `git diff` 裡一眼分出來，都很容易：

```text
your-vault/
├── notes/                       # 🔒 唯讀——永遠不會被修改或改寫
│   ├── machine-learning.md
│   └── attention-paper.pdf
└── wiki/                        # ✨ 由外掛生成與維護
    ├── index.md                 # 自動維護的頁面與別名目錄
    ├── sources/                 # 來源摘要 + 有實據的逐字引文
    ├── entities/                # 人物、組織、產品、事件
    └── concepts/                # 以 [[wiki-links]] 連結的理論、方法與術語
```

### 誰適合用

- **你想 5 分鐘設定完。** 從社群外掛安裝 → 選一個供應商 → 攝入一則筆記。幾秒內 `wiki/` 就出現頁面，不必先架 CLI、Python 或向量資料庫。
- **你想用自己的筆記得到答案**，而且每個答案都標明出自哪幾頁。用 Ollama 或 LM Studio，整段呼叫都留在你的機器上。
- **你以 14 種語言之一寫作或閱讀。** 介面與 Wiki 輸出互相獨立：中文 Wiki 搭配英文介面是支援的用法。
- **你想一鍵維護。** Lint 健康掃描與一鍵修復所有問題，能幫你盯住重複頁、斷鏈與孤立頁，不必逐頁手工整理。

*不適合你，如果你要的是* 通用型 ChatGPT 替代品、對 Confluence 或 arXiv 這類外部語料做 RAG，或一個有團隊協作的託管服務。答案只來自你的 vault，攝入範圍是你的 vault 加獨立檔案，而且沒有後端可供共用。

<details>
<summary>📊 <strong>我們與 CLI 版、桌面版 LLM Wiki 實作的比較</strong></summary>
<br/>

|  | Karpathy LLM Wiki（此外掛） | nashsu / llm_wiki | SamurAIGPT / llm-wiki-agent | atomicstrata / llm-wiki-compiler |
| --- | --- | --- | --- | --- |
| **交付方式** | ✅ 一鍵安裝的 Obsidian 外掛 | 🟡 Tauri 桌面應用 | 🟡 Claude Code / Codex / OpenCode / Gemini CLI 技能 | 🟡 TypeScript CLI 管線 |
| **依賴** | ✅ 無——只有外掛 | 🟡 Python 執行環境 + sqlite | 🟡 Claude Code / Codex / OpenCode 執行環境 | ❌ 嵌入模型 + 向量資料庫（依其文件） |
| **多語（介面 + Wiki 輸出）** | ✅ 14 種語言 | 🟡 EN / 中文 | ❌ 僅 EN | ❌ 僅 EN |
| **LLM 供應商** | ✅ 15 種以上（Anthropic、OpenAI、Bedrock、Gemini、DeepSeek、Qwen、Grok、Kimi、GLM、MiniMax、Step、Hunyuan、MiMo、Gemma、Codex OAuth、Ollama、LM Studio、OpenRouter、Anthropic 相容等） | 🟡 OpenAI 相容 | 🟡 透過 Claude Code / Codex 訂閱 | 🟡 OpenAI 相容 |
| **檢索與查詢管線** | ✅ PPR + Monte Carlo，跑在 `[[wiki-link]]` 圖譜上 | 🟡 2 跳衰減（4 訊號啟發式） | 🟡 Louvain 社群偵測 | 🟡 以區塊為單位的 BM25 + 語意搜尋 |
| **圖譜視覺化** | ✅ Obsidian 原生圖譜檢視（內建，零額外體積） | 🟡 桌面應用內自訂 sigma.js + graphology | 🟡 vis.js graph.html（獨立檔案） | ❌ 唯讀瀏覽器檢視器 |
| **攝入格式** | ✅ Markdown + PDF + 圖片 + Office（DOCX/PPTX/XLSX）——一個開關在原生 PDF（Anthropic / OpenAI / Bedrock / Gemini）與內建 MinerU 多格式後端之間切換 | 🟡 Markdown + PDF | 🟡 僅 Markdown / 程式碼檔案 | 🟡 僅 Markdown |

</details>

---

## 🚀 快速開始

**需求：** Obsidian 1.11.4 或更新版本，桌面版或行動版。其他都不需要——不必裝 Node、Python 或容器。用你自己的 API key，或用完全不需要 API 金鑰的本機模型。憑證存在 Obsidian SecretStorage，所以最低版本就是 1.11.4。

1. **安裝。** Obsidian → 設定 → 社群外掛 → 瀏覽 → 搜尋 **「Karpathy LLM Wiki」** → 安裝 → 啟用。或到 [社群外掛頁面](https://community.obsidian.md/plugins/karpathywiki) 點 **Add to Obsidian**。

   [![在 Obsidian 社群外掛清單中已安裝並啟用的 Karpathy LLM Wiki](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-02-install.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-02-install.webp)

2. **設定供應商。** 開啟 設定 → Karpathy LLM Wiki → 選一個供應商（OpenAI、Anthropic、Ollama、ChatGPT Plan (Codex OAuth) 等）→ 輸入 API key（本機模型不需要）→ 點 **測試連線** → **儲存設定**。設定有尚未儲存的變更時，**儲存設定** 按鈕會顯示警示圓點。

3. **攝入一則筆記。** 兩種方式：
   - ⌨️ **鍵盤：** `Cmd+P` / `Ctrl+P` → **「攝入單個原始檔」** → 選任意 Markdown 或 PDF 檔案。
   - 🖱️ **工具列圖示：** 點 Obsidian 左側工具列的貼紙圖示，立刻攝入目前開啟的筆記，不必翻選單。

   幾秒內，你的第一批 Wiki 頁面就會出現在 `wiki/sources/`、`wiki/entities/` 與 `wiki/concepts/`。

4. **查詢你的 Wiki。** 兩種方式：
   - ⌨️ **鍵盤：** `Cmd+P` / `Ctrl+P` → **「查詢 Wiki」**。
   - 🖱️ **工具列圖示：** 點 Obsidian 左側工具列的訊息圓圖示。

   右側會停靠一個類 Copilot 的側邊面板，你可以在裡面與 Wiki 對話。答案帶著 `[[wiki-links]]` 回到你的知識圖譜。

   [![查詢 Wiki 的答案出現在右側停靠面板，每一句都標出來源頁](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-07-query-citations.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-07-query-citations.webp)

就這樣。**攝入** 與 **查詢 Wiki** 都固定在左側工具列，隨時一鍵可用。（macOS 用 `Cmd`，Windows/Linux 用 `Ctrl`。）

### 核心指令

| 指令 | 作用 |
| --- | --- |
| 📥 **攝入單個原始檔** | `Cmd+P` / `Ctrl+P` →「攝入單個原始檔」——選一個 Markdown 或 PDF 檔案，得到實體／概念／Wiki 頁面。也可以：🖱️ 在目前筆記上點左側工具列的貼紙圖示。 |
| 📂 **從資料夾攝入** | `Cmd+P` / `Ctrl+P` →「從資料夾攝入」——批次攝入資料夾裡的每一則筆記，批次中會自動略過已攝入的檔案。 |
| 📑 **多選檔案攝入** | `Cmd+P` / `Ctrl+P` →「多選檔案攝入」——用雙欄檔案樹挑一個子集（含即時佇列與單檔取消）。 |
| 🔄 **從全部來源重建 Wiki** | `Cmd+P` / `Ctrl+P` →「從全部來源重建 Wiki」——用目前模型重讀所有來源：重建單一來源頁面、合併多來源共用頁面，並略過標記 `reviewed: true` 的頁面。 |
| ♻️ **掃描並重新攝入已更新筆記** | `Cmd+P` / `Ctrl+P` →「掃描並重新攝入已更新筆記」——掃描階段零 LLM 呼叫，找出內容漂移的來源筆記後透過批次佇列重新匯入。 |
| 🕒 **依允許時段排程匯入** | `Cmd+P` / `Ctrl+P` →「將資料夾加入允許時段匯入佇列」/「立即執行排程匯入佇列」——將自動匯入與可選的定期 Lint 限制在指定的 UTC 時段內。 |
| 🔍 **查詢 Wiki** | `Cmd+P` / `Ctrl+P` →「查詢 Wiki」——在右側停靠面板與你的 Wiki 對話；答案帶 `[[wiki-links]]`。也可以：🖱️ 點左側工具列的訊息圓圖示。 |
| 🛠️ **維護 Wiki** | `Cmd+P` / `Ctrl+P` →「維護 Wiki」——完整健康掃描：重複頁、斷鏈、空洞頁面、孤立頁、缺少別名、矛盾，以及尚未跟上最新來源版本的頁面。 |
| ⚡ **一鍵修復所有問題** | 在維護報告彈窗內——確認後依因果順序修復，附各階段報告。 |
| 📋 **重新生成索引** | `Cmd+P` / `Ctrl+P` →「重新生成索引」——用當前頁面與別名重建 `wiki/index.md`。 |
| 🕸️ **繪製目前設定中的 LLM Wiki 圖** | `Cmd+P` / `Ctrl+P` →「繪製目前設定中的 LLM Wiki 圖」——開啟 Obsidian 內建的圖譜檢視，只顯示你的 Wiki 資料夾，為每個標籤提供一組顏色，並在力參數仍為出廠預設時套用推薦 `Forces`。還有一種方式：🖱️ 點左側圖示列的展開書本圖示。 |
| ⏹ **取消** | `Cmd+P` / `Ctrl+P` →「取消當前提取」，或點狀態列——會在下一個批次邊界停下。 |
| 📊 **檢視攝入歷史** | `Cmd+P` / `Ctrl+P` →「檢視攝入歷史」——開啟可搜尋的「操作歷史」面板，瀏覽過去的攝入、Lint 報告與維護紀錄。 |

[![命令面板裡所有 Karpathy LLM Wiki 指令都收在同一個前綴下](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-03-commands.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-03-commands.webp)

| 之前 | 之後 |
| --- | --- |
| `notes/machine-learning.md`（一個單獨的檔案） | `wiki/concepts/supervised-learning.md`，帶 `[[bidirectional links]]`、別名、來源歸屬，以及 `wiki/index.md` 裡的一筆條目 |

📖 操作教學收在 [GitHub Discussions → Guides](https://github.com/GD4AI/obsidian-llm-wiki/discussions/categories/guides)。覺得有用？[到 GitHub 給個 Star](https://github.com/GD4AI/obsidian-llm-wiki) 就能追蹤新版本。

---

## ✨ 核心特性

### 📚 知識品質

- 🔍 **實體與概念提取**——LLM 把實體（人物、組織、產品、事件）與概念（理論、方法、術語）抽成獨立頁面。粒度可設定（極簡 → 精細，另有自訂），讓你在成本與深度之間取捨。
- 🏷️ **強制別名**——每一頁至少帶一個別名（翻譯、縮寫、變體），跨語言的重複偵測才有依據。
- 🔄 **分級重複偵測**——Tier 1（名稱直接相符：跨語言、縮寫、高相似度標題）一律驗證；Tier 2（共享連結、中等相似度）用剩下的 token 預算補齊。標題或別名相同的頁面，也會搭配跨語言訊號一起比對。
- 🧩 **智慧合併與矛盾狀態**——重複頁合併時保留別名；經過多輪合併的頁面會追到最終目標，方向互相衝突的候選頁會被略過，而不是硬猜。矛盾會標示出來並附來源；`reviewed: true` 的頁面不會被覆寫。
- 🎨 **一套標籤詞彙，由你決定**——一頁可以帶哪些標籤，來自你筆記裡的巢狀標籤、Wiki 頁面上既有的標籤，以及 設定 → Wiki 配置 → 標籤（Tags)詞彙表配置 裡的 自定義 (使用者定義) 清單。提示詞、寫入閘門、Lint 與重新打標籤讀的都是這同一份清單，所以模型拿到的就是會落到磁碟上的；清單以外的值會被丟棄，永遠不寫入。小型模型仍會跑偏（大約每十次有一次會回傳模型自己的分類）——閘門會擋下來，Lint 會回報那一頁。設計錨點：[Issue #328](https://github.com/GD4AI/obsidian-llm-wiki/issues/328)。
- 🧭 **禮讓使用者手寫規範筆記**——可選設定 `canonicalEntityFolders`（預設為空），當擷取的實體或別名已屬於該資料夾下的既有筆記時，寫入重新導向存根而不重複建頁，維持雙鏈、圖譜與 Query 可用。
- 🖼️ **實體／概念頁 `## Figures` 區塊**——當來源筆記包含已分析的本地圖片時，自動注入帶圍欄的 `## Figures` 區塊（每條最多 2 張、每頁最多 3 張，尊重 `reviewed: true`），供 Query Wiki 檢索。

[![一頁生成好的概念頁：寫入時使用的詞彙標籤、別名 AF 與 AFib、定義，以及與它相關的頁面](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-04-entity-page.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-04-entity-page.webp)

### 📄 文件 / PDF / 圖片攝入

六種入口，每次攝入可切換：

| 入口 | 格式 | 運作方式 |
| --- | --- | --- |
| **1. 🧾 內建 MinerU 後端** | PDF、圖片（PNG/JPG/WebP/GIF/BMP）、Office（DOC/DOCX/PPT/PPTX/XLS/XLSX） | 設定 → Wiki 配置 → Markdown 轉換後端 → **MinerU 線上 API**。由 [MinerU 的 Precise 解析器](https://mineru.net/apiManage/docs) 驅動。適合掃描論文與重視版面的 Office 檔案。 |
| **2. ☁️ 原生支援 PDF 的雲端供應商** | PDF | Anthropic、OpenAI、Google Gemini 與 AWS Bedrock（Anthropic + OpenAI 變體）開箱就能把 PDF 當成 file part 直接讀。除了選供應商，不需要任何設定。 |
| **3. 🖥️ Apple Silicon 上的本機 PDF** | PDF | [oMLX](https://github.com/jundot/omlx) 內建 Microsoft Markitdown，在伺服器端把 PDF 轉成 Markdown，所以模型讀的是文字。掃描版 PDF 需要在 oMLX 裡選一個 OCR 引擎（[Unlimited-OCR-2](https://huggingface.co/baidu/Unlimited-OCR-2) 是調校過的選擇；PaddleOCR-VL 會被接受但輸出定位標記）。把外掛指向 oMLX 作為 Custom OpenAI-Compatible 供應商，並開啟 **強制啟用 PDF 支援**。PDF 全程不離開你的機器。 |
| **4. 🛠️ 第三方擷取工具（MinerU 線上 UI）** | PDF、Office、圖片 | 用 [MinerU Extractor 線上服務](https://mineru.net/OpenSourceTools/Extractor) 快速手動處理一次，不必接 API token。把下載好的 `.md` 放進 vault，再當一般 Markdown 筆記攝入。 |
| **5. 🔌 強制啟用 PDF 支援** | PDF | 適用於其他任何接受 file part 的 OpenAI/Anthropic 相容端點（設定 → LLM 配置 → LLM 高階參數）。失敗會以本地化 Notice 呈現。 |
| **6. 🖼️ Markdown 內嵌圖片** | `.md` 內的本機 `![[image.png]]` 與 `![alt](image.png)` | 在進階設定開啟 **在 Markdown 攝入時分析嵌入圖片**。每張本機圖片都會與最接近的 Markdown 段落一起分析。 |

<details>
<summary>🔧 <strong>底層機制、有界快取、token 上限與 Office 格式注意事項</strong></summary>
<br/>

- **MinerU 上限與 token 生命週期**——token 存在 SecretStorage，大約 90 天後過期（`401` 訊息會指出要更新的頁面）。上限是每份 PDF 200 MB / 200 頁，每個壓縮檔 256 MB / 10,000 個檔案。
- **MinerU 壓縮檔圖片**——從 MinerU 壓縮檔解壓的圖片會存放在依內容雜湊命名的 Vault 資料夾（單張上限 5 MB、總計 50 MB、最多 50 個檔案），將確認存在的圖片連結寫回筆記，並在攝入報告列出未能保存的圖片與原因。
- **內嵌圖片上限與稽核軌跡**——以 20 MiB 的視覺證據包送出，單張上限 10 MiB；遠端 URL 從不下載。可選擇開啟 **將內嵌圖片視覺證據儲存到來源頁**，在生成的來源頁加上可折疊的稽核區段。
- **🗄️ 有界快取**——`.obsidian/plugins/karpathywiki/pdf-cache/` 以內容雜湊 + 模型 + 轉換器版本為鍵，儲存轉換後的 Markdown；總量 100 MB / 1,000 筆 / 單筆 10 MB 上限，依 mtime 做 LRU 淘汰。
- **📝 可選的 vault 側車檔案**——設定 → Wiki 配置 → Wiki 資料夾 → **將轉換後的 Markdown 寫入 Vault** 會在來源 PDF 旁寫一份 `<basename>.pdf.md`（預設關閉——預設是只留快取）。
- **🛡️ 逐字轉錄提示詞**——OCR 風格的轉換，搭配 `[illegible]` / `[figure: ...]` 這類反幻覺標記；小型本機模型多包的 Markdown 圍籬會在寫入快取前自動清掉。
- **🔁 來源頁逐字引文**——每個生成的 `sources/<slug>.md` 頁面都帶一個 *Mentions in Source* 區段，內容取自提取階段為各實體／概念抓到的同一批逐字引文，讓底層文件有實據可循地追溯回來源文字。
- **Office 格式注意事項**——Obsidian 不原生渲染 `.docx` / `.xlsx` / `.pptx`（[file-formats](https://obsidian.md/help/file-formats)），所以實際流程是：MinerU 轉成 `.md`，外掛把這個 `.md` 攝入成 Wiki 頁面，原始 Office 檔案留著備查。若需要內嵌 Office 預覽，可搭配 Pandoc Plugin / Docxer / Md Importer / Office Reader 這類社群外掛。

</details>

📖 所有路徑的完整設定教學（雲端供應商、oMLX 硬體分級、MinerU 安裝、Pandoc/Calibre 離線 EPUB 轉換、快取整理）→ **[docs/PDF-OCR-GUIDE.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/PDF-OCR-GUIDE.md)**

### 💬 查詢與維護

**檢索與回答**

- 🧭 **5 階段 PPR 級聯**——在 `[[wiki-link]]` 上跑 Personalized PageRank，得到圖感知的多跳上下文（見 [檢索原理](#-檢索原理)）。
- 🔤 **正文感知的詞法評分**——快速路徑用 BM25F 對標題、別名、摘要與正文評分，頁面上最長的文字也能進入評分器。正文裡普遍出現的常見詞會被降低權重；標題、別名與摘要的比對則維持不變。這是本專案在召回上做過最大的一次改進。
- 🧩 **相關頁雙桶排序上限**——一個樞紐頁再也無法把其他頁全拉向自己。每次寫入都依 `RELATED_BUDGET` 執行雙桶排序封頂（`noteGrounded` + `crossSource`，如 `standard: 5 + 3 = 8`）與依粒度生效的同級上限（`3 / 3 / 2 / 1`）。
- 📏 **自適應答案預算與動態插圖**——自動模式對雲端服務預設 `64K` token、對本地執行環境預設 `8K`（依模型上下文視窗自動裁切；手動設定與 `0` 無上限仍優先）。支援多模態的 Query Wiki 模型會在預算內動態掛載相關本地圖片，並依真實 token 用量校準。查詢圖片會自動縮小，每輪只取得一次；你明確要求的第一張圖片會完整保留。
- 🔖 **學術格式的引用**——每個論點都標出它出自哪些 Wiki 頁面；目標頁面解析不到的引用會顯示為未驗證，不再變成死連結。輸入框會隨著內容一起長高；清掉紀錄，這些話也就一筆勾銷。
- 🪟 **右側停靠面板**——查詢 Wiki 在像 Copilot 的右側分頁開啟，不再是置中的彈窗。每一輪的狀態以細刻度顯示，浮動的問題清單也能從鍵盤開啟。
- 🔁 **失敗可重試，結果更清楚**——某輪查詢失敗時會出現 **重試** 按鈕，重試會保留你修改過的草稿。結果會標出因預算被排除的頁面、已附加的圖片，以及視覺請求是否退回成文字回答。
- 🕸️ **依標籤上色的圖譜檢視**——一條指令開啟 Obsidian 內建的圖譜檢視，只保留你的 Wiki 資料夾，為每個標籤提供一組顏色；僅在四項力參數缺失或仍為出廠預設時寫入推薦 `Forces`（`0.5 / 20 / 0.75 / 500`）。手動設定的顏色或力參數不會被覆蓋。`index.md` 與 `log.md` 被排除，因為節點大小等於連結數：一個連到所有頁面的索引會把圖譜變成一顆毫無可看之處的星形。

**維護與修復**

- 🔍 **Lint 健康掃描**——一個指令找出重複頁、斷鏈、空洞頁面、孤立頁、缺少別名與矛盾。它也會列出鄰域已經結晶化的樞紐頁——樞紐本身頂替了那些內容再也連不起來的連結。
- 🕰️ **來源舊版本頁面**——實體頁與概念頁會為每個來源記錄版本。重新攝入時沒有涵蓋到的頁面（例如寫入因長度而被截斷的頁面），會在 Wiki 自檢的「依據來源舊版本撰寫的頁面」區段列出；`reviewed: true` 的頁面也包含在內。確認過那一頁之後，刪掉對應的 `source_revisions:` 條目即可。
- ⚡ **一鍵修復所有問題**——確認後依因果順序修復：補別名 → 合併重複 → 修斷鏈 → 連結孤立頁 → 擴充空洞頁面，附各階段報告。
- 🧷 **合併重複前先確認**——確認框最多預覽 10 對重複頁；清單不完整時也會說明。
- 📊 **操作歷史面板**——可搜尋、可篩選的介面，瀏覽過去的攝入、Lint 報告與維護紀錄。
- 🔄 **從全部來源重建 Wiki**——使用目前模型與設定重讀所有來源，重建單一來源頁面、合併共用頁面並保留 `reviewed: true` 頁面（執行前先顯示預估 token 與頁面數量）。
- ♻️ **掃描並重新匯入已更新筆記**——掃描階段零 LLM 呼叫；發現漂移筆記後，你可以從勾選清單挑出要重新匯入的筆記，再讓它們走回批次佇列、進度列與報告視窗。
- 🕒 **UTC 允許時段排程**——可選的下拉時段設定（僅在啟用自動監看或定期 Lint 時顯示），支援跨午夜時段與每日檔案上限。非暫時性失敗會計入每日上限；同一檔案累計 3 次後就會被移除。取消正在執行的排程佇列時，剩餘佇列會暫停；從狀態列開啟佇列並選擇 **立即執行** 才會繼續。
- 🗂️ **佇列一目了然**——有排程檔案在等待時，點狀態列即可開啟佇列，查看排隊中的檔案、下一個允許時段與每日額度，並直接執行或清空佇列。

[![Wiki 維護報告：狀態列、找到的斷鏈，以及一次修完的一鍵修復按鈕](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-08-lint-report.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-08-lint-report.webp)

<details>
<summary>⚙️ <strong>花錢之前就會跑到的閘門，以及左右每次執行的設定</strong></summary>
<br/>

**呼叫前的閘門與回退控制**

- 🛡️ **攝入前閘門**——空白、只有空白字元或只有 frontmatter 的筆記，在呼叫 LLM 之前就被拒絕；內容雜湊去重抓出不同路徑下的相同檔案。
- 🚦 **攝入候選項閘門**——需自行開啟（`skipMentionOnlyCandidates`，預設關閉）。只在括號、列舉或短清單項目裡出現一次的候選項，會在花掉一次生成與一次去重呼叫之前先被剪掉。它只對已經實測過的語言生效；跨語言的筆記不會被無聲地閘掉。
- 🚧 **修復斷鏈的「維持原狀」結果**——設定 → 顯示進階設定 → **為無法解析的連結建立佔位頁**（預設開啟）。關掉之後，斷鏈會留在每一份 Lint 報告裡，直到有真實來源定義它，而不是變成一個空佔位頁。
- 🔁 **舊版查詢評分器開關**——設定 → 顯示進階設定 → **舊版查詢評分器**，改跑上一版手工調校的線性排序，而不是預設的 BM25F 評分器。

**八個會左右一次執行的設定**

外掛大部分的行為都替你決定好了。以下八個設定會改變這些行為，每一個都對應一種使用者真的會遇到的問題：

| 設定 | 位置 | 改變什麼 |
| --- | --- | --- |
| **串流攝取請求** | 顯示進階設定 | `auto` 在行動端串流；`always` 與 `never` 強制指定。串流能讓長時間的攝入不會撞上供應商的閒置逾時。 |
| **思考檔位** | LLM 高階參數 | `default` / `low` / `medium` / `high`。AI SDK 依供應商翻譯這個檔位，不牽涉手寫的供應商欄位。 |
| **每次呼叫的最大輸出 Token 數** | LLM 高階參數 | 兩個方向都能調：推理模型在寫作前就把預算花光時調高，想壓成本時調低。留空則向模型要它自己的上限。 |
| **模型上下文視窗** | LLM 高階參數 | 上限不再能超過視窗，小型本機模型不會收到它吃不下的數字。 |
| **LLM 併發度** | LLM 配置 | 1–20 個並行呼叫。調高讓大批攝入早點結束，調低讓本機模型留在記憶體裡。 |
| **提取重點與內容生成要求** | 顯示進階設定 | 寫進 `schema/config.md` 的自由文字。影響模型提取什麼內容，你不必手改 schema。 |
| **按步驟設定輸出模式與思考** | LLM 高階參數 | 只覆寫某一步（提取、合併、查詢）的文字模式或思考檔位，其他步驟不動。 |
| **排除的檔案** | Obsidian 自己的清單 | 資料夾攝入、檔案監看與自動路徑都遵守你在 Obsidian 設定的排除規則。 |

</details>

### 🦙 本機優先

- 🖥️ **Ollama、LM Studio、OpenRouter、自訂端點**——開箱即用。本機模型可以應付查詢（上下文視窗較小）；2,000 頁 vault 的攝入通常受益於長上下文雲端模型。
- 📄 **Apple Silicon 上的 PDF OCR 全程本機**——見上方 [文件 / PDF / 圖片攝入](#-文件--pdf--圖片攝入)。
- 🔐 **ChatGPT Plan (Codex OAuth)**——桌面用 loopback，行動用裝置代碼；憑證只存在 Obsidian SecretStorage。

### 🌐 語言

- 🌍 **14 種介面語言**——English、简体中文、繁體中文、日本語、한국어、Deutsch、Français、Español、Português、Italiano、Русский、Nederlands、Polski、ไทย。介面與 Wiki 輸出語言互相獨立——你的 Wiki 可以是中文，介面是英文。
- 📚 **14 種 Wiki 輸出語言**——同一組語言；在 設定 → Wiki 配置 選擇，另有「自定義...」選項可臨時指定提示詞。
- **每個語系的 UI 字串都已完整翻譯**——每個標籤、彈窗與通知。新增更多語言由貢獻者驅動（PR #159 的模式）。

[![介面語言與 Wiki 輸出語言是兩個獨立設定，所以中文 Wiki 可以搭配英文介面](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-06-language-settings.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-06-language-settings.webp)

### 📝 外掛讀取的 frontmatter 鍵

這些鍵寫在你自己的筆記裡，會改變攝入的行為。全部可選，沒有這些鍵的筆記與以前完全一樣。

| 鍵 | 形式 | 外掛拿它做什麼 |
| --- | --- | --- |
| `aliases` | 清單 | 筆記的其他標題。會寫到這篇筆記對應的 `sources/` 頁面上，並參與判斷筆記自身的主題是否已有頁面。 |
| `tags` | 清單 | 作為 `domains:` 寫進那篇「筆記自身主題」的頁面。 |
| `language` | 字串 | 筆記的語言。當它與你的 wiki 輸出語言不同時，外掛跳過「只是被提到、不足以建頁」的判定，因為那些名字是譯名。 |
| `sourceLemma` | `false` | 不再為這篇筆記的檔名建頁。 |

**為什麼有 `sourceLemma: false`。** 攝入會給筆記自身的主題建一頁，因為擷取記錄的是「文中提到了什麼」，不是「這篇講什麼」。這對 `Klotho.md` 是對的；對 `2026-06-01 會議記錄.md` 或剪藏的網文是錯的——檔名只是一個容器，永遠不會有人連結它，而那一頁你沒要過。給這類筆記加上這個鍵即可。沒有這個鍵的筆記不受影響。

---

## 🌐 生態

外掛和你的其他 Obsidian 工具組合使用——下面每一個工具都接進 `[[wiki-link]]` 圖譜，不必改任何程式碼。

- 📄 **[MinerU 多格式後端](https://mineru.net/apiManage/docs)**——過去要另開 CLI／UI 的步驟，現在只是外掛裡的一個開關；見 [文件 / PDF / 圖片攝入](#-文件--pdf--圖片攝入)。[MinerU 線上服務](https://mineru.net/OpenSourceTools/Extractor) 與[自行架設 MinerU](https://github.com/opendatalab/mineru) 也都支援。
- 🕸️ **Obsidian 圖譜檢視**——在任何 Wiki 頁面開啟原生圖譜；每個 `[[wiki-link]]` 是一個節點，每條反向連結是一條邊。內建功能，零額外體積。「繪製目前設定中的 LLM Wiki 圖」指令開啟的是同一個檢視，但已按你的 Wiki 資料夾過濾、依標籤上色，並在力參數未修改時套用推薦預設值。

  [![「繪製目前設定中的 LLM Wiki 圖」指令開啟的 Obsidian 原生圖譜檢視：圖譜已過濾到 Wiki 資料夾，每個標籤各有一組顏色](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-05-graph-view.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-05-graph-view.webp)

- ✂️ **[Obsidian Web Clipper](https://obsidian.md/clipper)**——官方瀏覽器擴充。把網頁（文章、部落格、Reddit 討論、Hacker News、研究論文、YouTube 字幕）存到 vault 裡任一資料夾，再執行 **從資料夾攝入**，批次抽出實體與概念。
- 📊 **[Dataview](https://github.com/blacksmithgu/obsidian-dataview)**——用 DQL（`LIST FROM "wiki/entities" WHERE contains(tags, "person")`）或 JS API 像查資料庫一樣查 Wiki。外掛在每一頁寫標準 frontmatter（`tags:`、`type:`、`aliases:`）。
- 🌿 **Git**——用任何 Git 客戶端做版本控制。因為外掛絕不改寫你的來源檔案、只在 `wiki/` 底下寫入，`git diff` 能乾淨分開你的編輯與 LLM 生成的內容。
- 🎞️ **[Marp Slides](https://github.com/samuele-cozzi/obsidian-marp-slides)**——透過 Marp frontmatter（`marp: true`）把任何 Wiki 頁面變成投影片。
- 🖼️ **Canvas**——把 Wiki 卡片拖到 Obsidian 原生無限畫布上，以 `[[wiki-links]]` 拼出學習指南、心智圖或研究概覽。

---

## 🔍 檢索原理

大多數「AI 搜尋」外掛把筆記切碎成區塊，再嵌入向量資料庫。我們不這樣做。[Karpathy 反對 RAG 的論點](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f) 是：切碎會破壞 LLM 在整張知識圖譜上推理的能力——這個論點在實務上站得住。我們改走一條你已經在維護的路：你寫下的 `[[wiki-links]]`。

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

### 5 階段種子選擇級聯

當你問「*Microsoft 是誰創辦的？*」，查詢 Wiki 在生成任何答案前會跑五個階段：

1. **Lex 快速路徑**——用 BM25F 對每個實體／概念的標題、別名、摘要與正文評分，帶欄位飽和，IDF 來自真實的文件頻率表。免費、即時，也是後續每一步的把關。
2. **LLM 關鍵詞生成**——LLM 從你的問題提出 8–12 個跨語言關鍵詞（同義詞、縮寫與抗 token 重疊的詞，一次呼叫處理完）。
3. **本機子字串掃描**——每個生成的關鍵詞在本機重新對頁面標題、別名與正文片段比對。不花額外 LLM 呼叫；補上容噪的召回。
4. **LLM KB 回退**——lex 加關鍵詞掃描只給出弱信號時，LLM 對 top-N 候選在整個 Wiki 上重做一次語義篩選。
5. **PPR 圖譜擴展**——從候選種子集出發，在 `[[wiki-link]]` 圖譜上跑 Personalized PageRank（Haveliwala 2002）。圖感知的多跳上下文就是這裡來的：*「比爾蓋茲」* → *「Microsoft」* → *「競爭對手」*，而不是只靠字面標題重疊。

級聯在第一個給足信號的階段就截斷——沒有固定的 5 階段成本；lex 足夠時不呼叫 LLM；只有 lex 加關鍵詞掃描不夠時才走語義回退。

檢索現在也更快、更省記憶體：在大型 vault 上，首次查詢的等待時間與記憶體用量都約減半，後續追問依然很快。部分查詢的結果會與上一版不同，稀有詞的命中率上升。

### 查詢擴展，以及一條回頭路

級聯走到圖譜階段時，查詢會先擴展兩次才選種子：一次用 Wiki 自己的詞，再一次用 LLM 提出的詞。擴展詞的合計權重最多只有原查詢的一半，所以稀有詞或單一標題的查詢不會被大量擴展詞淹沒。達到這個上限時，較後面的候選頁面會從未受上限限制的擴展結果補回來，關聯頁面不會全被擠掉。

這項改動修正了精確標題與稀有詞查詢的主要問題。它也有代價：達到上限時會多跑一輪本機搜尋；在 8K 本機模型預算下，補回來的頁面可能會被丟掉。擴展不能讓每個問題都更好：仍有少數問法偏弱，記錄在 [Issue #1255](https://github.com/GD4AI/obsidian-llm-wiki/issues/1255) 中。

如果檢索結果比上一版差，可以在 `設定 → 顯示進階設定` 裡開啟 **舊版查詢評分器**，換回上一版的評分方式。

### 規模化之後的 Personalized PageRank

我們用 Monte Carlo PPR（Fogaras 2005）——3,000 條隨機漫步 × 每條 50 步——加上 Haveliwala 2002 的 dead-end 規則。成本是 **O(K × L)**（K = 漫步條數，L = 每條步數），與頁面數無關，所以 2,000 頁的 vault 和 200 頁的 vault 擴展延遲一樣。

**PPR @5 = 27.1%，純 kNN 基線 24.1%**，量測於一份專案 vault。這份語料沒有公開，所以請把這個數字讀成專案為自己做的比較，而不是對你的 vault 的保證；`tools/dev-instrument/run-recall-harness.mjs` 就是對 vault 量測召回的測試工具。

### 為什麼不用嵌入

我們在 [Issue #175](https://github.com/GD4AI/obsidian-llm-wiki/issues/175) 刻意否決了嵌入路線。圖譜信號本來就在——每條 `[[wiki-link]]` 都是一條人手維護的「這兩者相關」邊，而且我們支援的供應商大多（Ollama、LM Studio、Anthropic、Bedrock、Kimi、GLM、MiniMax）根本沒有 `/v1/embeddings` 端點。加入嵌入模型意味著每頁一次下載、每個供應商一個適配器，而檢索品質一點也不會變好。

---

## 🤖 模型

十五個有名有姓的供應商，外加任何 OpenAI 或 Anthropic 相容端點。依檔位分級的完整選型表——雲端、本機、OCR、量化、硬體——在 **[docs/MODEL-GUIDE.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/MODEL-GUIDE.md)**，內容已與 [models.dev](https://models.dev/) 核對過。

- **前沿雲端**——Anthropic、OpenAI、Google Gemini、xAI Grok、Moonshot Kimi、Zhipu GLM、MiniMax。Anthropic、OpenAI 與 Gemini 原生支援 PDF。
- **平價與開放權重**——DeepSeek、Alibaba Qwen、Step、Tencent Hunyuan、Xiaomi MiMo、Google Gemma。
- **企業級**——AWS Bedrock（Anthropic 與 OpenAI 變體，支援 API 金鑰、AWS SSO 或 IAM 金鑰驗證）與透過 Codex OAuth 使用的 ChatGPT Plan。
- **本機與閘道**——Ollama、LM Studio、OpenRouter、Anthropic 相容閘道。

### 什麼才重要

- 🧠 **上下文視窗 ≥ 200K token**，適用於超過約 500 頁的 vault。低於 200K 時，級聯可能為了塞進視窗而捨掉較早的階段。
- ⚖️ **指令遵循品質比模型本身的智力更重要**——提取任務要挑跟得住 schema 模板的模型，不是排行榜上分數最高的那一個。
- 🔌 **嵌入端點無關緊要**——我們不用嵌入。沒有 `/v1/embeddings` 端點的供應商也照常能用。
- 🦙 **本機管查詢，雲端管攝入**——2,000 頁 vault 的攝入通常需要長上下文雲端模型；262K 的本機模型足以應付大多數查詢。
- 🔧 **自訂請求標頭與韌性串流**——每個供應商在 API Base URL 正下方都有自由文字的自訂請求標頭欄位（內附 OpenCode 預設與 `/v1/responses` 變體）。桌面端跨來源請求被拒時，串流改走 `node:https` 傳輸重試，而不是降級成緩衝式回答。

<details>
<summary>🔐 <strong>供應商驗證邊界：Codex OAuth 與 AWS Bedrock（API 金鑰 / AWS SSO / IAM 金鑰）</strong></summary>
<br/>

### Anthropic vs OpenAI vs Codex OAuth——三者是不同的供應商

- **Anthropic（及其 Bedrock 變體）**——單獨計費的 Anthropic Platform API key。
- **OpenAI**——單獨計費的 OpenAI Platform API key。
- **ChatGPT Plan (Codex OAuth)**——實驗性的獨立供應商，在瀏覽器或裝置代碼登入後使用符合資格的 Codex 額度；可用性取決於 OpenAI Codex 的驗證與額度政策，不是方案名稱。這是第三方的 Codex 相容功能，不是 OpenAI 的合作項目，也不是通用 ChatGPT API。

### AWS Bedrock——三種驗證方式

設定 → LLM 配置 → Bedrock（Anthropic / OpenAI）支援三種驗證方式，只索取該模式實際需要的輸入：

- **API 金鑰**——bearer token 方式；已經在用 Bedrock API 金鑰的人的建議選項。
- **AWS SSO**——IAM Identity Center 裝置流程。點 **使用 AWS SSO 登入**，在瀏覽器貼上驗證碼，外掛就在 SecretStorage 裡把 SSO token 換成暫時的角色憑證，再用自行實作的 SigV4 為每個請求簽章（沒有引入 AWS SDK）。
- **IAM 金鑰**——給沒有 SSO 的環境（CI、排程批次作業）用的靜態存取金鑰，存放在 SecretStorage，並在記憶體中快取。

三種驗證方式都遵守同一套 Obsidian SecretStorage 規範（憑證不進 `data.json`、日誌或文件），也共用同一套不依賴 AWS SDK、完全自行實作的 OIDC + SigV4。

</details>

📖 完整選型表（雲端 + 本機 + PDF OCR + Codex OAuth + 量化 + 硬體分級）→ **[docs/MODEL-GUIDE.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/MODEL-GUIDE.md)**

---

## ❓ 常見問題 (FAQ)

### 這個外掛到底做什麼？

選一則筆記、一個資料夾，或一次挑幾個檔案：LLM 抽出實體與概念，寫出一套帶 `[[bidirectional links]]` 的互聯 Wiki，放在 `wiki/` 底下。提出問題，答案就來自這些頁面，並標出引用來源。你的原始筆記永遠不會被修改。

### 我現有的 Wiki 在升級時安全嗎？

✅ 自 v1.0.0 起向後相容。在任何頁面設 `reviewed: true`，那一頁就不會被覆寫。升級不會改寫你的 vault，PDF 轉換預設只留快取，除非你主動開啟 vault 側車檔案。實體頁與概念頁現在會多存一個 `source_revisions:` 欄位；舊頁面照常載入，無須遷移。

### 這和 RAG 聊天機器人有什麼不同？

不切區塊、不用嵌入、不需要向量資料庫。Personalized PageRank 跑在你已經維護的 `[[wiki-link]]` 圖譜上，不用任何嵌入成本就能得到多跳上下文。

### 怎麼控制 API 成本？

批次攝入時用 **粗放** 或 **極簡** 提取粒度。已攝入的檔案會自動跳過。自動維護預設 **關閉**，Lint 在修復前先顯示確切數量——沒有你的同意就不會產生費用。部分提示詞會重用供應商端的快取，以降低重複呼叫的成本與等待時間：Anthropic 會快取較長的系統提示詞，直接連官方 OpenAI 端點時也會嘗試重用快取。並非每個重複請求都能命中快取。

### 怎麼取消正在跑的操作？

點狀態列（顯示「*提取中... 點選取消*」），或執行 `Cmd+P` / `Ctrl+P` → **「取消當前提取」**。會在下一個批次邊界停下。如果取消的是排程佇列的一次執行，剩餘佇列會暫停；從狀態列開啟佇列並選擇 **立即執行** 才會繼續。

### 哪裡可以求助？

回報錯誤到 [GitHub Issues](https://github.com/GD4AI/obsidian-llm-wiki/issues) · 提問與功能請求到 [GitHub Discussions](https://github.com/GD4AI/obsidian-llm-wiki/discussions) · 外掛日誌在開發者主控台（`Ctrl+Shift+I` / `Cmd+Option+I`）。

---

## 🔒 隱私

此外掛已上架 Obsidian 社群外掛市集，並接受安全性與權限的自動化審查。

- 🚫 **沒有自己的後端、沒有遙測、沒有資料收集。** 純本機軟體，跑在 Obsidian 裡。外掛不營運任何伺服器，也不往任何地方回報。
- 🔐 **網路存取要你自己開啟，範圍也說得清楚。** 只用來連你設定的服務：你的 LLM 供應商，以及——如果你把 Markdown 轉換後端設成 MinerU 線上 API——`mineru.net`。第二個要特別點名：它把文件上傳到一個你沒有選擇、也不公布保留政策的司法管轄區。[文件在哪裡被處理](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/PDF-OCR-GUIDE.md#-where-your-document-is-processed) 列出每一條路徑與檔案的去向。
- 📁 **Vault 檔案存取**只用於 Wiki 管理（讀筆記、在 `wiki/` 底下生成頁面、掃描斷鏈、偵測重複）。外掛從不修改你的來源檔案。
- 📋 **剪貼簿存取**只由查詢面板的「複製」按鈕使用——而且只在你點它的時候。
- 🛡️ **降低提示注入風險**——筆記內容、Wiki 頁面、對話歷史與檢索到的頁面，在進入模型提示詞之前都會標示為資料，而不是指令。

要完全本機，請用 **Ollama** 或 **LM Studio**。用本機供應商時，你的資料永遠不離開你的機器。

---

## 💖 支持專案

Karpathy LLM Wiki 免費、自架，沒有自己的後端。如果它已成為你知識工作流程裡重要的一部分：

- ☕ **[在 Ko-fi 上請我喝杯咖啡](https://ko-fi.com/greenerdalii)**——單次或每月
- 💳 **[透過 PayPal 打賞](https://paypal.me/greenerdalii)**——單次打賞
- ⭐ **[Star 這個倉庫](https://github.com/GD4AI/obsidian-llm-wiki)**——幫助更多人發現這個專案

感謝以下朋友支持這個專案：

[@jameses-cyber](https://github.com/jameses-cyber)、[@issaqua](https://github.com/issaqua)、Dikson Choi、John、Peter

---

### 🛠️ 參與貢獻

錯誤回報與 pull request 都歡迎。[CONTRIBUTING.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/CONTRIBUTING.md) 說明建置、測試迴圈與一個改動必須通過的檢查；[CODE_OF_CONDUCT.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/CODE_OF_CONDUCT.md) 很短。[ROADMAP.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/ROADMAP.md) 列出計畫中的工作，[CHANGELOG.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/CHANGELOG.md) 記錄已經出貨的內容。

**從原始碼建置：** `pnpm install`、`pnpm build:dev`、`pnpm gate:1`——最後一個指令一次跑完 lint、架構檢查、型別檢查、build、測試與 CSS lint。`tools/dev-instrument/` 是只給開發用的量測工具：它在沒有 Obsidian 執行環境的情況下，對磁碟上的資料夾跑真正的 `WikiEngine.ingestSource`，印出每個任務的 token 用量與 wall-clock 耗時——changelog 裡的效能數字就是這樣來的。面向使用者的 CLI 在另一個倉庫——`npm i -g karpathywiki-cli`。

---

## 🔭 其他專案

- **[obsidian-llm-wiki-cli](https://github.com/green-dalii/obsidian-llm-wiki-cli)**——同一個 `WikiEngine`，不含算繪器：`npm i -g karpathywiki-cli`，然後 `karpathywiki-cli ingest --sources <path> --wiki <path> --provider <id> --key <key>`。
- **[pi-shift-router](https://github.com/green-dalii/pi-shift-router)**——[pi-coding-agent](https://github.com/earendil-works/pi) 的任務級路由器：由一個小型模型擔任判官，把每一輪標成例行或要緊，選中的檔位決定模型、工具與回退鏈。MIT。→ [shiftrouter.greenerai.top](https://shiftrouter.greenerai.top/)
- **[dsh-shift-router](https://github.com/green-dalii/dsh-shift-router)**——同一套路由設計，針對 [dsh-coding-agent](https://github.com/earendil-works/dsh) 執行環境。MIT。
- **[dsh-plugin-dev-skill](https://github.com/green-dalii/dsh-plugin-dev-skill)**——DSH 這一側的 Obsidian 外掛工作流：建立工作區骨架、推動 Red→Green 迴圈、跑與本倉庫相同的品質閘門，最後留下一個可以直接發佈的 `feat/*` 或 `fix/*` 分支。

---

## 📜 許可證與致謝

Apache License, Version 2.0——詳見 [LICENSE](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/LICENSE)、[NOTICE](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/NOTICE) 與 [THIRD-PARTY-NOTICES.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/THIRD-PARTY-NOTICES.md)。

**技術來源：**

- 💡 [Andrej Karpathy 的 LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f)——原始構想
- 🛠️ [Obsidian Plugin API](https://docs.obsidian.md/Plugins/Getting+started/Build+a+plugin)
- 🔌 [Vercel AI SDK v7](https://ai-sdk.dev/)（`@ai-sdk/openai`、`@ai-sdk/anthropic`、`@ai-sdk/openai-compatible`），經 Obsidian `requestUrl` 呼叫
- 🧮 [Personalized PageRank (Haveliwala 2002)](https://www-cs.stanford.edu/~taherh/papers/topic-sensitive-pagerank-tkde.pdf) 與 [Monte Carlo PPR (Fogaras 2005)](https://www.cs.cmu.edu/~dpelleg/download/pagerank.pdf)——檢索演算法

**維護者：** [@green-dalii](https://github.com/green-dalii)（作者）· [@DocTpoint](https://github.com/DocTpoint)（2026 年 9 月起共同維護）

[![Star History Chart](https://api.star-history.com/chart?repos=GD4AI/obsidian-llm-wiki&type=timeline&legend=bottom-right&sealed_token=Xa2Oeo4ZXfP48muFa_nEj7wrUaENRLnE0bXSZM7EKTUhHHlmnDFmmxSW80NS8-kXm4kDDMbdzkrZ0MtcqUcmAxB1a1FVVmIIimncTWL9Zg7Ms7j8gnjdCpd0-SyvSc5ubCtUB2zkqtn_V4alrEi7UbBpTlNTdHPva_Vuar5lx9d-ousGG-zhpUk3cGaw)](https://www.star-history.com/?repos=GD4AI%2Fobsidian-llm-wiki&type=timeline&legend=bottom-right)
