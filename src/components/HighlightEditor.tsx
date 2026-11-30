import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  ClipboardPaste,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import type { EditorStats, WritingIssue } from "../types/editor";

interface HighlightEditorProps {
  title: string;
  onTitleChange: (nextTitle: string) => void;
  text: string;
  onTextChange: (nextText: string, options?: { immediate?: boolean; composing?: boolean }) => void;
  issues: WritingIssue[];
  activeIssueId: string | null;
  onSelectIssue: (issueId: string | null) => void;
  onApplyIssue: (issueId: string) => void;
  onDismissIssue: (issueId: string) => void;
  canUndo: boolean;
  onUndo: () => void;
  stats: EditorStats;
  editorFont: "serif" | "sans";
  onToggleFont: () => void;
  isAnalyzing: boolean;
}

interface PopoverCoords {
  top: number;
  left: number;
  placement: "below" | "above";
}

const CATEGORY_META: Record<
  WritingIssue["category"],
  { label: string; textClass: string; underlineClass: string }
> = {
  grammar: {
    label: "Grammar",
    textClass: "text-red-700 dark:text-red-400",
    underlineClass: "issue-mark-grammar",
  },
  style: {
    label: "Style",
    textClass: "text-blue-700 dark:text-blue-400",
    underlineClass: "issue-mark-style",
  },
  tone: {
    label: "Tone",
    textClass: "text-amber-700 dark:text-amber-400",
    underlineClass: "issue-mark-tone",
  },
};

