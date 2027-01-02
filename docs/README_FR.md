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

[![Bannière du plugin Karpathy LLM Wiki — un réseau de pages wiki reliées entre elles, construites à partir de vos notes Obsidian](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/llm_wiki_banner.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/llm_wiki_banner.webp)

# 🧠 Plugin Karpathy LLM Wiki pour Obsidian

Un plugin Obsidian qui transforme vos notes et vos documents en une base de connaissances connectée et interrogeable — l'idée du [Karpathy LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f), intégrée dans l'éditeur où vous écrivez déjà.

**Recherche par graphe sans embedding • Ingestion native PDF, images et Office • 15+ fournisseurs LLM • 14 langues • Local d'abord et aucun backend**

[![Version](https://img.shields.io/github/v/release/GD4AI/obsidian-llm-wiki?style=flat-square)](https://github.com/GD4AI/obsidian-llm-wiki/releases/latest)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue?style=flat-square)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/LICENSE)
[![Obsidian](https://img.shields.io/badge/obsidian-1.11.4%2B-purple?style=flat-square)](https://community.obsidian.md/plugins/karpathywiki)
[![Languages](https://img.shields.io/badge/languages-14-informational?style=flat-square)](#-langue)
[![Providers](https://img.shields.io/badge/providers-15%2B-cyan?style=flat-square)](#-modèles)
[![Downloads](https://img.shields.io/badge/dynamic/json?logo=obsidian&color=483699&label=downloads&query=%24%5Bkarpathywiki%5D.downloads&url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json&style=flat-square)](https://community.obsidian.md/plugins/karpathywiki)
[![Release Obsidian plugin](https://github.com/GD4AI/obsidian-llm-wiki/actions/workflows/release.yml/badge.svg)](https://github.com/GD4AI/obsidian-llm-wiki/actions/workflows/release.yml)

[English](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/README.md) | [简体中文](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_CN.md) | [繁體中文](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_ZH-Hant.md) | [日本語](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_JA.md) | [한국어](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_KO.md) | [Deutsch](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_DE.md) | **Français** | [Español](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_ES.md) | [Português](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_PT.md) | [Italiano](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_IT.md) | [Русский](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_RU.md) | [Nederlands](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_NL.md) | [Polski](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_PL.md) | [ไทย](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_TH.md)

[Site officiel](https://llmwiki.greenerai.top/) | [Marketplace Obsidian](https://community.obsidian.md/plugins/karpathywiki) | [Blog](https://llmwiki.greenerai.top/blog/) | [Discussions](https://github.com/GD4AI/obsidian-llm-wiki/discussions)

🤔 [Pourquoi ce plugin ?](#-pourquoi-ce-plugin-) | 🚀 [Démarrage rapide](#-démarrage-rapide) | ✨ [Fonctionnalités](#-fonctionnalités) | 🌐 [Écosystème](#-écosystème) | 🔍 [Fonctionnement de la recherche](#-fonctionnement-de-la-recherche) | 🤖 [Modèles](#-modèles) | ❓ [FAQ](#-faq) | 🔒 [Confidentialité](#-confidentialité)

[![Ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/H7V1228WMD)

</div>

---

<p align="center">
  <a href="https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-01-before-after.webp">
    <img src="https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-01-before-after.webp" alt="À gauche la note d'origine, à droite la page que l'ingestion en a tirée — propriétés, description et concepts liés" width="860" />
  </a>
  <br/>
  <em><b>À gauche :</b> votre note d'origine, intacte. <b>À droite :</b> la page wiki reliée que l'ingestion en a tirée — propriétés, alias, description et concepts liés.</em>
</p>

## 🤔 Pourquoi ce plugin ?

Vous prenez des notes. Elles restent dans des dossiers. Retrouver ce qui se relie à quoi suppose de se souvenir de fils oubliés depuis des mois.

D'autres réimplémentations open source de l'idée LLM Wiki de Karpathy existent — mais aucune ne s'installe comme un plugin Obsidian en un clic. La plupart sont des outils en ligne de commande, des skills Claude Code ou des applications de bureau séparées ; celle-ci tourne dans Obsidian — Graph View, ruban et palette de commandes compris.

### Trois choix assumés, pas des accidents

- 🪟 **Obsidian est l'environnement d'exécution.** Pas de terminal, pas d'application séparée, pas de Docker, pas de Python. Vous installez depuis les plugins communautaires, vous cliquez sur l'ingestion, et le wiki vit dans votre coffre dès la première seconde. Le Graph View natif d'Obsidian dessine votre graphe de `[[wiki-link]]` — intégré, zéro octet de bundle en plus.
- 🧭 **Propre et autonome.** Aucune dépendance : pas de modèle d'embedding, pas de base vectorielle, pas de paquet pip. Un seul plugin lit vos notes, parle à un LLM et écrit des pages dans votre coffre.
- 🔌 **Le modèle que vous payez déjà.** Anthropic, Bedrock, OpenAI, ChatGPT Plan (Codex OAuth), Gemini, DeepSeek, Qwen, Grok, Kimi, GLM, MiniMax, Step, Hunyuan, MiMo, Gemma, Ollama, LM Studio, OpenRouter, un endpoint compatible avec Anthropic, un endpoint personnalisé — quinze fournisseurs et plus, et aucun n'a besoin d'un endpoint d'embedding.

### Vos notes d'origine ne sont jamais touchées

Le plugin considère vos dossiers existants comme **strictement en lecture seule**. Tout ce qu'il crée vit dans un dossier `wiki/` dédié — facile à inspecter, à interroger avec Dataview, ou à séparer dans `git diff` :

```text
your-vault/
├── notes/                       # 🔒 Strictement en lecture seule — jamais modifiées ni réécrites
│   ├── machine-learning.md
│   └── attention-paper.pdf
└── wiki/                        # ✨ Généré et entretenu par le plugin
    ├── index.md                 # Répertoire des pages et des alias, tenu à jour automatiquement
    ├── sources/                 # Résumés de sources + citations verbatim issues du texte source
    ├── entities/                # Personnes, organisations, produits, événements
    └── concepts/                # Théories, méthodes et termes reliés par [[wiki-links]]
```

### À qui il s'adresse

- **Vous voulez une installation en 5 minutes.** Plugins communautaires → choisissez un fournisseur → ingérez une note. Les pages wiki apparaissent dans `wiki/` en quelques secondes, sans ligne de commande, sans Python et sans base vectorielle à monter d'abord.
- **Vous voulez des réponses tirées de vos propres notes**, chaque réponse citant les pages dont elle vient. Ollama ou LM Studio gardent tout l'appel sur votre machine.
- **Vous écrivez ou lisez dans l'une des 14 langues.** L'interface et la sortie du wiki sont indépendantes : un wiki en chinois derrière une interface en anglais est une configuration prise en charge.
- **Vous voulez tout entretenir en un clic.** La vérification du wiki et la réparation intelligente de tout gardent les doublons, les liens morts et les pages orphelines sous contrôle. Vous n'avez rien à reprendre à la main, page par page.

*Ce plugin n'est pas pour vous* si vous cherchez un remplacement généraliste de ChatGPT, du RAG sur des corpus externes comme Confluence ou arXiv, ou un service hébergé avec collaboration d'équipe. Les réponses viennent de votre coffre, l'ingestion couvre votre coffre plus des fichiers autonomes, et il n'y a aucun backend à partager.

<details>
<summary>📊 <strong>Comment nous nous comparons aux implémentations LLM Wiki en ligne de commande et de bureau</strong></summary>
<br/>

| | Karpathy LLM Wiki (ce plugin) | nashsu / llm_wiki | SamurAIGPT / llm-wiki-agent | atomicstrata / llm-wiki-compiler |
| --- | --- | --- | --- | --- |
| **Mode de livraison** | ✅ Plugin Obsidian en un clic | 🟡 Application de bureau Tauri | 🟡 Skill Claude Code / Codex / OpenCode / Gemini CLI | 🟡 Pipeline en ligne de commande TypeScript |
| **Dépendances** | ✅ Aucune — le plugin seul | 🟡 Runtime Python + sqlite | 🟡 Runtime Claude Code / Codex / OpenCode | ❌ Modèle d'embedding + base vectorielle (selon leur documentation) |
| **i18n (interface + sortie wiki)** | ✅ 14 langues | 🟡 EN / 中文 | ❌ EN seulement | ❌ EN seulement |
| **Fournisseurs LLM** | ✅ 15+ (Anthropic, OpenAI, Bedrock, Gemini, DeepSeek, Qwen, Grok, Kimi, GLM, MiniMax, Step, Hunyuan, MiMo, Gemma, Codex OAuth, Ollama, LM Studio, OpenRouter, Anthropic-Compatible, …) | 🟡 Compatible OpenAI | 🟡 Abonnement via Claude Code / Codex | 🟡 Compatible OpenAI |
| **Pipeline de recherche et de requête** | ✅ PPR + Monte Carlo sur le graphe `[[wiki-link]]` | 🟡 Décroissance à 2 sauts (heuristique à 4 signaux) | 🟡 Détection de communautés de Louvain | 🟡 BM25 + sémantique sur des fragments |
| **Visualisation du graphe** | ✅ Graph View natif d'Obsidian (intégré, zéro octet en plus) | 🟡 sigma.js + graphology maison dans l'application | 🟡 graph.html avec vis.js (fichier séparé) | ❌ Visionneuse web en lecture seule |
| **Formats ingérés** | ✅ Markdown + PDF + images + Office (DOCX/PPTX/XLSX) — un seul réglage bascule entre le PDF natif (Anthropic / OpenAI / Bedrock / Gemini) et le backend multi-format MinerU intégré | 🟡 Markdown + PDF | 🟡 Markdown et fichiers de code seulement | 🟡 Markdown seulement |

</details>

---

## 🚀 Démarrage rapide

**Prérequis :** Obsidian 1.11.4 ou plus récent, sur ordinateur ou mobile. Rien d'autre — ni Node, ni Python, ni conteneur. Votre propre clé API, ou un modèle local sans aucune clé ; les identifiants vivent dans Obsidian SecretStorage, d'où ce plancher de 1.11.4.

1. **Installez.** Obsidian → Paramètres → Plugins communautaires → Parcourir → recherchez « Karpathy LLM Wiki » → Installer → Activer. Vous pouvez aussi ouvrir la [page du plugin communautaire](https://community.obsidian.md/plugins/karpathywiki) et cliquer sur **Ajouter à Obsidian**.

   [![Le plugin Karpathy LLM Wiki installé et activé dans la liste des plugins communautaires d'Obsidian](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-02-install.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-02-install.webp)

2. **Configurez un fournisseur.** Ouvrez Paramètres → Karpathy LLM Wiki → choisissez un fournisseur (OpenAI, Anthropic, Ollama, ChatGPT Plan (Codex OAuth), etc.) → saisissez la clé API (inutile en local) → cliquez sur **Tester la connexion** → **Enregistrer**. Lorsque des réglages ont des modifications non enregistrées, le bouton **Enregistrer** affiche un point d'avertissement.

3. **Ingérez une note.** Deux chemins :
   - ⌨️ **Clavier :** `Cmd+P` / `Ctrl+P` → « Importer une source unique » → choisissez un fichier Markdown ou PDF.
   - 🖱️ **Icône du ruban :** cliquez sur l'icône en forme d'autocollant dans le ruban gauche d'Obsidian pour ingérer la note ouverte sur-le-champ — sans chercher dans les menus.

   Vos premières pages wiki apparaissent dans `wiki/sources/`, `wiki/entities/` et `wiki/concepts/` en quelques secondes.

4. **Interrogez votre wiki.** Deux chemins :
   - ⌨️ **Clavier :** `Cmd+P` / `Ctrl+P` → « Interroger le wiki ».
   - 🖱️ **Icône du ruban :** cliquez sur l'icône bulle de message dans le ruban gauche d'Obsidian.

   Un panneau latéral ancré à droite s'ouvre (façon Copilot) : vous dialoguez avec votre wiki. Les réponses portent des `[[wiki-links]]` qui vous ramènent dans votre graphe de connaissances.

   [![Une réponse à « Interroger le wiki » dans le panneau latéral droit, chaque affirmation renvoyée en note de bas de page à la page wiki dont elle vient](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-07-query-citations.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-07-query-citations.webp)

Voilà tout. « Importer » et « Interroger le wiki » sont tous deux épinglés dans le ruban gauche, accessibles en un clic à tout moment. (`Cmd` sur macOS, `Ctrl` sous Windows et Linux.)

### Commandes principales

| Commande | Ce qu'elle fait |
| --- | --- |
| 📥 **Importer une source unique** | `Cmd+P` / `Ctrl+P` → « Importer une source unique » — choisissez un fichier Markdown ou PDF, vous obtenez des pages d'entité, de concept et de wiki. Aussi : 🖱️ icône autocollant du ruban sur la note active. |
| 📂 **Importer depuis un dossier** | `Cmd+P` / `Ctrl+P` → « Importer depuis un dossier » — ingestion par lots de toutes les notes d'un dossier, en ignorant les fichiers déjà ingérés. |
| 📑 **Importer plusieurs fichiers** | `Cmd+P` / `Ctrl+P` → « Importer plusieurs fichiers » — sélectionnez un sous-ensemble dans une arborescence à deux volets (file d'attente en direct et annulation fichier par fichier). |
| 🔄 **Reconstruire le wiki depuis toutes les sources** | `Cmd+P` / `Ctrl+P` → « Reconstruire le wiki depuis toutes les sources » — relit chaque source avec le modèle actuel : reconstruit les pages à source unique, fusionne les pages partagées et ignore les pages marquées `reviewed: true`. |
| ♻️ **Analyser et ré-ingérer les notes modifiées** | `Cmd+P` / `Ctrl+P` → « Analyser et ré-ingérer les notes modifiées » — détecte les sources modifiées sans appel LLM et les réingère via la file par lots. |
| 🕒 **Planification par créneaux UTC** | `Cmd+P` / `Ctrl+P` → « Mettre un dossier en file pour les heures autorisées » / « Exécuter la file planifiée maintenant » — reporte l'ingestion automatique et le Lint périodique optionnel aux heures UTC autorisées. |
| 🔍 **Interroger le wiki** | `Cmd+P` / `Ctrl+P` → « Interroger le wiki » — dialoguez avec votre wiki dans un panneau latéral ancré à droite ; les réponses portent des `[[wiki-links]]`. Aussi : 🖱️ icône bulle de message du ruban. |
| 🛠️ **Vérifier le wiki** | `Cmd+P` / `Ctrl+P` → « Vérifier le wiki » — vérification complète : doublons, liens morts, pages vides, pages orphelines, alias manquants, contradictions, ainsi que les pages en retard sur la dernière version de leur source. |
| ⚡ **Réparation intelligente de tout** | dans la fenêtre de vérification — demande d'abord confirmation, puis lance la réparation dans l'ordre des causes, avec un rapport par phase. |
| 📋 **Régénérer l'index** | `Cmd+P` / `Ctrl+P` → « Régénérer l'index » — reconstruit `wiki/index.md` avec les pages et les alias à jour. |
| 🕸️ **Afficher le graphe LLM Wiki configuré** | `Cmd+P` / `Ctrl+P` → « Afficher le graphe LLM Wiki configuré » — ouvre le graphe natif d'Obsidian filtré sur votre dossier wiki, avec un groupe de couleurs par tag configuré et des `Forces` par défaut plus lisibles. Aussi : 🖱️ icône livre ouvert du ruban. |
| ⏹ **Annuler** | `Cmd+P` / `Ctrl+P` → « Annuler l'ingestion en cours » ou cliquez sur la barre d'état — arrêt propre à la frontière du lot suivant. |
| 📊 **Voir l'historique d'ingestion** | `Cmd+P` / `Ctrl+P` → « Voir l'historique d'ingestion » — un panneau de recherche sur les ingestions, les rapports de vérification et les entretiens passés. |

[![Toutes les commandes de Karpathy LLM Wiki, réunies sous un seul préfixe dans la palette de commandes d'Obsidian](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-03-commands.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-03-commands.webp)

| Avant | Après |
| --- | --- |
| `notes/machine-learning.md` (un fichier plat) | `wiki/concepts/supervised-learning.md` avec des `[[bidirectional links]]`, des alias, l'attribution des sources et une entrée dans `wiki/index.md` |

📖 Tutoriels dans [GitHub Discussions → Guides](https://github.com/GD4AI/obsidian-llm-wiki/discussions/categories/guides). Utile ? [Mettez une étoile au dépôt](https://github.com/GD4AI/obsidian-llm-wiki) pour suivre les versions.

---

## ✨ Fonctionnalités

### 📚 Qualité des connaissances

- 🔍 **Extraction des entités et des concepts** — le LLM extrait les entités (personnes, organisations, produits, événements) et les concepts (théories, méthodes, termes) dans des pages autonomes. La granularité se règle (Minimale → Fine, plus Personnalisée) : vous arbitrez entre coût et profondeur.
- 🏷️ **Alias obligatoires** — chaque page part avec au moins un alias (traduction, sigle, variante), pour que la détection de doublons entre langues fonctionne.
- 🔄 **Détection de doublons à deux niveaux** — le niveau 1 (correspondance directe de nom : entre langues, sigles, titres très proches) est toujours vérifié ; le niveau 2 (liens partagés, similarité moyenne) remplit le budget de tokens restant. Les pages qui partagent un titre ou un alias sont aussi comparées avec le signal interlangue.
- 🧩 **Fusion intelligente et détection des contradictions** — les doublons fusionnent en conservant leurs alias ; les chaînes de fusion sont résolues jusqu'à la page finale, et un candidat aux directions contradictoires est ignoré plutôt que deviné. Les contradictions sont signalées avec attribution de source ; les pages `reviewed: true` sont protégées contre l'écrasement.
- 🎨 **Un vocabulaire de tags, le vôtre** — les tags qu'une page peut porter viennent des tags imbriqués de vos notes, des tags déjà présents sur les pages wiki, et de la liste *Personnalisé (défini par l'utilisateur)* sous Paramètres → Configuration du Wiki → Configuration du vocabulaire des tags. Le prompt, le contrôle d'écriture, la vérification et le retaggage lisent cette seule liste : ce qui est proposé au modèle atterrit sur le disque. Une valeur qui n'y figure pas est écartée, jamais écrite. Les petits modèles dérivent quand même (environ un passage sur dix renvoie la taxonomie du modèle lui-même) — le contrôle l'attrape et la vérification signale la page. Point d'ancrage de la conception : [Issue #328](https://github.com/GD4AI/obsidian-llm-wiki/issues/328).
- 🧭 **Respecter vos notes canoniques** — configurez `canonicalEntityFolders` (vide par défaut) pour créer une redirection au lieu d'un doublon lorsqu'un nom ou alias appartient déjà à l'une de vos notes.
- 🖼️ **Sections `## Figures` plafonnées** — lorsqu'une source contient des images locales analysées, les pages d'entités et concepts reçoivent une section `## Figures` délimitée (max 2 par élément / 3 par page, `reviewed: true` protégé).

[![Une page de concept générée : le tag de vocabulaire avec lequel elle a été écrite, ses alias AF et AFib, sa définition et les pages liées](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-04-entity-page.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-04-entity-page.webp)

### 📄 Ingestion de documents / PDF / images

Six voies, que vous choisissez à chaque ingestion :

| Voie | Formats | Comment ça marche |
| --- | --- | --- |
| **1. 🧾 Backend MinerU intégré** | PDF, images (PNG/JPG/WebP/GIF/BMP), Office (DOC/DOCX/PPT/PPTX/XLS/XLSX) | Paramètres → Configuration du Wiki → Backend de conversion Markdown → **API MinerU en ligne**. Propulsé par le [parseur Precise de MinerU](https://mineru.net/apiManage/docs). Idéal pour les articles numérisés et les fichiers Office dont la mise en page compte. |
| **2. ☁️ Fournisseurs cloud avec PDF natif** | PDF | Anthropic, OpenAI, Google Gemini et AWS Bedrock (variantes Anthropic et OpenAI) lisent les PDF comme parties de fichier, sans configuration supplémentaire. |
| **3. 🖥️ PDF local sur Apple Silicon** | PDF | [oMLX](https://github.com/jundot/omlx) embarque Microsoft Markitdown et convertit le PDF côté serveur, donc le modèle lit du texte. Les PDF numérisés demandent un moteur OCR sélectionné dans oMLX ([Unlimited-OCR-2](https://huggingface.co/baidu/Unlimited-OCR-2) est un choix ajusté ; PaddleOCR-VL est accepté mais émet des jetons de mise en page). Pointez le plugin vers oMLX comme fournisseur compatible OpenAI personnalisé, avec **Forcer le support PDF** activé. Le PDF ne quitte jamais votre machine. |
| **4. 🛠️ Extracteur tiers (interface MinerU en ligne)** | PDF, Office, images | Utilisez le [service en ligne MinerU Extractor](https://mineru.net/OpenSourceTools/Extractor) pour une interface rapide sans configurer de jeton d'API. Déposez le `.md` téléchargé dans votre coffre et ingérez-le comme une note Markdown ordinaire. |
| **5. 🔌 Forcer le support PDF** | PDF | Pour tout autre endpoint compatible OpenAI ou Anthropic qui accepte des parties de fichier (Paramètres → Configuration LLM → Paramètres LLM avancés). Un échec s'affiche dans une notification localisée. |
| **6. 🖼️ Images Markdown intégrées** | images locales `![[image.png]]` et `![alt](image.png)` dans un `.md` | Activez **Analyser les images intégrées lors de l’ingestion Markdown** sous « Afficher les paramètres avancés ». Chaque image locale est analysée avec les paragraphes Markdown les plus proches. |

<details>
<summary>🔧 <strong>Plomberie, cache borné, limites de tokens et réserves sur les formats Office</strong></summary>
<br/>

- **Plafonds MinerU et cycle de vie du jeton** — le jeton vit dans SecretStorage et expire au bout d'environ 90 jours (une notification 401 indique la page de renouvellement). Les plafonds sont de 200 MB / 200 pages par PDF et 256 MB / 10 000 fichiers par archive.
- **Images d'archives MinerU** — les images extraites des archives MinerU sont enregistrées dans des dossiers du coffre nommés par empreinte de contenu (jusqu'à 5 MB par image, 50 MB au total, 50 fichiers), liées dans la note convertie, et toute image ignorée ou non écrite est signalée dans le rapport d'ingestion.
- **Plafonds des images intégrées et piste d'audit** — elles partent par paquets de 20 MiB de preuves visuelles, plafonnés à 10 MiB par image ; les URL distantes ne sont jamais téléchargées. Vous pouvez activer **Enregistrer les preuves visuelles des images intégrées dans la page source** pour ajouter une section d'audit repliable à la page source générée.
- **🗄️ Cache borné** — `.obsidian/plugins/karpathywiki/pdf-cache/` conserve le Markdown converti, indexé par empreinte du contenu + modèle + version du convertisseur ; plafonds de 100 MB au total, 1 000 entrées et 10 MB par entrée, avec éviction LRU par date de modification.
- **📝 Fichier latéral optionnel dans le coffre** — Paramètres → Configuration du Wiki → Dossier wiki → **Écrire le Markdown converti dans le Vault** écrit `<basename>.pdf.md` à côté du PDF source (désactivé par défaut — le cache seul est le comportement par défaut).
- **🛡️ Invite de transcription verbatim** — conversion de type OCR avec les marqueurs anti-hallucination `[illegible]` et `[figure: ...]` ; les blocs de code Markdown que les petits modèles locaux ajoutent autour de la sortie sont nettoyés avant l'écriture dans le cache.
- **🔁 Citations verbatim sur la page source** — chaque page `sources/<slug>.md` générée porte une section *Mentions in Source* construite à partir des mêmes citations verbatim que l'extraction a captées pour chaque entité et chaque concept : le document source garde ainsi une piste fiable vers son texte d'origine.
- **Réserve sur les formats Office** — Obsidian ne rend pas nativement `.docx`, `.xlsx` ni `.pptx` ([file-formats](https://obsidian.md/help/file-formats)) ; la marche à suivre en pratique est donc : MinerU convertit en `.md`, le plugin ingère ce `.md` en pages wiki, et le fichier Office d'origine reste là comme référence. Pour un aperçu Office intégré, utilisez un plugin communautaire comme Pandoc Plugin, Docxer, Md Importer ou Office Reader.

</details>

📖 Tutoriels d'installation complets pour toutes les voies (fournisseurs cloud, paliers matériels oMLX, installation de MinerU, conversion EPUB hors ligne via Pandoc/Calibre, entretien du cache) → **[docs/PDF-OCR-GUIDE.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/PDF-OCR-GUIDE.md)**

### 💬 Requête et maintenance

**Recherche et réponses**

- 🧭 **Cascade PPR en 5 étapes** — Personalized PageRank sur le graphe `[[wiki-link]]` donne un contexte multi-sauts qui suit le graphe (voir [Fonctionnement de la recherche](#-fonctionnement-de-la-recherche)).
- 🔤 **Score lexical tenant compte du corps du texte** — le chemin rapide attribue un score au titre, aux alias, au résumé et au texte avec BM25F : le texte le plus long d'une page atteint donc le scoreur. Les mots courants présents dans tout le corps sont pondérés à la baisse ; les correspondances de titre, d'alias et de résumé restent inchangées. C'est la plus forte amélioration du rappel que le projet ait apportée.
- 🧩 **Pages liées et plafond à double quota** — une page hub n'attire plus toutes les autres vers elle. Les listes sont recalculées à chaque écriture selon `RELATED_BUDGET` (`noteGrounded` + `crossSource`, ex. `standard: 5 + 3 = 8`) et des plafonds de pages sœurs par niveau (`3 / 3 / 2 / 1`).
- 📏 **Budget de réponse adaptatif et images dynamiques** — le mode automatique alloue `64K` tokens pour les fournisseurs cloud et `8K` pour les environnements locaux (plafonné à la fenêtre de contexte du modèle ; les valeurs explicites et `0` sans limite restent prioritaires). Les modèles multimodaux de Query Wiki joignent dynamiquement les figures pertinentes du coffre dans la limite du budget, calibrées sur la consommation réelle de tokens. Les images des requêtes sont réduites, récupérées une fois par tour, et la première image que vous demandez explicitement est conservée en entier.
- 🔖 **Citations en forme académique** — chaque affirmation renvoie en note aux pages wiki dont elle vient ; une citation dont la cible ne peut pas être résolue s'affiche comme non vérifiée plutôt que comme un lien mort. Le champ de saisie grandit avec le contenu, et « Effacer l'historique » efface les traces.
- 🪟 **Panneau latéral ancré à droite** — Interroger le wiki s'ouvre dans un panneau latéral droit façon Copilot plutôt que dans une fenêtre centrée. L'état de chaque tour s'affiche avec de fines graduations, et la liste flottante des questions s'ouvre au clavier.
- 🔁 **Réessayer après un échec, des résultats plus clairs** — un tour de requête échoué affiche un bouton **Réessayer**, et Réessayer conserve votre brouillon modifié. Les résultats signalent les pages écartées par le budget, les images jointes et si une requête de vision a basculé vers le texte.
- 🕸️ **Vue graphe colorée par tag** — une commande ouvre le graphe natif d'Obsidian filtré sur votre dossier wiki, avec un groupe de couleurs par tag configuré et les `Forces` recommandées (`0.5 / 20 / 0.75 / 500`) uniquement si les quatre curseurs sont encore aux valeurs d'usine. Chaque tag reçoit une teinte distincte, et les couleurs ou forces réglées à la main ne sont jamais modifiées. `index.md` et `log.md` sont exclus parce que la taille d'un nœud est son nombre de liens : un index qui pointe vers toutes les pages transforme le graphe en étoile où il n'y a rien à regarder.

**Maintenance et réparation**

- 🔍 **Vérification complète du wiki** — une seule commande repère doublons, liens morts, pages vides, pages orphelines, alias manquants et contradictions. Elle liste aussi les pages hub dont le voisinage s'est cristallisé : un hub qui tient lieu de connexions que le contenu ne peut plus produire.
- 🕰️ **Pages en retard sur leur dernière source** — les pages d'entités et de concepts enregistrent une version pour chaque source. Le lint du wiki liste les pages qu'une nouvelle ingestion n'a pas atteintes (par exemple une page dont l'écriture a été tronquée par la longueur) sous « Pages écrites à partir d'une version antérieure d'une source » ; les pages `reviewed: true` y figurent aussi. Après avoir vérifié une page, supprimez l'entrée `source_revisions:` correspondante.
- ⚡ **Réparation intelligente de tout** — demande d'abord confirmation, puis lance la réparation dans l'ordre des causes : remplir les alias → fusionner les doublons → réparer les liens morts → relier les pages orphelines → étendre les pages vides, avec un rapport par phase.
- 🧷 **Fusionner les doublons demande d'abord confirmation** — la boîte de dialogue prévisualise jusqu'à 10 paires de doublons et signale lorsque la liste est incomplète.
- 📊 **Historique des opérations** — un panneau où vous cherchez et filtrez les ingestions, les rapports de vérification et les entretiens passés.
- 🔄 **Reconstruire le wiki depuis toutes les sources** — relit chaque source avec votre modèle et vos réglages actuels, reconstruit les pages à source unique, fusionne les pages partagées et laisse les pages `reviewed: true` intactes (avec compteurs de jetons et de pages avant exécution).
- ♻️ **Analyser et réingérer les notes modifiées** — repère les sources dérivées sans appel LLM lors du scan ; vous choisissez ensuite les notes à réingérer dans une liste à cocher, et elles repassent par la file par lots, la barre de progression et le rapport.
- 🕒 **Planification par plages horaires UTC** — sélecteur déroulant optionnel (visible uniquement avec la surveillance auto ou le Lint périodique) gérant le passage de minuit et le plafond quotidien. Les échecs non transitoires comptent pour le plafond quotidien, et un fichier est retiré après 3 de ces échecs. Annuler une file planifiée en cours met la file restante en pause ; ouvrez la file depuis la barre d'état et choisissez **Exécuter maintenant** pour reprendre.
- 🗂️ **La file d'un coup d'œil** — lorsque des fichiers planifiés attendent, cliquez sur la barre d'état pour ouvrir la file, voir les fichiers en attente, la prochaine plage autorisée et le quota quotidien, puis exécuter ou vider la file.

[![Le rapport de vérification du wiki — la ligne d'état, les liens morts qu'il a trouvés et le bouton Réparation intelligente de tout qui les répare en une passe](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-08-lint-report.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-08-lint-report.webp)

<details>
<summary>⚙️ <strong>Contrôles qui s'exécutent avant qu'un appel soit facturé et paramètres qui orientent une exécution</strong></summary>
<br/>

**Contrôles avant l'appel et options de repli**

- 🛡️ **Contrôle avant ingestion** — les notes vides, composées uniquement d'espaces, ou qui ne contiennent qu'un frontmatter sont refusées avant tout appel LLM ; la déduplication par empreinte du contenu rattrape les fichiers identiques situés à des chemins différents.
- 🚦 **Contrôle des candidats à l'ingestion** — optionnel (`skipMentionOnlyCandidates`, désactivé par défaut). Un candidat qui n'apparaît qu'entre parenthèses, dans une énumération ou dans un court élément de liste est élagué avant de coûter une génération et un appel de déduplication. Il ne s'applique qu'aux langues dont le profil a été mesuré ; une note multilingue n'est jamais filtrée en silence.
- 🚧 **Laisser les liens morts en l'état** — Paramètres → Afficher les paramètres avancés → **Créer des pages talon pour les liens non résolus** (activé par défaut). Désactivé, un lien mort reste visible dans chaque rapport de vérification jusqu'à ce qu'une vraie source le définisse, au lieu de devenir une page vide.
- 🔁 **Bascule vers l'ancien scoreur de requête** — Paramètres → Afficher les paramètres avancés → **Ancien scoreur de requête** utilise le classement linéaire réglé à la main utilisé auparavant, au lieu du scoreur BM25F par défaut.

**Huit paramètres qui orientent une exécution**

L'essentiel de ce que fait le plugin est décidé pour vous. Ces huit paramètres changent cela, et chacun est la réponse à un échec que quelqu'un a rencontré :

| Paramètre | Où | Ce qu'il change |
| --- | --- | --- |
| **Streaming des requêtes d'ingestion** | Afficher les paramètres avancés | `auto` passe en streaming sur mobile ; `always` et `never` imposent le choix. Le streaming maintient une longue ingestion sous le délai d'inactivité du fournisseur. |
| **Niveau de réflexion** | Paramètres LLM avancés | `default` / `low` / `medium` / `high`. Le SDK IA traduit le niveau selon le fournisseur, sans aucun champ fournisseur écrit à la main. |
| **Max. tokens de sortie par appel** | Paramètres LLM avancés | Il joue dans les deux sens : augmentez-le quand un modèle de raisonnement dépense le budget avant d'écrire, baissez-le pour plafonner le coût. Vide demande au modèle sa propre limite. |
| **Fenêtre de contexte du modèle** | Paramètres LLM avancés | Le plafond ne peut plus dépasser la fenêtre, donc un petit modèle local ne reçoit jamais un nombre qu'il ne peut pas accepter. |
| **Parallélisme LLM** | Configuration LLM | 1 à 20 appels simultanés. Une valeur élevée termine plus vite une grande ingestion ; une valeur basse garde un modèle local dans sa mémoire. |
| **Priorité d'extraction et Exigences de contenu** | Afficher les paramètres avancés | Texte libre écrit dans `schema/config.md`. Il façonne ce que le modèle extrait sans que vous éditiez le schéma à la main. |
| **Mode de sortie et raisonnement par étape** | Paramètres LLM avancés | Remplace le mode texte ou le niveau de raisonnement d'une seule étape — extraction, fusion, requête — sans toucher aux autres. |
| **Fichiers exclus** | La liste d'Obsidian | L'ingestion de dossier, le surveillant de fichiers et l'ingestion automatique respectent les exclusions que vous définissez dans Obsidian. |

</details>

### 🦙 Local d'abord

- 🖥️ **Ollama, LM Studio, OpenRouter, endpoint personnalisé** — prêts à l'emploi. Les modèles locaux conviennent bien pour la requête (fenêtres de contexte plus petites) ; l'ingestion d'un coffre de 2 000 pages appelle plutôt un modèle cloud à long contexte.
- 📄 **OCR PDF entièrement local sur Apple Silicon** — voir [Ingestion de documents / PDF / images](#-ingestion-de-documents--pdf--images) ci-dessus.
- 🔐 **ChatGPT Plan (Codex OAuth)** — connexion par boucle locale sur ordinateur, code d'appareil sur mobile ; les identifiants ne vivent que dans Obsidian SecretStorage.

### 🌐 Langue

- 🌍 **14 langues d'interface** — English, 简体中文, 繁體中文, 日本語, 한국어, Deutsch, Français, Español, Português, Italiano, Русский, Nederlands, Polski, ไทย. La langue de l'interface et celle du wiki sont indépendantes — votre wiki peut être en chinois pendant que l'interface est en anglais.
- 📚 **14 langues de sortie wiki** — le même choix ; à définir dans Paramètres → Configuration du Wiki, avec une option *Personnalisé...* pour les invites ponctuelles.
- **Toute l'interface est traduite par langue** — chaque libellé, chaque fenêtre, chaque notification. Ajouter une langue vient de la communauté : suivez l'exemple de la PR #159.

[![La langue d'interface et la langue de sortie du wiki sont deux réglages distincts : un wiki en chinois peut tourner derrière une interface en anglais](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-06-language-settings.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-06-language-settings.webp)

### 📝 Clés frontmatter que le plugin lit

Ces clés, dans vos propres notes, changent ce que fait l'ingestion. Toutes sont facultatives, et une note sans elles se comporte exactement comme avant.

| Clé | Forme | Ce que le plugin en fait |
| --- | --- | --- |
| `aliases` | liste | Autres titres auxquels la note répond. Ils sont reportés sur la page `sources/` de la note et comptés lorsqu'il s'agit de décider si le sujet de la note a déjà une page. |
| `tags` | liste | Proposés comme `domains:` sur la page écrite pour le sujet de la note elle-même. |
| `language` | chaîne | La langue de la note. Si elle diffère de la langue de sortie de votre wiki, le plugin saute le contrôle qui écarte les noms qu'un texte ne fait que mentionner : ces noms sont des traductions. |
| `sourceLemma` | `false` | Empêche la page que l'ingestion créerait sinon pour le nom de fichier de la note. |

**Pourquoi `sourceLemma: false` existe.** L'ingestion écrit une page pour le sujet d'une note, parce que l'extraction relève ce qu'un texte mentionne, pas de quoi il parle. C'est juste pour `Klotho.md`, et faux pour `2026-06-01 réunion.md` ou un article découpé : le nom de fichier désigne un contenant, rien ne pointera jamais vers lui, et la page est une page que vous n'avez pas demandée. Ajoutez la clé à ces notes. Toute note sans elle reste inchangée.

---

## 🌐 Écosystème

Le plugin s'articule avec le reste de votre pile Obsidian — chaque outil ci-dessous se branche sur le graphe de `[[wiki-link]]` sans modifier le code.

- 📄 **[Backend MinerU multi-format](https://mineru.net/apiManage/docs)** — ce qui exigeait autrefois une étape séparée, en CLI ou en interface, est devenu un simple réglage du plugin ; voir [Ingestion de documents / PDF / images](#-ingestion-de-documents--pdf--images). Le [service en ligne MinerU](https://mineru.net/OpenSourceTools/Extractor) et [MinerU auto-hébergé](https://github.com/opendatalab/mineru) sont également pris en charge.
- 🕸️ **Obsidian Graph View** — ouvrez le graphe natif sur n'importe quelle page wiki ; chaque `[[wiki-link]]` devient un nœud, chaque lien retour une arête. Intégré, zéro octet de bundle en plus. La commande **Afficher le graphe LLM Wiki configuré** ouvre la même vue, déjà filtrée sur votre dossier wiki, colorée par tag et initialisée avec des forces plus lisibles.

  [![Le Graph View natif d'Obsidian après la commande « Afficher le graphe LLM Wiki configuré » : filtré sur le dossier wiki, coloré par tag](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-05-graph-view.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-05-graph-view.webp)

- ✂️ **[Obsidian Web Clipper](https://obsidian.md/clipper)** — l'extension de navigateur officielle. Enregistrez des pages web (articles, billets de blog, fils Reddit, Hacker News, articles de recherche, transcriptions YouTube) dans n'importe quel dossier de votre coffre, puis lancez « Importer depuis un dossier » pour en extraire en lot les entités et les concepts.
- 📊 **[Dataview](https://github.com/blacksmithgu/obsidian-dataview)** — interrogez le wiki comme une base de données, avec DQL (`LIST FROM "wiki/entities" WHERE contains(tags, "person")`) ou l'API JS. Le plugin écrit un frontmatter standard (`tags:`, `type:`, `aliases:`) sur chaque page : les requêtes Dataview fonctionnent dès le premier coup.
- 🌿 **Git** — versionnez votre coffre avec n'importe quel client Git. Comme le plugin ne réécrit jamais vos fichiers sources et n'écrit que sous `wiki/`, `git diff` sépare vos modifications du contenu produit par le LLM.
- 🎞️ **[Marp Slides](https://github.com/samuele-cozzi/obsidian-marp-slides)** — transformez n'importe quelle page wiki en diapositives, via le frontmatter Marp (`marp: true`).
- 🖼️ **Canvas** — le canevas infini d'Obsidian. Déposez-y des cartes wiki pour composer des fiches d'apprentissage, des cartes mentales ou des synthèses de recherche à partir de `[[wiki-links]]`.

---

## 🔍 Fonctionnement de la recherche

La plupart des plugins de « recherche IA » découpent vos notes en morceaux et les intègrent dans une base vectorielle. Pas nous. [L'argument de Karpathy contre le RAG](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f) est que le découpage ôte au LLM la capacité de raisonner sur l'ensemble de votre graphe de connaissances — et l'argument tient dans la pratique. Nous parcourons donc le graphe que vous entretenez déjà en écrivant des `[[wiki-links]]`.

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

### La cascade de sélection de graines en 5 étapes

Quand vous demandez « *Qui a fondé Microsoft ?* », Interroger le wiki parcourt cinq étapes avant de générer la moindre réponse :

1. **Chemin lexical rapide** — BM25F sur chaque titre d'entité ou de concept, les alias, le résumé et le corps du texte, avec saturation par champ et IDF issu d'un vrai tableau de fréquence documentaire. Gratuit, instantané, et c'est le filtre qui conditionne tout ce qui suit.
2. **Génération de mots-clés par le LLM** — le LLM propose 8 à 12 mots-clés entre langues à partir de votre question (synonymes, sigles et termes qui résistent au simple recouvrement de tokens tiennent en un seul appel).
3. **Analyse locale de sous-chaînes** — chaque mot-clé généré est recherché à nouveau localement contre les titres, les alias et des extraits de texte. Aucun appel LLM supplémentaire ; ce passage complète le rappel, même quand la requête est bruitée.
4. **Repli sur la base de connaissances du LLM** — quand le lexique et l'analyse de mots-clés ne renvoient que des signaux faibles, le LLM réamorce les N meilleurs candidats sur l'ensemble du wiki lors d'un passage sémantique.
5. **Expansion par PPR sur le graphe** — Personalized PageRank (Haveliwala 2002) sur le graphe de `[[wiki-link]]`, à partir de l'ensemble de candidats. C'est ce qui donne un contexte multi-sauts calculé à partir du graphe : « Bill Gates » → « Microsoft » → « concurrents », et pas seulement un recouvrement littéral de titres.

La cascade s'arrête à l'étape qui a renvoyé assez de signal — pas de coût fixe sur cinq étapes, aucun appel LLM quand le lexique suffit, et le repli sémantique seulement quand lexique plus analyse de mots-clés ne suffisent pas.

La recherche est aussi plus rapide et consomme moins de mémoire : dans un grand coffre, la première requête attend environ deux fois moins longtemps et utilise environ deux fois moins de mémoire, et les questions suivantes restent rapides. Certaines requêtes renvoient des résultats différents de la version précédente, et les correspondances de mots rares sont en hausse.

### Expansion de la requête, et un chemin de retour

Lorsque la cascade atteint l'étape du graphe, la requête est étendue deux fois avant le choix des graines : d'abord avec les termes du wiki, puis avec les termes proposés par le LLM. Les termes d'expansion pèsent ensemble au plus la moitié de la requête d'origine, pour qu'un mot rare ou une requête sur un seul titre ne soit pas noyé par un grand ensemble de termes d'expansion. Lorsque cette limite est atteinte, les pages candidates ultérieures viennent de l'exécution d'expansion sans limite, pour que les pages liées ne soient pas toutes écartées.

La modification corrige les principaux problèmes des requêtes sur un titre exact et des mots rares. Elle a un coût : lorsque la limite est atteinte, une recherche locale supplémentaire s'exécute, et au budget de 8K des modèles locaux, les pages ajoutées peuvent être écartées. L'expansion n'améliore pas toutes les questions : quelques types de questions restent faibles, suivis dans [Issue #1255](https://github.com/GD4AI/obsidian-llm-wiki/issues/1255).

Si les résultats se dégradent par rapport à la version précédente, ouvrez **Ancien scoreur de requête** sous `Paramètres → Afficher les paramètres avancés` pour revenir à la méthode de scoring précédente.

### Personalized PageRank à l'échelle

Nous utilisons le PPR de Monte-Carlo (Fogaras 2005) — 3 000 marches aléatoires de 50 pas chacune — avec la règle du nœud cul-de-sac de Haveliwala 2002. Le coût est $O(K \times L)$ ($K$ = marches, $L$ = pas par marche), indépendant du nombre de pages : un coffre de 2 000 pages voit donc la même latence d'expansion qu'un coffre de 200 pages.

`PPR @5 = 27.1%` face à une base kNN pure de `24.1%`, mesuré sur un coffre du projet. Le corpus n'est pas public ; lisez ce chiffre comme la comparaison que le projet a mesurée pour lui-même, pas comme une affirmation sur votre coffre. `tools/dev-instrument/run-recall-harness.mjs` est l'outil de mesure qui évalue le rappel sur un coffre.

### Pourquoi pas d'embeddings

Nous avons écarté la voie des embeddings dans [Issue #175](https://github.com/GD4AI/obsidian-llm-wiki/issues/175). Le signal du graphe est déjà là — chaque `[[wiki-link]]` est une arête « ces deux-là sont liés » tracée à la main — et la plupart des fournisseurs que nous supportons (Ollama, LM Studio, Anthropic, Bedrock, Kimi, GLM, MiniMax) n'exposent aucun endpoint `/v1/embeddings`. Ajouter un modèle d'embedding signifierait un téléchargement par page, un adaptateur par fournisseur, et aucun gain sur la qualité de la recherche.

---

## 🤖 Modèles

Quinze fournisseurs nommés, plus tout endpoint compatible OpenAI ou Anthropic. La table complète par palier — cloud, local, OCR, quantification, matériel — se trouve dans **[docs/MODEL-GUIDE.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/MODEL-GUIDE.md)**, vérifiée par rapport à [models.dev](https://models.dev/).

- **Cloud de pointe** — Anthropic, OpenAI, Google Gemini, xAI Grok, Moonshot Kimi, Zhipu GLM, MiniMax. PDF natif chez Anthropic, OpenAI et Gemini.
- **Économique et poids ouverts** — DeepSeek, Alibaba Qwen, Step, Tencent Hunyuan, Xiaomi MiMo, Google Gemma.
- **Entreprise** — AWS Bedrock (variantes Anthropic et OpenAI, avec clé API, SSO ou IAM) et ChatGPT Plan via Codex OAuth.
- **Local et passerelles** — Ollama, LM Studio, OpenRouter, passerelles compatibles Anthropic.

### Ce qui compte

- 🧠 **Fenêtre de contexte ≥ 200K tokens** pour les coffres de plus d'environ 500 pages. En dessous de 200K, la cascade peut laisser de côté des étapes précoces pour tenir dans la fenêtre.
- ⚖️ **La qualité de suivi des instructions compte plus que l'intelligence brute** pour l'extraction — choisissez un modèle qui suit le gabarit du schéma, pas seulement celui qui affiche le meilleur score à un classement.
- 🔌 **L'endpoint d'embedding est hors sujet** — nous n'utilisons pas d'embeddings. Un fournisseur dépourvu de `/v1/embeddings` fonctionne sans accroc.
- 🦙 **Local pour la requête, cloud pour l'ingestion** — l'ingestion d'un coffre de 2 000 pages appelle plutôt un modèle cloud à long contexte ; un modèle local de 262K couvre la plupart des requêtes.
- 🔧 **En-têtes personnalisés et streaming résilient** — chaque fournisseur propose un champ libre pour les en-têtes sous l'URL de base de l'API (livré avec un préréglage OpenCode et une variante `/v1/responses`). Quand une requête cross-origin est refusée sur ordinateur, le streaming réessaie via le transport `node:https` au lieu de se dégrader en réponse bufferisée.

<details>
<summary>🔐 <strong>Frontières d'authentification des fournisseurs : Codex OAuth et AWS Bedrock (clé API / SSO / IAM)</strong></summary>
<br/>

### Anthropic vs OpenAI vs Codex OAuth — ce sont des fournisseurs distincts

- **Anthropic (et sa variante Bedrock)** — une clé d'API Anthropic Platform facturée séparément.
- **OpenAI** — une clé d'API OpenAI Platform facturée séparément.
- **ChatGPT Plan (Codex OAuth)** — un fournisseur distinct et expérimental qui utilise le quota Codex auquel votre compte a droit, après connexion par navigateur ou code d'appareil ; la disponibilité suit les politiques d'authentification et de quota d'OpenAI Codex, pas le nom de l'offre. Compatibilité Codex tierce, sans partenariat OpenAI ni API ChatGPT générale.

### AWS Bedrock — trois modes d'authentification

Paramètres → Configuration LLM → Bedrock (Anthropic / OpenAI) propose trois modes d'authentification et ne réclame que les champs propres à chaque mode :

- **Clé API** — la voie par jeton Bearer ; recommandée à qui possède déjà une clé d'API Bedrock.
- **SSO** — le flux d'appareil d'IAM Identity Center. Cliquez sur **Se connecter avec AWS SSO**, collez le code de vérification dans le navigateur, et le plugin échange le jeton SSO stocké dans SecretStorage contre des identifiants de rôle temporaires, en signant chaque requête avec une implémentation SigV4 écrite à la main (aucun SDK AWS ajouté).
- **IAM** — des clés d'accès statiques pour les environnements sans SSO (CI, tâches par lot planifiées), stockées dans SecretStorage avec conservation en mémoire des identifiants.

Les trois modes partagent le même cadre Obsidian SecretStorage (aucun identifiant dans `data.json`, les journaux ou la documentation) et une implémentation OIDC + SigV4 écrite à la main, sans SDK AWS.

</details>

📖 Table de choix complète (cloud + local + PDF OCR + Codex OAuth + quantification + paliers matériels) → **[docs/MODEL-GUIDE.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/MODEL-GUIDE.md)**

---

## ❓ FAQ

### Que fait exactement le plugin ?

Choisissez une note, un dossier ou une sélection : le LLM extrait les entités et les concepts, et écrit un wiki relié par des `[[bidirectional links]]` sous `wiki/`. Posez une question et la réponse vient de ces pages, avec citations. Vos notes d'origine ne sont jamais modifiées.

### Mon wiki existant est-il en sécurité à travers les mises à jour ?

✅ Rétrocompatible depuis v1.0.0. Mettez `reviewed: true` sur une page pour la protéger de l'écrasement. Les mises à jour ne réécrivent jamais votre coffre, et la conversion PDF reste dans le cache par défaut, sauf si vous demandez les fichiers latéraux dans le coffre. Les pages d'entités et de concepts stockent maintenant un champ supplémentaire `source_revisions:` ; les pages plus anciennes se chargent comme avant, sans migration.

### En quoi est-ce différent d'un chatbot RAG ?

Pas de découpage, pas d'embeddings, pas de base vectorielle. Personalized PageRank s'exécute sur le graphe de `[[wiki-link]]` que vous entretenez déjà, et fournit un contexte multi-sauts sans aucun coût d'embedding.

### Comment maîtriser les coûts d'API ?

Utilisez la granularité de l'extraction **Grossière** ou **Minimale** pour l'ingestion par lots. Les fichiers déjà ingérés sont ignorés automatiquement. La maintenance automatique est **désactivée** par défaut, et le lint affiche le décompte exact avant de lancer les réparations — rien n'est facturé sans votre accord. Certains prompts réutilisent le cache côté fournisseur pour réduire le coût et l'attente des appels répétés : Anthropic met en cache les invites système plus longues, et les points de terminaison officiels OpenAI directs tentent aussi de réutiliser le cache. Toutes les requêtes répétées ne touchent pas le cache.

### Comment annuler une opération en cours ?

Cliquez sur la barre d'état (elle affiche « *Ingestion en cours... cliquer pour annuler* ») ou lancez `Cmd+P` / `Ctrl+P` → « Annuler l'ingestion en cours ». L'arrêt est net à la fin du lot suivant. Si une exécution de file planifiée est annulée, la file restante passe en pause jusqu'à ce que vous l'ouvriez depuis la barre d'état et choisissiez **Exécuter maintenant**.

### Où trouver de l'aide ?

[GitHub Issues](https://github.com/GD4AI/obsidian-llm-wiki/issues) pour les rapports de bugs · [GitHub Discussions](https://github.com/GD4AI/obsidian-llm-wiki/discussions) pour les questions et les demandes de fonctionnalités · Console développeur (`Ctrl+Shift+I` / `Cmd+Option+I`) pour les journaux du plugin.

---

## 🔒 Confidentialité

Ce plugin est répertorié sur la marketplace des plugins communautaires Obsidian et fait l'objet d'un examen automatisé de la sécurité et des permissions.

- 🚫 **Aucun backend propre, aucune télémétrie, aucune collecte de données.** Un logiciel purement local qui tourne dans Obsidian. Le plugin n'exploite aucun serveur et ne rapporte rien nulle part.
- 🔐 **L'accès réseau est facultatif et explicite.** Il n'existe que pour joindre les services que *vous* configurez : votre fournisseur LLM et — si vous activez le backend documentaire MinerU — `mineru.net`. Le second est l'exception qu'il faut nommer : il envoie le document vers une juridiction que vous n'avez pas choisie et qui ne publie aucune politique de conservation. [Où votre document est traité](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/PDF-OCR-GUIDE.md#-where-your-document-is-processed) liste chaque voie et dit où va le fichier.
- 📁 **L'accès aux fichiers du coffre** sert exclusivement à la gestion du wiki : lire des notes, générer des pages sous `wiki/`, repérer les liens morts, détecter les doublons. Le plugin ne modifie jamais vos fichiers sources.
- 📋 **L'accès au presse-papiers** sert uniquement au bouton « Copier » du panneau de requête — et seulement quand vous le cliquez.
- 🛡️ **Un risque d'injection de prompt réduit** — le contenu des notes, les pages wiki, l'historique des conversations et les pages récupérées sont marqués comme données, et non comme instructions, avant d'entrer dans l'invite d'un modèle.

Pour des données qui restent chez vous, utilisez **Ollama** ou **LM Studio** : avec un fournisseur local, vos données ne quittent jamais votre machine.

---

## 💖 Soutien

Karpathy LLM Wiki est gratuit, s'auto-héberge et n'a aucun backend. S'il est devenu un élément central de votre façon de travailler :

- ☕ **[Offrez-moi un Ko-fi](https://ko-fi.com/greenerdalii)** — ponctuel ou mensuel
- 💳 **[Pourboire via PayPal](https://paypal.me/greenerdalii)** — ponctuel
- ⭐ **[Mettez une étoile au dépôt](https://github.com/GD4AI/obsidian-llm-wiki)** — cela aide d'autres à découvrir le projet

Merci à celles et ceux qui soutiennent le projet :

[@jameses-cyber](https://github.com/jameses-cyber), [@issaqua](https://github.com/issaqua), Dikson Choi, John, Peter

---

### 🛠️ Contribuer

Les rapports de bugs et les pull requests sont tous deux bienvenus. [CONTRIBUTING.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/CONTRIBUTING.md) décrit la construction, la boucle de test et les contrôles qu'une modification doit passer ; [CODE_OF_CONDUCT.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/CODE_OF_CONDUCT.md) est court. [ROADMAP.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/ROADMAP.md) montre ce qui est prévu, et [CHANGELOG.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/CHANGELOG.md) consigne ce qui a été livré.

**Construire depuis les sources :** `pnpm install`, `pnpm build:dev`, `pnpm gate:1` — la dernière commande enchaîne lint, contrôle d'architecture, contrôle de types, build, tests et lint CSS. `tools/dev-instrument/` est l'instrument de mesure réservé au développement : il exécute le vrai `WikiEngine.ingestSource` sur un dossier du disque, sans environnement Obsidian, et affiche la consommation de tokens et la durée par tâche — d'où viennent les chiffres de performance du journal des versions. La CLI destinée aux utilisateurs vit dans le dépôt frère : `npm i -g karpathywiki-cli`.

## 🔭 Autres projets

- **[obsidian-llm-wiki-cli](https://github.com/green-dalii/obsidian-llm-wiki-cli)** — le même `WikiEngine` sans moteur de rendu : `npm i -g karpathywiki-cli`, puis `karpathywiki-cli ingest --sources <path> --wiki <path> --provider <id> --key <key>`.
- **[pi-shift-router](https://github.com/green-dalii/pi-shift-router)** — un routeur au niveau des tâches pour [pi-coding-agent](https://github.com/earendil-works/pi) : un petit évaluateur classe chaque tour comme routinier ou conséquent, et le palier retenu détermine le modèle, les outils et la chaîne de repli. MIT. → [shiftrouter.greenerai.top](https://shiftrouter.greenerai.top/)
- **[dsh-shift-router](https://github.com/green-dalii/dsh-shift-router)** — la même conception de routage pour le runtime [dsh-coding-agent](https://github.com/earendil-works/dsh). MIT.
- **[dsh-plugin-dev-skill](https://github.com/green-dalii/dsh-plugin-dev-skill)** — le flux de travail de plugin Obsidian côté DSH : monter un espace de travail, mener une boucle Rouge→Vert, exécuter les mêmes garde-fous de qualité que ce dépôt et laisser une branche `feat/*` ou `fix/*` prête à publier.

---

## 📜 Licence et crédits

Apache License, Version 2.0 — voir [LICENSE](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/LICENSE), [NOTICE](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/NOTICE) et [THIRD-PARTY-NOTICES.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/THIRD-PARTY-NOTICES.md).

**Basé sur :**

- 💡 [Le LLM Wiki d'Andrej Karpathy](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f) — l'idée d'origine
- 🛠️ [Obsidian Plugin API](https://docs.obsidian.md/Plugins/Getting+started/Build+a+plugin)
- 🔌 [Vercel AI SDK v7](https://ai-sdk.dev/) (`@ai-sdk/openai`, `@ai-sdk/anthropic`, `@ai-sdk/openai-compatible`) via la `requestUrl` d'Obsidian
- 🧮 [Personalized PageRank (Haveliwala 2002)](https://www-cs.stanford.edu/~taherh/papers/topic-sensitive-pagerank-tkde.pdf) et [Monte Carlo PPR (Fogaras 2005)](https://www.cs.cmu.edu/~dpelleg/download/pagerank.pdf) — les algorithmes de recherche

**Mainteneurs :** [@green-dalii](https://github.com/green-dalii) (auteur) · [@DocTpoint](https://github.com/DocTpoint) (co-mainteneur depuis septembre 2026)

[![Star History Chart](https://api.star-history.com/chart?repos=GD4AI/obsidian-llm-wiki&type=timeline&legend=bottom-right&sealed_token=Xa2Oeo4ZXfP48muFa_nEj7wrUaENRLnE0bXSZM7EKTUhHHlmnDFmmxSW80NS8-kXm4kDDMbdzkrZ0MtcqUcmAxB1a1FVVmIIimncTWL9Zg7Ms7j8gnjdCpd0-SyvSc5ubCtUB2zkqtn_V4alrEi7UbBpTlNTdHPva_Vuar5lx9d-ousGG-zhpUk3cGaw)](https://www.star-history.com/?repos=GD4AI%2Fobsidian-llm-wiki&type=timeline&legend=bottom-right)
