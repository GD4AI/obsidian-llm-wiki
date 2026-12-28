import type { ImageContentPart } from '../types';

const IMAGE_MEDIA_TYPES = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp',
} as const;

export const EMBEDDED_IMAGE_MAX_BYTES = 10 * 1024 * 1024;
export const EMBEDDED_IMAGE_PACKAGE_MAX_BYTES = 20 * 1024 * 1024;
export const EMBEDDED_IMAGE_PACKAGE_MAX_COUNT = 8;
export const EMBEDDED_IMAGE_CONTEXT_MAX_CHARS = 500;

export type EmbeddedImageSkipReason = 'duplicate' | 'missing' | 'oversized' | 'remote' | 'unsupported' | 'gif-decode-failed';

export interface EmbeddedImageCandidate {
  index: number;
  path: string;
  mediaType: ImageContentPart['mediaType'];
  byteLength: number;
  sourceOffset: number;
  contextBefore: string;
  contextAfter: string;
}

export interface EmbeddedImageSkip {
  path: string;
  reason: EmbeddedImageSkipReason;
}

export interface EmbeddedImageDiscovery {
  candidates: EmbeddedImageCandidate[];
  discovered: number;
  skipped: EmbeddedImageSkip[];
}

export interface EmbeddedImageDiscoveryContext {
  markdown: string;
  sourcePath: string;
  resolveLink: (target: string, sourcePath: string) => string | null;
  stat: (path: string) => Promise<{ size: number } | null>;
  maxBytes?: number;
}

export interface ImagePartReadContext {
  readBinary: (path: string) => Promise<ArrayBuffer | Uint8Array>;
  gifFirstFrame?: (bytes: Uint8Array) => Promise<Uint8Array>;
  downscale?: (
    bytes: Uint8Array,
    mediaType: ImageContentPart['mediaType'],
    maxLongEdge: number,
  ) => Promise<{ bytes: Uint8Array; mediaType: ImageContentPart['mediaType'] }>;
  downscaleMaxLongEdge?: number;
}

function imageTargets(markdown: string): Array<{ sourceOffset: number; endOffset: number; target: string }> {
  const matches: Array<{ sourceOffset: number; endOffset: number; target: string }> = [];
  const obsidian = /!\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|[^\]]*)?\]\]/g;
  const markdownImage = /!\[[^\]]*\]\(([^\s)]+)(?:\s+[^)]*)?\)/g;
  for (const match of markdown.matchAll(obsidian)) {
    const sourceOffset = match.index ?? 0;
    matches.push({ sourceOffset, endOffset: sourceOffset + match[0].length, target: match[1].trim() });
  }
  for (const match of markdown.matchAll(markdownImage)) {
    const sourceOffset = match.index ?? 0;
    matches.push({ sourceOffset, endOffset: sourceOffset + match[0].length, target: decodeTarget(match[1]) });
  }
  return matches.sort((a, b) => a.sourceOffset - b.sourceOffset);
}

function cleanContext(text: string): string {
  const cleaned = text
    .replace(/!\[\[[^\]]+\]\]/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const handle = /@[\p{L}\p{N}_.-]+$/u.exec(cleaned);
  if (!handle) return cleaned;
  if (/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(cleaned)) return cleaned;
  const beforeHandle = cleaned.slice(0, handle.index).trimEnd();
  return beforeHandle;
}

function contextBefore(markdown: string, offset: number, maxChars: number): string {
  const paragraphs = markdown.slice(0, offset).split(/\n\s*\n/);
  for (let index = paragraphs.length - 1; index >= 0; index--) {
    const paragraph = cleanContext(paragraphs[index]);
    if (paragraph) return paragraph.slice(-maxChars);
  }
  return '';
}

function contextAfter(markdown: string, offset: number, maxChars: number): string {
  const paragraphs = markdown.slice(offset).split(/\n\s*\n/);
  for (const raw of paragraphs) {
    const paragraph = cleanContext(raw);
    if (paragraph) return paragraph.slice(0, maxChars);
  }
  return '';
}

