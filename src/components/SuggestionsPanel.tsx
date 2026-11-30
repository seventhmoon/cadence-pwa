import React, { useEffect, useMemo, useRef } from "react";
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCheck,
  Download,
  RefreshCw,
  Wand2,
  WifiOff,
  X,
} from "lucide-react";
import type {
  ActiveEngineSource,
  AIEngineMode,
  IssueCategory,
  IssueFilter,
  LocalAIStatus,
  WritingIssue,
} from "../types/editor";

interface SuggestionsPanelProps {
  issues: WritingIssue[];
  activeIssueId: string | null;
  filter: IssueFilter;
  onFilterChange: (next: IssueFilter) => void;
  onSelectIssue: (issueId: string | null) => void;
  onApplyIssue: (issueId: string) => void;
  onDismissIssue: (issueId: string) => void;
  onApplyAllFiltered: () => void;
  onRecheck: () => void;
  onOpenRewrite: () => void;
  detectedTone: string | null;
  toneSummary: string | null;
  activeEngine: ActiveEngineSource | null;
  engineMode: AIEngineMode;
  localAIStatus: LocalAIStatus;
  downloadProgress: number | null;
  onDownloadLocalModel: () => void;
  onSwitchToCloud: () => void;
  canProofNow: boolean;
  isAnalyzing: boolean;
  isRewriting: boolean;
  error: string | null;
  isOnline: boolean;
  hasText: boolean;
}

const CATEGORY_STYLE: Record<IssueCategory, { label: string; colorClass: string }> = {
  grammar: {
    label: "Grammar",
    colorClass: "text-red-700 dark:text-red-400",
  },
  style: {
    label: "Style",
    colorClass: "text-blue-700 dark:text-blue-400",
  },
  tone: {
    label: "Tone",
    colorClass: "text-amber-700 dark:text-amber-400",
  },
};

