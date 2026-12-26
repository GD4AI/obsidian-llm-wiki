/**
 * LogWriter — wiki operation log (ingest + lint) writer.
 *
 * Extracted from WikiEngine (2026-07-19) as part of v1.25.1 Phase C-PR1.
 *
 * Responsibility:
 *   - Append ingest entries (## [date time] ingest | source_title · metrics)
 *     with deduplicated created-pages, updated-pages, and contradictions
 *   - Append lint-fix entries (## [date time] operation + details)
 *   - Trim the log file at 512 KB to avoid Obsidian choking on multi-MB files
 *     (trimming strategy: keep header + most-recent bytes aligned to H2 boundary)
 *   - Format byte counts (KB / MB) and metric suffix strings
 *
 * Non-responsibility:
 *   - The actual `vault.read` and `vault.process` calls live in WikiEngine's
 *     tryReadFile / createOrUpdateFile. LogWriter receives these as injected
 *     closures so it stays unit-testable.
 *   - The section labels live in `core/log-labels.ts`, shared with the parser.
 *
 * Why extracted:
 *   - updateLog + logLintFix + formatIngestMetricsSuffix + formatBytes together
 *     totaled ~100 LOC with zero shared mutable state outside the log file
 *     itself. Composing them into a class makes the lifecycle (timestamp +
 *     header insertion + size cap) obvious.
 *   - Future log consumers (e.g. a "tail -f log.md" status indicator) can
 *     inject a custom writeFile and reuse the append-only invariants.
 */

import type { ContradictionInfo, EmbeddedImageAnalysisReport, PageMove, SourceAnalysis } from '../../types';
import { getLogLabels } from '../../core/log-labels';
import { dedupPages } from './dedup-pages';
import { buildLogHeader } from '../../core/log-header';
import { formatBytes, localDateStamp } from '../../core/format';

/** Metrics suffix for ingest log H2 line. */
export interface IngestMetrics {
  durationSec?: number;
  model?: string;
  sourceBytes?: number;
  embeddedImageAnalysis?: EmbeddedImageAnalysisReport;
}

export interface LogWriterOptions {
  wikiFolder: string;
  wikiLanguage: string;
  /**
   * The name of the command the log header points at, **as the command palette
   * registers it**. The palette is registered from the interface language,
   * while the header is written in the wiki language, so these differ whenever
   * the two settings differ. Issue #793: with `language: en` and
   * `wikiLanguage: de`, the palette shows "View operation history" and a
   * header quoting the German name would send the user after a command that
   * does not exist. Required rather than optional, so a caller cannot
   * silently get the wiki language's own name.
   */
  commandName: string;
  /** Read the current log file content (returns null if not found). */
  readFile: (path: string) => Promise<string | null>;
  /** Write the full log content to the given path. */
  writeFile: (path: string, content: string) => Promise<void>;
}

export class LogWriter {
  private readonly wikiFolder: string;
  private readonly wikiLanguage: string;
  private readonly commandName: string;
  private readonly readFile: LogWriterOptions['readFile'];
  private readonly writeFile: LogWriterOptions['writeFile'];

  constructor(opts: LogWriterOptions) {
    this.wikiFolder = opts.wikiFolder;
    this.wikiLanguage = opts.wikiLanguage;
    this.commandName = opts.commandName;
    this.readFile = opts.readFile;
    this.writeFile = opts.writeFile;
  }

