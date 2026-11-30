import React from "react";
import { X } from "lucide-react";

interface GuideModalProps {
  onClose: () => void;
}

export const GuideModal: React.FC<GuideModalProps> = ({ onClose }) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-modal-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-[#17181C]"
      >
        <div className="flex items-center justify-between gap-4">
          <h2 id="guide-modal-title" className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            Proofing Guide
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guide"
            className="rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-5 text-sm">
          <div>
            <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              Underline Legend
            </h3>
            <dl className="mt-2.5 space-y-2.5 text-xs text-zinc-600 dark:text-zinc-300">
              <div className="flex items-baseline gap-3">
                <dt className="w-20 shrink-0 font-semibold text-red-700 underline decoration-red-600 decoration-2 underline-offset-4 dark:text-red-400">
                  Grammar
                </dt>
                <dd>Spelling, agreement, punctuation, verb tense, and dialect mismatches.</dd>
              </div>
              <div className="flex items-baseline gap-3">
                <dt className="w-20 shrink-0 font-semibold text-blue-700 underline decoration-blue-600 decoration-2 underline-offset-4 dark:text-blue-400">
                  Style
                </dt>
                <dd>Wordiness, passive voice, repetition, and unclear phrasing.</dd>
              </div>
              <div className="flex items-baseline gap-3">
                <dt className="w-20 shrink-0 font-semibold text-amber-700 underline decoration-amber-600 decoration-2 underline-offset-4 dark:text-amber-400">
                  Tone
                </dt>
                <dd>Delivery shifts that clash with your chosen target tone or audience.</dd>
              </div>
            </dl>
          </div>

          <div className="border-t border-zinc-200/80 pt-4 dark:border-zinc-800">
            <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              Workflow Tips
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
              <li>Paste or type directly into the canvas — highlights refresh automatically.</li>
              <li>Click any underlined phrase to open the inline quick-fix popup right at your cursor.</li>
              <li>Use Polish Draft to preview a full-passage rewrite with a word-level diff.</li>
              <li>Press Escape to dismiss an open inline popup without losing cursor position.</li>
            </ul>
          </div>

          <div className="border-t border-zinc-200/80 pt-4 dark:border-zinc-800">
            <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              Offline &amp; Local Gemini Nano
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
              <li>
                In <strong>Auto</strong> mode, Cadence uses the cloud model while online and automatically switches to Chrome’s on-device Gemini Nano when offline.
              </li>
              <li>
                Select <strong>Local (Nano)</strong> to run all proofing and rewrites 100% on-device with zero network requests (requires desktop Chrome with the Prompt API enabled).
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};
