# Karpathy LLM Wiki — Open-Source Brand Visual Identity (VI) Manual v2.0

> Grounded in the README Hero mascot (`docs/assets/llm_wiki_banner.webp`) and architected for the full open-source ecosystem of **Karpathy LLM Wiki**: the Obsidian plugin (`GD4AI/obsidian-llm-wiki`), sister CLI (`obsidian-llm-wiki-cli`), and official website (`llmwiki.greenerai.top`).

---

## 1. Brand Essence & IP Character Bible

### Meet **Wiki Gem（小紫晶）**
- **Archetype**: A chubby, faceted amethyst-obsidian crystal — a friendly, huggable cousin of Obsidian's iconic sharp purple gem.
- **Core Philosophy**: *"Zero vector DBs, zero bloat, zero edits to your original notes — just pure `[[wiki-link]]` graph magic."*
- **Personality Pillars**:
  1. **Light & Nimble (`Graph Walk`)**: Surfs `[[wiki-link]]` edges via Monte Carlo PPR instead of dragging heavy embeddings or Docker containers.
  2. **Respectful Guardian (`Read-Only` & `Local-First`)**: Hugs your original folders untouched, writes only inside `wiki/`, and happily runs offline with Ollama / LM Studio.
  3. **Warm Open-Source Host (`14 Languages` & `PR Welcome`)**: Welcomes first-time contributors, translators, bug hunters, and Ko-fi supporters with humor and clarity.

### Visual DNA & Guardrails
- **Do**: Keep rounded crystal facets, dark plum ink outlines (`#3B2563`), bright upper-left icy lavender highlights (`#C4B5FD`), rosy blush cheeks (`#F5B8C8`), and crisp white die-cut borders on transparent stickers (ensuring pop on both GitHub Light and Obsidian Dark Mode!).
- **Don't**: Never sharpen the crystal into an aggressive geometric shard, never use harsh neon cyberpunk glow or pure `#000000` black outlines, and never place raw stickers directly over busy dark screenshots without their white die-cut border.

---

## 2. Color System (Light + Obsidian Dark Mode)

### Core Palette
| Role | Token | Light Mode | Dark Mode (Obsidian) | Usage |
| --- | --- | --- | --- | --- |
| Primary Brand | `--klw-amethyst` | `#8B6AD9` | `#A78BFA` | Primary buttons, wordmark outline, active graph edges |
| Deep Ink / Text | `--klw-plum-ink` | `#3B2563` | `#F3ECFF` | Outlines, primary headings, body text |
| Warm Canvas | `--klw-bg-canvas` | `#FDF3E7` | `#1A1625` | Hero gradient warm corner, editorial canvas |
| Cool Tint | `--klw-misty-lilac` | `#E3D5F8` | `#2D2542` | Hero gradient cool corner, pill badges, cards |
| Blush Accent | `--klw-blush` | `#F5B8C8` | `#F5B8C8` | Mascot cheeks, sponsor hearts, warm callouts |
| Graph Mint | `--klw-graph-mint` | `#6EE7B7` | `#6EE7B7` | PR merge icons, passing checks, Local-First pills |

### Tag-Graph 10-Hue Pastel System
Matches the plugin's tag-colored Obsidian Graph View (`--klw-node-1` through `--klw-node-10` in `tokens.css`):
`#A78BFA` Amethyst · `#6EE7B7` Mint · `#93C5FD` Sky · `#FDBA74` Peach · `#F5B8C8` Blush · `#FDE047` Butter · `#5EEAD4` Teal · `#FCA5A5` Coral · `#A5B4FC` Periwinkle · `#BEF264` Lime.

---

## 3. Complete Asset Directory (`docs/assets/brand/`)

### A. Master Visual Boards
| File | Ratio | Purpose |
| --- | --- | --- |
| `01-brand-logo-avatar.jpg` | 1:1 | Master brand emblem & square avatar |
| `02-mascot-expressions.jpg` | 16:9 | 6-state feature guide (`INGEST`, `GRAPH WALK`, `QUERY`, `LINT & FIX`, `LOCAL-FIRST`, `SCHEDULED`) |
| `03-social-og-card.jpg` | 16:9 | Master social preview banner |
| `04-sticker-pack-sheet.jpg` | 1:1 | Printable community swag die-cut sticker sheet |
| `05-brand-vi-board.jpg` | 16:9 | Studio VI overview guidelines board |
| `06-mascot-sticker-transparent.png` | 1:1 PNG | Master hopping mascot with `WIKI` page & `[[ ]]` (transparent) |

