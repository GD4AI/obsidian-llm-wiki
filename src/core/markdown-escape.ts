// Markdown escaping for text a model wrote.
//
// The problem this solves is narrow and specific: model output is prose, and prose pasted into a
// Markdown page can *become* structure. A description that says "## Related Entities" adds a
// section to a wiki page; one that says "[[entities/x]]" adds a link, and a link is not a cosmetic
// thing — `edgesForPage` reads the whole body, HTML included, so it becomes an edge in the
// knowledge graph.
//
// The older defence was `escapeHtml`, which was aimed at `<script>` and left the Markdown syntax
// alone. It held against HTML injection and did nothing about the syntax that actually mattered
// here. Measured: one description mentioning `[[entities/secret-page]]` produced one real edge.
//
// Escaping is the wrong tool for a *path* and the right one for *prose*. A path the plugin itself
// computed — an image the vault holds — is written as a link, deliberately. Prose the model wrote is
// written as text.

/**
 * Characters that change Markdown structure wherever they appear.
 *
 * - `` ` `` — a code span, which swallows the rest of the line
 * - `*` `_` — emphasis, and `_` inside a word is emphasis in CommonMark
 * - `[` `]` — a wikilink, an image, or a reference link
 * - `|` — a table cell
 *
 * `!` is **not** here: an image needs `![`, and the `[` is escaped, so the construct cannot form.
 * `(` `)` are not here either: a link needs `](`, and the `]` is escaped.
 *
 * `&` and `<` `>` are handled separately, below.
 */
const ALWAYS_ESCAPED = /([`*_[\]|])/g;

/**
 * The em dash the skipped list joins path and reason with.
 *
 * It is written *between* two escaped values, so it is the one character this module emits that is
 * not escaped — and a `-` at the start of a line would become a list item, so it cannot be one.
 * `\u2014` is used instead: it is punctuation with no Markdown meaning anywhere.
 */
export const EM_DASH = '\u2014';

/**
 * Characters that change Markdown structure only at the start of a line.
 *
 * A heading, a list item, a thematic break, a setext underline. Escaping these everywhere would put
 * a backslash in front of every hyphen in ordinary prose — the file would read worse than it
 * renders, and the rendered text would be identical.
 */
const LINE_START_ESCAPED = /^(\s*)([#>+\-=])/gm;

/** An ordered-list marker: `1. ` or `1) ` at the start of a line. */
const ORDERED_MARKER = /^(\s*)(\d+)([.)])/gm;

/**
 * Escape one run of model-written prose so it renders as the text it is.
 *
 * **The order is the contract, and each step depends on the previous one.**
 *
 * `&` first, because an unescaped `&` starts an HTML entity: without this, a model writing `&lt;`
 * would arrive as `<` — which is how a `<script>` reaches a page that escapes everything else.
 *
 * `<` `>` second, and as **entities** rather than backslash escapes. `&lt;` is read as text by every
 * renderer that exists; `\<` depends on the renderer honouring the escape. This is the one thing in
 * the file that must never go wrong, so it does not depend on a renderer's good behaviour.
 *
 * `\` third, so a model that writes `\*` gets a literal backslash rather than an emphasis marker.
 *
 * The Markdown syntax characters last, and by then the text can no longer grow an entity or a tag.
 */
export function escapeMarkdownText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\\/g, '\\\\')
    .replace(ALWAYS_ESCAPED, '\\$1')
    .replace(ORDERED_MARKER, '$1$2\\$3')
    .replace(LINE_START_ESCAPED, '$1\\$2');
}

/**
 * Inverse of `escapeMarkdownText` for round-tripping plugin-owned sections
 * (e.g. `## Figures`) across merges without double-escaping captions.
 */
export function unescapeMarkdownText(text: string): string {
  return text
    .replace(/^(\s*)\\([#>+\-=])/gm, '$1$2')
    .replace(/^(\s*)(\d+)\\([.)])/gm, '$1$2$3')
    .replace(/\\([`*_[\]|\\])/g, '$1')
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&');
}

/**
 * A path the plugin computed, written so Obsidian resolves it.
 *
 * The path is not model output — it is the vault's own answer to "where does this image live" — so
 * it is written as a link rather than escaped as prose. A path containing `|` would otherwise be
 * read as the display-text separator, so it is escaped; a `]` is left alone because Obsidian's own
 * resolver does not accept an escaped bracket inside a wikilink target.
 */
export function wikilinkTarget(path: string): string {
  return path.replace(/\|/g, '\\|');
}
