// PR #3 split: QueryView Obsidian ItemView class extracted from query-engine.ts.
//
// This is the thin class wrapper. Most of the public surface (constructor,
// getViewType/getDisplayText/getIcon, invalidateGraph, onOpen, onClose,
// sendMessage, stopGeneration, scrollToBottom, renderMarkdownContent,
// renderHistoryMessage) lives here because it carries the view's instance
// state (streaming flags, rAF handle, graph cache, turn indicator ref, etc.).
//
// Renderer + pipeline helpers were extracted in earlier Steps to sibling
// files; QueryView delegates to them via the imports below.
//
// - renderMarkdownContent uses extractThinkingPanel + bindWikiLinkClicks
//   (renderers/thinking-extract + renderers/wiki-link-clicks)
// - buildWikiContext is decomposed into 4 pipeline phases (read-index,
//   select-seeds, load-pages, assemble-context) but `_graph` /
//   `_lastRetrieval` writes remain on the class (the cache lives here).

import { ItemView, WorkspaceLeaf, Notice, MarkdownRenderer, Component, type HoverPopover } from 'obsidian';
import type { QueryPluginHost } from './host';
import { TEXTS } from '../../texts';
import { applyComposerMode, buildComposer } from '../../wiki/query-engine/composer';
import { PROMPTS } from '../../prompts';
import { parseJsonResponse } from '../../core/json';
import { renderTemplate } from '../../core/template-renderer';
import { formatPageRefSummary } from '../../core/ppr-cascade';
import { buildTurnIndicator, observeVisibleTurn, updateActiveDot } from '../../wiki/turn-indicator';
import { TOKENS_QUERY_ANSWER, TOKENS_QUERY_SAVE_DEDUP, NOTICE_BRIEF, NOTICE_SHORT, NOTICE_NORMAL, NOTICE_ERROR, CUSTOM_QUERY_INSTRUCTIONS_MAX_CHARS, RETRIEVAL_HISTORY_ROUNDS } from '../../constants';
import { capMaxTokens } from '../../core/token-cap';
import { fitPagesToBudget, estimateTokens, estimateTokensUnbiased, resolveQueryContextBudget } from '../../core/context-budget';
import { attachSpilloverEvidenceToBudget, extractRequestedImageNumbers } from '../../core/embedded-image-evidence';
import {
  QUERY_IMAGE_IMPLICIT_BUDGET_SHARE,
  QUERY_IMAGE_LONG_EDGE_CAP,
  buildOutboundMultimodalMessages,
  collectQueryImageCandidates,
  createImageDimensionCache,
  createImageTokenCalibrator,
  createVisionCapabilityCache,
  parseImageDimensions,
  selectQueryImagesWithinBudget,
  type AttachedQueryImage,
  type QueryImageCandidate,
} from '../../core/query-images';
import { downscaleImageBytesToLongEdge, gifFirstFrameToPng, readEmbeddedImagePart } from '../../core/embedded-image-resolver';
import { isVisionInputRejected } from '../../wiki/source-image-analyzer';
import type { LLMMessage } from '../../types';
import { getSectionLabels } from '../../wiki/system-prompts';

import { extractThinkingPanel } from '../../wiki/query-engine/renderers/thinking-extract';
import { resolveModelForTask } from '../../core/model-resolver';
import { bindWikiLinkClicks } from '../../wiki/query-engine/renderers/wiki-link-clicks';
import { normalizeMathDelimiters } from '../../wiki/query-engine/math-delimiters';
import { renderHistoryMessage as buildHistoryMessage, addCopyButton, type CopyButtonText } from '../../wiki/query-engine/renderers/history-message';
import { QueryViewValueSchema } from '../../llm-sdk/output-schemas';
import {
  isNearBottom,
  scrollToBottom,
  scrollToStartOfCurrentTurn,
  scrollToTurn,
} from '../../wiki/query-engine/renderers/turn-scroll';
import { renderRetrievalLabel } from '../../wiki/query-engine/renderers/retrieval-label';
import { SuggestSaveModal } from './SuggestSaveModal-class';
import { ConfirmModal } from '../modals/ConfirmModal-class';
import { InternalView } from '../../wiki/query-engine/state';

import { hashConversation } from '../../core/conversation-hash';
import { citeAnswer, renderReferenceList, normalizeReferenceSection, REFERENCE_HEADING_RE } from '../../core/citation-format';
import { readWikiIndex, withBodies } from '../../wiki/query-engine/pipeline/read-index';
import { TermIndexCache } from '../../core/term-index-cache';
import { ExpansionTermsCache } from '../../core/query-expansion';
import { selectPprSeeds } from '../../wiki/query-engine/pipeline/select-seeds';
import { planRetrieval } from '../../wiki/query-engine/pipeline/retrieval-plan';
import { selectSeedsWithLLM } from '../../wiki/query-engine/pipeline/seed-selector';
import { loadRelevantPagesForQuery, loadRelevantPagesForQueryWithPaths } from '../../wiki/query-engine/pipeline/load-pages';
import {
  assembleWikiContext,
  emptyWikiHint,
  wikiContextErrorHint,
} from '../../wiki/query-engine/pipeline/assemble-context';
import { appendCustomQueryInstructions, logCustomInstructionsInjectionContext } from '../../wiki/query-engine/custom-instructions';
import { renderCustomInstructionsPanel, type CustomInstructionsPanelHandle } from '../../wiki/query-engine/renderers/custom-instructions-panel';
import type { RetrievalLabelData } from '../../wiki/query-engine/types';

export const VIEW_TYPE_QUERY = 'llm-wiki-query-view';

export class QueryView extends ItemView {
  plugin: QueryPluginHost;
  /** Obsidian HoverParent contract for native Page Preview on citations (#1158). */
  hoverPopover: HoverPopover | null = null;
  history: {
    messages: Array<{
      role: 'user' | 'assistant';
      content: string;
      timestamp: number;
      /** v1.24.0: retrieval metadata persisted per assistant message. */
      retrieval?: {
        arm: string;
        count: number;
        topPaths: string[];
      };
    }>;
  };
  isStreaming: boolean;
  aborted: boolean;
  accumulatedResponse: string;
  currentResponseDiv: HTMLElement | null;
  historyContainer: HTMLElement;
  inputArea: HTMLTextAreaElement;
  sendBtn: HTMLButtonElement;
  saveBtn: HTMLButtonElement | null = null;
  clearBtn: HTMLButtonElement | null = null;
  historyCountDisplay: HTMLElement;
  // v1.24.0 #251: collapsible Custom Query Instructions panel handle.
  // The panel owns its own DOM + event listeners; the handle is disposed
  // on view close to avoid leaks across open/close cycles.
  private _customInstructionsPanel: CustomInstructionsPanelHandle | null = null;
  private pendingInput: string;
  private activeRenderComponent: Component | null;
  private activeAbortController: AbortController | null = null;
  private userScrolledAway = false;
  // v1.24.0 Bug A: the per-view PPR graph cache has been removed; the graph
  // now lives in WikiEngine and is shared across all QueryView leaves.
  /** Cached section labels for Tier B extraction (settings don't change mid-query). */
  private _sectionLabels: ReturnType<typeof getSectionLabels> | null = null;
  /** Last PPR cascade result — for displaying retrieval source in the response UI. */
  private _lastRetrieval: RetrievalLabelData | null = null;

  /**
   * The terms of the last retrieval, segmented. `loadRelevantPages` takes page
   * titles and no query, so the terms the retrieval ran on ride here to let the
   * matched paragraphs reach the model's context. #855 fix 6.
   */
  private _lastRetrievalTerms: string[] = [];
  /**
   * Term tables keyed on the wiki index file. Building them per query was 4.4 s
   * against 21 ms to score from a prebuilt one on 2,864 pages — the scoring was
   * never slow, rebuilding the same table once per question was. Lives here
   * because QueryView is what reads the index on every query and can see when
   * it has not changed.
   */
  private readonly termIndexCache = new TermIndexCache();
  private readonly expansionCache = new ExpansionTermsCache();
  private readonly visionCapabilityCache = createVisionCapabilityCache();
  private readonly imageTokenCalibrator = createImageTokenCalibrator();
  private readonly imageDimensionCache = createImageDimensionCache();
  private _pendingTurnImages: AttachedQueryImage[] = [];
  private _turnIndicator: HTMLElement | null = null;
  /** Issue #850: set when the stream ran out of output budget. Rendered at the
   *  end of the answer so the user sees why it stopped, next to the thinking
   *  trace that consumed the budget. */
  private truncationHint: string | null = null;

  /** Render the token-overflow hint below the answer. The thinking trace stays
   *  above — it is the evidence of what consumed the budget. */
  private appendTruncationHint(container: HTMLElement): void {
    const hint = this.truncationHint;
    this.truncationHint = null;
    if (!hint) return;
    container.createEl('blockquote', {
      text: hint,
      cls: 'llm-wiki-query-truncation-hint',
    });
  }
  private _turnObserver: IntersectionObserver | null = null;
  /**
   * v1.23.0 P2: Persistence health fix — when the user explicitly clears
   * history, onClose must NOT clobber the cleared state by writing
   * `this.history.messages` (which is `[]`) over the just-saved empty
   * array. In practice the read-back is the same, but the fire-and-forget
   * saveSettings in onClose could race with a concurrent sendMessage
   * completion and resurrect stale messages. Tracks the last
   * user-initiated clear timestamp so onClose skips the redundant write.
   */
  private _lastClearTimestamp: number = 0;
  /**
   * v1.23.0 P2: rAF batching for streaming DOM updates — coalesce
   * multiple onChunk calls within the same animation frame into a
   * single textContent write + scroll. Without this, 100+ chunks
   * in a single rAF window trigger 100+ layout/paint cycles and the
   * browser can drop intermediate frames, making the stream look
   * "一次性" even though the data is genuinely incremental.
   */
  private _streamRafHandle: number | null = null;

  constructor(leaf: WorkspaceLeaf, plugin: QueryPluginHost) {
    super(leaf);
    this.plugin = plugin;
    this.history = {
      messages: plugin.settings.queryHistory || []
    };
    this.isStreaming = false;
    this.aborted = false;
    this.accumulatedResponse = '';
    this.currentResponseDiv = null;
    this.historyContainer = null as unknown as HTMLElement;
    this.inputArea = null as unknown as HTMLTextAreaElement;
    this.sendBtn = null as unknown as HTMLButtonElement;
    this.historyCountDisplay = null as unknown as HTMLElement;
    this.activeRenderComponent = new Component();
    this.pendingInput = '';
  }