### B. Open-Source Transparent PNG Sticker Library (`stickers/`)
All 8 files are 1024×1024 transparent PNGs with crisp white die-cut borders — safe for both GitHub Light Mode and Obsidian Dark Mode:

| File | Theme | Best Open-Source Touchpoints |
| --- | --- | --- |
| `stickers/sticker-01-star-celebrate.png` | Star & Milestone Celebration | README Star CTA, Release Notes hero, 1k/5k Star milestone posts |
| `stickers/sticker-02-pr-welcome.png` | PR Welcome & Contributor Love | `CONTRIBUTING.md`, `CONTRIBUTORS.md`, GitHub first-PR greeting bot |
| `stickers/sticker-03-bug-hunter.png` | Bug Fixer & Lint Health | Issue templates, `fix/*` release notes, Lint & Smart Fix All docs |
| `stickers/sticker-04-coffee-sponsor.png` | Ko-fi / Sponsor Thanks | README Support section, Ko-fi page, sponsor thank-you cards |
| `stickers/sticker-05-graph-surfer.png` | PPR Graph Walk (Zero-Embedding) | Retrieval architecture blog, website Hero/Features floating accent |
| `stickers/sticker-06-local-shield.png` | Local-First & Read-Only Guardian | Privacy section, Ollama / LM Studio guide, read-only vault promise |
| `stickers/sticker-07-multilingual-globe.png` | 14 Languages Global Community | `docs/README_<locale>.md` headers, i18n translator recruitment |
| `stickers/sticker-08-cli-terminal.png` | Sister CLI & Developer Mode | `obsidian-llm-wiki-cli` README, `pnpm gate:1` dev workflow docs |

### C. Production Web & GitHub Exports (`exports/`) & Vectors (`svg/`)
- `exports/favicon-32x32.png` — Browser favicon
- `exports/apple-touch-icon-180x180.png` — iOS / macOS touch icon
- `exports/icon-512x512.png` — PWA / Obsidian Marketplace / Discord server icon
- `exports/og-image-1200x630.png` — Exact Open Graph card for website `<meta property="og:image">`
- `exports/github-social-preview-1280x640.png` — Exact GitHub Repository Settings → Social Preview image
- `svg/brand-wordmark.svg` — Scalable vector horizontal wordmark (`KARPATHY LLM-WIKI`)
- `svg/graph-divider.svg` — Theme-safe `[[ wiki ]]` knowledge-graph section divider for Markdown docs

---

## 4. Practical Open-Source Usage Playbook (Copy-Paste Ready)

### 1. Brand-Harmonized Badge Palette (Shields.io)
Use these exact hex parameters so README badges lock visually into the Hero banner:
- `labelColor=3B2563` (Plum Ink)
- Primary badge color: `8B6AD9` (Amethyst)
- Feature/Passing accent: `6EE7B7` (Graph Mint)
- Community/i18n accent: `F5B8C8` (Blush Pink)

### 2. Release Notes Header Template
```markdown
<p align="center">
  <img src="docs/assets/brand/stickers/sticker-01-star-celebrate.png" width="120" alt="Release Celebration" />
</p>
```

### 3. `CONTRIBUTING.md` / First-PR Greeting
```markdown
<img align="right" width="110" src="docs/assets/brand/stickers/sticker-02-pr-welcome.png" alt="PR Welcome" />

Welcome to **Karpathy LLM Wiki**! Wiki Gem is excited to merge your first PR — run `pnpm gate:1` before pushing and feel free to ask anything in Discussions.
```

### 4. README Section Divider
```markdown
<p align="center">
  <img src="docs/assets/brand/svg/graph-divider.svg" width="640" alt="wiki-link divider" />
</p>
```

### 5. Discord / Telegram / Slack Community Emoji Pack
Upload all 9 transparent PNGs (`06-mascot-sticker-transparent.png` + `stickers/sticker-01..08.png`) directly as custom server emojis/stickers:
`:wikigem_hop:`, `:wikigem_star:`, `:wikigem_pr:`, `:wikigem_fix:`, `:wikigem_coffee:`, `:wikigem_surf:`, `:wikigem_shield:`, `:wikigem_i18n:`, `:wikigem_cli:`.
