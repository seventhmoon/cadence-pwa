import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, Download, Moon, Sun } from "lucide-react";
import { DraftsDrawer } from "./components/DraftsDrawer";
import { GuideModal } from "./components/GuideModal";
import { HighlightEditor } from "./components/HighlightEditor";
import { OfflineIndicator } from "./components/OfflineIndicator";
import { PWAInstallButton } from "./components/PWAInstallButton";
import { RewriteModal } from "./components/RewriteModal";
import { SuggestionsPanel } from "./components/SuggestionsPanel";
import { SAMPLE_PRESETS, type SamplePreset } from "./data/samples";
import { useOnlineStatus } from "./hooks/useOnlineStatus";
import {
  analyzeTextLocally,
  checkLocalAIAvailability,
  downloadLocalModel,
  rewriteTextLocally,
} from "./services/localAI";
import type {
  ActiveEngineSource,
  AIEngineMode,
  AnalysisResult,
  DraftDocument,
  IssueFilter,
  LocalAIStatus,
  RewriteResult,
  TargetAudience,
  TargetTone,
  WritingGoals,
  WritingIssue,
  WritingLanguage,
} from "./types/editor";
import {
  applyIssueToText,
  applyMultipleIssues,
  computeEditorStats,
} from "./utils/textStats";

const STORAGE_KEY = "cadence_drafts_v1";
const THEME_KEY = "cadence_theme_v1";
const ENGINE_KEY = "cadence_engine_v1";

function createInitialDrafts(): DraftDocument[] {
  const first = SAMPLE_PRESETS[0];
  return [
    {
      id: "draft-initial",
      title: first.title,
      content: first.content,
      updatedAt: Date.now(),
      goals: { ...first.goals },
    },
  ];
}

function normalizeDraftGoals(rawGoals: Record<string, unknown> | undefined): WritingGoals {
  const tone = (rawGoals?.tone as TargetTone) || "professional";
  const audience = (rawGoals?.audience as TargetAudience) || "general";
  let language = rawGoals?.language as WritingLanguage | undefined;

  if (!language) {
    if (rawGoals?.dialect === "UK") {
      language = "en-GB";
    } else if (rawGoals?.dialect === "US") {
      language = "en-US";
    } else {
      language = "auto";
    }
  }

  return { tone, audience, language };
}

function loadDrafts(): DraftDocument[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialDrafts();
    const parsed = JSON.parse(raw) as Array<
      Omit<DraftDocument, "goals"> & { goals?: Record<string, unknown> }
    >;
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.map((d) => ({
        ...d,
        goals: normalizeDraftGoals(d.goals),
      }));
    }
    return createInitialDrafts();
  } catch {
    return createInitialDrafts();
  }
}