export const HighlightEditor: React.FC<HighlightEditorProps> = ({
  title,
  onTitleChange,
  text,
  onTextChange,
  issues,
  activeIssueId,
  onSelectIssue,
  onApplyIssue,
  onDismissIssue,
  canUndo,
  onUndo,
  stats,
  editorFont,
  onToggleFont,
  isAnalyzing,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const isComposingRef = useRef(false);
  const [popoverCoords, setPopoverCoords] = useState<PopoverCoords | null>(null);
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);

  const activeIssue = useMemo(
    () => issues.find((item) => item.id === activeIssueId) ?? null,
    [issues, activeIssueId]
  );

  // Build ordered text + <mark> segments for the synchronized highlight backdrop
  const segments = useMemo(() => {
    if (!text) return [];
    const sorted = [...issues]
      .filter((item) => item.start >= 0 && item.end <= text.length && item.start < item.end)
      .sort((a, b) => a.start - b.start);

    const nodes: React.ReactNode[] = [];
    let cursor = 0;

    for (const issue of sorted) {
      if (issue.start < cursor) continue;
      if (issue.start > cursor) {
        nodes.push(
          <React.Fragment key={`t-${cursor}`}>{text.slice(cursor, issue.start)}</React.Fragment>
        );
      }
      const isSelected = issue.id === activeIssueId;
      const meta = CATEGORY_META[issue.category];
      nodes.push(
        <mark
          key={issue.id}
          data-issue-id={issue.id}
          className={`issue-mark ${meta.underlineClass} ${isSelected ? "is-active" : ""}`}
        >
          {text.slice(issue.start, issue.end)}
        </mark>
      );
      cursor = issue.end;
    }

    if (cursor < text.length) {
      nodes.push(<React.Fragment key={`t-end-${cursor}`}>{text.slice(cursor)}</React.Fragment>);
    }

    return nodes;
  }, [text, issues, activeIssueId]);

  // Measure exact coordinates of the active <mark> to anchor the floating inline quick-fix popover
  useEffect(() => {
    if (!activeIssueId || !backdropRef.current || !containerRef.current) {
      setPopoverCoords(null);
      return;
    }

    const updatePosition = () => {
      if (!backdropRef.current || !containerRef.current) return;
      const markEl = backdropRef.current.querySelector<HTMLElement>(
        `mark[data-issue-id="${CSS.escape(activeIssueId)}"]`
      );
      if (!markEl) {
        setPopoverCoords(null);
        return;
      }

      const containerRect = containerRef.current.getBoundingClientRect();
      const markRect = markEl.getBoundingClientRect();
      const popoverWidth = 312;
      const popoverEstHeight = 168;

      const rawLeft = markRect.left - containerRect.left;
      const maxLeft = Math.max(12, containerRect.width - popoverWidth - 12);
      const clampedLeft = Math.max(12, Math.min(rawLeft, maxLeft));

      const spaceBelow = window.innerHeight - markRect.bottom;
      const placement: "below" | "above" =
        spaceBelow >= popoverEstHeight || markRect.top < popoverEstHeight ? "below" : "above";

      const top =
        placement === "below"
          ? markRect.bottom - containerRect.top + 8
          : markRect.top - containerRect.top - 8;

      setPopoverCoords({ top, left: clampedLeft, placement });
    };

    updatePosition();
    window.addEventListener("resize", updatePosition);
    return () => window.removeEventListener("resize", updatePosition);
  }, [activeIssueId, text, editorFont]);

  // Close inline popover on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && activeIssueId) {
        onSelectIssue(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeIssueId, onSelectIssue]);

  const syncSelectionToIssue = () => {
    const el = textareaRef.current;
    if (!el) return;
    // Only open issue popover on caret click (collapsed selection), not while dragging to select text
    if (el.selectionStart !== el.selectionEnd) {
      return;
    }
    const pos = el.selectionStart;
    const hit = issues.find((item) => pos >= item.start && pos <= item.end);
    if (hit) {
      onSelectIssue(hit.id);
    } else if (activeIssueId) {
      onSelectIssue(null);
    }
  };

  const handlePasteFromClipboard = async () => {
    try {
      const clipboardText = await navigator.clipboard.readText();
      if (clipboardText && clipboardText.trim().length > 0) {
        onTextChange(clipboardText, { immediate: true });
        setPasteNotice("Pasted");
        window.setTimeout(() => setPasteNotice(null), 1800);
        textareaRef.current?.focus();
      } else {
        setPasteNotice("Clipboard empty");
        window.setTimeout(() => setPasteNotice(null), 1800);
      }
    } catch {
      textareaRef.current?.focus();
      setPasteNotice("Press Ctrl+V / Cmd+V");
      window.setTimeout(() => setPasteNotice(null), 2200);
    }
  };

  const sharedTypography =
    editorFont === "serif"
      ? "font-serif text-[18px] leading-[1.78] tracking-[-0.005em]"
      : "font-sans text-[16px] leading-[1.75] tracking-[-0.005em]";

  return (
    <section
      aria-label="Writing canvas"
      className="flex min-h-[calc(100vh-11rem)] flex-col rounded-xl border border-zinc-200/90 bg-white dark:border-zinc-800 dark:bg-[#17181C]"
    >
      {/* Document Header & Compact Editor Utility Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200/80 px-6 py-3.5 dark:border-zinc-800/90">
        <input
          type="text"
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          placeholder="Untitled draft"
          aria-label="Document title"
          className="min-w-[160px] flex-1 bg-transparent text-base font-semibold tracking-tight text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100 dark:placeholder:text-zinc-500"
        />

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void handlePasteFromClipboard()}
            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 whitespace-nowrap shrink-0 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
            {pasteNotice ?? "Paste"}
          </button>

          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Undo
          </button>

          <button
            type="button"
            onClick={onToggleFont}
            className="rounded-md px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 whitespace-nowrap shrink-0 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            title="Switch reading typeface"
          >
            {editorFont === "serif" ? "Serif" : "Sans"}
          </button>

          <button
            type="button"
            onClick={() => onTextChange("", { immediate: true })}
            disabled={text.length === 0}
            aria-label="Clear draft text"
            className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-zinc-500 transition-colors hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0 dark:text-zinc-400 dark:hover:bg-red-950/50 dark:hover:text-red-300"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Clear
          </button>
        </div>
      </div>

      {/* Synchronized Highlight Backdrop + Native Textarea */}
      <div
        ref={containerRef}
        className="cadence-scroll relative flex-1 overflow-y-auto px-6 py-6 sm:px-9 sm:py-7"
      >
        <div className="relative mx-auto grid min-h-[420px] max-w-[68ch]">
          {/* Backdrop layer rendering visible prose + exact-aligned underlines */}
          <div
            ref={backdropRef}
            aria-hidden="true"
            className={`col-start-1 row-start-1 m-0 whitespace-pre-wrap break-words pointer-events-none select-none text-zinc-900 dark:text-zinc-100 ${sharedTypography}`}
          >
            {segments}
            {"\u200b"}
          </div>

          {/* Native editable textarea on top with identical layout metrics */}
          <textarea
            ref={textareaRef}
            value={text}
            onCompositionStart={() => {
              isComposingRef.current = true;
            }}
            onCompositionEnd={(e) => {
              isComposingRef.current = false;
              onTextChange(e.currentTarget.value, { immediate: false, composing: false });
            }}
            onChange={(e) => {
              onSelectIssue(null);
              onTextChange(e.target.value, {
                immediate: false,
                composing: isComposingRef.current,
              });
            }}
            onPaste={() => {
              // Trigger faster analysis right after browser finishes inserting pasted text
              window.setTimeout(() => {
                if (textareaRef.current) {
                  onTextChange(textareaRef.current.value, { immediate: true });
                }
              }, 0);
            }}
            onClick={syncSelectionToIssue}
            onKeyUp={(e) => {
              if (
                e.key === "ArrowLeft" ||
                e.key === "ArrowRight" ||
                e.key === "ArrowUp" ||
                e.key === "ArrowDown"
              ) {
                syncSelectionToIssue();
              }
            }}
            spellCheck={false}
            placeholder="Paste or start typing your text here. Grammar, style, and tone suggestions will underline automatically in real time..."
            aria-label="Draft editor"
            className={`col-start-1 row-start-1 m-0 h-full w-full resize-none overflow-hidden border-0 bg-transparent p-0 text-transparent caret-zinc-900 placeholder:text-zinc-400 selection:bg-blue-500/20 focus:outline-none dark:caret-zinc-100 dark:placeholder:text-zinc-500 ${sharedTypography}`}
          />
        </div>

        {/* Inline Floating Quick-Fix Popover anchored directly to clicked highlight */}
        {activeIssue && popoverCoords && (
          <div
            role="dialog"
            aria-label={`Suggestion for ${activeIssue.originalText}`}
            style={{
              top: popoverCoords.top,
              left: popoverCoords.left,
              transform: popoverCoords.placement === "above" ? "translateY(-100%)" : undefined,
            }}
            className="absolute z-30 w-[312px] rounded-xl border border-zinc-200 bg-white p-4 shadow-lg dark:border-zinc-700 dark:bg-[#1E2026]"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 text-xs">
                <span className={`font-semibold ${CATEGORY_META[activeIssue.category].textClass}`}>
                  {CATEGORY_META[activeIssue.category].label}
                </span>
                <span className="mx-1.5 text-zinc-400" aria-hidden="true">
                  ·
                </span>
                <span className="text-zinc-600 dark:text-zinc-300">{activeIssue.shortLabel}</span>
              </div>
              <button
                type="button"
                onClick={() => onSelectIssue(null)}
                aria-label="Close suggestion popup"
                className="rounded p-1 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-sm">
              <span className="line-through decoration-red-500/70 text-zinc-500 dark:text-zinc-400">
                {activeIssue.originalText}
              </span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-zinc-400" aria-hidden="true" />
              {activeIssue.replacement ? (
                <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                  {activeIssue.replacement}
                </span>
              ) : (
                <span className="italic text-zinc-500 dark:text-zinc-400">Remove phrase</span>
              )}
            </div>

            <p className="mt-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
              {activeIssue.explanation}
            </p>

            <div className="mt-3.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => onApplyIssue(activeIssue.id)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#1E40AF] whitespace-nowrap shrink-0"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Apply
              </button>
              <button
                type="button"
                onClick={() => onDismissIssue(activeIssue.id)}
                className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 whitespace-nowrap shrink-0 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Quiet Unboxed Editorial Metrics Footer */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-zinc-200/80 px-6 py-3 text-xs text-zinc-500 dark:border-zinc-800/90 dark:text-zinc-400">
        <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
          <span>
            {stats.isPrimaryCJK
              ? `${stats.words.toLocaleString()} 字`
              : `${stats.words.toLocaleString()} words`}
          </span>
          <span aria-hidden="true">·</span>
          <span>{stats.characters.toLocaleString()} chars</span>
          <span aria-hidden="true">·</span>
          <span>{stats.readingTimeLabel}</span>
          <span aria-hidden="true">·</span>
          <span>{stats.readabilityLabel}</span>
        </div>

        <div className="flex items-center gap-4 text-xs">
          {isAnalyzing ? (
            <span className="text-zinc-500 dark:text-zinc-400">Checking draft…</span>
          ) : (
            <span className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-3 bg-red-600 dark:bg-red-400" aria-hidden="true" />
                Grammar
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-3 bg-blue-600 dark:bg-blue-400" aria-hidden="true" />
                Style
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-3 bg-amber-600 dark:bg-amber-400" aria-hidden="true" />
                Tone
              </span>
            </span>
          )}
        </div>
      </div>
    </section>
  );
};