  getViewType(): string {
    return VIEW_TYPE_QUERY;
  }

  getDisplayText(): string {
    return TEXTS[this.plugin.settings.language].queryModalTitle;
  }

  getIcon(): string {
    return 'message-circle';
  }

  /**
   * v1.24.0 Bug A: Invalidate the engine-level PPR graph cache + this view's
   * last retrieval result so the next sendMessage rebuilds against whatever
   * wiki/ state is current. Called from main.ts onIngestDoneDispatch across
   * every open QueryView. Idempotent.
   */
  public invalidateGraph(): void {
    this.plugin.wikiEngine.invalidateGraph();
    // The term index is keyed on the wiki index FILE, but the full index also
    // holds body terms and the bodies come from the graph cache. A vault write
    // that changes a body without changing `index.md` would otherwise keep
    // serving an index built from the old prose — retrieval would rank on words
    // a page no longer has. Same lifecycle as the graph: drop both.
    this.termIndexCache.invalidate();
    const self = this as unknown as InternalView;
    self._lastRetrieval = null;
    console.debug('[QueryView] engine graph + term index + last retrieval invalidated');
  }

  async onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    const texts = TEXTS[this.plugin.settings.language];

    // v1.23.0 P2: Diagnostic — log actual queryHistory state when the
    // view is (re-)opened. Helps debug "history not loading on restart"
    // by showing exactly what plugin.settings has when onOpen runs.
    // Will be removed in v1.24.0 once the regression is confirmed fixed.
    console.debug(
      '[QueryView.onOpen] settings.queryHistory.length =',
      this.plugin.settings.queryHistory?.length ?? 'undefined',
      '| this.history.messages.length =',
      this.history.messages.length,
      '| isArray =',
      Array.isArray(this.plugin.settings.queryHistory)
    );

    // v1.23.0 P2: Refresh history from the latest settings on every
    // onOpen. The constructor captures the value once at instantiation,
    // but Obsidian may restore a cached view state where the settings
    // have since been updated (e.g. by another view writing, or by
    // loadData() after a hot-reload during dev). Re-reading here ensures
    // the user always sees the most recent persisted history.
    const persisted = this.plugin.settings.queryHistory;
    if (Array.isArray(persisted) && persisted.length !== this.history.messages.length) {
      this.history.messages = persisted.slice();
      console.debug(
        '[QueryView.onOpen] re-synced this.history.messages from settings:',
        this.history.messages.length
      );
    }

    contentEl.addClass('llm-wiki-query-view');
    contentEl.addClass('llm-wiki-query-content');

    const container = contentEl.createDiv({
      cls: 'llm-wiki-query-container'
    });

    const header = container.createDiv({
      cls: 'llm-wiki-query-header'
    });
    header.setText(texts.queryModalTitle);

    const hintText = container.createDiv({
      cls: 'llm-wiki-query-hint'
    });
    hintText.setText(texts.queryModalHint);

    this.historyContainer = container.createDiv({
      cls: 'llm-wiki-query-history'
    });
    this.historyContainer.addEventListener('scroll', () => {
      if (this.isStreaming) {
        this.userScrolledAway = !isNearBottom(this.historyContainer);
      }
    });

    this.history.messages.forEach((msg, idx) => {
      const turnIdx = Math.floor(idx / 2);
      this.renderHistoryMessage(msg.role, msg.content, turnIdx);
      // v1.24.0: re-hydrate retrieval labels from persisted history.
      // Find the just-rendered message wrapper by its position.
      if (msg.role === 'assistant' && msg.retrieval) {
        const wrapper = this.historyContainer.lastElementChild as HTMLElement | null;
        if (wrapper) {
          this.addRetrievalLabel(wrapper, msg.retrieval);
        }
      }
    });

    // 自动滚动到最新的消息底部
    this.scrollToBottom();

    this.rebuildTurnIndicator();

    const inputContainer = container.createDiv({
      cls: 'llm-wiki-query-input-container'
    });

    // v1.23.0 P2: Unified Ctrl+Enter across all platforms (Mac/Win/Linux).
    // Electron's global menu intercepts Cmd+Enter on macOS before the textarea
    // keydown fires, so accepting both modifiers gave inconsistent behaviour
    // depending on which one a user happened to try. One contract, everywhere,
    // matching Obsidian's own send-message shortcut.
    const modKey = 'Ctrl';

    // The field, its send button and the history actions live in
    // `composer.ts`: they are structure, and structure inside `onOpen()` cannot
    // be asserted by a test that cannot construct this class.
    const composer = buildComposer(inputContainer, {
      placeholder: texts.queryModalPlaceholder,
      sendLabel: texts.queryModalSendButton,
      shortcutHint: `${modKey}+Enter`,
      saveLabel: texts.queryModalSaveButton,
      clearLabel: texts.queryModalClearButton,
      onActivate: () => {
        if (this.isStreaming) {
          this.stopGeneration();
        } else if (this.inputArea.value.trim()) {
          void this.sendMessage(this.inputArea.value).catch((error: unknown) => {
            this.reportQueryFailure(error);
          });
        }
      },
      onSave: () => {
        if (this.history.messages.length > 0) void this.saveToWiki();
      },
      onClear: () => {
        if (this.history.messages.length === 0) return;
        new ConfirmModal(this.app, {
          title: texts.queryModalClearButton,
          body: texts.queryClearHistoryConfirmBody,
          confirmText: texts.queryModalClearButton,
          cancelText: texts.cancelButton,
          destructive: true,
          onChoice: (confirmed) => {
            if (confirmed) void this.clearHistory();
          },
        }).open();
      },
    });
    this.inputArea = composer.inputArea;
    this.sendBtn = composer.sendBtn;
    this.saveBtn = composer.saveBtn;
    this.clearBtn = composer.clearBtn;
    this.syncHistoryActionState();

    inputContainer.addEventListener('keydown', (evt) => {
      if (evt.isComposing || evt.key === 'Process') return;
      if (evt.key === 'Escape' && this.isStreaming) {
        evt.preventDefault();
        this.stopGeneration();
      }
    });

    this.inputArea.addEventListener('keydown', (evt) => {
      if (evt.isComposing || evt.key === 'Process') return;
      if (evt.key === 'Enter' && evt.ctrlKey) {
        evt.preventDefault();
        if (this.isStreaming) {
          this.stopGeneration();
        } else if (this.inputArea.value.trim()) {
          void this.sendMessage(this.inputArea.value).catch((error: unknown) => {
            this.reportQueryFailure(error);
          });
        }
      }
    });

    // v1.24.0 UX: Sync the Send button's disabled state with the input.
    // Empty / whitespace-only input visually disables Send (the click handler
    // also early-returns, so this is defence in depth).
    const updateSendDisabledState = () => {
      if (!this.sendBtn) return;
      this.sendBtn.disabled = !this.isStreaming && this.inputArea.value.trim().length === 0;
    };
    this.inputArea.addEventListener('input', updateSendDisabledState);
    updateSendDisabledState();

    // v1.24.0 #251: Custom Query Instructions collapsible panel.
    // Lives between the button row and the history-count display so the
    // input area stays compact (panel is collapsed by default). Mounted
    // AFTER buttonRow so its DOM sits above historyCountDisplay but the
    // panel is collapsed until the user explicitly expands it.
    this._customInstructionsPanel = renderCustomInstructionsPanel(inputContainer, {
      initialValue: this.plugin.settings.customQueryInstructions ?? '',
      maxChars: CUSTOM_QUERY_INSTRUCTIONS_MAX_CHARS,
      language: this.plugin.settings.language,
      applyHandler: (value) => { void this.applyCustomInstructions(value); },
      clearHandler: () => { void this.clearCustomInstructions(); },
    });

