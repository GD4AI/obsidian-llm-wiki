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
export function assetFolderFor(wikiFolder: string, sourceSlug: string): string {
  return `${wikiFolder}/assets/${sourceSlug}`;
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
    const fileName = asset.archivePath.split('/').pop() ?? asset.archivePath;
    let written = false;
    let vaultPath: string | undefined;
    for (const target of tries) {
      const path = `${target}/${fileName}`;
      try {
        if (!created.has(target)) {
          await ctx.ensureFolder(target);
          created.add(target);
        }
        await ctx.writeBinary(path, asset.bytes);
        written = true;
        vaultPath = path;
        break;
      } catch (error) {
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
export function markdownReferencesAsset(markdown: string, asset: ConversionAsset): boolean {
  const fileName = asset.archivePath.split('/').pop() ?? '';
  if (fileName.length < MIN_FILENAME_MATCH_CHARS) return false;
  return markdown.includes(fileName);
}
