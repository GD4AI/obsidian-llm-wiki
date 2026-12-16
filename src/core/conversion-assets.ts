// Issue #1083 stage 1 — persisting the images a conversion carried, and pointing
// the markdown at them.
//
// The converter returns bytes (it cannot write: a failed write must not fail a
// conversion that already cost an upload). This module is where they land.
//
// Two properties matter more than the code:
//
// 1. **A carried image is always one the analysis pipeline will accept.** The
//    converter's ceilings sit below `EMBEDDED_IMAGE_MAX_BYTES`, so a file written
//    here can be analysed. Writing a larger one would put a file in the vault and
//    a `missing` row on the page — the defect this stage removes.
// 2. **The markdown is only rewritten for images that were actually written.** A
//    reference whose file failed to write is left pointing where the backend said
//    it pointed, so the page keeps the link and the report says what failed. The
//    alternative — rewriting optimistically — turns a write failure into a
//    silently dead link.

import type { ConversionAsset } from './pdf-conversion-types';

/** The two IO calls this needs. Narrow so a test needs no Obsidian. */
export interface AssetWriteContext {
  writeBinary: (path: string, bytes: Uint8Array) => Promise<void>;
  ensureFolder: (path: string) => Promise<void>;
}

/** What happened to one asset. */
export interface AssetWriteOutcome {
  readonly archivePath: string;
  /** Vault path the file was written to, when it was. */
  readonly vaultPath?: string;
  readonly failed?: boolean;
}

export interface AssetPersistResult {
  /** The markdown, with references rewritten only for files that were written. */
  readonly markdown: string;
  readonly outcomes: readonly AssetWriteOutcome[];
  readonly written: number;
  readonly failed: number;
}

/**
 * Function words that turn a filename into a coincidence.
 *
 * A MinerU filename is a content hash, so this matters only for the fallback
 * path below — but it is the difference between rewriting the right reference and
 * rewriting every link that happens to share a syllable.
 */
const MIN_FILENAME_MATCH_CHARS = 3;

/**
 * Where the images for one source go.
 *
 * Named by the source slug rather than by the PDF's own name: two PDFs with the
 * same basename in different folders would otherwise share a folder and overwrite
 * each other's images. `wiki/assets/<slug>/` also keeps them inside the wiki, so
 * the vault's file explorer shows them next to the pages that use them.
 */
export function assetFolderFor(wikiFolder: string, segment: string): string {
  return `${wikiFolder}/assets/${segment}`;
}

/**
 * The folder name for one converted document: its content hash, and nothing else.
 *
 * A readable prefix was tried first and it is wrong, in a way only a rename shows. The
 * folder was `<basename>-<assetKey>`, so a renamed PDF took a new folder: the cache —
 * keyed by content, which a rename does not change — served a hit that rewrote every
 * reference into a folder nothing had ever written. @DocTpoint measured it:
 *
 * ```
 * sources/paper.pdf      → wiki/assets/paper-pdf-abc12345/h1.jpg       exists
 * sources/smith-2024.pdf → wiki/assets/smith-2024-pdf-abc12345/h1.jpg  missing
 * ```
 *
 * The basename is path-derived and the cache key is not, so **any** part of the name
 * that comes from the path reintroduces the same disagreement. Only the content hash is
 * stable across a move, a copy and a rename, which is why it is the whole segment.
 *
 * The cost is readability: `wiki/assets/3f9a1c2d/` says less than a name. That is
 * accepted because the alternative is a reference that looks resolved and points at
 * nothing, and because the page that uses the images is what a reader navigates by.
 */
export function assetFolderSegment(assetKey: string): string {
  return assetKey;
}

