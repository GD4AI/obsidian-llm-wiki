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

[![Banner do plugin Karpathy LLM Wiki — uma rede de páginas wiki interligadas, construída a partir das suas notas do Obsidian](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/llm_wiki_banner.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/llm_wiki_banner.webp)

# 🧠 Plugin Karpathy LLM Wiki para Obsidian

Um plugin do Obsidian que transforma as suas notas e documentos numa base de conhecimento ligada e consultável — a ideia do [LLM Wiki do Karpathy](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f), construída dentro do editor onde você já escreve.

**Recuperação por grafo sem embeddings • Ingestão nativa de PDF, imagens e Office • 15+ provedores LLM • 14 idiomas • Local primeiro e sem backend**

[![Version](https://img.shields.io/github/v/release/GD4AI/obsidian-llm-wiki?style=flat-square)](https://github.com/GD4AI/obsidian-llm-wiki/releases/latest)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue?style=flat-square)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/LICENSE)
[![Obsidian](https://img.shields.io/badge/obsidian-1.11.4%2B-purple?style=flat-square)](https://community.obsidian.md/plugins/karpathywiki)
[![Languages](https://img.shields.io/badge/languages-14-informational?style=flat-square)](#-idioma)
[![Providers](https://img.shields.io/badge/providers-15%2B-cyan?style=flat-square)](#-modelos)
[![Downloads](https://img.shields.io/badge/dynamic/json?logo=obsidian&color=483699&label=downloads&query=%24%5Bkarpathywiki%5D.downloads&url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json&style=flat-square)](https://community.obsidian.md/plugins/karpathywiki)
[![Release Obsidian plugin](https://github.com/GD4AI/obsidian-llm-wiki/actions/workflows/release.yml/badge.svg)](https://github.com/GD4AI/obsidian-llm-wiki/actions/workflows/release.yml)

[English](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/README.md) | [简体中文](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_CN.md) | [繁體中文](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_ZH-Hant.md) | [日本語](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_JA.md) | [한국어](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_KO.md) | [Deutsch](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_DE.md) | [Français](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_FR.md) | [Español](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_ES.md) | **Português** | [Italiano](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_IT.md) | [Русский](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_RU.md) | [Nederlands](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_NL.md) | [Polski](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_PL.md) | [ไทย](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/README_TH.md)

[Site oficial](https://llmwiki.greenerai.top/) | [Mercado Obsidian](https://community.obsidian.md/plugins/karpathywiki) | [Blog](https://llmwiki.greenerai.top/blog/) | [Discussões](https://github.com/GD4AI/obsidian-llm-wiki/discussions)

🤔 [Por que este plugin?](#-por-que-este-plugin) | 🚀 [Início rápido](#-início-rápido) | ✨ [Funcionalidades](#-funcionalidades) | 🌐 [Ecossistema](#-ecossistema) | 🔍 [Como funciona a recuperação](#-como-funciona-a-recuperação) | 🤖 [Modelos](#-modelos) | ❓ [FAQ](#-faq) | 🔒 [Privacidade](#-privacidade)

[![Ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/H7V1228WMD)

</div>

---

<p align="center">
  <a href="https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-01-before-after.webp">
    <img src="https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-01-before-after.webp" alt="A nota à esquerda e, à direita, a página que a ingestão gerou a partir dela — propriedades, descrição e conceitos relacionados" width="860" />
  </a>
  <br/>
  <em><b>Esquerda:</b> a sua nota original, intacta. <b>Direita:</b> a página wiki interligada gerada a partir dela — propriedades, aliases, descrição e conceitos relacionados.</em>
</p>

## 🤔 Por que este plugin?

Você escreve notas. Elas ficam em pastas. Para descobrir o que se relaciona com o quê, precisa de se lembrar dos assuntos que esqueceu há meses.

Existem outras reimplementações de código aberto da ideia do LLM Wiki do Karpathy — mas nenhuma delas vem como um plugin do Obsidian de um clique. A maioria são ferramentas de linha de comando, skills do Claude Code ou aplicações de desktop à parte; este corre dentro do Obsidian — Graph View, faixa lateral e paleta de comandos incluídas.

### Três coisas que escolhemos de propósito, não por acidente

- 🪟 **O Obsidian é o runtime.** Sem terminal, sem aplicação à parte, sem Docker, sem Python. Instale a partir dos Plugins da comunidade, clique em Ingerir, e a wiki vive no seu vault desde o primeiro instante. A Graph View nativa do Obsidian desenha o grafo das suas `[[wiki-link]]` — já integrada, zero de tamanho extra no bundle.
- 🧭 **Limpo e autocontido.** Zero dependências: sem modelo de embedding, sem base de dados vetorial, sem pacote pip. Um único plugin lê as suas notas, fala com um LLM e escreve páginas no seu vault.
- 🔌 **Qualquer modelo pelo qual já paga.** Anthropic, Bedrock, OpenAI, ChatGPT Plan (Codex OAuth), Gemini, DeepSeek, Qwen, Grok, Kimi, GLM, MiniMax, Step, Hunyuan, MiMo, Gemma, Ollama, LM Studio, OpenRouter, Anthropic-compatible, endpoint à medida — mais de quinze provedores, e nenhum deles exige um endpoint de embeddings.

### As suas notas originais nunca são tocadas

O plugin trata as suas pastas existentes como **apenas de leitura**, sem exceção. Tudo o que cria vive dentro de uma pasta `wiki/` dedicada — fácil de inspecionar, de consultar com o Dataview ou de separar com o `git diff`:

```text
your-vault/
├── notes/                       # 🔒 Apenas de leitura — nunca modificadas nem reescritas
│   ├── machine-learning.md
│   └── attention-paper.pdf
└── wiki/                        # ✨ Gerado e mantido pelo plugin
    ├── index.md                 # Diretório de páginas e aliases, mantido automaticamente
    ├── sources/                 # Resumos de fontes + citações literais fundamentadas
    ├── entities/                # Pessoas, organizações, produtos, eventos
    └── concepts/                # Teorias, métodos e termos ligados por [[wiki-links]]
```

### Para quem é

- **Você quer uma configuração de 5 minutos.** Instale a partir dos Plugins da comunidade → escolha um provedor → ingira uma nota. As páginas wiki aparecem em `wiki/` em segundos, sem CLI, sem Python e sem ter de montar antes uma base de dados vetorial.
- **Você quer respostas a partir das suas notas**, e cada resposta cita as páginas de onde veio. Ollama ou LM Studio mantêm a chamada inteira na sua máquina.
- **Você escreve ou lê em qualquer um dos 14 idiomas.** A interface e a saída da wiki são independentes: uma wiki em chinês por trás de uma interface em inglês é uma configuração suportada.
- **Você quer manutenção com um clique.** A verificação de saúde do Lint e a Correção inteligente de tudo mantêm duplicados, links quebrados e órfãos sob controlo, sem ter de os corrigir à mão um a um.

*Não é para você se* quiser um substituto genérico do ChatGPT, RAG sobre corpora externos como Confluence ou arXiv, ou um serviço alojado com colaboração em equipa. As respostas vêm do seu vault, a ingestão cobre o seu vault mais ficheiros isolados, e não há backend para partilhar.

<details>
<summary>📊 <strong>Como nos comparamos com as implementações de LLM Wiki na linha de comando e para desktop</strong></summary>
<br/>

| | Karpathy LLM Wiki (este plugin) | nashsu / llm_wiki | SamurAIGPT / llm-wiki-agent | atomicstrata / llm-wiki-compiler |
| --- | --- | --- | --- | --- |
| **Forma de entrega** | ✅ Plugin do Obsidian de um clique | 🟡 Aplicação de desktop em Tauri | 🟡 Skill para Claude Code / Codex / OpenCode / Gemini CLI | 🟡 Pipeline em TypeScript na linha de comando |
| **Dependências** | ✅ Nenhuma — só o plugin | 🟡 Runtime Python + sqlite | 🟡 Runtime Claude Code / Codex / OpenCode | ❌ Modelo de embedding + base de dados vetorial (segundo a documentação deles) |
| **i18n (interface + saída da wiki)** | ✅ 14 idiomas | 🟡 EN / 中文 | ❌ Só EN | ❌ Só EN |
| **Provedores LLM** | ✅ 15+ (Anthropic, OpenAI, Bedrock, Gemini, DeepSeek, Qwen, Grok, Kimi, GLM, MiniMax, Step, Hunyuan, MiMo, Gemma, Codex OAuth, Ollama, LM Studio, OpenRouter, Anthropic-Compatible, …) | 🟡 Compatível com OpenAI | 🟡 Assinatura via Claude Code / Codex | 🟡 Compatível com OpenAI |
| **Recuperação e pipeline de consulta** | ✅ PPR + Monte Carlo sobre o grafo `[[wiki-link]]` | 🟡 Decaimento de 2 saltos (heurística de 4 sinais) | 🟡 Deteção de comunidades Louvain | 🟡 BM25 + semântica sobre chunks |
| **Visualização do grafo** | ✅ Graph View nativa do Obsidian (integrada, zero de tamanho extra) | 🟡 sigma.js + graphology à medida na aplicação de desktop | 🟡 vis.js em graph.html (ficheiro separado) | ❌ Visualizador de navegador só de leitura |
| **Formatos de ingestão** | ✅ Markdown + PDF + imagens + Office (DOCX/PPTX/XLSX) — um interruptor alterna entre o PDF nativo (Anthropic / OpenAI / Bedrock / Gemini) e o backend multiformato MinerU integrado | 🟡 Markdown + PDF | 🟡 Só Markdown / ficheiros de código | 🟡 Só Markdown |

</details>

---

## 🚀 Início rápido

**Requisitos:** Obsidian 1.11.4 ou mais recente, no desktop ou no telemóvel. Nada mais — sem Node, sem Python, sem contentor. A sua própria chave de API, ou um modelo local sem chave nenhuma; as credenciais ficam no SecretStorage do Obsidian, e é por isso que a 1.11.4 é o mínimo.

1. **Instalar.** Obsidian → Configurações → Plugins da comunidade → Procurar → pesquise **"Karpathy LLM Wiki"** → Instalar → Ativar. Ou visite a [página do plugin na comunidade](https://community.obsidian.md/plugins/karpathywiki) e clique em **Add to Obsidian**.

   [![O Karpathy LLM Wiki instalado e ativado na lista de plugins da comunidade do Obsidian](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-02-install.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-02-install.webp)

2. **Configurar um provedor.** Abra Configurações → Karpathy LLM Wiki → escolha um provedor (OpenAI, Anthropic, Ollama, ChatGPT Plan (Codex OAuth), etc.) → introduza a chave de API (não é necessária para modelos locais) → clique em **Testar conexão** → **Salvar configurações**. Quando há alterações não guardadas nas configurações, o botão **Salvar configurações** mostra um ponto de aviso.

3. **Ingerir uma nota.** Duas formas:
   - ⌨️ **Teclado:** `Cmd+P` / `Ctrl+P` → "Ingerir fonte individual" → escolha qualquer ficheiro Markdown ou PDF.
   - 🖱️ **Ícone na faixa lateral:** Clique no ícone de autocolante na faixa lateral esquerda do Obsidian para ingerir de imediato a nota que está aberta — sem procurar em menus.

   As suas primeiras páginas wiki aparecem em `wiki/sources/`, `wiki/entities/` e `wiki/concepts/` em segundos.

4. **Consultar a sua wiki.** Duas formas:
   - ⌨️ **Teclado:** `Cmd+P` / `Ctrl+P` → "Consultar Wiki".
   - 🖱️ **Ícone na faixa lateral:** Clique no ícone de balão de mensagem na faixa lateral esquerda do Obsidian.

   Abre-se um painel lateral direito (ao estilo Copilot) onde pode conversar com a sua wiki. As respostas trazem `[[wiki-links]]` de volta para o seu grafo de conhecimento.

   [![Uma resposta do Consultar Wiki no painel lateral direito, com cada afirmação remetida por nota de rodapé para a página wiki de onde veio](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-07-query-citations.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-07-query-citations.webp)

É isto. Tanto **Ingerir** como **Consultar Wiki** estão fixados na faixa lateral esquerda, para acesso com um clique a qualquer momento. (`Cmd` no macOS, `Ctrl` no Windows e no Linux.)

### Comandos principais

| Comando | O que faz |
| --- | --- |
| 📥 **Ingerir fonte individual** | `Cmd+P` / `Ctrl+P` → "Ingerir fonte individual" — escolha um ficheiro Markdown ou PDF e obtenha páginas de entidade, conceito e wiki. Também: 🖱️ ícone de autocolante na faixa lateral, sobre a nota ativa. |
| 📂 **Ingerir de pasta** | `Cmd+P` / `Ctrl+P` → "Ingerir de pasta" — ingere em lote todas as notas de uma pasta, ignorando os ficheiros já ingeridos. |
| 📑 **Ingerir vários ficheiros** | `Cmd+P` / `Ctrl+P` → "Ingerir vários ficheiros" — escolha um subconjunto numa árvore de dois painéis (com fila em direto e cancelamento por ficheiro). |
| 🔄 **Reconstruir wiki a partir de todas as fontes** | `Cmd+P` / `Ctrl+P` → "Reconstruir wiki a partir de todas as fontes" — relê cada fonte com o modelo atual: reconstrói páginas de fonte única, funde páginas partilhadas e ignora páginas marcadas com `reviewed: true`. |
| ♻️ **Verificar e re-ingerir notas atualizadas** | `Cmd+P` / `Ctrl+P` → "Verificar e re-ingerir notas atualizadas" — deteta fontes alteradas sem chamadas LLM e reprocessa pela fila em lote. |
| 🕒 **Agendamento em janelas UTC** | `Cmd+P` / `Ctrl+P` → "Colocar pasta na fila para horário permitido" / "Executar fila agendada agora" — limita a ingestão automática e o Lint periódico opcional a horários UTC permitidos. |
| 🔍 **Consultar Wiki** | `Cmd+P` / `Ctrl+P` → "Consultar Wiki" — converse com a sua wiki num painel lateral direito; as respostas trazem `[[wiki-links]]`. Também: 🖱️ ícone de balão de mensagem na faixa lateral. |
| 🛠️ **Verificar Wiki** | `Cmd+P` / `Ctrl+P` → "Verificar Wiki" — verificação completa de saúde: duplicados, links quebrados, páginas vazias, órfãs, aliases ausentes, contradições e páginas atrasadas em relação à versão mais recente da sua fonte. |
| ⚡ **Correção inteligente de tudo** | dentro do modal do Lint — pede confirmação e depois executa a reparação em ordem causal, com relatório por fase. |
| 📋 **Regenerar índice** | `Cmd+P` / `Ctrl+P` → "Regenerar índice" — reconstrói `wiki/index.md` com as páginas e os aliases atuais. |
| 🕸️ **Renderizar o grafo do LLM Wiki configurado** | `Cmd+P` / `Ctrl+P` → "Renderizar o grafo do LLM Wiki configurado" — abre o grafo nativo do Obsidian filtrado para a sua pasta wiki, com grupos de cores e valores `Forces` padrão mais legíveis. Também: 🖱️ ícone de livro aberto na barra lateral. |
| ⏹ **Cancelar** | `Cmd+P` / `Ctrl+P` → "Cancelar ingestão atual" ou clique na barra de estado — para de forma limpa no limite do lote seguinte. |
| 📊 **Histórico de ingestão** | `Cmd+P` / `Ctrl+P` → "Ver histórico de ingestão" — interface pesquisável das ingestões passadas, dos relatórios de Lint e das execuções de manutenção. |

[![Todos os comandos do Karpathy LLM Wiki reunidos sob um único prefixo na paleta de comandos do Obsidian](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-03-commands.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-03-commands.webp)

| Antes | Depois |
| --- | --- |
| `notes/machine-learning.md` (um ficheiro plano) | `wiki/concepts/supervised-learning.md` com `[[bidirectional links]]`, aliases, atribuição de fonte e uma entrada em `wiki/index.md` |

📖 Passo a passo em [GitHub Discussions → Guides](https://github.com/GD4AI/obsidian-llm-wiki/discussions/categories/guides). Achou útil? [Dê uma estrela ao repositório](https://github.com/GD4AI/obsidian-llm-wiki) para acompanhar as versões.

---

## ✨ Funcionalidades

### 📚 Qualidade do conhecimento

- 🔍 **Extração de entidades e conceitos** — o LLM extrai entidades (pessoas, organizações, produtos, eventos) e conceitos (teorias, métodos, termos) para páginas autónomas. A granularidade é configurável (Mínima → Fina, mais Personalizada), por isso troca custo por profundidade.
- 🏷️ **Aliases obrigatórios** — cada página chega com pelo menos um alias (tradução, abreviatura, variante), para que a deteção de duplicados entre idiomas funcione.
- 🔄 **Deteção de duplicados por níveis** — o Nível 1 (correspondência direta de nome: entre idiomas, abreviatura, títulos muito semelhantes) é sempre verificado; o Nível 2 (links partilhados, semelhança média) preenche o orçamento de tokens que resta. As páginas com o mesmo título ou alias também são comparadas com o sinal entre idiomas.
- 🧩 **Fusão inteligente e estado de contradição** — os duplicados fundem-se preservando os aliases; as cadeias de fusão resolvem-se até à página final, e um candidato com direções em conflito é ignorado em vez de adivinhado. As contradições ficam assinaladas com atribuição de fonte; as páginas com `reviewed: true` ficam protegidas contra sobrescrita.
- 🎨 **Um vocabulário de tags, o seu** — as tags que uma página pode carregar vêm das tags aninhadas das suas notas, das tags que já existem nas páginas wiki e da lista Personalizado (definido pelo usuário) em Configurações → Configuração do Wiki → Configuração do vocabulário de tags. O prompt, a barreira de escrita, o Lint e o retag leem todos essa mesma lista, por isso o que é oferecido ao modelo é exatamente o que chega ao disco; um valor fora dela é descartado, nunca escrito. Modelos pequenos ainda derivam (cerca de uma execução em dez devolve a taxonomia do próprio modelo) — a barreira apanha, e o Lint sinaliza a página. Âncora de design: [Issue #328](https://github.com/GD4AI/obsidian-llm-wiki/issues/328).
- 🧭 **Respeitar as suas notas canónicas** — configure `canonicalEntityFolders` (vazio por omissão) para escrever um stub de redirecionamento em vez de duplicar uma página quando um nome ou alias já pertence a uma nota sua.
- 🖼️ **Secções `## Figures` limitadas** — quando uma fonte inclui imagens locais analisadas, páginas de entidades e conceitos recebem de forma determinista uma secção `## Figures` delimitada (máx. 2 por item / 3 por página, respeitando `reviewed: true`).

[![Uma página de conceito gerada: a tag de vocabulário com que foi escrita, os seus aliases AF e AFib, a definição e as páginas com que se relaciona](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-04-entity-page.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-04-entity-page.webp)

### 📄 Ingestão de documentos / PDF / imagens

Seis caminhos de entrada, alternáveis em cada ingestão:

| Caminho de entrada | Formatos | Como funciona |
| --- | --- | --- |
| **1. 🧾 Backend MinerU integrado** | PDF, imagens (PNG/JPG/WebP/GIF/BMP), Office (DOC/DOCX/PPT/PPTX/XLS/XLSX) | Configurações → Configuração do Wiki → Backend de conversão Markdown → **API online do MinerU**. Com o [parser Precise do MinerU](https://mineru.net/apiManage/docs). Ideal para artigos digitalizados e ficheiros Office onde o layout importa. |
| **2. ☁️ Provedores cloud com PDF nativo** | PDF | Anthropic, OpenAI, Google Gemini e AWS Bedrock (variantes Anthropic + OpenAI) leem PDFs como partes de ficheiro sem mais configuração do que escolher o provedor. |
| **3. 🖥️ PDF local em Apple Silicon** | PDF | O [oMLX](https://github.com/jundot/omlx) traz o Microsoft Markitdown e converte o PDF no servidor, então o modelo lê texto. PDFs digitalizados precisam de um motor OCR selecionado no oMLX ([Unlimited-OCR-2](https://huggingface.co/baidu/Unlimited-OCR-2) é uma opção ajustada; o PaddleOCR-VL é aceito mas emite tokens de layout). Aponte o plugin ao oMLX como provedor OpenAI-Compatible personalizado, com **Forçar suporte a PDF** ativo. O PDF nunca sai da sua máquina. |
| **4. 🛠️ Extrator de terceiros (interface online do MinerU)** | PDF, Office, imagens | Use o [serviço online MinerU Extractor](https://mineru.net/OpenSourceTools/Extractor) para uma interface manual rápida, sem configurar um token de API. Coloque o `.md` descarregado no seu vault e ingira-o como uma nota Markdown normal. |
| **5. 🔌 Forçar suporte a PDF** | PDF | Para qualquer outro endpoint compatível com OpenAI ou Anthropic que aceite partes de ficheiro (Configurações → Configuração LLM → Parâmetros LLM avançados). As falhas aparecem como um Notice localizado. |
| **6. 🖼️ Imagens Markdown incorporadas** | `![[image.png]]` e `![alt](image.png)` locais dentro de `.md` | Ative **Analisar imagens incorporadas durante a ingestão Markdown** nas Configurações avançadas. Cada imagem local é analisada a par dos parágrafos Markdown mais próximos. |

<details>
<summary>🔧 <strong>Infraestrutura, cache limitada, limites de tokens e ressalvas dos formatos Office</strong></summary>
<br/>

- **Limites do MinerU e ciclo de vida do token** — o token vive no SecretStorage e expira ao fim de cerca de 90 dias (um aviso `401` indica a página onde o renovar). Os limites são 200 MB / 200 páginas por PDF e 256 MB / 10 000 ficheiros por pacote.
- **Imagens dos pacotes MinerU** — as imagens extraídas dos arquivos do MinerU são guardadas em pastas do cofre com nome por hash de conteúdo (até 5 MB por imagem, 50 MB no total, 50 ficheiros), ligadas na nota convertida, e quaisquer imagens descartadas ou não gravadas aparecem no relatório de ingestão.
- **Limites das imagens incorporadas e rasto de auditoria** — são enviadas em pacotes de evidência visual de 20 MiB, com um limite de 10 MiB por imagem; os URLs remotos nunca são descarregados. Ative opcionalmente **Salvar evidências visuais de imagens incorporadas na página de origem** para acrescentar uma secção de auditoria recolhível à página de origem gerada.
- **🗄️ Cache limitada** — `.obsidian/plugins/karpathywiki/pdf-cache/` guarda o Markdown convertido, indexado por hash de conteúdo + modelo + versão do conversor; tetos de 100 MB no total / 1 000 entradas / 10 MB por entrada, com remoção LRU pela data de modificação.
- **📝 Sidecar opcional no vault** — Configurações → Configuração do Wiki → Pasta Wiki → **Gravar o Markdown convertido no Vault** escreve `<basename>.pdf.md` ao lado do PDF de origem (desligado por padrão — só a cache é o padrão).
- **🛡️ Prompt de transcrição literal** — conversão ao estilo OCR com os marcadores anti-alucinação `[illegible]` / `[figure: ...]`; as cercas de código markdown que os modelos locais pequenos acrescentam são removidas antes da escrita na cache.
- **🔁 Citações literais na página de origem** — cada página `sources/<slug>.md` gerada traz uma secção *Menções na fonte*, construída a partir das mesmas citações literais que a extração capturou por entidade e por conceito, para que o documento subjacente tenha um rasto fundamentado até ao seu texto de origem.
- **Ressalva para os formatos Office** — o Obsidian não desenha `.docx` / `.xlsx` / `.pptx` nativamente ([file-formats](https://obsidian.md/help/file-formats)), por isso o fluxo prático é: o MinerU converte para `.md`, o plugin ingere esse `.md` em páginas wiki, e o ficheiro Office original fica guardado para referência. Use um plugin da comunidade como Pandoc Plugin / Docxer / Md Importer / Office Reader se precisar de pré-visualizar ficheiros Office no editor.

</details>

📖 Guias completos de configuração para todos os caminhos (provedores cloud, níveis de hardware do oMLX, instalação do MinerU, conversão EPUB offline via Pandoc/Calibre, manutenção da cache) → **[docs/PDF-OCR-GUIDE.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/PDF-OCR-GUIDE.md)**

### 💬 Consulta e manutenção

**Recuperação e respostas**

- 🧭 **Cascata PPR de 5 estágios** — o Personalized PageRank sobre `[[wiki-link]]` dá contexto multi-hop guiado pelo grafo (veja [Como funciona a recuperação](#-como-funciona-a-recuperação)).
- 🔤 **Pontuação lexical que lê o corpo do texto** — o caminho rápido pontua o título, os aliases, o resumo e o corpo do texto com BM25F, por isso o texto mais longo de uma página chega ao avaliador. As palavras comuns que aparecem em todo o corpo são reduzidas em peso; as correspondências de título, alias e resumo mantêm-se inalteradas. É a maior melhoria na recuperação que este projeto já fez.
- 🧩 **Páginas relacionadas com duplo limite** — uma página hub já não consegue arrastar todas as outras para si. As listas são recalculadas a cada escrita segundo `RELATED_BUDGET` (`noteGrounded` + `crossSource`, ex. `standard: 5 + 3 = 8`) e limites de páginas irmãs por nível (`3 / 3 / 2 / 1`).
- 📏 **Orçamento de resposta adaptável e imagens dinâmicas** — o modo automático usa `64K` tokens para fornecedores cloud e `8K` para execuções locais (limitado à janela de contexto do modelo; valores explícitos e `0` ilimitado mantêm prioridade). Modelos multimodais do Query Wiki anexam dinamicamente figuras relevantes do cofre dentro do orçamento, calibrando pelo uso real de tokens. As imagens das consultas são reduzidas, obtidas uma vez por turno, e a primeira imagem que pede explicitamente é mantida inteira.
- 🔖 **Citações em forma académica** — cada afirmação remete por nota de rodapé para as páginas wiki de onde veio; uma citação cujo destino não pode ser resolvido aparece como não verificada em vez de como um link morto. O compositor cresce com o seu conteúdo, e limpar o histórico limpa de facto o registo.
- 🪟 **Painel lateral à direita** — o Consultar Wiki abre num painel lateral direito ao estilo Copilot em vez de um modal centrado. O estado de cada turno usa marcas finas, e a lista flutuante de perguntas pode ser aberta pelo teclado.
- 🔁 **Tentar novamente após uma falha, resultados mais claros** — um turno de consulta com falha mostra um botão **Tentar novamente**, e Tentar novamente mantém o seu rascunho editado. Os resultados assinalam as páginas deixadas de fora pelo orçamento, as imagens anexadas e se um pedido de visão recuou para texto.
- 🕸️ **Vista de grafo colorida por etiqueta** — um comando abre o grafo nativo do Obsidian filtrado para a sua pasta wiki, com um grupo de cores por etiqueta e `Forces` recomendadas (`0.5 / 20 / 0.75 / 500`) apenas se os quatro controlos ainda estiverem de fábrica. Cores ou forças ajustadas à mão nunca são sobrescritas. `index.md` e `log.md` ficam de fora porque o tamanho do nó é o número de ligações: um índice que aponta para todas as páginas transforma o grafo numa estrela onde não há nada para ver.

**Manutenção e reparação**

- 🔍 **Verificação de saúde do Lint** — um único comando apanha duplicados, links quebrados, páginas vazias, órfãs, aliases ausentes e contradições. Também lista as páginas hub cuja vizinhança cristalizou — um hub que ocupa o lugar de ligações que o conteúdo já não consegue fazer.
- 🕰️ **Páginas atrasadas em relação à sua fonte mais recente** — as páginas de entidades e conceitos registam uma versão para cada fonte. O Lint da wiki lista as páginas que uma nova ingestão não alcançou (por exemplo, uma página cuja escrita foi cortada pelo comprimento) em «Páginas escritas a partir de uma versão anterior de uma fonte»; as páginas com `reviewed: true` são incluídas. Depois de verificar uma página, elimine a entrada `source_revisions:` correspondente.
- ⚡ **Correção inteligente de tudo** — pede confirmação e depois executa a reparação em ordem causal: preencher aliases → fundir duplicados → corrigir links quebrados → ligar órfãos → expandir páginas vazias, com relatório por fase.
- 🧷 **Mesclar duplicatas pergunta primeiro** — a caixa de diálogo mostra uma pré-visualização de até 10 pares de duplicatas e avisa quando a lista está incompleta.
- 📊 **Painel de histórico de operações** — interface pesquisável e filtrável das ingestões passadas, dos relatórios de Lint e das execuções de manutenção.
- 🔄 **Reconstruir wiki a partir de todas as fontes** — relê todas as fontes com o modelo e definições atuais, reconstruindo páginas de fonte única, fundindo páginas partilhadas e preservando páginas `reviewed: true` (com contagens prévias de tokens e páginas).
- ♻️ **Verificar e reprocessar notas atualizadas** — identifica notas alteradas sem chamadas LLM durante a análise; depois escolhe as notas a reprocessar numa lista de verificação, e voltam a passar pela fila em lote, barra de progresso e relatório.
- 🕒 **Agendamento por horas permitidas (UTC)** — menus suspensos opcionais (visíveis apenas com monitorização automática ou Lint periódico), com suporte à meia-noite e limite diário. As falhas não transitórias contam para o limite diário, e um ficheiro é removido após 3 delas. Cancelar uma fila agendada em execução pausa a fila restante; abra a fila a partir da barra de estado e escolha **Executar agora** para retomar.
- 🗂️ **A fila num relance** — quando há ficheiros agendados à espera, clique na barra de estado para abrir a fila, ver os ficheiros em espera, a próxima janela permitida e o orçamento diário, e executar ou limpar a fila.

[![Relatório do Lint — a linha de estado, os links quebrados encontrados e o botão Correção inteligente de tudo que os repara numa só passagem](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-08-lint-report.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-08-lint-report.webp)

<details>
<summary>⚙️ <strong>Barreiras que correm antes de o provedor cobrar a chamada e definições que moldam uma execução</strong></summary>
<br/>

**Barreiras anteriores à chamada e controlos de recurso**

- 🛡️ **Barreira de pré-ingestão** — notas vazias, só com espaços ou só com frontmatter são rejeitadas antes de qualquer chamada ao LLM; a deduplicação por hash de conteúdo apanha ficheiros idênticos em caminhos diferentes.
- 🚦 **Barreira de candidatos de ingestão** — opcional (`skipMentionOnlyCandidates`, desligado por padrão). Um candidato nomeado apenas entre parênteses, numa enumeração ou num item de lista curto é podado antes de custar uma geração e uma chamada de deduplicação. Aplica-se só aos idiomas com perfil medido; as notas multilingues nunca são filtradas em silêncio.
- 🚧 **Links quebrados deixados por resolver** — Configurações → Avançado → **Criar páginas de stub para links não resolvidos** (ligado por padrão). Desligue-o e um link quebrado fica visível em todos os relatórios do Lint até uma fonte real o definir, em vez de se tornar uma página de marcador vazia.
- 🔁 **Interruptor do avaliador antigo** — Configurações → Avançado → **Antigo avaliador de consultas** corre a ordenação linear anterior, ajustada à mão, em vez do avaliador BM25F padrão.

**Oito definições que moldam uma execução**

A maior parte do que o plugin faz está decidida por si. Estas oito definições mudam isso, e cada uma delas é a resposta a uma falha que alguém encontrou:

| Definição | Onde | O que muda |
| --- | --- | --- |
| **Streaming das requisições de ingestão** | Mostrar configurações avançadas | `auto` usa streaming no telemóvel; `always` e `never` forçam a escolha. O streaming mantém uma ingestão longa abaixo do tempo de inatividade de um provedor. |
| **Nível de raciocínio** | Parâmetros LLM avançados | `default` / `low` / `medium` / `high`. O AI SDK traduz o nível por provedor, por isso não há nenhum campo de provedor escrito à mão. |
| **Máx. tokens de saída por chamada** | Parâmetros LLM avançados | Funciona nos dois sentidos: suba quando um modelo de raciocínio gasta o orçamento antes de escrever, desça para limitar o custo. Vazio pede ao modelo o seu próprio teto. |
| **Janela de contexto do modelo** | Parâmetros LLM avançados | O teto já não pode exceder a janela, por isso um modelo local pequeno nunca recebe um número que não consegue aceitar. |
| **Paralelismo LLM** | Configuração LLM | 1–20 chamadas em paralelo. Mais alto termina uma ingestão grande mais cedo; mais baixo mantém um modelo local dentro da sua memória. |
| **Prioridade de extração e Requisitos de conteúdo** | Mostrar configurações avançadas | Texto livre escrito em `schema/config.md`. Molda o que o modelo extrai sem que você edite o schema à mão. |
| **Modo de saída e raciocínio por etapa** | Parâmetros LLM avançados | Substitui o modo de texto ou o nível de raciocínio de uma etapa — extração, fusão, consulta — sem mudar as restantes. |
| **Ficheiros excluídos** | A própria lista do Obsidian | A ingestão de pastas, o monitor de ficheiros e o caminho automático respeitam as exclusões que você define no Obsidian. |

</details>

### 🦙 Local primeiro

- 🖥️ **Ollama, LM Studio, OpenRouter, endpoint à medida** — funcionam de imediato. Os modelos locais servem bem para consulta (janelas de contexto mais pequenas); a ingestão de um vault de 2 000 páginas costuma pedir um modelo cloud de contexto longo.
- 📄 **OCR de PDF totalmente local em Apple Silicon** — veja [Ingestão de documentos / PDF / imagens](#-ingestão-de-documentos--pdf--imagens) acima.
- 🔐 **ChatGPT Plan (Codex OAuth)** — loopback no desktop ou código de dispositivo no telemóvel; as credenciais vivem apenas no SecretStorage do Obsidian.

### 🌐 Idioma

- 🌍 **14 idiomas de interface** — English, 简体中文, 繁體中文, 日本語, 한국어, Deutsch, Français, Español, Português, Italiano, Русский, Nederlands, Polski, ไทย. O idioma da interface e o da saída da wiki são independentes — a sua wiki pode estar em chinês com a interface em inglês.
- 📚 **14 idiomas de saída da wiki** — o mesmo conjunto; escolha em Configurações → Configuração do Wiki, mais uma opção de entrada personalizada para prompts pontuais.
- **Todas as strings de interface traduzidas por locale** — cada rótulo, cada modal e cada aviso. Acrescentar outro idioma depende de contribuidores (o padrão da PR #159).

[![O idioma da interface e o idioma de saída da wiki são duas definições separadas, por isso uma wiki em chinês pode correr atrás de uma interface em inglês](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-06-language-settings.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-06-language-settings.webp)

### 📝 Chaves de frontmatter que o plugin lê

Estas chaves nas suas próprias notas mudam o que a ingestão faz. Todas são opcionais, e uma nota sem elas comporta-se exatamente como antes.

| Chave | Forma | O que o plugin faz com ela |
| --- | --- | --- |
| `aliases` | lista | Outros títulos a que a nota responde. São transportados para a página `sources/` da nota e contados ao decidir se o tema da nota já tem página. |
| `tags` | lista | São propostos como `domains:` na página escrita para o tema da própria nota. |
| `language` | cadeia | O idioma da nota. Se diferir do idioma de saída do seu wiki, o plugin ignora a verificação que descarta nomes que um texto apenas menciona: esses nomes são traduções. |
| `sourceLemma` | `false` | Impede a página que a ingestão criaria de outra forma para o nome de ficheiro da nota. |

**Porque existe `sourceLemma: false`.** A ingestão escreve uma página para o tema de uma nota, porque a extração registra o que um texto menciona, não sobre o que ele é. Isso está certo para `Klotho.md` e errado para `2026-06-01 reuniao.md` ou um artigo recortado: o nome de ficheiro nomeia um contentor, nada irá alguma vez ligar para ele, e a página é uma que não pediu. Acrescente a chave a essas notas. Qualquer nota sem ela fica igual.

---

## 🌐 Ecossistema

O plugin compõe-se com o resto do seu stack do Obsidian — cada ferramenta abaixo liga-se ao grafo `[[wiki-link]]` sem alterações de código.

- 📄 **[Backend multiformato MinerU](https://mineru.net/apiManage/docs)** — o que antes era um passo separado de CLI ou de interface é agora um interruptor do plugin; veja [Ingestão de documentos / PDF / imagens](#-ingestão-de-documentos--pdf--imagens). O [serviço online do MinerU](https://mineru.net/OpenSourceTools/Extractor) e o [MinerU auto-hospedado](https://github.com/opendatalab/mineru) também são suportados.
- 🕸️ **Obsidian Graph View** — abra o grafo nativo em qualquer página wiki; cada `[[wiki-link]]` torna-se um nó e cada backlink uma aresta. Integrado, zero de tamanho extra no bundle. O comando **Renderizar o grafo do LLM Wiki configurado** abre a mesma vista, já filtrada para a sua pasta wiki, colorida por etiqueta e com forças padrão mais claras.

  [![A Graph View nativa do Obsidian após o comando "Renderizar o grafo do LLM Wiki configurado": filtrada para a pasta wiki, colorida por tag](https://raw.githubusercontent.com/GD4AI/obsidian-llm-wiki/main/docs/assets/readme/readme-05-graph-view.webp)](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/assets/readme/readme-05-graph-view.webp)

- ✂️ **[Obsidian Web Clipper](https://obsidian.md/clipper)** — extensão oficial do navegador. Guarde páginas web (artigos, posts de blog, tópicos do Reddit, Hacker News, artigos científicos, transcrições do YouTube) em qualquer pasta do seu vault e depois execute **Ingerir de pasta** para extrair entidades e conceitos em lote.
- 📊 **[Dataview](https://github.com/blacksmithgu/obsidian-dataview)** — consulte a wiki como uma base de dados com DQL (`LIST FROM "wiki/entities" WHERE contains(tags, "person")`) ou a API JS. O plugin escreve frontmatter padrão (`tags:`, `type:`, `aliases:`) em todas as páginas.
- 🌿 **Git** — versione o seu vault com qualquer cliente Git. Como o plugin nunca reescreve os seus ficheiros de origem e escreve apenas em `wiki/`, o `git diff` separa com clareza as suas edições do conteúdo gerado pelo LLM.
- 🎞️ **[Marp Slides](https://github.com/samuele-cozzi/obsidian-marp-slides)** — transforme qualquer página wiki em apresentações através do frontmatter do Marp (`marp: true`).
- 🖼️ **Canvas** — arraste cartões da wiki para a tela infinita nativa do Obsidian e monte guias de estudo, mapas mentais ou sínteses de investigação a partir de `[[wiki-links]]`.

---

## 🔍 Como funciona a recuperação

A maioria dos plugins de «busca com IA» fragmenta as suas notas em chunks e converte-os em embeddings numa base de dados vetorial. Nós não. O [argumento do Karpathy contra o RAG](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f) é simples: a fragmentação quebra a capacidade de o LLM raciocinar por todo o seu grafo de conhecimento — e o argumento aguenta na prática. Em vez disso, percorremos o grafo que você já mantém, escrevendo `[[wiki-links]]`.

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

### A cascata de seleção de sementes de 5 estágios

Quando você pergunta *"Quem fundou a Microsoft?"*, o Consultar Wiki corre cinco estágios antes de gerar qualquer resposta:

1. **Caminho rápido lexical** — BM25F sobre o título, os aliases, o resumo e o corpo do texto de cada entidade e conceito, com saturação por campo e IDF a partir de uma tabela real de frequência documental. Grátis, instantâneo, e a etapa que decide o que acontece a seguir.
2. **Geração de palavras-chave pelo LLM** — o LLM propõe 8–12 palavras-chave entre idiomas a partir da sua pergunta (resolve sinónimos, abreviaturas e termos que a correspondência por tokens deixaria de fora, numa única chamada ao LLM).
3. **Varredura local de substrings** — cada palavra-chave gerada é comparada outra vez, localmente, com títulos de páginas, aliases e trechos do corpo. Sem chamada extra ao LLM; completa a recuperação, que aguenta ruído.
4. **Fallback semântico do LLM** — quando o caminho lexical mais a varredura devolvem sinais fracos, o LLM volta a semear os top-N candidatos sobre a wiki inteira, numa passagem semântica.
5. **Expansão do grafo por PPR** — Personalized PageRank (Haveliwala 2002) sobre o grafo `[[wiki-link]]`, a partir do conjunto de sementes candidatas. É daqui que vem o contexto multi-hop guiado pelo grafo: *"Bill Gates"* → *"Microsoft"* → *"concorrentes"*, e não apenas a sobreposição literal de títulos.

A cascata interrompe-se no estágio que devolveu sinal suficiente — sem custo fixo de 5 estágios, sem chamadas ao LLM quando o caminho lexical basta, e o fallback semântico só entra quando o caminho lexical mais a varredura não chegam.

A recuperação está também mais rápida e usa menos memória: num vault grande, a primeira consulta espera cerca de metade do tempo e usa cerca de metade da memória, e as perguntas seguintes continuam rápidas. Algumas consultas devolvem resultados diferentes da versão anterior, e as correspondências de palavras raras aumentam.

### Expansão da consulta, e um caminho de volta

Quando a cascata chega ao estágio do grafo, a consulta é expandida duas vezes antes de as sementes serem escolhidas: primeiro com os termos da própria wiki, depois com termos propostos pelo LLM. Os termos de expansão pesam em conjunto no máximo metade da consulta original, para que uma palavra rara ou uma consulta de um único título não seja afogada por um grande conjunto de termos de expansão. Quando esse limite é atingido, as páginas candidatas posteriores vêm da execução de expansão sem limite, para que as páginas relacionadas não sejam todas descartadas.

A alteração corrige os principais problemas das consultas de título exato e de palavras raras. Tem um custo: quando o limite é atingido, corre uma pesquisa local adicional, e no orçamento de 8K dos modelos locais as páginas acrescentadas podem ser descartadas. A expansão não melhora todas as perguntas: alguns tipos de pergunta continuam fracos, acompanhados em [Issue #1255](https://github.com/GD4AI/obsidian-llm-wiki/issues/1255).

Se os resultados piorarem em relação à versão anterior, abra **Antigo avaliador de consultas** em `Configurações → Mostrar configurações avançadas` para voltar ao método de pontuação anterior.

### Personalized PageRank em escala

Usamos Monte Carlo PPR (Fogaras 2005) — 3 000 caminhadas aleatórias × 50 passos cada — com a regra dos becos sem saída de Haveliwala 2002. O custo é $O(K \times L)$ ($K$ = caminhadas, $L$ = passos por caminhada), independente do número de páginas, por isso um vault de 2 000 páginas vê a mesma latência de expansão que um vault de 200 páginas.

`PPR @5 = 27.1%` contra uma referência pure-kNN de `24.1%` num vault do projeto. O corpus não é público, por isso leia o número como a comparação que o projeto fez para si mesmo, e não como uma afirmação sobre o seu vault; `tools/dev-instrument/run-recall-harness.mjs` é o instrumento que mede a recuperação num vault.

### Por que nenhum embedding

Rejeitámos de propósito o caminho do embedding na [Issue #175](https://github.com/GD4AI/obsidian-llm-wiki/issues/175). O sinal do grafo já lá está — cada `[[wiki-link]]` é uma aresta «estes estão relacionados» feita à mão — e a maioria dos provedores que suportamos (Ollama, LM Studio, Anthropic, Bedrock, Kimi, GLM, MiniMax) não tem sequer um endpoint `/v1/embeddings`. Acrescentar um modelo de embedding significaria um download por página, um adaptador por provedor e zero benefício na qualidade da recuperação.

---

## 🤖 Modelos

Quinze provedores identificados, mais qualquer endpoint compatível com OpenAI ou Anthropic. A tabela completa de escolha por nível — cloud, local, OCR, quantização, hardware — está em **[docs/MODEL-GUIDE.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/MODEL-GUIDE.md)**, verificada contra [models.dev](https://models.dev/).

- **Cloud de fronteira** — Anthropic, OpenAI, Google Gemini, xAI Grok, Moonshot Kimi, Zhipu GLM, MiniMax. PDF nativo em Anthropic, OpenAI e Gemini.
- **Baixo custo e pesos abertos** — DeepSeek, Alibaba Qwen, Step, Tencent Hunyuan, Xiaomi MiMo, Google Gemma.
- **Empresas** — AWS Bedrock (variantes Anthropic e OpenAI, com autenticação por chave de API, SSO ou IAM) e ChatGPT Plan através de Codex OAuth.
- **Locais e gateways** — Ollama, LM Studio, OpenRouter, gateways compatíveis com Anthropic.

### O que importa

- 🧠 **Janela de contexto ≥ 200K tokens** para vaults com mais de cerca de 500 páginas. Abaixo de 200K a cascata pode descartar estágios anteriores para caber.
- ⚖️ **A qualidade no seguimento de instruções** importa mais do que a inteligência bruta na extração — escolha um modelo que siga o schema, e não apenas o maior número do leaderboard.
- 🔌 **O endpoint de embeddings é irrelevante** — não usamos embeddings. Um provedor sem `/v1/embeddings` serve perfeitamente.
- 🦙 **Local para consultar, cloud para ingerir** — a ingestão de um vault de 2 000 páginas normalmente pede um modelo cloud com janela de contexto longa; um modelo local de 262K cobre a maioria das consultas.
- 🔧 **Cabeçalhos personalizados e streaming resiliente** — cada provedor inclui um campo de texto livre para cabeçalhos próprios logo abaixo do campo API Base URL (traz um preset OpenCode e uma variante `/v1/responses`). Quando um pedido de origem cruzada é recusado no desktop, o streaming é retomado por um transporte `node:https` em vez de ficar por uma resposta em buffer.

<details>
<summary>🔐 <strong>Fronteiras de autenticação dos provedores: Codex OAuth e AWS Bedrock (chave de API / SSO / IAM)</strong></summary>
<br/>

### Anthropic vs OpenAI vs Codex OAuth — são provedores distintos

- **Anthropic (e a sua variante Bedrock)** — chave da API Anthropic Platform, faturada à parte.
- **OpenAI** — chave da API OpenAI Platform, faturada à parte.
- **ChatGPT Plan (Codex OAuth)** — experimental, um provedor distinto que usa a franquia Codex elegível depois de entrar pelo navegador ou por código de dispositivo; a disponibilidade segue as políticas de autenticação e de franquia do OpenAI Codex, e não o nome do plano. É compatibilidade de terceiros com o Codex, não uma parceria com a OpenAI nem uma API genérica do ChatGPT.

### AWS Bedrock — três modos de autenticação

Configurações → Configuração LLM → Bedrock (Anthropic / OpenAI) suporta três modos de autenticação, e pede apenas os dados de que cada modo precisa:

- **Chave de API** — o caminho do token bearer; a escolha recomendada para quem já usa uma chave de API do Bedrock.
- **SSO** — fluxo de dispositivo do IAM Identity Center. Clique em **Iniciar sessão com AWS SSO**, cole no navegador o código de verificação, e o plugin troca o token SSO guardado no SecretStorage por credenciais temporárias da função, assinando cada pedido com SigV4 escrito à mão (sem acrescentar o AWS SDK).
- **IAM** — chaves de acesso estáticas para ambientes sem SSO (CI, tarefas em lote agendadas), guardadas no SecretStorage e memorizadas em memória.

Os três modos partilham a mesma disciplina do SecretStorage do Obsidian (nenhuma credencial em `data.json`, nos logs ou na documentação) e a mesma implementação OIDC + SigV4 escrita à mão, sem AWS SDK.

</details>

📖 Tabela de escolha completa (cloud + local + OCR de PDF + Codex OAuth + quantização + níveis de hardware) → **[docs/MODEL-GUIDE.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/MODEL-GUIDE.md)**

---

## ❓ FAQ

### O que o plugin faz na prática?
Escolha uma nota, uma pasta ou uma seleção de ficheiros: o LLM extrai entidades e conceitos e escreve uma wiki interligada, com `[[bidirectional links]]`, dentro de `wiki/`. Faça uma pergunta e a resposta vem dessas páginas, com citações. As suas notas originais nunca são modificadas.

### A minha wiki atual está segura entre atualizações?
✅ Retrocompatível desde a v1.0.0. Defina `reviewed: true` em qualquer página para a proteger de ser sobrescrita. As atualizações nunca reescrevem o seu vault, e a conversão de PDF fica só na cache por padrão, a não ser que opte pelos sidecars no vault. As páginas de entidades e conceitos guardam agora um campo adicional `source_revisions:`; as páginas antigas carregam como antes, sem migração.

### Em que difere de um chatbot RAG?
Sem fragmentação, sem embeddings, sem base de dados vetorial. O Personalized PageRank corre sobre o grafo `[[wiki-link]]` que você já mantém, o que dá contexto multi-hop a custo zero de embedding.

### Como controlo os custos de API?
Use a granularidade de extração **Grosseira** ou **Mínima** na ingestão em lote. Os ficheiros já ingeridos são ignorados automaticamente. A manutenção automática está **DESLIGADA** por padrão, e o Lint mostra contagens exatas antes de executar as correções — nada é cobrado sem a sua aprovação. Alguns prompts reutilizam a cache do lado do fornecedor para reduzir o custo e a espera de chamadas repetidas: a Anthropic guarda em cache os prompts de sistema mais longos, e os pontos finais oficiais diretos da OpenAI também tentam reutilizar a cache. Nem todos os pedidos repetidos acertam na cache.

### Como cancelo uma operação em curso?
Clique na barra de estado (mostra *"Ingerindo... clique para cancelar"*) ou use `Cmd+P` / `Ctrl+P` → **"Cancelar ingestão atual"**. A operação para de forma limpa no limite do lote seguinte. Se uma execução da fila agendada for cancelada, a fila restante fica em pausa até abrir a fila a partir da barra de estado e escolher **Executar agora**.

### Onde obtenho ajuda?
[GitHub Issues](https://github.com/GD4AI/obsidian-llm-wiki/issues) para relatar erros · [GitHub Discussions](https://github.com/GD4AI/obsidian-llm-wiki/discussions) para perguntas e pedidos de funcionalidades · Consola de programador (`Ctrl+Shift+I` / `Cmd+Option+I`) para os logs do plugin.

---

## 🔒 Privacidade

Este plugin está listado no Mercado de Plugins da Comunidade do Obsidian e passa por revisão automática de segurança e permissões.

- 🚫 **Sem backend próprio, sem telemetria, sem recolha de dados.** Software puramente local a correr dentro do Obsidian. O plugin não opera nenhum servidor e não envia nada a lado nenhum.
- 🔐 **O acesso à rede é opcional e explícito.** Existe apenas para chegar aos serviços que você configura: o seu provedor LLM e — se ativar o backend de documentos MinerU — `mineru.net`. Esse segundo é a exceção que vale a pena nomear: carrega o documento para uma jurisdição que você não escolheu e que não publica qualquer declaração de retenção. [Onde o seu documento é processado](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/docs/PDF-OCR-GUIDE.md#-where-your-document-is-processed) lista todos os caminhos e para onde vai o ficheiro.
- 📁 **O acesso aos ficheiros do vault** serve exclusivamente para gerir a wiki (ler notas, gerar páginas em `wiki/`, procurar links quebrados, detetar duplicados). O plugin nunca modifica os seus ficheiros de origem.
- 📋 **O acesso à área de transferência** é usado exclusivamente pelo botão "Copiar" do painel de consulta — e só quando você clica nele.
- 🛡️ **Menor risco de injeção de prompt** — o conteúdo das notas, as páginas da wiki, o histórico de conversas e as páginas recuperadas são marcados como dados, e não como instruções, antes de entrarem no prompt de um modelo.

Para que os dados fiquem totalmente no seu equipamento, use **Ollama** ou **LM Studio**. Com um provedor local, os seus dados nunca saem da sua máquina.

---

## 💖 Apoiar

O Karpathy LLM Wiki é gratuito, auto-hospedado e não tem backend próprio. Se passou a ser uma parte importante do seu fluxo de conhecimento:

- ☕ **[Pague-me um Ko-fi](https://ko-fi.com/greenerdalii)** — uma vez ou por mês
- 💳 **[Gorjeta via PayPal](https://paypal.me/greenerdalii)** — gorjeta única
- ⭐ **[Dê uma estrela ao repositório](https://github.com/GD4AI/obsidian-llm-wiki)** — ajuda outras pessoas a descobrir o projeto

Obrigado a quem apoia o projeto:
[@jameses-cyber](https://github.com/jameses-cyber), [@issaqua](https://github.com/issaqua), Dikson Choi, John, Peter

---

### 🛠️ Contribuir

Relatos de erros e pull requests são ambos bem-vindos. O [CONTRIBUTING.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/CONTRIBUTING.md) cobre o build, o ciclo de testes e as verificações que uma alteração tem de passar; o [CODE_OF_CONDUCT.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/CODE_OF_CONDUCT.md) é curto. O [ROADMAP.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/ROADMAP.md) mostra o que está planeado, e o [CHANGELOG.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/CHANGELOG.md) regista o que foi lançado.

**Compilar a partir do código-fonte:** `pnpm install`, `pnpm build:dev`, `pnpm gate:1` — o último corre lint, verificação de arquitetura, verificação de tipos, build, testes e CSS lint num único comando. O `tools/dev-instrument/` é o instrumento de medição, apenas para desenvolvimento: corre o verdadeiro `WikiEngine.ingestSource` contra uma pasta no disco sem runtime do Obsidian e imprime a contagem de tokens e o tempo decorrido por tarefa, que é de onde vêm os números de desempenho do changelog. A CLI para o utilizador final está num repositório irmão — `npm i -g karpathywiki-cli`.

## 🔭 Outros projetos

- **[obsidian-llm-wiki-cli](https://github.com/green-dalii/obsidian-llm-wiki-cli)** — o mesmo `WikiEngine` sem renderizador: `npm i -g karpathywiki-cli`, depois `karpathywiki-cli ingest --sources <path> --wiki <path> --provider <id> --key <key>`.
- **[pi-shift-router](https://github.com/green-dalii/pi-shift-router)** — um router ao nível da tarefa para o [pi-coding-agent](https://github.com/earendil-works/pi): um juiz pequeno marca cada turno como rotineiro ou consequente, e o nível escolhido conduz o modelo, as ferramentas e a cadeia de fallback. MIT. → [shiftrouter.greenerai.top](https://shiftrouter.greenerai.top/)
- **[dsh-shift-router](https://github.com/green-dalii/dsh-shift-router)** — a mesma abordagem de routing para o runtime do [dsh-coding-agent](https://github.com/earendil-works/dsh). MIT.
- **[dsh-plugin-dev-skill](https://github.com/green-dalii/dsh-plugin-dev-skill)** — o fluxo de trabalho de plugins do Obsidian do lado do DSH: monta um espaço de trabalho, conduz o ciclo Red→Green, corre as mesmas verificações de qualidade que este repositório usa e deixa um ramo `feat/*` ou `fix/*` pronto para lançamento.

---

## 📜 Licença e créditos

Licença Apache, Versão 2.0 — veja [LICENSE](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/LICENSE), [NOTICE](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/NOTICE) e [THIRD-PARTY-NOTICES.md](https://github.com/GD4AI/obsidian-llm-wiki/blob/main/THIRD-PARTY-NOTICES.md).

**Construído com:**

- 💡 [LLM Wiki do Andrej Karpathy](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f) — o conceito original
- 🛠️ [Obsidian Plugin API](https://docs.obsidian.md/Plugins/Getting+started/Build+a+plugin)
- 🔌 [Vercel AI SDK v7](https://ai-sdk.dev/) (`@ai-sdk/openai`, `@ai-sdk/anthropic`, `@ai-sdk/openai-compatible`) através do `requestUrl` do Obsidian
- 🧮 [Personalized PageRank (Haveliwala 2002)](https://www-cs.stanford.edu/~taherh/papers/topic-sensitive-pagerank-tkde.pdf) e [Monte Carlo PPR (Fogaras 2005)](https://www.cs.cmu.edu/~dpelleg/download/pagerank.pdf) — os algoritmos de recuperação

**Mantenedores:** [@green-dalii](https://github.com/green-dalii) (autor) · [@DocTpoint](https://github.com/DocTpoint) (co-mantenedor desde setembro de 2026)

[![Star History Chart](https://api.star-history.com/chart?repos=GD4AI/obsidian-llm-wiki&type=timeline&legend=bottom-right&sealed_token=Xa2Oeo4ZXfP48muFa_nEj7wrUaENRLnE0bXSZM7EKTUhHHlmnDFmmxSW80NS8-kXm4kDDMbdzkrZ0MtcqUcmAxB1a1FVVmIIimncTWL9Zg7Ms7j8gnjdCpd0-SyvSc5ubCtUB2zkqtn_V4alrEi7UbBpTlNTdHPva_Vuar5lx9d-ousGG-zhpUk3cGaw)](https://www.star-history.com/?repos=GD4AI%2Fobsidian-llm-wiki&type=timeline&legend=bottom-right)
