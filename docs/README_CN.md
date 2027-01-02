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

[![Karpathy LLM Wiki 插件横幅——一张由你的 Obsidian 笔记编织而成的互联 Wiki 页面网络](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/llm_wiki_banner.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/llm_wiki_banner.webp)

# 🧠 Karpathy LLM Wiki — Obsidian 插件

一个 Obsidian 插件，把你的笔记和文档变成互联、可查的知识库——[Karpathy LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f) 的构想，直接长在你已经在用的编辑器里。

**零嵌入图谱检索 • 原生 PDF、图片与 Office 摄入 • 15+ LLM 提供商 • 14 种语言 • 本地优先且无后端**

[![Version](https://img.shields.io/github/v/release/GD4AI/obsidian-llm-wiki?style=flat-square)](https://github.com/GD4AI/obsidian-llm-wiki/releases/latest)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue?style=flat-square)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/LICENSE)
[![Obsidian](https://img.shields.io/badge/obsidian-1.11.4%2B-purple?style=flat-square)](https://community.obsidian.md/plugins/karpathywiki)
[![Languages](https://img.shields.io/badge/languages-14-informational?style=flat-square)](#-语言)
[![Providers](https://img.shields.io/badge/providers-15%2B-cyan?style=flat-square)](#-模型推荐)
[![Downloads](https://img.shields.io/badge/dynamic/json?logo=obsidian&color=483699&label=downloads&query=%24%5Bkarpathywiki%5D.downloads&url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json&style=flat-square)](https://community.obsidian.md/plugins/karpathywiki)
[![Release Obsidian plugin](https://github.com/GD4AI/obsidian-llm-wiki/actions/workflows/release.yml/badge.svg)](https://github.com/GD4AI/obsidian-llm-wiki/actions/workflows/release.yml)

[English](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/README.md) | **简体中文** | [繁體中文](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_ZH-Hant.md) | [日本語](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_JA.md) | [한국어](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_KO.md) | [Deutsch](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_DE.md) | [Français](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_FR.md) | [Español](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_ES.md) | [Português](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_PT.md) | [Italiano](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_IT.md) | [Русский](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_RU.md) | [Nederlands](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_NL.md) | [Polski](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_PL.md) | [ไทย](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_TH.md)

[官网](https://llmwiki.greenerai.top/) | [Obsidian 插件市场](https://community.obsidian.md/plugins/karpathywiki) | [博客](https://llmwiki.greenerai.top/zh/blog/) | [反馈讨论](https://github.com/GD4AI/obsidian-llm-wiki/discussions)

🤔 [为什么使用此插件？](#-为什么使用此插件) | 🚀 [快速开始](#-快速开始) | ✨ [核心特性](#-核心特性) | 🌐 [生态](#-生态) | 🔍 [检索工作原理](#-检索工作原理) | 🤖 [模型推荐](#-模型推荐) | ❓ [常见问题](#-常见问题) | 🔒 [隐私](#-隐私)

[![Ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/H7V1228WMD)

</div>

---

<p align="center">
  <a href="https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-01-before-after.webp">
    <img src="https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-01-before-after.webp" alt="左边是你的原始笔记，右边是由它生成的页面——属性、描述和相关概念" width="860" />
  </a>
  <br/>
  <em><b>左：</b>你未被改动的原始笔记。<b>右：</b>由它生成的互联 Wiki 页面——属性、别名、描述，以及相关概念。</em>
</p>

## 🤔 为什么使用此插件？

你写笔记，它们躺在文件夹里。想找出哪些内容互相关联，只能靠回忆几个月前就忘掉的线索。

Karpathy 的 LLM Wiki 构想已经有其他开源实现——但没有一个做成了能一键安装的 Obsidian 插件。它们多是 CLI 工具、Claude Code 技能，或者独立的桌面应用；本插件就长在 Obsidian 内部——图谱视图、左侧图标栏、命令面板一应俱全。

### 三个有意的设计选择

- 🪟 **Obsidian 就是运行环境。** 不需要终端，不需要独立应用，不需要 Docker，不需要 Python。从社区插件市场装好，点一下“摄入”，Wiki 从第一秒起就长在你的 vault 里。Obsidian 原生图谱视图直接渲染你的 `[[wiki-link]]` 图——内建，零额外体积。
- 🧭 **干净、自包含。** 零依赖：没有嵌入模型，没有向量数据库，没有 pip 包。一个插件读你的笔记，与 LLM 对话，把页面写进你的 vault。
- 🔌 **任何你已付费的模型。** Anthropic、Bedrock、OpenAI、ChatGPT Plan (Codex OAuth)、Gemini、DeepSeek、Qwen、Grok、Kimi、GLM、MiniMax、Step、Hunyuan、MiMo、Gemma、Ollama、LM Studio、OpenRouter、Anthropic 兼容、自定义端点——超过十五家提供商，没有一家必须提供嵌入端点。

### 你的原始笔记绝不会被改动

插件把你已有的文件夹严格视为**只读**。它创建的一切都放在专用的 `wiki/` 文件夹里：查看轻松，能用 Dataview 查询，也能在 `git diff` 里单独分离出来。

```text
your-vault/
├── notes/                       # 🔒 严格只读——绝不修改或重写
│   ├── machine-learning.md
│   └── attention-paper.pdf
└── wiki/                        # ✨ 由插件生成并维护
    ├── index.md                 # 自动维护的页面与别名目录
    ├── sources/                 # 来源摘要 + 有据可查的原句引用
    ├── entities/                # 人物、组织、产品、事件
    └── concepts/                # 通过 [[wiki-links]] 关联的理论、方法与术语
```

### 适合谁

- **你想 5 分钟装完。** 从社区插件市场安装 → 选一个提供商 → 摄入一篇笔记。几秒内 `wiki/` 里就出现页面，事先不用装 CLI、不用装 Python、不用搭向量数据库。
- **你想从自己的笔记里得到答案**，每个答案都注明它出自哪些页面。用 Ollama 或 LM Studio，整次调用都留在你的机器上。
- **你写的、读的是 14 种语言中的任何一种。** 界面和 Wiki 输出相互独立：英文界面后面挂一个中文 Wiki，是受支持的用法。
- **你想一键维护。** Wiki 自检与“一键修复所有问题”替你盯住重复页、断链和孤立页，不用一页一页地手动整理。

*不适合你的情况：* 你想要一个通用的 ChatGPT 替代品，想对 Confluence、arXiv 这类外部语料做 RAG，或者需要带团队协作的托管服务。答案来自你的 vault，摄入覆盖你的 vault 和独立文件，也没有后端可以跟别人共享。

<details>
<summary>📊 <strong>我们与 CLI 版和桌面版 LLM Wiki 实现的对比</strong></summary>
<br/>

| | Karpathy LLM Wiki（本插件） | nashsu / llm_wiki | SamurAIGPT / llm-wiki-agent | atomicstrata / llm-wiki-compiler |
| --- | --- | --- | --- | --- |
| **交付方式** | ✅ 一键安装的 Obsidian 插件 | 🟡 Tauri 桌面应用 | 🟡 Claude Code / Codex / OpenCode / Gemini CLI 技能 | 🟡 TypeScript CLI 管线 |
| **依赖** | ✅ 无——只有一个插件 | 🟡 Python 运行时 + sqlite | 🟡 Claude Code / Codex / OpenCode 运行时 | ❌ 嵌入模型 + 向量数据库（按其文档） |
| **国际化（界面 + Wiki 输出）** | ✅ 14 种语言 | 🟡 英文 / 中文 | ❌ 仅英文 | ❌ 仅英文 |
| **LLM 提供商** | ✅ 15+（Anthropic、OpenAI、Bedrock、Gemini、DeepSeek、Qwen、Grok、Kimi、GLM、MiniMax、Step、Hunyuan、MiMo、Gemma、Codex OAuth、Ollama、LM Studio、OpenRouter、Anthropic 兼容……） | 🟡 OpenAI 兼容 | 🟡 通过 Claude Code / Codex 订阅 | 🟡 OpenAI 兼容 |
| **检索与查询管线** | ✅ `[[wiki-link]]` 图上的 PPR + Monte Carlo | 🟡 2 跳衰减（4 信号启发式） | 🟡 Louvain 社区发现 | 🟡 分块上的 BM25 + 语义 |
| **图谱可视化** | ✅ Obsidian 原生图谱视图（内建，零额外体积） | 🟡 桌面应用内自绘 sigma.js + graphology | 🟡 vis.js graph.html（独立文件） | ❌ 只读的浏览器查看器 |
| **可摄入格式** | ✅ Markdown + PDF + 图片 + Office（DOCX/PPTX/XLSX）——一个开关在原生 PDF（Anthropic / OpenAI / Bedrock / Gemini）与内置 MinerU 多格式后端之间切换 | 🟡 Markdown + PDF | 🟡 仅 Markdown / 代码文件 | 🟡 仅 Markdown |

</details>

---

## 🚀 快速开始

**运行要求：** Obsidian 1.11.4 或更高，桌面端或移动端。没有别的——不需要 Node，不需要 Python，不需要容器。用你自己的 API key，或者用完全不需要 key 的本地模型；凭据保存在 Obsidian SecretStorage 里，所以最低版本才是 1.11.4。

1. **安装。** Obsidian → 设置 → 第三方插件 → 浏览 → 搜索 **“Karpathy LLM Wiki”** → 安装 → 启用。也可以打开 [社区插件页面](https://community.obsidian.md/plugins/karpathywiki)，点击 **Add to Obsidian**。

   [![在 Obsidian 第三方插件列表里已安装并启用的 Karpathy LLM Wiki](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-02-install.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-02-install.webp)

2. **配置一个提供商。** 打开 设置 → Karpathy LLM Wiki → 选提供商（OpenAI、Anthropic、Ollama、ChatGPT Plan (Codex OAuth) 等）→ 填入 API Key（本地模型不需要）→ 点击 **测试连接** → **保存设置**。有未保存的设置改动时，**保存设置** 按钮会显示提示点。

3. **摄入一篇笔记。** 两种方式：
   - ⌨️ **键盘：** `Cmd+P` / `Ctrl+P` → **“摄入单个源文件”** → 挑一个 Markdown 或 PDF 文件。
   - 🖱️ **工具栏图标：** 点击 Obsidian 左侧图标栏的贴纸图标，立即摄入当前打开的笔记——不用翻菜单。

   首批 Wiki 页面几秒内出现在 `wiki/sources/`、`wiki/entities/` 和 `wiki/concepts/` 中。

4. **查询你的 Wiki。** 两种方式：
   - ⌨️ **键盘：** `Cmd+P` / `Ctrl+P` → **“查询 Wiki”**。
   - 🖱️ **工具栏图标：** 点击 Obsidian 左侧图标栏的消息圆形图标。

   右侧会打开一个停靠面板（Copilot 风格），你可以在里面与 Wiki 对话。答案带 `[[wiki-links]]`，指回你的知识图谱。

   [![右侧停靠面板中的一条查询 Wiki 答案，每条结论都脚注到它来源的那个 Wiki 页面](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-07-query-citations.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-07-query-citations.webp)

就这样。**摄入** 和 **查询 Wiki** 都钉在左侧图标栏上，随时一键可用。（macOS 上是 `Cmd`，Windows/Linux 上是 `Ctrl`。）

### 核心命令

| 命令 | 作用 |
| --- | --- |
| 📥 **摄入单个源文件** | `Cmd+P` / `Ctrl+P` → “摄入单个源文件”——选一个 Markdown 或 PDF 文件，生成实体页、概念页和 Wiki 页面。还有一种方式：🖱️ 点左侧图标栏的贴纸图标，作用于当前笔记。 |
| 📂 **从文件夹摄入** | `Cmd+P` / `Ctrl+P` → “从文件夹摄入”——批量摄入一个文件夹里的全部笔记，已经摄入过的文件会自动跳过。 |
| 📑 **多选文件摄入** | `Cmd+P` / `Ctrl+P` → “多选文件摄入”——用双栏文件树挑一个子集（带实时队列与逐文件取消）。 |
| 🔄 **从全部来源重建 Wiki** | `Cmd+P` / `Ctrl+P` → “从全部来源重建 Wiki”——用当前模型重读全部来源：重建单来源页面、合并多来源共享页面，并跳过标记了 `reviewed: true` 的页面。 |
| ♻️ **扫描并重新摄入已更新笔记** | `Cmd+P` / `Ctrl+P` → “扫描并重新摄入已更新笔记”——扫描阶段零 LLM 调用，发现内容漂移的源笔记后复用批处理队列重摄入。 |
| 🕒 **按允许时段调度摄入** | `Cmd+P` / `Ctrl+P` → “将文件夹加入允许时段入库队列” / “立即执行定时入库队列”——把自动摄入和可选的定时自检限制在指定的 UTC 时段内。 |
| 🔍 **查询 Wiki** | `Cmd+P` / `Ctrl+P` → “查询 Wiki”——在右侧停靠面板里与 Wiki 对话；答案带 `[[wiki-links]]`。还有一种方式：🖱️ 点左侧图标栏的消息圆形图标。 |
| 🛠️ **维护 Wiki** | `Cmd+P` / `Ctrl+P` → “维护 Wiki”——一次完整自检：重复页、断链、空洞页、孤立页、缺失别名、矛盾，以及未跟上最新来源的页面。 |
| ⚡ **一键修复所有问题** | 在维护弹窗内——确认后按因果顺序修复，并给出每一阶段的报告。 |
| 📋 **重新生成索引** | `Cmd+P` / `Ctrl+P` → “重新生成索引”——用当前页面与别名重建 `wiki/index.md`。 |
| 🕸️ **渲染当前已配置的 LLM Wiki 图** | `Cmd+P` / `Ctrl+P` → “渲染当前已配置的 LLM Wiki 图”——打开 Obsidian 自带的图谱视图，只显示你的 Wiki 文件夹，为每个已配置标签给出一组颜色，并在力参数仍为出厂默认时写入推荐 `Forces`。还有一种方式：🖱️ 点左侧图标栏的展开书本图标。 |
| ⏹ **取消** | `Cmd+P` / `Ctrl+P` → “取消当前提取”，或点状态栏——在下一个批次边界安全停下。 |
| 📊 **操作历史** | `Cmd+P` / `Ctrl+P` → “查看摄入历史”——可搜索的界面，回看过去的摄入、自检报告与维护运行记录。 |

[![Obsidian 命令面板里，Karpathy LLM Wiki 的每条命令都归在同一个前缀下](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-03-commands.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-03-commands.webp)

| 之前 | 之后 |
| --- | --- |
| `notes/machine-learning.md`（平铺目录里的一个文件） | `wiki/concepts/supervised-learning.md`，带 `[[bidirectional links]]`、别名、来源出处，并在 `wiki/index.md` 里留下一条索引 |

📖 逐步教程在 [GitHub Discussions → 指南](https://github.com/GD4AI/obsidian-llm-wiki/discussions/categories/guides)。觉得有用？[给仓库点个 Star](https://github.com/GD4AI/obsidian-llm-wiki)，跟进后续发布。

---

## ✨ 核心特性

### 📚 知识质量

- 🔍 **实体与概念提取** —— LLM 把人物、组织、产品、事件这类实体，以及理论、方法、术语这类概念，提取成独立页面。提取粒度可配置（极简 → 精细，另有自定义），由你在成本与深度之间取舍。
- 🏷️ **强制别名** —— 每个页面至少带一个别名（译名、缩写、变体），跨语言查重才有效。
- 🔄 **分级重复检测** —— Tier 1（直接名称匹配：跨语言、缩写、高相似度标题）一律验证；Tier 2（共享链接、中等相似度）填满剩余的 token 预算。标题或别名相同的页面，也会结合跨语言线索一起比对。
- 🧩 **智能合并与矛盾状态** —— 重复页合并时保留别名；经过多轮合并的重复页面会追到最终目标，方向冲突的候选会被跳过，不硬猜。矛盾被标记并注明来源；`reviewed: true` 的页面受保护，不会被覆盖。
- 🎨 **一套标签词汇表，由你掌握** —— 一个页面能带的标签，来自你笔记里的嵌套标签、Wiki 页面已有的标签，以及 设置 → Wiki 配置 → 标签（Tags)词汇表配置 里的自定义列表。提示词、写入前的拦截、自检与重新打标签读的都是这一份列表，所以模型拿到的就是最终会落盘的内容；列表之外的值被丢弃，绝不写入。小模型仍会漂移（大约十次运行有一次返回模型自己的分类法）——拦截会挡下来，自检会报出这个页面。设计锚点见 [Issue #328](https://github.com/GD4AI/obsidian-llm-wiki/issues/328)。
- 🧭 **礼让用户手写规范笔记** —— 可选配置 `canonicalEntityFolders`（默认空），当抽取的实体或别名已属于该目录下的现有笔记时，写入重定向存根而非重复建页，保持双链、图谱与 Query 可用。
- 🖼️ **实体/概念页 `## Figures` 章节** —— 当源笔记包含已分析的本地图片时，自动注入带围栏的 `## Figures` 章节（每条最多 2 张、每页最多 3 张，尊重 `reviewed: true`），供 Query Wiki 检索。

[![一个生成的概念页：写作时用的词汇表标签、它的别名 AF 与 AFib、它的定义，以及与之相关的页面](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-04-entity-page.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-04-entity-page.webp)

### 📄 文档 / PDF / 图片 摄入

六条接入路径，每次摄入可任选一条：

| 接入路径 | 格式 | 工作方式 |
| --- | --- | --- |
| **1. 🧾 内置 MinerU 后端** | PDF、图片（PNG/JPG/WebP/GIF/BMP）、Office（DOC/DOCX/PPT/PPTX/XLS/XLSX） | 设置 → Wiki 配置 → Markdown 转换后端 → **MinerU 在线 API**。由 [MinerU 的 Precise 解析器](https://mineru.net/apiManage/docs) 驱动。适合扫描版论文与版式重要的 Office 文件。 |
| **2. ☁️ 原生支持 PDF 的云端提供商** | PDF | Anthropic、OpenAI、Google Gemini 与 AWS Bedrock（Anthropic + OpenAI 变体）开箱就把 PDF 当文件部分读取。除了选提供商，不用额外设置。 |
| **3. 🖥️ Apple Silicon 上的本地 PDF** | PDF | [oMLX](https://github.com/jundot/omlx) 自带 Microsoft Markitdown，在服务器端把 PDF 转成 Markdown，所以模型读的是文本。扫描版 PDF 需要在 oMLX 里选一个 OCR 引擎（[Unlimited-OCR-2](https://huggingface.co/baidu/Unlimited-OCR-2) 是调优过的选择；PaddleOCR-VL 会被接受但输出定位标记）。把插件指向 oMLX，当作自定义 OpenAI 兼容提供商，并打开 **强制启用 PDF 支持**。PDF 全程不离开你的机器。 |
| **4. 🛠️ 第三方提取器（MinerU 在线界面）** | PDF、Office、图片 | 不想接 API token 时，用 [MinerU Extractor 在线服务](https://mineru.net/OpenSourceTools/Extractor) 快速手动转一次。把下载好的 `.md` 放进你的 vault，当作普通 Markdown 笔记摄入。 |
| **5. 🔌 强制启用 PDF 支持** | PDF | 其他任何接受文件部分的 OpenAI/Anthropic 兼容端点都可以用（设置 → LLM 配置 → LLM 高级参数）。失败会弹出一条本地化通知。 |
| **6. 🖼️ Markdown 内嵌图片** | `.md` 里的本地 `![[image.png]]` 与 `![alt](image.png)` | 在「显示高级设置」下打开 **在 Markdown 摄入时分析嵌入图片**。每张本地图片与它最近的 Markdown 段落一起分析。 |

<details>
<summary>🔧 <strong>底层机制、有界缓存、token 上限与 Office 格式注意事项</strong></summary>
<br/>

- **MinerU 上限与 token 生命周期** —— token 存在 SecretStorage 里，约 90 天后过期（`401` 通知会写明去哪个页面续期）。上限是每个 PDF 200 MB / 200 页，每个压缩包 256 MB / 10,000 个文件。
- **MinerU 压缩包图片** —— 从 MinerU 压缩包提取的图片会保存到按内容哈希命名的库目录中（单张 5 MB、总计 50 MB、最多 50 个文件），自动改写转换笔记中的图片链接，并在摄入报告中列出未保存的图片数量与原因。
- **内嵌图片上限与审计痕迹** —— 按 20 MiB 的视觉证据包发送，单张上限 10 MiB；远程 URL 一律不下载。可以再打开 **将内嵌图片视觉证据保存到来源页**，在生成的来源页里加一个可折叠的审计段。
- **🗄️ 有界缓存** —— `.obsidian/plugins/karpathywiki/pdf-cache/` 按内容哈希 + 模型 + 转换器版本存放转换后的 Markdown；总量 100 MB / 1,000 条 / 单条 10 MB 三个上限，按 mtime 做 LRU 淘汰。
- **📝 可选的 vault sidecar** —— 设置 → Wiki 配置 → Wiki 文件夹 → **将转换后的 Markdown 写入 Vault** 会在源 PDF 旁写出 `<basename>.pdf.md`（默认关闭——也就是默认只走缓存）。
- **🛡️ 逐字转录提示** —— OCR 风格的转换，带 `[illegible]` / `[figure: ...]` 反幻觉标记；小型本地模型爱套的 markdown 围栏，在写缓存前自动清掉。
- **🔁 来源页里的原句引用** —— 每个生成的 `sources/<slug>.md` 页面都带一个 *Mentions in Source* 段，内容取自提取时按实体/概念抓下的原句，于是底层文档多了一条有据可查的、回到原文的线索。
- **Office 格式的注意事项** —— Obsidian 不原生渲染 `.docx` / `.xlsx` / `.pptx`（[file-formats](https://obsidian.md/help/file-formats)），所以 Office 文件的实用做法是：MinerU 转成 `.md`，插件把这个 `.md` 摄入成 Wiki 页面，原始 Office 文件留着备查。需要内联预览 Office 文件，可以用 Pandoc Plugin / Docxer / Md Importer / Office Reader 这类社区插件。

</details>

📖 **所有路径的完整配置教程**（云端提供商、oMLX 硬件分级、MinerU 安装、Pandoc/Calibre 离线 EPUB 转换、缓存清理）→ **[docs/PDF-OCR-GUIDE_CN.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/PDF-OCR-GUIDE_CN.md)**

### 💬 查询与维护

**检索与回答**

- 🧭 **5 级 PPR 级联** —— 在 `[[wiki-link]]` 图上跑 Personalized PageRank，给出顺着图谱跳转的多跳上下文（见 [检索工作原理](#-检索工作原理)）。
- 🔤 **连正文一起算的词法打分** —— 快速路径用 BM25F 对标题、别名、摘要和正文打分，页面里最长的一段文字也能参与打分。正文里到处都出现的常见词会被降权；标题、别名和摘要的匹配不受影响。这是本项目迄今最大的一次召回提升。
- 🧩 **相关页双桶排序上限** —— 一个枢纽页不再会把其他所有页面都拽向自己。每次写入都会按 `RELATED_BUDGET` 执行双桶排序截断（`noteGrounded` + `crossSource` 槽位，如 `standard: 5 + 3 = 8`）及按粒度生效的同级上限（`3 / 3 / 2 / 1`）。
- 📏 **自适应答案预算与动态插图** —— 自动模式对云端服务默认 `64K` token、对本地运行时默认 `8K`（按模型上下文窗口自动裁剪；手动设定与 `0` 不限额仍优先生效）。支持多模态的 Query Wiki 模型会在预算内动态挂载相关本地图片，并按真实 token 用量动态校准。查询图片会自动缩小，每轮只获取一次；你明确要求的第一张图片会完整保留。
- 🔖 **按学术格式排的引用** —— 每条结论都脚注到它出自的 Wiki 页面；解析不到目标页的引用会显示为未验证，不再生成死链接。输入框会随内容变高，“清空历史”确实会把记录清干净。
- 🪟 **右侧停靠面板** —— 查询 Wiki 开在 Copilot 风格的右侧停靠面板里，不再是居中弹窗。每轮回答的状态用细线刻度表示，并可用键盘打开浮动的问题列表。
- 🔁 **失败可重试，结果可解释** —— 查询失败时，这一轮会出现 **重试** 按钮；重试会保留你改过的草稿。结果会标出因预算取舍没有放进上下文的页面、实际附上的图片，以及视觉请求是否退回为纯文本回答。
- 🕸️ **按标签着色的图谱视图** —— 一条命令打开 Obsidian 自带的图谱视图，只保留你的 Wiki 文件夹，并为每个已配置标签给出一组颜色；仅当四项力参数缺失或仍为出厂默认时写入推荐 `Forces`（`0.5 / 20 / 0.75 / 500`）。每个标签的色相都不相同，所以标签超过十个时图例依然能读；你手工设置的颜色或力参数不会被覆盖。`index.md` 与 `log.md` 被排除，因为节点大小等于链接数：一个链接到所有页面的索引会把图谱变成一颗毫无可看之处的星形。

**维护与修复**

- 🔍 **Wiki 自检** —— 一条命令查出重复页、断链、空洞页、孤立页、缺失别名和矛盾。它还会列出周边关系已经定型的枢纽页——这样的枢纽，替那些内容再也连不上的关系当了代表。
- 🕰️ **来源旧版本页面** —— 实体页和概念页会为每个来源记录版本。重新摄入时没有覆盖到的页面（例如写入被长度截断的页面）会在 Wiki 自检的「基于来源旧版本撰写的页面」里列出；`reviewed: true` 的页面也包括在内。确认内容后，删掉对应的 `source_revisions:` 条目即可。
- ⚡ **一键修复所有问题** —— 执行前会先请你确认，然后按因果顺序修复：补别名 → 合并重复 → 修断链 → 连上孤立页 → 补全空洞页，并给出每一阶段的报告。
- 🧷 **合并重复页前先确认** —— 确认框里最多预览 10 对重复页；更多时会提示列表不完整。
- 📊 **操作历史面板** —— 可搜索、可筛选的界面，回看过去的摄入、自检报告与维护运行记录。
- 🔄 **从全部来源重建 Wiki** —— 用当前模型与设置重读所有来源：单来源页面整页重建、多来源页面按类型结构合并、`reviewed: true` 页面保持不动，并在执行前显示预估 token 与页面统计。
- ♻️ **扫描并重摄入已更新笔记** —— 扫描阶段零 LLM 调用；发现漂移笔记后，你可以从清单里勾选要重摄入的笔记，再复用批处理队列、进度条与报告弹窗完成。
- 🕒 **UTC 允许时段调度** —— 可选的下拉时段开关（仅在启用自动监听或定时自检时显示），支持跨零点时段与每日文件上限。不是暂时性错误的失败会计入当日额度，并在同一文件累计 3 次后把它移出队列。取消正在运行的定时队列时，剩余队列会暂停；从状态栏打开队列并点 **立即运行** 才会继续。
- 🗂️ **查看定时队列** —— 有排队中的定时入库任务时，点状态栏即可打开队列，查看排队文件、下一个允许时段和今日额度，并直接运行或清空队列。

[![Wiki 自检报告——状态行、它查出的断链，以及一遍修完它们的一键修复所有问题按钮](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-08-lint-report.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-08-lint-report.webp)

<details>
<summary>⚙️ <strong>付费调用之前的拦截，以及影响一次运行的设置</strong></summary>
<br/>

**付费调用之前的拦截**

- 🛡️ **摄入前的拦截** —— 空笔记、只有空白或只有 frontmatter 的笔记，在任何 LLM 调用之前就被拒掉；内容哈希去重能抓住路径不同、内容相同的同一个文件。
- 🚦 **摄入候选筛选** —— 可选开关（`skipMentionOnlyCandidates`，默认关闭）。只出现在括号里、枚举里或短列表项里的候选，会在花掉一次生成和一次去重调用之前被剪掉。它只对做过实测的语言生效；跨语言笔记不会被悄悄拦下。
- 🚧 **修断链时的“放着不管”选项** —— 设置 → 显示高级设置 → **为无法解析的链接创建占位页**（默认开启）。关掉它，断链会在每份自检报告里一直可见，直到真的有来源页面定义了它，而不是变成一个空占位页。
- 🔁 **旧版查询打分开关** —— 设置 → 显示高级设置 → **旧版查询打分器** 跑此前人工调校的线性排序，而不是默认的 BM25F 打分器。

**影响一次运行的八项设置**

插件的大部分行为已经替你定好了。下面这八项会改变它，每一项都是对某个真实失败的回应：

| 设置 | 位置 | 它改变什么 |
| --- | --- | --- |
| **流式摄取请求** | 显示高级设置 | `auto` 在移动端走流式，`always` 与 `never` 强制选择。流式传输能让长时间的摄入不撞上提供商的空闲超时。 |
| **思考档位** | LLM 高级参数 | `default` / `low` / `medium` / `high`。AI SDK 会按提供商把档位转成对应的参数，不涉及任何手写的提供商字段。 |
| **每次调用的最大输出 Token 数** | LLM 高级参数 | 两个方向都能调：推理模型在写答案前就把预算花光时调高，想压成本时调低。留空即向模型要它自己的上限。 |
| **模型上下文窗口** | LLM 高级参数 | 上限不会再超过窗口，所以小型本地模型不会收到它接不住的数字。 |
| **LLM 并发度** | LLM 配置 | 1–20 个并行调用。调高让大摄入更早跑完；调低让本地模型不超内存。 |
| **提取重点** 与 **内容生成要求** | 显示高级设置 | 写进 `schema/config.md` 的自由文本。它们改变模型提取什么，你不用手改 schema。 |
| **按步骤设置输出模式与思考** | LLM 高级参数 | 只为某一步覆盖文本模式或思考档位——提取、合并、查询——不动其他步骤。 |
| **排除文件** | Obsidian 自带的列表 | 文件夹摄入、文件监视与自动路径都遵守你在 Obsidian 里设的排除项。 |

</details>

### 🦙 本地优先

- 🖥️ **Ollama、LM Studio、OpenRouter、自定义端点** —— 开箱可用。本地模型做查询够用（上下文窗口小一些）；2,000 页的 vault 做摄入时，通常更适合用长上下文的云端模型。
- 📄 **Apple Silicon 上的 PDF OCR 完全本地** —— 见上文 [文档 / PDF / 图片 摄入](#-文档--pdf--图片-摄入)。
- 🔐 **ChatGPT Plan (Codex OAuth)** —— 桌面端走回环回调，移动端走设备代码；凭据只存在 Obsidian SecretStorage 里。

### 🌐 语言

- 🌍 **14 种界面语言** —— English、简体中文、繁體中文、日本語、한국어、Deutsch、Français、Español、Português、Italiano、Русский、Nederlands、Polski、ไทย。界面语言与 Wiki 输出语言相互独立——你的 Wiki 可以是中文，界面是英文。
- 📚 **14 种 Wiki 输出语言** —— 同样是这一组；在 设置 → Wiki 配置 里选。另有 *自定义输入* 选项，用于临时提示。
- **所有界面文案按语种翻译** —— 每个标签、弹窗和通知都翻了。加更多语言由贡献者推动（PR #159 的模式）。

[![界面语言与 Wiki 输出语言是两个各自独立的设置，所以中文 Wiki 能跑在英文界面后面](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-06-language-settings.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-06-language-settings.webp)

### 📝 插件读取的 frontmatter 键

这些键写在你自己的笔记里，会改变摄入的行为。全部可选，没有这些键的笔记与以前完全一样。

| 键 | 形式 | 插件拿它做什么 |
| --- | --- | --- |
| `aliases` | 列表 | 笔记的其他标题。会写到这篇笔记对应的 `sources/` 页面上，并参与判断笔记自身的主题是否已有页面。 |
| `tags` | 列表 | 作为 `domains:` 写进那篇「笔记自身主题」的页面。 |
| `language` | 字符串 | 笔记的语言。当它与你的 wiki 输出语言不同时，插件跳过「只被提到、不足以建页」的那道判定，因为这些名字是译名。 |
| `sourceLemma` | `false` | 不再为这篇笔记的文件名建页。 |

**为什么有 `sourceLemma: false`。** 摄入会给笔记自身的主题建一页，因为提取记录的是「文中提到了什么」，不是「这篇讲什么」。这对 `Klotho.md` 是对的；对 `2026-06-01 会议记录.md` 或剪藏的网文是错的——文件名只是一个容器，永远不会有人链接它，而那一页你没要过。给这类笔记加上这个键即可。没有这个键的笔记不受影响。

---

## 🌐 生态

插件能和你 Obsidian 里的其他工具配合——下面每个工具都能接进 `[[wiki-link]]` 图，不用改代码。

- 📄 **[MinerU 多格式后端](https://mineru.net/apiManage/docs)** —— 过去要单独跑 CLI/UI 的一步，现在是一个插件开关；见 [文档 / PDF / 图片 摄入](#-文档--pdf--图片-摄入)。[MinerU 在线服务](https://mineru.net/OpenSourceTools/Extractor) 与 [自建 MinerU](https://github.com/opendatalab/mineru) 也都支持。
- 🕸️ **Obsidian 图谱视图** —— 在任意 Wiki 页上打开原生图谱；每个 `[[wiki-link]]` 是一个节点，每条反向链接是一条边。内建，零额外体积。“渲染当前已配置的 LLM Wiki 图”命令打开的是同一个视图，但已按你的 Wiki 文件夹过滤、按标签着色，并在力参数未修改时套用推荐默认值。

  [![「渲染当前已配置的 LLM Wiki 图」命令打开的 Obsidian 原生图谱视图：图谱已过滤到 Wiki 文件夹，每个标签各有一组颜色](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-05-graph-view.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-05-graph-view.webp)

- ✂️ **[Obsidian Web Clipper](https://obsidian.md/clipper)** —— 官方浏览器扩展。把网页（文章、博客、Reddit 帖、Hacker News、论文、YouTube 字幕）存进 vault 任意文件夹，再跑 **从文件夹摄入** 命令，批量抽出实体与概念。
- 📊 **[Dataview](https://github.com/blacksmithgu/obsidian-dataview)** —— 用 DQL（`LIST FROM "wiki/entities" WHERE contains(tags, "person")`）或 JS API 把 Wiki 当数据库查。插件在每个页面都写标准 frontmatter（`tags:`、`type:`、`aliases:`）。
- 🌿 **Git** —— 用任意 Git 客户端给 vault 做版本管理。因为插件从不重写你的源文件，只在 `wiki/` 下新建页面，所以 `git diff` 能把你的编辑和 LLM 生成的内容干净分开。
- 🎞️ **[Marp Slides](https://github.com/samuele-cozzi/obsidian-marp-slides)** —— 靠 Marp frontmatter（`marp: true`）把任意 Wiki 页面变成幻灯片。
- 🖼️ **Canvas** —— 把 Wiki 卡片拖到 Obsidian 原生无限画布上，用 `[[wiki-links]]` 拼出学习指南、思维导图或研究综述。

---

## 🔍 检索工作原理

多数“AI 搜索”插件把笔记切块、嵌入到向量数据库里。我们不这么做。[Karpathy 反对 RAG 的论证](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f)是：切块破坏了 LLM 在整张知识图谱上推理的能力——这个论证在实践中站得住。我们改为走你写 `[[wiki-links]]` 时就已经在维护的那张图。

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

### 5 级种子选择级联

当你问“微软是谁创立的？”时，查询 Wiki 在生成任何答案之前先跑五个阶段：

1. **Lex 快速路径** —— 对每个实体/概念的标题、别名、摘要和正文做 BM25F，带字段饱和和真实的文档频率表上的 IDF。免费、即时，后面每一步都要先过它这一关。
2. **LLM 关键词生成** —— LLM 从你的问题里提出 8–12 个跨语言关键词（同义词、缩写，以及用 token 重叠匹配不上的术语，一次调用全处理）。
3. **本地子串扫描** —— 每个生成的关键词在本地对页面标题、别名与正文片段重新匹配。不再额外调用 LLM；再补一轮对噪声不敏感的召回。
4. **LLM 知识库回退** —— lex 加关键词扫描信号太弱时，LLM 拿 top-N 候选对着整个 Wiki 再做一次语义过筛。
5. **PPR 图扩展** —— 从候选种子集出发，在 `[[wiki-link]]` 图上跑 Personalized PageRank（Haveliwala 2002）。这一步给出的就是顺着图谱跳转的多跳上下文：“比尔·盖茨” → “微软” → “竞争对手”，而不只是标题字面重合。

级联在第一个信号足够的阶段截断——没有固定的五段成本；lex 够用时一次 LLM 调用都不发；只有 lex 加关键词扫描还不够，才走语义回退。

检索现在也更快、更省内存：在大型 vault 上，首次查询的等待时间和内存占用都约减半，后续追问仍然很快。部分查询的结果会与上一版不同，稀有词的命中率上升。

### 查询扩展，以及一条退路

级联走到图扩展阶段时，查询会先扩展两次再选种子：一次用 Wiki 自己的词，一次用 LLM 提出的词。扩展词的总权重最多是原查询的一半，避免一个稀有词或单标题查询被大量扩展词淹没。达到上限时，靠后的候选页面会从没有截断的扩展结果里补回来，避免关联页面被全部挤掉。

这项改动修复了精确标题和稀有词查询的主要问题。它也有代价：达到上限时会多一轮本地查找；8K 本地模型预算下，补回的页面可能被丢掉。扩展不能让每个问题都更好：仍有少数问法表现较弱，相关记录在 [Issue #1255](https://github.com/GD4AI/obsidian-llm-wiki/issues/1255) 中。

如果检索结果比上一版差，可以在 `设置 → 显示高级设置` 里打开 **旧版查询打分器**，换回上一版打分方式。

### 规模化运行的 Personalized PageRank

我们用 Monte Carlo PPR（Fogaras 2005）——3,000 次随机游走 × 每次 50 步——加上 Haveliwala 2002 的死端规则。开销为 $O(K \times L)$（$K$ = 游走次数，$L$ = 每次游走的步数），与页面数量无关，所以 2,000 页的 vault 与 200 页的 vault 扩展延迟相同。

`PPR @5 = 27.1%` 对比纯 kNN 基线 `24.1%`，是在项目自己的一个 vault 上测的。语料不公开，所以请把这个数字读成项目给自己量的一次对比，而不是关于你的 vault 的结论；`tools/dev-instrument/run-recall-harness.mjs` 就是那个对着 vault 测召回的工具。

### 为什么不用嵌入

我们在 [Issue #175](https://github.com/GD4AI/obsidian-llm-wiki/issues/175) 中有意否掉了嵌入这条路。图信号本来就在——每条 `[[wiki-link]]` 都是一条手工标好的“这两个相关”的边，而我们支持的大多数提供商（Ollama、LM Studio、Anthropic、Bedrock、Kimi、GLM、MiniMax）根本不提供 `/v1/embeddings` 端点。加一个嵌入模型，意味着每页一次下载、每个提供商一个适配器，检索质量却一点不涨。

---

## 🤖 模型推荐

十五家具名提供商，外加任何 OpenAI 兼容或 Anthropic 兼容的端点。完整的分级选型表——云端、本地、OCR、量化、硬件——在 **[docs/MODEL-GUIDE.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/MODEL-GUIDE.md)**，最后核对于 [models.dev](https://models.dev/)。

- **前沿云端** —— Anthropic、OpenAI、Google Gemini、xAI Grok、Moonshot Kimi、Zhipu GLM、MiniMax。Anthropic、OpenAI 与 Gemini 原生支持 PDF。
- **低价与开放权重** —— DeepSeek、Alibaba Qwen、Step、Tencent Hunyuan、Xiaomi MiMo、Google Gemma。
- **企业** —— AWS Bedrock（Anthropic 与 OpenAI 变体，凭 API key、SSO 或 IAM 认证）与经 Codex OAuth 的 ChatGPT Plan。
- **本地与网关** —— Ollama、LM Studio、OpenRouter、Anthropic 兼容网关。

### 什么更重要

- 🧠 **上下文窗口 ≥ 200K token**，适用于约 500 页以上的 vault。低于 200K，级联可能不得不砍掉靠前的阶段才装得下。
- ⚖️ **指令遵循质量** 对提取任务比原始 IQ 更重要——挑一个能照 schema 模板走的模型，而不是排行榜上最靠前的那一个。
- 🔌 **嵌入端点无关** —— 我们不用嵌入。没有 `/v1/embeddings` 的提供商完全没问题。
- 🦙 **本地适合查询，云端适合摄入** —— 2,000 页 vault 的摄入通常需要长上下文的云端模型；262K 的本地模型够覆盖大多数查询。
- 🔧 **自定义请求头与更稳的流式传输** —— 每个提供商在 API Base URL 下方都有一块自由文本的自定义请求头字段（自带 OpenCode 预设，以及 `/v1/responses` 变体）。桌面端上跨域请求被拒时，流会改走 `node:https` 传输重试，而不是降级成缓冲式回答。

<details>
<summary>🔐 <strong>提供商的认证边界：Codex OAuth 与 AWS Bedrock（API Key / SSO / IAM）</strong></summary>
<br/>

### Anthropic vs OpenAI vs Codex OAuth —— 它们是不同的提供商

- **Anthropic（及其 Bedrock 变体）** —— 单独计费的 Anthropic Platform API key。
- **OpenAI** —— 单独计费的 OpenAI Platform API key。
- **ChatGPT Plan (Codex OAuth)** —— 实验性的独立提供商，浏览器或设备代码登录后用符合条件的 Codex 额度；可用性跟随 OpenAI 的 Codex 身份认证与额度政策，不看套餐名字。这是第三方的 Codex 兼容能力，不是 OpenAI 合作，也不是通用的 ChatGPT API。

### AWS Bedrock —— 三种认证模式

设置 → LLM 配置 → Bedrock（Anthropic / OpenAI）支持三种认证模式，只询问该模式真正需要的输入：

- **API key** —— bearer token 路径；已经用了 Bedrock API key 的用户推荐这一条。
- **SSO** —— IAM Identity Center 设备流。点 **使用 AWS SSO 登录**，在浏览器里粘贴验证码，插件把 SecretStorage 里的 SSO token 换成临时角色凭据，再用自写的 SigV4 给每个请求签名（没有引入 AWS SDK）。
- **IAM** —— 静态 access key，给没有 SSO 的环境（CI、定时批处理），存在 SecretStorage 里，内存中缓存凭据。

三种模式共用同一套 Obsidian SecretStorage 纪律（凭据不进 `data.json`、日志或文档），也共用同一条零 AWS SDK 的自写 OIDC + SigV4 实现。

</details>

📖 **完整选型表**（云端 + 本地 + PDF OCR + Codex OAuth + 量化 + 硬件分级）→ **[docs/MODEL-GUIDE.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/MODEL-GUIDE.md)**

---

## ❓ 常见问题

### 这个插件到底做什么？

选一篇笔记、一个文件夹或一组文件：LLM 抽出实体与概念，在 `wiki/` 下写出一套用 `[[bidirectional links]]` 互联的 Wiki。提一个问题，答案来自那些页面，并带引用。你的原始笔记永不被修改。

### 我现有的 Wiki 跨版本升级安全吗？

✅ 自 v1.0.0 起向后兼容。在任意页面上设 `reviewed: true` 即可保护它不被覆盖。升级从不重写你的 vault，PDF 转换默认只走缓存，除非你主动选择写入 vault sidecar。实体页和概念页现在会多存一个 `source_revisions:` 字段；旧页面照常读取，无需迁移。

### 这和 RAG 聊天机器人有什么不同？

没有切块，没有嵌入，没有向量数据库。Personalized PageRank 跑在你已经维护的 `[[wiki-link]]` 图上，用零嵌入成本换来多跳上下文。

### 怎么控制 API 成本？

批量摄入时用 **粗放** 或 **极简** 提取粒度。已经摄入过的文件会被自动跳过。自动维护默认**关闭**，自检会先给出确切的数字再动手修复——没有你的确认，就不会产生费用。部分提示词会复用提供商的缓存，减少重复调用的费用和等待：Anthropic 较长的系统提示词会使用缓存，直连官方 OpenAI 端点时也会尝试复用缓存。并非所有重复请求都能命中。

### 怎么取消正在运行的操作？

点状态栏（显示 *“提取中... 点击取消”*）或运行 `Cmd+P` / `Ctrl+P` → **“取消当前提取”**。会在下一个批次边界安全停下。如果取消的是定时队列的运行，剩余队列会暂停；从状态栏打开队列并点 **立即运行** 才会继续。

### 哪里可以求助？

Bug 报告去 [GitHub Issues](https://github.com/GD4AI/obsidian-llm-wiki/issues) · 提问与功能请求去 [GitHub Discussions](https://github.com/GD4AI/obsidian-llm-wiki/discussions) · 插件日志到开发者控制台（`Ctrl+Shift+I` / `Cmd+Option+I`）查看。

---

## 🔒 隐私

本插件已上架 Obsidian 社区插件市场，并接受针对安全与权限的自动化审核。

- 🚫 **没有自己的后端，没有遥测，不收集数据。** 纯本地软件，在 Obsidian 内运行。插件不运营任何服务器，也不向任何地方上报。
- 🔐 **网络访问是显式开启的。** 它只用来联系你配置的服务：你的 LLM 提供商，以及——如果你打开了 MinerU 文档后端——`mineru.net`。第二个值得单独点名：它把文档上传到一个你没选过的司法辖区，而那里没有公布任何保留声明。[你的文档在哪里被处理](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/PDF-OCR-GUIDE_CN.md#-你的文档在哪里被处理) 列出了每条路径以及文件最终去了哪里。
- 📁 **Vault 文件访问** 只用于 Wiki 管理（读笔记、在 `wiki/` 下生成页面、扫描断链、检测重复）。插件永不修改你的源文件。
- 📋 **剪贴板访问** 只由查询面板里的 “复制” 按钮使用——且只在你点它时。
- 🛡️ **降低提示注入风险** —— 笔记内容、Wiki 页面、历史对话和检索到的页面在进入模型提示词时，会被明确标为资料，而不是指令。

想让数据完全留在本地，用 **Ollama** 或 **LM Studio**。用本地提供商时，你的数据从不离开你的机器。

---

## 💖 支持

Karpathy LLM Wiki 免费、自托管、没有自己的后端。如果它已经成为你知识工作流里重要的一部分：

- ☕ **[在 Ko-fi 上请我喝咖啡](https://ko-fi.com/greenerdalii)** —— 一次性或按月
- 💳 **[通过 PayPal 打赏](https://paypal.me/greenerdalii)** —— 一次性打赏
- ⭐ **[给仓库点个 Star](https://github.com/GD4AI/obsidian-llm-wiki)** —— 让更多人发现这个项目

感谢以下各位对本项目的支持：

[@jameses-cyber](https://github.com/jameses-cyber)、[@issaqua](https://github.com/issaqua)、Dikson Choi、John、Peter

---

### 🛠️ 参与贡献

Bug 报告和 PR 都欢迎。[CONTRIBUTING.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/CONTRIBUTING.md) 讲了构建、测试循环与一次改动必须过的检查；[CODE_OF_CONDUCT.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/CODE_OF_CONDUCT.md) 很短。[ROADMAP.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/ROADMAP.md) 写着计划，[CHANGELOG.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/CHANGELOG.md) 记着已发布的内容。

**从源码构建：** `pnpm install`、`pnpm build:dev`、`pnpm gate:1`——最后一条一次跑完 lint、架构检查、类型检查、构建、测试与 CSS lint。`tools/dev-instrument/` 是只用于开发的测量工具：它不用 Obsidian 运行时，对着磁盘上的一个文件夹跑真正的 `WikiEngine.ingestSource`，打印每个任务的 token 与实际耗时，变更日志里的性能数字就是从这里来的。面向用户的 CLI 在另一个仓库——`npm i -g karpathywiki-cli`。

## 🔭 其他项目

- **[obsidian-llm-wiki-cli](https://github.com/green-dalii/obsidian-llm-wiki-cli)** —— 同一个 `WikiEngine`，没有渲染层：`npm i -g karpathywiki-cli`，然后 `karpathywiki-cli ingest --sources <path> --wiki <path> --provider <id> --key <key>`。
- **[pi-shift-router](https://github.com/green-dalii/pi-shift-router)** —— 给 [pi-coding-agent](https://github.com/earendil-works/pi) 用的任务级路由器：一个小判定器把每一轮标成例行还是要紧，选中的档位决定模型、工具与回退链。MIT。→ [shiftrouter.greenerai.top](https://shiftrouter.greenerai.top/)
- **[dsh-shift-router](https://github.com/green-dalii/dsh-shift-router)** —— 同一套路由设计，用在 [dsh-coding-agent](https://github.com/earendil-works/dsh) 运行时上。MIT。
- **[dsh-plugin-dev-skill](https://github.com/green-dalii/dsh-plugin-dev-skill)** —— DSH 侧的 Obsidian 插件工作流：搭好工作区，驱动 Red→Green 循环，跑本仓库用的同一套质量闸门，最后留下一个可发布的 `feat/*` 或 `fix/*` 分支。

---

## 📜 许可证与致谢

Apache License, Version 2.0 —— 详见 [LICENSE](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/LICENSE)、[NOTICE](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/NOTICE) 和 [THIRD-PARTY-NOTICES.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/THIRD-PARTY-NOTICES.md)。

**构建于：**

- 💡 [Andrej Karpathy 的 LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f) —— 原始构想
- 🛠️ [Obsidian Plugin API](https://docs.obsidian.md/Plugins/Getting+started/Build+a+plugin)
- 🔌 [Vercel AI SDK v7](https://ai-sdk.dev/)（`@ai-sdk/openai`、`@ai-sdk/anthropic`、`@ai-sdk/openai-compatible`）经由 Obsidian `requestUrl`
- 🧮 [Personalized PageRank (Haveliwala 2002)](https://www-cs.stanford.edu/~taherh/papers/topic-sensitive-pagerank-tkde.pdf) 与 [Monte Carlo PPR (Fogaras 2005)](https://www.cs.cmu.edu/~dpelleg/download/pagerank.pdf) —— 检索算法

**维护者：** [@green-dalii](https://github.com/green-dalii)（作者）· [@DocTpoint](https://github.com/DocTpoint)（2026 年 9 月起共同维护）

[![Star History Chart](https://api.star-history.com/chart?repos=GD4AI/obsidian-llm-wiki&type=timeline&legend=bottom-right&sealed_token=Xa2Oeo4ZXfP48muFa_nEj7wrUaENRLnE0bXSZM7EKTUhHHlmnDFmmxSW80NS8-kXm4kDDMbdzkrZ0MtcqUcmAxB1a1FVVmIIimncTWL9Zg7Ms7j8gnjdCpd0-SyvSc5ubCtUB2zkqtn_V4alrEi7UbBpTlNTdHPva_Vuar5lx9d-ousGG-zhpUk3cGaw)](https://www.star-history.com/?repos=GD4AI%2Fobsidian-llm-wiki&type=timeline&legend=bottom-right)