/**
 * Rewrite one relative image reference so it resolves from the page that carries it.
 *
 * `full.md` lives beside `images/` inside the archive, so its references are
 * already relative to itself: `images/abc.jpg`. The page that receives the
 * markdown lives in the wiki, and the images go to `wiki/assets/<slug>/`. A
 * reference must therefore point at that folder, and the target form is a
 * vault-relative path because `metadataCache.getFirstLinkpathDest` is what
 * resolves it later.
 *
 * `pageFolder` is the folder the markdown will be written into, which is what a
 * relative link is relative to.
 */
export function rewriteAssetReferences(
  markdown: string,
  replacements: ReadonlyMap<string, string>,
): string {
  if (replacements.size === 0) return markdown;
  let out = markdown;
  for (const [from, to] of replacements) {
    // Both the markdown form `![](images/x.jpg)` and the Obsidian embed form
    // `![[images/x.jpg]]` are matched, because the converter does not control
    // which one a backend emits and the user may have edited one in.
    out = out.split(`](${from})`).join(`](${to})`);
    out = out.split(`![[${from}]]`).join(`![[${to}]]`);
    out = out.split(`![[${from}|`).join(`![[${to}|`);
  }
  return out;
}

/**
 * Rewrite a cached markdown's image references without writing any bytes.
 *
 * The cache stores the raw `full.md`, because the cache key is a hash of the PDF's
 * **content** while the asset folder is named by the source **path**. Those two are
 * independent, so a path that carries the slug cannot be stored under a content key.
 *
 * A cache hit therefore arrives with `images/<hash>.jpg` references and no assets to
 * write. The files are already in the vault — the first run of this PDF wrote them,
 * and a hit is only possible after a miss — so the only thing missing is the rewrite.
 * Doing it here is what stops the second ingest pointing back at `images/…` while the
 * files sit unreferenced (#1098 post-review, DocTpoint).
 *
 * The archive directory is unknown on this path, so the reference is matched on its
 * last two segments (`images/<name>`), which is the form MinerU writes and the form
 * `extractMineruArchive` keeps.
 */
export function rewriteCachedAssetReferences(
  markdown: string,
  folder: string,
  /**
   * The image targets whose file is actually in the vault.
   *
   * Omitted means "rewrite every reference", which is only correct when the caller has
   * already proved the files are there. The hit path cannot prove that: a first run
   * whose write failed still stored its cache entry, so a hit derives the content
   * folder and finds nothing — and rewriting anyway produces the reference that looks
   * resolved and points at nothing, which is the defect this whole change exists for.
   */
  present?: ReadonlySet<string>,
): string {
  const replacements = new Map<string, string>();
  const consider = (target: string): void => {
    if (present !== undefined && !present.has(target)) return;
    replacements.set(target, `${folder}/${target.split('/').pop() ?? target}`);
  };
  for (const match of markdown.matchAll(/!\[\[[^\]]*?(images\/[^\]|]+)/g)) consider(match[1].trim());
  for (const match of markdown.matchAll(/!\[[^\]]*\]\(([^\s)]*?images\/[^\s)]+)\)/g)) consider(match[1].trim());
  return rewriteAssetReferences(markdown, replacements);
}

/** Every `images/<name>` target a markdown references, in document order, deduplicated. */
export function imageTargetsIn(markdown: string): string[] {
  const seen = new Set<string>();
  for (const match of markdown.matchAll(/!\[\[[^\]]*?(images\/[^\]|]+)/g)) seen.add(match[1].trim());
  for (const match of markdown.matchAll(/!\[[^\]]*\]\(([^\s)]*?images\/[^\s)]+)\)/g)) seen.add(match[1].trim());
  return [...seen];
}

/**
 * Write the carried images and return the markdown that points at them.
 *
 * A write failure is counted and reported, never thrown: the conversion has
 * already succeeded and the pages built from it are still usable without the
 * images. That is the same rule the cache follows — IO for performance or
 * enrichment must not fail the run.
 */
