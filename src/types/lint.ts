// Shared lint callback and finding-count contracts.
// Lives in src/types/ so src/wiki/lint/ can type report callbacks without
// importing from src/ui/ (#1132).

export interface LintFixCallbacks {
  onCompleteAliases?: () => void;
  onFixDeadLinks?: () => void;
  onFillEmptyPages?: () => void;
  onDeleteEmptyStubs?: () => void;
  onLinkOrphans?: () => void;
  onAnalyzeSchema?: () => void;
  onMergeDuplicates?: () => void;
  onFixAll?: () => void;
  onFixPollutedPages?: () => void;
  // Issue #85 v7: LLM-assisted retag of pages with out-of-vocabulary tags
  onRetagViolations?: () => void;
}

export interface LintCounts {
  deadLinks: number;
  emptyPages: number;
  orphans: number;
  duplicates: number;
  pagesMissingAliases: number;
  pollutedPages: number;
  // Issue #85 v7: out-of-vocabulary tag count
  tagViolations: number;
  // Issue #126: quotes not found in source files
  ungroundedQuotes: number;
}
