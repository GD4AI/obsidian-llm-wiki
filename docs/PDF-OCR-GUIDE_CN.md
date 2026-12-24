# 📄 PDF 摄入与 OCR 指南

**最后更新：** 2026-12-24

Karpathy LLM Wiki 插件通过四条路径摄入文档，四条路径共享同一个 Markdown 输出缓存 —— 区别在于**由谁来跑模型**。插件可以：(a) 把 PDF 直接发送到云端 provider 的 `/v1/chat/completions` 或（Anthropic 的）`/v1/messages` 端点作为文件部分，(b) 把 PDF / 图片 / Office 文档路由到**内置的 MinerU 后端**（v1.27.0+，零额外配置），(c) 在 Apple Silicon 上通过 [oMLX](https://github.com/jundot/omlx) + Markitdown 跑完全本地流水线，或 (d) 接受外部转换好的 Markdown（MinerU 在线 extractor —— 适合偏好 UI 而非 API token 的用户）作为普通文本源摄入。本页面按"最简单 → 最灵活"的顺序覆盖全部四条路径。

> 📖 快速配置步骤在 README 的[快速开始表格](../README.md#-quick-start)。本页面是详细版。

---

## 🌍 你的文档在哪里被处理

插件自身没有服务器，但上面四条路径并非把文件发往同一处 —— 而且其中一处**不是你选的**。下表就是完整答案；如何选择路径见后续章节。

| 路径 | 文件会发生什么 |
|------|----------------|
| **云端 provider，原生 PDF** | PDF 字节从你的仓库读出，作为*文件部分*发往**你配置的**聊天 provider —— Anthropic、OpenAI、Google 或 AWS Bedrock。它在该 provider 的区域内处理：Anthropic、OpenAI、Google **默认在美国**；Bedrock 则是**你配置的区域**（`eu-central-1` 法兰克福可服务同款模型）。OpenAI 另对 API 客户按需提供 EU 数据驻留。 |
| **内置 MinerU 后端** | 文档被上传到 `https://mineru.net/api/v4`，由 OpenDataLab（上海人工智能实验室）运营，跑在阿里云基础设施上。 |
| **本地 OCR**（Apple Silicon 上的 oMLX + Markitdown） | 不出你的机器。这是唯一一条文档从不跨网络边界的路径。 |
| **外部转好的 Markdown** | 插件只看到你交给它的文本；产出该 Markdown 的环节不在插件范围内。 |

**MinerU 的留存条款。** `mineru.net` 公布了 API 文档，但我们**未能找到**其隐私政策、数据留存声明或数据处理协议（DPA）。在自建端点发布之前（[Issue #404](https://github.com/GD4AI/obsidian-llm-wiki/issues/404)），请把向该处的上传视为脱离你的控制。

**provider 路径由你选择，这正是重点。** 插件从不自行挑选 provider —— 它把文件发往你配置的那一家，走你的账号、适用对方的条款。若你的文档涉及法律、医疗或受司法辖区约束，请用本地 OCR，或使用你已与其签有 DPA 的 provider 走云端路径。

---

## ☁️ 原生支持 PDF 的云端 provider

这些 provider 直接接受 PDF 文件部分。无需转换步骤、无需缓存编排 —— provider 全部搞定。如果你的 provider 名字藏在自定义 base URL 后面，开启 **Force PDF Support**。

| Provider | 模型能力 | 价格 | 备注 |
|----------|----------|------|------|
| **Anthropic** | Claude Opus 4.8、Sonnet 5、Fable 5 都原生读 PDF | 输出 $3-15/M | 多页表格保真度最佳；Markdown 输出干净 |
| **OpenAI** | GPT-5.6 Luna / Sol / Terra 原生读 PDF | 输出 $10-60/M | 密集科学排版最强 |
| **Google Gemini** | Gemini 3.6 Flash、3.5 Flash Lite —— 自 1.5 起原生 PDF 文件部分 | 输出 $0.1-1.5/M | OpenAI 兼容端点；1.05M 上下文 |
| **AWS Bedrock**（Anthropic） | 与 Anthropic 相同，通过 AWS 计费 | 与 Anthropic 相同 | VPC / 合规场景 |
| **AWS Bedrock**（OpenAI） | 与 OpenAI 相同，通过 AWS 计费 | 与 OpenAI 相同 | VPC / 合规场景 |

对于其他 OpenAI / Anthropic 兼容端点（DeepSeek、Kimi、GLM、MiniMax、OpenRouter、自定义），PDF 支持取决于该端点是否接受文件部分。**Force PDF Support** 开关在 设置 → LLM 配置 → 高级 里 —— 开启后插件会尝试调用；端点自己决定成败，失败时会弹出本地化的 Notice 引导你关掉开关。

### 这条路径上的图片是被描述的，不是被提取的

**这条路径无法把插图存成文件。** provider 收到 PDF，返回 Markdown；唯一的回传通道就是这段文本。所以转换提示词要求模型把插图写成 `[figure: 一句话描述]`（`src/wiki/prompts/pdf.ts:50`）—— 一段能搜索的描述，而不是一张能打开的图片。

MinerU 不同，因为它的结果是压缩包：`full.md` 加上 `images/<hash>.jpg`，插件现在把它们写进 `wiki/assets/<内容哈希>/` 并让页面指向那里（#1083）。provider 路径没有可解包的压缩包，插件也不带 PDF 光栅化器 —— 引入一个（pdf.js、MuPDF、sharp）就是为一个没有真实 vault 就无法验证的功能加运行时依赖。

所以按你需要文档给你什么来选，而不是按哪个"更好"：

| 你的需要 | 后端 |
|---|---|
| 把插图当文件点开、嵌入或导出 | **MinerU** |
| 文本里有插图**描述**，磁盘上不落文件 | 两者皆可 —— provider 路径就是行内写 |
| 密集型学术排版的表格与正文 | provider 路径往往更强 |
| 公式转 LaTeX、且不要 API key | 只有 MinerU 会输出 LaTeX |

当 MinerU 带出的图片比文档实际的少时，摄入报告会逐条说明原因（`未能保存的图片`）。那一行是"我的插图到底有没有进来"的权威答复 —— 它不沉默，也不猜。

---

## 🆕 内置 MinerU 后端（v1.27.0+，#404）

**v1.27.0 起插件内置原生 MinerU 集成** —— 无需 CLI、无需独立进程、无需手动转换步骤。一个设置开关，PDF / 图片 / Office 文档走插件内的 [MinerU Precise 解析器](https://mineru.net/apiManage/docs)。

### 支持的格式

| 格式 | 扩展名 |
|------|--------|
| PDF | `.pdf` |
| 图片 | `.png`、`.jpg`、`.jpeg`、`.jp2`、`.webp`、`.gif`、`.bmp` |
| Office | `.doc`、`.docx`、`.ppt`、`.pptx`、`.xls`、`.xlsx` |

MinerU Precise 解析器处理复杂多模态文档（文本 + 图片 + 公式 + 表格），并把公式转换为 LaTeX。插件按 `(内容 hash、模型、转换器版本)` 缓存结果 —— 用同样的配置重复摄入同一文件是免费的。

### Obsidian 原生格式支持——Office 文件注意事项

Obsidian 的支持文件类型清单（[file-formats](https://obsidian.md/help/file-formats)）覆盖 Markdown、图片、音频、视频和 PDF —— **但不包括 `.docx` / `.xlsx` / `.pptx`**。所以 Office 文件的实用工作流是：MinerU 转成 `.md` → 插件把 `.md` 摄取为 wiki 页面（实体、概念、来源页），原始 Office 文件留在 vault 供查阅，但**不能被 Obsidian 内联预览**。如果需要内联预览 Office 文件，可使用社区插件 **Pandoc Plugin**、**Docxer**、**Md Importer** 或 **Office Reader**。

### 配置（2 步）

1. **获取 MinerU API token。** 在 [mineru.net](https://mineru.net/apiManage/docs) 注册，从 API 管理页复制 token。
2. **配置插件。** 设置 → Karpathy LLM Wiki → Wiki 配置 → **Markdown 转换后端** → 选 *MinerU*。粘贴 token —— token 存在 Obsidian SecretStorage，不在 `data.json` 里（与 provider API key 同纪律）。

点击 **Test Connection**，然后 **Save Settings**。`Cmd+P/Ctrl+P` → "Ingest single source" → 选一个 PDF / 图片 / Office 文件。插件透明地处理上传、轮询、Markdown 缓存写入。

### 服务端限制（MinerU 侧）

- **单 PDF 200 MB / 200 页**
- **单压缩包 256 MB / 10,000 个文件**

超过限制的任务，请拆分源文件或预处理为更小的批次。插件目前不会切分超过限制的单 PDF。

### 何时选它而非其他路径

- **混合 PDF + Office + 图片的工作流** —— MinerU 一个后端搞定三种格式；云端原生 PDF 只支持 PDF，本地 OCR 也只支持 PDF。
- **含公式 / 多栏排版的复杂科学 PDF** —— MinerU Precise 解析器就是为这个调的，LaTeX 输出干净落入 wiki 页面。
- **需要保留版面结构的扫描件** —— MinerU 的 OCR 保留结构，纯视觉 LLM 调用倾向于把它拍平。

如果你只摄入纯文本 PDF 且最关心成本，**原生支持 PDF 的云端 provider**（Anthropic / OpenAI / Bedrock / Gemini）仍然是最简单的路径 —— 见上一节。

### 隐私敏感用户：自建 MinerU

插件**目前不支持**自建 MinerU 端点。基础 URL 固定为 `https://mineru.net/api/v4`（`src/constants.ts` 中的 `MINERU_API_BASE_URL`），没有任何设置或密钥可以覆盖它，因此自行部署 MinerU 目前不是可行路径。该项由 [Issue #404](https://github.com/GD4AI/obsidian-llm-wiki/issues/404) 跟踪。

在它落地之前，能让文档留在你控制下的两个选项是 **本地 OCR**（Apple Silicon 上的 oMLX + Markitdown）与**云端 provider 路径**（使用你已持有条款的 provider）—— 两者均见上文，逐路径对比见 [你的文档在哪里被处理](#-你的文档在哪里被处理)。

---

## 🖥️ Apple Silicon 上的本地 PDF（oMLX + Markitdown）

[oMLX](https://github.com/jundot/omlx) 是一个带连续批处理和 SSD 分层 KV 缓存的 LLM 推理服务器，针对 M 系列芯片优化。它**自带 Markitdown**：`markitdown[pdf,docx,pptx]==0.1.9` 是 `pyproject.toml` 里的硬依赖，不是可选附加项。所以不需要单独安装，也不需要跑第二个进程。

**转换在服务器上完成，模型看到的是文本。** 插件把 PDF 当作 `file` content part 发出去，oMLX 在**聊天模型运行之前**就把每个 file part 替换成 Markitdown 的输出（`preprocess_markitdown_file_parts_async`，`omlx/server.py`）。所以插件这一步选的模型是一个**读 Markdown 的文本模型**，不是读页面的视觉模型。这也是这条路径在 oMLX 服务的任意模型上都能跑、而且便宜的原因。

| 层 | 谁来跑 | 角色 |
|----|--------|------|
| **推理服务器** | [oMLX](https://github.com/jundot/omlx) | 提供 OpenAI 兼容端点。Apple Silicon 原生。 |
| **PDF → Markdown** | Markitdown（oMLX 自带） | 基于 pdfminer 的文本抽取，在服务器端。`.pdf`、`.docx`、`.pptx`；`.txt` 与 `.md` 作为纯文本透传。 |
| **OCR（仅扫描版 PDF）** | 你在 oMLX 里选的 OCR 引擎 | 默认关闭。选了之后 oMLX 把每页渲染成 144 DPI 的 PNG 交给那个模型。 |
| **摘要** | oMLX 服务的任意模型 | 插件的抽取提示词，跑在转换后的 Markdown 上。 |

**两个上限是 oMLX 的：** 默认每个附件 25 MB、每个请求 5 个文件（`markitdown_max_file_size_mb`、`markitdown_max_files_per_request`）。插件每次只发一个 PDF，所以只有 25 MB 这一条会生效。

**MarkItDown 是依赖，不是下载。** `pyproject.toml` 钉了 `markitdown[pdf,docx,pptx]==0.1.9`，而 oMLX 的模型列表里就有一项叫 `MarkItDown`、大小 `0 B`。加载那一项，PDF 就能转；没有别的东西要装。

### 两个阶段是分开的，这对扫描件很重要

Markitdown 抽取的是**已有的文本层**。扫描版或纯图片 PDF 没有文本层，oMLX 会直接说出来，而不是返回一个空页面：

> No extractable text found. This PDF appears to be scanned or image-only. Select an OCR PDF processing engine for scanned or image-only PDFs.

这句话就点了设置名。oMLX 有一个 **PDF 处理引擎**选择项（`markitdown_pdf_processing_engine`），默认是 Markitdown。把它指向一个具备 OCR 能力的模型，oMLX 就改成把页面渲染成图片交给那个模型。引擎必须是配置里声明了 OCR 的视觉模型（`markitdown_pdf_fallback.py` 会拒绝其他类型），所以纯文本 LLM 选不上。

**引擎的判定是子串，不是白名单。** 只要视觉模型的 `config.json` 里 `model_type` 含 `ocr`，oMLX 就接受（`markitdown_pdf_fallback.py`），所以实际可用范围比任何一句话都宽：

| 层级 | 含义 | 模型 |
|---|---|---|
| 能当选引擎 | 过那两行判定 | 任何 `model_type` 含 `ocr` 的视觉模型 |
| **oMLX 做过调优** —— 每个模型带自己的 Markdown 提示词与生成参数 | 效果最好、最少折腾 | DeepSeek-OCR、DeepSeek-OCR-2、Unlimited-OCR-2、DOTS-OCR、GLM-OCR |
| **运行时（mlx-vlm）有专门实现**，权重能加载能跑 | 选择更宽，但无调优 | 上述五个，加上 Falcon-OCR、Indic-OCR、MiniCPM-OCR 及其 JEV 变体、PaddleOCR-VL |

**实测环境：oMLX 0.8.5，M1 Pro，一篇真实 18 页论文（579 KB，带文本层）：**

| 引擎设置 | 实际结果 |
|---|---|
| `Unlimited-OCR-2`、`GLM-OCR`、`DeepSeek-OCR` | 走调优路径。扫描件就选这些。 |
| `PaddleOCR-VL-1.8-4bit` | **过了门，但 oMLX 没为它调优。** 第 1 页回来 5,491 个字符，其中有 **288 个** 版式标记 token，并且一直生成到上限而不停止。整篇 18 页 PDF 直接 **HTTP 500**（`detokenizer.add_token` → `tokenmap[token]` IndexError）。 |
| `Xiaomi-OCR-0` | **当引擎被拒：** HTTP 400，`MarkItDown PDF OCR model must have OCR in config model_type`。它的 `model_type` 是 `qwen3_5`。 |

PaddleOCR-VL 在请求里显式带 `OCR:` 任务提示词时输出是干净的。那正是 oMLX 对上表里的模型自动做的调优，而没给它做。在 oMLX 把 `paddleocr_vl` 加进 OCR 表之前，不要选它当引擎。

**`Xiaomi-OCR-0` 当聊天模型很好用，尽管引擎选择器拒它。** 把同一页当作图片给它，回来 2,647 个字符、零版式标记、正常停止。把它放在模型位，不要放在引擎位。

**Unlimited-OCR 特别说明：** 用 [baidu/Unlimited-OCR-2](https://huggingface.co/baidu/Unlimited-OCR-2)，不要用基名。`-2` 才是当前版本 —— 它是 DASH 稀疏注意力解码器（`sparse_attention_config.training_stage: "dash"`，page-2D RoPE），oMLX 会识别它并换用适合多页输入的 `Multi page parsing.` 提示词。基名 `baidu/Unlimited-OCR` 是更早的单页权重，它的 `model_type`（`unlimited_ocr`，下划线）也对不上 oMLX 打理的键（`unlimited-ocr`，连接符）。

**GLM-OCR 是调优项里最轻的**，0.9B。

### 配置

1. **安装 oMLX** 并启动。Markitdown 无需单独安装，自带依赖就够了。
2. **加载一个聊天模型。** 转换后的文本仍需要一个模型来写摘要 —— 而 wiki 就是从这份摘要建起来的，所以质量看的是这个模型。
3. **仅扫描版 PDF：** 打开 oMLX 的 PDF 处理引擎设置，选一个视觉 OCR 模型。带文本层的 PDF 跳过这一步。
4. **配置插件** —— 设置 → Karpathy LLM Wiki → Provider → **Custom OpenAI-Compatible**，Base URL 填 oMLX 的端点，**Force PDF Support** 开启，模型选第 2 步的聊天模型。

点击 **Test Connection**，然后 **Save Settings**。`Cmd+P/Ctrl+P` → "Ingest single source" → 选一个 PDF。

### 硬件预期

默认路径除了聊天模型几乎不额外花钱：Markitdown 是 CPU 文本抽取，在任何权重加载之前就跑完了。只有第 3 步的 OCR 引擎需要真内存。

| 硬件 | 跑什么 | 为什么 |
|------|--------|--------|
| 8 GB RAM，带文本层 PDF | 任意小文本模型 | Markitdown 做抽取；模型只写摘要。 |
| 8 GB RAM，扫描版 PDF | **GLM-OCR**（0.9B，MIT）作为 OCR 引擎 | oMLX 开箱即识别的最轻 OCR 模型。 |
| 16 GB 以上，扫描版 PDF | **DeepSeek-OCR-2** 或更大的 OCR VLM | OmniDocBench 分数更高。表格和图表出错时，升级 OCR 引擎而不是聊天模型。 |

### 备选：任意本地多模态 LLM

如果 oMLX 不可用（Linux/Windows 或不带 M 系列的旧 Mac），可以把 **Force PDF Support** 指向本地多模态 LLM —— **但先确认你的服务器真的消费 PDF file part**。OpenAI 兼容的 `/v1/chat/completions` wire 格式只携带 `text` 和 `image` 两种 content part；PDF `file` part 不属于该标准，oMLX 是例外而非常态：

- **oMLX** —— 消费 `file` part，并在服务器端用 Markitdown 转换，如上文所述。
- **Ollama** —— 只接受 text 和 base64 图片 part。发 PDF file part 会被服务器拒绝（400）。
- **LM Studio** —— 同样会校验 image 块必须是真实的图片二进制；把 PDF 当 image 块发会被拒绝。
- **llama.cpp / vLLM** —— 支持情况因构建版本和模型而异。先在自己的服务器上验证再依赖这条路；如果可用，把插件的 Base URL 指向该服务器端点，模型选择器选多模态模型名。

对拒绝 PDF part 的本地服务器，可靠的做法是**在 LLM 调用前先把 PDF 转好** —— 用上面的 oMLX + Markitdown 栈，或任何外部转换器（MinerU extractor、`markitdown` CLI、marker）—— 再把得到的 Markdown 作为普通文本源摄入。插件的缓存 key 包含模型，所以切换模型会自动让陈旧条目失效。

---

## 🛠️ 第三方 PDF → Markdown 服务（可选，v1.27.0 之前的路径）

如果你需要专业级 PDF 抽取**且不想用上面的内置 MinerU 后端**，把转换好的 Markdown 当作普通文本源喂给插件。

### [MinerU](https://mineru.net/OpenSourceTools/Extractor) —— 开源 PDF/Office/HTML → Markdown 转换器

[MinerU](https://mineru.net/OpenSourceTools/Extractor) 是上海 AI Lab OpenDataLab 团队的开源文档抽取工具（17.4k GitHub stars，Apache-2.0）。它处理复杂多模态 PDF（文本 + 图片 + 公式 + 表格），以及 **Word、PowerPoint、Excel、HTML、图片**，保留结构，把公式转 LaTeX。支持 CPU 和 GPU，跨平台（Windows/Linux/Mac）。

**大多数用户 —— 用上面的内置 MinerU 后端**，或者如果想要 UI 而非插件内设置，回退到 [MinerU Extractor 在线服务](https://mineru.net/OpenSourceTools/Extractor)。要把转换结果作为文本路由到插件：

1. 打开 [MinerU Extractor 在线服务](https://mineru.net/OpenSourceTools/Extractor)，上传你的文档（PDF、Word、PPT、Excel、HTML 或图片）。
2. 下载转换好的 `.md` 文件。
3. 在 Obsidian 里，把 `.md` 文件放到 vault 中 **wiki 文件夹之外** 的任何位置（wiki 文件夹是插件的自动生成输出目录，配置在 设置 → Wiki 配置 → Wiki 文件夹 —— 默认 `wiki/`；不要把输入笔记放进去）。
4. 对该文件运行 `Cmd+P/Ctrl+P` → "Ingest single source"。插件把它当作普通 Markdown 笔记摄入。

这条路径对不能或不打算接 API token 的用户仍然有效，但比内置后端慢（手动上传/下载）。

**隐私敏感用户 —— 自建 MinerU：**

见上方 **内置 MinerU 后端** 章节里的 [自建 MinerU](#隐私敏感用户自建-mineru) 段，那里是完整部署说明。

---

## 📚 EPUB / 电子书（插件外离线转换）

插件**不**直接摄入 `.epub` 文件。原生 PDF 路径将原始字节以 `mediaType: 'application/pdf'` 直接发送给模型（`src/wiki/pdf-converter.ts`），各家 LLM API 不支持 `application/epub+zip`，Obsidian 也不原生渲染 EPUB。相比在插件内长期维护一套 EPUB 解析器，更可靠的方式是在本地把电子书转为 Markdown 后再作为普通笔记摄入：

- **Pandoc（推荐，保留章节、脚注和图片）：**
  ```bash
  pandoc book.epub -t gfm --extract-media=./media -o book.md
  ```
- **Calibre（纯文本兜底）：**
  ```bash
  ebook-convert book.epub book.txt
  ```
  如果需要保留标题层级与排版，请使用上面的 Pandoc 命令。

把生成的 `book.md`（以及提取出的 `media/` 目录，如有）放到 vault 中 **wiki 文件夹之外** 的任意位置，然后运行 `Cmd+P/Ctrl+P` → "Ingest single source"。

---

## ⚙️ 插件的 PDF 缓存如何工作

插件的 PDF 缓存在 `.obsidian/plugins/karpathywiki/pdf-cache/`，按 **内容 hash + 模型 + 转换器版本** 取 key。用同样的配置重复摄入同一 PDF 直接返回缓存的 Markdown，零 LLM 调用。三层防御性 housekeeping 让缓存有界：

- **总计 100 MB** —— 缓存总大小硬上限
- **1000 条目** —— 缓存 PDF 数量硬上限
- **单条目 10 MB** —— 单个 PDF 转换后 Markdown 大小硬上限

LRU-by-mtime 驱逐在插件启动时和每次批量摄入开始时运行。缓存在 `.obsidian/`（Obsidian 的插件配置目录），不在 vault 里 —— 默认情况下 vault 不被修改。

如果要在源 PDF 旁边写一个 `<basename>.pdf.md` 侧车文件，在 设置 → Wiki 配置 → Wiki 文件夹 里开启 **Write PDF Markdown to Vault**。默认关闭；cache-only 是默认。

---

## 何时用哪条路径

| 使用场景 | 推荐路径 |
|----------|----------|
| 一次性研究论文，无需配置 | Cloud（Anthropic 或 OpenAI） |
| 混合 PDF + Office + 图片的工作流 | 内置 MinerU 后端（v1.27.0+） |
| 含公式 / 多栏的学术 PDF | Cloud 或内置 MinerU 或第三方 |
| 隐私敏感 PDF（法律、医疗） | Apple Silicon 上的本地 oMLX 或自建 MinerU |
| 扫描版 PDF（基于图片） | 本地 oMLX（选中 OCR 引擎）或内置 MinerU |
| 大批量（100+ PDF） | Cloud（规模化更便宜）或内置 MinerU 预处理后再云端摄入 |
| 离线 / 飞行模式 | Apple Silicon 上的本地 oMLX |
| EPUB / 电子书 | 先用 Pandoc（`-t gfm`）或 Calibre（`ebook-convert`）离线转换，再摄入 `.md` / `.txt` |
| Linux/Windows + 消费级 GPU | 本地 llama.cpp 多模态 + Force PDF Support |

插件对所有路径处理方式一致。本地 vs 云端 vs MinerU vs 第三方的选择，只是"指向哪个 Base URL"、"翻哪个后端开关"、"从 vault 里摄入哪些 `.md` 文件"的差别。
**最后更新：** 2026-12-24 —— 新增 *EPUB / 电子书* 离线转换说明（Pandoc 与 Calibre，#822）。（2026-09-12：新增 *你的文档在哪里被处理*；2026-08-27：新增内置 MinerU 后端 #404。）
