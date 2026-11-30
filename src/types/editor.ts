export type IssueCategory = "grammar" | "style" | "tone";
export type IssueFilter = "all" | IssueCategory;

export type TargetTone = "neutral" | "professional" | "friendly" | "direct" | "academic";
export type TargetAudience = "general" | "executive" | "technical" | "casual";
export type WritingLanguage = "auto" | "en-US" | "en-GB" | "zh-CN" | "zh-TW";

export type AIEngineMode = "auto" | "local" | "cloud";
export type ActiveEngineSource = "local" | "cloud";
export type LocalAIStatus = "checking" | "ready" | "downloadable" | "downloading" | "unsupported";

export const LANGUAGE_LABELS: Record<WritingLanguage, string> = {
  auto: "Auto-detect",
  "en-US": "English (US)",
  "en-GB": "English (UK)",
  "zh-CN": "简体中文",
  "zh-TW": "繁體中文",
};

export interface WritingIssue {
  id: string;
  start: number;
  end: number;
  originalText: string;
  replacement: string;
  category: IssueCategory;
  shortLabel: string;
  explanation: string;
}

export interface AnalysisResult {
  detectedTone: string;
  toneSummary: string;
  issues: WritingIssue[];
}

export interface RewriteResult {
  rewrittenText: string;
  summary: string;
}

export interface WritingGoals {
  tone: TargetTone;
  audience: TargetAudience;
  language: WritingLanguage;
}

export interface DraftDocument {
  id: string;
  title: string;
  content: string;
  updatedAt: number;
  goals: WritingGoals;
}

export interface EditorStats {
  words: number;
  cjkChars: number;
  isPrimaryCJK: boolean;
  characters: number;
  sentences: number;
  readingTimeLabel: string;
  readabilityLabel: string;
}
