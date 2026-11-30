import React, { useMemo, useState } from "react";
import { Check, X } from "lucide-react";
import { LANGUAGE_LABELS, type RewriteResult, type WritingGoals } from "../types/editor";
import { computeWordDiff } from "../utils/textStats";

interface RewriteModalProps {
  originalText: string;
  rewrite: RewriteResult;
  goals: WritingGoals;
  onApply: (rewrittenText: string) => void;
  onClose: () => void;
}

export const RewriteModal: React.FC<RewriteModalProps> = ({
  originalText,
  rewrite,
  goals,
  onApply,
  onClose,
}) => {
  const [viewMode, setViewMode] = useState<"diff" | "clean">("diff");

  const diffTokens = useMemo(
    () => computeWordDiff(originalText, rewrite.rewrittenText),
    [originalText, rewrite.rewrittenText]
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rewrite-modal-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-xl border border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-[#17181C]"
      >
        <div className="flex items-start justify-between gap-4 border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
          <div>
            <h2
              id="rewrite-modal-title"
              className="text-base font-semibold text-zinc-900 dark:text-zinc-100"
            >
              Polished Draft Preview
            </h2>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Tone: <span className="capitalize">{goals.tone}</span>
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              Audience: <span className="capitalize">{goals.audience}</span>
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              {LANGUAGE_LABELS[goals.language]}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close rewrite preview"
            className="rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200/80 bg-[#FAF9F7] px-6 py-3 dark:border-zinc-800/80 dark:bg-[#131418]">
          <p className="text-xs text-zinc-600 dark:text-zinc-300">{rewrite.summary}</p>
          <div className="inline-flex rounded-lg bg-zinc-200/70 p-0.5 dark:bg-zinc-800">
            <button
              type="button"
              onClick={() => setViewMode("diff")}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === "diff"
                  ? "bg-white text-zinc-900 shadow-xs dark:bg-zinc-900 dark:text-zinc-100"
                  : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              }`}
            >
              Compare Changes
            </button>
            <button
              type="button"
              onClick={() => setViewMode("clean")}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === "clean"
                  ? "bg-white text-zinc-900 shadow-xs dark:bg-zinc-900 dark:text-zinc-100"
                  : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              }`}
            >
              Clean Result
            </button>
          </div>
        </div>

        <div className="cadence-scroll flex-1 overflow-y-auto px-6 py-5 font-serif text-[16px] leading-[1.75] text-zinc-900 dark:text-zinc-100">
          {viewMode === "clean" ? (
            <div className="whitespace-pre-wrap">{rewrite.rewrittenText}</div>
          ) : (
            <div className="whitespace-pre-wrap">
              {diffTokens.map((token, idx) => {
                if (token.type === "equal") {
                  return <React.Fragment key={idx}>{token.value}</React.Fragment>;
                }
                if (token.type === "remove") {
                  return (
                    <del
                      key={idx}
                      className="rounded bg-red-100/80 px-0.5 text-red-900 line-through decoration-red-500/80 dark:bg-red-950/60 dark:text-red-300"
                    >
                      {token.value}
                    </del>
                  );
                }
                return (
                  <ins
                    key={idx}
                    className="rounded bg-blue-100/80 px-0.5 text-blue-950 no-underline dark:bg-blue-950/70 dark:text-blue-200"
                  >
                    {token.value}
                  </ins>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-zinc-200 px-6 py-4 dark:border-zinc-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-200 px-4 py-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 whitespace-nowrap shrink-0 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onApply(rewrite.rewrittenText)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1E40AF] whitespace-nowrap shrink-0"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            Replace Draft
          </button>
        </div>
      </div>
    </div>
  );
};