function decodeTarget(target: string): string {
  try { return decodeURIComponent(target); } catch { return target; }
}

export function mediaTypeForPath(path: string): ImageContentPart['mediaType'] | null {
  const extension = path.split('.').pop()?.toLowerCase();
  return extension && extension in IMAGE_MEDIA_TYPES ? IMAGE_MEDIA_TYPES[extension as keyof typeof IMAGE_MEDIA_TYPES] : null;
}

function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let start = 0; start < bytes.length; start += chunkSize) binary += String.fromCharCode(...bytes.subarray(start, start + chunkSize));
  return btoa(binary);
}

function createActiveElement<K extends keyof HTMLElementTagNameMap>(tag: K): HTMLElementTagNameMap[K] {
  return createEl(tag);
}

/** Discover every eligible local embed before reading any image bytes. */
export async function discoverEmbeddedImages(ctx: EmbeddedImageDiscoveryContext): Promise<EmbeddedImageDiscovery> {
  const candidates: EmbeddedImageCandidate[] = [];
  const skipped: EmbeddedImageSkip[] = [];
  const seen = new Set<string>();
  const maxBytes = ctx.maxBytes ?? EMBEDDED_IMAGE_MAX_BYTES;
  const targets = imageTargets(ctx.markdown);

  for (const target of targets) {
    if (/^(?:https?:)?\/\//i.test(target.target)) { skipped.push({ path: target.target, reason: 'remote' }); continue; }
    const path = ctx.resolveLink(target.target, ctx.sourcePath);
    if (!path) { skipped.push({ path: target.target, reason: 'missing' }); continue; }
    if (seen.has(path)) { skipped.push({ path, reason: 'duplicate' }); continue; }
    const mediaType = mediaTypeForPath(path);
    if (!mediaType) { skipped.push({ path, reason: 'unsupported' }); continue; }
    const stat = await ctx.stat(path);
    if (!stat) { skipped.push({ path, reason: 'missing' }); continue; }
    if (stat.size > maxBytes) { skipped.push({ path, reason: 'oversized' }); continue; }
    seen.add(path);
    candidates.push({
      index: candidates.length + 1,
      path,
      mediaType,
      byteLength: stat.size,
      sourceOffset: target.sourceOffset,
      contextBefore: contextBefore(ctx.markdown, target.sourceOffset, EMBEDDED_IMAGE_CONTEXT_MAX_CHARS),
      contextAfter: contextAfter(ctx.markdown, target.endOffset, EMBEDDED_IMAGE_CONTEXT_MAX_CHARS),
    });
  }
  return { candidates, discovered: targets.length, skipped };
}

/** Split discovered images without imposing a per-note image-count limit. */
const BASE64_EXPANSION_FACTOR = 1.34;

export function packageEmbeddedImages(
  candidates: EmbeddedImageCandidate[],
  maxBytes: number = EMBEDDED_IMAGE_PACKAGE_MAX_BYTES,
  maxCount: number = EMBEDDED_IMAGE_PACKAGE_MAX_COUNT,
): EmbeddedImageCandidate[][] {
  const packages: EmbeddedImageCandidate[][] = [];
  let current: EmbeddedImageCandidate[] = [];
  let currentBytes = 0;
  for (const candidate of candidates) {
    // Account for ~1.34x base64 wire expansion so JSON bodies stay under maxBytes (#1229).
    const wireBytes = Math.ceil(candidate.byteLength * BASE64_EXPANSION_FACTOR);
    if (current.length > 0 && (current.length >= maxCount || currentBytes + wireBytes > maxBytes)) {
      packages.push(current);
      current = [];
      currentBytes = 0;
    }
    current.push(candidate);
    currentBytes += wireBytes;
  }
  if (current.length > 0) packages.push(current);
  return packages;
}

/** Read one candidate only when its package is about to be sent. */
export async function readEmbeddedImagePart(candidate: EmbeddedImageCandidate, ctx: ImagePartReadContext): Promise<ImageContentPart> {
  const raw = await ctx.readBinary(candidate.path);
  let bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
  let mediaType = candidate.mediaType;
  if (mediaType === 'image/gif') {
    if (!ctx.gifFirstFrame) throw new Error('GIF first-frame conversion is unavailable');
    bytes = await ctx.gifFirstFrame(bytes);
    mediaType = 'image/png';
  }
  if (ctx.downscale && ctx.downscaleMaxLongEdge && ctx.downscaleMaxLongEdge > 0) {
    const scaled = await ctx.downscale(bytes, mediaType, ctx.downscaleMaxLongEdge);
    bytes = scaled.bytes;
    mediaType = scaled.mediaType;
  }
  return { type: 'image', image: bytesToBase64(bytes), mediaType };
}

/**
 * Browser-only image downscaler capped at `maxLongEdge` px (#1229).
 * Falls back cleanly to the original bytes in headless / no-canvas runtimes
 * or when decoding fails so queries never break over a missing canvas API.
 */
export async function downscaleImageBytesToLongEdge(
  bytes: Uint8Array,
  mediaType: ImageContentPart['mediaType'],
  maxLongEdge: number = 1568,
): Promise<{ bytes: Uint8Array; mediaType: ImageContentPart['mediaType'] }> {
  if (
    maxLongEdge <= 0
    || typeof document === 'undefined'
    || typeof Blob === 'undefined'
    || typeof URL === 'undefined'
    || typeof URL.createObjectURL !== 'function'
  ) {
    return { bytes, mediaType };
  }
  const blob = new Blob([bytes.slice().buffer], { type: mediaType });
  const url = URL.createObjectURL(blob);
  try {
    const image = createActiveElement('img');
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('Unable to decode image for downscaling'));
      image.src = url;
    });
    const w = image.naturalWidth;
    const h = image.naturalHeight;
    const longEdge = Math.max(w, h);
    if (!longEdge || longEdge <= maxLongEdge) return { bytes, mediaType };
    const scale = maxLongEdge / longEdge;
    const targetW = Math.max(1, Math.round(w * scale));
    const targetH = Math.max(1, Math.round(h * scale));
    const canvas = createActiveElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const context = canvas.getContext('2d');
    if (!context) return { bytes, mediaType };
    context.drawImage(image, 0, 0, targetW, targetH);
    const outType: ImageContentPart['mediaType'] = mediaType === 'image/jpeg'
      ? 'image/jpeg'
      : mediaType === 'image/webp'
        ? 'image/webp'
        : 'image/png';
    const quality = outType === 'image/jpeg' || outType === 'image/webp' ? 0.85 : undefined;
    const encoded = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((value) => resolve(value), outType, quality);
    });
    if (!encoded) return { bytes, mediaType };
    const outBytes = new Uint8Array(await encoded.arrayBuffer());
    return outBytes.byteLength > 0 ? { bytes: outBytes, mediaType: outType } : { bytes, mediaType };
  } catch {
    return { bytes, mediaType };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Browser-only GIF first-frame conversion. Object URLs are always released. */
export async function gifFirstFrameToPng(bytes: Uint8Array): Promise<Uint8Array> {
  const blob = new Blob([bytes.slice().buffer], { type: 'image/gif' });
  const url = URL.createObjectURL(blob);
  try {
    const image = createActiveElement('img');
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('Unable to decode GIF'));
      image.src = url;
    });
    const canvas = createActiveElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Unable to create GIF canvas context');
    context.drawImage(image, 0, 0);
    const png = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('Unable to encode GIF first frame')), 'image/png'));
    return new Uint8Array(await png.arrayBuffer());
  } finally {
    URL.revokeObjectURL(url);
  }
}
