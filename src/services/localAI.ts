import type {
  AnalysisResult,
  LocalAIStatus,
  RewriteResult,
  WritingGoals,
  WritingLanguage,
} from "../types/editor";
import { resolveIssuesToOffsets, type RawIssue } from "../utils/resolveIssues";

interface DownloadProgressEvent extends Event {
  loaded?: number;
  total?: number;
}

interface PromptMonitor {
  addEventListener: (
    type: "downloadprogress",
    listener: (e: DownloadProgressEvent) => void
  ) => void;
}

interface PromptSession {
  prompt: (
    input: string,
    options?: {
      responseConstraint?: Record<string, unknown>;
      signal?: AbortSignal;
    }
  ) => Promise<string>;
  destroy?: () => void;
}

interface LanguageModelAPI {
  availability?: (options?: Record<string, unknown>) => Promise<string>;
  capabilities?: () => Promise<{ available?: string }>;
  create: (options?: {
    initialPrompts?: Array<{ role: "system" | "user" | "assistant"; content: string }>;
    systemPrompt?: string;
    monitor?: (m: PromptMonitor) => void;
    signal?: AbortSignal;
  }) => Promise<PromptSession>;
}

function getPromptAPI(): LanguageModelAPI | null {
  const g = globalThis as unknown as {
    LanguageModel?: LanguageModelAPI;
    ai?: { languageModel?: LanguageModelAPI };
  };
  if (g.LanguageModel && typeof g.LanguageModel.create === "function") {
    return g.LanguageModel;
  }
  if (g.ai?.languageModel && typeof g.ai.languageModel.create === "function") {
    return g.ai.languageModel;
  }
  return null;
}

function mapAvailability(raw: string | undefined): LocalAIStatus {
  switch (raw) {
    case "available":
    case "readily":
      return "ready";
    case "downloadable":
    case "after-download":
      return "downloadable";
    case "downloading":
      return "downloading";
    default:
      return "unsupported";
  }
}

export async function checkLocalAIAvailability(): Promise<LocalAIStatus> {
  const api = getPromptAPI();
  if (!api) return "unsupported";

  try {
    if (typeof api.availability === "function") {
      const state = await api.availability();
      return mapAvailability(state);
    }
    if (typeof api.capabilities === "function") {
      const caps = await api.capabilities();
      return mapAvailability(caps?.available);
    }
    return "unsupported";
  } catch {
    return "unsupported";
  }
}

/**
 * Triggers downloading/initializing Gemini Nano (must be invoked from a user click gesture).
 */
export async function downloadLocalModel(
  onProgress?: (percent: number) => void
): Promise<LocalAIStatus> {
  const api = getPromptAPI();
  if (!api) return "unsupported";

  const session = await api.create({
    monitor(m) {
      m.addEventListener("downloadprogress", (e) => {
        if (typeof e.loaded === "number") {
          const ratio = e.total && e.total > 0 ? e.loaded / e.total : e.loaded;
          const pct = Math.max(0, Math.min(100, Math.round(ratio * 100)));
          onProgress?.(pct);
        }
      });
    },
  });

  session.destroy?.();
  return checkLocalAIAvailability();
}

function getLanguageRule(language: WritingLanguage): string {
  switch (language) {
    case "en-US":
      return "Use US English spelling and grammar. Write labels and explanations in English.";
    case "en-GB":
      return "Use UK English spelling and grammar. Write labels and explanations in English.";
    case "zh-CN":
      return "Proofread Simplified Chinese (错别字, 的/地/得, 标点, 语病, 语气). Write replacements, labels, and explanations in Simplified Chinese.";
    case "zh-TW":
      return "Proofread Traditional Chinese (錯別字, 的/地/得, 標點, 語病, 語氣). Write replacements, labels, and explanations in Traditional Chinese.";
    case "auto":
    default:
      return "Match the language of the input text (Simplified Chinese, Traditional Chinese, or English) for replacements, labels, and explanations.";
  }
}

const ANALYZE_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    detectedTone: { type: "string" },
    toneSummary: { type: "string" },
    issues: {
      type: "array",
      items: {
        type: "object",
        properties: {
          originalText: { type: "string" },
          contextBefore: { type: "string" },
          replacement: { type: "string" },
          category: { type: "string", enum: ["grammar", "style", "tone"] },
          shortLabel: { type: "string" },
          explanation: { type: "string" },
        },
        required: [
          "originalText",
          "contextBefore",
          "replacement",
          "category",
          "shortLabel",
          "explanation",
        ],
      },
    },
  },
  required: ["detectedTone", "toneSummary", "issues"],
};

