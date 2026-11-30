import React from "react";
import { FilePlus2, Trash2, X } from "lucide-react";
import type { DraftDocument } from "../types/editor";
import { SAMPLE_PRESETS, type SamplePreset } from "../data/samples";
import { computeEditorStats } from "../utils/textStats";

interface DraftsDrawerProps {
  mode: "drafts" | "samples";
  drafts: DraftDocument[];
  activeDraftId: string;
  onSelectDraft: (id: string) => void;
  onCreateDraft: () => void;
  onDeleteDraft: (id: string) => void;
  onLoadSample: (sample: SamplePreset) => void;
  onClose: () => void;
}

function formatTimestamp(ts: number): string {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(ts));
}

export const DraftsDrawer: React.FC<DraftsDrawerProps> = ({
  mode,
  drafts,
  activeDraftId,
  onSelectDraft,
  onCreateDraft,
  onDeleteDraft,
  onLoadSample,
  onClose,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-md flex-col border-l border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-[#17181C]"
      >
        <div className="flex items-center justify-between gap-4 border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
          <h2 id="drawer-title" className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            {mode === "drafts" ? "Saved Drafts" : "Sample Passages"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="cadence-scroll flex-1 overflow-y-auto p-6">
          {mode === "drafts" ? (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => {
                  onCreateDraft();
                  onClose();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-[#FAF9F7] px-4 py-2.5 text-sm font-medium text-zinc-900 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
              >
                <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                New Blank Draft
              </button>

              <div className="divide-y divide-zinc-200/80 border-t border-zinc-200/80 dark:divide-zinc-800 dark:border-zinc-800">
                {drafts.map((draft) => {
                  const isCurrent = draft.id === activeDraftId;
                  const draftStats = computeEditorStats(draft.content);
                  const countLabel = draftStats.isPrimaryCJK
                    ? `${draftStats.words} 字`
                    : `${draftStats.words} words`;
                  return (
                    <div
                      key={draft.id}
                      className={`group flex items-start justify-between gap-3 py-3.5 ${
                        isCurrent ? "text-zinc-900 dark:text-zinc-100" : ""
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectDraft(draft.id);
                          onClose();
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                            {draft.title.trim() || "Untitled draft"}
                          </span>
                          {isCurrent && (
                            <span className="text-xs font-medium text-[#1D4ED8] dark:text-blue-400">
                              Open
                            </span>
                          )}
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                          {draft.content.trim() || "Empty draft"}
                        </p>
                        <div className="mt-1.5 font-mono text-[11px] tabular-nums text-zinc-400 dark:text-zinc-500">
                          {countLabel} · Updated {formatTimestamp(draft.updatedAt)}
                        </div>
                      </button>

                      {drafts.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onDeleteDraft(draft.id)}
                          aria-label={`Delete ${draft.title || "Untitled draft"}`}
                          className="rounded p-1.5 text-zinc-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                Load a sample draft to test real-time grammar, clarity, and tone highlighting across different writing contexts.
              </p>

              <div className="space-y-3">
                {SAMPLE_PRESETS.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => {
                      onLoadSample(sample);
                      onClose();
                    }}
                    className="w-full rounded-lg border border-zinc-200 bg-white p-4 text-left transition-colors hover:border-zinc-400 dark:border-zinc-800 dark:bg-[#1D1F24] dark:hover:border-zinc-600"
                  >
                    <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {sample.title}
                    </div>
                    <div className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                      {sample.subtitle}
                    </div>
                    <p className="mt-2 line-clamp-3 font-serif text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                      {sample.content}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
