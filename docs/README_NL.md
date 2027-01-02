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

[![Banner van de Karpathy LLM Wiki-plug-in — een netwerk van onderling gekoppelde wikipagina's, gebouwd uit je Obsidian-notities](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/llm_wiki_banner.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/llm_wiki_banner.webp)

# 🧠 Karpathy LLM Wiki-plug-in voor Obsidian

Een Obsidian-plug-in die je notities en documenten omzet in een samenhangende kennisbank waar je vragen aan kunt stellen — het idee van de [Karpathy LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f), ingebouwd in de editor waarin je al schrijft.

**Graafzoekopdrachten zonder embeddings • PDF, afbeeldingen en Office native inlezen • 15+ LLM-providers • 14 talen • Lokaal eerst & Geen backend**

[![Version](https://img.shields.io/github/v/release/GD4AI/obsidian-llm-wiki?style=flat-square)](https://github.com/GD4AI/obsidian-llm-wiki/releases/latest)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue?style=flat-square)](LICENSE)
[![Obsidian](https://img.shields.io/badge/obsidian-1.11.4%2B-purple?style=flat-square)](https://community.obsidian.md/plugins/karpathywiki)
[![Languages](https://img.shields.io/badge/languages-14-informational?style=flat-square)](#-taal)
[![Providers](https://img.shields.io/badge/providers-15%2B-cyan?style=flat-square)](#-modellen)
[![Downloads](https://img.shields.io/badge/dynamic/json?logo=obsidian&color=483699&label=downloads&query=%24%5Bkarpathywiki%5D.downloads&url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json&style=flat-square)](https://community.obsidian.md/plugins/karpathywiki)
[![Release Obsidian plugin](https://github.com/GD4AI/obsidian-llm-wiki/actions/workflows/release.yml/badge.svg)](https://github.com/GD4AI/obsidian-llm-wiki/actions/workflows/release.yml)

[English](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/README.md) | [简体中文](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_CN.md) | [繁體中文](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_ZH-Hant.md) | [日本語](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_JA.md) | [한국어](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_KO.md) | [Deutsch](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_DE.md) | [Français](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_FR.md) | [Español](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_ES.md) | [Português](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_PT.md) | [Italiano](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_IT.md) | [Русский](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_RU.md) | **Nederlands** | [Polski](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_PL.md) | [ไทย](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_TH.md)

[Officiële site](https://llmwiki.greenerai.top/) | [Obsidian-marktplaats](https://community.obsidian.md/plugins/karpathywiki) | [Blog](https://llmwiki.greenerai.top/blog/) | [Discussies](https://github.com/GD4AI/obsidian-llm-wiki/discussions)

🤔 [Waarom deze plug-in?](#-waarom-deze-plug-in) | 🚀 [Snel beginnen](#-snel-beginnen) | ✨ [Functies](#-functies) | 🌐 [Ecosysteem](#-ecosysteem) | 🔍 [Hoe het zoeken werkt](#-hoe-het-zoeken-werkt) | 🤖 [Modellen](#-modellen) | ❓ [Veelgestelde vragen](#-veelgestelde-vragen) | 🔒 [Privacy](#-privacy)

[![Ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/H7V1228WMD)

</div>

---

<p align="center">
  <a href="https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-01-before-after.webp">
    <img src="https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-01-before-after.webp" alt="Links de notitie, rechts de pagina die het inlezen ervan maakte — eigenschappen, beschrijving en verwante concepten" width="860" />
  </a>
  <br/>
  <em><b>Links:</b> je onveranderde oorspronkelijke notitie. <b>Rechts:</b> de onderling gekoppelde wikipagina die uit die notitie is gemaakt — eigenschappen, aliassen, beschrijving en verwante concepten.</em>
</p>

## 🤔 Waarom deze plug-in?

Je schrijft notities. Ze liggen in mappen. Om te zien wat met wat samenhangt, moet je herinneren welke draadjes je maanden geleden uit het oog was verloren.

Het idee van Karpathy's LLM Wiki heeft al andere open-source uitwerkingen gekregen. Maar geen daarvan komt als Obsidian-plug-in die je met één klik installeert. De meeste zijn een opdrachtregelprogramma, een skill voor Claude Code of een losse desktop-app; deze draait ín Obsidian — met grafiekweergave, zijlint en opdrachtenpalet.

### Drie keuzes die we met opzet maakten

- 🪟 **Alles draait in Obsidian.** Geen terminal, geen aparte app, geen Docker, geen Python. Installeer via Plug-ins van de community, klik op Inlezen, en de wiki staat vanaf de eerste seconde in je kluis. De grafiekweergave van Obsidian tekent de graaf van je `[[wiki-link]]`s — ingebouwd, zonder extra omvang.
- 🧭 **Schoon en op zichzelf staand.** Geen afhankelijkheden: geen embeddingmodel, geen vectordatabase, geen pip-pakket. Eén plug-in leest je notities, praat met een LLM en schrijft pagina's in je kluis.
- 🔌 **Elk model waarvoor je al betaalt.** Anthropic, Bedrock, OpenAI, ChatGPT Plan (Codex OAuth), Gemini, DeepSeek, Qwen, Grok, Kimi, GLM, MiniMax, Step, Hunyuan, MiMo, Gemma, Ollama, LM Studio, OpenRouter, Anthropic-compatibel, een eigen eindpunt — ruim vijftien providers, en voor geen ervan heb je een embedding-eindpunt nodig.

### Je oorspronkelijke notities worden nooit aangeraakt

Je bestaande mappen zijn voor de plug-in strikt **alleen-lezen**. Alles wat hij maakt, staat in een eigen `wiki/`-map — makkelijk te bekijken, te bevragen met Dataview of apart te zien in `git diff`:

```text
your-vault/
├── notes/                       # 🔒 Strikt alleen-lezen — wordt nooit gewijzigd of herschreven
│   ├── machine-learning.md
│   └── attention-paper.pdf
└── wiki/                        # ✨ Gegenereerd en onderhouden door de plug-in
    ├── index.md                 # Automatisch bijgehouden overzicht van pagina's en aliassen
    ├── sources/                 # Samenvattingen van bronnen + gecontroleerde letterlijke citaten
    ├── entities/                # Personen, organisaties, producten, gebeurtenissen
    └── concepts/                # Theorieën, methoden & termen, gekoppeld via [[wiki-links]]
```

### Voor wie het bedoeld is

- **Je wilt in 5 minuten klaar zijn.** Installeer via Plug-ins van de community → kies een provider → lees één notitie in. Binnen enkele seconden staan er wikipagina's in `wiki/`. Er is geen opdrachtregel, geen Python en geen vectordatabase om eerst op te zetten.
- **Je wilt antwoorden uit je eigen notities**, waarbij elk antwoord de pagina's noemt waar het vandaan komt. Met Ollama of LM Studio blijft de hele aanroep op je eigen machine.
- **Je schrijft of leest in een van de 14 talen.** Interface en wiki-uitvoer staan los van elkaar: een Chinese wiki achter een Nederlandse interface is een ondersteunde combinatie.
- **Je wilt de wiki met één klik in orde houden.** Met de lintcontrole vind je dubbelen, dode koppelingen en verweesde pagina's, en met Alles slim herstellen ruim je ze op, zonder dat je het met de hand hoeft te doen.

*Niet voor jou als* je een algemeen alternatief voor ChatGPT zoekt, RAG over externe verzamelingen zoals Confluence of arXiv, of een gehoste dienst met samenwerking in een team. De antwoorden komen uit je kluis, het inlezen dekt je kluis plus losse bestanden, en er is geen backend om te delen.

<details>
<summary>📊 <strong>Hoe we ons verhouden tot opdrachtregel- en desktopimplementaties van LLM Wiki</strong></summary>
<br/>

| | Karpathy LLM Wiki (deze plug-in) | nashsu / llm_wiki | SamurAIGPT / llm-wiki-agent | atomicstrata / llm-wiki-compiler |
| --- | --- | --- | --- | --- |
| **Vorm** | ✅ Obsidian-plug-in, één klik | 🟡 desktop-app op Tauri | 🟡 skill voor Claude Code / Codex / OpenCode / Gemini CLI | 🟡 TypeScript-pijplijn op de opdrachtregel |
| **Afhankelijkheden** | ✅ Geen — alleen de plug-in | 🟡 Python-runtime + sqlite | 🟡 runtime van Claude Code / Codex / OpenCode | ❌ embeddingmodel + vectordatabase (volgens hun documentatie) |
| **i18n (interface + wiki-uitvoer)** | ✅ 14 talen | 🟡 Engels / Chinees | ❌ alleen Engels | ❌ alleen Engels |
| **LLM-providers** | ✅ 15+ (Anthropic, OpenAI, Bedrock, Gemini, DeepSeek, Qwen, Grok, Kimi, GLM, MiniMax, Step, Hunyuan, MiMo, Gemma, Codex OAuth, Ollama, LM Studio, OpenRouter, Anthropic-compatibel, …) | 🟡 OpenAI-compatibel | 🟡 via een abonnement op Claude Code / Codex | 🟡 OpenAI-compatibel |
| **Zoeken en vragen** | ✅ PPR + Monte Carlo over de graaf van `[[wiki-link]]`s | 🟡 verval over 2 stappen (heuristiek met 4 signalen) | 🟡 communitydetectie met Louvain | 🟡 BM25 + semantiek over brokstukken |
| **Grafiekweergave** | ✅ de ingebouwde grafiekweergave van Obsidian (geen extra omvang) | 🟡 eigen sigma.js + graphology in de desktop-app | 🟡 vis.js graph.html (apart bestand) | ❌ alleen-lezenweergave in de browser |
| **Inleesformaten** | ✅ Markdown + PDF + afbeeldingen + Office (DOCX/PPTX/XLSX) — één schakelaar wisselt tussen PDF via de provider (Anthropic / OpenAI / Bedrock / Gemini) en de ingebouwde MinerU-backend voor meerdere formaten | 🟡 Markdown + PDF | 🟡 alleen Markdown en codebestanden | 🟡 alleen Markdown |

</details>

---

## 🚀 Snel beginnen

**Vereisten:** Obsidian 1.11.4 of nieuwer, op desktop of mobiel. Verder niets — geen Node, geen Python, geen container. Je eigen API-sleutel, of een lokaal model zonder sleutel; inloggegevens staan in de SecretStorage van Obsidian, en daarom is 1.11.4 de ondergrens.

1. **Installeren.** Obsidian → Instellingen → Plug-ins van de community → Bladeren → zoek **"Karpathy LLM Wiki"** → Installeren → Inschakelen. Of ga naar de [pagina in de plug-inbibliotheek](https://community.obsidian.md/plugins/karpathywiki) en klik op **Add to Obsidian**.

   [![Karpathy LLM Wiki geïnstalleerd en ingeschakeld in de plug-inlijst van Obsidian](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-02-install.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-02-install.webp)

2. **Een provider instellen.** Open Instellingen → Karpathy LLM Wiki → kies een provider (OpenAI, Anthropic, Ollama, ChatGPT Plan (Codex OAuth), enz.) → vul de API-sleutel in (niet nodig bij een lokaal model) → klik op **Verbinding testen** → **Instellingen opslaan**. Als er niet-opgeslagen wijzigingen in de instellingen staan, toont de knop **Instellingen opslaan** een waarschuwingspunt.

3. **Eén notitie inlezen.** Dat kan op twee manieren:
   - ⌨️ **Toetsenbord:** `Cmd+P` / `Ctrl+P` → **"Eén bron inlezen"** → kies een Markdown- of PDF-bestand.
   - 🖱️ **Pictogram in de zijlint:** klik op het stickerpictogram in de linkerzijlint van Obsidian om de notitie die je open hebt meteen in te lezen — zonder in menu's te zoeken.

   Je eerste wikipagina's verschijnen binnen enkele seconden in `wiki/sources/`, `wiki/entities/` en `wiki/concepts/`.

4. **Je wiki bevragen.** Ook op twee manieren:
   - ⌨️ **Toetsenbord:** `Cmd+P` / `Ctrl+P` → **"Wiki bevragen"**.
   - 🖱️ **Pictogram in de zijlint:** klik op het pictogram met de tekstballon in de linkerzijlint.

   Rechts opent een zijpaneel, zoals bij een copiloot, waarin je met je wiki kunt praten. De antwoorden dragen `[[wiki-links]]`s terug naar je kennisgraaf.

   [![Een antwoord van Query Wiki in het zijpaneel rechts, waarbij elke bewering verwijst naar de wikipagina waar hij vandaan komt](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-07-query-citations.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-07-query-citations.webp)

Dat is alles. **Inlezen** en **Wiki bevragen** staan allebei in de linkerzijlint, dus altijd binnen één klik. (`Cmd` op macOS, `Ctrl` op Windows en Linux.)

### De belangrijkste opdrachten

| Opdracht | Wat hij doet |
| --- | --- |
| 📥 **Eén bron inlezen** | `Cmd+P` / `Ctrl+P` → "Eén bron inlezen" — kies een Markdown- of PDF-bestand en je krijgt pagina's voor entiteiten, concepten en de bron. Ook: 🖱️ het stickerpictogram bij de notitie die open staat. |
| 📂 **Een map inlezen** | `Cmd+P` / `Ctrl+P` → "Een map inlezen" — leest elke notitie in een map in; bestanden die al ingelezen zijn, worden overgeslagen. |
| 📑 **Meerdere bestanden inlezen** | `Cmd+P` / `Ctrl+P` → "Meerdere bestanden inlezen" — kies een deelverzameling in een boom met twee panelen (met wachtrij en stoppen per bestand). |
| 🔄 **Wiki opnieuw opbouwen uit alle bronnen** | `Cmd+P` / `Ctrl+P` → "Wiki opnieuw opbouwen uit alle bronnen" — leest elke bron opnieuw met het huidige model: herbouwt pagina's uit één bron, voegt gedeelde pagina's samen en slaat pagina's met `reviewed: true` over. |
| ♻️ **Bijgewerkte notities scannen en opnieuw opnemen** | `Cmd+P` / `Ctrl+P` → "Bijgewerkte notities scannen en opnieuw opnemen" — zoekt gewijzigde bronnen zonder LLM-aanroep en verwerkt ze via de standaard batchwachtrij. |
| 🕒 **Planning binnen UTC-vensters** | `Cmd+P` / `Ctrl+P` → "Map in wachtrij voor toegestane uren" / "Geplande wachtrij nu uitvoeren" — plant automatische verwerking en optionele periodieke lint in toegestane UTC-uren. |
| 🔍 **Wiki bevragen** | `Cmd+P` / `Ctrl+P` → "Wiki bevragen" — praat met je wiki in een zijpaneel rechts; de antwoorden dragen `[[wiki-links]]`s. Ook: 🖱️ het pictogram met de tekstballon. |
| 🛠️ **Wiki controleren** | `Cmd+P` / `Ctrl+P` → "Wiki controleren" — volledige controle: dubbelen, dode koppelingen, lege pagina's, verweesde pagina's, ontbrekende aliassen, tegenstrijdigheden en pagina's die achterlopen op de nieuwste versie van hun bron. |
| ⚡ **Alles slim herstellen** | In het lintvenster — vraagt eerst om bevestiging en herstelt dan in de juiste volgorde, met een rapport per fase. |
| 📋 **Index opnieuw maken** | `Cmd+P` / `Ctrl+P` → "Index opnieuw maken" — bouwt `wiki/index.md` opnieuw met de huidige pagina's en aliassen. |
| 🕸️ **Geconfigureerde LLM Wiki-graaf weergeven** | `Cmd+P` / `Ctrl+P` → "Geconfigureerde LLM Wiki-graaf weergeven" — opent Obsidians eigen graaf, gefilterd op je wikimap, met één kleurgroep per tag en duidelijkere standaard-`Forces`. Ook: 🖱️ opengeslagen boek op de lint. |
| ⏹ **Stoppen** | `Cmd+P` / `Ctrl+P` → "Inlezen stoppen" of klik op de statusbalk — stopt netjes aan het begin van de volgende ronde. |
| 📊 **Geschiedenis** | `Cmd+P` / `Ctrl+P` → "Geschiedenis van handelingen" — doorzoekbaar overzicht van eerdere inleesrondes, lintrapporten en onderhoud. |

[![Alle opdrachten van Karpathy LLM Wiki, gegroepeerd onder één voorvoegsel in het opdrachtenpalet van Obsidian](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-03-commands.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-03-commands.webp)

| Voor | Na |
| --- | --- |
| `notes/machine-learning.md` (één plat bestand) | `wiki/concepts/supervised-learning.md` met `[[bidirectional links]]`, aliassen, herkomst per uitspraak en een regel in `wiki/index.md` |

📖 Uitleg met voorbeelden staat in [GitHub Discussies → Gidsen](https://github.com/GD4AI/obsidian-llm-wiki/discussions/categories/guides). Heb je er iets aan? [Geef de repository een ster](https://github.com/GD4AI/obsidian-llm-wiki) om releases te volgen.

---

## ✨ Functies

### 📚 Kwaliteit van de kennis

- 🔍 **Entiteiten en concepten eruit halen** — de LLM haalt entiteiten (personen, organisaties, producten, gebeurtenissen) en concepten (theorieën, methoden, termen) naar losse pagina's. De hoeveelheid is instelbaar (van Minimaal tot Fijn, plus Eigen), zodat je kosten en diepgang tegen elkaar kunt afwegen.
- 🏷️ **Aliassen zijn verplicht** — elke pagina krijgt minstens één alias (vertaling, afkorting, variant), zodat dubbelen ook over talen heen te vinden zijn.
- 🔄 **Dubbelen in twee treden** — Tier 1 (dezelfde naam: andere taal, afkorting, sterk gelijkende titel) wordt altijd gecontroleerd; Tier 2 (gedeelde koppelingen, matige gelijkenis) gebruikt wat er van het tokenbudget over is. Pagina's met dezelfde titel of alias worden ook vergeleken met het signaal tussen talen.
- 🧩 **Slim samenvoegen en tegenstrijdigheden** — dubbelen worden samengevoegd met behoud van aliassen; ketens van samenvoegingen komen uit op de uiteindelijke pagina, en een kandidaat met tegenstrijdige richtingen wordt overgeslagen in plaats van geraden. Tegenstrijdigheden worden gemarkeerd met hun bron; pagina's met `reviewed: true` worden nooit overschreven.
- 🎨 **Eén taglijst, de jouwe** — de tags die een pagina mag dragen komen uit de geneste tags van je notities, de tags die al op wikipagina's staan, en de lijst onder Eigen (zelf gedefinieerd) in Instellingen → Configuratie van de wiki → Configuratie van de taglijst. Prompt, schrijfcontrole, lint en opnieuw taggen lezen allemaal die ene lijst, dus wat het model aangeboden krijgt is wat er op schijf komt; een waarde daarbuiten wordt weggegooid en nooit geschreven. Kleine modellen wijken toch af (ongeveer één op de tien rondes geeft de eigen indeling van het model) — de controle vangt dat en de lintcontrole meldt de pagina. Ontwerpanchor: [Issue #328](https://github.com/GD4AI/obsidian-llm-wiki/issues/328).
- 🧭 **Voorrang voor eigen canonieke notities** — stel `canonicalEntityFolders` in (standaard leeg) zodat bij een naam of alias die al bij een eigen notitie hoort een doorverwijspagina wordt geschreven in plaats van een duplicaat.
- 🖼️ **Begrensde `## Figures`-secties** — als een bron geanalyseerde lokale afbeeldingen heeft, krijgen entiteit- en conceptpagina's deterministisch een afgebakende `## Figures`-sectie (max. 2 per item / 3 per pagina, `reviewed: true` blijft beschermd).

[![Een gegenereerde conceptpagina: de tag uit de lijst waarmee hij is geschreven, de aliassen AF en AFib, de definitie en de pagina's die ermee samenhangen](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-04-entity-page.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-04-entity-page.webp)

### 📄 Documenten, PDF en afbeeldingen inlezen

Zes routes, per inleesronde te kiezen:

| Route | Formaten | Hoe het werkt |
| --- | --- | --- |
| **1. 🧾 Ingebouwde MinerU-backend** | PDF, afbeeldingen (PNG/JPG/WebP/GIF/BMP), Office (DOC/DOCX/PPT/PPTX/XLS/XLSX) | Instellingen → Configuratie van de wiki → Omzetter naar Markdown → **MinerU via het internet**. Mogelijk gemaakt door de [nauwkeurige parser van MinerU](https://mineru.net/apiManage/docs). Handig voor ingescande artikelen en Office-bestanden waarbij de opmaak ertoe doet. |
| **2. ☁️ Providers in de cloud met PDF** | PDF | Anthropic, OpenAI, Google Gemini en AWS Bedrock (de varianten voor Anthropic en OpenAI) lezen PDF's meteen als bestandsdeel. Verder niets nodig dan de provider kiezen. |
| **3. 🖥️ Lokale PDF op Apple Silicon** | PDF | [oMLX](https://github.com/jundot/omlx) bevat Microsoft Markitdown en converteert de PDF op de server, dus het model leest tekst. Voor gescande PDF's moet je in oMLX een OCR-engine kiezen ([Unlimited-OCR-2](https://huggingface.co/baidu/Unlimited-OCR-2) is een afgestemde keuze; PaddleOCR-VL wordt geaccepteerd maar geeft lay-outtokens). Wijs de plug-in naar oMLX als eigen OpenAI-compatibele provider met **PDF altijd proberen** aan. De PDF verlaat je machine nooit. |
| **4. 🛠️ Programma van derden (de webversie van MinerU)** | PDF, Office, afbeeldingen | Gebruik de [online dienst MinerU Extractor](https://mineru.net/OpenSourceTools/Extractor) als je liever een scherm gebruikt dan een API-token te regelen. Zet het gedownloade `.md`-bestand in je kluis en lees het in als gewone Markdown-notitie. |
| **5. 🔌 PDF altijd proberen** | PDF | Voor elk ander OpenAI- of Anthropic-compatibel eindpunt dat bestandsdelen aanvaardt (Instellingen → LLM-configuratie → Geavanceerde LLM-parameters). Het eindpunt beslist; een weigering verschijnt als een melding in jouw taal. |
| **6. 🖼️ Afbeeldingen in Markdown** | Lokale `![[image.png]]` en `![alt](image.png)` in `.md` | Zet **Afbeeldingen in notities bekijken bij het inlezen** aan bij de geavanceerde instellingen. Elke lokale afbeelding wordt bekeken samen met de dichtstbijzijnde alinea's in Markdown. |

<details>
<summary>🔧 <strong>Pijplijn, begrensde cache, tokenlimieten & kanttekeningen bij Office-formaten</strong></summary>
<br/>

- **Grenzen van MinerU & levensduur van het token** — het token staat in SecretStorage en verloopt na ongeveer 90 dagen (een melding met `401` noemt de pagina om het te vernieuwen). De grenzen zijn 200 MB en 200 pagina's per PDF, en 256 MB en 10.000 bestanden per archief.
- **Afbeeldingen uit MinerU-archieven** — afbeeldingen uit MinerU-archieven worden opgeslagen in kluismappen op basis van een inhoudshash (tot 5 MB per afbeelding, 50 MB totaal, 50 bestanden), in de omgezette notitie gekoppeld, en overgeslagen of niet-opgeslagen afbeeldingen worden vermeld in het inleesrapport.
- **Grenzen voor afbeeldingen & controlebewijs** — afbeeldingen worden verstuurd in pakketten van 20 MiB met beeldmateriaal, met een grens van 10 MiB per afbeelding; afbeeldingen op het internet worden nooit opgehaald. Zet je **Beeldmateriaal van afbeeldingen op de bronpagina bewaren** aan, dan krijgt de bronpagina een uitklapbare auditsectie.
- **🗄️ Begrensde cache** — `.obsidian/plugins/karpathywiki/pdf-cache/` bewaart omgezette Markdown, met als sleutel de inhoudshash plus model plus versie van de omzetter; in totaal 100 MB, 1.000 onderdelen, 10 MB per onderdeel, waarbij het oudst gebruikte eerst verdwijnt.
- **📝 Hulpbestand in de kluis, als je dat wilt** — Instellingen → Configuratie van de wiki → Wikimap → **Omgezette Markdown in de kluis opslaan** schrijft `<basename>.pdf.md` naast de PDF (standaard uit; alleen de cache is de standaard).
- **🛡️ Letterlijke transcriptie in de prompt** — omzetten in OCR-stijl met markeringen als `[illegible]` en `[figure: ...]` tegen verzonnen inhoud; als een klein lokaal model het resultaat in een codeblok wikkelt, wordt dat opgeruimd voordat het in de cache gaat.
- **🔁 Letterlijke citaten op de bronpagina** — elke gegenereerde pagina `sources/<slug>.md` heeft een sectie *Genoemd in de bron*, gevuld met dezelfde letterlijke citaten die het extraheren per entiteit en concept al had vastgelegd, zodat het onderliggende document een controleerbare band met zijn brontekst heeft.
- **Kanttekening bij Office-formaten** — Obsidian toont `.docx`, `.xlsx` en `.pptx` niet zelf ([bestandsformaten](https://obsidian.md/help/file-formats)), dus de praktische route is: MinerU zet het bestand om naar `.md`, de plug-in leest dat `.md` in als wikipagina's, en het originele Office-bestand blijft staan om in te kijken. Wil je Office-bestanden in Obsidian kunnen bekijken, gebruik dan een plug-in als Pandoc Plugin, Docxer, Md Importer of Office Reader.

</details>

📖 Volledige uitleg per route (providers in de cloud, hardwareniveaus voor oMLX, MinerU installeren, offline EPUB-conversie met Pandoc/Calibre, de cache bijhouden) → **[docs/PDF-OCR-GUIDE.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/PDF-OCR-GUIDE.md)**

### 💬 Vragen en onderhoud

**Zoeken en antwoorden**

- 🧭 **PPR-cascade van vijf stappen** — Personalized PageRank over `[[wiki-link]]` geeft context die meerdere stappen door de graaf gaat (zie [Hoe het zoeken werkt](#-hoe-het-zoeken-werkt)).
- 🔤 **Scores die de tekst meenemen** — de snelle route weegt titel, aliassen, samenvatting en de tekst zelf met BM25F, zodat de langste tekst op een pagina de scorer bereikt. Veelvoorkomende woorden die door de hele tekst voorkomen krijgen minder gewicht; overeenkomsten op titel, alias en samenvatting blijven onveranderd. Het is de grootste verbetering in trefzekerheid die het project heeft doorgevoerd.
- 🧩 **Verwante lijsten met dubbel budget** — één knooppuntpagina kan de andere niet meer allemaal naar zich toe trekken. Lijsten worden bij elke schrijfactie herberekend met `RELATED_BUDGET` (`noteGrounded` + `crossSource`, bv. `standard: 5 + 3 = 8`) en limieten per niveau (`3 / 3 / 2 / 1`).
- 📏 **Adaptief antwoordbudget en dynamische afbeeldingen** — automatisch kiest standaard `64K` tokens voor cloudproviders en `8K` voor lokale runtimes (begrensd op het contextvenster van het model; expliciete waarden en `0` onbeperkt blijven voorgaan). Multimodale Query Wiki-modellen voegen relevante vault-afbeeldingen dynamisch binnen het budget toe en kalibreren op werkelijk tokengebruik. Vraagafbeeldingen worden verkleind, één keer per beurt opgehaald, en de eerste afbeelding die je expliciet opvraagt blijft volledig bewaard.
- 🔖 **Citaten in academische vorm** — elke bewering verwijst naar de wikipagina's waar hij vandaan komt; een citaat waarvan het doel niet kan worden gevonden, verschijnt als niet-geverifieerd in plaats van als dode koppeling. De composer groeit mee met je inhoud, en geschiedenis wissen wist ook het verslag.
- 🪟 **Zijpaneel rechts** — Query Wiki opent in een paneel rechts, zoals een copiloot, in plaats van in een venster midden op het scherm. De status van elke beurt gebruikt fijne streepjes, en de zwevende lijst met vragen is met het toetsenbord te openen.
- 🔁 **Opnieuw proberen na een fout, duidelijkere resultaten** — een mislukte beurt van Query Wiki toont een knop **Opnieuw proberen**, en daarmee blijft je bewerkte concept bewaard. Resultaten vermelden pagina's die buiten het budget vielen, toegevoegde afbeeldingen en of een visuele vraag terugviel op tekst.
- 🕸️ **Graafweergave met kleur per tag** — één opdracht opent Obsidians eigen graaf, gefilterd op je wikimap, met een kleurgroep per tag en aanbevolen `Forces` (`0.5 / 20 / 0.75 / 500`) alleen wanneer alle vier de schuifregelaars nog op fabrieksstand staan. Handmatige kleuren of krachten blijven behouden. `index.md` en `log.md` blijven buiten beeld omdat de grootte van een knoop het aantal koppelingen is: een index die naar elke pagina wijst maakt de graaf tot een ster waar niets aan te zien is.

**Onderhoud en herstel**

- 🔍 **Lintcontrole** — één opdracht vangt dubbelen, dode koppelingen, lege pagina's, verweesde pagina's, ontbrekende aliassen en tegenstrijdigheden. Hij noemt ook knooppunten waarvan de omgeving is uitgekristalliseerd: een knooppunt dat staat voor verbanden die de inhoud niet meer kan leggen.
- 🕰️ **Pagina's achter op de nieuwste versie van hun bron** — entiteit- en conceptpagina's leggen voor elke bron een versie vast. Wiki controleren noemt pagina's die een nieuwe inleesronde niet heeft bereikt (bijvoorbeeld een pagina waarvan het schrijven door lengte is afgebroken) onder **Pagina's uit een oudere versie van een bron**; pagina's met `reviewed: true` vallen daar ook onder. Verwijder na controle van een pagina de bijbehorende regel `source_revisions:`.
- ⚡ **Alles slim herstellen** — vraagt eerst om bevestiging en herstelt dan in de juiste volgorde: aliassen aanvullen → dubbelen samenvoegen → dode koppelingen herstellen → verweesde pagina's koppelen → lege pagina's aanvullen, met een rapport per fase.
- 🧷 **Dubbele pagina's samenvoegen vraagt eerst** — het venster toont maximaal 10 dubbele paren en meldt het als de lijst onvolledig is.
- 📊 **Paneel met de geschiedenis** — doorzoekbaar en te filteren overzicht van eerdere inleesrondes, lintrapporten en onderhoud.
- 🔄 **Wiki opnieuw opbouwen uit alle bronnen** — leest alle bronnen opnieuw met je huidige model en instellingen, herbouwt pagina's van één bron, voegt gedeelde pagina's samen en laat pagina's met `reviewed: true` ongemoeid (met aantallen vooraf).
- ♻️ **Bijgewerkte notities scannen en opnieuw opnemen** — vindt gewijzigde bronnen zonder LLM-aanroep tijdens de scan; daarna kies je in een lijst met vinkjes welke notities opnieuw worden ingelezen, en die gaan weer door de wachtrij, de voortgangsbalk en het rapportvenster.
- 🕒 **Planning op UTC-tijdvensters** — optionele keuzelijst (alleen zichtbaar bij automatisch volgen of periodieke lint) met ondersteuning rond middernacht en een daglimiet. Niet-tijdelijke fouten tellen mee voor de daglimiet, en een bestand wordt na 3 van zulke fouten verwijderd. Annuleer je een lopende geplande wachtrij, dan pauzeert de rest; open de wachtrij van de statusbalk en kies **Nu uitvoeren** om verder te gaan.
- 🗂️ **De wachtrij in één oogopslag** — staan er geplande bestanden te wachten, klik dan op de statusbalk om de wachtrij te openen, de wachtende bestanden, het volgende toegestane venster en het dagbudget te zien, en de wachtrij uit te voeren of te wissen.

[![Lintrapport van de wiki — de statusregel, de gevonden dode koppelingen en de knop die ze in één keer herstelt](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-08-lint-report.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-08-lint-report.webp)

<details>
<summary>⚙️ <strong>Controles die draaien voordat de provider de aanroep in rekening brengt & instellingen die een ronde bepalen</strong></summary>
<br/>

**Controles vóór de aanroep & terugvalopties**

- 🛡️ **Controle vóór het inlezen** — lege notities, notities met alleen spaties en notities met alleen frontmatter worden geweigerd voordat er een LLM-aanroep gebeurt; een zelfde inhoudshash vangt identieke bestanden op verschillende paden.
- 🚦 **Controle op kandidaten** — optioneel (`skipMentionOnlyCandidates`, standaard uit). Een kandidaat die alleen tussen haakjes, in een opsomming of in een korte lijstregel staat, valt af voordat hij een generatie en een dedup-aanroep kost. Het geldt alleen voor talen met een gemeten profiel; notities in een andere taal worden nooit stilzwijgend gefilterd.
- 🚧 **Dode koppelingen laten staan** — Instellingen → Geavanceerd → **Lege pagina's maken voor koppelingen die nergens heen gaan** (standaard aan). Zet je het uit, dan blijft een dode koppeling in elk lintrapport zichtbaar tot een echte bron hem definieert, in plaats van dat er een lege pagina ontstaat.
- 🔁 **Terug naar de oude rangschikking** — Instellingen → Geavanceerd → **Oude rangschikking bij vragen** gebruikt de vorige, met de hand afgestelde lineaire rangschikking in plaats van de standaard-rangschikking op basis van BM25F.

**Acht instellingen die een ronde bepalen**

Het meeste doet de plug-in zelf. Deze acht instellingen veranderen dat, en elk ervan is het antwoord op een fout die iemand tegenkwam:

| Instelling | Waar | Wat het verandert |
| --- | --- | --- |
| **Verzoeken om in te lezen streamen** | Geavanceerde instellingen tonen | `auto` streamt op mobiel; `always` en `never` forceren de keuze. Streamen houdt een lange inleesronde binnen de tijdslimiet van een provider. |
| **Niveau van redeneren** | Geavanceerde LLM-parameters | `default` / `low` / `medium` / `high`. De AI SDK vertaalt het niveau per provider, dus er komt geen handgeschreven providerveld aan te pas. |
| **Maximum aantal uitvoertokens per aanroep** | Geavanceerde LLM-parameters | Werkt beide kanten op: verhoog het als een redenerend model het budget uitgeeft voordat het schrijft, verlaag het om de kosten te begrenzen. Leeg vraagt het model naar zijn eigen grens. |
| **Contextvenster van het model** | Geavanceerde LLM-parameters | De bovengrens kan niet groter zijn dan het venster, dus een klein lokaal model krijgt nooit een getal dat het niet aankan. |
| **Gelijktijdige LLM-aanroepen** | LLM-configuratie | 1–20 aanroepen tegelijk. Hoger maakt een grote inleesronde eerder klaar; lager houdt een lokaal model binnen zijn geheugen. |
| **Focus bij het extraheren en Eisen aan de inhoud** | Geavanceerde instellingen tonen | Vrije tekst die in `schema/config.md` wordt gezet. Sturen wat het model extraheert zonder het schema met de hand te bewerken. |
| **Uitvoermodus en redeneren per stap** | Geavanceerde LLM-parameters | Overschrijf de tekstmodus of het niveau van redeneren voor één stap — extraheren, samenvoegen, vragen — zonder de andere te raken. |
| **Uitgesloten bestanden** | de lijst van Obsidian zelf | Een map inlezen, het volgen van bestanden en het automatische pad respecteren de uitsluitingen die je in Obsidian instelt. |

</details>

### 🦙 Lokaal eerst

- 🖥️ **Ollama, LM Studio, OpenRouter, een eigen eindpunt** — direct bruikbaar. Lokale modellen werken goed voor vragen (met kleinere contextvensters); inlezen op een kluis van 2.000 pagina's vraagt meestal een model in de cloud met een lange context.
- 📄 **Volledig lokale PDF-OCR op Apple Silicon** — zie [Documenten, PDF en afbeeldingen inlezen](#-documenten-pdf-en-afbeeldingen-inlezen) hierboven.
- 🔐 **ChatGPT Plan (Codex OAuth)** — op de desktop via een lokale terugkoppeling, op mobiel met een eenmalige code; inloggegevens staan alleen in de SecretStorage van Obsidian.

### 🌐 Taal

- 🌍 **14 talen in de interface** — Engels, 简体中文, 繁體中文, 日本語, 한국어, Deutsch, Français, Español, Português, Italiano, Русский, Nederlands, Polski, ไทย. De taal van de interface en de taal van de wiki-uitvoer staan los van elkaar — je wiki kan Chinees zijn terwijl de interface Engels is.
- 📚 **14 talen voor de wiki-uitvoer** — dezelfde reeks; te kiezen in Instellingen → Configuratie van de wiki, plus de optie *Zelf invullen* voor eenmalige vragen.
- **Alle teksten per taal vertaald** — elk label, elk venster en elke melding. Een andere taal toevoegen gebeurt door bijdragers (PR #159 is het voorbeeld).

[![Taal van de interface en taal van de wiki-uitvoer zijn twee aparte instellingen, dus een Chinese wiki kan achter een Nederlandse interface draaien](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-06-language-settings.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-06-language-settings.webp)

### 📝 Frontmatter-sleutels die de plug-in leest

Deze sleutels in je eigen notities veranderen wat de inname doet. Ze zijn allemaal optioneel, en een notitie zonder deze sleutels gedraagt zich precies zoals voorheen.

| Sleutel | Vorm | Wat de plug-in ermee doet |
| --- | --- | --- |
| `aliases` | lijst | Andere titels waarop de notitie reageert. Ze gaan mee naar de `sources/`-pagina van de notitie en tellen mee bij de vraag of het onderwerp van de notitie al een pagina heeft. |
| `tags` | lijst | Worden voorgesteld als `domains:` op de pagina die voor het onderwerp van de notitie zelf wordt geschreven. |
| `language` | tekenreeks | De taal van de notitie. Wijkt die af van je wiki-uitvoertaal, dan slaat de plug-in de controle over die namen weglaat die een tekst alleen noemt — die namen zijn vertalingen. |
| `sourceLemma` | `false` | Voorkomt de pagina die de inname anders voor de bestandsnaam van de notitie zou maken. |

**Waarom `sourceLemma: false` bestaat.** De inname schrijft een pagina voor het onderwerp van een notitie, omdat extractie vastlegt wat een tekst noemt, niet waarover hij gaat. Bij `Klotho.md` klopt dat, bij `2026-06-01 overleg.md` of een geknipt artikel niet: de bestandsnaam noemt een container, niets zal er ooit naar linken, en de pagina is er een die je niet hebt gevraagd. Zet de sleutel in zulke notities. Elke notitie zonder blijft ongewijzigd.

---

## 🌐 Ecosysteem

De plug-in werkt samen met de rest van je Obsidian-opstelling — elk programma hieronder sluit aan op de graaf van `[[wiki-link]]`s zonder dat je code hoeft aan te passen.

- 📄 **[MinerU voor meerdere formaten](https://mineru.net/apiManage/docs)** — wat eerst een aparte stap op de opdrachtregel of in een scherm was, is nu een schakelaar in de plug-in; zie [Documenten, PDF en afbeeldingen inlezen](#-documenten-pdf-en-afbeeldingen-inlezen). De [online dienst van MinerU](https://mineru.net/OpenSourceTools/Extractor) en [MinerU zelf gehost](https://github.com/opendatalab/mineru) worden ook ondersteund.
- 🕸️ **Grafiekweergave van Obsidian** — open de gewone grafiek op elke wikipagina; elke `[[wiki-link]]` wordt een knooppunt en elke koppeling terug een verbinding. Ingebouwd, zonder extra omvang. De opdracht **Geconfigureerde LLM Wiki-graaf weergeven** opent dezelfde weergave, al gefilterd op je wikimap, gekleurd per tag en met duidelijkere standaardkrachten.

  [![De grafiekweergave van Obsidian na de opdracht "Geconfigureerde LLM Wiki-graaf weergeven": gefilterd op je wikimap, gekleurd per tag](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-05-graph-view.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-05-graph-view.webp)

- ✂️ **[Obsidian Web Clipper](https://obsidian.md/clipper)** — de officiële uitbreiding voor de browser. Bewaar webpagina's (artikelen, blogposts, Reddit-threads, Hacker News, onderzoeksartikelen, YouTube-transcripties) in elke map van je kluis en gebruik daarna **Een map inlezen** om entiteiten en concepten in één keer eruit te halen.
- 📊 **[Dataview](https://github.com/blacksmithgu/obsidian-dataview)** — ondervraag de wiki als een database met DQL (`LIST FROM "wiki/entities" WHERE contains(tags, "person")`) of met de JS-API. De plug-in schrijft op elke pagina gewone frontmatter (`tags:`, `type:`, `aliases:`).
- 🌿 **Git** — houd je kluis in versiebeheer met welke Git-client dan ook. Omdat de plug-in je bronbestanden nooit herschrijft en alleen onder `wiki/` schrijft, scheidt `git diff` jouw werk netjes van wat de LLM maakte.
- 🎞️ **[Marp Slides](https://github.com/samuele-cozzi/obsidian-marp-slides)** — maak van elke wikipagina een presentatie via Marp-frontmatter (`marp: true`).
- 🖼️ **Canvas** — sleep wikikaarten op het oneindige canvas van Obsidian om studiegidsen, mindmaps of overzichten van je onderzoek samen te stellen uit `[[wiki-links]]`.

---

## 🔍 Hoe het zoeken werkt

De meeste plug-ins voor "zoeken met AI" hakken je notities in brokstukken en stoppen die in een vectordatabase. Dat doen we niet. [Karpathy's bezwaar tegen RAG](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f) is dat zo'n hakken in brokstukken de LLM niet meer over je hele kennisgraaf kan laten redeneren — en dat bezwaar houdt in de praktijk stand. In plaats daarvan lopen we door de graaf die je al onderhoudt door `[[wiki-links]]`s te schrijven.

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

### De 5 stappen waarin de beginpunten worden gekozen

Als je vraagt *"Wie heeft Microsoft opgericht?"*, doorloopt Query Wiki 5 stappen voordat er een antwoord wordt gemaakt:

1. **Snelle lexicale route** — BM25F over elke titel van een entiteit of concept, over aliassen, samenvatting en de tekst zelf, met verzadiging per veld en IDF over een echte tabel van documentfrequenties. Gratis, direct, en de selectiestap voor alles wat volgt.
2. **Trefwoorden door de LLM** — de LLM stelt 8–12 trefwoorden in meerdere talen voor op basis van je vraag (synoniemen, afkortingen en termen die nauwelijks in je vraag voorkomen, in één LLM-aanroep).
3. **Lokaal zoeken in de tekst** — elk voorgesteld trefwoord wordt lokaal opnieuw vergeleken met titels, aliassen en stukken tekst. Geen extra LLM-aanroep; dit vult de trefzekerheid aan, ook als de tekst ruis bevat.
4. **Terugval op de kennisbank via de LLM** — als de lexicale route en het zoeken met trefwoorden weinig opleveren, neemt de LLM de beste N kandidaten nog één keer semantisch door tegen de hele wiki.
5. **Uitbreiding over de graaf met PPR** — Personalized PageRank (Haveliwala 2002) over de graaf van `[[wiki-link]]`s, vertrekkend van de gekozen beginpunten. Zo krijg je context die meerdere stappen door de graaf gaat: *"Bill Gates"* → *"Microsoft"* → *"concurrenten"*, niet alleen een titel die letterlijk overeenkomt.

De reeks stopt bij de stap die genoeg oplevert — geen vaste kosten voor 5 stappen, geen LLM-aanroepen als de lexicale route volstaat, en een semantische terugval alleen als de lexicale route plus het zoeken met trefwoorden niet genoeg is.

Het zoeken is ook sneller en gebruikt minder geheugen: in een grote kluis duurt de eerste vraag ongeveer half zo lang en kost hij ongeveer half zoveel geheugen, en vervolgvragen blijven snel. Sommige vragen geven andere resultaten dan de vorige release, en treffers op zeldzame woorden zijn toegenomen.

### De vraag uitbreiden, en de weg terug

Als de reeks de graaf bereikt, wordt de vraag twee keer uitgebreid voordat de beginpunten worden gekozen: eerst met de termen van de wiki zelf, daarna met termen die de LLM voorstelt. De uitgebreide termen wegen samen hoogstens half zoveel als de oorspronkelijke vraag, zodat een zeldzaam woord of een vraag met één titel niet wordt overspoeld door een grote set uitbreidingstermen. Als die grens wordt bereikt, komen latere kandidaatpagina's uit de uitbreidingsronde zonder de grens, zodat verwante pagina's niet allemaal worden weggedrukt.

De wijziging lost de belangrijkste problemen op bij vragen met een exacte titel en zeldzame woorden. Er is een prijs: bij het bereiken van de grens loopt er één extra lokale zoekactie, en bij het budget van 8K voor lokale modellen kunnen de toegevoegde pagina's wegvallen. Uitbreiding maakt niet elke vraag beter: een paar soorten vragen blijven zwak, bijgehouden in [Issue #1255](https://github.com/GD4AI/obsidian-llm-wiki/issues/1255).

Als je resultaten slechter zijn dan in de vorige release, open dan **Oude rangschikking bij vragen** onder `Instellingen → Geavanceerde instellingen tonen` om terug te gaan naar de vorige manier van rangschikken.

### Personalized PageRank op schaal

We gebruiken Monte Carlo PPR (Fogaras 2005) — 3.000 willekeurige wandelingen van elk 50 stappen — met de regel voor doodlopende paden uit Haveliwala 2002. De kosten zijn $O(K \times L)$ ($K$ = wandelingen, $L$ = stappen per wandeling) en hangen niet af van het aantal pagina's, dus een kluis van 2.000 pagina's heeft dezelfde wachttijd als een van 200.

`PPR @5 = 27.1%` tegenover een pure-kNN-baseline van `24.1%` op een kluis van het project. Het corpus is niet openbaar, dus lees het getal als de vergelijking die het project voor zichzelf heeft gemeten, niet als een bewering over jouw kluis; `tools/dev-instrument/run-recall-harness.mjs` is het programma waarmee de trefzekerheid op een kluis wordt gemeten.

### Waarom geen embeddings

We hebben de route met embeddings met opzet afgewezen in [Issue #175](https://github.com/GD4AI/obsidian-llm-wiki/issues/175). Het signaal zit al in de graaf — elke `[[wiki-link]]` is een met de hand gelegde verbinding *"deze horen bij elkaar"* — en de meeste providers die we ondersteunen (Ollama, LM Studio, Anthropic, Bedrock, Kimi, GLM, MiniMax) hebben helemaal geen `/v1/embeddings`-eindpunt. Een embeddingmodel toevoegen zou een download per pagina, een adapter per provider en nul winst in trefzekerheid betekenen.

---

## 🤖 Modellen

Vijftien providers bij naam, plus elk OpenAI- of Anthropic-compatibel eindpunt. De volledige keuzetabel — cloud, lokaal, OCR, kwantisatie, hardware — staat in **[docs/MODEL-GUIDE.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/MODEL-GUIDE.md)** en is gecontroleerd tegen [models.dev](https://models.dev/).

- **Topmodellen in de cloud** — Anthropic, OpenAI, Google Gemini, xAI Grok, Moonshot Kimi, Zhipu GLM, MiniMax. Anthropic, OpenAI en Gemini lezen PDF's meteen als bestandsdeel.
- **Budget en modellen met open gewicht** — DeepSeek, Alibaba Qwen, Step, Tencent Hunyuan, Xiaomi MiMo, Google Gemma.
- **Zakelijk** — AWS Bedrock (varianten voor Anthropic en OpenAI, met API-sleutel, SSO of IAM) en ChatGPT Plan via Codex OAuth.
- **Lokaal en gateways** — Ollama, LM Studio, OpenRouter, Anthropic-compatibele gateways.

### Waar het op aankomt

- 🧠 **Contextvenster van 200K tokens of meer** voor kluizen met meer dan ongeveer 500 pagina's. Onder 200K kan de reeks eerdere stappen laten vallen om binnen het venster te passen.
- ⚖️ **Het volgen van instructies weegt zwaarder dan ruwe intelligentie** bij het extraheren — kies een model dat de sjabloon van het schema volgt, niet alleen het hoogste cijfer op een ranglijst.
- 🔌 **Een embedding-eindpunt is niet nodig** — we gebruiken geen embeddings. Een provider zonder `/v1/embeddings` werkt zonder problemen.
- 🦙 **Lokaal voor vragen, cloud voor inlezen** — inlezen op een kluis van 2.000 pagina's vraagt meestal een model in de cloud met een lange context; een lokaal model met 262K dekt de meeste vragen.
- 🔧 **Eigen headers & een stream die veerkrachtig is** — elke provider heeft een vrij tekstveld voor eigen headers onder de basis-URL (met een voorinstelling voor OpenCode en een variant voor `/v1/responses`). Wordt een cross-origin verzoek op de desktop geweigerd, dan herhaalt de stream het verzoek over `node:https` in plaats van terug te vallen op een gebufferd antwoord.

<details>
<summary>🔐 <strong>Grenzen van de aanmelding bij providers: Codex OAuth & AWS Bedrock (API Key / SSO / IAM)</strong></summary>
<br/>

### Anthropic vs OpenAI vs Codex OAuth — het zijn verschillende providers

- **Anthropic (en de Bedrock-variant)** — een API-sleutel van het Anthropic-platform, apart gefactureerd.
- **OpenAI** — een API-sleutel van het OpenAI-platform, apart gefactureerd.
- **ChatGPT Plan (Codex OAuth)** — een experimentele, aparte provider die na aanmelden via de browser of met een eenmalige code gebruikmaakt van het Codex-tegoed waar je recht op hebt; de beschikbaarheid volgt de regels van OpenAI Codex over aanmelden en tegoed, niet de naam van je plan. Dit is een koppeling met Codex van derden, geen partnerschap met OpenAI en geen algemene ChatGPT-API.

### AWS Bedrock — drie manieren van aanmelden

Instellingen → LLM-configuratie → Bedrock (Anthropic / OpenAI) ondersteunt drie manieren van aanmelden en vraagt alleen om de gegevens die die manier nodig heeft:

- **API-sleutel** — de route met een bearer-token; aanbevolen voor wie al een Bedrock-API-sleutel gebruikt.
- **SSO** — de aanmeldstroom met een code van IAM Identity Center. Klik op **Aanmelden met AWS SSO** en plak de verificatiecode in de browser. De plug-in ruilt het SSO-token in SecretStorage om voor tijdelijke rolgegevens en ondertekent elk verzoek met een zelfgebouwde SigV4-implementatie (de AWS-SDK wordt niet toegevoegd).
- **IAM** — vaste toegangssleutels voor omgevingen zonder SSO (CI, geplande batchtaken), bewaard in SecretStorage en in het geheugen onthouden.

Alle drie de manieren volgen dezelfde regel van Obsidian voor SecretStorage (geen inloggegevens in `data.json`, logboeken of documentatie) en gebruiken alle drie een zelfgebouwde OIDC- en SigV4-implementatie, zonder de AWS-SDK.

</details>

📖 Volledige kiestabel (cloud + lokaal + OCR voor PDF + Codex OAuth + kwantisatie + hardwareniveaus) → **[docs/MODEL-GUIDE.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/MODEL-GUIDE.md)**

---

## ❓ Veelgestelde vragen

### Wat doet de plug-in eigenlijk?

Kies een notitie, een map of een selectie: de LLM haalt entiteiten en concepten eruit en schrijft een onderling gekoppelde wiki met `[[bidirectional links]]` onder `wiki/`. Stel een vraag en het antwoord komt uit die pagina's, met bronvermelding. Je oorspronkelijke notities worden nooit aangepast.

### Is mijn bestaande wiki veilig bij upgrades?

✅ Achterwaarts compatibel sinds v1.0.0. Zet `reviewed: true` op een pagina om hem tegen overschrijven te beschermen. Upgrades herschrijven je kluis nooit, en het omzetten van PDF's is standaard alleen via de cache, tenzij je zelf hulpbestanden in de kluis aanzet. Entiteit- en conceptpagina's slaan nu een extra veld `source_revisions:` op; oudere pagina's laden zoals voorheen, zonder migratie.

### Hoe verschilt dit van een RAG-chatbot?

Geen hakken in brokstukken, geen embeddings, geen vectordatabase. Personalized PageRank loopt over de graaf van `[[wiki-link]]`s die je al onderhoudt, en dat geeft context die meerdere stappen door de graaf gaat, zonder kosten voor embeddings.

### Hoe houd ik de kosten van de API in de hand?

Gebruik de hoeveelheid Grof of Minimaal bij het in één keer inlezen. Bestanden die al ingelezen zijn, worden automatisch overgeslagen. Automatisch onderhoud staat standaard uit, en de lintcontrole toont precieze aantallen voordat er iets wordt hersteld — er wordt niets betaald zonder jouw toestemming. Sommige prompts hergebruiken de cache van de provider om kosten en wachttijd van herhaalde aanroepen te verlagen: Anthropic cachet langere systeemprompts, en ook rechtstreekse officiële OpenAI-eindpunten proberen de cache te hergebruiken. Niet elk herhaald verzoek krijgt een cachetreffer.

### Hoe stop ik een lopende handeling?

Klik op de statusbalk (er staat *"Bezig met inlezen... klik om te stoppen"*) of gebruik `Cmd+P` / `Ctrl+P` → **"Inlezen stoppen"**. Het stopt netjes aan het begin van de volgende ronde. Wordt een lopende uitvoering van de geplande wachtrij geannuleerd, dan pauzeert de resterende wachtrij tot je hem vanaf de statusbalk opent en **Nu uitvoeren** kiest.

### Waar kan ik hulp krijgen?

[GitHub Issues](https://github.com/GD4AI/obsidian-llm-wiki/issues) voor fouten · [GitHub Discussies](https://github.com/GD4AI/obsidian-llm-wiki/discussions) voor vragen en wensen · de ontwikkelaarsconsole (`Ctrl+Shift+I` / `Cmd+Option+I`) voor de logboeken van de plug-in.

---

## 🔒 Privacy

Deze plug-in staat in de Obsidian Community Plugin Market en wordt automatisch beoordeeld op veiligheid en rechten.

- 🚫 **Geen eigen backend, geen telemetrie, geen verzameling van gegevens.** Het is gewone lokale software die in Obsidian draait. De plug-in heeft geen server en meldt niets aan wie dan ook.
- 🔐 **Netwerktoegang is optioneel en expliciet.** Die bestaat alleen om diensten te bereiken die je zelf instelt: je LLM-provider en, als je de MinerU-backend voor documenten aanzet, `mineru.net`. Dat tweede is de uitzondering die genoemd moet worden: het stuurt het document naar een rechtsgebied dat je niet hebt gekozen en waar geen bewaartermijn is gepubliceerd. [Waar je document wordt verwerkt](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/PDF-OCR-GUIDE.md#-where-your-document-is-processed) noemt elke route en waar het bestand heen gaat.
- 📁 **Toegang tot bestanden in de kluis** wordt uitsluitend gebruikt voor het beheer van de wiki (notities lezen, pagina's maken onder `wiki/`, dode koppelingen zoeken, dubbelen herkennen). De plug-in past je bronbestanden nooit aan.
- 📋 **Toegang tot het klembord** wordt alleen gebruikt door de knop "Kopiëren" in het zijpaneel van Query Wiki, en alleen als je erop klikt.
- 🛡️ **Kleinere kans op promptinjectie** — inhoud van notities, wikipagina's, de gespreksgeschiedenis en gevonden pagina's worden als gegevens gemarkeerd, niet als instructies, voordat ze in een modelprompt belanden.

Wil je alles lokaal houden, gebruik dan **Ollama** of **LM Studio**. Met een lokale provider verlaat je data je machine nooit.

---

## 💖 Steun

Karpathy LLM Wiki is gratis, draait volledig bij jou en heeft geen eigen backend. Als het een vast onderdeel van je werkwijze is geworden:

- ☕ **[Steun me met een Ko-fi](https://ko-fi.com/greenerdalii)** — één keer of per maand
- 💳 **[Een fooi via PayPal](https://paypal.me/greenerdalii)** — één keer
- ⭐ **[Geef de repository een ster](https://github.com/GD4AI/obsidian-llm-wiki)** — helpt anderen het project te ontdekken

Dank aan de volgende mensen voor hun steun aan het project:

[@jameses-cyber](https://github.com/jameses-cyber), [@issaqua](https://github.com/issaqua), Dikson Choi, John, Peter

---

### 🛠️ Meewerken

Foutmeldingen en pull-requests zijn allebei welkom. [CONTRIBUTING.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/CONTRIBUTING.md) beschrijft de build, de testronde en de controles die een wijziging moet doorstaan; [CODE_OF_CONDUCT.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/CODE_OF_CONDUCT.md) is kort. [ROADMAP.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/ROADMAP.md) laat zien wat er gepland staat, en [CHANGELOG.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/CHANGELOG.md) legt vast wat er is uitgebracht.

**Zelf bouwen:** `pnpm install`, `pnpm build:dev`, `pnpm gate:1` — dat laatste is lint, controle van de architectuur, typecontrole, build, tests en CSS-lint in één opdracht. `tools/dev-instrument/` is het meetinstrument voor ontwikkelaars: het draait de echte `WikiEngine.ingestSource` op een map op schijf zonder Obsidian-runtime en toont per taak het tokenverbruik en de tijd; daar komen de prestatiecijfers in het changelog vandaan. De opdrachtregelversie voor gebruikers staat in een zusterrepository — `npm i -g karpathywiki-cli`.

## 🔭 Andere projecten

- **[obsidian-llm-wiki-cli](https://github.com/green-dalii/obsidian-llm-wiki-cli)** — dezelfde `WikiEngine` zonder scherm: `npm i -g karpathywiki-cli`, daarna `karpathywiki-cli ingest --sources <path> --wiki <path> --provider <id> --key <key>`.
- **[pi-shift-router](https://github.com/green-dalii/pi-shift-router)** — een router per taak voor [pi-coding-agent](https://github.com/earendil-works/pi): een kleine keurder bepaalt bij elke beurt of die routine is of gevolgen heeft, en het gekozen niveau bepaalt het model, de hulpmiddelen en de volgorde van terugvallen. MIT. → [shiftrouter.greenerai.top](https://shiftrouter.greenerai.top/)
- **[dsh-shift-router](https://github.com/green-dalii/dsh-shift-router)** — hetzelfde ontwerp voor de runtime van [dsh-coding-agent](https://github.com/earendil-works/dsh). MIT.
- **[dsh-plugin-dev-skill](https://github.com/green-dalii/dsh-plugin-dev-skill)** — de werkwijze voor Obsidian-plug-ins aan de DSH-kant: zet een werkomgeving op, stuurt een rood-groen-cyclus, draait dezelfde kwaliteitscontroles als deze repository en laat een `feat/*`- of `fix/*`-branch achter die klaar is voor uitgifte.

---

## 📜 Licentie en dank

Apache License, Version 2.0 — zie [LICENSE](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/LICENSE), [NOTICE](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/NOTICE) en [THIRD-PARTY-NOTICES.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/THIRD-PARTY-NOTICES.md).

**Gebouwd op:**

- 💡 [Andrej Karpathy's LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f) — het oorspronkelijke idee
- 🛠️ [Obsidian Plugin API](https://docs.obsidian.md/Plugins/Getting+started/Build+a+plugin)
- 🔌 [Vercel AI SDK v7](https://ai-sdk.dev/) (`@ai-sdk/openai`, `@ai-sdk/anthropic`, `@ai-sdk/openai-compatible`) via `requestUrl` van Obsidian
- 🧮 [Personalized PageRank (Haveliwala 2002)](https://www-cs.stanford.edu/~taherh/papers/topic-sensitive-pagerank-tkde.pdf) en [Monte Carlo PPR (Fogaras 2005)](https://www.cs.cmu.edu/~dpelleg/download/pagerank.pdf) — de algoritmen voor het zoeken

**Onderhouders:** [@green-dalii](https://github.com/green-dalii) (auteur) · [@DocTpoint](https://github.com/DocTpoint) (medeonderhouder sinds september 2026)

[![Star History Chart](https://api.star-history.com/chart?repos=GD4AI/obsidian-llm-wiki&type=timeline&legend=bottom-right&sealed_token=Xa2Oeo4ZXfP48muFa_nEj7wrUaENRLnE0bXSZM7EKTUhHHlmnDFmmxSW80NS8-kXm4kDDMbdzkrZ0MtcqUcmAxB1a1FVVmIIimncTWL9Zg7Ms7j8gnjdCpd0-SyvSc5ubCtUB2zkqtn_V4alrEi7UbBpTlNTdHPva_Vuar5lx9d-ousGG-zhpUk3cGaw)](https://www.star-history.com/?repos=GD4AI%2Fobsidian-llm-wiki&type=timeline&legend=bottom-right)