export const SuggestionsPanel: React.FC<SuggestionsPanelProps> = ({
  issues,
  activeIssueId,
  filter,
  onFilterChange,
  onSelectIssue,
  onApplyIssue,
  onDismissIssue,
  onApplyAllFiltered,
  onRecheck,
  onOpenRewrite,
  detectedTone,
  toneSummary,
  activeEngine,
  engineMode,
  localAIStatus,
  downloadProgress,
  onDownloadLocalModel,
  onSwitchToCloud,
  canProofNow,
  isAnalyzing,
  isRewriting,
  error,
  isOnline,
  hasText,
}) => {
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const counts = useMemo(() => {
    const result = { all: issues.length, grammar: 0, style: 0, tone: 0 };
    for (const issue of issues) {
      result[issue.category] += 1;
    }
    return result;
  }, [issues]);

  const filteredIssues = useMemo(() => {
    if (filter === "all") return issues;
    return issues.filter((item) => item.category === filter);
  }, [issues, filter]);

  useEffect(() => {
    if (!activeIssueId) return;
    const node = cardRefs.current[activeIssueId];
    if (node) {
      node.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [activeIssueId]);

  const filterTabs: Array<{ key: IssueFilter; label: string; count: number }> = [
    { key: "all", label: "All", count: counts.all },
    { key: "grammar", label: "Grammar", count: counts.grammar },
    { key: "style", label: "Style", count: counts.style },
    { key: "tone", label: "Tone", count: counts.tone },
  ];

  const showLocalSetupCard =
    engineMode === "local" && localAIStatus !== "ready" && localAIStatus !== "checking";
  const showOfflineUnavailable = !isOnline && !canProofNow && !showLocalSetupCard;

  return (
    <aside
      aria-label="Proofing suggestions"
      className="flex flex-col rounded-xl border border-zinc-200/90 bg-[#F3F2EF]/60 dark:border-zinc-800 dark:bg-[#17181C]"
    >
      {/* Inspector Header & Tone Readout */}
      <div className="border-b border-zinc-200/80 px-5 py-4 dark:border-zinc-800/90">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Suggestions
          </h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onRecheck}
              disabled={!hasText || isAnalyzing || !canProofNow}
              aria-label="Re-check document"
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-200/70 hover:text-zinc-900 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isAnalyzing ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              Check
            </button>
            <button
              type="button"
              onClick={onOpenRewrite}
              disabled={!hasText || isRewriting || !canProofNow}
              className="inline-flex items-center gap-1 rounded-md border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 transition-colors hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
            >
              <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
              {isRewriting ? "Polishing…" : "Polish Draft"}
            </button>
          </div>
        </div>

        {/* Unboxed Tone & Engine Readout */}
        {hasText && (detectedTone || toneSummary) && !error && (
          <div className="mt-3 border-t border-zinc-200/70 pt-3 dark:border-zinc-800/80">
            <div className="flex flex-wrap items-baseline gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              <span>Detected tone</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                {detectedTone ?? "Analyzing"}
              </span>
              {activeEngine && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{activeEngine === "local" ? "Local Gemini Nano" : "Cloud"}</span>
                </>
              )}
            </div>
            {toneSummary && (
              <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                {toneSummary}
              </p>
            )}
          </div>
        )}

        {/* Segmented Category Filter Control */}
        <div
          role="tablist"
          aria-label="Filter suggestions by category"
          className="mt-3.5 grid grid-cols-4 gap-1 rounded-lg bg-zinc-200/70 p-1 dark:bg-zinc-900"
        >
          {filterTabs.map((tab) => {
            const active = filter === tab.key;
            return (
              <button
                key={tab.key}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => onFilterChange(tab.key)}
                className={`flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? "bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100"
                    : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                }`}
              >
                <span>{tab.label}</span>
                <span className="font-mono text-[11px] tabular-nums opacity-75">{tab.count}</span>
              </button>
            );
          })}
        </div>

        {/* Batch Apply Action */}
        {filteredIssues.length > 1 && !isAnalyzing && (
          <div className="mt-3 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span className="font-mono tabular-nums">
              {filteredIssues.length} {filteredIssues.length === 1 ? "issue" : "issues"} shown
            </span>
            <button
              type="button"
              onClick={onApplyAllFiltered}
              className="inline-flex items-center gap-1 font-medium text-[#1D4ED8] transition-colors hover:text-[#1E40AF] whitespace-nowrap shrink-0 dark:text-blue-400 dark:hover:text-blue-300"
            >
              <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Apply all
            </button>
          </div>
        )}
      </div>

      {/* Scrollable Suggestion List / States */}
      <div className="cadence-scroll flex-1 overflow-y-auto p-4 lg:max-h-[calc(100vh-19rem)]">
        {/* Local Gemini Nano Download / Unsupported Notice */}
        {showLocalSetupCard && (
          <div className="rounded-lg border border-zinc-200 bg-white p-4 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-[#1C1E23] dark:text-zinc-300">
            {localAIStatus === "downloadable" || localAIStatus === "downloading" ? (
              <>
                <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                  Gemini Nano ready to download
                </p>
                <p className="mt-1.5 leading-relaxed text-zinc-600 dark:text-zinc-400">
                  Download Chrome’s on-device model once to run grammar, style, and tone proofing completely offline with zero network calls.
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onDownloadLocalModel}
                    disabled={localAIStatus === "downloading"}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#1D4ED8] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    {localAIStatus === "downloading"
                      ? `Downloading${downloadProgress !== null ? ` ${downloadProgress}%` : "…"}`
                      : "Download Gemini Nano"}
                  </button>
                  {isOnline && (
                    <button
                      type="button"
                      onClick={onSwitchToCloud}
                      className="rounded-md border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 whitespace-nowrap shrink-0 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    >
                      Use Cloud
                    </button>
                  )}
                </div>
              </>
            ) : (
              <>
                <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                  Prompt API unavailable in this browser
                </p>
                <p className="mt-1.5 leading-relaxed text-zinc-600 dark:text-zinc-400">
                  Local Gemini Nano requires desktop Chrome with Built-in AI enabled (chrome://flags/#prompt-api-for-gemini-nano) and sufficient device RAM/storage.
                </p>
                {isOnline && (
                  <button
                    type="button"
                    onClick={onSwitchToCloud}
                    className="mt-3 rounded-md bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-zinc-800 whitespace-nowrap shrink-0 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
                  >
                    Switch to Cloud
                  </button>
                )}
              </>
            )}
          </div>
        )}

        {/* Offline Notice when local Gemini Nano isn't ready */}
        {showOfflineUnavailable && (
          <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-950 dark:border-amber-800/50 dark:bg-amber-950/30 dark:text-amber-100">
            <div className="flex items-center gap-2 font-semibold">
              <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>You are currently offline</span>
            </div>
            <p className="mt-1.5 leading-relaxed text-amber-900/90 dark:text-amber-200/90">
              Your draft continues saving locally. Cloud proofing will resume when online—or download Chrome’s on-device Gemini Nano model while online for full offline proofing.
            </p>
          </div>
        )}

        {/* Explicit Error State */}
        {error && !showLocalSetupCard && !showOfflineUnavailable && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50/70 p-4 text-xs text-red-950 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-100"
          >
            <div className="flex items-center gap-2 font-semibold text-red-800 dark:text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Proofing unavailable</span>
            </div>
            <p className="mt-1.5 leading-relaxed text-red-900/90 dark:text-red-200/90">{error}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onRecheck}
                className="inline-flex items-center gap-1.5 rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-800 transition-colors hover:bg-red-50 dark:border-red-800 dark:bg-red-950/50 dark:text-red-200 dark:hover:bg-red-900/50"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry check
              </button>
              {engineMode === "local" && isOnline && (
                <button
                  type="button"
                  onClick={onSwitchToCloud}
                  className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                >
                  Switch to Cloud
                </button>
              )}
            </div>
          </div>
        )}

        {/* Loading Skeleton */}
        {isAnalyzing && canProofNow && !error && !showLocalSetupCard && (
          <div className="space-y-3" aria-busy="true" aria-label="Analyzing writing">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="rounded-lg border border-zinc-200/80 bg-white p-4 dark:border-zinc-800 dark:bg-[#1D1F24]"
              >
                <div className="h-3 w-28 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
                <div className="mt-3 h-4 w-3/4 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
                <div className="mt-2 h-3 w-full animate-pulse rounded bg-zinc-100 dark:bg-zinc-800/70" />
              </div>
            ))}
          </div>
        )}

        {/* Empty Draft State */}
        {!hasText && !isAnalyzing && !error && !showLocalSetupCard && !showOfflineUnavailable && (
          <div className="py-10 text-center">
            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              Ready for your text
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              Paste or write a paragraph in the editor to highlight grammar, clarity, and tone suggestions automatically.
            </p>
          </div>
        )}

        {/* Clean Draft / No Issues in Filter */}
        {hasText &&
          !isAnalyzing &&
          !error &&
          canProofNow &&
          !showLocalSetupCard &&
          filteredIssues.length === 0 && (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                {issues.length === 0 ? "Looking sharp" : `No ${filter} suggestions`}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                {issues.length === 0
                  ? "No grammar, style, or tone issues flagged for your current writing goals."
                  : "Switch to All to review suggestions in other categories."}
              </p>
            </div>
          )}

        {/* Active Suggestions List */}
        {!isAnalyzing && !showLocalSetupCard && filteredIssues.length > 0 && (
          <div className="space-y-2.5">
            {filteredIssues.map((issue) => {
              const isSelected = issue.id === activeIssueId;
              const cat = CATEGORY_STYLE[issue.category];
              return (
                <div
                  key={issue.id}
                  ref={(el) => {
                    cardRefs.current[issue.id] = el;
                  }}
                  onClick={() => onSelectIssue(issue.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelectIssue(issue.id);
                    }
                  }}
                  className={`cursor-pointer rounded-lg border p-4 transition-colors ${
                    isSelected
                      ? "border-[#1D4ED8]/60 bg-white shadow-xs dark:border-blue-500/70 dark:bg-[#202229]"
                      : "border-zinc-200/90 bg-white hover:border-zinc-300 dark:border-zinc-800 dark:bg-[#1C1E23] dark:hover:border-zinc-700"
                  }`}
                >
                  {/* Clean Unboxed Kicker Line */}
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0 truncate">
                      <span className={`font-semibold ${cat.colorClass}`}>{cat.label}</span>
                      <span className="mx-1.5 text-zinc-400" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-zinc-600 dark:text-zinc-300">{issue.shortLabel}</span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDismissIssue(issue.id);
                      }}
                      aria-label={`Dismiss suggestion for ${issue.originalText}`}
                      className="rounded p-1 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Original -> Replacement Comparison */}
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-sm leading-snug">
                    <span className="line-through decoration-red-500/70 text-zinc-500 dark:text-zinc-400">
                      {issue.originalText}
                    </span>
                    <ArrowRight
                      className="h-3.5 w-3.5 shrink-0 text-zinc-400"
                      aria-hidden="true"
                    />
                    {issue.replacement ? (
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {issue.replacement}
                      </span>
                    ) : (
                      <span className="italic text-zinc-500 dark:text-zinc-400">Remove</span>
                    )}
                  </div>

                  {/* Concise Explanation */}
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {issue.explanation}
                  </p>

                  {/* Primary Action */}
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onApplyIssue(issue.id);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#1D4ED8] whitespace-nowrap shrink-0 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-blue-500 dark:hover:text-white"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Apply
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDismissIssue(issue.id);
                      }}
                      className="rounded-md px-2.5 py-1.5 text-xs font-medium text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 whitespace-nowrap shrink-0 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                    >
                      Ignore
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
};