const REWRITE_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    rewrittenText: { type: "string" },
    summary: { type: "string" },
  },
  required: ["rewrittenText", "summary"],
};

function parseModelJson<T>(raw: string): T {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;

  try {
    return JSON.parse(candidate) as T;
  } catch {
    const start = candidate.indexOf("{");
    const end = candidate.lastIndexOf("}");
    if (start !== -1 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1)) as T;
    }
    throw new Error("Local model returned an unreadable response. Try checking again.");
  }
}

async function createSessionWithSystem(
  api: LanguageModelAPI,
  systemPrompt: string,
  signal?: AbortSignal
): Promise<PromptSession> {
  try {
    return await api.create({
      initialPrompts: [{ role: "system", content: systemPrompt }],
      signal,
    });
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    // Fallback for legacy window.ai.languageModel builds using systemPrompt
    return api.create({
      systemPrompt,
      signal,
    });
  }
}

async function promptWithOptionalSchema(
  session: PromptSession,
  promptText: string,
  schema: Record<string, unknown>,
  signal?: AbortSignal
): Promise<string> {
  try {
    return await session.prompt(promptText, {
      responseConstraint: schema,
      signal,
    });
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    // Fallback if this Chrome build does not yet support responseConstraint
    return session.prompt(promptText, { signal });
  }
}

export async function analyzeTextLocally(
  text: string,
  goals: WritingGoals,
  signal?: AbortSignal
): Promise<AnalysisResult> {
  const api = getPromptAPI();
  if (!api) {
    throw new Error("Chrome Built-in AI Prompt API is not available in this browser.");
  }

  if (text.length > 6000) {
    throw new Error(
      "Draft exceeds the 6,000 character limit for local Gemini Nano. Shorten the passage or switch to Cloud."
    );
  }

  const systemPrompt = [
    "You are a concise copy editor. Return ONLY valid JSON with keys: detectedTone, toneSummary, issues.",
    `Target tone: ${goals.tone}. Target audience: ${goals.audience}.`,
    getLanguageRule(goals.language),
    "Each item in `issues` MUST have: originalText (exact verbatim substring from input), contextBefore (4-15 chars right before originalText, or empty string), replacement, category ('grammar', 'style', or 'tone'), shortLabel (concise), explanation (1 short sentence).",
    "Do not overlap issues. If the text is clean, return an empty issues array.",
  ].join("\n");

  const session = await createSessionWithSystem(api, systemPrompt, signal);

  try {
    const raw = await promptWithOptionalSchema(
      session,
      `Analyze this text and output JSON only:\n\n<<<TEXT>>>\n${text}\n<<<END>>>`,
      ANALYZE_SCHEMA,
      signal
    );

    const parsed = parseModelJson<{
      detectedTone?: string;
      toneSummary?: string;
      issues?: RawIssue[];
    }>(raw);

    const issues = resolveIssuesToOffsets(text, Array.isArray(parsed.issues) ? parsed.issues : []);

    return {
      detectedTone: (parsed.detectedTone || "Neutral").trim(),
      toneSummary: (parsed.toneSummary || "Analyzed locally on device.").trim(),
      issues,
    };
  } finally {
    session.destroy?.();
  }
}

export async function rewriteTextLocally(
  text: string,
  goals: WritingGoals,
  signal?: AbortSignal
): Promise<RewriteResult> {
  const api = getPromptAPI();
  if (!api) {
    throw new Error("Chrome Built-in AI Prompt API is not available in this browser.");
  }

  if (text.length > 6000) {
    throw new Error(
      "Draft exceeds the 6,000 character limit for local Gemini Nano rewrites. Switch to Cloud for long documents."
    );
  }

  const systemPrompt = [
    "You are a senior editor rewriting a draft to improve grammar, clarity, and tone.",
    `Target tone: ${goals.tone}. Target audience: ${goals.audience}.`,
    getLanguageRule(goals.language),
    "Preserve all facts, names, dates, numbers, and paragraph breaks.",
    "Return ONLY valid JSON with keys: rewrittenText (string) and summary (1 short sentence).",
  ].join("\n");

  const session = await createSessionWithSystem(api, systemPrompt, signal);

  try {
    const raw = await promptWithOptionalSchema(
      session,
      `Rewrite this text and output JSON only:\n\n<<<TEXT>>>\n${text}\n<<<END>>>`,
      REWRITE_SCHEMA,
      signal
    );

    const parsed = parseModelJson<{
      rewrittenText?: string;
      summary?: string;
    }>(raw);

    return {
      rewrittenText: parsed.rewrittenText ?? text,
      summary: (parsed.summary || "Polished locally with Gemini Nano.").trim(),
    };
  } finally {
    session.destroy?.();
  }
}