export async function persistConversionAssets(
  markdown: string,
  assets: readonly ConversionAsset[],
  folder: string,
  ctx: AssetWriteContext,
  fallbackFolder?: string,
  /**
   * Did that path already hold the file we wanted to write?
   *
   * `vault.createBinary` refuses an existing path, and so does `vault.createFolder`
   * for a folder. Both refusals mean "this is already in place", not "the write
   * failed" — and the difference is the whole second-ingest defect (#1098 post-review):
   * counting them as failures left every image `failed` on a re-ingest while the file
   * from the first run sat in the vault, unreferenced, and the page went back to
   * pointing at `images/…`.
   *
   * Default is strict `false`, so a caller that does not know keeps the old behaviour
   * of reporting a refusal as a failure.
   */
  exists: (path: string) => Promise<boolean> = async () => false,
): Promise<AssetPersistResult> {
  if (assets.length === 0) {
    return { markdown, outcomes: [], written: 0, failed: 0 };
  }
  const outcomes: AssetWriteOutcome[] = [];
  const replacements = new Map<string, string>();
  const created = new Set<string>();
  const tries = fallbackFolder === undefined || fallbackFolder === folder
    ? [folder]
    : [folder, fallbackFolder];

  for (const asset of assets) {
    const fileName = safeArchiveFileName(asset.archivePath);
    if (fileName === null) {
      outcomes.push({ archivePath: asset.archivePath, failed: true });
      continue;
    }
    let written = false;
    let vaultPath: string | undefined;
    for (const target of tries) {
      const path = `${target}/${fileName}`;
      try {
        if (!created.has(target)) {
          // An existing folder is the normal case on every run after the first, and
          // `createFolder` throws on it. Swallowing exactly that is what the rest of
          // the code base does (`wiki-engine.ts:2213`, `merge-page.ts:426`); anything
          // else still surfaces through the per-asset catch below.
          try {
            await ctx.ensureFolder(target);
          } catch (error) {
            if (!/exists/i.test(error instanceof Error ? error.message : String(error))) throw error;
          }
          created.add(target);
        }
        await ctx.writeBinary(path, asset.bytes);
        written = true;
        vaultPath = path;
        break;
      } catch (error) {
        // A refusal on an existing path is not a failure: the bytes we wanted are
        // already there. Verified with an `exists` probe rather than by matching the
        // message, because the message is Obsidian's and the probe is the caller's.
        if (await exists(path)) {
          written = true;
          vaultPath = path;
          break;
        }
        console.warn(`[conversion-assets] could not write ${path}:`, error);
      }
    }
    if (written && vaultPath !== undefined) {
      outcomes.push({ archivePath: asset.archivePath, vaultPath });
      // A reference is rewritten only for a file that exists. `vaultPath` is
      // vault-relative, which is what the resolver wants.
      replacements.set(asset.markdownTarget, vaultPath);
    } else {
      outcomes.push({ archivePath: asset.archivePath, failed: true });
    }
  }

  const rewritten = rewriteAssetReferences(markdown, replacements);
  const failed = outcomes.filter(outcome => outcome.failed === true).length;
  return { markdown: rewritten, outcomes, written: outcomes.length - failed, failed };
}

/**
 * True when a reference in the markdown could mean this asset.
 *
 * Used by the caller to decide whether the archive held images the document
 * actually uses. The comparison is suffix-based rather than equal because MinerU
 * writes `images/<hash>.jpg` while the markdown may carry a longer or shorter
 * prefix depending on the backend version.
 */
function safeArchiveFileName(archivePath: string): string | null {
  const fileName = archivePath.split(/[/\\]/).pop() ?? '';
  if (fileName === '' || fileName === '.' || fileName === '..') return null;
  for (let i = 0; i < fileName.length; i++) {
    const code = fileName.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return null;
  }
  return fileName;
}

export function markdownReferencesAsset(markdown: string, asset: ConversionAsset): boolean {
  const fileName = safeArchiveFileName(asset.archivePath) ?? '';
  if (fileName.length < MIN_FILENAME_MATCH_CHARS) return false;
  return markdown.includes(fileName);
}
