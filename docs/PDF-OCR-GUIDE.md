# 📄 PDF Ingest & OCR Guide

**Last updated:** 2026-12-24

The Karpathy LLM Wiki plugin ingests documents through four paths that share the same Markdown output cache — what differs is **what runs the model**. The plugin can (a) send a PDF straight to a cloud provider's `/v1/chat/completions` or `/v1/messages` (Anthropic) endpoint as a file part, (b) route PDF / images / Office documents through the **built-in MinerU backend** (v1.27.0+, no extra setup), (c) run a fully local pipeline on Apple Silicon via [oMLX](https://github.com/jundot/omlx) + Markitdown, or (d) accept Markdown converted elsewhere (MinerU's online extractor for users who prefer a UI over an API token) as a regular text source. This page covers all four paths in the order: simplest → most flexible.

> 📖 Quick setup steps are in the README's [Quick Start table](../README.md#-quick-start). This page is the long form.

---

## 🌍 Where your document is processed

The plugin runs no server of its own, but the paths above do not all send your file to the same place — and one of them is not a place you choose. This table is the whole answer; the sections below cover how to pick a path.

| Path | What happens to the file |
|------|--------------------------|
| **Cloud provider, native PDF** | The PDF bytes are read from your vault and sent as a *file part* to the chat provider **you configured** — Anthropic, OpenAI, Google, or AWS Bedrock. It is processed in that provider's region: **the United States by default** for Anthropic, OpenAI and Google, and **the region you configured** for Bedrock, where `eu-central-1` (Frankfurt) serves the same models. OpenAI also offers EU data residency for API customers on request. |
| **Built-in MinerU backend** | The document is uploaded to `https://mineru.net/api/v4`, operated by OpenDataLab (Shanghai AI Lab) on Aliyun infrastructure. |
| **Local OCR** (oMLX + Markitdown on Apple Silicon) | Nothing leaves your machine. This is the only path where the document never crosses a network boundary. |
| **Markdown from elsewhere** | The plugin sees only the text you hand it; whatever produced that Markdown is outside its scope. |

**MinerU's retention terms.** `mineru.net` publishes API documentation but no privacy policy, retention statement, or data-processing agreement that we were able to find. Until a self-hosted endpoint ships ([Issue #404](https://github.com/GD4AI/obsidian-llm-wiki/issues/404)), treat an upload there as leaving your control.

**The provider path is yours to choose, and that is the point.** The plugin never picks a provider on its own — it sends the file to whichever one you configured, under your account and their terms. If your documents are legal, medical, or otherwise jurisdiction-bound, use local OCR, or the cloud path with a provider you already hold a DPA with.

---

## ☁️ Cloud providers with native PDF support

These providers accept PDF file parts directly. No conversion step, no cache orchestration — the provider does everything. Turn on **Force PDF Support** if your provider's name is hidden behind a custom base URL.

| Provider | Model capability | Cost | Notes |
|----------|------------------|------|-------|
| **Anthropic** | Claude Opus 4.8, Sonnet 5, Fable 5 all read PDFs natively | $3-15/M output | Best multi-page table fidelity; clean Markdown output |
| **OpenAI** | GPT-5.6 Luna / Sol / Terra read PDFs natively | $10-60/M output | Strongest on dense scientific layouts |
| **Google Gemini** | Gemini 3.6 Flash, 3.5 Flash Lite — native PDF file parts (since 1.5) | $0.1-1.5/M output | OpenAI-compatible endpoint; 1.05M context |
| **AWS Bedrock** (Anthropic) | Same as Anthropic, billed through AWS | Same as Anthropic | Useful for VPC / compliance |
| **AWS Bedrock** (OpenAI) | Same as OpenAI, billed through AWS | Same as OpenAI | Useful for VPC / compliance |

For other OpenAI/Anthropic-compatible endpoints (DeepSeek, Kimi, GLM, MiniMax, OpenRouter, custom), the PDF support depends on whether the endpoint accepts file parts. **Force PDF Support** in Settings → LLM Configuration → Advanced tells the plugin to attempt the call; the endpoint decides, and failures surface as a localized Notice guiding you to disable the toggle.

### Images on this path are described, not extracted

**This path cannot save a figure as a file.** The provider receives the PDF and answers with Markdown; the only channel back is that text. So the conversion prompt asks the model to render a figure as `[figure: <one-line description>]` (`src/wiki/prompts/pdf.ts:50`) — a description you can search, not an image you can open.

