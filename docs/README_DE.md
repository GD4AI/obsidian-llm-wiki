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

[![Karpathy LLM Wiki Plugin-Banner — ein Netz aus verbundenen Wiki-Seiten, aufgebaut aus deinen Obsidian-Notizen](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/llm_wiki_banner.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/llm_wiki_banner.webp)

# 🧠 Karpathy LLM Wiki Plugin für Obsidian

Ein Obsidian-Plugin, das deine Notizen und Dokumente in eine vernetzte, abfragbare Wissensbasis verwandelt — die Idee des [Karpathy LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f), eingebaut in den Editor, in dem du ohnehin schreibst.

**Graph-Suche ohne Embeddings • Nativer PDF-, Bild- und Office-Ingest • 15+ LLM-Anbieter • 14 Sprachen • Lokal zuerst & Kein Backend**

[![Version](https://img.shields.io/github/v/release/GD4AI/obsidian-llm-wiki?style=flat-square)](https://github.com/GD4AI/obsidian-llm-wiki/releases/latest)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue?style=flat-square)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/LICENSE)
[![Obsidian](https://img.shields.io/badge/obsidian-1.11.4%2B-purple?style=flat-square)](https://community.obsidian.md/plugins/karpathywiki)
[![Languages](https://img.shields.io/badge/languages-14-informational?style=flat-square)](#-sprache)
[![Providers](https://img.shields.io/badge/providers-15%2B-cyan?style=flat-square)](#-modelle)
[![Downloads](https://img.shields.io/badge/dynamic/json?logo=obsidian&color=483699&label=downloads&query=%24%5Bkarpathywiki%5D.downloads&url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json&style=flat-square)](https://community.obsidian.md/plugins/karpathywiki)
[![Release Obsidian plugin](https://github.com/GD4AI/obsidian-llm-wiki/actions/workflows/release.yml/badge.svg)](https://github.com/GD4AI/obsidian-llm-wiki/actions/workflows/release.yml)

[English](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/README.md) | [简体中文](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_CN.md) | [繁體中文](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_ZH-Hant.md) | [日本語](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_JA.md) | [한국어](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_KO.md) | **Deutsch** | [Français](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_FR.md) | [Español](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_ES.md) | [Português](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_PT.md) | [Italiano](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_IT.md) | [Русский](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_RU.md) | [Nederlands](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_NL.md) | [Polski](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_PL.md) | [ไทย](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_TH.md)

[Offizielle Website](https://llmwiki.greenerai.top/) | [Obsidian-Marktplatz](https://community.obsidian.md/plugins/karpathywiki) | [Blog](https://llmwiki.greenerai.top/blog/) | [Diskussionen](https://github.com/GD4AI/obsidian-llm-wiki/discussions)

🤔 [Warum dieses Plugin?](#-warum-dieses-plugin) | 🚀 [Schnellstart](#-schnellstart) | ✨ [Funktionen](#-funktionen) | 🌐 [Ökosystem](#-ökosystem) | 🔍 [Wie die Suche funktioniert](#-wie-die-suche-funktioniert) | 🤖 [Modelle](#-modelle) | ❓ [FAQ](#-faq) | 🔒 [Privatsphäre](#-privatsphäre)

[![Ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/H7V1228WMD)

</div>

---

<p align="center">
  <a href="https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-01-before-after.webp">
    <img src="https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-01-before-after.webp" alt="Links die Notiz, rechts die daraus erzeugte Seite — Eigenschaften, Beschreibung und verwandte Konzepte" width="860" />
  </a>
  <br/>
  <em><b>Links:</b> deine unberührte Originalnotiz. <b>Rechts:</b> die daraus erzeugte, vernetzte Wiki-Seite — Eigenschaften, Aliase, Beschreibung und verwandte Konzepte.</em>
</p>

## 🤔 Warum dieses Plugin?

Du schreibst Notizen. Sie liegen in Ordnern. Um zu finden, was zusammengehört, musst du dich an Fäden erinnern, die dir vor Monaten entfallen sind.

Es gibt andere Open-Source-Umsetzungen von Karpathys LLM-Wiki-Idee — aber keine davon ist ein Obsidian-Plugin für einen Klick. Die meisten sind CLI-Tools, Claude-Code-Skills oder separate Desktop-Apps. Dieses Plugin läuft in Obsidian: Graph View, Ribbon und Befehlspalette inklusive.

### Drei Dinge, die wir bewusst gewählt haben

- 🪟 **Obsidian ist die Laufzeitumgebung.** Kein Terminal, keine separate App, kein Docker, kein Python. Aus den Community-Plugins installieren, auf Aufnehmen klicken — und das Wiki lebt ab der ersten Sekunde in deinem Vault. Obsidians nativer Graph View rendert deinen `[[wiki-link]]`-Graphen — eingebaut, ohne zusätzliche Bundle-Größe.
- 🧭 **Sauber und autark.** Keine Abhängigkeiten: kein Embedding-Modell, keine Vektor-Datenbank, kein pip-Paket. Ein einziges Plugin liest deine Notizen, spricht mit einem LLM und schreibt Seiten in deinen Vault.
- 🔌 **Jedes Modell, für das du ohnehin bezahlst.** Anthropic, Bedrock, OpenAI, ChatGPT Plan (Codex OAuth), Gemini, DeepSeek, Qwen, Grok, Kimi, GLM, MiniMax, Step, Hunyuan, MiMo, Gemma, Ollama, LM Studio, OpenRouter, Anthropic-kompatibel, eigener Endpunkt — mehr als fünfzehn Anbieter, und keiner davon braucht einen Embedding-Endpunkt.

### Deine ursprünglichen Notizen bleiben unangetastet

Das Plugin behandelt deine vorhandenen Ordner als strikt **schreibgeschützt**. Alles, was es erzeugt, liegt in einem eigenen `wiki/`-Ordner — leicht zu prüfen, mit Dataview abzufragen oder in `git diff` sauber abzugrenzen:

```text
your-vault/
├── notes/                       # 🔒 Strikt schreibgeschützt — nie verändert oder neu geschrieben
│   ├── machine-learning.md
│   └── attention-paper.pdf
└── wiki/                        # ✨ Vom Plugin erzeugt und gepflegt
    ├── index.md                 # Automatisch gepflegtes Verzeichnis der Seiten und Aliase
    ├── sources/                 # Quellenzusammenfassungen + belegte Wortlaute
    ├── entities/                # Personen, Organisationen, Produkte, Ereignisse
    └── concepts/                # Theorien, Methoden & Begriffe, verknüpft über [[wiki-links]]
```

### Für wen es gedacht ist

- **Du willst in fünf Minuten eingerichtet sein.** Aus den Community-Plugins installieren → Anbieter wählen → eine Notiz aufnehmen. Wiki-Seiten stehen in Sekunden in `wiki/`, ohne CLI, ohne Python und ohne Vektor-Datenbank, die du vorher aufbauen musst.
- **Du willst Antworten aus deinen eigenen Notizen**, und jede Antwort nennt die Seiten, aus denen sie stammt. Ollama oder LM Studio halten den ganzen Aufruf auf deinem Rechner.
- **Du schreibst oder liest in einer von 14 Sprachen.** Oberfläche und Wiki-Ausgabe sind unabhängig: ein chinesisches Wiki hinter einer englischen Oberfläche ist eine unterstützte Kombination.
- **Du willst dein Wiki mit einem Klick gepflegt.** Die Lint-Prüfung und die Intelligente Gesamtbehebung halten Duplikate, tote Links und verwaiste Seiten in Ordnung — ohne dass du jede Seite von Hand pflegst.

*Nicht dafür gedacht*, wenn du einen allgemeinen ChatGPT-Ersatz willst, RAG über fremde Korpora wie Confluence oder arXiv brauchst oder einen gehosteten Dienst mit Team-Zusammenarbeit suchst. Antworten kommen aus deinem Vault, der Ingest deckt ihn plus einzelne Dateien ab, und es gibt kein Backend, das du teilen könntest.

<details>
<summary>📊 <strong>Wie wir uns mit CLI- und Desktop-Umsetzungen von LLM Wiki vergleichen</strong></summary>
<br/>

| | Karpathy LLM Wiki (dieses Plugin) | nashsu / llm_wiki | SamurAIGPT / llm-wiki-agent | atomicstrata / llm-wiki-compiler |
| --- | --- | --- | --- | --- |
| **Auslieferung** | ✅ Obsidian-Plugin, ein Klick | 🟡 Tauri-Desktop-App | 🟡 Skill für Claude Code / Codex / OpenCode / Gemini CLI | 🟡 TypeScript-CLI-Pipeline |
| **Abhängigkeiten** | ✅ Keine — nur das Plugin | 🟡 Python-Laufzeit + sqlite | 🟡 Claude-Code-/Codex-/OpenCode-Laufzeit | ❌ Embedding-Modell + Vektor-DB (laut deren Doku) |
| **i18n (UI + Wiki-Ausgabe)** | ✅ 14 Sprachen | 🟡 EN / 中文 | ❌ Nur EN | ❌ Nur EN |
| **LLM-Anbieter** | ✅ 15+ (Anthropic, OpenAI, Bedrock, Gemini, DeepSeek, Qwen, Grok, Kimi, GLM, MiniMax, Step, Hunyuan, MiMo, Gemma, Codex OAuth, Ollama, LM Studio, OpenRouter, Anthropic-kompatibel, …) | 🟡 OpenAI-kompatibel | 🟡 Abo über Claude Code / Codex | 🟡 OpenAI-kompatibel |
| **Suche und Abfrage-Pipeline** | ✅ PPR + Monte Carlo über den `[[wiki-link]]`-Graphen | 🟡 2-Hop-Decay (4-Signal-Heuristik) | 🟡 Louvain-Community-Erkennung | 🟡 BM25 + semantisch über Chunks |
| **Graph-Visualisierung** | ✅ Obsidians nativer Graph View (eingebaut, keine zusätzliche Bundle-Größe) | 🟡 Eigenes sigma.js + graphology in der Desktop-App | 🟡 vis.js graph.html (separate Datei) | ❌ Browser-Viewer ohne Schreibzugriff |
| **Ingest-Formate** | ✅ Markdown + PDF + Bilder + Office (DOCX/PPTX/XLSX) — ein Schalter wechselt zwischen nativem PDF (Anthropic / OpenAI / Bedrock / Gemini) und dem eingebauten MinerU-Backend für mehrere Formate | 🟡 Markdown + PDF | 🟡 Nur Markdown und Codedateien | 🟡 Nur Markdown |

</details>

---

## 🚀 Schnellstart

**Voraussetzungen:** Obsidian 1.11.4 oder neuer, Desktop oder Mobil. Sonst nichts — kein Node, kein Python, kein Container. Dein eigener API-Schlüssel oder ein lokales Modell ganz ohne Schlüssel. Anmeldeinformationen liegen in Obsidian SecretStorage; deshalb ist 1.11.4 die Untergrenze.

1. **Installieren.** Obsidian → Einstellungen → Community-Plugins → Durchsuchen → „Karpathy LLM Wiki“ suchen → Installieren → Aktivieren. Oder öffne die [Community-Plugin-Seite](https://community.obsidian.md/plugins/karpathywiki) und klicke auf **Zu Obsidian hinzufügen**.

   [![Karpathy LLM Wiki ist in Obsidians Liste der Community-Plugins installiert und aktiviert](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-02-install.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-02-install.webp)

2. **Anbieter einrichten.** Einstellungen → Karpathy LLM Wiki → Anbieter wählen (OpenAI, Anthropic, Ollama, ChatGPT Plan (Codex OAuth) und weitere) → API-Schlüssel eintragen (bei lokalen Anbietern nicht nötig) → **Verbindung testen** → **Einstellungen speichern**. Bei ungespeicherten Änderungen zeigt die Schaltfläche **Einstellungen speichern** einen Warnpunkt.

3. **Eine Notiz aufnehmen.** Zwei Wege:
   - ⌨️ **Tastatur:** `Cmd+P` / `Ctrl+P` → „Einzelne Quelle aufnehmen“ → eine beliebige Markdown- oder PDF-Datei wählen.
   - 🖱️ **Ribbon-Symbol:** Klicke auf das Sticker-Symbol im linken Ribbon, um die geöffnete Notiz sofort aufzunehmen — ohne Menüsuche.

   Deine ersten Wiki-Seiten erscheinen in Sekunden in `wiki/sources/`, `wiki/entities/` und `wiki/concepts/`.

4. **Dein Wiki abfragen.** Zwei Wege:
   - ⌨️ **Tastatur:** `Cmd+P` / `Ctrl+P` → „Wiki anfragen“.
   - 🖱️ **Ribbon-Symbol:** Klicke auf das Sprechblasen-Symbol im linken Ribbon.

   Rechts öffnet sich eine Seitenleiste im Copilot-Stil, in der du mit deinem Wiki chatten kannst. Antworten tragen `[[wiki-links]]` zurück in deinen Wissensgraphen.

   [![Eine Antwort von Query Wiki in der rechts angedockten Seitenleiste; jede Aussage ist auf die Wiki-Seite verlinkt, aus der sie stammt](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-07-query-citations.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-07-query-citations.webp)

Das war es. **Aufnehmen** und **Wiki anfragen** liegen beide im linken Ribbon und sind jederzeit mit einem Klick erreichbar. (`Cmd` auf macOS, `Ctrl` unter Windows und Linux.)

### Kernbefehle

| Befehl | Was er tut |
| --- | --- |
| 📥 **Einzelne Quelle aufnehmen** | `Cmd+P` / `Ctrl+P` → „Einzelne Quelle aufnehmen“ — wähle eine Markdown- oder PDF-Datei, und du bekommst Entitäts-, Konzept- und Wiki-Seiten. Ebenfalls: 🖱️ Sticker-Symbol im Ribbon, wirkt auf die aktive Notiz. |
| 📂 **Aus Ordner aufnehmen** | `Cmd+P` / `Ctrl+P` → „Aus Ordner aufnehmen“ — jede Notiz eines Ordners stapelweise aufnehmen; bereits aufgenommene Dateien werden übersprungen. |
| 📑 **Mehrere Dateien aufnehmen** | `Cmd+P` / `Ctrl+P` → „Mehrere Dateien aufnehmen“ — eine Teilmenge über einen zweigeteilten Dateibaum wählen (mit Live-Warteschlange und Abbruch pro Datei). |
| 🔄 **Wiki aus allen Quellen neu aufbauen** | `Cmd+P` / `Ctrl+P` → „Wiki aus allen Quellen neu aufbauen“ — liest jede Quelle mit dem aktuellen Modell neu ein: baut Ein-Quellen-Seiten neu auf, führt gemeinsam genutzte Seiten zusammen und überspringt `reviewed: true`-Seiten. |
| ♻️ **Geänderte Notizen scannen und erneut aufnehmen** | `Cmd+P` / `Ctrl+P` → „Geänderte Notizen scannen und erneut aufnehmen“ — erkennt geänderte Quellen ohne LLM-Aufruf und liest sie über die reguläre Stapelwarteschlange neu ein. |
| 🕒 **Zeitfenster-Steuerung (UTC)** | `Cmd+P` / `Ctrl+P` → „Ordner für erlaubte Zeiten einreihen“ / „Geplante Warteschlange jetzt ausführen“ — verschiebt automatische Einleseläufe und optionales Lint in erlaubte UTC-Zeitfenster. |
| 🔍 **Wiki anfragen** | `Cmd+P` / `Ctrl+P` → „Wiki anfragen“ — chatte mit deinem Wiki in einer rechts angedockten Seitenleiste; Antworten tragen `[[wiki-links]]`. Ebenfalls: 🖱️ Sprechblasen-Symbol im Ribbon. |
| 🛠️ **Wiki prüfen** | `Cmd+P` / `Ctrl+P` → „Wiki prüfen“ — vollständige Lint-Prüfung: Duplikate, tote Links, leere Seiten, verwaiste Seiten, fehlende Aliase, Widersprüche sowie Seiten, die hinter ihrer neuesten Quellversion zurückliegen. |
| ⚡ **Intelligente Gesamtbehebung** | im Lint-Modal — fragt zuerst nach und führt dann die Reparatur in der Reihenfolge der Ursachen mit Bericht pro Phase aus. |
| 📋 **Index neu generieren** | `Cmd+P` / `Ctrl+P` → „Index neu generieren“ — baut `wiki/index.md` mit den aktuellen Seiten und Aliasen neu auf. |
| 🕸️ **Konfigurierten LLM-Wiki-Graphen rendern** | `Cmd+P` / `Ctrl+P` → „Konfigurierten LLM-Wiki-Graphen rendern“ — öffnet Obsidians eigenen Graphen, gefiltert auf deinen Wiki-Ordner, mit einer Farbgruppe je konfiguriertem Tag und empfohlenen `Forces`-Standardwerten. Ebenfalls: 🖱️ aufgeschlagenes Buch im Ribbon. |
| ⏹ **Abbrechen** | `Cmd+P` / `Ctrl+P` → „Aktuelle Aufnahme abbrechen“ oder Klick auf die Statusleiste — bricht an der nächsten Stapelgrenze sauber ab. |
| 📊 **Betriebsverlauf** | `Cmd+P` / `Ctrl+P` → „Ingestionsverlauf anzeigen“ — durchsuchbare Oberfläche für vergangene Ingests, Lint-Berichte und Wartungsläufe. |

[![Alle Befehle von Karpathy LLM Wiki stehen in Obsidians Befehlspalette unter einem gemeinsamen Präfix](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-03-commands.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-03-commands.webp)

| Vorher | Nachher |
| --- | --- |
| `notes/machine-learning.md` (eine flache Datei) | `wiki/concepts/supervised-learning.md` mit `[[bidirectional links]]`, Aliasen, Quellenangabe und einem Eintrag in `wiki/index.md` |

📖 Schritt-für-Schritt-Anleitungen in [GitHub Discussions → Guides](https://github.com/GD4AI/obsidian-llm-wiki/discussions/categories/guides). Hat es dir geholfen? [Gib dem Repo einen Stern](https://github.com/GD4AI/obsidian-llm-wiki), um Releases zu verfolgen.

---

## ✨ Funktionen

### 📚 Wissensqualität

- 🔍 **Extraktion von Entitäten und Konzepten** — das LLM zieht Entitäten (Personen, Organisationen, Produkte, Ereignisse) und Konzepte (Theorien, Methoden, Begriffe) in eigenständige Seiten. Die Granularität ist einstellbar (Minimal → Fein, dazu Benutzerdefiniert), sodass du Kosten gegen Tiefe abwägst.
- 🏷️ **Aliase sind Pflicht** — jede Seite kommt mit mindestens einem Alias (Übersetzung, Kürzel, Variante), damit die sprachübergreifende Duplikaterkennung greift.
- 🔄 **Duplikaterkennung in zwei Stufen** — Stufe 1 (direkte Namensübereinstimmung: sprachübergreifend, Kürzel, sehr ähnliche Titel) wird immer geprüft; Stufe 2 (gemeinsame Links, mittlere Ähnlichkeit) füllt das restliche Token-Budget. Seiten mit demselben Titel oder Alias werden zusätzlich mit dem sprachübergreifenden Signal verglichen.
- 🧩 **Zusammenführen und Widersprüche** — Duplikate werden zusammengeführt und behalten ihre Aliase; Fusionsketten werden bis zur endgültigen Seite aufgelöst, und ein Kandidat mit widersprüchlicher Richtung wird übersprungen statt geraten. Widersprüche werden mit Quellenangabe markiert; Seiten mit `reviewed: true` sind vor dem Überschreiben geschützt.
- 🎨 **Ein Tag-Vokabular, das dir gehört** — welche Tags eine Seite tragen darf, kommt aus den verschachtelten Tags deiner Notizen, aus den Tags, die schon auf Wiki-Seiten stehen, und aus der Liste *Benutzerdefiniert (eigene)* unter Einstellungen → Wiki-Konfiguration → Tag-Vokabular-Konfiguration. Prompt, Schreibprüfung, Lint und Retag lesen dieselbe Liste; was dem Modell angeboten wird, steht danach auch in der Datei. Ein Wert außerhalb der Liste wird verworfen und nie geschrieben. Kleine Modelle driften trotzdem (etwa ein Lauf von zehn liefert die eigene Taxonomie des Modells) — die Schreibprüfung fängt es ab, und Lint meldet die Seite. Design-Anker: [Issue #328](https://github.com/GD4AI/obsidian-llm-wiki/issues/328).
- 🧭 **Eigene kanonische Notizen respektieren** — über `canonicalEntityFolders` (standardmäßig leer) schreibt das Plugin einen Weiterleitungs-Stub statt einer Duplikatseite, sobald ein extrahierter Name oder Alias bereits einer eigenen Notiz gehört.
- 🖼️ **Begrenzte `## Figures`-Abschnitte** — enthält eine Quellnotiz analysierte lokale Bilder, erhalten Entitäts- und Konzeptseiten deterministisch einen eingegrenzten `## Figures`-Abschnitt (max. 2 pro Eintrag / 3 pro Seite, `reviewed: true` geschützt).

[![Eine erzeugte Konzeptseite: das Vokabular-Tag, mit dem sie geschrieben wurde, ihre Aliase AF und AFib, ihre Definition und die verwandten Seiten](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-04-entity-page.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-04-entity-page.webp)

### 📄 Dokument-, PDF- und Bild-Ingest

Sechs Wege, pro Ingest umschaltbar:

| Weg | Formate | Wie er funktioniert |
| --- | --- | --- |
| **1. 🧾 Eingebautes MinerU-Backend** | PDF, Bilder (PNG/JPG/WebP/GIF/BMP), Office (DOC/DOCX/PPT/PPTX/XLS/XLSX) | Einstellungen → Wiki-Konfiguration → Markdown-Konvertierungs-Backend → **MinerU-Online-API**. Getrieben vom [Precise-Parser von MinerU](https://mineru.net/apiManage/docs). Ideal für gescannte Arbeiten und Office-Dateien, bei denen das Layout zählt. |
| **2. ☁️ Cloud-Anbieter mit nativem PDF** | PDF | Anthropic, OpenAI, Google Gemini und AWS Bedrock (Anthropic- und OpenAI-Variante) lesen PDFs von Haus aus als Datei-Parts. Mehr als die Wahl des Anbieters ist nicht nötig. |
| **3. 🖥️ Lokales PDF auf Apple Silicon** | PDF | [oMLX](https://github.com/jundot/omlx) bringt Microsoft Markitdown mit und wandelt das PDF serverseitig um, sodass das Modell Text liest. Für gescannte PDFs muss in oMLX eine OCR-Engine gewählt werden ([Unlimited-OCR-2](https://huggingface.co/baidu/Unlimited-OCR-2) ist eine abgestimmte Wahl; PaddleOCR-VL wird akzeptiert, gibt aber Layout-Token aus). Richte das Plugin auf oMLX als benutzerdefinierten OpenAI-kompatiblen Anbieter aus und schalte **PDF-Unterstützung erzwingen** ein. Das PDF verlässt deinen Rechner nie. |
| **4. 🛠️ Fremder Extraktor (MinerU-Weboberfläche)** | PDF, Office, Bilder | Nimm den [MinerU-Extractor als Onlinedienst](https://mineru.net/OpenSourceTools/Extractor), wenn du eine schnelle Oberfläche willst und kein API-Token einrichten möchtest. Lege die heruntergeladene `.md` in deinem Vault ab und nimm sie als gewöhnliche Markdown-Notiz auf. |
| **5. 🔌 PDF-Unterstützung erzwingen** | PDF | Für jeden anderen OpenAI- oder Anthropic-kompatiblen Endpunkt, der Datei-Parts annimmt (Einstellungen → LLM-Konfiguration → LLM-erweiterte Parameter). Ein Fehlschlag erscheint als lokalisierter Hinweis. |
| **6. 🖼️ Eingebettete Markdown-Bilder** | lokale `![[image.png]]` und `![alt](image.png)` in `.md` | Schalte **Eingebettete Bilder bei der Markdown-Aufnahme analysieren** in den erweiterten Einstellungen ein. Jedes lokale Bild wird zusammen mit seinen nächsten Markdown-Absätzen analysiert. |

<details>
<summary>🔧 <strong>Infrastruktur, begrenzter Cache, Token-Limits und Vorbehalte bei Office-Formaten</strong></summary>
<br/>

- **MinerU-Grenzen und Token-Lebenszyklus** — das Token liegt in SecretStorage und läuft nach etwa 90 Tagen ab (ein 401-Hinweis nennt die Seite zum Erneuern). Die Grenzen liegen bei 200 MB / 200 Seiten pro PDF und 256 MB / 10.000 Dateien pro Archiv.
- **Bilder aus MinerU-Archiven** — aus MinerU-Archiven extrahierte Bilder werden in inhaltsgehashten Vault-Ordnern gespeichert (bis 5 MB pro Bild, 50 MB gesamt, maximal 50 Dateien), in der konvertierten Notiz verlinkt und bei verworfener oder fehlgeschlagener Speicherung im Aufnahmebericht aufgeführt.
- **Grenzen für eingebettete Bilder und Prüfspur** — Bilder werden in Paketen zu 20 MiB visueller Evidenz gesendet, gedeckelt bei 10 MiB pro Bild; entfernte URLs werden nie heruntergeladen. Optional kannst du **Visuelle Evidenz eingebetteter Bilder auf Quellseite speichern** einschalten; das hängt einen einklappbaren Prüfabschnitt an die erzeugte Quellseite.
- **🗄️ Begrenzter Cache** — `.obsidian/plugins/karpathywiki/pdf-cache/` hält konvertiertes Markdown, indexiert nach Inhalts-Hash + Modell + Konverter-Version; Grenzen bei 100 MB gesamt, 1.000 Einträgen und 10 MB pro Eintrag, mit LRU-Verdrängung nach Änderungszeit.
- **📝 Optionaler Sidecar im Vault** — Einstellungen → Wiki-Konfiguration → Wiki-Ordner → **Konvertiertes Markdown in Vault schreiben** legt `<basename>.pdf.md` neben das Quell-PDF (standardmäßig aus — nur der Cache ist der Standard).
- **🛡️ Prompt für wortgetreue Transkription** — Konvertierung im OCR-Stil mit den Anti-Halluzinations-Markern `[illegible]` und `[figure: ...]`; ein Markdown-Fence, den kleine lokale Modelle um die Ausgabe legen, wird vor dem Schreiben in den Cache entfernt.
- **🔁 Wortgetreue Zitate auf der Quellseite** — jede erzeugte Seite `sources/<slug>.md` trägt einen Abschnitt *Erwähnungen in der Quelle*, gebaut aus denselben wortgetreuen Zitaten, die die Extraktion pro Entität und Konzept festgehalten hat. So trägt das zugrunde liegende Dokument eine belegte Spur zurück in seinen Quelltext.
- **Vorbehalt zu Office-Formaten** — Obsidian rendert `.docx`, `.xlsx` und `.pptx` nicht selbst ([file-formats](https://obsidian.md/help/file-formats)). Der praktische Weg für Office-Dateien ist deshalb: MinerU konvertiert nach `.md`, das Plugin nimmt diese `.md` in Wiki-Seiten auf, und die ursprüngliche Office-Datei bleibt als Referenz liegen. Für eine Vorschau direkt in Obsidian brauchst du ein Community-Plugin wie Pandoc Plugin, Docxer, Md Importer oder Office Reader.

</details>

📖 Vollständige Einrichtungsanleitungen für alle Wege (Cloud-Anbieter, oMLX-Hardwarestufen, MinerU-Installation, Offline-EPUB-Konvertierung via Pandoc/Calibre, Cache-Pflege) → **[docs/PDF-OCR-GUIDE.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/PDF-OCR-GUIDE.md)**

### 💬 Abfrage und Wartung

**Suche und Antworten**

- 🧭 **PPR-Kaskade in fünf Stufen** — Personalized PageRank über `[[wiki-link]]` liefert Kontext über mehrere Hopps im Graphen (siehe [Wie die Suche funktioniert](#-wie-die-suche-funktioniert)).
- 🔤 **Lexikalische Bewertung, die den Fließtext mitnimmt** — der Schnellpfad bewertet Titel, Aliase, Zusammenfassung und Fließtext mit BM25F, sodass der längste Text einer Seite den Scorer erreicht. Häufige Wörter, die im ganzen Fließtext vorkommen, werden abgewertet; Treffer in Titel, Alias und Zusammenfassung bleiben unverändert. Das ist die größte Recall-Verbesserung, die dieses Projekt bisher gebracht hat.
- 🧩 **Verwandte Seiten & Dual-Bucket-Limit** — eine Hub-Seite zieht nicht mehr jede andere Seite zu sich. Verwandte Listen werden bei jedem Schreiben über `RELATED_BUDGET` zweistufig begrenzt (`noteGrounded` + `crossSource`, z. B. `standard: 5 + 3 = 8`) inklusive Geschwister-Limits je Stufe (`3 / 3 / 2 / 1`).
- 📏 **Adaptives Antwortbudget & dynamische Bilder** — der Automatikmodus nutzt standardmäßig `64K` Tokens für Cloud-Anbieter und `8K` für lokale Laufzeiten (begrenzt durch das Kontextfenster des Modells; explizite Werte und `0` für unbegrenzt haben weiterhin Vorrang). Multimodale Query-Wiki-Modelle hängen relevante Tresor-Abbildungen dynamisch im Budget an und kalibrieren anhand des realen Token-Verbrauchs. Abfragebilder werden verkleinert, einmal pro Runde abgerufen, und das erste Bild, das du ausdrücklich anforderst, bleibt vollständig erhalten.
- 🔖 **Zitate im akademischen Stil** — jede Aussage belegt die Wiki-Seiten, aus denen sie stammt; ein Zitat, dessen Ziel nicht aufgelöst werden kann, wird als unbestätigt statt als toter Link angezeigt. Das Eingabefeld wächst mit dem Inhalt, und mit *Verlauf löschen* leert sich die Aufzeichnung.
- 🪟 **Rechts angedockte Seitenleiste** — Query Wiki öffnet sich rechts im Copilot-Stil statt in einem zentrierten Modal. Der Status jeder Runde wird mit feinen Teilstrichen angezeigt, und die schwebende Fragenliste lässt sich über die Tastatur öffnen.
- 🔁 **Nach einem Fehler erneut versuchen, klarere Ergebnisse** — eine fehlgeschlagene Abfrage-Runde zeigt die Schaltfläche **Erneut versuchen**, und „Erneut versuchen“ behält deinen bearbeiteten Entwurf. Ergebnisse kennzeichnen Seiten, die das Budget weggelassen hat, angehängte Bilder und ob eine Vision-Anfrage auf Text zurückgefallen ist.
- 🕸️ **Graph-Ansicht mit Tag-Farben** — ein Befehl öffnet Obsidians eigenen Graphen, gefiltert auf deinen Wiki-Ordner, mit einer Farbgruppe je konfiguriertem Tag und empfohlenen `Forces` (`0.5 / 20 / 0.75 / 500`), sofern alle vier Regler noch auf den Werkswerten stehen. Jeder Tag bekommt einen eigenen Farbton, damit die Legende auch jenseits von zehn Tags lesbar bleibt, und manuelle Farben oder Kräfte werden nicht überschrieben. `index.md` und `log.md` bleiben außen vor, weil die Knotengröße die Linkzahl ist: ein Index, der auf jede Seite zeigt, macht den Graphen zu einem Stern, an dem nichts zu sehen ist.

**Wartung und Reparatur**

- 🔍 **Lint-Prüfung** — ein einziger Befehl findet Duplikate, tote Links, leere Seiten, verwaiste Seiten, fehlende Aliase und Widersprüche. Er listet außerdem Hub-Seiten, deren Umgebung sich verfestigt hat: eine Hub-Seite, die für Verbindungen einsteht, die der Inhalt nicht mehr herstellen kann.
- 🕰️ **Seiten hinter ihrer neuesten Quelle** — Entitäts- und Konzeptseiten erfassen für jede Quelle eine Version. Wiki-Lint listet Seiten, die ein erneuter Ingest nicht erreicht hat (zum Beispiel eine Seite, deren Schreiben durch die Länge abgeschnitten wurde), unter „Seiten aus einer älteren Fassung einer Quelle“ auf; Seiten mit `reviewed: true` sind eingeschlossen. Nachdem du eine Seite geprüft hast, lösche den passenden `source_revisions:`-Eintrag.
- ⚡ **Intelligente Gesamtbehebung** — fragt zuerst nach und führt dann die Reparatur in der Reihenfolge der Ursachen aus: Aliase füllen → Duplikate zusammenführen → tote Links reparieren → verwaiste Seiten verlinken → leere Seiten erweitern, mit Bericht pro Phase.
- 🧷 **Duplikate zusammenführen fragt zuerst nach** — der Dialog zeigt bis zu 10 Duplikatpaare als Vorschau und sagt, wenn die Liste unvollständig ist.
- 📊 **Betriebsverlauf** — durchsuchbare, filterbare Oberfläche für vergangene Ingests, Lint-Berichte und Wartungsläufe.
- 🔄 **Wiki aus allen Quellen neu aufbauen** — liest jede Quelle mit dem aktuellen Modell und den aktuellen Einstellungen neu ein, baut Ein-Quellen-Seiten neu auf, führt geteilte Seiten zusammen und lässt `reviewed: true`-Seiten unberührt (mit Token- und Seitenzählung vor dem Lauf).
- ♻️ **Aktualisierte Notizen scannen und neu einlesen** — erkennt geänderte Quellen ohne LLM-Aufruf beim Scan; anschließend wählst du die Notizen zum erneuten Einlesen aus einer Checkliste, und sie laufen wieder durch Stapelwarteschlange, Fortschrittsbalken und Berichtsdialog.
- 🕒 **UTC-Zeitfenster-Planung** — optionale Dropdown-Zeitfenster (nur sichtbar bei aktivierter Überwachung oder periodischem Lint) mit Mitternachts-Erkennung und Tageslimit. Nicht vorübergehende Fehler zählen auf das Tageslimit ein, und eine Datei wird nach 3 solchen Fehlern entfernt. Das Abbrechen einer laufenden geplanten Warteschlange pausiert den Rest; öffne die Warteschlange in der Statusleiste und wähle **Jetzt ausführen**, um fortzusetzen.
- 🗂️ **Warteschlange auf einen Blick** — wenn geplante Dateien warten, klicke auf die Statusleiste, um die Warteschlange zu öffnen, die eingereihten Dateien, das nächste erlaubte Fenster und das Tagesbudget zu sehen und die Warteschlange auszuführen oder zu leeren.

[![Der Lint-Bericht des Wikis: die Statuszeile, die gefundenen toten Links und die Schaltfläche Intelligente Gesamtbehebung, die sie in einem Durchlauf repariert](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-08-lint-report.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-08-lint-report.webp)

<details>
<summary>⚙️ <strong>Vorprüfungen, die laufen, bevor ein Aufruf bezahlt wird, und Einstellungen, die einen Lauf prägen</strong></summary>
<br/>

**Vorprüfungen vor dem Aufruf und Ausweichsteuerungen**

- 🛡️ **Vorprüfung vor dem Ingest** — leere Notizen, reine Whitespace-Notizen und Notizen mit nichts als Frontmatter werden abgelehnt, bevor ein LLM-Aufruf passiert; die Dedup über den Inhalts-Hash erkennt identische Dateien auf verschiedenen Pfaden.
- 🚦 **Vorprüfung für Ingest-Kandidaten** — optional (`skipMentionOnlyCandidates`, standardmäßig aus). Ein Kandidat, der nur in einer Klammer, in einer Aufzählung oder in einem kurzen Listenpunkt vorkommt, fliegt raus, bevor er eine Generierung und einen Dedup-Aufruf kostet. Das gilt nur für Sprachen mit gemessenem Profil; eine Sprache ohne Profil wird nie stillschweigend gefiltert, und sprachübergreifende Notizen werden gar nicht gefiltert.
- 🚧 **Defekte Links bleiben stehen** — Einstellungen → Erweiterte Einstellungen anzeigen → **Stub-Seiten für nicht auflösbare Links anlegen** (standardmäßig an). Schaltest du es aus, bleibt ein toter Link in jedem Lint-Bericht sichtbar, bis eine echte Quelle ihn definiert, statt zu einer leeren Platzhalterseite zu werden.
- 🔁 **Umschalter für den alten Such-Scorer** — Einstellungen → Erweiterte Einstellungen anzeigen → **Älterer Such-Scorer** nutzt die frühere handabgestimmte lineare Rangfolge statt des BM25F-Scorers.

**Acht Einstellungen, die einen Lauf prägen**

Das meiste entscheidet das Plugin für dich. Diese acht Einstellungen ändern das, und jede ist die Antwort auf einen Fehler, den jemand erlebt hat:

| Einstellung | Wo | Was sie ändert |
| --- | --- | --- |
| **Streaming für Ingest-Anfragen** | Erweiterte Einstellungen anzeigen | `auto` streamt auf Mobilgeräten; `always` und `never` erzwingen die Wahl. Streaming hält einen langen Ingest unter der Leerlaufgrenze eines Anbieters. |
| **Denkstufe** | LLM-erweiterte Parameter | `default` / `low` / `medium` / `high`. Das AI SDK übersetzt die Stufe je Anbieter, deshalb ist kein handgeschriebenes Anbieterfeld im Spiel. |
| **Max. Ausgabe-Token pro Aufruf** | LLM-erweiterte Parameter | Wirkt in beide Richtungen: erhöhen, wenn ein Reasoning-Modell das Budget vor dem Schreiben verbraucht; senken, um Kosten zu deckeln. Leer überlässt dem Modell seine eigene Obergrenze. |
| **Kontextfenster des Modells** | LLM-erweiterte Parameter | Die Obergrenze kann das Fenster nicht mehr überschreiten, sodass ein kleines lokales Modell nie eine Zahl bekommt, die es nicht annehmen kann. |
| **LLM-Parallelität** | LLM-Konfiguration | 1–20 gleichzeitige Aufrufe. Höher bringt einen großen Ingest früher zu Ende; niedriger hält ein lokales Modell in seinem Speicher. |
| **Extraktionsschwerpunkt und Inhaltsanforderungen** | Erweiterte Einstellungen | Freitext, der in `schema/config.md` geschrieben wird. Beides bestimmt, was das Modell extrahiert, ohne dass du das Schema von Hand bearbeitest. |
| **Ausgabemodus und Reasoning je Schritt** | LLM-erweiterte Parameter | Überschreibt Textmodus oder Denkstufe für einen Schritt (Extraktion, Zusammenführen, Abfrage), ohne die anderen zu ändern. |
| **Ausgeschlossene Dateien** | Obsidians eigene Liste | Ordner-Ingest, Dateiwächter und der automatische Pfad halten sich an die Ausschlüsse, die du in Obsidian setzt. |

</details>

### 🦙 Lokal zuerst

- 🖥️ **Ollama, LM Studio, OpenRouter, eigener Endpunkt** — sofort einsatzbereit. Lokale Modelle eignen sich gut für die Abfrage (mit kleinerem Kontextfenster); der Ingest eines Vaults mit 2.000 Seiten braucht in der Regel ein Cloud-Modell mit langem Kontext.
- 📄 **Der PDF-OCR-Weg ist auf Apple Silicon vollständig lokal** — siehe [Dokument-, PDF- und Bild-Ingest](#-dokument--pdf--und-bild-ingest) oben.
- 🔐 **ChatGPT Plan (Codex OAuth)** — Desktop-Loopback oder Gerätecode auf Mobilgeräten; Anmeldeinformationen liegen nur in Obsidian SecretStorage.

### 🌐 Sprache

- 🌍 **14 Sprachen für die Oberfläche** — English, 简体中文, 繁體中文, 日本語, 한국어, Deutsch, Français, Español, Português, Italiano, Русский, Nederlands, Polski, ไทย. Oberflächensprache und Ausgabesprache des Wikis sind unabhängig — dein Wiki kann auf Chinesisch laufen, während die Oberfläche Englisch ist.
- 📚 **14 Ausgabesprachen für das Wiki** — dieselbe Auswahl; einzustellen unter Einstellungen → Wiki-Konfiguration, dazu die Option *Benutzerdefinierte Eingabe...* für Ad-hoc-Prompts.
- **Alle Oberflächentexte je Sprache übersetzt** — jede Bezeichnung, jedes Modal, jeder Hinweis. Weitere Sprachen kommen aus der Community (Muster: PR #159).

[![Oberflächensprache und Wiki-Ausgabesprache sind zwei getrennte Einstellungen; ein chinesisches Wiki kann hinter einer englischen Oberfläche laufen](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-06-language-settings.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-06-language-settings.webp)

### 📝 Frontmatter-Schlüssel, die das Plugin liest

Diese Schlüssel in deinen eigenen Notizen ändern, was die Aufnahme tut. Alle sind optional, und eine Notiz ohne sie verhält sich genau wie bisher.

| Schlüssel | Form | Was das Plugin damit tut |
| --- | --- | --- |
| `aliases` | Liste | Weitere Titel, auf die die Notiz hört. Sie werden auf die `sources/`-Seite der Notiz übernommen und mitgezählt, wenn entschieden wird, ob das Thema der Notiz schon eine Seite hat. |
| `tags` | Liste | Wird als `domains:` auf die Seite geschrieben, die für das Thema der Notiz selbst entsteht. |
| `language` | Zeichenkette | Die Sprache der Notiz. Weicht sie von deiner Wiki-Ausgabesprache ab, überspringt das Plugin die Prüfung, die Namen verwirft, die ein Text nur erwähnt — diese Namen sind Übersetzungen. |
| `sourceLemma` | `false` | Verhindert die Seite, die die Aufnahme sonst für den Dateinamen der Notiz anlegen würde. |

**Warum es `sourceLemma: false` gibt.** Die Aufnahme legt eine Seite für das Thema einer Notiz an, weil die Extraktion festhält, was ein Text erwähnt, und nicht, worum es in ihm geht. Bei `Klotho.md` ist das richtig, bei `2026-06-01 Besprechung.md` oder einem geklippten Artikel falsch: Der Dateiname benennt einen Behälter, niemand wird je dorthin verlinken, und die Seite hast du nicht angefordert. Schreibe den Schlüssel in solche Notizen. Jede Notiz ohne ihn bleibt unverändert.

---

## 🌐 Ökosystem

Das Plugin fügt sich in den Rest deines Obsidian-Stacks — jedes Werkzeug unten hängt sich ohne Codeänderung in den `[[wiki-link]]`-Graphen.

- 📄 **[MinerU-Backend für mehrere Formate](https://mineru.net/apiManage/docs)** — was früher ein separater CLI- oder UI-Schritt war, ist jetzt ein Schalter im Plugin; siehe [Dokument-, PDF- und Bild-Ingest](#-dokument--pdf--und-bild-ingest). Der [MinerU-Onlinedienst](https://mineru.net/OpenSourceTools/Extractor) und [selbst gehostetes MinerU](https://github.com/opendatalab/mineru) werden ebenfalls unterstützt.
- 🕸️ **Obsidian Graph View** — öffne den nativen Graphen auf jeder Wiki-Seite; jeder `[[wiki-link]]` wird ein Knoten, jeder Rücklink eine Kante. Eingebaut, ohne zusätzliche Bundle-Größe. Der Befehl **Konfigurierten LLM-Wiki-Graphen rendern** öffnet dieselbe Ansicht, bereits auf deinen Wiki-Ordner gefiltert, nach Tag eingefärbt und mit klareren `Forces`-Standardwerten.

  [![Obsidians nativer Graph View nach dem Befehl „Konfigurierten LLM-Wiki-Graphen rendern“: auf den Wiki-Ordner gefiltert, nach Tag eingefärbt](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-05-graph-view.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-05-graph-view.webp)

- ✂️ **[Obsidian Web Clipper](https://obsidian.md/clipper)** — die offizielle Browser-Erweiterung. Speichere Webseiten (Artikel, Blogbeiträge, Reddit-Threads, Hacker News, Facharbeiten, YouTube-Transkripte) in einen beliebigen Ordner deines Vaults und führe danach den Befehl „Aus Ordner aufnehmen“ aus, um Entitäten und Konzepte stapelweise zu ziehen.
- 📊 **[Dataview](https://github.com/blacksmithgu/obsidian-dataview)** — frag das Wiki wie eine Datenbank ab, mit DQL (`LIST FROM "wiki/entities" WHERE contains(tags, "person")`) oder über die JS-API. Das Plugin schreibt auf jeder Seite Standard-Frontmatter (`tags:`, `type:`, `aliases:`), deshalb laufen Dataview-Abfragen sofort.
- 🌿 **Git** — versioniere deinen Vault mit einem beliebigen Git-Client. Weil das Plugin deine Quelldateien nie neu schreibt und nur unter `wiki/` anlegt, trennt `git diff` deine Änderungen sauber von der LLM-Ausgabe.
- 🎞️ **[Marp Slides](https://github.com/samuele-cozzi/obsidian-marp-slides)** — mach aus jeder Wiki-Seite einen Foliensatz, über Marp-Frontmatter (`marp: true`).
- 🖼️ **Canvas** — Obsidians unendliche Leinwand. Zieh Wiki-Karten darauf, um Lerneinheiten, Mindmaps oder Forschungsübersichten aus `[[wiki-links]]` zusammenzustellen.

---

## 🔍 Wie die Suche funktioniert

Die meisten „KI-Suche“-Plugins zerlegen deine Notizen in Chunks und betten sie in einer Vektor-DB ein. Wir nicht. [Karpathys Argument gegen RAG](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f) lautet, dass Chunking dem LLM die Fähigkeit nimmt, über den ganzen Wissensgraphen hinweg zu schließen — und das Argument hält der Praxis stand. Stattdessen durchlaufen wir den Graphen, den du ohnehin pflegst, indem du `[[wiki-links]]` schreibst.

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

### Die Kaskade mit fünf Stufen

Wenn du fragst „*Wer hat Microsoft gegründet?*“, läuft Query Wiki fünf Stufen durch, bevor eine Antwort generiert wird:

1. **Lexikaler Schnellpfad** — BM25F über jeden Entitäts- und Konzepttitel, die Aliase, die Zusammenfassung und den Fließtext, mit Sättigung pro Feld und IDF aus einer echten Dokumentfrequenztabelle. Kostenlos, sofort da, und der vorgeschaltete Schritt für alles, was danach kommt.
2. **Keyword-Generierung durch das LLM** — das LLM schlägt 8–12 sprachübergreifende Keywords aus deiner Abfrage vor; Synonyme, Abkürzungen und Begriffe, die sich nicht über Token-Überlappung finden lassen, erledigt ein einziger LLM-Aufruf.
3. **Lokaler Substring-Scan** — jedes erzeugte Keyword wird lokal erneut gegen Seitentitel, Aliase und Textausschnitte geprüft. Kein weiterer LLM-Aufruf; so bleibt der Recall auch bei Rauschen hoch.
4. **Rückfall auf das LLM** — liefern Schnellpfad und Keyword-Scan nur schwache Signale, setzt das LLM die Top-N-Kandidaten in einem semantischen Durchlauf gegen das ganze Wiki neu.
5. **Graph-Expansion mit PPR** — Personalized PageRank (Haveliwala 2002) über den `[[wiki-link]]`-Graphen, gestartet aus der Kandidatenmenge. Das liefert Kontext über mehrere Hopps im Graphen: „Bill Gates“ → „Microsoft“ → „Wettbewerber“, nicht nur wörtliche Titelüberschneidung.

Die Kaskade bricht bei der Stufe ab, die genug Signal geliefert hat — keine festen Kosten für fünf Stufen, keine LLM-Aufrufe, wenn der lexikale Schnellpfad reicht, und ein semantischer Rückfall nur dann, wenn Schnellpfad und Keyword-Scan allein nicht ausreichen.

Die Suche ist außerdem schneller und braucht weniger Speicher: In einem großen Vault dauert die erste Abfrage etwa halb so lange und braucht etwa halb so viel Speicher, und Folgefragen bleiben schnell. Manche Abfragen liefern andere Ergebnisse als in der vorherigen Version, und Treffer bei seltenen Wörtern sind gestiegen.

### Query-Erweiterung, und ein Weg zurück

Erreicht die Kaskade die Graphstufe, wird die Abfrage zweimal erweitert, bevor die Startknoten (Seeds) gewählt werden: zuerst mit den Begriffen des Wikis, dann mit Begriffen, die das LLM vorschlägt. Die Erweiterungsbegriffe wiegen zusammen höchstens halb so viel wie die ursprüngliche Abfrage, damit ein seltenes Wort oder eine Abfrage mit einem einzigen Titel nicht von einer großen Menge an Erweiterungsbegriffen überdeckt wird. Wenn dieses Limit erreicht ist, stammen spätere Kandidatenseiten aus dem unbegrenzten Erweiterungslauf, damit nicht alle verwandten Seiten verdrängt werden.

Die Änderung behebt die Hauptprobleme bei Abfragen mit exaktem Titel und seltenen Wörtern. Sie hat einen Preis: Ist das Limit erreicht, läuft eine zusätzliche lokale Suche, und beim Budget von 8K für lokale Modelle können die hinzugefügten Seiten wegfallen. Die Erweiterung macht nicht jede Frage besser: Einige Fragetypen bleiben schwach, dokumentiert in [Issue #1255](https://github.com/GD4AI/obsidian-llm-wiki/issues/1255).

Wenn die Ergebnisse schlechter sind als in der vorherigen Version, öffne **Älterer Such-Scorer** unter `Einstellungen → Erweiterte Einstellungen anzeigen`, um zur vorherigen Bewertungsmethode zurückzukehren.

### Personalized PageRank in großem Maßstab

Wir verwenden Monte-Carlo-PPR (Fogaras 2005) — 3.000 Zufallswege mit je 50 Schritten — mit der Dead-End-Regel aus Haveliwala 2002. Die Kosten sind $O(K \times L)$ ($K$ = Zufallswege, $L$ = Schritte pro Weg) und unabhängig von der Seitenzahl; ein Vault mit 2.000 Seiten sieht also dieselbe Expansionslatenz wie einer mit 200.

`PPR @5 = 27.1%` gegenüber einer reinen kNN-Baseline von `24.1%` auf einem Vault des Projekts. Der Korpus ist nicht öffentlich; lies die Zahl deshalb als den Vergleich, den das Projekt an sich selbst gemessen hat, und nicht als Aussage über deinen Vault. `tools/dev-instrument/run-recall-harness.mjs` ist die Messvorrichtung, mit der der Recall an einem Vault gemessen wird.

### Warum keine Embeddings

Wir haben den Embedding-Weg in [Issue #175](https://github.com/GD4AI/obsidian-llm-wiki/issues/175) bewusst verworfen. Das Graph-Signal ist schon da — jeder `[[wiki-link]]` ist eine von Hand gesetzte Kante „diese beiden gehören zusammen“ —, und die meisten Anbieter, die wir unterstützen (Ollama, LM Studio, Anthropic, Bedrock, Kimi, GLM, MiniMax), haben gar keinen `/v1/embeddings`-Endpunkt. Ein Embedding-Modell hieße: ein Download pro Seite, ein Adapter pro Anbieter und null Gewinn bei der Suchqualität.

---

## 🤖 Modelle

Fünfzehn namentlich genannte Anbieter, dazu jeder OpenAI- oder Anthropic-kompatible Endpunkt. Die vollständige Tabelle nach Stufe — Cloud, lokal, OCR, Quantisierung, Hardware — steht in **[docs/MODEL-GUIDE.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/MODEL-GUIDE.md)**, geprüft gegen [models.dev](https://models.dev/).

- **Frontier-Cloud** — Anthropic, OpenAI, Google Gemini, xAI Grok, Moonshot Kimi, Zhipu GLM, MiniMax. Natives PDF bei Anthropic, OpenAI und Gemini.
- **Günstig und Open Weight** — DeepSeek, Alibaba Qwen, Step, Tencent Hunyuan, Xiaomi MiMo, Google Gemma.
- **Enterprise** — AWS Bedrock (Anthropic- und OpenAI-Variante, mit API-Schlüssel, SSO oder IAM) und ChatGPT Plan über Codex OAuth.
- **Lokal und Gateways** — Ollama, LM Studio, OpenRouter, Anthropic-kompatible Gateways.

### Worauf es ankommt

- 🧠 **Kontextfenster ≥ 200K Tokens** für Vaults über rund 500 Seiten. Darunter lässt die Kaskade womöglich frühere Stufen weg, damit es passt.
- ⚖️ **Qualität bei der Befehlsbefolgung** zählt für die Extraktion mehr als rohe Intelligenz — wähle ein Modell, das der Schema-Vorlage folgt, nicht die größte Zahl auf dem Leaderboard.
- 🔌 **Ein Embedding-Endpunkt ist irrelevant** — wir verwenden keine Embeddings. Ein Anbieter ohne `/v1/embeddings` funktioniert einwandfrei.
- 🦙 **Lokal für die Abfrage, Cloud für den Ingest** — der Ingest eines Vaults mit 2.000 Seiten braucht in der Regel ein Cloud-Modell mit langem Kontext; ein lokales Modell mit 262K deckt die meisten Abfragen ab.
- 🔧 **Eigene Header und robustes Streaming** — jeder Anbieter hat ein Freitextfeld für eigene Header unterhalb der Basis-URL (mit einem OpenCode-Preset und einer `/v1/responses`-Variante). Wird eine Cross-Origin-Anfrage auf dem Desktop abgelehnt, versucht der Stream den Lauf über den `node:https`-Transport erneut, statt zu einer gepufferten Antwort zu verkommen.

<details>
<summary>🔐 <strong>Anbietergrenzen bei der Anmeldung: Codex OAuth und AWS Bedrock (API-Schlüssel / SSO / IAM)</strong></summary>
<br/>

### Anthropic vs. OpenAI vs. Codex OAuth — es sind unterschiedliche Anbieter

- **Anthropic (und die Bedrock-Variante)** — ein eigener, separat abgerechneter API-Schlüssel der Anthropic Platform.
- **OpenAI** — ein eigener, separat abgerechneter API-Schlüssel der OpenAI Platform.
- **ChatGPT Plan (Codex OAuth)** — ein experimenteller, eigenständiger Anbieter, der nach der Anmeldung im Browser oder per Gerätecode das berechtigte Codex-Kontingent nutzt; die Verfügbarkeit folgt der Authentifizierungs- und Kontingentrichtlinie von OpenAI Codex, nicht dem Namen des Tarifs. Kompatibilität mit Codex von Dritter Seite, keine Partnerschaft mit OpenAI und keine allgemeine ChatGPT-API.

### AWS Bedrock — drei Arten der Anmeldung

Einstellungen → LLM-Konfiguration → Bedrock (Anthropic / OpenAI) unterstützt drei Anmeldearten und fragt jeweils nur die Eingaben ab, die diese Art braucht:

- **API-Schlüssel** — der Bearer-Weg; die empfohlene Wahl für alle, die bereits einen Bedrock-API-Schlüssel verwenden.
- **SSO** — Geräteablauf im IAM Identity Center. Klicke auf **Mit AWS SSO anmelden**, gib den Bestätigungscode im Browser ein, und das Plugin tauscht das SSO-Token in SecretStorage gegen temporäre Rollen-Anmeldeinformationen und signiert jede Anfrage mit selbst geschriebenem SigV4 (kein AWS-SDK kommt hinzu).
- **IAM** — statische Zugriffsschlüssel für Umgebungen ohne SSO (CI, geplante Stapelaufträge), gespeichert in SecretStorage mit Zwischenspeicher der Anmeldeinformationen im Arbeitsspeicher.

Alle drei Arten teilen dieselbe Disziplin von Obsidian SecretStorage (keine Anmeldeinformationen in `data.json`, in Logs oder in der Doku) und denselben Weg ohne AWS-SDK, mit selbst geschriebenem OIDC und SigV4.

</details>

📖 Vollständige Auswahltabelle (Cloud + lokal + PDF-OCR + Codex OAuth + Quantisierung + Hardwarestufen) → **[docs/MODEL-GUIDE.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/MODEL-GUIDE.md)**

---

## ❓ FAQ

### Was macht das Plugin eigentlich?

Wähle eine Notiz, einen Ordner oder eine Auswahl: Das LLM zieht Entitäten und Konzepte heraus und schreibt ein vernetztes Wiki mit `[[bidirectional links]]` unter `wiki/`. Stell eine Frage, und die Antwort kommt aus diesen Seiten, mit Zitaten. Deine ursprünglichen Notizen bleiben unverändert.

### Ist mein bestehendes Wiki über Updates hinweg sicher?

✅ Rückwärtskompatibel seit v1.0.0. Setze `reviewed: true` auf einer Seite, um sie vor dem Überschreiben zu schützen. Updates schreiben deinen Vault nie um, und die PDF-Konvertierung arbeitet standardmäßig nur im Cache, außer du schaltest die Sidecars im Vault ausdrücklich ein. Entitäts- und Konzeptseiten speichern jetzt zusätzlich ein Feld `source_revisions:`; ältere Seiten laden wie bisher, ohne Migration.

### Worin unterscheidet sich das von einem RAG-Chatbot?

Kein Chunking, keine Embeddings, keine Vektor-Datenbank. Personalized PageRank läuft über den `[[wiki-link]]`-Graphen, den du ohnehin pflegst, und liefert Multi-Hop-Kontext ohne Embedding-Kosten.

### Wie halte ich die API-Kosten im Griff?

Nimm für die Stapelaufnahme die Granularität Grob oder Minimal. Bereits aufgenommene Dateien werden automatisch übersprungen. Die automatische Wartung ist standardmäßig AUS, und Lint zeigt die genauen Zahlen, bevor es repariert — ohne deine Zustimmung wird nichts berechnet. Einige Prompts nutzen das provider-seitige Caching, um Kosten und Wartezeit wiederholter Aufrufe zu senken: Anthropic cached längere System-Prompts, und direkte offizielle OpenAI-Endpunkte versuchen ebenfalls, den Cache wiederzuverwenden. Nicht jede wiederholte Anfrage trifft im Cache.

### Wie breche ich einen laufenden Vorgang ab?

Klicke auf die Statusleiste (sie zeigt „*Aufnahme läuft... zum Abbrechen klicken*“) oder führe `Cmd+P` / `Ctrl+P` → „Aktuelle Aufnahme abbrechen“ aus. Der Vorgang bricht an der nächsten Stapelgrenze sauber ab. Wird ein geplanter Warteschlangenlauf abgebrochen, pausiert die restliche Warteschlange, bis du sie in der Statusleiste öffnest und **Jetzt ausführen** wählst.

### Wo bekomme ich Hilfe?

[GitHub Issues](https://github.com/GD4AI/obsidian-llm-wiki/issues) für Fehlerberichte · [GitHub Discussions](https://github.com/GD4AI/obsidian-llm-wiki/discussions) für Fragen und Funktionswünsche · Entwicklerkonsole (`Ctrl+Shift+I` / `Cmd+Option+I`) für die Logs des Plugins.

---

## 🔒 Privatsphäre

Dieses Plugin steht im Obsidian Community Plugin Market und durchläuft eine automatische Prüfung auf Sicherheit und Berechtigungen.

- 🚫 **Kein eigenes Backend, keine Telemetrie, keine Datensammlung.** Reine lokale Software, die in Obsidian läuft. Das Plugin betreibt keinen Server und meldet nirgendwohin etwas.
- 🔐 **Netzwerkzugriff ist Opt-in und ausdrücklich.** Er besteht nur, um Dienste zu erreichen, die *du* einstellst: deinen LLM-Anbieter und — wenn du das MinerU-Backend einschaltest — `mineru.net`. Der zweite Fall ist die Ausnahme, die man benennen muss: Das MinerU-Backend lädt das Dokument in eine Rechtsordnung hoch, die du nicht gewählt hast und die keine Aussage zur Aufbewahrung veröffentlicht. [Wo dein Dokument verarbeitet wird](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/PDF-OCR-GUIDE.md#-where-your-document-is-processed) listet jeden Weg und nennt, wohin die Datei geht.
- 📁 **Zugriff auf Vault-Dateien** dient ausschließlich der Wiki-Verwaltung: Notizen lesen, Seiten unter `wiki/` erzeugen, tote Links suchen, Duplikate erkennen. Das Plugin ändert deine Quelldateien nie.
- 📋 **Zugriff auf die Zwischenablage** nutzt ausschließlich die Schaltfläche „Kopieren“ in der Abfrage-Seitenleiste — und nur, wenn du sie anklickst.
- 🛡️ **Geringeres Risiko für Prompt-Injection** — Inhalte von Notizen, Wiki-Seiten, Gesprächsverlauf und abgerufene Seiten werden als Daten statt als Anweisungen gekennzeichnet, bevor sie in einen Modell-Prompt gelangen.

Für vollständige Datenlokalität nimm **Ollama** oder **LM Studio**. Mit einem lokalen Anbieter verlassen deine Daten deinen Rechner nie.

---

## 💖 Unterstützung

Karpathy LLM Wiki ist kostenlos, selbst gehostet und hat kein eigenes Backend. Wenn es zu einem wichtigen Teil deines Wissens-Workflows geworden ist:

- ☕ **[Kauf mir einen Ko-fi](https://ko-fi.com/greenerdalii)** — einmalig oder monatlich
- 💳 **[Trinkgeld über PayPal](https://paypal.me/greenerdalii)** — einmalig
- ⭐ **[Gib dem Repo einen Stern](https://github.com/GD4AI/obsidian-llm-wiki)** — hilft anderen, das Projekt zu finden

Danke an die Folgenden für die Unterstützung des Projekts:

[@jameses-cyber](https://github.com/jameses-cyber), [@issaqua](https://github.com/issaqua), Dikson Choi, John, Peter

---

### 🛠️ Mitmachen

Fehlerberichte und Pull Requests sind beide nützlich. [CONTRIBUTING.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/CONTRIBUTING.md) beschreibt den Build, die Testschleife und die Prüfungen, die eine Änderung bestehen muss; [CODE_OF_CONDUCT.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/CODE_OF_CONDUCT.md) ist kurz. [ROADMAP.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/ROADMAP.md) zeigt, was geplant ist, und [CHANGELOG.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/CHANGELOG.md) hält fest, was ausgeliefert wurde.

**Bauen aus dem Quelltext:** `pnpm install`, `pnpm build:dev`, `pnpm gate:1` — der letzte Befehl ist Lint, Architekturprüfung, Typprüfung, Build, Tests und CSS-Lint in einem Durchgang. `tools/dev-instrument/` ist das reine Messwerkzeug für die Entwicklung: Es führt das echte `WikiEngine.ingestSource` gegen einen Ordner auf der Festplatte aus, ohne Obsidian-Laufzeit, und gibt Token- und Laufzeitabrechnung pro Aufgabe aus — daher stammen die Performance-Zahlen im Changelog. Die CLI für Anwender liegt im Schwester-Repo: `npm i -g karpathywiki-cli`.

## 🔭 Weitere Projekte

- **[obsidian-llm-wiki-cli](https://github.com/green-dalii/obsidian-llm-wiki-cli)** — dieselbe `WikiEngine` ohne Renderer: `npm i -g karpathywiki-cli`, dann `karpathywiki-cli ingest --sources <path> --wiki <path> --provider <id> --key <key>`.
- **[pi-shift-router](https://github.com/green-dalii/pi-shift-router)** — ein Router auf Aufgabenebene für [pi-coding-agent](https://github.com/earendil-works/pi): Ein kleiner Judge stuft jeden Zug als Routine oder als folgenreich ein, und die gewählte Stufe bestimmt Modell, Werkzeuge und Rückfallkette. MIT. → [shiftrouter.greenerai.top](https://shiftrouter.greenerai.top/)
- **[dsh-shift-router](https://github.com/green-dalii/dsh-shift-router)** — dasselbe Routing-Design für die Laufzeit [dsh-coding-agent](https://github.com/earendil-works/dsh). MIT.
- **[dsh-plugin-dev-skill](https://github.com/green-dalii/dsh-plugin-dev-skill)** — der Obsidian-Plugin-Workflow auf der DSH-Seite: einen Workspace aufsetzen, die Red→Green-Schleife fahren, dieselben Qualitätsgates wie dieses Repo laufen lassen und einen releasefähigen Branch `feat/*` oder `fix/*` hinterlassen.

---

## 📜 Lizenz & Danksagungen

Apache License, Version 2.0 — siehe [LICENSE](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/LICENSE), [NOTICE](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/NOTICE) und [THIRD-PARTY-NOTICES.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/THIRD-PARTY-NOTICES.md).

**Aufgebaut auf:**

- 💡 [Andrej Karpathys LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f) — die ursprüngliche Idee
- 🛠️ [Obsidian Plugin API](https://docs.obsidian.md/Plugins/Getting+started/Build+a+plugin)
- 🔌 [Vercel AI SDK v7](https://ai-sdk.dev/) (`@ai-sdk/openai`, `@ai-sdk/anthropic`, `@ai-sdk/openai-compatible`) über Obsidians `requestUrl`
- 🧮 [Personalized PageRank (Haveliwala 2002)](https://www-cs.stanford.edu/~taherh/papers/topic-sensitive-pagerank-tkde.pdf) und [Monte Carlo PPR (Fogaras 2005)](https://www.cs.cmu.edu/~dpelleg/download/pagerank.pdf) — die Suchalgorithmen

**Betreuer:** [@green-dalii](https://github.com/green-dalii) (Autor) · [@DocTpoint](https://github.com/DocTpoint) (Mitbetreuer seit September 2026)

[![Star History Chart](https://api.star-history.com/chart?repos=GD4AI/obsidian-llm-wiki&type=timeline&legend=bottom-right&sealed_token=Xa2Oeo4ZXfP48muFa_nEj7wrUaENRLnE0bXSZM7EKTUhHHlmnDFmmxSW80NS8-kXm4kDDMbdzkrZ0MtcqUcmAxB1a1FVVmIIimncTWL9Zg7Ms7j8gnjdCpd0-SyvSc5ubCtUB2zkqtn_V4alrEi7UbBpTlNTdHPva_Vuar5lx9d-ousGG-zhpUk3cGaw)](https://www.star-history.com/?repos=GD4AI%2Fobsidian-llm-wiki&type=timeline&legend=bottom-right)
