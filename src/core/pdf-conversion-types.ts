// Conversion types shared by the PDF and MinerU paths.
//
// Split out by #929: `pdf-converter` and `mineru-converter` imported each
// other for these alone, which made a two-file cycle.

import type { App, TFile } from 'obsidian';
import type { ConversionAssetDropReason, LLMClient } from '../types';

/** What the caller hands us. Kept narrow so test mocks stay simple. */
export interface PdfConversionContext {
  app: App;
  settings: {
    provider: string;
    apiKey: string;
    baseUrl?: string;
    model: string;
    forcePdfSupport?: boolean;
    markdownConversionBackend?: 'native' | 'mineru';
    [k: string]: unknown;
  };
  /** Resolved at the WikiEngine boundary from Obsidian SecretStorage. */
  mineruApiToken?: string;
  onMineruPhase?: (phase: 'uploading' | 'waiting' | 'downloading') => void;
  pdfFile: TFile;
  llmClient: LLMClient;
  /** Returns the resolved model for the conversion task. */
  resolveModelForTask: (settings: PdfConversionContext['settings'], task: string) => string;
  /** SubtleCrypto implementation; injected so the gate runs against the
   *  popout-window-aware `activeWindow.crypto.subtle` rather than the
   *  banned `window` global. */
  subtle?: SubtleCrypto;
  /** v1.25.0 PR3 follow-up #8 (Bug D, e2e 2026-07-17): cancellation signal
   *  for the LLM call. When the user clicks the status bar during PDF
   *  conversion, this signal flips to aborted and Vercel AI SDK v6
   *  propagates the cancellation to the underlying HTTP request,
   *  returning early instead of letting the LLM call run to completion.
   *  Legacy clients ignore unknown params and run as before — graceful
   *  degradation, no behavior change for them. */
  abortSignal?: AbortSignal;
  /**
   * Skip the conversion cache and convert again (#1083).
   *
   * The cache stores markdown and `assetKey` but never the image bytes, so a hit cannot know whether
   * the files it references still exist. A hit whose references are all absent is not a hit — it is a
   * missing asset set, and the only way to get the bytes back is to ask the converter again.
   *
   * Set by the engine after its existence probe comes back empty, never by the conversion layer:
   * only the caller can see the vault.
   */
  forceReconvert?: boolean;
}

/**
 * One image extracted from a conversion result that the converter wants written
 * into the vault (#1083).
 *
 * The converter cannot write files itself: it holds an `app` but no engine, and
 * a write failure must not fail a conversion that already cost an upload. So it
 * returns the bytes and the engine persists them, which also keeps the write
 * inside the engine's existing retry and path-normalisation path.
 */
export interface ConversionAsset {
  /** Path inside the result archive, e.g. `images/abc123.jpg`. */
  readonly archivePath: string;
  /** The relative target the markdown uses, with the backend's prefix removed
   *  where it has one. This is what a rewrite of the markdown matches on. */
  readonly markdownTarget: string;
  readonly bytes: Uint8Array;
}

/**
 * What we return on success.
 *
 * `markdown` stays the field readers already use. `assets` and
 * `assetsDropped` are additive: a conversion that wanted to carry images says
 * how many it carried and how many it left behind, and one that carried none
 * leaves both undefined so existing entries and tests are unchanged.
 */
export interface ConversionResult {
  markdown: string;
  metadata: {
    title?: string;
    author?: string;
    pageCount?: number;
    convertedAt: string;
    converter: string;
  };
  /** Images to persist, when the backend produced any the caller can accept. */
  assets?: readonly ConversionAsset[];
  /**
   * Short content hash of the converted document, used to name the asset folder.
   *
   * **Content**, not path, and that is the whole point: the cache key is a hash of
   * the same content, so a hit and a miss derive the same folder by construction.
   * Naming the folder from the source path instead made them disagree — the same PDF
   * copied to another folder took a new slug, the hit rewrote every reference to a
   * folder nothing had ever written, and the page looked resolved while pointing at
   * nothing (@DocTpoint, third review round on #1098).
   *
   * Content-addressing also settles a case path-naming got wrong: a revised PDF under
   * the same name used to reuse the folder and collide with the old images.
   */
  assetKey?: string;
  /**
   * How many images the backend returned that were **not** carried, with the
   * reason. Never silently dropped: the count reaches the ingest report (#1083),
   * because a partial carry that reports nothing is indistinguishable from a
   * backend that never produced images — which is the defect this issue exists
   * for.
   */
  assetsDropped?: readonly ConversionAssetDrop[];
}

/**
 * Why one image did not make it, so the report can say so per reason.
 *
 * The reason union lives in `types/ingest.ts` because the report type carries the same values, and
 * `core/` importing `types/` is the direction this repo allows. Two copies of the union would let a
 * new reason reach the converter and never appear in the report.
 */
export interface ConversionAssetDrop {
  readonly archivePath: string;
  readonly reason: ConversionAssetDropReason;
}