    this.historyCountDisplay = inputContainer.createDiv({
      cls: 'llm-wiki-query-count'
    });
    const currentRounds = Math.floor(this.history.messages.length / 2);
    const maxRounds = this.plugin.settings.maxConversationHistory;
    this.historyCountDisplay.setText(
      texts.queryModalHistoryCount
        .replace('{}', currentRounds.toString())
        .replace('{}', maxRounds.toString())
    );
  }

  async onClose() {
    const { contentEl } = this;

    this.aborted = true;
    this.activeAbortController?.abort();
    this.activeAbortController = null;

    if (this.activeRenderComponent) {
      this.activeRenderComponent.unload();
      this.activeRenderComponent = null;
    }

    // v1.23.0 P2: Cancel any pending rAF that might fire after the
    // view is being torn down (would touch a detached DOM node).
    if (this._streamRafHandle !== null) {
      window.cancelAnimationFrame(this._streamRafHandle);
      this._streamRafHandle = null;
    }

    // v1.24.0 #251: dispose the Custom Query Instructions panel.
    // Removes event listeners + clears internal refs so a subsequent
    // open with a fresh panel doesn't see stale listeners.
    this._customInstructionsPanel?.dispose();
    this._customInstructionsPanel = null;
    this._turnObserver?.disconnect();
    this._turnObserver = null;

    // v1.23.0 P2: Skip persisting queryHistory on close if the user just
    // cleared it. clearHistory already awaits saveSettings; re-saving
    // here (with `this.history.messages` which is `[]`) is technically
    // a no-op BUT it can race with concurrent sendMessage completions
    // that may have pushed new messages between the clear and close.
    // Belt-and-braces: only skip if a clear happened within the last
    // 5 seconds (i.e. the user almost certainly intended the cleared state).
    if (Date.now() - this._lastClearTimestamp > 5000) {
      this.plugin.settings.queryHistory = this.history.messages;
      await this.plugin.savePersistedState();
    }

    contentEl.empty();
  }

  private evaluateAndSuggestSave(): void {
    const assistantMessages = this.history.messages.filter(m => m.role === 'assistant');
    if (assistantMessages.length < 1) return;

    // Skip if this conversation was already offered for save and hasn't changed
    const hash = this.computeConversationHash();
    if (hash === this.plugin.settings.lastOfferedQueryHash) return;

    // Always use LLM to evaluate conversation value semantically
    void this.evaluateWithLLM();
  }

  private computeConversationHash(): string {
    // A hash, not the transcript. #756: this field held the whole
    // conversation (15 KB on a real vault) and "Clear history" did not
    // empty it.
    return hashConversation(this.history.messages);
  }

  private async evaluateWithLLM(): Promise<void> {
    if (!this.plugin.llmClient) return;

    try {
      const conversationText = this.plugin.wikiEngine.formatConversation(this.history);
      const prompt = renderTemplate(PROMPTS.evaluateConversationValue, {
        conversation: conversationText.substring(0, 3000),
      });

      // v1.24.0 #208: log resolved query model for e2e verification.
      const queryModel = resolveModelForTask(this.plugin.settings, 'query');
      console.debug('[QueryView] evaluateConversationValue model:', queryModel);

      // v1.26.3 PATCH Phase B (Issue #443): typed-output path. Prefer
      // `result.output` when the client implements createMessageWithOutput
      // and the Tier 0 (json_schema) parse succeeds; fall back to
      // parseJsonResponse(text).
      let parsed: { valuable?: boolean; reason?: string } | null;
      if (this.plugin.llmClient.createMessageWithOutput) {
        const typedResult = await this.plugin.llmClient.createMessageWithOutput<{ valuable?: boolean; reason?: string }>({
          task: 'query-view-evaluate',
          model: queryModel,
          max_tokens: TOKENS_QUERY_SAVE_DEDUP,
          messages: [{ role: 'user', content: prompt }],
          response_format: { type: 'json_object', schema: QueryViewValueSchema },
          ...(this.plugin.settings.disableThinking ? { enableThinking: false } : {}),
        });
        parsed = typedResult.output && typeof typedResult.output === 'object'
          ? typedResult.output
          : await parseJsonResponse(typedResult.text);
      } else {
        const response = await this.plugin.llmClient.createMessage({
          model: queryModel,
          max_tokens: TOKENS_QUERY_SAVE_DEDUP,
          messages: [{ role: 'user', content: prompt }],
          response_format: { type: 'json_object' },
          ...(this.plugin.settings.disableThinking ? { enableThinking: false } : {}),
        });
        parsed = await parseJsonResponse(response);
      }

      if (parsed?.valuable) {
        this.plugin.settings.lastOfferedQueryHash = this.computeConversationHash();
        void this.plugin.savePersistedState();
        new SuggestSaveModal(this.app, this.plugin, this.history, parsed.reason || '').open();
      }
    } catch {
      // LLM evaluation failed, skip suggestion
    }
  }

  async sendMessage(userMessage: string) {
    if (!userMessage.trim() || this.isStreaming) return;

    const texts = TEXTS[this.plugin.settings.language];
    if (!this.plugin.llmClient) { new Notice(texts.errorNoApiKey); return; }
    if (!this.plugin.settings.llmReady) { new Notice(texts.llmNotReady, NOTICE_ERROR); return; }

    // A failed turn leaves its error bubble and Retry button in the DOM. Drop
    // them now, so a stale Retry cannot resend an old question later (#1237).
    this.clearFailedTurns();

    this.history.messages.push({
      role: 'user',
      content: userMessage,
      timestamp: Date.now()
    });
    this.syncHistoryActionState();

    const userTurnIdx = Math.floor((this.history.messages.length - 1) / 2);
    this.renderHistoryMessage('user', userMessage, userTurnIdx);
    this.scrollToBottom();

    this.limitHistory();

    // Switch button to stop mode
    this.isStreaming = true;
    this.aborted = false;
    this.userScrolledAway = false;
    this.activeAbortController?.abort();
    const abortController = new AbortController();
    this.activeAbortController = abortController;
    // Keep a draft the user edited before clicking Retry: only consume the
    // composer when it holds the question that is being sent (#1237).
    const composerDraft = this.inputArea.value;
    this.pendingInput = '';
    if (composerDraft === userMessage) this.inputArea.value = '';
    applyComposerMode(this.sendBtn, 'stop', texts.queryModalStopButton, 'Ctrl+Enter');

    // ChatGPT-style flat layout: full-width message div
    const assistantTurnIdx = Math.floor((this.history.messages.length - 1) / 2);
    const messageDiv = this.historyContainer.createDiv({
      cls: 'llm-wiki-query-message-wrapper llm-wiki-query-message-assistant llm-wiki-query-response-live',
      attr: { 'data-turn': String(assistantTurnIdx) }
    });

    messageDiv.createDiv({
      cls: 'llm-wiki-query-message-label',
      text: '🤖 Wiki'
    });

    const contentDiv = messageDiv.createDiv({
      cls: 'llm-wiki-query-message-body markdown-reading-view'
    });

    // v1.23.0 P2: Streaming-aware rendering — during accumulation, append
    // raw text to a plain-text element; only run the full MarkdownRenderer
    // pass when the stream completes. This avoids 70+ empty()+render cycles
    // per query (which caused "一次性输出" appearance despite real streaming).
    const streamTextDiv = messageDiv.createDiv({
      cls: 'llm-wiki-query-stream-text',
    });

    const statusIndicator = messageDiv.createDiv({
      cls: 'llm-wiki-query-status',
      text: texts.queryPhaseSearching
    });

    this.accumulatedResponse = '';

    // Track found pages info to merge into generating phase
    let foundPagesInfo = '';
    const foundPrefix = texts.queryPhaseFoundPages.split('{count}')[0];

    // Issue #914: the answer phase used to open its `try` BELOW the context
    // build. `buildWikiContext` has its own `catch` and returns a hint string,
    // so it does not reject — the boundary here is defence in depth for that
    // call, and the reachable hazard is the DOM setup ABOVE it, which is
    // handled by `reportQueryFailure` at both call sites. The timer is declared
    // here so the catch below can stop it even when the failure happened
    // before the timer started.
    let timerInterval: number | null = null;
    const cleanupTimer = () => {
      if (timerInterval !== null) {
        window.clearInterval(timerInterval);
        timerInterval = null;
      }
      statusIndicator.remove();
    };

    try {
      // Phase 1 & 2: Build wiki context (search → found → context ready)
      const wikiContext = await this.buildWikiContext(userMessage, (phase: string) => {
        if (phase.startsWith(foundPrefix)) {
          foundPagesInfo = phase;
        }
        statusIndicator.setText(phase);
      }, abortController.signal);

      if (this.aborted || abortController.signal.aborted) {
        this.handleAbortedTurn(userMessage, messageDiv, contentDiv, streamTextDiv, cleanupTimer, texts as unknown as Record<string, string>);
        return;
      }

      // Phase 3: Generate response with elapsed timer
      const conversationMessages = this.history.messages.map(msg => ({
        role: msg.role,
        content: msg.content
      }));

      const startTime = Date.now();
      let statusTemplate = foundPagesInfo
        ? `${foundPagesInfo}, ${texts.queryPhaseGenerating}`
        : texts.queryPhaseGenerating;
      timerInterval = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - startTime) / 1000);
        statusIndicator.setText(statusTemplate.replace('{time}', elapsed.toString()));
      }, 1000);

      if (this.plugin.llmClient?.createMessageStream) {
        let fullResponse = '';
        // v1.24.0 #208: log resolved query model for e2e verification.
        const queryModel = resolveModelForTask(this.plugin.settings, 'query');
        const attachedImages = this._pendingTurnImages ?? [];
        this._pendingTurnImages = [];
        console.debug('[QueryView] streaming chat model:', queryModel);
        logCustomInstructionsInjectionContext('streaming', userMessage, this.plugin.settings.customQueryInstructions);
        const streamSystem = appendCustomQueryInstructions(wikiContext, this.plugin.settings.customQueryInstructions);
        const estimatedTextTokens = estimateTokensUnbiased(streamSystem)
          + conversationMessages.reduce((sum, m) => sum + estimateTokensUnbiased(typeof m.content === 'string' ? m.content : ''), 0);
        const estimatedImageTokens = attachedImages.reduce((sum, img) => sum + img.estimatedTokens, 0);
        const uncalibratedImageTokens = attachedImages.reduce((sum, img) => sum + (img.uncalibratedTokens ?? img.estimatedTokens), 0);
        const provider = this.plugin.settings.provider;
        const streamParams = {
          model: queryModel,
          abortSignal: abortController.signal,
          task: 'query-wiki' as const,
          max_tokens: capMaxTokens(TOKENS_QUERY_ANSWER, this.plugin.settings),
          onFinish: (meta: { finishReason: string; usage?: { inputTokens?: number } }) => {
            this.handleStreamFinishMeta(meta, {
              provider,
              queryModel,
              attachedImages,
              estimatedTextTokens,
              estimatedImageTokens,
              uncalibratedImageTokens,
              texts,
            });
          },
          system: streamSystem,
          // No system-prompt cache: `wikiContext` embeds pages retrieved for
          // this question, so the prompt differs on every turn. A cache
          // breakpoint here would only pay the 1.25x write cost (#1236).
          onChunk: (chunk: string) => {
            if (this.aborted) return;
            this.accumulatedResponse += chunk;
            this.scheduleStreamRender(streamTextDiv);
          },
          ...(this.plugin.settings.disableThinking ? { enableThinking: false } : {}),
          ...(this.plugin.settings.chatTemperature !== undefined ? { temperature: this.plugin.settings.chatTemperature } : {}),
        };
        try {
          fullResponse = await this.streamTurnWithVisionFallback(
            streamParams,
            conversationMessages,
            attachedImages,
          );
          cleanupTimer();
        } catch (streamErr) {
          if (this.aborted || abortController.signal.aborted) {
            this.handleAbortedTurn(userMessage, messageDiv, contentDiv, streamTextDiv, cleanupTimer, texts as unknown as Record<string, string>);
            return;
          }
          console.warn('Streaming query failed, falling back to non-streaming:', streamErr);
          statusTemplate = foundPagesInfo
            ? `${foundPagesInfo}, ${texts.queryPhaseNonStreaming}`
            : texts.queryPhaseNonStreaming;
          // Fallback: try non-streaming if streaming fails
          if (this.plugin.llmClient?.createMessage) {
            // v1.24.0 #208: log resolved query model for e2e verification.
            const queryModel = resolveModelForTask(this.plugin.settings, 'query');
            console.debug('[QueryView] non-stream-fallback chat model:', queryModel);
            logCustomInstructionsInjectionContext('non-stream-fallback', userMessage, this.plugin.settings.customQueryInstructions);
            try {
              const fallbackMaxTokens = capMaxTokens(TOKENS_QUERY_ANSWER, this.plugin.settings);
              // This path sends text only, so the label must not claim images (#1237).
              if (this._lastRetrieval) {
                this._lastRetrieval = { ...this._lastRetrieval, attachedImages: 0 };
              }
              fullResponse = await this.plugin.llmClient.createMessage({
                model: queryModel,
                abortSignal: abortController.signal,
                max_tokens: fallbackMaxTokens,
                onFinish: (meta) => {
                  this.handleNonStreamFinishMeta(meta, fallbackMaxTokens, 'non-stream-fallback', texts);
                },
                system: appendCustomQueryInstructions(wikiContext, this.plugin.settings.customQueryInstructions),
                messages: conversationMessages,
                ...(this.plugin.settings.disableThinking ? { enableThinking: false } : {}),
                ...(this.plugin.settings.chatTemperature !== undefined ? { temperature: this.plugin.settings.chatTemperature } : {}),
              });
              if (this.aborted || abortController.signal.aborted) {
                this.handleAbortedTurn(userMessage, messageDiv, contentDiv, streamTextDiv, cleanupTimer, texts as unknown as Record<string, string>);
                return;
              }
            } catch (fallbackErr) {
              if (this.aborted || abortController.signal.aborted) {
                this.handleAbortedTurn(userMessage, messageDiv, contentDiv, streamTextDiv, cleanupTimer, texts as unknown as Record<string, string>);
                return;
              }
              console.error('Non-streaming fallback also failed:', fallbackErr);
              this.renderQueryError(contentDiv, streamTextDiv, userMessage, messageDiv, fallbackErr, texts.queryModalErrorPrefix);
              cleanupTimer();
              this.finishGeneration(texts as unknown as Record<string, string>);
              return;
            }
          } else {
            this.renderQueryError(contentDiv, streamTextDiv, userMessage, messageDiv, streamErr, texts.queryModalErrorPrefix);
            cleanupTimer();
            this.finishGeneration(texts as unknown as Record<string, string>);
            return;
          }
          cleanupTimer();
        }

        if (this._streamRafHandle !== null) {
          window.cancelAnimationFrame(this._streamRafHandle);
          this._streamRafHandle = null;
        }
        if (this.aborted || abortController.signal.aborted) {
          this.handleAbortedTurn(userMessage, messageDiv, contentDiv, streamTextDiv, cleanupTimer, texts as unknown as Record<string, string>);
          return;
        }
        if (fullResponse !== undefined && fullResponse !== null) {
          streamTextDiv.remove();
          this.renderMarkdownContent(fullResponse, contentDiv);
          this.appendTruncationHint(contentDiv);
          if (!this.userScrolledAway) this.scrollToBottom();
        }
        this.persistAssistantTurn(fullResponse, 'stream');
      } else {
        statusTemplate = foundPagesInfo
          ? `${foundPagesInfo}, ${texts.queryPhaseNonStreaming}`
          : texts.queryPhaseNonStreaming;
        logCustomInstructionsInjectionContext('non-stream-main', userMessage, this.plugin.settings.customQueryInstructions);
        // v1.24.0 #208: log resolved query model for e2e verification.
        const queryModel = resolveModelForTask(this.plugin.settings, 'query');
        console.debug('[QueryView] non-stream-main chat model:', queryModel);
        const mainMaxTokens = capMaxTokens(TOKENS_QUERY_ANSWER, this.plugin.settings);
        // The non-streaming path sends no images (#1237).
        if (this._lastRetrieval) {
          this._lastRetrieval = { ...this._lastRetrieval, attachedImages: 0 };
        }
        const response = await this.plugin.llmClient.createMessage({
          model: queryModel,
          abortSignal: abortController.signal,
          max_tokens: mainMaxTokens,
          onFinish: (meta) => {
            this.handleNonStreamFinishMeta(meta, mainMaxTokens, 'non-stream-main', texts);
          },
          system: appendCustomQueryInstructions(wikiContext, this.plugin.settings.customQueryInstructions),
          messages: conversationMessages,
          ...(this.plugin.settings.disableThinking ? { enableThinking: false } : {}),
          ...(this.plugin.settings.chatTemperature !== undefined ? { temperature: this.plugin.settings.chatTemperature } : {}),
        });

        if (this.aborted || abortController.signal.aborted) {
          this.handleAbortedTurn(userMessage, messageDiv, contentDiv, streamTextDiv, cleanupTimer, texts as unknown as Record<string, string>);
          return;
        }

        this.persistAssistantTurn(response, 'non-stream');
        this.renderMarkdownContent(response, contentDiv);
        if (!this.userScrolledAway) this.scrollToBottom();
        cleanupTimer();
      }

    } catch (error) {
      if (this.aborted || abortController.signal.aborted) {
        this.handleAbortedTurn(userMessage, messageDiv, contentDiv, streamTextDiv, cleanupTimer, texts as unknown as Record<string, string>);
        return;
      }
      console.error('Query failed:', error);
      this.renderQueryError(contentDiv, streamTextDiv, userMessage, messageDiv, error, texts.queryModalErrorPrefix);
      cleanupTimer();
    }

    // Add copy button to live response
    const lastMsg = this.history.messages[this.history.messages.length - 1];
    if (lastMsg && lastMsg.role === 'assistant' && messageDiv) {
      contentDiv.setAttribute('data-raw-content', lastMsg.content);
      this.addCopyButton(messageDiv, contentDiv);
      this.addRetrievalLabel(messageDiv);
      messageDiv.removeClass('llm-wiki-query-response-live');
    }

    this.finishGeneration(texts as unknown as Record<string, string>);
  }

  /**
   * Issue #914: the last-resort handler for a failure raised BEFORE
   * `sendMessage` opens its error boundary — the DOM setup at the top of the
   * method. Nothing can be rendered into the answer body at that point, so the
   * failure is reported as a Notice instead of becoming an unhandled
   * rejection, which the user reads as "nothing happened".
   *
   * **Releasing the pane is the part that matters.** `sendMessage` sets
   * `isStreaming = true` before that DOM setup and early-returns while it is
   * true, so a throw in the setup left the view refusing every later query
   * until it was reopened. `finishGeneration` is the one path that restores
   * the button and the input state, so it runs here too. `isStreaming` is
   * cleared first and unconditionally, because it is the invariant; the rest
   * of `finishGeneration` is cosmetic and is allowed to fail.
   */
  private reportQueryFailure(error: unknown): void {
    console.error('QueryView.sendMessage failed outside its error boundary:', error);
    const texts = TEXTS[this.plugin.settings.language] ?? TEXTS.en;
    const message = error instanceof Error ? error.message : String(error);
    new Notice(texts.queryModalErrorPrefix + message, NOTICE_ERROR);
    this.isStreaming = false;
    try {
      this.finishGeneration(texts as unknown as Record<string, string>);
    } catch (restoreError) {
      console.error('QueryView could not restore the pane after a failed send:', restoreError);
    }
  }

  stopGeneration() {
    this.aborted = true;
    this.activeAbortController?.abort();
    this.activeAbortController = null;
    this.pendingInput = this.inputArea.value;
    // v1.23.0 P2: Cancel any pending rAF so the aborted state is
    // reflected immediately rather than after the next paint frame.
    if (this._streamRafHandle !== null) {
      window.cancelAnimationFrame(this._streamRafHandle);
      this._streamRafHandle = null;
    }
  }

  /** Append and crash-save a completed assistant turn. */
  private persistAssistantTurn(content: string, mode: 'stream' | 'non-stream'): void {
    this.history.messages.push({
      role: 'assistant',
      content,
      timestamp: Date.now(),
      retrieval: this._lastRetrieval ?? undefined,
    });
    this.plugin.settings.queryHistory = this.history.messages;
    this.syncHistoryActionState();
    void this.plugin.savePersistedState();
    console.debug(
      `[QueryView.sendMessage:${mode}] persisted queryHistory, length =`,
      this.plugin.settings.queryHistory.length,
    );
  }

  /** Render an inline error message, Retry action, and clean up the failed turn (#1158/#1232). */
  private renderQueryError(
    contentDiv: HTMLElement,
    streamTextDiv: HTMLElement,
    userMessage: string,
    messageDiv: HTMLElement,
    err: unknown,
    errorPrefix: string,
  ): void {
    streamTextDiv.remove();
    const errMsg = err instanceof Error ? err.message : String(err);
    const texts = TEXTS[this.plugin.settings.language];
    contentDiv.createEl('p', {
      text: errorPrefix + errMsg,
      cls: 'llm-wiki-query-error',
    });
    const retryBtn = contentDiv.createEl('button', {
      text: texts.queryRetryBtn,
      cls: 'llm-wiki-query-retry-btn clickable-icon',
      attr: { type: 'button', 'aria-label': texts.queryRetryBtn },
    });
    retryBtn.addEventListener('click', () => {
      if (this.isStreaming) return;
      void this.sendMessage(userMessage).catch((error: unknown) => {
        this.reportQueryFailure(error);
      });
    });
    this.handleFailedTurn(userMessage, messageDiv);
  }

  /**
   * Unified cleanup when a turn is aborted via Stop or onClose() (#1158).
   * Preserves valid role alternation: finalizes partial streamed text as an
   * assistant turn when non-empty, or pops the orphaned user turn otherwise.
   */
  private handleAbortedTurn(
    userMessage: string,
    messageDiv: HTMLElement,
    contentDiv: HTMLElement,
    streamTextDiv: HTMLElement,
    cleanupTimer: () => void,
    texts: Record<string, string>,
  ): void {
    cleanupTimer();
    streamTextDiv.remove();
    messageDiv.removeClass('llm-wiki-query-response-live');
    if (this.accumulatedResponse.trim().length > 0) {
      this.renderMarkdownContent(this.accumulatedResponse, contentDiv);
      this.persistAssistantTurn(this.accumulatedResponse, 'stream');
      contentDiv.setAttribute('data-raw-content', this.accumulatedResponse);
      this.addCopyButton(messageDiv, contentDiv);
      this.addRetrievalLabel(messageDiv);
    } else {
      this.handleFailedTurn(userMessage, messageDiv);
    }
    this.finishGeneration(texts);
  }

  /**
   * Clean up a failed or empty-aborted turn so retrying does not send
   * consecutive user messages (which breaks strict user/assistant alternation
   * on Anthropic/Bedrock), does not leave duplicate `data-turn` attributes on
   * retry, and restores the user's typed question if the composer is empty (#1158).
   */
  private handleFailedTurn(userMessage: string, messageDiv?: HTMLElement): void {
    const last = this.history.messages[this.history.messages.length - 1];
    if (last && last.role === 'user' && last.content === userMessage) {
      this.history.messages.pop();
    }
    if (!this.pendingInput && this.inputArea.value.trim().length === 0) {
      this.pendingInput = userMessage;
    }
    if (messageDiv) {
      messageDiv.removeClass('llm-wiki-query-response-live');
      messageDiv.removeAttribute('data-turn');
      messageDiv.addClass('llm-wiki-query-failed-turn');
      const prev = messageDiv.previousElementSibling;
      if (prev?.classList.contains('llm-wiki-query-message-user')) {
        prev.removeAttribute('data-turn');
        prev.classList.add('llm-wiki-query-failed-turn');
      }
    }
  }

  /** Remove failed turn bubbles and their Retry buttons before a new send. */
  private clearFailedTurns(): void {
    this.historyContainer.querySelectorAll('.llm-wiki-query-failed-turn')
      .forEach(el => el.remove());
  }

  private finishGeneration(texts: Record<string, string>) {
    this.isStreaming = false;
    this.activeAbortController = null;
    this.currentResponseDiv = null;
    applyComposerMode(this.sendBtn, 'send', texts.queryModalSendButton, 'Ctrl+Enter');

    // Restore pending input if user stopped generation or a turn failed
    if (this.pendingInput) {
      this.inputArea.value = this.pendingInput;
      this.pendingInput = '';
    }
    // After generation: input area may be empty (consumed by send) OR have
    // pending input restored. Re-sync the disabled state in both cases.
    this.sendBtn.disabled = this.inputArea.value.trim().length === 0;
    this.syncHistoryActionState();

    const currentRounds = Math.floor(this.history.messages.length / 2);
    const maxRounds = this.plugin.settings.maxConversationHistory;
    this.historyCountDisplay.setText(
      texts.queryModalHistoryCount
        .replace('{}', currentRounds.toString())
        .replace('{}', maxRounds.toString())
    );

    // v1.23.2 (#221 Variant 2) / #1158: scroll to start of the answer unless
    // the user manually scrolled away to read earlier content.
    if (!this.userScrolledAway) {
      this.scrollToStartOfCurrentTurn();
    }
    this.userScrolledAway = false;

    this.rebuildTurnIndicator();
  }

  private scrollToStartOfCurrentTurn(): void {
    scrollToStartOfCurrentTurn(this.historyContainer, this.history.messages.length);
  }

  renderMarkdownContent(content: string, container: HTMLElement) {
    container.empty();

    // v1.20.0: extract thinking blocks BEFORE rendering so the visible
    // markdown goes to MarkdownRenderer and the reasoning goes into a
    // collapsible <details> panel above it (default collapsed, ChatGPT-style).
    // Fast guard: skip regex during streaming (onChunk only receives text deltas,
    // never think tags). Only run the full extraction when delimiters are present.
    //
    // PR #3 split: delegated to renderers/thinking-extract.ts. The wiki-link
    // normalization reuses the real `wikiFolder` so user configs with non-default
    // folders get the correct [[{folder}/path|display]] prefix substitution.
    // v1.25.2 PATCH: pass `container` to `extractThinkingPanel` so the
    // <details> collapsible panel is built against the parent's createEl
    // rather than `HTMLDocument.createEl`, which would auto-attach to
    // document.body and trip the runtime "Only one element on document
    // allowed" check the moment we tried to nest `details.createEl('summary')`.
    const { thinkingEl, normalized: normalizedContent } = extractThinkingPanel(
      content,
      this.plugin.settings.language,
      this.plugin.settings.wikiFolder,
      container,
    );

    // If reasoning is present, render the collapsible panel first so it
    // appears above the visible answer.
    if (thinkingEl) container.appendChild(thinkingEl);

    // Reuse one view-lifetime Component across rendered turns so rendering
    // turn N does not unload interactive Markdown child components on turns
    // 1..N-1. Unloaded on clearHistory(), limitHistory(), and onClose() (#1158).
    if (!this.activeRenderComponent) {
      this.activeRenderComponent = new Component();
      this.activeRenderComponent.load();
    }

    const sourcePath = this.plugin.settings.wikiFolder;

    // #756 follow-up: the answer carries two kinds of reference — the marks
    // at the end of each paragraph and the bibliography at the bottom — and
    // both were wiki-links. The inline marks are metadata about the
    // sentence; the bibliography is the list. `citeAnswer` replaces each
    // `[[link]]` with its number in order of first appearance and collects
    // the bibliography, which is appended after the body.
    const metadataCache = this.app?.metadataCache;
    const cited = citeAnswer(
      normalizedContent,
      metadataCache && typeof metadataCache.getFirstLinkpathDest === 'function'
        ? { resolveTarget: (path: string) => metadataCache.getFirstLinkpathDest(path, sourcePath) !== null }
        : undefined,
    );
    // The LLM often writes its own "参考文献" / "References" section. Adding a
    // second one duplicates it (#756 follow-up). Only append when the answer
    // does not already carry one.
    // The model writes the heading in whatever form it likes: `## 参考文献`,
    // `参考文献`, `**参考文献**`, `## References`, `References`, with or
    // without a trailing colon. Missing any of these duplicates the list.
    const hasOwnReferences = REFERENCE_HEADING_RE.test(cited.text);
    // When the model writes its own reference list as `1. [N] — description`
    // there are no wiki-links to capture, so `cited.references` is empty and
    // the list carries numbers but no page names. Normalizing the section
    // strips the ordered-list marker; the page name comes from the reference
    // map when we have one and stays absent when we do not.
    const refHeading = (TEXTS[this.plugin.settings.language] ?? TEXTS.en).queryReferencesHeading ?? 'References';
    const toRender = cited.references.length > 0 && !hasOwnReferences
      ? `${cited.text}\n\n---\n\n## ${refHeading}\n\n${renderReferenceList(cited.references)}`
      : normalizeReferenceSection(cited.text, cited.references);

    // #915: the model emits `\( … \)`, which this renderer shows as literal
    // text. Convert to the delimiters it does render, before the markdown pass
    // eats the underscores inside the span.
    const rendered = normalizeMathDelimiters(toRender);
    const linkOpts = { hoverParent: this, hoverSource: VIEW_TYPE_QUERY };

    void Promise.resolve(
      MarkdownRenderer.render(
        this.app,
        rendered,
        container,
        sourcePath,
        this.activeRenderComponent,
      ),
    ).then(() => {
      bindWikiLinkClicks(container, this.app, sourcePath, linkOpts);
    }).catch((err: unknown) => {
      console.error('[QueryView] MarkdownRenderer.render failed:', err);
    });

    // Bind synchronously as well for synchronous DOM renders; `dataset.llmWikiBound`
    // prevents double-binding once the async promise settles (#1158).
    bindWikiLinkClicks(container, this.app, sourcePath, linkOpts);
  }

  scrollToBottom() {
    scrollToBottom(this.historyContainer);
  }

  /**
   * v1.23.2 (#221 Variant 2): rebuild the right-edge turn indicator
   * whenever the conversation changes. Clicking a dot scrolls that
   * turn to the top of the history container.
   *
   * v1.25.11 PATCH follow-up v4: the indicator is a translated dot
   * stack. The whole stack slides vertically so the dot representing
   * the currently-visible turn sits at the indicator's centre. As
   * the user scrolls the history container the IntersectionObserver
   * callback fires `updateActiveDot`, which both swaps the active
   * class and updates the stack translation.
   */
  private rebuildTurnIndicator(): void {
    if (this._turnObserver) {
      this._turnObserver.disconnect();
      this._turnObserver = null;
    }

    const turnCount = Math.floor(this.history.messages.length / 2);
    if (turnCount === 0) {
      if (this._turnIndicator) {
        this._turnIndicator.remove();
        this._turnIndicator = null;
      }
      return;
    }

    const turnLabels: string[] = [];
    for (let i = 0; i < this.history.messages.length; i += 2) {
      const userMsg = this.history.messages[i];
      turnLabels.push(userMsg?.role === 'user' ? userMsg.content.slice(0, 120) : '');
    }

    this._turnIndicator = buildTurnIndicator(
      this.historyContainer,
      turnCount - 1,
      turnLabels,
      (idx) => this.scrollToTurn(idx)
    );

    this._turnObserver = observeVisibleTurn(
      this.historyContainer,
      this._turnIndicator,
      (activeIdx) => {
        if (activeIdx === null) return;
        if (!this._turnIndicator) return;
        updateActiveDot(this._turnIndicator, activeIdx);
      },
    );
  }

  private scrollToTurn(idx: number): void {
    scrollToTurn(this.historyContainer, idx);
  }

  /**
   * v1.23.0 P2: rAF-coalesced streaming render. Each onChunk call
   * appends to accumulatedResponse and schedules a single
   * requestAnimationFrame callback. If more chunks arrive before the
   * rAF fires, they share the same DOM write — guaranteeing one paint
   * per frame instead of one per chunk. This is the canonical fix
   * for "streamed data appears to render in one go" when the producer
   * (AI-SDK's textStream) yields faster than the browser can paint.
   */
  private scheduleStreamRender(streamTextDiv: HTMLElement): void {
    if (this._streamRafHandle !== null) return; // already scheduled
    this._streamRafHandle = window.requestAnimationFrame(() => {
      this._streamRafHandle = null;
      if (this.aborted) return;
      streamTextDiv.textContent = this.accumulatedResponse;
      if (!this.userScrolledAway) this.scrollToBottom();
    });
  }

  renderHistoryMessage(role: 'user' | 'assistant', content: string, turnIdx?: number) {
    // Preserve the original conditional data-turn behavior: when turnIdx is
    // explicitly provided, set the attribute; otherwise leave it unset.
    const messageDiv = buildHistoryMessage(
      this.historyContainer,
      role,
      content,
      // forwarding via undefined propagates the same omit behavior to the
      // extracted renderer.
      turnIdx,
    );
    if (role === 'assistant') {
      const bodyDiv = messageDiv.querySelector('.llm-wiki-query-message-body') as HTMLElement;
      if (bodyDiv) {
        bodyDiv.setAttribute('data-raw-content', content);
        this.renderMarkdownContent(content, bodyDiv);
        addCopyButton(messageDiv, bodyDiv, this.copyButtonText());
      }
    }
  }

  /**
   * The copy button's labels in the interface language (#1066).
   *
   * Read here rather than in the renderer so the renderer stays free of settings,
   * and read at call time so a language change reaches the next message without
   * reopening the view.
   */
  private copyButtonText(): CopyButtonText {
    const t = TEXTS[this.plugin.settings.language];
    return {
      copy: t.copyButtonCopy,
      copied: t.copyButtonCopied,
      failed: t.copyButtonFailed,
    };
  }

  private addCopyButton(messageWrapper: HTMLElement, bodyDiv: HTMLElement) {
    addCopyButton(messageWrapper, bodyDiv, this.copyButtonText());
  }

  /**
   * Add a persistent retrieval-arm label below the message body.
   * Surfaces the PPR cascade arm choice so users (and devs reading the
   * rendered chat) can see which retrieval method was used.
   * Skipped silently if no retrieval metadata was captured.
   */
  private addRetrievalLabel(
    messageWrapper: HTMLElement,
    retrieval: RetrievalLabelData | null = this._lastRetrieval,
  ): void {
    if (!retrieval) return;
    renderRetrievalLabel(messageWrapper, retrieval, this.plugin.settings.wikiFolder);
    bindWikiLinkClicks(messageWrapper, this.app, this.plugin.settings.wikiFolder, {
      hoverParent: this,
      hoverSource: VIEW_TYPE_QUERY,
    });
  }

  limitHistory() {
    const max = this.plugin.settings.maxConversationHistory;
    const totalMessages = this.history.messages.length;

    if (totalMessages > max * 2) {
      const keepCount = max * 2;
      this.history.messages = this.history.messages.slice(-keepCount);

      const texts = TEXTS[this.plugin.settings.language];
      new Notice(
        texts.historyTruncated.replace('{max}', String(max)),
        3000
      );

      if (this.activeRenderComponent) {
        this.activeRenderComponent.unload();
        this.activeRenderComponent = null;
      }
      this.historyContainer.empty();
      this.history.messages.forEach((msg, idx) => {
        const turnIdx = Math.floor(idx / 2);
        this.renderHistoryMessage(msg.role, msg.content, turnIdx);
        if (msg.role === 'assistant' && msg.retrieval) {
          const wrapper = this.historyContainer.lastElementChild as HTMLElement | null;
          if (wrapper) this.addRetrievalLabel(wrapper, msg.retrieval);
        }
      });
      this.rebuildTurnIndicator();
    }
  }

  async saveToWiki() {
    if (this.history.messages.length === 0) return;

    const texts = TEXTS[this.plugin.settings.language];
    if (!this.plugin.llmClient) {
      new Notice(texts.errorNoApiKey);
      return;
    }
    const progressNotice = new Notice(texts.savingToWiki, 0);

    // Wire progress callback to update the sticky notice
    const origProgress = this.plugin.wikiEngine.getProgressCallback();
    this.plugin.wikiEngine.setProgressCallback((msg: string) => {
      progressNotice.setMessage(msg);
    });

    try {
      const report = await this.plugin.wikiEngine.ingestConversation(this.history);
      this.plugin.settings.lastOfferedQueryHash = this.computeConversationHash();
      void this.plugin.savePersistedState();
      const summary = texts.saveSummary
        .replace('{entities}', String(report.entitiesCreated))
        .replace('{concepts}', String(report.conceptsCreated))
        .replace('{pages}', String(report.createdPages.length));
      // Issue #398: surface `report.errorMessage` so a silent-success outcome
      // (e.g. dedupCheck returned 'fully_redundant' — see conversation-ingest.ts:78-93)
      // does not lie to the user with an unconditional "saved" notice. The
      // i18n key carries the user's language; the underlying reason string
      // is the LLM's own verdict (kept verbatim) so DevTools inspection lines
      // up with the notice.
      const noticeTail = report.errorMessage
        ? `\n${texts.querySaveAlreadyExists}\n${report.errorMessage}`
        : '';
      new Notice(`${texts.saveToWikiSuccess}\n${summary}${noticeTail}`, NOTICE_NORMAL);
    } catch (error) {
      console.error('Save failed:', error);
      const errorMsg = error instanceof Error ? error.message : String(error);
      const texts = TEXTS[this.plugin.settings.language];
      new Notice(texts.queryModalErrorPrefix + errorMsg, NOTICE_ERROR);
    } finally {
      progressNotice.hide();
      this.plugin.wikiEngine.setProgressCallback(origProgress);
    }
  }

  private syncHistoryActionState(): void {
    const empty = this.history.messages.length === 0;
    if (this.saveBtn) this.saveBtn.disabled = empty;
    if (this.clearBtn) this.clearBtn.disabled = empty;
  }

  async clearHistory() {
    const beforeLen = this.history.messages.length;
    this.history.messages = [];
    this.syncHistoryActionState();
    if (this.activeRenderComponent) {
      this.activeRenderComponent.unload();
      this.activeRenderComponent = null;
    }
    this.historyContainer.empty();

    this.plugin.settings.queryHistory = [];
    // #756: the conversation also lives in `lastOfferedQueryHash`.
    // Clearing the view and leaving the record on disk is the bug the issue
    // describes: the button said "forget" and did "hide".
    this.plugin.settings.lastOfferedQueryHash = '';
    // v1.23.0 P2: Await the save so the empty state is guaranteed to hit
    // disk before this method returns. The previous `void this.plugin.saveSettings()`
    // was fire-and-forget — if the user closed Obsidian immediately after
    // clicking Clear, the write could be lost. Awaiting closes that window.
    await this.plugin.savePersistedState();
    this._lastClearTimestamp = Date.now();

    // v1.23.0 P2: Diagnostic — log the clear so user can verify in
    // DevTools that the empty array reached disk.
    console.debug(
      '[QueryView.clearHistory] cleared',
      beforeLen,
      'messages; settings.queryHistory after save =',
      JSON.stringify(this.plugin.settings.queryHistory)
    );

    const texts = TEXTS[this.plugin.settings.language];
    new Notice(texts.historyCleared, NOTICE_BRIEF);

    const maxRounds = this.plugin.settings.maxConversationHistory;
    this.historyCountDisplay.setText(
      texts.queryModalHistoryCount
        .replace('{}', '0')
        .replace('{}', maxRounds.toString())
    );
  }

  // v1.24.0 #251: persist user-supplied custom instructions and notify.
  // The cap is applied here too (defense in depth — the panel also caps
  // at the input layer).
  async applyCustomInstructions(value: string): Promise<void> {
    const capped = value.length > CUSTOM_QUERY_INSTRUCTIONS_MAX_CHARS
      ? value.slice(0, CUSTOM_QUERY_INSTRUCTIONS_MAX_CHARS)
      : value;
    this.plugin.settings.customQueryInstructions = capped;
    await this.plugin.savePersistedState();
    console.debug(
      `[QueryView.applyCustomInstructions] saved length=${capped.length} chars`,
    );
    const texts = TEXTS[this.plugin.settings.language];
    new Notice(texts.instructionsApplied, NOTICE_SHORT);
  }

  // v1.24.0 #251: clear user-supplied custom instructions and notify.
  async clearCustomInstructions(): Promise<void> {
    this.plugin.settings.customQueryInstructions = '';
    await this.plugin.savePersistedState();
    console.debug('[QueryView.clearCustomInstructions] cleared');
    const texts = TEXTS[this.plugin.settings.language];
    new Notice(texts.instructionsCleared, NOTICE_SHORT);
  }

  /**
   * Build the wiki context system prompt sent to the query LLM.
   *
   * PR #3 split: this used to be a 165-LOC method with 4 inline phases.
   * Now delegates to the pure pipeline modules:
   *   1. readWikiIndex (Phase 1)
   *   2. selectPprSeeds (Phase 2 — PPR + optional LLM augmentation)
   *   3. loadRelevantPagesForQuery (Phase 3 — Tier B summaries)
   *   4. assembleWikiContext (Phase 4 — system prompt assembly)
   *
   * v1.24.0 Bug A: the PPR graph cache moved to WikiEngine; only
   * `_lastRetrieval` writes remain on the class.
   */
  async buildWikiContext(
    userMessage: string,
    onProgress?: (phase: string) => void,
    abortSignal?: AbortSignal,
  ): Promise<string> {
    if (abortSignal?.aborted) {
      throw new DOMException('Query cancelled by user', 'AbortError');
    }
    this._pendingTurnImages = [];
    console.debug('=== buildWikiContext started ===');
    console.debug('User question:', userMessage);

    const texts = TEXTS[this.plugin.settings.language];
    const wikiFolder = this.plugin.settings.wikiFolder;
    const reader = this.plugin.wikiEngine;

    try {
      // Phase 1: Read the wiki index
      const indexResult = await readWikiIndex(wikiFolder, reader);
      console.debug('[Step 1] Index content:', indexResult.indexContent ? 'loaded' : 'not found');

      if (!indexResult.indexContent) {
        console.debug('[Step 1] Wiki is empty, returning hint');
        return emptyWikiHint(this.plugin.settings.wikiLanguage);
      }

      // v1.24.0 Bug A: warmup the engine-level graph BEFORE the PPR cascade
      // so the first query already has full graph state. The cache is shared
      // across QueryView leaves and invalidated on vault writes.
      const graph = await this.plugin.wikiEngine.getOrBuildGraph(indexResult.allPaths);

      // B-1 second half: the answer path's lexical channel reads
      // `PageRef.text`, and the prose lives in the graph cache — the index has a
      // summary line and no body. Enrich for the retrieval call ONLY: the
      // page-summary hint below wants one line per page and must not receive
      // full bodies.
      const retrievalRefs = withBodies(
        indexResult.pageRefs,
        this.plugin.wikiEngine.getPageBodies(),
      );

      // Phase 2: PPR cascade + optional LLM seed augmentation.
      // delegate returns { matches, armLabel, llmAugmented }
      //
      // `termIndex` carries a cache keyed on the index file. Building the term
      // table per query was 4.4 s against 21 ms to score from a prebuilt one on
      // 2,864 pages; a session that reads the same index now builds once.
      //
      // The retrieval sees the conversation. A follow-up question carries no
      // content words — "为什么？" scores nothing on its own — and the answer
      // generator then gets the right context with the wrong pages. Measured
      // 2026-10-15 on both vaults over 1,000 follow-up cases: 0.015-0.047 r@10
      // with the follow-up alone, 0.49-0.67 with the recent turns. The round
      // count is `maxConversationHistory`, the same window the answer sees, so
      // a provider's prefix cache stays stable across turns.
      // Sliding window of 5 user turns, not `maxConversationHistory`. The two
      // want different sizes: the answer wants the widest window a provider's
      // prefix cache will hold, the retrieval wants only the turns that say
      // what the user is looking for. Hand pass with the full conversation in
      // the query produced noise; see `RETRIEVAL_HISTORY_ROUNDS` in constants.
      // The whole composition — three query strings, the expansion, the term
      // mapping — is ONE function, and every measurement tool calls the same
      // one. Six numbers in this cycle described a path the product does not
      // run, five of them because a tool reimplemented this block. See
      // `pipeline/retrieval-plan.ts` for the list.
      const plan = planRetrieval({
        current: userMessage,
        history: this.history.messages,
        historyRounds: RETRIEVAL_HISTORY_ROUNDS,
        retrievalRefs,
        indexContent: indexResult.indexContent,
        expansionCache: this.expansionCache,
        termIndexCache: this.termIndexCache,
      });
      const seedResult = await selectPprSeeds(
        plan.expandedQuery,
        retrievalRefs,
        graph,
        this.plugin.llmClient as unknown as Parameters<typeof selectPprSeeds>[3],
        this.plugin.settings,
        texts as unknown as Record<string, string>,
        onProgress,
        { cache: this.termIndexCache, indexContent: indexResult.indexContent },
        // #855 review point 2: the model sees the words the user wrote this
        // turn — not the expansion's, and not the history. The prompt labels
        // this "User question:", and from the second turn on `retrievalQuery`
        // is a transcript, not the question.
        plan.llmQuery,
        // #855 review point 3: the gate reads the query as written plus the
        // history, with no expansion. Expansion words come from page bodies and
        // the gate measures the name tier's share of the query's IDF, so they
        // could only ever push a matching query into the paid stage.
        plan.gateQuery,
        abortSignal,
        // #1228: the scorer takes the weighted terms directly. Joining them
        // into `expandedQuery` and re-tokenizing drops the history weight and
        // any one-character term.
        plan.expandedTerms,
        plan.uncappedExpandedTerms,
      );

      // Write back _lastRetrieval for retrieval label UI
      const relevantPages = seedResult.matches.map(m => m.page.path);
      // The terms that produced this ranking, segmented. `loadRelevantPages`
      // is called later without a query and needs them to surface the matched
      // paragraphs. #855 fix 6.
      this._lastRetrievalTerms = plan.matchTerms;
      this._lastRetrieval = {
        arm: seedResult.armLabel || 'none',
        count: relevantPages.length,
        // v1.24.1 PATCH Phase 5.5.0: top-N display follows the PPR
        // return value (which is already capped by select-seeds's
        // adaptive formula), not a hardcoded 5. Small wikis may return
        // fewer than 5 paths; large wikis may return 10–20.
        topPaths: relevantPages,
      };

      console.debug(`[Step 2] PPR cascade selected ${relevantPages.length} pages (arm: ${seedResult.armLabel || 'none'})`);
      // v1.24.1 PATCH Phase 5.5.0: log ALL matched paths (was hardcoded
      // slice(0, 5)). Hardcoded 5 misled users on large vaults that
      // return 10/20 pages via the adaptive top-N. Show every match
      // so the log + UI reflect the same list.
      console.debug(`[Step 2]   paths:`, seedResult.matches.map(m => `${m.page.path} (${m.arm}, score=${m.score.toFixed(3)})`));
      // Print the query the RETRIEVAL actually scores, not the message the
      // user typed. The two differ whenever the conversation is in play: a
      // follow-up like "为什么？" is one string to the user and a much longer
      // one to the scorer. Printing the typed message made a working fix look
      // broken — the user saw one token where the scorer saw the whole turn.
      console.debug(`[Step 2]   query tokens:`, plan.retrievalQuery.toLowerCase().split(/\s+/).filter(k => k.length > 0));
      console.debug(`[Step 2]   history turns in query: ${this.history.messages.filter(m => m.role === 'user').length}`);
      console.debug(`[Step 2]   graph state: ${graph ? `${graph.nodes.length} nodes / ${graph.edges.size} edges` : 'none'}`);
      console.debug(`[Step 2]   LLM augmentation: ${seedResult.llmAugmented ? 'triggered' : 'skipped (fast path sufficient)'}`);

      // Phase 3: Loading pages
      onProgress?.(texts.queryPhaseLoadingPages);
      console.debug('[Step 3] Loading page content...');

      // Section labels for extractSummaryFromPage (Tier B). Cache on first call.
      if (!this._sectionLabels) {
        this._sectionLabels = getSectionLabels(this.plugin.settings);
      }
      const sectionLabels = this._sectionLabels
        ? {
            description: (this._sectionLabels as unknown as { description?: string }).description,
            definition: (this._sectionLabels as unknown as { definition?: string }).definition,
          }
        : null;

      const loadedPagesForQuery = await loadRelevantPagesForQueryWithPaths(
        relevantPages,
        wikiFolder,
        reader,
        sectionLabels,
        // #855 fix 6. The retrieval scored the full body; the display shows one
        // section. These are the terms that earned each page, so the paragraph
        // that matched rides along with the summary the model reads. Omitting
        // this argument left the extractor with `[]` and the fix unreachable.
        this._lastRetrievalTerms,
        // #1165: raw question for explicit figure references (e.g. "image 3", "图3").
        userMessage,
      );
      const rawLoadedPages = loadedPagesForQuery.map((page) => page.body);
      console.debug('[Step 3] Pages loaded:', rawLoadedPages.length);

      console.debug('[Step 3] Graph shared from engine:', graph.nodes.length, 'nodes,', graph.edges.size, 'edges');

      // Phase: Context ready, about to generate
      onProgress?.(texts.queryPhaseContextReady);

      // Phase 4: Assemble the system prompt.
      // v1.24.1 PATCH Phase 5.5.0: stop sending the heavy `Wiki Index`
      // full text to the chat LLM. The page bodies already contain
      // the content the LLM needs; the index was redundant AND the
      // dominant contributor to prompt overflow on large vaults
      // (2137 nodes → ~70K tokens of index text). Optionally pass a
      // compact page summary list (path + title + aliases) so the
      // chat LLM can see what pages exist even if not retrieved.
      const contextBudgetTokens = resolveQueryContextBudget(
        {
          provider: this.plugin.settings.provider,
          baseURL: this.plugin.settings.baseUrl,
          queryContextBudgetTokens: this.plugin.settings.queryContextBudgetTokens,
          contextWindow: this.plugin.settings.contextWindow,
        },
        capMaxTokens(TOKENS_QUERY_ANSWER, this.plugin.settings),
      );
      // #1229: omit alphabetical summary hint on tight 8K local budgets (saves ~18-30%);
      // on larger budgets, exclude already-retrieved pages and cap to 30 unloaded hints.
      const selectedSet = new Set(relevantPages);
      const pageSummaryHint =
        (contextBudgetTokens > 0 && contextBudgetTokens <= 8192)
          ? undefined
          : indexResult.pageRefs.length > 0
            ? indexResult.pageRefs
                .filter(p => !selectedSet.has(p.path))
                .slice(0, 30)
                .map(p => formatPageRefSummary(p))
                .join('\n') || undefined
            : undefined;

      const assembleInput = {
        pageSummaryHint,
        armLabel: seedResult.armLabel,
        llmAugmented: seedResult.llmAugmented,
        pureLLM: seedResult.pureLLM,
        wikiFolder,
        wikiLanguage: this.plugin.settings.wikiLanguage,
      } as const;
      // #1229: reserve conversation history and custom instructions inside budget accounting.
      const historyTokens = this.history.messages.reduce((sum, m) => sum + estimateTokens(m.content), 0);
      const instructionsTokens = estimateTokens(this.plugin.settings.customQueryInstructions ?? '');
      const reserveTokens = estimateTokens(
        assembleWikiContext({ ...assembleInput, pageBodies: [], matchesCount: 0 }),
      ) + historyTokens + instructionsTokens;
      // #1172: reserve budget for explicitly requested figures (e.g. "Fig 2", "图2")
      // ahead of tail text pages so prose cannot starve a figure the user named.
      const hasExplicitFigureRequest = extractRequestedImageNumbers(userMessage).size > 0;
      const explicitTurnImages = hasExplicitFigureRequest
        ? await this.loadTurnImages(
            loadedPagesForQuery,
            loadedPagesForQuery.map((_, i) => i),
            userMessage,
            wikiFolder,
            contextBudgetTokens > 0 ? Math.max(0, contextBudgetTokens - reserveTokens) : Infinity,
            true,
          )
        : { attached: [] as AttachedQueryImage[], estimatedTokens: 0 };
      const textBudgetTokens = contextBudgetTokens > 0
        ? Math.max(0, contextBudgetTokens - explicitTurnImages.estimatedTokens)
        : contextBudgetTokens;
      const budget = fitPagesToBudget(
        rawLoadedPages,
        textBudgetTokens,
        reserveTokens,
      );
      const withSpillover = attachSpilloverEvidenceToBudget(
        budget.kept,
        budget.keptIndexes,
        loadedPagesForQuery,
        textBudgetTokens,
        budget.estimatedTokens,
      );
      // Issue #880 review follow-up (DocTpoint, 2026-10-27): the retrieval
      // label and the "Found {count}" status were written above, before the
      // cut, so they kept naming every page retrieval selected — an answer
      // built from 6 pages showed 20. A reader checking where an answer came
      // from was shown sources the model never received. Rewrite the label
      // with what was actually sent.
      if (this._lastRetrieval) {
        this._lastRetrieval = {
          ...this._lastRetrieval,
          count: budget.keptCount,
          droppedCount: budget.dropped > 0 ? budget.dropped : undefined,
          // The budget works on BODIES, and the loader skips a page it cannot
          // read — so `budget.keptIndexes` indexes `loadedPagesForQuery`, which
          // is the list the bodies came from. That is why the pairing exists.
          topPaths: budget.keptIndexes.map((i) => loadedPagesForQuery[i]?.path ?? '').filter(Boolean),
        };
      }
      if (budget.dropped > 0 || budget.overBudgetSinglePage) {
        console.debug(
          `[Step 3] Token budget: ${budget.keptCount} of ${budget.totalCount} pages, ~${budget.estimatedTokens} tokens total`
          + (budget.overBudgetSinglePage ? ' — one page alone exceeds the budget and is kept anyway' : ''),
        );
      }

      console.debug('[Step 4] Wiki context built');
      const wikiContext = assembleWikiContext({
        ...assembleInput,
        pageBodies: withSpillover.kept,
        // Issue #880 review follow-up (DocTpoint, 2026-10-27): this used to be
        // `budget.keptCount`, which is 0 only when `rawLoadedPages` is empty —
        // the loader skips a page it cannot read, e.g. after a rename with a
        // stale index. The note then told the model "No relevant pages found,
        // answer from general knowledge" while `pureLLM` stayed false, so no
        // verification banner appeared: the failure mode the floor comment
        // calls the worse one. `relevantPages.length` keeps the note honest,
        // and the cut cannot take it to 0 on its own.
        matchesCount: relevantPages.length,
      });
      if (hasExplicitFigureRequest) {
        this._pendingTurnImages = explicitTurnImages.attached;
      } else {
        const remainingTokens = contextBudgetTokens > 0
          ? Math.max(0, contextBudgetTokens - withSpillover.estimatedTokens)
          : Infinity;
        const implicitCap = contextBudgetTokens > 0
          ? Math.min(remainingTokens, Math.floor(contextBudgetTokens * QUERY_IMAGE_IMPLICIT_BUDGET_SHARE))
          : Infinity;
        const implicit = await this.loadTurnImages(
          loadedPagesForQuery,
          budget.keptIndexes,
          userMessage,
          wikiFolder,
          implicitCap,
          false,
        );
        this._pendingTurnImages = implicit.attached;
      }
      if (this._lastRetrieval && this._pendingTurnImages.length > 0) {
        this._lastRetrieval = {
          ...this._lastRetrieval,
          attachedImages: this._pendingTurnImages.length,
        };
      }

      console.debug('[Step 4] Context length:', wikiContext.length);
      return wikiContext;
    } catch (error) {
      if (abortSignal?.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
        throw error;
      }
      console.error('[Error] buildWikiContext failed:', error);
      return wikiContextErrorHint(this.plugin.settings.wikiLanguage);
    }
  }

  private async loadTurnImages(
    loadedPages: ReadonlyArray<{ path: string; imageSourceMarkdown?: string }>,
    candidateIndexes: readonly number[],
    userMessage: string,
    wikiFolder: string,
    tokenBudget: number,
    explicitOnly: boolean,
  ): Promise<{ attached: AttachedQueryImage[]; estimatedTokens: number }> {
    const queryModel = resolveModelForTask(this.plugin.settings, 'query');
    const provider = this.plugin.settings.provider;
    if (this.visionCapabilityCache?.isUnsupported(provider, queryModel)) {
      return { attached: [], estimatedTokens: 0 };
    }

    const admittedPages = candidateIndexes
      .map((pageIdx, rank) => {
        const page = loadedPages[pageIdx];
        if (!page?.imageSourceMarkdown) return null;
        return { path: `${wikiFolder}/${page.path}`, rawContent: page.imageSourceMarkdown, rank };
      })
      .filter((item): item is { path: string; rawContent: string; rank: number } => item !== null);
    if (admittedPages.length === 0) return { attached: [], estimatedTokens: 0 };

    const candidates = collectQueryImageCandidates(admittedPages, {
      userQuery: userMessage,
      queryTerms: this._lastRetrievalTerms,
      resolveLink: (target, sourcePath) => this.app.metadataCache.getFirstLinkpathDest(target, sourcePath)?.path ?? null,
    }).filter((c: QueryImageCandidate) => (explicitOnly ? c.isExplicitRequest : !c.isExplicitRequest));
    if (candidates.length === 0) return { attached: [], estimatedTokens: 0 };

    // Phase 1: check the bounded session dimension cache (keyed by path, size, mtime)
    // before reading binary bytes. When a cache miss reads bytes to parse dimensions,
    // keep them in a turn-local `prefetchedBytes` map so selected images are not read
    // twice from disk; unselected buffers are dropped right after selection (#1229).
    const uncalibratedByPath = new Map<string, number>();
    const prefetchedBytes = new Map<string, Uint8Array>();
    const readAndEstimate = async (
      candidate: QueryImageCandidate,
      info: { size: number; mtime?: number },
    ): Promise<number | null> => {
      try {
        let dims = this.imageDimensionCache.get(candidate.path, info.size, info.mtime);
        if (dims === undefined) {
          const raw = await this.app.vault.adapter.readBinary(candidate.path);
          const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
          dims = parseImageDimensions(bytes, candidate.mediaType);
          this.imageDimensionCache.set(candidate.path, info, dims);
          prefetchedBytes.set(candidate.path, bytes);
        }
        const uncalibratedTokens = this.imageTokenCalibrator.estimateBase(dims);
        const estimated = this.imageTokenCalibrator.estimate(provider, queryModel, dims);
        uncalibratedByPath.set(candidate.path, uncalibratedTokens);
        return estimated;
      } catch (err) {
        console.warn('[QueryView] skipped unreadable query image:', candidate.path, err);
        return null;
      }
    };

    const { selected, totalEstimatedTokens } = await selectQueryImagesWithinBudget(
      candidates,
      (path) => this.app.vault.adapter.stat(path),
      { tokenBudget, estimateTokensForCandidate: readAndEstimate },
    );
    const selectedPaths = new Set(selected.map(s => s.path));
    for (const cachedPath of Array.from(prefetchedBytes.keys())) {
      if (!selectedPaths.has(cachedPath)) prefetchedBytes.delete(cachedPath);
    }
    const attached: AttachedQueryImage[] = [];
    try {
      for (const img of selected) {
        try {
          const part = await readEmbeddedImagePart(
            {
              index: img.imageIndex,
              path: img.path,
              mediaType: img.mediaType,
              byteLength: img.byteLength,
              sourceOffset: 0,
              contextBefore: '',
              contextAfter: '',
            },
            {
              readBinary: (path) => {
                const hit = prefetchedBytes.get(path);
                if (hit) {
                  prefetchedBytes.delete(path);
                  return Promise.resolve(hit);
                }
                return this.app.vault.adapter.readBinary(path);
              },
              gifFirstFrame: gifFirstFrameToPng,
              downscale: downscaleImageBytesToLongEdge,
              downscaleMaxLongEdge: QUERY_IMAGE_LONG_EDGE_CAP,
            },
          );
          attached.push({
            pagePath: img.pagePath,
            imageIndex: img.imageIndex,
            part,
            estimatedTokens: img.estimatedTokens,
            uncalibratedTokens: uncalibratedByPath.get(img.path),
          });
        } catch (err) {
          console.warn('[QueryView] skipped unreadable query image:', img.path, err);
        }
      }
    } finally {
      prefetchedBytes.clear();
    }
    return { attached, estimatedTokens: totalEstimatedTokens };
  }

  private handleNonStreamFinishMeta(
    meta: { finishReason: string },
    maxTokens: number,
    label: string,
    texts: { queryAnswerTruncatedThinkingHint: string; queryStreamInterrupted: string },
  ): void {
    if (meta.finishReason === 'length') {
      console.warn(`[QueryView] ${label} answer truncated (finish_reason=length) at max_tokens=`, maxTokens);
      const hint = texts.queryAnswerTruncatedThinkingHint.replace('{budget}', String(maxTokens));
      new Notice(hint, NOTICE_ERROR);
      this.truncationHint = hint;
    } else if (meta.finishReason === 'interrupted') {
      console.warn(`[QueryView] ${label} answer interrupted (finish_reason=interrupted)`);
      const hint = texts.queryStreamInterrupted;
      new Notice(hint, NOTICE_ERROR);
      this.truncationHint = hint;
    }
  }

  private handleStreamFinishMeta(
    meta: { finishReason: string; usage?: { inputTokens?: number } },
    ctx: {
      provider: string;
      queryModel: string;
      attachedImages: readonly unknown[];
      estimatedTextTokens: number;
      estimatedImageTokens: number;
      uncalibratedImageTokens: number;
      texts: { queryAnswerTruncatedThinkingHint: string; queryStreamInterrupted: string };
    },
  ): void {
    if (
      meta.usage?.inputTokens !== undefined
      && ctx.attachedImages.length > 0
      && !this.visionCapabilityCache?.isUnsupported(ctx.provider, ctx.queryModel)
    ) {
      this.imageTokenCalibrator?.record(ctx.provider, ctx.queryModel, {
        actualInputTokens: meta.usage.inputTokens,
        estimatedTextTokens: ctx.estimatedTextTokens,
        estimatedImageTokens: ctx.estimatedImageTokens,
        uncalibratedImageTokens: ctx.uncalibratedImageTokens,
        attachedImageCount: ctx.attachedImages.length,
      });
    }
    if (meta.finishReason === 'length') {
      const budget = capMaxTokens(TOKENS_QUERY_ANSWER, this.plugin.settings);
      console.warn('[QueryView] streaming answer truncated (finish_reason=length) at max_tokens=', budget);
      const hint = ctx.texts.queryAnswerTruncatedThinkingHint.replace('{budget}', String(budget));
      new Notice(hint, NOTICE_ERROR);
      this.truncationHint = hint;
    } else if (meta.finishReason === 'interrupted') {
      console.warn('[QueryView] streaming answer interrupted (finish_reason=interrupted)');
      const hint = ctx.texts.queryStreamInterrupted;
      new Notice(hint, NOTICE_ERROR);
      this.truncationHint = hint;
    }
  }

  private streamTurnWithVisionFallback(
    params: Omit<Parameters<NonNullable<NonNullable<QueryPluginHost['llmClient']>['createMessageStream']>>[0], 'messages'>,
    conversationMessages: LLMMessage[],
    attachedImages: AttachedQueryImage[],
  ): Promise<string> {
    const client = this.plugin.llmClient;
    if (!client?.createMessageStream) return Promise.reject(new Error('Streaming client unavailable'));
    const stream = client.createMessageStream.bind(client);
    const outboundMessages = attachedImages.length > 0
      ? buildOutboundMultimodalMessages(conversationMessages, attachedImages)
      : conversationMessages;
    return stream({ ...params, messages: outboundMessages }).catch((streamErr: unknown) => {
      if (attachedImages.length > 0 && isVisionInputRejected(streamErr)) {
        this.visionCapabilityCache?.markUnsupported(this.plugin.settings.provider, params.model);
        if (this._lastRetrieval) {
          this._lastRetrieval = { ...this._lastRetrieval, attachedImages: 0, visionFallback: true };
        }
        console.warn('[QueryView] model rejected image input; retrying stream as text-only:', streamErr);
        return stream({ ...params, messages: conversationMessages });
      }
      throw streamErr;
    });
  }

  async loadRelevantPages(pageTitles: string[]): Promise<string[]> {
    console.debug('=== loadRelevantPages started ===');
    console.debug('Page titles:', pageTitles);

    const sectionLabels = this._sectionLabels
      ? {
          description: (this._sectionLabels as unknown as { description?: string }).description,
          definition: (this._sectionLabels as unknown as { definition?: string }).definition,
        }
      : null;

    return loadRelevantPagesForQuery(
      pageTitles,
      this.plugin.settings.wikiFolder,
      this.plugin.wikiEngine,
      sectionLabels,
      // The terms of the retrieval that produced these titles. This method
      // takes no query of its own, so the terms ride on the instance — same
      // lifetime as `_lastRetrieval`, and empty when nothing has been
      // retrieved yet, which leaves the summary-only behaviour.
      this._lastRetrievalTerms,
    );
  }

  async selectSeedsWithLLM(
    query: string,
    pageRefs: import('../../core/ppr-cascade').PageRef[],
  ): Promise<string[]> {
    return selectSeedsWithLLM(
      query,
      pageRefs,
      this.plugin.llmClient as unknown as Parameters<typeof selectSeedsWithLLM>[2],
      this.plugin.settings,
    );
  }
}