  /**
   * Append an ingest entry. Format:
   *   ## [YYYY-MM-DD HH:MM] ingest | source_title · 28s · claude-sonnet-4-5 · 4.2KB
   *   **Created pages**: [[a]], [[b]]
   *   **Updated pages**: [[c]]
   *   **Contradictions found**:
   *   - claim1 vs page1
   *
   * `contradictions` are what the run recorded — the merge triage's, via
   * `EngineContext.onContradiction` — not a field of the analysis.
   */
  async appendIngest(
    operation: string,
    analysis: SourceAnalysis,
    contradictions: ContradictionInfo[],
    metrics?: IngestMetrics,
    /** Related names this run could not answer. Durable, per #729: the name is
     *  information and the link is the wrong carrier, so the relation is
     *  recorded here rather than asserted on the page. DocTpoint's question was
     *  where the name goes once the write stops. This is where. */
    unanswered?: ReadonlyArray<{ on: string; name: string }>,
    /** Pages a classification decision moved between the two folders (#677).
     *  The move rewrites inbound links in other files, so the entry names it:
     *  a note that changed because the plugin moved a page is not a note the
     *  user edited, and without this line there is no record of the cause. */
    moves?: ReadonlyArray<PageMove>,
  ): Promise<void> {
    const logPath = `${this.wikiFolder}/log.md`;
    const { date, time } = this.timestamp();
    const labels = getLogLabels(this.wikiLanguage);

    const h2Suffix = metrics ? this.formatIngestMetricsSuffix(metrics) : '';
    let entry = `\n\n## [${date} ${time}] ${operation} | ${analysis.source_title}${h2Suffix}\n\n`;
    entry += `**${labels.createdPages}**：${this.pageLinks(analysis.created_pages)}\n\n`;
    if (unanswered && unanswered.length > 0) {
      // A counted fact and an actionable list. Not a link: the name has no
      // page yet, and a guessed folder path would take a slot in a capped list
      // and never become live when the page is later born elsewhere.
      entry += `**Related names nothing answers yet**：${unanswered.length} — ` +
        `${unanswered.map(u => `${u.name} (on ${u.on})`).join('; ')}\n\n`;
    }
    entry += `**${labels.updatedPages}**：${this.pageLinks(analysis.updated_pages)}\n\n`;
    if (moves && moves.length > 0) {
      // The old address is plain text: that path is gone, and a wikilink to it
      // would be a dead link in the log from the moment it is written.
      entry += `**${labels.movedPages}**：${moves.length} — ` +
        `${moves.map(m => `${this.linkTo(m.to)} ← ${this.withoutWikiFolder(m.from)} · ${m.classification}`).join('; ')}\n\n`;
    }
    if (metrics?.embeddedImageAnalysis) {
      const image = metrics.embeddedImageAnalysis;
      entry += `**Embedded images**: ${image.analyzed}/${image.discovered} analyzed; ${image.sent} sent from ${image.queued} queued in ${image.packages} package(s); ${image.convertedGifs} GIF first frame(s) converted; ${image.skipped.length} skipped; ${image.failedPackages} package(s) failed\n\n`;
    }

    if (contradictions.length > 0) {
      entry += `**${labels.contradictionsFound}**：\n`;
      for (const c of contradictions) {
        entry += `- ${c.claim} vs ${c.source_page}\n`;
      }
    }

    const rawLog = (await this.readFile(logPath)) || buildLogHeader(this.wikiLanguage, this.commandName);
    const existingLog = this.trimLogToCap(rawLog, entry.length, logPath, 'updateLog');
    await this.writeFile(logPath, existingLog + entry);
  }

  private trimLogToCap(existingLog: string, entryLength: number, logPath: string, caller: string): string {
    // Cap at 512 KB to avoid Obsidian choking on multi-MB files (#1227).
    const MAX_LOG_BYTES = 512 * 1024;
    const projectedSize = (existingLog.length + entryLength) * 2; // UTF-16 estimate
    if (projectedSize <= MAX_LOG_BYTES) return existingLog;
    const headerEnd = existingLog.indexOf(LogWriter.HEADER_TERMINATOR);
    const header = headerEnd > 0
      ? existingLog.substring(0, headerEnd + LogWriter.HEADER_TERMINATOR.length)
      : LogWriter.HEADER_FALLBACK;
    const keepBytes = MAX_LOG_BYTES / 2;
    const trimmed = existingLog.substring(existingLog.length - keepBytes);
    const h2Idx = trimmed.indexOf('\n## ');
    console.warn(`[${caller}] ${logPath} exceeded ${MAX_LOG_BYTES} bytes; trimmed oldest entries`);
    return header + (h2Idx > 0 ? trimmed.substring(h2Idx + 1) : trimmed);
  }