MinerU is different, because its result is an archive: `full.md` plus `images/<hash>.jpg`, which the plugin now writes into `wiki/assets/<content-hash>/` and points the page at (#1083). Nothing on the provider path has an archive to unpack, and the plugin ships no PDF rasteriser — adding one (pdf.js, MuPDF, sharp) is a new runtime dependency for a feature the integration test cannot verify without a real vault.

So pick the backend by what you need from a document, not by which is "better":

| You need | Backend |
|---|---|
| The figures as files you can click, embed or export | **MinerU** |
| Figure *descriptions* in the text, and nothing on disk | Either — the provider path writes them inline |
| Tables and prose from a dense academic layout | Provider path is often stronger |
| Formulas as LaTeX, no API key | MinerU is the only one that emits LaTeX |

When MinerU carries fewer images than the document holds, the ingest report says so, per reason (`Images not saved`). That row is the authoritative answer to "did my figures make it" — it is not silent, and it is not a guess.

---

## 🆕 Built-in MinerU backend (v1.27.0+, #404)

**As of v1.27.0 the plugin ships native MinerU integration** — no CLI, no separate process, no manual conversion step. One setting flip and PDF / images / Office documents route through [MinerU's Precise parser](https://mineru.net/apiManage/docs) inside the plugin.

### What it accepts

| Format | Extensions |
|---|---|
| PDF | `.pdf` |
| Images | `.png`, `.jpg`, `.jpeg`, `.jp2`, `.webp`, `.gif`, `.bmp` |
| Office | `.doc`, `.docx`, `.ppt`, `.pptx`, `.xls`, `.xlsx` |

MinerU's Precise parser handles complex multi-modal documents (text + images + formulas + tables) and converts formulas to LaTeX. The plugin caches the result by `(content hash, model, converter version)` — re-ingesting the same file with the same setup is free.

### Obsidian's native format support — important for Office files

Obsidian's accepted file formats ([file-formats](https://obsidian.md/help/file-formats)) cover Markdown, images, audio, video, and PDF — **but not `.docx` / `.xlsx` / `.pptx`**. So the practical workflow for Office files is: MinerU converts to `.md`, the plugin ingests the `.md` into wiki pages (entities, concepts, sources), and the original Office file is kept in the vault for reference but cannot be inlined-previewed. If you need to inline-preview Office files, use a community plugin such as **Pandoc Plugin**, **Docxer**, **Md Importer**, or **Office Reader**.

### Setup (2 steps)

1. **Get a MinerU API token.** Sign up at [mineru.net](https://mineru.net/apiManage/docs) and copy the token from the API management page.
2. **Configure the plugin.** Settings → Karpathy LLM Wiki → Wiki Configuration → **Markdown Conversion Backend** → pick *MinerU*. Paste the token — it lives in Obsidian SecretStorage, not `data.json` (same discipline as provider API keys).

Click **Test Connection**, then **Save Settings**. `Cmd+P/Ctrl+P` → "Ingest single source" → pick a PDF / image / Office file. The plugin handles the upload, polling, and Markdown cache write transparently.

### Server caps (MinerU side)

- **200 MB / 200 pages per PDF**
- **256 MB / 10,000 files per archive**

For larger jobs, split the source or pre-process into smaller batches. The plugin does not currently chunk single PDFs above the cap.

### When to pick it over the other paths

- **Mixed PDF + Office + images in one workflow** — MinerU handles all three formats through one backend; cloud-native PDF support is PDF-only, local OCR is PDF-only.
- **Complex scientific PDFs with formulas / multi-column layouts** — MinerU's Precise parser is tuned for this and the LaTeX output drops cleanly into a wiki page.
- **Scanned documents where layout matters** — MinerU's OCR preserves structure that pure-vision LLM calls tend to flatten.

If you only ingest plain-text PDFs and care most about cost, **cloud providers with native PDF support** (Anthropic / OpenAI / Bedrock / Gemini) are still the simplest path — see the previous section.

### Privacy-sensitive users: self-host MinerU

The plugin does **not** currently support a self-hosted MinerU endpoint. The base URL is fixed at `https://mineru.net/api/v4` (`MINERU_API_BASE_URL` in `src/constants.ts`) and no setting or secret overrides it, so deploying MinerU yourself is not a path you can take today. It is tracked as [Issue #404](https://github.com/GD4AI/obsidian-llm-wiki/issues/404).

Until it lands, the two options that keep a document under your control are **local OCR** (oMLX + Markitdown on Apple Silicon) and the **cloud provider path** against a provider you hold terms with — both described above, and compared per path in [Where your document is processed](#-where-your-document-is-processed).

---

## 🖥️ Local PDF on Apple Silicon (oMLX + Markitdown)

[oMLX](https://github.com/jundot/omlx) is an LLM inference server with continuous batching and SSD-tiered KV caching, optimized for M-series chips. It **ships Markitdown**: `markitdown[pdf,docx,pptx]==0.1.9` is a hard dependency in its `pyproject.toml`, not an optional extra. So there is nothing to install separately and no second process to run.

**The conversion happens on the server, and the model sees text.** The plugin sends the PDF as a `file` content part; oMLX replaces every file part with the Markitdown output **before** the chat model runs (`preprocess_markitdown_file_parts_async`, `omlx/server.py`). The model you pick for the plugin's conversion step is therefore a *text* model reading Markdown, not a vision model reading pages. That is why this path works with any model oMLX serves, and why it is cheap.

| Layer | What runs it | Role |
|-------|--------------|------|
| **Inference server** | [oMLX](https://github.com/jundot/omlx) | Serves an OpenAI-compatible endpoint. Apple Silicon native. |
| **PDF → Markdown** | Markitdown, bundled in oMLX | pdfminer-based text extraction, server-side. `.pdf`, `.docx` and `.pptx`; `.txt` and `.md` pass through as plain text. |
| **OCR (scanned PDFs only)** | an OCR engine you select in oMLX | Off by default. When set, oMLX renders each page to PNG at 144 DPI and sends it to that model. |
| **Summarization** | any model oMLX serves | The plugin's own extraction prompt, over the converted Markdown. |

**Two limits are oMLX's:** 25 MB per attached file and 5 files per request by default (`markitdown_max_file_size_mb`, `markitdown_max_files_per_request`). The plugin sends one PDF per request, so only the 25 MB ceiling can bind.

**MarkItDown is a dependency, not a download.** `pyproject.toml` pins `markitdown[pdf,docx,pptx]==0.1.9`, and oMLX lists `MarkItDown` in its model list as a `0 B` entry. Load that entry and PDFs convert; there is nothing separate to install.

### The two stages are separate, and it matters for scanned documents

Markitdown extracts an **existing text layer**. A scanned or image-only PDF has none, and oMLX says so rather than returning an empty page:

> No extractable text found. This PDF appears to be scanned or image-only. Select an OCR PDF processing engine for scanned or image-only PDFs.

That message names the setting. oMLX has a **PDF processing engine** selector (`markitdown_pdf_processing_engine`), defaulting to Markitdown. Point it at an OCR-capable model and oMLX renders pages as images for that model instead of extracting text. The engine must be a vision model whose config declares OCR (`markitdown_pdf_fallback.py` rejects anything else), so a plain text LLM cannot be selected there.

**The engine test is a substring, not a whitelist.** oMLX accepts any vision model whose `config.json` `model_type` contains `ocr` (`markitdown_pdf_fallback.py`), so the practical list is much longer than any sentence here can be:

| Tier | What it means | Models |
|---|---|---|
| Accepted as the engine | passes the two-line gate | any VLM with `ocr` in its `model_type` |
| **Tuned by oMLX** — Markdown prompt and generation defaults per model | best results, least fiddling | DeepSeek-OCR, DeepSeek-OCR-2, Unlimited-OCR-2, DOTS-OCR, GLM-OCR |
| **Implemented by the runtime** (mlx-vlm), so the weights load and run | broader choice, no tuning | the five above, plus Falcon-OCR, Indic-OCR, MiniCPM-OCR and its JEV variant, and PaddleOCR-VL |

**Measured on oMLX 0.8.5, M1 Pro, one real 18-page paper (579 KB, with a text layer):**

| Engine setting | What happened |
|---|---|
| `Unlimited-OCR-2`, `GLM-OCR`, `DeepSeek-OCR` | the tuned path. This is what to select for scanned documents. |
| `PaddleOCR-VL-1.8-4bit` | **accepted by the gate, not tuned by oMLX.** Page 1 came back as 5,491 characters containing **288** layout-marker tokens, generated to the token limit instead of stopping. The whole 18-page PDF returned **HTTP 500** (`detokenizer.add_token` → `tokenmap[token]` IndexError). |
| `Xiaomi-OCR-0` | **refused as the engine:** HTTP 400, `MarkItDown PDF OCR model must have OCR in config model_type`. Its `model_type` is `qwen3_5`. |

PaddleOCR-VL returns clean text when the request carries an explicit `OCR:` task prompt. That is the tuning oMLX applies automatically to the models in the table above, and not to this one. Until oMLX adds `paddleocr_vl` to its OCR tables, do not select it as the engine.

**`Xiaomi-OCR-0` is a good chat model even though the engine selector rejects it.** Given the same paper page as an image it returned 2,647 characters, no layout tokens, and a normal stop. Put it in the model slot, not the engine slot.

**Unlimited-OCR, specifically:** use [baidu/Unlimited-OCR-2](https://huggingface.co/baidu/Unlimited-OCR-2), not the base name. `-2` is the current one — it is the DASH sparse-attention decoder (`sparse_attention_config.training_stage: "dash"`, page-2D RoPE), and oMLX detects it to swap in the `Multi page parsing.` prompt that suits multi-page input. The base `baidu/Unlimited-OCR` is the earlier single-page checkpoint, and its `model_type` (`unlimited_ocr`, underscore) does not match the type oMLX keys its handling on (`unlimited-ocr`, dash).

**GLM-OCR is the lightest** tuned option at 0.9B.

### Setup

1. **Install oMLX** and start it. Markitdown needs no separate install; the bundled dependency is enough.
2. **Load a chat model.** Converted text still needs a model to write the summary — and that summary is what the wiki is built from, so this is the model whose quality matters.
3. **Scanned PDFs only:** open oMLX's PDF processing engine setting and select a vision OCR model. Skip this for PDFs that already carry a text layer.
4. **Configure the plugin** — Settings → Karpathy LLM Wiki → Provider → **Custom OpenAI-Compatible**, Base URL = oMLX's endpoint, **Force PDF Support** ON, model = the chat model from step 2.

Click **Test Connection**, then **Save Settings**. `Cmd+P/Ctrl+P` → "Ingest single source" → pick a PDF.

### Hardware expectations

The default path costs almost nothing beyond the chat model: Markitdown is CPU text extraction and it runs before any weights are touched. Only the OCR engine from step 3 needs real memory.

| Hardware | What to run | Why |
|----------|-------------|-----|
| 8 GB RAM, text-layer PDFs | any small text model | Markitdown does the extraction; the model only writes the summary. |
| 8 GB RAM, scanned PDFs | **GLM-OCR** (0.9B, MIT) as the OCR engine | The lightest OCR model oMLX detects out of the box. |
| 16 GB or more, scanned PDFs | **DeepSeek-OCR-2** or a larger OCR VLM | Higher OmniDocBench scores. When tables and figures are what fail, upgrade the OCR engine rather than the chat model. |


### Fallback: any local multimodal LLM

If oMLX is unavailable (Linux/Windows, or a Mac without M-series), you can point **Force PDF Support** at a local multimodal LLM — **but first check whether your server consumes PDF file parts**. The OpenAI-compatible `/v1/chat/completions` wire format carries `text` and `image` content parts; a PDF `file` part is not part of that standard, and oMLX is the exception rather than the rule:

- **oMLX** — consumes `file` parts and converts them server-side with Markitdown, as described above.
- **Ollama** — accepts only text and base64-image parts. A PDF file part is rejected (400 from the server).
- **LM Studio** — likewise validates image blocks as real image binaries; a PDF sent as an image block is rejected.
- **llama.cpp / vLLM** — support varies by build and model. Verify against your own server before relying on this path; if it works, set the plugin's Base URL to the server's endpoint and pick the multimodal model name.

For local servers that reject PDF parts, the reliable pattern is to **convert the PDF before the LLM call** — the oMLX + Markitdown stack above, or any external converter (MinerU extractor, `markitdown` CLI, marker) — and ingest the resulting Markdown as a regular text source. The plugin's cache key includes the model, so switching models invalidates stale entries automatically.

---

## 🛠️ Third-party PDF-to-Markdown services (optional, pre-v1.27.0 path)

If you need professional-grade PDF extraction **without using the built-in MinerU backend above**, route the converted Markdown through the plugin as a normal text source.

### [MinerU](https://mineru.net/OpenSourceTools/Extractor) — open-source PDF/Office/HTML → Markdown converter

[MinerU](https://mineru.net/OpenSourceTools/Extractor) is an open-source document extraction tool from Shanghai AI Lab's OpenDataLab team (17.4k GitHub stars, Apache-2.0). It handles complex multi-modal PDFs (text + images + formulas + tables) as well as **Word, PowerPoint, Excel, HTML, and images**, preserves structure, and converts formulas to LaTeX. Works on CPU and GPU, cross-platform (Windows/Linux/Mac).

**For most users — use the built-in MinerU backend above**, or fall back to the [MinerU Extractor online service](https://mineru.net/OpenSourceTools/Extractor) if you want a UI rather than the in-plugin setting. To route through the plugin as text:

1. Open the [MinerU Extractor online service](https://mineru.net/OpenSourceTools/Extractor) and upload your document (PDF, Word, PPT, Excel, HTML, or image).
2. Download the converted `.md` file.
3. In Obsidian, drop the `.md` file anywhere in your vault **outside the wiki folder** (the wiki folder is the plugin's auto-generated output directory configured in Settings → Wiki Configuration → Wiki Folder — default `wiki/`; do not place input notes inside it).
4. Run `Cmd+P/Ctrl+P` → "Ingest single source" on that file. The plugin ingests it as a regular Markdown note.

This path still works for users who can't or don't want to wire up an API token, but it's slower (manual upload/download) than the built-in backend.

**For privacy-sensitive users — self-host MinerU:**

See [Self-host MinerU](#privacy-sensitive-users-self-host-mineru) in the **Built-in MinerU backend** section above for the full deployment notes.

---

## 📚 EPUB / e-books (convert outside the plugin)

The plugin does **not** ingest `.epub` directly. The native PDF path forwards bytes unchanged as `mediaType: 'application/pdf'` (`src/wiki/pdf-converter.ts`), provider APIs do not accept `application/epub+zip`, and Obsidian itself does not render EPUB. Rather than shipping a full EPUB reader inside the plugin, convert the book to Markdown offline and ingest the `.md` file as a regular source:

- **Pandoc (recommended — preserves chapters, footnotes, and images):**
  ```bash
  pandoc book.epub -t gfm --extract-media=./media -o book.md
  ```
- **Calibre (plain-text fallback):**
  ```bash
  ebook-convert book.epub book.txt
  ```
  If you need headings and formatting preserved, convert the `.epub` with Pandoc above.

Place `book.md` (and the extracted `media/` folder, if any) anywhere in your vault **outside the wiki folder**, then run `Cmd+P/Ctrl+P` → "Ingest single source".

---

## ⚙️ How the plugin's PDF cache works

The plugin's PDF cache lives in `.obsidian/plugins/karpathywiki/pdf-cache/` and is keyed by **content hash + model + converter version**. Re-ingesting the same PDF with the same setup returns the cached Markdown with no LLM call. Three-defense-layer housekeeping keeps the cache bounded:

- **100 MB total** — hard cap on cache size
- **1000 entries** — hard cap on number of cached PDFs
- **10 MB single-entry** — hard cap on per-PDF converted Markdown

LRU-by-mtime eviction runs on plugin startup and at the start of every batch ingest. The cache lives in `.obsidian/` (Obsidian's plugin config dir), not in your vault — your vault is not modified by default.

Turn on **Write PDF Markdown to Vault** in Settings → Wiki Configuration → Wiki Folder if you want a `<basename>.pdf.md` sidecar next to the source PDF after conversion. Off by default; cache-only is the default.

---

## When to use which path

| Use case | Best path |
|----------|-----------|
| One-off research paper, no setup | Cloud (Anthropic or OpenAI) |
| Mixed PDF + Office + images in one workflow | Built-in MinerU backend (v1.27.0+) |
| Academic PDFs with formulas / multi-column | Cloud OR built-in MinerU OR third-party |
| Privacy-sensitive PDFs (legal, medical) | Local oMLX on Apple Silicon OR self-hosted MinerU |
| Scanned PDFs (image-based) | Local oMLX with an OCR engine selected OR built-in MinerU |
| Large batch (100+ PDFs) | Cloud (cheaper at scale) OR built-in MinerU pre-process then cloud ingest |
| Offline / flight mode | Local oMLX on Apple Silicon |
| EPUB / e-books | Convert offline with Pandoc (`-t gfm`) or Calibre (`ebook-convert`), then ingest `.md` / `.txt` |
| Linux/Windows with consumer GPU | Local llama.cpp multimodal + Force PDF Support |

The plugin handles all paths identically. The local-vs-cloud-vs-MinerU-vs-third-party decision is just which `Base URL` you point at, which backend setting you flip, or which `.md` files you ingest from your vault.
**Last updated:** 2026-12-24 — added *EPUB / e-books* offline conversion recipe using Pandoc and Calibre (#822). (2026-09-12: added *Where your document is processed*; 2026-08-27: Built-in MinerU backend added with #404.)
