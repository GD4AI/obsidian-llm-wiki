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

[![Karpathy LLM Wiki 플러그인 배너 — Obsidian 노트로 만들어진, 서로 연결된 위키 페이지들의 네트워크](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/llm_wiki_banner.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/llm_wiki_banner.webp)

# 🧠 Karpathy LLM Wiki — Obsidian 플러그인

노트와 문서를 서로 연결해 질의할 수 있는 지식베이스로 바꾸는 Obsidian 플러그인입니다 — [Karpathy의 LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f) 아이디어를, 여러분이 이미 글을 쓰고 있는 편집기 안에서 만들어 넣었습니다.

**임베딩 없는 그래프 검색 • PDF·이미지·Office 네이티브 수집 • LLM 공급자 15+ • 14개 언어 • 로컬 우선 & 백엔드 없음**

[![Version](https://img.shields.io/github/v/release/GD4AI/obsidian-llm-wiki?style=flat-square)](https://github.com/GD4AI/obsidian-llm-wiki/releases/latest)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue?style=flat-square)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/LICENSE)
[![Obsidian](https://img.shields.io/badge/obsidian-1.11.4%2B-purple?style=flat-square)](https://community.obsidian.md/plugins/karpathywiki)
[![Languages](https://img.shields.io/badge/languages-14-informational?style=flat-square)](#-언어)
[![Providers](https://img.shields.io/badge/providers-15%2B-cyan?style=flat-square)](#-모델)
[![Downloads](https://img.shields.io/badge/dynamic/json?logo=obsidian&color=483699&label=downloads&query=%24%5Bkarpathywiki%5D.downloads&url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json&style=flat-square)](https://community.obsidian.md/plugins/karpathywiki)
[![Release Obsidian plugin](https://github.com/GD4AI/obsidian-llm-wiki/actions/workflows/release.yml/badge.svg)](https://github.com/GD4AI/obsidian-llm-wiki/actions/workflows/release.yml)

[English](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/README.md) | [简体中文](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_CN.md) | [繁體中文](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_ZH-Hant.md) | [日本語](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_JA.md) | **한국어** | [Deutsch](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_DE.md) | [Français](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_FR.md) | [Español](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_ES.md) | [Português](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_PT.md) | [Italiano](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_IT.md) | [Русский](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_RU.md) | [Nederlands](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_NL.md) | [Polski](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_PL.md) | [ไทย](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_TH.md)

[공식 사이트](https://llmwiki.greenerai.top/) | [Obsidian 마켓플레이스](https://community.obsidian.md/plugins/karpathywiki) | [블로그](https://llmwiki.greenerai.top/blog/) | [Discussions](https://github.com/GD4AI/obsidian-llm-wiki/discussions)

🤔 [이 플러그인이 필요한 이유?](#-이-플러그인이-필요한-이유) | 🚀 [빠른 시작](#-빠른-시작) | ✨ [주요 기능](#-주요-기능) | 🌐 [생태계](#-생태계) | 🔍 [검색 작동 방식](#-검색-작동-방식) | 🤖 [모델](#-모델) | ❓ [FAQ](#-faq) | 🔒 [개인정보](#-개인정보)

[![Ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/H7V1228WMD)

</div>

---

<p align="center">
  <a href="https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-01-before-after.webp">
    <img src="https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-01-before-after.webp" alt="왼쪽은 원본 노트, 오른쪽은 그 노트에서 만들어진 수집 결과 페이지 — 속성, 설명, 관련 컨셉이 보입니다" width="860" />
  </a>
  <br/>
  <em><b>왼쪽:</b> 손대지 않은 원본 노트. <b>오른쪽:</b> 그 노트에서 만들어진, 서로 연결된 위키 페이지 — 속성, 별칭, 설명, 관련 컨셉.</em>
</p>

## 🤔 이 플러그인이 필요한 이유?

여러분은 노트를 씁니다. 노트는 폴더에 쌓입니다. 무엇이 무엇과 이어지는지 찾으려면 몇 달 전에 잊어버린 맥락을 다시 떠올려야 합니다.

Karpathy의 LLM Wiki 아이디어를 다시 구현한 오픈소스 프로젝트는 이미 여럿 있습니다. 하지만 원클릭 Obsidian 플러그인 형태로 나온 것은 없습니다. 대부분은 CLI 도구이거나 Claude Code 스킬이거나 별도 데스크톱 앱입니다. 이 플러그인은 Obsidian 안에서 동작합니다 — Graph View와 리본, 명령 팔레트까지 한 번에 쓸 수 있습니다.

### 우연이 아니라 의도로 고른 세 가지

- 🪟 **런타임은 Obsidian입니다.** 터미널도, 별도 앱도, Docker도, Python도 필요 없습니다. 커뮤니티 플러그인에서 설치하고 수집을 누르면 곧바로 볼트 안에 위키가 생깁니다. Obsidian 네이티브 Graph View가 여러분의 `[[wiki-link]]` 그래프를 그려 줍니다 — 내장 기능이고 번들 크기도 늘지 않습니다.
- 🧭 **깔끔하고 의존 없이 동작합니다.** 의존성이 0개입니다. 임베딩 모델도, 벡터 데이터베이스도, pip 패키지도 없습니다. 플러그인 하나가 노트를 읽고, LLM과 통신하고, 볼트에 페이지를 씁니다.
- 🔌 **이미 비용을 내고 있는 모델이면 무엇이든 됩니다.** Anthropic, Bedrock, OpenAI, ChatGPT Plan (Codex OAuth), Gemini, DeepSeek, Qwen, Grok, Kimi, GLM, MiniMax, Step, Hunyuan, MiMo, Gemma, Ollama, LM Studio, OpenRouter, Anthropic 호환, 커스텀 엔드포인트 — 공급자가 열다섯 개를 넘고, 그중 임베딩 엔드포인트가 필요한 곳은 하나도 없습니다.

### 원본 노트는 절대 건드리지 않습니다

이 플러그인은 여러분의 기존 폴더를 **읽기 전용**으로만 다룹니다. 새로 만드는 파일은 전부 전용 `wiki/` 폴더 안에 있습니다 — 살펴보거나, Dataview로 질의하거나, `git diff`로 나누어 보는 것이 아주 쉽습니다:

```text
your-vault/
├── notes/                       # 🔒 읽기 전용 — 절대 수정하거나 다시 쓰지 않음
│   ├── machine-learning.md
│   └── attention-paper.pdf
└── wiki/                        # ✨ 플러그인이 만들고 관리함
    ├── index.md                 # 자동으로 관리되는 페이지와 별칭 목록
    ├── sources/                 # 소스 요약 + 근거가 붙은 원문 인용
    ├── entities/                # 사람, 조직, 제품, 사건
    └── concepts/                # [[wiki-links]]로 연결된 이론, 방법, 용어
```

### 누구에게 맞나요

- **5분 안에 설정을 끝내고 싶습니다.** 커뮤니티 플러그인에서 설치 → 공급자 선택 → 노트 하나 수집. CLI도, Python도, 먼저 띄워야 할 벡터 데이터베이스도 없이 몇 초 만에 `wiki/`에 위키 페이지가 생깁니다.
- **내 노트에서 답을 얻고 싶고, 답마다 근거가 된 페이지를 인용해 줬으면 합니다.** Ollama나 LM Studio를 쓰면 호출 전체가 내 기기 안에서 끝납니다.
- **14개 언어 중 하나로 쓰거나 읽습니다.** 인터페이스와 위키 출력 언어는 따로 정합니다. 영어 인터페이스 뒤에 중국어 위키를 두는 구성도 지원합니다.
- **위키를 원클릭으로 유지보수하고 싶습니다.** 위키 린트와 스마트 전체 수정이 중복, 데드 링크, 고아 페이지를 직접 손보지 않아도 계속 잡아 줍니다.

*다음 경우에는 맞지 않습니다:* 범용 ChatGPT 대체품을 원하거나, Confluence·arXiv 같은 외부 코퍼스에 대한 RAG가 필요하거나, 팀 협업을 지원하는 호스팅 서비스를 원할 경우. 답은 여러분의 볼트에서 나오고, 수집 범위는 볼트와 독립 파일까지이며, 공유할 백엔드는 없습니다.

<details>
<summary>📊 <strong>CLI·데스크톱 LLM Wiki 구현과 비교합니다</strong></summary>
<br/>

| | Karpathy LLM Wiki (이 플러그인) | nashsu / llm_wiki | SamurAIGPT / llm-wiki-agent | atomicstrata / llm-wiki-compiler |
| --- | --- | --- | --- | --- |
| **제공 형태** | ✅ 원클릭 Obsidian 플러그인 | 🟡 Tauri 데스크톱 앱 | 🟡 Claude Code / Codex / OpenCode / Gemini CLI 스킬 | 🟡 TypeScript CLI 파이프라인 |
| **의존성** | ✅ 없음 — 플러그인 하나뿐 | 🟡 Python 런타임 + sqlite | 🟡 Claude Code / Codex / OpenCode 런타임 | ❌ 임베딩 모델 + 벡터 DB (상대 문서 기준) |
| **i18n (UI + 위키 출력)** | ✅ 14개 언어 | 🟡 EN / 中文 | ❌ 영어 전용 | ❌ 영어 전용 |
| **LLM 공급자** | ✅ 15+ (Anthropic, OpenAI, Bedrock, Gemini, DeepSeek, Qwen, Grok, Kimi, GLM, MiniMax, Step, Hunyuan, MiMo, Gemma, Codex OAuth, Ollama, LM Studio, OpenRouter, Anthropic-Compatible, …) | 🟡 OpenAI 호환 | 🟡 Claude Code / Codex 구독 | 🟡 OpenAI 호환 |
| **검색 및 질의 파이프라인** | ✅ `[[wiki-link]]` 그래프 위의 PPR + Monte Carlo | 🟡 2-hop 감쇠 (4-신호 휴리스틱) | 🟡 Louvain 커뮤니티 탐지 | 🟡 청크 단위 BM25 + 시맨틱 |
| **그래프 시각화** | ✅ Obsidian 네이티브 Graph View (내장, 추가 크기 0) | 🟡 데스크톱 앱 안의 자체 sigma.js + graphology | 🟡 vis.js graph.html (별도 파일) | ❌ 읽기 전용 브라우저 뷰어 |
| **수집 포맷** | ✅ Markdown + PDF + 이미지 + Office (DOCX/PPTX/XLSX) — 스위치 하나로 네이티브 PDF(Anthropic / OpenAI / Bedrock / Gemini)와 내장 MinerU 멀티 포맷 백엔드를 전환할 수 있습니다 | 🟡 Markdown + PDF | 🟡 Markdown / 코드 파일만 | 🟡 Markdown만 |

</details>

---

## 🚀 빠른 시작

**요구 사항:** Obsidian 1.11.4 이상, 데스크톱 또는 모바일. 그 밖에는 없습니다 — Node도, Python도, 컨테이너도 필요 없습니다. 직접 발급받은 API 키가 있으면 되고, 로컬 모델을 쓰면 키가 아예 필요 없습니다. 자격 증명은 Obsidian SecretStorage에 보관되며, 그래서 최소 버전이 1.11.4입니다.

1. **설치.** Obsidian → 설정 → 커뮤니티 플러그인 → 찾아보기 → **"Karpathy LLM Wiki"** 검색 → 설치 → 활성화. 또는 [커뮤니티 플러그인 페이지](https://community.obsidian.md/plugins/karpathywiki)에서 **Add to Obsidian**을 클릭합니다.

   [![Obsidian 커뮤니티 플러그인 목록에서 Karpathy LLM Wiki를 설치하고 활성화한 화면](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-02-install.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-02-install.webp)

2. **공급자 설정.** 설정 → Karpathy LLM Wiki → 공급자 선택(OpenAI, Anthropic, Ollama, ChatGPT Plan (Codex OAuth) 등) → API 키 입력(로컬은 불필요) → **연결 테스트** 클릭 → **설정 저장**. 저장되지 않은 설정 변경이 있으면 **설정 저장** 버튼에 경고 점이 표시됩니다.

3. **노트 하나 수집.** 두 가지 방법이 있습니다:
   - ⌨️ **키보드:** `Cmd+P` / `Ctrl+P` → **"단일 소스 수집"** → Markdown이나 PDF 파일을 원하는 대로 고릅니다.
   - 🖱️ **리본 아이콘:** Obsidian 왼쪽 리본의 스티커 아이콘을 클릭하면 열려 있는 노트를 바로 수집합니다 — 메뉴를 찾아다닐 필요가 없습니다.

   첫 위키 페이지가 몇 초 안에 `wiki/sources/`, `wiki/entities/`, `wiki/concepts/`에 나타납니다.

4. **위키 질의.** 두 가지 방법이 있습니다:
   - ⌨️ **키보드:** `Cmd+P` / `Ctrl+P` → **"위키 질의"**.
   - 🖱️ **리본 아이콘:** Obsidian 왼쪽 리본의 말풍선 아이콘을 클릭합니다.

   Copilot 스타일의 오른쪽 도킹 사이드 패널이 열리고, 그 안에서 위키와 대화할 수 있습니다. 답변에는 지식 그래프 안의 페이지로 이어지는 `[[wiki-links]]`가 함께 나옵니다.

   [![오른쪽 도킹 사이드 패널에 표시된 위키 질의 답변 — 각 주장마다 근거가 된 위키 페이지가 각주로 붙어 있습니다](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-07-query-citations.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-07-query-citations.webp)

그게 전부입니다. **수집**과 **위키 질의**는 왼쪽 리본에 고정되어 있어 언제든 한 번의 클릭으로 실행할 수 있습니다. (`Cmd`는 macOS, `Ctrl`은 Windows/Linux용입니다.)

### 핵심 명령어

| 명령어 | 기능 |
| --- | --- |
| 📥 **단일 소스 수집** | `Cmd+P` / `Ctrl+P` → "단일 소스 수집" — Markdown이나 PDF 파일을 골라 엔티티·컨셉·위키 페이지를 만듭니다. 또: 🖱️ 활성 노트에서 왼쪽 리본의 스티커 아이콘. |
| 📂 **폴더에서 수집** | `Cmd+P` / `Ctrl+P` → "폴더에서 수집" — 폴더 안의 모든 노트를 일괄 수집하며, 이미 수집한 파일은 자동으로 건너뜁니다. |
| 📑 **여러 파일 수집** | `Cmd+P` / `Ctrl+P` → "여러 파일 수집" — 2패널 파일 트리에서 원하는 파일만 고릅니다(실시간 큐 + 파일별 취소). |
| 🔄 **모든 소스에서 위키 재구성** | `Cmd+P` / `Ctrl+P` → "모든 소스에서 위키 재구성" — 현재 모델로 모든 소스를 다시 읽어 단일 소스 페이지는 재구성하고 다중 소스 페이지는 병합하며 `reviewed: true` 페이지는 건너뜁니다. |
| ♻️ **업데이트된 노트 스캔 및 다시 수집** | `Cmd+P` / `Ctrl+P` → "업데이트된 노트 스캔 및 다시 수집" — LLM 호출 없이 변경된 소스를 찾아 기본 일괄 수집 대기열로 다시 수집합니다. |
| 🕒 **허용 시간대(UTC) 예약 수집** | `Cmd+P` / `Ctrl+P` → "폴더를 허용 시간대 대기열에 추가" / "예약 대기열 지금 실행" — 자동 수집과 선택적 정기 점검을 지정한 UTC 시간대로 제한합니다. |
| 🔍 **위키 질의** | `Cmd+P` / `Ctrl+P` → "위키 질의" — 오른쪽 도킹 사이드 패널에서 위키와 대화하고, 답변에 `[[wiki-links]]`가 붙습니다. 또: 🖱️ 왼쪽 리본의 말풍선 아이콘. |
| 🛠️ **위키 린트** | `Cmd+P` / `Ctrl+P` → "위키 린트" — 전체 점검: 중복, 데드 링크, 빈 페이지, 고아 페이지, 별칭 누락, 모순, 그리고 최신 소스 버전에 뒤처진 페이지. |
| ⚡ **스마트 전체 수정** | 린트 모달 안에서 — 확인을 받은 뒤 수리 순서대로 실행합니다. 단계별 보고서도 함께 남깁니다. |
| 📋 **인덱스 재생성** | `Cmd+P` / `Ctrl+P` → "인덱스 재생성" — 현재 페이지와 별칭으로 `wiki/index.md`를 다시 만듭니다. |
| 🕸️ **설정된 LLM Wiki 그래프 렌더링** | `Cmd+P` / `Ctrl+P` → "설정된 LLM Wiki 그래프 렌더링" — Obsidian 기본 그래프 뷰를 위키 폴더로 한정해 열고, 설정된 태그마다 색상 그룹을 하나씩 적용하며 기본값일 때 권장 `Forces`를 적용합니다. 또: 🖱️ 리본의 펼친 책 아이콘. |
| ⏹ **취소** | `Cmd+P` / `Ctrl+P` → "현재 수집 취소" 또는 상태 표시줄 클릭 — 다음 배치 경계에서 깔끔하게 멈춥니다. |
| 📊 **수집 이력** | `Cmd+P` / `Ctrl+P` → "수집 이력 보기" — 지난 수집, 린트 보고서, 유지보수 실행을 검색할 수 있는 화면. |

[![Obsidian 명령 팔레트에서 하나의 접두사 아래 묶여 있는 Karpathy LLM Wiki의 모든 명령](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-03-commands.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-03-commands.webp)

| 변경 전 | 변경 후 |
| --- | --- |
| `notes/machine-learning.md` (평범한 파일 하나) | `wiki/concepts/supervised-learning.md` — `[[bidirectional links]]`, 별칭, 출처 표기, 그리고 `wiki/index.md`의 항목까지 |

📖 자세한 사용법은 [GitHub Discussions → Guides](https://github.com/GD4AI/obsidian-llm-wiki/discussions/categories/guides)에 있습니다. 도움이 되셨다면 [저장소에 Star](https://github.com/GD4AI/obsidian-llm-wiki)를 눌러 릴리스를 따라오세요.

---

## ✨ 주요 기능

### 📚 지식 품질

- 🔍 **엔티티·컨셉 추출** — LLM이 엔티티(인물, 조직, 제품, 사건)와 컨셉(이론, 방법, 용어)을 각각 독립된 페이지로 만듭니다. 세분화 수준(최소 → 세밀, 사용자 지정 포함)을 정할 수 있어 비용과 깊이를 조절할 수 있습니다.
- 🏷️ **별칭 필수** — 모든 페이지에는 최소 하나의 별칭(번역, 약어, 변형)이 붙습니다. 그래서 언어가 다른 페이지끼리도 중복을 감지할 수 있습니다.
- 🔄 **계층형 중복 감지** — Tier 1(이름 직접 일치: 다른 언어 간, 약어, 유사도 높은 제목)은 항상 검증합니다. Tier 2(공유 링크, 중간 유사도)는 남은 토큰 예산을 채웁니다. 제목이나 별칭이 같은 페이지도 언어를 넘나드는 신호와 함께 비교합니다.
- 🧩 **스마트 병합과 모순 상태** — 중복은 별칭을 지킨 채 병합되고, 병합이 여러 단계 이어지면 최종 페이지까지 따라가며, 방향이 서로 충돌하는 후보는 추측하지 않고 건너뜁니다. 모순은 출처와 함께 표시되며, `reviewed: true`인 페이지는 덮어쓰기에서 보호됩니다.
- 🎨 **태그 어휘는 하나, 그리고 여러분의 것입니다** — 페이지에 붙일 수 있는 태그는 다음 세 곳에서 옵니다: 노트의 중첩 태그, 이미 위키 페이지에 쓰인 태그, 설정 → Wiki 설정 → 태그 어휘 설정의 사용자 지정 목록. 프롬프트, 쓰기 검사, 린트, 재태그가 모두 이 목록 하나를 읽으므로 모델에게 제안한 태그가 그대로 디스크에 기록되고, 목록 밖의 값은 기록되지 않고 버려집니다. 작은 모델은 여전히 가끔 벗어납니다(10번 중 1번쯤은 모델이 자기 분류를 되돌려줍니다). 쓰기 검사가 이를 걸러내고, 린트가 해당 페이지를 보고합니다. 설계 앵커: [Issue #328](https://github.com/GD4AI/obsidian-llm-wiki/issues/328).
- 🧭 **사용자 정규 노트 우선** — `canonicalEntityFolders`(기본값 비어 있음)를 설정하면 추출된 이름이나 별칭이 기존 노트에 속할 때 중복 페이지 대신 리디렉션 스텁을 작성합니다.
- 🖼️ **제한된 `## Figures` 섹션** — 분석된 로컬 이미지가 있는 소스에서 엔티티/컨셉 페이지에 `## Figures` 섹션을 결정론적으로 추가합니다(항목당 최대 2장 / 페이지당 최대 3장, `reviewed: true` 보호).

[![생성된 컨셉 페이지 — 어떤 어휘 태그로 쓰였는지, 별칭인 AF와 AFib, 정의, 그리고 이 페이지와 연결된 페이지들이 보입니다](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-04-entity-page.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-04-entity-page.webp)

### 📄 문서 / PDF / 이미지 수집

수집마다 전환할 수 있는 여섯 가지 수집 경로:

| 수집 경로 | 포맷 | 동작 방식 |
| --- | --- | --- |
| **1. 🧾 내장 MinerU 백엔드** | PDF, 이미지(PNG/JPG/WebP/GIF/BMP), Office(DOC/DOCX/PPT/PPTX/XLS/XLSX) | 설정 → Wiki 설정 → Markdown 변환 백엔드 → **MinerU 온라인 API**. [MinerU의 Precise 파서](https://mineru.net/apiManage/docs)가 처리합니다. 레이아웃이 중요한 스캔 논문과 Office 파일에 적합합니다. |
| **2. ☁️ PDF를 네이티브로 읽는 클라우드 공급자** | PDF | Anthropic, OpenAI, Google Gemini, AWS Bedrock(Anthropic + OpenAI 변형)은 PDF를 파일 파트로 그대로 읽습니다. 공급자를 고르는 것 말고 따로 설정할 것이 없습니다. |
| **3. 🖥️ Apple Silicon 로컬 PDF** | PDF | [oMLX](https://github.com/jundot/omlx)는 Microsoft Markitdown을 함께 쓰고 서버에서 PDF를 변환하므로 모델은 텍스트를 읽습니다. 스캔한 PDF는 oMLX에서 OCR 엔진을 골라야 합니다([Unlimited-OCR-2](https://huggingface.co/baidu/Unlimited-OCR-2)가 조정된 선택지이며, PaddleOCR-VL은 허용되지만 레이아웃 토큰을 출력합니다). 플러그인을 OpenAI 호환(Custom) 공급자로 oMLX에 연결하고 **PDF 지원 강제**를 켜면 됩니다. PDF는 기기를 떠나지 않습니다. |
| **4. 🛠️ 서드파티 추출기 (MinerU 온라인 UI)** | PDF, Office, 이미지 | API 토큰을 연결하지 않고 빠르게 직접 써 보고 싶다면 [MinerU Extractor 온라인 서비스](https://mineru.net/OpenSourceTools/Extractor)를 쓰면 됩니다. 내려받은 `.md`를 볼트에 넣고 일반 Markdown 노트처럼 수집하세요. |
| **5. 🔌 PDF 지원 강제** | PDF | 파일 파트를 받는 다른 OpenAI/Anthropic 호환 엔드포인트에도 쓸 수 있습니다(설정 → LLM 설정 → LLM 고급 매개변수). 실패하면 해당 언어의 Notice로 알려 줍니다. |
| **6. 🖼️ Markdown에 임베드된 이미지** | `.md` 안의 로컬 `![[image.png]]` & `![alt](image.png)` | 고급 설정에서 **Markdown 수집 중 포함된 이미지 분석**을 켜면 됩니다. 각 로컬 이미지는 가장 가까운 Markdown 문단과 함께 분석됩니다. |

<details>
<summary>🔧 <strong>배관, 상한이 있는 캐시, 토큰 한도 & Office 포맷 주의</strong></summary>
<br/>

- **MinerU 한도 & 토큰 수명** — 토큰은 SecretStorage에 보관되고 약 90 일 뒤 만료됩니다(`401` 알림이 갱신 페이지를 알려 줍니다). 한도는 PDF당 200 MB / 200 페이지, 아카이브당 256 MB / 10,000 파일입니다.
- **MinerU 아카이브 이미지** — MinerU 아카이브에서 추출한 이미지는 콘텐츠 해시 폴더에 저장되고(개당 5 MB, 총 50 MB, 최대 50 파일), 변환된 노트의 링크를 갱신하며, 저장되지 못한 이미지 수와 이유를 수집 보고서에 표시합니다.
- **임베드 이미지 한도 & 감사 흔적** — 시각 자료 묶음(20 MiB 단위)으로 보내며, 이미지 하나는 10 MiB로 제한합니다. 원격 URL은 절대 내려받지 않습니다. 원하면 **포함된 이미지 시각 증거를 출처 페이지에 저장**을 켜서 생성된 소스 페이지에 접이식 검토 구역을 추가할 수 있습니다.
- **🗄️ 크기가 제한된 캐시** — `.obsidian/plugins/karpathywiki/pdf-cache/`에 변환된 Markdown을 콘텐츠 해시 + 모델 + converter 버전으로 키를 잡아 저장합니다. 전체 100 MB / 1,000 항목 / 항목당 10 MB 상한이고, mtime 기준 LRU로 밀어냅니다.
- **📝 선택적 볼트 사이드카** — 설정 → Wiki 설정 → 위키 폴더 → **변환된 Markdown을 Vault에 기록**을 켜면 원본 PDF 옆에 `<basename>.pdf.md`를 씁니다(기본값은 꺼짐 — 캐시만 쓰는 것이 기본입니다).
- **🛡️ 원문 전사 프롬프트** — `[illegible]` / `[figure: ...]` 같은 환각 방지 표시를 쓰는 OCR 방식 변환입니다. 작은 로컬 모델이 붙이는 markdown 펜스는 캐시에 쓰기 전에 자동으로 걷어냅니다.
- **🔁 소스 페이지의 원문 인용** — 생성된 모든 `sources/<slug>.md` 페이지에 *Mentions in Source* 구역이 붙습니다. 엔티티·컨셉마다 추출 단계에서 잡아 둔 것과 같은 원문 인용으로 만들어지므로, 원본 문서는 소스 텍스트로 되돌아가는 근거 흔적을 갖습니다.
- **Office 포맷 주의** — Obsidian은 `.docx` / `.xlsx` / `.pptx`를 기본으로 렌더링하지 않습니다([file-formats](https://obsidian.md/help/file-formats)), 그래서 실제 흐름은 이렇습니다 — MinerU가 `.md`로 변환하고, 플러그인이 그 `.md`를 위키 페이지로 수집하며, 원본 Office 파일은 참고용으로 남겨 둡니다. Office 파일을 인라인으로 미리 보고 싶다면 Pandoc Plugin / Docxer / Md Importer / Office Reader 같은 커뮤니티 플러그인을 쓰세요.

</details>

📖 모든 경로의 전체 설정 절차(클라우드 공급자, oMLX 하드웨어 등급, MinerU 설치, Pandoc/Calibre 오프라인 EPUB 변환, 캐시 정리) → **[docs/PDF-OCR-GUIDE.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/PDF-OCR-GUIDE.md)**

### 💬 질의와 유지보수

**검색과 답변**

- 🧭 **5-단계 PPR 캐스케이드** — `[[wiki-link]]` 그래프 위에서 Personalized PageRank가 동작해, 그래프 구조를 살린 멀티홉 문맥을 만듭니다([검색 작동 방식](#-검색-작동-방식) 참고).
- 🔤 **본문까지 읽는 어휘 점수화** — 빠른 경로가 제목, 별칭, 요약, 본문을 BM25F로 채점합니다. 그래서 페이지에서 가장 긴 텍스트까지 점수기에 닿습니다. 본문 곳곳에 나오는 흔한 단어는 가중치가 낮아지며, 제목·별칭·요약 일치는 그대로 유지됩니다. 이 프로젝트가 재현율에서 이룬 가장 큰 개선입니다.
- 🧩 **관련 페이지 이중 버킷 상한** — 허브 페이지 하나가 다른 모든 페이지를 자기 쪽으로 끌어당기지 못합니다. 쓰기 시 `RELATED_BUDGET`(`noteGrounded` + `crossSource`, 예: `standard: 5 + 3 = 8`)과 등급별 형제 상한(`3 / 3 / 2 / 1`)으로 다시 계산합니다.
- 📏 **적응형 답변 예산 및 동적 이미지 첨부** — 자동 모드는 클라우드 제공자에 `64K` 토큰, 로컬 런타임에 `8K` 토큰을 기본값으로 사용하며 모델의 컨텍스트 창에 맞춰 조정합니다(명시 값과 `0` 무제한이 우선). 멀티모달 Query Wiki 모델은 관련 볼트 이미지를 예산 내에서 동적으로 첨부하고 실제 토큰 사용량으로 보정합니다. 쿼리 이미지는 축소되고 턴마다 한 번만 가져오며, 명시적으로 요청한 첫 번째 이미지는 온전하게 유지됩니다.
- 🔖 **학술 형식 인용** — 모든 주장이 근거가 된 위키 페이지에 각주로 붙습니다. 대상을 찾을 수 없는 인용은 데드 링크가 아니라 미확인으로 표시됩니다. 작성창은 내용에 따라 늘어나고, 기록을 지우면 기록도 지워집니다.
- 🪟 **오른쪽 도킹 사이드 패널** — 위키 질의는 가운데 모달이 아니라 Copilot 스타일의 우측 사이드바 리프에서 열립니다. 각 턴의 상태는 가는 눈금으로 표시되고, 떠 있는 질문 목록은 키보드로 열 수 있습니다.
- 🔁 **실패하면 다시 시도, 결과는 더 분명하게** — 쿼리 턴이 실패하면 **다시 시도** 버튼이 표시되고, 다시 시도해도 편집한 초안이 그대로 남습니다. 결과에는 예산 때문에 빠진 페이지, 첨부된 이미지, 비전 요청이 텍스트로 폴백했는지가 표시됩니다.
- 🕸️ **태그로 색을 입힌 그래프 뷰** — 명령 하나로 Obsidian 기본 그래프 뷰를 위키 폴더로 한정해 열고, 태그별 색상 그룹과 권장 `Forces`(`0.5 / 20 / 0.75 / 500`)를 공장 기본값일 때만 적용합니다. 수동으로 바꾼 색상이나 물리 값은 덮어쓰지 않습니다. `index.md`와 `log.md`는 제외합니다. 노드 크기가 링크 수이므로, 모든 페이지로 이어지는 인덱스가 있으면 그래프가 볼 것이 없는 별 모양이 되기 때문입니다.

**유지보수와 수리**

- 🔍 **위키 린트** — 명령 하나로 중복, 데드 링크, 빈 페이지, 고아 페이지, 누락된 별칭, 모순을 잡습니다. 주변 관계가 굳은 허브 페이지, 즉 이제는 내용으로 만들 수 없는 연결을 대신 떠받치는 허브 페이지도 함께 보고합니다.
- 🕰️ **소스의 이전 버전으로 작성된 페이지** — 엔티티 페이지와 컨셉 페이지는 소스마다 버전을 기록합니다. 다시 수집해도 닿지 않은 페이지(예: 길이 때문에 쓰기가 잘린 페이지)는 위키 린트의 「소스의 이전 버전으로 작성된 페이지」 목록에 나옵니다. `reviewed: true` 페이지도 포함됩니다. 페이지를 확인한 뒤에는 해당 `source_revisions:` 항목을 지우세요.
- ⚡ **스마트 전체 수정** — 확인을 받은 뒤 수리 순서대로 실행합니다: 별칭 채우기 → 중복 병합 → 데드 링크 수정 → 고아 페이지 연결 → 빈 페이지 확장, 단계별 보고서 포함.
- 🧷 **중복 병합은 먼저 확인합니다** — 대화 상자에 최대 10쌍의 중복 페이지가 미리 보이고, 목록이 불완전하면 그 사실도 알려 줍니다.
- 📊 **작업 기록** — 지난 수집, 린트 보고서, 유지보수 실행을 검색하고 걸러 볼 수 있는 화면입니다.
- 🔄 **모든 소스에서 위키 재구성** — 현재 모델과 설정으로 모든 소스를 다시 읽어 단일 소스 페이지를 재구성하고 공유 페이지를 병합하며 `reviewed: true` 페이지는 그대로 둡니다(실행 전 예상 토큰 및 페이지 수 표시).
- ♻️ **업데이트된 노트 스캔 및 다시 수집** — 스캔 시 LLM 호출 없이 변경된 노트를 찾습니다. 그다음 다시 수집할 노트를 체크리스트에서 고르면 일괄 대기열, 진행률 막대, 보고서 창을 거쳐 처리됩니다.
- 🕒 **UTC 허용 시간대 스케줄링** — 자동 감시 또는 정기 점검이 켜진 경우에만 표시되는 드롭다운 시간 창(자정 경과 지원 및 일일 파일 상한 포함). 일시적이지 않은 실패는 일일 상한에 포함되며, 같은 파일이 3번에 이르면 제외됩니다. 실행 중인 예약 대기열을 취소하면 남은 대기열이 일시 중지되고, 상태 표시줄에서 대기열을 열어 **지금 실행**을 선택해야 재개됩니다.
- 🗂️ **대기열을 한눈에** — 예약된 파일이 기다리고 있으면 상태 표시줄을 클릭해 대기열을 엽니다. 대기 중인 파일, 다음 허용 시간대, 일일 예산을 확인하고 대기열을 실행하거나 비울 수 있습니다.

[![위키 린트 보고서 — 상태 줄, 발견된 데드 링크, 그리고 한 번에 고치는 스마트 전체 수정 버튼이 보입니다](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-08-lint-report.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-08-lint-report.webp)

<details>
<summary>⚙️ <strong>호출 비용이 발생하기 전에 도는 검사 & 실행을 좌우하는 설정</strong></summary>
<br/>

**호출 전 검사 & 폴백 제어**

- 🛡️ **수집 전 검사** — 빈 노트, 공백만 있는 노트, frontmatter만 있는 노트는 LLM 호출 전에 거부됩니다. 콘텐츠 해시 중복 제거가 경로만 다른 같은 파일을 잡습니다.
- 🚦 **언급만 된 후보 건너뛰기** — 원할 때만 켜면 됩니다(`skipMentionOnlyCandidates`, 기본 꺼짐). 괄호 안, 열거, 짧은 목록 항목 안에서만 이름이 나온 후보는 생성 호출과 중복 제거 호출에 비용을 쓰기 전에 걸러집니다. 측정된 프로파일이 있는 언어에만 적용되고, 언어가 섞인 노트는 조용히 걸러지지 않습니다.
- 🚧 **깨진 링크 수정을 그대로 두기** — 설정 → 고급 설정 표시 → **해결되지 않는 링크의 스텁 페이지 만들기**(기본 켜짐). 이걸 끄면 데드 링크는 빈 자리표시자 페이지가 되지 않고, 실제 소스가 정의할 때까지 모든 린트 보고서에 그대로 남습니다.
- 🔁 **이전 쿼리 점수기** — 설정 → 고급 설정 표시 → **이전 쿼리 점수기**를 켜면 기본 BM25F 점수기 대신 이전의 수동 조정한 선형 순위를 씁니다.

**실행을 좌우하는 설정 여덟 가지**

플러그인이 하는 일은 대부분 알아서 정해집니다. 아래 여덟 가지가 그것을 바꾸며, 하나하나는 누군가 실제로 겪은 실패에 대한 답입니다.

| 설정 | 위치 | 무엇이 바뀌나 |
| --- | --- | --- |
| **수집 요청 스트리밍** | 고급 설정 표시 | `auto`는 모바일에서 스트리밍하고, `always`와 `never`는 선택을 강제합니다. 스트리밍이 긴 수집을 공급자의 유휴 시간 초과 안에 머물게 합니다. |
| **사고 수준** | LLM 고급 매개변수 | `default` / `low` / `medium` / `high`. AI SDK가 공급자별로 수준을 번역하므로 손으로 쓴 공급자 필드가 끼어들지 않습니다. |
| **호출당 최대 출력 토큰 수** | LLM 고급 매개변수 | 양방향으로 동작합니다. 추론 모델이 답을 쓰기 전에 예산을 다 써버리면 올리고, 비용을 줄이려면 내립니다. 비워 두면 모델 자신의 상한을 씁니다. |
| **모델 컨텍스트 창** | LLM 고급 매개변수 | 상한이 창을 넘을 수 없으므로 작은 로컬 모델에 받아들일 수 없는 숫자가 전달되지 않습니다. |
| **LLM 동시성** | LLM 설정 | 1–20 회 병렬 호출. 높이면 큰 수집이 빨리 끝나고, 낮추면 로컬 모델이 자기 메모리 안에 머뭅니다. |
| **추출 초점과 내용 요구사항** | 고급 설정 표시 | `schema/config.md`에 기록되는 자유 텍스트입니다. 스키마를 손으로 고치지 않고도 모델이 무엇을 추출할지 정합니다. |
| **단계별 출력 모드와 사고** | LLM 고급 매개변수 | 추출, 병합, 질의처럼 한 단계의 텍스트 모드나 사고 수준만 바꾸고 나머지는 그대로 둡니다. |
| **제외 파일** | Obsidian 자체 목록 | 폴더 수집, 파일 감시자, 자동 경로가 모두 Obsidian에서 정한 제외를 따릅니다. |

</details>

### 🦙 로컬 우선

- 🖥️ **Ollama, LM Studio, OpenRouter, 커스텀 엔드포인트** — 바로 됩니다. 로컬 모델은 질의에 잘 맞고(문맥 창이 작습니다), 2,000 페이지 볼트의 수집에는 보통 긴 문맥을 받는 클라우드 모델이 필요합니다.
- 📄 **Apple Silicon에서 완전히 로컬인 PDF OCR** — 위의 [문서 / PDF / 이미지 수집](#-문서--pdf--이미지-수집)을 보세요.
- 🔐 **ChatGPT Plan (Codex OAuth)** — 데스크톱 루프백 또는 모바일 기기 코드로 로그인하고, 자격 증명은 Obsidian SecretStorage에만 둡니다.

### 🌐 언어

- 🌍 **UI 14개 언어** — English, 简体中文, 繁體中文, 日本語, 한국어, Deutsch, Français, Español, Português, Italiano, Русский, Nederlands, Polski, ไทย. UI 언어와 위키 출력 언어는 따로 정합니다 — 인터페이스가 영어여도 위키는 중국어일 수 있습니다.
- 📚 **위키 출력 14개 언어** — 같은 목록이며 설정 → Wiki 설정에서 고릅니다. 임시 프롬프트를 위한 사용자 지정 입력 옵션도 있습니다.
- **모든 UI 문자열이 언어별로 번역되어 있습니다** — 라벨, 모달, Notice까지 전부. 다음 언어 추가는 기여자 주도입니다(PR #159 방식).

[![인터페이스 언어와 위키 출력 언어는 서로 다른 두 설정이라, 영어 인터페이스 뒤에서 중국어 위키를 돌릴 수 있습니다](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-06-language-settings.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-06-language-settings.webp)

### 📝 플러그인이 읽는 frontmatter 키

자신의 노트에 쓰는 이 키들은 수집 동작을 바꿉니다. 모두 선택 사항이며, 쓰지 않은 노트의 동작은 지금까지와 똑같습니다.

| 키 | 형식 | 플러그인의 처리 |
| --- | --- | --- |
| `aliases` | 목록 | 노트의 다른 제목. 그 노트의 `sources/` 페이지로 넘겨지고, 노트 자체의 주제 페이지가 이미 있는지 판단할 때도 쓰입니다. |
| `tags` | 목록 | 「노트 자체의 주제」페이지에 `domains:` 로 기록됩니다. |
| `language` | 문자열 | 노트의 언어. wiki 출력 언어와 다르면, 플러그인은 「언급만 된 이름을 버리는」 검사를 이 노트에 적용하지 않습니다. 그 이름이 번역어이기 때문입니다. |
| `sourceLemma` | `false` | 그 노트의 파일명으로 만들어질 페이지를 만들지 않습니다. |

**`sourceLemma: false` 가 있는 이유.** 수집은 노트 자체의 주제 페이지를 만듭니다. 추출이 기록하는 것은 「그 글이 무엇을 언급했는가」이고, 「그 글이 무엇에 관한 것인가」가 아니기 때문입니다. `Klotho.md` 에서는 맞고, `2026-06-01 회의록.md` 나 스크랩한 기사에서는 틀립니다. 파일명은 담는 그릇의 이름일 뿐이고 아무도 그리로 링크하지 않으며, 그 페이지는 요청하지 않은 것입니다. 그런 노트에 이 키를 쓰세요. 쓰지 않은 노트는 달라지지 않습니다.

---

## 🌐 생태계

이 플러그인은 여러분의 Obsidian 환경과 나란히 동작합니다 — 아래 도구들은 모두 코드를 고치지 않고 `[[wiki-link]]` 그래프에 붙습니다.

- 📄 **[MinerU 멀티 포맷 백엔드](https://mineru.net/apiManage/docs)** — 따로 돌리던 CLI/UI 단계가 이제 플러그인 안의 스위치 하나입니다. [문서 / PDF / 이미지 수집](#-문서--pdf--이미지-수집)을 보세요. [MinerU 온라인 서비스](https://mineru.net/OpenSourceTools/Extractor)와 [셀프 호스팅 MinerU](https://github.com/opendatalab/mineru)도 지원합니다.

- 🕸️ **Obsidian Graph View** — 어느 위키 페이지에서든 네이티브 그래프를 엽니다. `[[wiki-link]]`마다 노드가 되고, 역방향 링크마다 엣지가 됩니다. 내장 기능이고 번들 크기는 늘지 않습니다. "설정된 LLM Wiki 그래프 렌더링" 명령은 같은 뷰를 위키 폴더로 한정하고 태그로 색을 입혀, 기본값일 때 더 선명한 물리 값으로 열어 줍니다.

  [![“설정된 LLM Wiki 그래프 렌더링” 명령으로 연 Obsidian 기본 그래프 뷰: 그래프가 위키 폴더로 필터링되고 태그마다 색상 그룹이 하나씩 있습니다](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-05-graph-view.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-05-graph-view.webp)

- ✂️ **[Obsidian Web Clipper](https://obsidian.md/clipper)** — 공식 브라우저 확장입니다. 웹 페이지(기사, 블로그 글, Reddit 스레드, Hacker News, 논문, YouTube 자막)를 볼트의 아무 폴더에나 저장한 뒤, **폴더에서 수집**을 실행해 엔티티와 컨셉을 한꺼번에 뽑습니다.
- 📊 **[Dataview](https://github.com/blacksmithgu/obsidian-dataview)** — DQL(`LIST FROM "wiki/entities" WHERE contains(tags, "person")`)이나 JS API로 위키를 데이터베이스처럼 질의합니다. 플러그인이 모든 페이지에 표준 frontmatter(`tags:`, `type:`, `aliases:`)를 씁니다.
- 🌿 **Git** — 아무 Git 클라이언트로 볼트를 버전 관리하세요. 플러그인은 원본 파일을 다시 쓰지 않고 `wiki/` 아래에만 쓰기 때문에, `git diff`가 여러분의 편집과 LLM이 만든 내용을 깔끔하게 나눠 줍니다.
- 🎞️ **[Marp Slides](https://github.com/samuele-cozzi/obsidian-marp-slides)** — Marp frontmatter(`marp: true`)로 어느 위키 페이지든 슬라이드로 만듭니다.
- 🖼️ **Canvas** — 위키 카드를 Obsidian 네이티브 무한 캔버스로 끌어다 놓으면 학습 가이드, 마인드맵, 연구 개요를 `[[wiki-links]]`로 조립할 수 있습니다.

---

## 🔍 검색 작동 방식

대부분의 "AI 검색" 플러그인은 노트를 청크로 쪼개 벡터 DB에 임베딩합니다. 이 플러그인은 그렇게 하지 않습니다. [Karpathy가 RAG에 반대하는 이유](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f)는 청킹이 지식 그래프 전체를 가로지르는 LLM의 추론 능력을 깨뜨린다는 것입니다. 그 주장은 실제로도 타당합니다. 대신 이 플러그인은 여러분이 `[[wiki-links]]`를 쓰면서 이미 만들어 둔 그래프를 따라갑니다.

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

### 5단계 시드 선택 캐스케이드

*"Microsoft 창업자는 누구인가?"*라고 물으면 위키 질의는 답을 만들기 전에 다섯 단계를 거칩니다:

1. **Lex 빠른 경로** — 모든 엔티티·컨셉의 제목, 별칭, 요약, 본문을 BM25F로 채점하고, 필드별 포화와 실제 문서 빈도 표에 기반한 IDF를 씁니다. 무료이고 즉시 끝나며, 뒤따르는 모든 단계의 기준이 됩니다.
2. **LLM 키워드 생성** — LLM이 질의에서 8–12 개의 언어 간 키워드를 뽑습니다(동의어, 약어, 토큰이 겹쳐 걸리지 않는 용어를 호출 한 번으로 처리합니다).
3. **로컬 부분 문자열 스캔** — 생성된 키워드를 페이지 제목, 별칭, 본문 일부와 로컬에서 다시 맞춰 봅니다. 추가 LLM 호출이 없고, 잡음을 견디는 재현율을 보완해 줍니다.
4. **LLM KB 폴백** — lex와 키워드 스캔의 신호가 약할 때, LLM이 전체 위키를 상대로 상위 N개 후보를 한 번 의미적으로 다시 선별합니다.
5. **PPR 그래프 확장** — 후보 시드에서 출발해 `[[wiki-link]]` 그래프 위에서 Personalized PageRank(Haveliwala 2002)를 돌립니다. "Bill Gates" → "Microsoft" → "경쟁사"로 이어지는, 제목 글자가 겹치는 것을 넘어 그래프를 아는 멀티홉 문맥이 여기서 나옵니다.

캐스케이드는 충분한 신호를 낸 단계에서 끊깁니다 — 다섯 단계 비용이 고정되어 있지 않고, lex로 충분하면 LLM 호출이 없으며, 의미 폴백은 lex와 키워드 스캔만으로 부족할 때만 돕습니다.

검색도 더 빨라지고 메모리도 덜 씁니다. 큰 볼트에서는 첫 쿼리의 대기 시간과 메모리 사용량이 약 절반으로 줄고, 이어지는 질문도 빠릅니다. 일부 쿼리는 이전 릴리스와 다른 결과를 내며, 희귀 단어 일치는 늘었습니다.

### 질의 확장, 그리고 되돌아가는 길

캐스케이드가 그래프 단계에 닿으면 시드를 고르기 전에 질의가 두 번 확장됩니다. 먼저 위키 자신의 용어로, 그다음 LLM이 제안한 용어로. 확장 용어의 가중치 합은 원래 질의의 최대 절반으로 제한되므로, 희귀 단어나 제목 하나로 된 질의가 많은 확장 용어에 묻히지 않습니다. 이 한도에 닿으면 뒤쪽 후보 페이지는 한도를 적용하지 않은 확장 결과에서 보충되므로 관련 페이지가 모두 밀려나지 않습니다.

이 변경은 정확한 제목과 희귀 단어 질의의 주요 문제를 해결합니다. 대가도 있습니다. 한도에 닿으면 로컬 검색이 한 번 더 돌고, 8K 로컬 모델 예산에서는 추가된 페이지가 빠질 수 있습니다. 확장이 모든 질문을 더 낫게 만들지는 않습니다. 여전히 약한 질문 유형이 몇 가지 있으며 [Issue #1255](https://github.com/GD4AI/obsidian-llm-wiki/issues/1255)에서 추적합니다.

이전 릴리스보다 결과가 나빠지면 `설정 → 고급 설정 표시`에서 **이전 쿼리 점수기**를 열어 이전 점수 방식으로 되돌리세요.

### 규모에 맞는 Personalized PageRank

Monte Carlo PPR(Fogaras 2005)을 씁니다 — 무작위 워크 3,000 회 × 각 50 스텝에, Haveliwala 2002의 막다른 길 규칙을 적용합니다. 비용은 $O(K \times L)$($K$ = 워크 수, $L$ = 워크당 스텝 수)이라 페이지 수와 무관합니다. 그래서 2,000 페이지 볼트도 200 페이지 볼트와 같은 확장 지연 시간을 갖습니다.

`PPR @5 = 27.1%` vs 순수 kNN 기준 `24.1%` — 프로젝트 볼트 한 곳에서 측정한 값입니다. 그 코퍼스는 공개되어 있지 않으므로, 이 숫자는 여러분의 볼트에 대한 주장이 아니라 이 프로젝트가 자기 볼트에서 잰 비교 결과로 읽어 주세요. 볼트를 상대로 재현율을 재는 도구는 `tools/dev-instrument/run-recall-harness.mjs`입니다.

### 임베딩을 쓰지 않는 이유

[Issue #175](https://github.com/GD4AI/obsidian-llm-wiki/issues/175)에서 임베딩 경로를 일부러 버렸습니다. 그래프 신호는 이미 있습니다 — `[[wiki-link]]`마다 "이 둘은 관련이 있다"고 사람이 써 둔 엣지이고, 이 플러그인이 지원하는 대부분의 공급자(Ollama, LM Studio, Anthropic, Bedrock, Kimi, GLM, MiniMax)는 `/v1/embeddings` 엔드포인트를 아예 제공하지 않습니다. 임베딩 모델을 더하면 페이지마다 다운로드가 필요하고, 공급자마다 어댑터가 필요하고, 검색 품질에서 얻는 것은 없습니다.

---

## 🤖 모델

이름이 있는 공급자가 열다섯 개고, 그 밖에 어떤 OpenAI/Anthropic 호환 엔드포인트도 됩니다. 등급별 전체 선택 표 — 클라우드, 로컬, OCR, 양자화, 하드웨어 — 는 **[docs/MODEL-GUIDE.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/MODEL-GUIDE.md)**에 있고, [models.dev](https://models.dev/)와 대조해 확인했습니다.

- **최상위급 클라우드** — Anthropic, OpenAI, Google Gemini, xAI Grok, Moonshot Kimi, Zhipu GLM, MiniMax. Anthropic, OpenAI, Gemini는 PDF를 네이티브로 읽습니다.
- **저예산과 오픈 웨이트** — DeepSeek, Alibaba Qwen, Step, Tencent Hunyuan, Xiaomi MiMo, Google Gemma.
- **엔터프라이즈** — AWS Bedrock(Anthropic + OpenAI 변형, API 키·SSO·IAM 인증)과 Codex OAuth를 통한 ChatGPT Plan.
- **로컬과 게이트웨이** — Ollama, LM Studio, OpenRouter, Anthropic 호환 게이트웨이.

### 무엇이 중요한가

- 🧠 **문맥 창 200K 토큰 이상** — 약 500 페이지 볼트에서 필요합니다. 200K 아래면 캐스케이드가 앞 단계를 덜어내야 할 수 있습니다.
- ⚖️ **추출에서는 원시 지능보다 지시를 따르는 품질이 더 중요합니다** — 리더보드에서 가장 큰 숫자가 아니라 스키마 템플릿을 따르는 모델을 고르세요.
- 🔌 **임베딩 엔드포인트는 상관없습니다** — 임베딩을 쓰지 않습니다. `/v1/embeddings`가 없는 공급자도 문제없이 동작합니다.
- 🦙 **질의는 로컬, 수집은 클라우드** — 2,000 페이지 볼트의 수집에는 보통 긴 문맥을 받는 클라우드 모델이 필요하고, 262K 로컬 모델은 대부분의 질의를 감당합니다.
- 🔧 **Custom Headers와 버티는 스트리밍** — 공급자마다 API Base URL 바로 아래에 자유 입력 Custom Headers 필드가 있습니다(OpenCode 프리셋과 `/v1/responses` 변형 포함). 데스크톱에서 교차 출처 요청이 거부되면 스트리밍이 버퍼링 답변으로 떨어지는 대신 `node:https` 전송으로 다시 시도합니다.

<details>
<summary>🔐 <strong>공급자 인증 경계: Codex OAuth & AWS Bedrock (API Key / SSO / IAM)</strong></summary>
<br/>

### Anthropic vs OpenAI vs Codex OAuth — 서로 다른 공급자입니다

- **Anthropic(과 그 Bedrock 변형)** — 따로 청구되는 Anthropic Platform API 키입니다.
- **OpenAI** — 따로 청구되는 OpenAI Platform API 키입니다.
- **ChatGPT Plan (Codex OAuth)** — 실험적이고 별개의 공급자로, 브라우저나 기기 코드로 로그인한 뒤 해당 Codex 사용 한도를 씁니다. 쓸 수 있는지는 플랜 이름이 아니라 OpenAI Codex의 인증과 사용 한도 정책을 따릅니다. 서드파티 Codex 호환이며, OpenAI와의 파트너십도 범용 ChatGPT API도 아닙니다.

### AWS Bedrock — 세 가지 인증 모드

설정 → LLM 설정 → Bedrock (Anthropic / OpenAI)은 세 가지 인증 모드를 지원하며, 그 모드가 필요로 하는 입력만 묻습니다:

- **API 키** — bearer 토큰 경로입니다. Bedrock API 키를 이미 쓰고 있는 사용자에게 권합니다.
- **SSO** — IAM Identity Center 기기 흐름입니다. **AWS SSO로 로그인**을 누르고 브라우저에 확인 코드를 붙여넣으면, 플러그인이 SecretStorage의 SSO 토큰을 임시 role 자격 증명으로 교환하고, 모든 요청을 직접 구현한 SigV4로 서명합니다(AWS SDK를 더하지 않습니다).
- **IAM** — SSO가 없는 환경(CI, 예약 배치 작업)을 위한 고정 액세스 키입니다. SecretStorage에 저장되고, 메모리 캐시가 자격 증명을 기억합니다.

세 모드 모두 같은 Obsidian SecretStorage 규율(`data.json`, 로그, 문서 어디에도 자격 증명 없음)과 AWS SDK 없이 직접 구현한 OIDC + SigV4 경로를 공유합니다.

</details>

📖 전체 선택 표(클라우드 + 로컬 + PDF OCR + Codex OAuth + 양자화 + 하드웨어 등급) → **[docs/MODEL-GUIDE.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/MODEL-GUIDE.md)**

---

## ❓ FAQ

### 이 플러그인은 실제로 무엇을 하나요?

노트 하나, 폴더 하나, 혹은 파일 선택을 고르면 LLM이 엔티티와 컨셉을 뽑아 `wiki/` 아래에 `[[bidirectional links]]`로 이어진 위키를 씁니다. 질문하면 그 페이지들에서 답이 나오고, 답에는 인용이 붙습니다. 원본 노트는 절대 고치지 않습니다.

### 업그레이드해도 기존 위키가 안전한가요?

✅ v1.0.0부터 하위 호환이 유지됩니다. 덮어쓰기에서 보호하려면 아무 페이지에나 `reviewed: true`를 설정하세요. 업그레이드는 볼트를 다시 쓰지 않으며, PDF 변환은 기본이 캐시 전용이고 볼트 사이드카를 쓰기로 하지 않는 한 그대로입니다. 엔티티 페이지와 컨셉 페이지는 이제 `source_revisions:` 필드를 하나 더 저장합니다. 이전 페이지는 그대로 로드되며 마이그레이션이 필요 없습니다.

### RAG 챗봇과 무엇이 다른가요?

청킹도, 임베딩도, 벡터 데이터베이스도 없습니다. 여러분이 이미 만들어 두고 있는 `[[wiki-link]]` 그래프 위에서 Personalized PageRank가 돌아 멀티홉 문맥을 임베딩 비용 없이 만듭니다.

### API 비용은 어떻게 관리하나요?

일괄 수집에는 **굵음** 또는 **최소** 추출 세분화를 쓰세요. 이미 수집한 파일은 자동으로 건너뜁니다. 자동 유지보수는 기본이 **꺼짐**이고, 린트는 수리를 실행하기 전에 정확한 건수를 보여 주므로, 승인 없이 비용이 나가지 않습니다. 일부 프롬프트는 공급자 측 캐시를 재사용해 반복 호출의 비용과 대기 시간을 줄입니다. Anthropic은 긴 시스템 프롬프트를 캐시하고, 공식 OpenAI 엔드포인트에 직접 연결할 때도 캐시 재사용을 시도합니다. 모든 반복 요청이 캐시에 걸리는 것은 아닙니다.

### 실행 중인 작업을 취소하려면?

상태 표시줄을 클릭하거나("수집 중... 클릭하여 취소") `Cmd+P` / `Ctrl+P` → **"현재 수집 취소"**를 실행하세요. 다음 배치 경계에서 깔끔하게 멈춥니다. 예약 대기열 실행을 취소하면 남은 대기열이 일시 중지되며, 상태 표시줄에서 대기열을 열고 **지금 실행**을 선택해야 재개됩니다.

### 도움은 어디서 받나요?

버그 신고는 [GitHub Issues](https://github.com/GD4AI/obsidian-llm-wiki/issues) · 질문과 기능 요청은 [GitHub Discussions](https://github.com/GD4AI/obsidian-llm-wiki/discussions) · 플러그인 로그는 개발자 콘솔(`Ctrl+Shift+I` / `Cmd+Option+I`)에서 확인하세요.

---

## 🔒 개인정보

이 플러그인은 Obsidian 커뮤니티 플러그인 마켓에 등록되어 있고, 보안과 권한에 대한 자동 검토를 받습니다.

- 🚫 **자체 백엔드가 없고, 텔레메트리도, 데이터 수집도 없습니다.** Obsidian 안에서 도는 순수 로컬 소프트웨어입니다. 플러그인은 서버를 운영하지 않고 어디에도 아무것도 보고하지 않습니다.
- 🔐 **네트워크 접근은 선택이고 명시적입니다.** 여러분이 설정한 서비스에 닿을 때만 씁니다: 여러분의 LLM 공급자, 그리고 MinerU 문서 백엔드를 켠 경우 `mineru.net`. 두 번째가 짚고 넘어갈 만한 예외입니다 — 그 경로는 문서를 여러분이 고르지 않은 지역에 업로드하고, 그 지역은 보존 정책을 공개하지 않습니다. [문서가 처리되는 위치](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/PDF-OCR-GUIDE.md#-where-your-document-is-processed)에 모든 경로와 파일이 가는 곳이 정리되어 있습니다.
- 📁 **볼트 파일 접근**은 오직 위키 관리에만 씁니다(노트 읽기, `wiki/` 아래 페이지 생성, 데드 링크 스캔, 중복 감지). 플러그인은 원본 파일을 절대 고치지 않습니다.
- 📋 **클립보드 접근**은 질의 패널의 "복사" 버튼만 씁니다 — 여러분이 그것을 클릭할 때만입니다.
- 🛡️ **프롬프트 인젝션 위험 낮추기** — 노트 내용, 위키 페이지, 대화 기록, 검색된 페이지는 모델 프롬프트에 들어가기 전에 지시가 아니라 데이터로 표시됩니다.

데이터를 완전히 로컬에 두려면 **Ollama** 또는 **LM Studio**를 쓰세요. 로컬 공급자를 쓰면 데이터가 기기를 떠나지 않습니다.

---

## 💖 프로젝트 지원하기

Karpathy LLM Wiki는 무료이고 직접 호스팅하며 자체 백엔드가 없습니다. 여러분의 지식 작업 흐름에서 쓸모 있는 자리를 차지했다면:

- ☕ **[Ko-fi에서 커피 한 잔](https://ko-fi.com/greenerdalii)** — 1회 또는 월간
- 💳 **[PayPal로 팁](https://paypal.me/greenerdalii)** — 1회 팁
- ⭐ **[저장소에 Star](https://github.com/GD4AI/obsidian-llm-wiki)** — 다른 사람이 이 프로젝트를 찾는 데 도움이 됩니다

프로젝트를 지원해 주신 분들께 감사드립니다:

[@jameses-cyber](https://github.com/jameses-cyber), [@issaqua](https://github.com/issaqua), Dikson Choi, John, Peter

---

### 🛠️ 기여하기

버그 신고와 풀 리퀘스트 모두 환영합니다. [CONTRIBUTING.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/CONTRIBUTING.md)에 빌드, 테스트 루프, 변경이 통과해야 하는 검사가 정리되어 있고, [CODE_OF_CONDUCT.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/CODE_OF_CONDUCT.md)는 짧습니다. [ROADMAP.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/ROADMAP.md)는 앞으로 할 일을, [CHANGELOG.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/CHANGELOG.md)는 이미 나간 것을 기록합니다.

**소스에서 빌드하기:** `pnpm install`, `pnpm build:dev`, `pnpm gate:1` — 마지막 하나가 lint, 아키텍처 검사, 타입 검사, 빌드, 테스트, CSS lint를 한 번에 돌립니다. `tools/dev-instrument/`는 개발 전용 측정 도구입니다. Obsidian 런타임 없이 실제 `WikiEngine.ingestSource`를 디스크의 폴더에 대해 돌리고 작업 단위 토큰과 실제 소요 시간을 출력하며, CHANGELOG에 적힌 성능 수치가 여기서 나옵니다. 사용자용 CLI는 형제 저장소에 있습니다 — `npm i -g karpathywiki-cli`.

## 🔭 다른 프로젝트

- **[obsidian-llm-wiki-cli](https://github.com/green-dalii/obsidian-llm-wiki-cli)** — 렌더러가 없는 동일한 `WikiEngine`입니다: `npm i -g karpathywiki-cli`로 설치하고 `karpathywiki-cli ingest --sources <path> --wiki <path> --provider <id> --key <key>`로 실행합니다.
- **[pi-shift-router](https://github.com/green-dalii/pi-shift-router)** — [pi-coding-agent](https://github.com/earendil-works/pi)를 위한 작업 단위 라우터입니다. 작은 심판이 매 턴을 일상적인 일과 중요한 일로 나누고, 고른 등급이 모델, 도구, 폴백 체인을 정합니다. MIT. → [shiftrouter.greenerai.top](https://shiftrouter.greenerai.top/)
- **[dsh-shift-router](https://github.com/green-dalii/dsh-shift-router)** — [dsh-coding-agent](https://github.com/earendil-works/dsh) 런타임을 위한 같은 라우팅 설계입니다. MIT.
- **[dsh-plugin-dev-skill](https://github.com/green-dalii/dsh-plugin-dev-skill)** — DSH 쪽 Obsidian 플러그인 작업 흐름입니다. 작업 공간을 스캐폴드하고, Red→Green 루프를 돌리고, 이 저장소가 쓰는 것과 같은 품질 게이트를 실행해, 릴리스 준비가 끝난 `feat/*` 또는 `fix/*` 브랜치를 남깁니다.

---

## 📜 라이선스 및 크레딧

Apache License, Version 2.0 — [LICENSE](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/LICENSE), [NOTICE](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/NOTICE), [THIRD-PARTY-NOTICES.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/THIRD-PARTY-NOTICES.md)를 보세요.

**다음을 기반으로 만들었습니다:**

- 💡 [Andrej Karpathy의 LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f) — 원래 개념
- 🛠️ [Obsidian Plugin API](https://docs.obsidian.md/Plugins/Getting+started/Build+a+plugin)
- 🔌 [Vercel AI SDK v7](https://ai-sdk.dev/) (`@ai-sdk/openai`, `@ai-sdk/anthropic`, `@ai-sdk/openai-compatible`) — Obsidian `requestUrl`을 통해 사용
- 🧮 [Personalized PageRank (Haveliwala 2002)](https://www-cs.stanford.edu/~taherh/papers/topic-sensitive-pagerank-tkde.pdf)와 [Monte Carlo PPR (Fogaras 2005)](https://www.cs.cmu.edu/~dpelleg/download/pagerank.pdf) — 검색 알고리즘

**메인테이너:** [@green-dalii](https://github.com/green-dalii)(작성자) · [@DocTpoint](https://github.com/DocTpoint)(2026년 9월부터 공동 메인테이너)

[![Star History Chart](https://api.star-history.com/chart?repos=GD4AI/obsidian-llm-wiki&type=timeline&legend=bottom-right&sealed_token=Xa2Oeo4ZXfP48muFa_nEj7wrUaENRLnE0bXSZM7EKTUhHHlmnDFmmxSW80NS8-kXm4kDDMbdzkrZ0MtcqUcmAxB1a1FVVmIIimncTWL9Zg7Ms7j8gnjdCpd0-SyvSc5ubCtUB2zkqtn_V4alrEi7UbBpTlNTdHPva_Vuar5lx9d-ousGG-zhpUk3cGaw)](https://www.star-history.com/?repos=GD4AI%2Fobsidian-llm-wiki&type=timeline&legend=bottom-right)