  /**
   * Append a lint-fix entry. Trims the log file at 512 KB to keep it manageable
   * in long-lived vaults. Trimming strategy: preserve the header + most-recent
   * bytes aligned to the next H2 boundary (so we never cut mid-entry).
   *
   * v1.25.1 Phase C-PR1.8 (Altitude #6): trim relies on the buildLogHeader
   * invariant that the header block is terminated by `\n\n`. If a future
   * change to `buildLogHeader` (in `src/core/log-header.ts`) breaks that
   * invariant — e.g. inserts a `---` separator or one-line subtitle — the
   * trim will silently drop real entries because `indexOf('\n\n')` returns
   * the FIRST occurrence anywhere in the file, not the bounded header. The
   * constants below document the seam: keep `buildLogHeader`'s terminator
   * in sync with `LogWriter.HEADER_TERMINATOR`.
   */
  private static readonly HEADER_TERMINATOR = '\n\n';
  private static readonly HEADER_FALLBACK = '# Wiki Operation Log\n\n';
  async appendLintFix(operation: string, details: string): Promise<void> {
    const logPath = `${this.wikiFolder}/log.md`;
    const { date, time } = this.timestamp();
    const entry = `\n\n## [${date} ${time}] ${operation}\n\n${details}\n`;

    try {
      const rawLog = (await this.readFile(logPath)) || buildLogHeader(this.wikiLanguage, this.commandName);
      const existingLog = this.trimLogToCap(rawLog, entry.length, logPath, 'logLintFix');
      await this.writeFile(logPath, existingLog + entry);
    } catch (e) {
      console.error(`[logLintFix] failed to write ${logPath}:`, e);
      throw e; // re-throw so callers (e.g. runLintWiki) can surface the failure
    }
  }

  /** One page per entry, linked as Obsidian resolves it: the wikiFolder prefix
   *  does not belong in link text — `[[wiki/concepts/X.md]]` renders as a dead
   *  link, `[[concepts/X.md]]` resolves. */
  private pageLinks(paths: string[]): string {
    return dedupPages(paths)
      .map(p => this.linkTo(p))
      .join(', ');
  }

  private linkTo(path: string): string {
    return `[[${this.withoutWikiFolder(path)}]]`;
  }

  private withoutWikiFolder(path: string): string {
    return path.replace(this.wikiFolder + '/', '');
  }

  /** Format an ingest metrics suffix: ` · 28s · claude-sonnet-4-5 · 4.2KB`. */
  private formatIngestMetricsSuffix(m: IngestMetrics): string {
    const parts: string[] = [];
    if (typeof m.durationSec === 'number' && m.durationSec > 0) {
      parts.push(`${m.durationSec}s`);
    }
    if (m.model) {
      // Strip trailing 8-digit date stamp: "claude-sonnet-4-5-20250929" → "claude-sonnet-4-5".
      // Avoid leaking internal provider IDs into the user's log.
      parts.push(m.model.replace(/-\d{8}$/, ''));
    }
    if (typeof m.sourceBytes === 'number' && m.sourceBytes > 0) {
      parts.push(formatBytes(m.sourceBytes));
    }
    return parts.length > 0 ? ` · ${parts.join(' · ')}` : '';
  }

  private timestamp(): { date: string; time: string } {
    const now = new Date();
    return {
      date: localDateStamp(now),
      time: now.toTimeString().slice(0, 5), // HH:MM
    };
  }
}

/**
 * Render byte count with KB / MB units.
 * Re-exported so wiki-engine.ts's legacy `formatBytes` import still resolves.
 * v1.25.1 Phase C-PR1.8 cleanup: the canonical implementation moved to
 * `src/core/format.ts`; this re-export preserves backward compatibility.
 */
export { formatBytes } from '../../core/format';