function loadEngineMode(): AIEngineMode {
  try {
    const saved = localStorage.getItem(ENGINE_KEY);
    if (saved === "auto" || saved === "local" || saved === "cloud") {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return "auto";
}

export default function App() {
  const isOnline = useOnlineStatus();

  const [drafts, setDrafts] = useState<DraftDocument[]>(loadDrafts);
  const [activeDraftId, setActiveDraftId] = useState<string>(() => loadDrafts()[0].id);

  const [engineMode, setEngineMode] = useState<AIEngineMode>(loadEngineMode);
  const [localAIStatus, setLocalAIStatus] = useState<LocalAIStatus>("checking");
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const [activeEngine, setActiveEngine] = useState<ActiveEngineSource | null>(null);

  const [issues, setIssues] = useState<WritingIssue[]>([]);
  const [detectedTone, setDetectedTone] = useState<string | null>(null);
  const [toneSummary, setToneSummary] = useState<string | null>(null);
  const [activeIssueId, setActiveIssueId] = useState<string | null>(null);
  const [filter, setFilter] = useState<IssueFilter>("all");

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const [isRewriting, setIsRewriting] = useState(false);
  const [rewritePreview, setRewritePreview] = useState<RewriteResult | null>(null);

  const [drawerMode, setDrawerMode] = useState<"drafts" | "samples" | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);
  const [editorFont, setEditorFont] = useState<"serif" | "sans">("serif");
  const [undoStack, setUndoStack] = useState<string[]>([]);

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === "dark") return true;
      if (saved === "light") return false;
      return window.matchMedia("(prefers-color-scheme: dark)").matches;
    } catch {
      return false;
    }
  });

  const abortControllerRef = useRef<AbortController | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const skipNextAutoAnalyzeRef = useRef(false);

  const activeDraft = useMemo(
    () => drafts.find((d) => d.id === activeDraftId) ?? drafts[0],
    [drafts, activeDraftId]
  );

  // Detect Chrome Built-in AI Prompt API (Gemini Nano) availability on load
  useEffect(() => {
    let active = true;
    void checkLocalAIAvailability().then((status) => {
      if (active) setLocalAIStatus(status);
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist engine selection
  useEffect(() => {
    try {
      localStorage.setItem(ENGINE_KEY, engineMode);
    } catch {
      // Ignore storage errors
    }
  }, [engineMode]);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add("dark");
      localStorage.setItem(THEME_KEY, "dark");
    } else {
      root.classList.remove("dark");
      localStorage.setItem(THEME_KEY, "light");
    }
  }, [isDark]);

  // Persist drafts in localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(drafts));
    } catch {
      // Ignore quota errors gracefully
    }
  }, [drafts]);

  const stats = useMemo(() => computeEditorStats(activeDraft.content), [activeDraft.content]);

  const resolveEffectiveEngine = useCallback((): ActiveEngineSource | null => {
    if (engineMode === "local") {
      return localAIStatus === "ready" ? "local" : null;
    }
    if (engineMode === "cloud") {
      return isOnline ? "cloud" : null;
    }
    // Auto mode: Cloud when online for full depth; seamlessly switch to local Gemini Nano offline
    if (isOnline) return "cloud";
    if (localAIStatus === "ready") return "local";
    return null;
  }, [engineMode, localAIStatus, isOnline]);

  const canProofNow = resolveEffectiveEngine() !== null;

  const updateActiveDraft = useCallback(
    (updater: (draft: DraftDocument) => DraftDocument) => {
      setDrafts((prev) =>
        prev.map((d) => (d.id === activeDraft.id ? updater(d) : d))
      );
    },
    [activeDraft.id]
  );

  const runAnalysis = useCallback(
    async (textToCheck: string, goals: WritingGoals) => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }

      if (!textToCheck.trim()) {
        setIssues([]);
        setDetectedTone(null);
        setToneSummary(null);
        setActiveEngine(null);
        setAnalysisError(null);
        setIsAnalyzing(false);
        return;
      }

      const chosenEngine = resolveEffectiveEngine();
      if (!chosenEngine) {
        setIsAnalyzing(false);
        return;
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;
      setIsAnalyzing(true);
      setAnalysisError(null);

      try {
        let data: AnalysisResult;
        if (chosenEngine === "local") {
          data = await analyzeTextLocally(textToCheck, goals, controller.signal);
        } else {
          const res = await fetch("/api/analyze", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              text: textToCheck,
              tone: goals.tone,
              audience: goals.audience,
              language: goals.language,
            }),
            signal: controller.signal,
          });

          const json = (await res.json()) as AnalysisResult & { error?: string };
          if (!res.ok) {
            throw new Error(json.error || `Request failed (${res.status})`);
          }
          data = json;
        }

        setIssues(data.issues ?? []);
        setDetectedTone(data.detectedTone ?? null);
        setToneSummary(data.toneSummary ?? null);
        setActiveEngine(chosenEngine);
        setActiveIssueId(null);
      } catch (err) {
        if ((err as Error).name === "AbortError") {
          return;
        }
        setAnalysisError(
          err instanceof Error ? err.message : "Could not analyze text right now."
        );
      } finally {
        if (abortControllerRef.current === controller) {
          setIsAnalyzing(false);
        }
      }
    },
    [resolveEffectiveEngine]
  );

  // Schedule debounced analysis whenever content, goals, or active engine changes
  useEffect(() => {
    if (skipNextAutoAnalyzeRef.current) {
      skipNextAutoAnalyzeRef.current = false;
      return;
    }

    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }

    if (!activeDraft.content.trim()) {
      setIssues([]);
      setDetectedTone(null);
      setToneSummary(null);
      setActiveEngine(null);
      setAnalysisError(null);
      setIsAnalyzing(false);
      return;
    }

    debounceTimerRef.current = window.setTimeout(() => {
      void runAnalysis(activeDraft.content, activeDraft.goals);
    }, 750);

    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, [activeDraft.id, activeDraft.content, activeDraft.goals, runAnalysis]);

  const handleDownloadLocalModel = async () => {
    setLocalAIStatus("downloading");
    setDownloadProgress(0);
    setAnalysisError(null);
    try {
      const nextStatus = await downloadLocalModel((pct) => setDownloadProgress(pct));
      setLocalAIStatus(nextStatus);
      setDownloadProgress(null);
      if (nextStatus === "ready" && activeDraft.content.trim()) {
        void runAnalysis(activeDraft.content, activeDraft.goals);
      }
    } catch (err) {
      const fallbackStatus = await checkLocalAIAvailability();
      setLocalAIStatus(fallbackStatus);
      setDownloadProgress(null);
      setAnalysisError(
        err instanceof Error ? err.message : "Could not download Gemini Nano model."
      );
    }
  };

  const handleTextChange = (
    nextText: string,
    options?: { immediate?: boolean; composing?: boolean }
  ) => {
    const immediate = options?.immediate ?? false;
    const composing = options?.composing ?? false;

    if (composing) {
      skipNextAutoAnalyzeRef.current = true;
    }

    if (nextText !== activeDraft.content) {
      setIssues([]);
      setActiveIssueId(null);
      updateActiveDraft((d) => ({
        ...d,
        content: nextText,
        updatedAt: Date.now(),
      }));
    }

    if (immediate && !composing) {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      skipNextAutoAnalyzeRef.current = true;
      debounceTimerRef.current = window.setTimeout(() => {
        void runAnalysis(nextText, activeDraft.goals);
      }, 150);
    }
  };

  const handleApplyIssue = (issueId: string) => {
    const previous = activeDraft.content;
    const { nextText, nextIssues } = applyIssueToText(previous, issues, issueId);
    if (nextText === previous) return;

    setUndoStack((stack) => [...stack.slice(-39), previous]);
    skipNextAutoAnalyzeRef.current = true;
    setIssues(nextIssues);
    setActiveIssueId(null);
    updateActiveDraft((d) => ({
      ...d,
      content: nextText,
      updatedAt: Date.now(),
    }));
  };

  const handleDismissIssue = (issueId: string) => {
    setIssues((prev) => prev.filter((item) => item.id !== issueId));
    if (activeIssueId === issueId) {
      setActiveIssueId(null);
    }
  };

  const handleApplyAllFiltered = () => {
    const targetIds = new Set(
      (filter === "all" ? issues : issues.filter((i) => i.category === filter)).map(
        (i) => i.id
      )
    );
    if (targetIds.size === 0) return;

    const previous = activeDraft.content;
    const { nextText, nextIssues } = applyMultipleIssues(previous, issues, targetIds);
    setUndoStack((stack) => [...stack.slice(-39), previous]);
    skipNextAutoAnalyzeRef.current = true;
    setIssues(nextIssues);
    setActiveIssueId(null);
    updateActiveDraft((d) => ({
      ...d,
      content: nextText,
      updatedAt: Date.now(),
    }));
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((stack) => stack.slice(0, -1));
    setIssues([]);
    setActiveIssueId(null);
    updateActiveDraft((d) => ({
      ...d,
      content: previous,
      updatedAt: Date.now(),
    }));
  };

  const handleGoalChange = <K extends keyof WritingGoals>(key: K, value: WritingGoals[K]) => {
    const nextGoals = { ...activeDraft.goals, [key]: value };
    updateActiveDraft((d) => ({
      ...d,
      goals: nextGoals,
      updatedAt: Date.now(),
    }));
  };

  const handleOpenRewrite = async () => {
    const chosenEngine = resolveEffectiveEngine();
    if (!activeDraft.content.trim() || !chosenEngine) return;
    setIsRewriting(true);
    setAnalysisError(null);

    try {
      let data: RewriteResult;
      if (chosenEngine === "local") {
        data = await rewriteTextLocally(activeDraft.content, activeDraft.goals);
      } else {
        const res = await fetch("/api/rewrite", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: activeDraft.content,
            tone: activeDraft.goals.tone,
            audience: activeDraft.goals.audience,
            language: activeDraft.goals.language,
          }),
        });

        const json = (await res.json()) as RewriteResult & { error?: string };
        if (!res.ok) {
          throw new Error(json.error || `Rewrite failed (${res.status})`);
        }
        data = json;
      }

      setRewritePreview(data);
    } catch (err) {
      setAnalysisError(
        err instanceof Error ? err.message : "Could not generate polished rewrite."
      );
    } finally {
      setIsRewriting(false);
    }
  };

  const handleApplyRewrite = (rewrittenText: string) => {
    setUndoStack((stack) => [...stack.slice(-39), activeDraft.content]);
    setRewritePreview(null);
    setIssues([]);
    setActiveIssueId(null);
    updateActiveDraft((d) => ({
      ...d,
      content: rewrittenText,
      updatedAt: Date.now(),
    }));
  };

  const handleCopyText = async () => {
    if (!activeDraft.content) return;
    try {
      await navigator.clipboard.writeText(activeDraft.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API fallback ignored if denied
    }
  };

  const handleCreateDraft = () => {
    const newDraft: DraftDocument = {
      id: `draft-${Date.now()}`,
      title: "Untitled draft",
      content: "",
      updatedAt: Date.now(),
      goals: { ...activeDraft.goals },
    };
    setDrafts((prev) => [newDraft, ...prev]);
    setActiveDraftId(newDraft.id);
    setIssues([]);
    setDetectedTone(null);
    setToneSummary(null);
    setActiveEngine(null);
    setUndoStack([]);
  };

  const handleDeleteDraft = (id: string) => {
    setDrafts((prev) => {
      if (prev.length <= 1) return prev;
      const remaining = prev.filter((d) => d.id !== id);
      if (id === activeDraftId) {
        setActiveDraftId(remaining[0].id);
        setIssues([]);
        setUndoStack([]);
      }
      return remaining;
    });
  };

  const handleLoadSample = (sample: SamplePreset) => {
    const nextDraft: DraftDocument = {
      id: `draft-${Date.now()}`,
      title: sample.title,
      content: sample.content,
      updatedAt: Date.now(),
      goals: { ...sample.goals },
    };
    setDrafts((prev) => [nextDraft, ...prev]);
    setActiveDraftId(nextDraft.id);
    setIssues([]);
    setUndoStack([]);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF9F7] text-[#18181B] dark:bg-[#111215] dark:text-[#F4F4F5]">
      {/* Top Bar Contract: 3 clean zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-zinc-200/90 bg-[#FAF9F7]/95 backdrop-blur-sm dark:border-zinc-800/90 dark:bg-[#111215]/95">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Single-element brand wordmark */}
          <a
            href="#editor"
            onClick={(e) => {
              e.preventDefault();
              setDrawerMode(null);
              setShowGuide(false);
            }}
            className="text-lg font-bold tracking-tight text-zinc-900 whitespace-nowrap shrink-0 dark:text-zinc-100"
          >
            Cadence
          </a>

          {/* Zone 2: 4 concise single-line text nav links */}
          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-6 text-sm font-medium text-zinc-600 md:flex dark:text-zinc-400"
          >
            <button
              type="button"
              onClick={() => {
                setDrawerMode(null);
                setShowGuide(false);
              }}
              className="text-zinc-900 underline decoration-zinc-400 underline-offset-4 transition-colors hover:text-zinc-900 whitespace-nowrap shrink-0 dark:text-zinc-100 dark:decoration-zinc-500"
            >
              Editor
            </button>
            <button
              type="button"
              onClick={() => setDrawerMode("drafts")}
              className="transition-colors hover:text-zinc-900 hover:underline hover:underline-offset-4 whitespace-nowrap shrink-0 dark:hover:text-zinc-100"
            >
              Drafts
            </button>
            <button
              type="button"
              onClick={() => setDrawerMode("samples")}
              className="transition-colors hover:text-zinc-900 hover:underline hover:underline-offset-4 whitespace-nowrap shrink-0 dark:hover:text-zinc-100"
            >
              Samples
            </button>
            <button
              type="button"
              onClick={() => setShowGuide(true)}
              className="transition-colors hover:text-zinc-900 hover:underline hover:underline-offset-4 whitespace-nowrap shrink-0 dark:hover:text-zinc-100"
            >
              Guide
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => void handleCopyText()}
              disabled={!activeDraft.content}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1E40AF] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy Text
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Workspace Goal & Engine Toolbar */}
      <div className="border-b border-zinc-200/80 bg-[#FAF9F7] dark:border-zinc-800/80 dark:bg-[#111215]">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <label className="inline-flex items-center gap-2 text-zinc-500 dark:text-zinc-400">
              <span>Tone</span>
              <select
                value={activeDraft.goals.tone}
                onChange={(e) => handleGoalChange("tone", e.target.value as TargetTone)}
                className="rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-900 transition-colors hover:border-zinc-300 dark:border-zinc-700 dark:bg-[#17181C] dark:text-zinc-100"
              >
                <option value="neutral">Neutral</option>
                <option value="professional">Professional</option>
                <option value="friendly">Friendly</option>
                <option value="direct">Direct</option>
                <option value="academic">Academic</option>
              </select>
            </label>

            <label className="inline-flex items-center gap-2 text-zinc-500 dark:text-zinc-400">
              <span>Audience</span>
              <select
                value={activeDraft.goals.audience}
                onChange={(e) => handleGoalChange("audience", e.target.value as TargetAudience)}
                className="rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-900 transition-colors hover:border-zinc-300 dark:border-zinc-700 dark:bg-[#17181C] dark:text-zinc-100"
              >
                <option value="general">General</option>
                <option value="executive">Executive</option>
                <option value="technical">Technical</option>
                <option value="casual">Casual</option>
              </select>
            </label>

            <label className="inline-flex items-center gap-2 text-zinc-500 dark:text-zinc-400">
              <span>Language</span>
              <select
                value={activeDraft.goals.language}
                onChange={(e) => handleGoalChange("language", e.target.value as WritingLanguage)}
                className="rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-900 transition-colors hover:border-zinc-300 dark:border-zinc-700 dark:bg-[#17181C] dark:text-zinc-100"
              >
                <option value="auto">Auto-detect</option>
                <option value="en-US">English (US)</option>
                <option value="en-GB">English (UK)</option>
                <option value="zh-CN">简体中文</option>
                <option value="zh-TW">繁體中文</option>
              </select>
            </label>

            <label className="inline-flex items-center gap-2 text-zinc-500 dark:text-zinc-400">
              <span>Engine</span>
              <select
                value={engineMode}
                onChange={(e) => setEngineMode(e.target.value as AIEngineMode)}
                className="rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-900 transition-colors hover:border-zinc-300 dark:border-zinc-700 dark:bg-[#17181C] dark:text-zinc-100"
              >
                <option value="auto">Auto (Cloud + Offline Nano)</option>
                <option value="local">
                  Local (Gemini Nano{localAIStatus === "ready" ? " · Ready" : ""})
                </option>
                <option value="cloud">Cloud</option>
              </select>
            </label>

            {(localAIStatus === "downloadable" || localAIStatus === "downloading") && (
              <button
                type="button"
                onClick={() => void handleDownloadLocalModel()}
                disabled={localAIStatus === "downloading"}
                className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 transition-colors hover:bg-zinc-50 disabled:opacity-60 whitespace-nowrap shrink-0 dark:border-zinc-700 dark:bg-[#17181C] dark:text-zinc-100 dark:hover:bg-zinc-800"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                {localAIStatus === "downloading"
                  ? `Downloading Nano${downloadProgress !== null ? ` ${downloadProgress}%` : "…"}`
                  : "Download Local Model"}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* Mobile quick links to Drafts / Samples */}
            <div className="flex items-center gap-1 md:hidden">
              <button
                type="button"
                onClick={() => setDrawerMode("drafts")}
                className="rounded-md px-2.5 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-200/60 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Drafts
              </button>
              <button
                type="button"
                onClick={() => setDrawerMode("samples")}
                className="rounded-md px-2.5 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-200/60 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Samples
              </button>
            </div>

            <PWAInstallButton />

            <button
              type="button"
              onClick={() => setIsDark((prev) => !prev)}
              aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 whitespace-nowrap shrink-0 dark:border-zinc-700 dark:bg-[#17181C] dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              {isDark ? (
                <>
                  <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                  Light
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                  Dark
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Main Two-Column Editorial Workspace */}
      <main
        id="editor"
        className="mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_390px] lg:px-8"
      >
        <HighlightEditor
          title={activeDraft.title}
          onTitleChange={(nextTitle) =>
            updateActiveDraft((d) => ({ ...d, title: nextTitle, updatedAt: Date.now() }))
          }
          text={activeDraft.content}
          onTextChange={handleTextChange}
          issues={issues}
          activeIssueId={activeIssueId}
          onSelectIssue={setActiveIssueId}
          onApplyIssue={handleApplyIssue}
          onDismissIssue={handleDismissIssue}
          canUndo={undoStack.length > 0}
          onUndo={handleUndo}
          stats={stats}
          editorFont={editorFont}
          onToggleFont={() => setEditorFont((f) => (f === "serif" ? "sans" : "serif"))}
          isAnalyzing={isAnalyzing}
        />

        <SuggestionsPanel
          issues={issues}
          activeIssueId={activeIssueId}
          filter={filter}
          onFilterChange={setFilter}
          onSelectIssue={setActiveIssueId}
          onApplyIssue={handleApplyIssue}
          onDismissIssue={handleDismissIssue}
          onApplyAllFiltered={handleApplyAllFiltered}
          onRecheck={() => void runAnalysis(activeDraft.content, activeDraft.goals)}
          onOpenRewrite={() => void handleOpenRewrite()}
          detectedTone={detectedTone}
          toneSummary={toneSummary}
          activeEngine={activeEngine}
          engineMode={engineMode}
          localAIStatus={localAIStatus}
          downloadProgress={downloadProgress}
          onDownloadLocalModel={() => void handleDownloadLocalModel()}
          onSwitchToCloud={() => setEngineMode("cloud")}
          canProofNow={canProofNow}
          isAnalyzing={isAnalyzing}
          isRewriting={isRewriting}
          error={analysisError}
          isOnline={isOnline}
          hasText={activeDraft.content.trim().length > 0}
        />
      </main>

      {/* Modals & Drawers */}
      {rewritePreview && (
        <RewriteModal
          originalText={activeDraft.content}
          rewrite={rewritePreview}
          goals={activeDraft.goals}
          onApply={handleApplyRewrite}
          onClose={() => setRewritePreview(null)}
        />
      )}

      {drawerMode && (
        <DraftsDrawer
          mode={drawerMode}
          drafts={drafts}
          activeDraftId={activeDraft.id}
          onSelectDraft={(id) => {
            setActiveDraftId(id);
            setIssues([]);
            setActiveIssueId(null);
            setUndoStack([]);
          }}
          onCreateDraft={handleCreateDraft}
          onDeleteDraft={handleDeleteDraft}
          onLoadSample={handleLoadSample}
          onClose={() => setDrawerMode(null)}
        />
      )}

      {showGuide && <GuideModal onClose={() => setShowGuide(false)} />}

      <OfflineIndicator localReady={localAIStatus === "ready"} />
    </div>
  );
}
