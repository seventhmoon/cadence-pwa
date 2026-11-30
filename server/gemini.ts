import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

export type IssueCategory = "grammar" | "style" | "tone";
export type TargetTone = "neutral" | "professional" | "friendly" | "direct" | "academic";
export type TargetAudience = "general" | "executive" | "technical" | "casual";
export type WritingLanguage = "auto" | "en-US" | "en-GB" | "zh-CN" | "zh-TW";

export interface RawIssue {
  originalText: string;
  contextBefore: string;
  replacement: string;
  category: IssueCategory;
  shortLabel: string;
  explanation: string;
}

export interface ResolvedIssue {
  id: string;
  start: number;
  end: number;
  originalText: string;
  replacement: string;
  category: IssueCategory;
  shortLabel: string;
  explanation: string;
}

export interface AnalyzeRequest {
  text: string;
  tone: TargetTone;
  audience: TargetAudience;
  language: WritingLanguage;
}

export interface AnalyzeResponse {
  detectedTone: string;
  toneSummary: string;
  issues: ResolvedIssue[];
}

export interface RewriteResponse {
  rewrittenText: string;
  summary: string;
}

const MODEL_NAME = "gemini-4-hydrogen";

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    const err = new Error(
      "Gemini API key is missing. Add GEMINI_API_KEY in Settings > Secrets."
    ) as Error & { status?: number };
    err.status = 500;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function getErrorStatus(error: unknown): number {
  if (error && typeof error === "object") {
    const candidate = error as { status?: number; code?: number };
    if (typeof candidate.status === "number") return candidate.status;
    if (typeof candidate.code === "number") return candidate.code;
  }
  return 500;
}

async function withRetry<T>(operation: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      const status = getErrorStatus(error);
      const isRetryable = status === 429 || status === 503 || status === 500;
      if (!isRetryable || attempt === maxRetries) {
        throw error;
      }
      const delayMs = 350 * Math.pow(2, attempt) + Math.floor(Math.random() * 150);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

function getLanguageGuidance(language: WritingLanguage): string {
  switch (language) {
    case "en-US":
      return [
        "Language & variant: US English.",
        "Return all `shortLabel`, `explanation`, `detectedTone`, and `toneSummary` fields in English.",
      ].join(" ");
    case "en-GB":
      return [
        "Language & variant: UK English (flag US spellings as grammar issues).",
        "Return all `shortLabel`, `explanation`, `detectedTone`, and `toneSummary` fields in English.",
      ].join(" ");
    case "zh-CN":
      return [
        "Language & variant: Simplified Chinese (简体中文).",
        "Check specifically for Chinese writing issues: 错别字, 的/地/得 usage, 量词搭配, 标点符号规范 (full-width Chinese punctuation vs misused half-width punctuation), 语病/搭配不当, 冗长或口语化表达, and tone alignment.",
        "Use Simplified Chinese characters in all `replacement` strings, and write `shortLabel`, `explanation`, `detectedTone`, and `toneSummary` in concise, natural Simplified Chinese.",
      ].join(" ");
    case "zh-TW":
      return [
        "Language & variant: Traditional Chinese (繁體中文, Taiwan standard usage and terminology).",
        "Check specifically for Chinese writing issues: 錯別字, 的/地/得 usage, 量詞搭配, 全形標點符號規範, 語病/詞語搭配不當, 冗贅或口語化表達, and tone alignment.",
        "Use Traditional Chinese characters in all `replacement` strings, and write `shortLabel`, `explanation`, `detectedTone`, and `toneSummary` in concise, natural Traditional Chinese.",
      ].join(" ");
    case "auto":
    default:
      return [
        "Language & variant: Auto-detect from the input text.",
        "If the text is in Simplified Chinese, apply Simplified Chinese proofing rules (错别字, 的/地/得, 标点, 语病, 语体风格) and respond in Simplified Chinese.",
        "If the text is in Traditional Chinese, apply Traditional Chinese proofing rules (錯別字, 的/地/得, 標點, 語病, 語體風格) and respond in Traditional Chinese.",
        "If the text is in English or another language, proofread in that language and write `shortLabel`, `explanation`, `detectedTone`, and `toneSummary` in the same language as the input text.",
      ].join(" ");
  }
}

function resolveIssuesToOffsets(text: string, rawIssues: RawIssue[]): ResolvedIssue[] {
  const occupied: Array<{ start: number; end: number }> = [];
  const resolved: ResolvedIssue[] = [];

  const overlapsExisting = (start: number, end: number) =>
    occupied.some((range) => start < range.end && end > range.start);

  const findNextAvailable = (needle: string, searchFrom = 0): number => {
    if (!needle) return -1;
    let idx = text.indexOf(needle, searchFrom);
    while (idx !== -1) {
      if (!overlapsExisting(idx, idx + needle.length)) {
        return idx;
      }
      idx = text.indexOf(needle, idx + 1);
    }
    return -1;
  };

  for (let i = 0; i < rawIssues.length; i++) {
    const item = rawIssues[i];
    if (!item || typeof item.originalText !== "string") continue;

    const originalText = item.originalText;
    const replacement = typeof item.replacement === "string" ? item.replacement : "";

    if (originalText.length === 0 || originalText === replacement) continue;

    let start = -1;
    const contextBefore = typeof item.contextBefore === "string" ? item.contextBefore : "";

    if (contextBefore.length > 0) {
      const combined = contextBefore + originalText;
      const combinedIdx = text.indexOf(combined);
      if (combinedIdx !== -1) {
        const candidateStart = combinedIdx + contextBefore.length;
        if (!overlapsExisting(candidateStart, candidateStart + originalText.length)) {
          start = candidateStart;
        }
      }
    }

    if (start === -1) {
      start = findNextAvailable(originalText);
    }

    if (start === -1) continue;

    const end = start + originalText.length;
    if (text.slice(start, end) !== originalText) continue;

    const validCategory: IssueCategory =
      item.category === "grammar" || item.category === "style" || item.category === "tone"
        ? item.category
        : "style";

    occupied.push({ start, end });
    resolved.push({
      id: `issue-${start}-${end}-${i}`,
      start,
      end,
      originalText,
      replacement,
      category: validCategory,
      shortLabel: (item.shortLabel || "Suggestion").trim().slice(0, 48),
      explanation: (item.explanation || "").trim().slice(0, 240),
    });
  }

  return resolved.sort((a, b) => a.start - b.start);
}

export async function analyzeText(input: AnalyzeRequest): Promise<AnalyzeResponse> {
  const ai = getGeminiClient();

  const systemInstruction = [
    "You are an expert multilingual copy editor and writing assistant.",
    "Analyze the provided text for grammar, spelling/character errors, punctuation, style/clarity, and tone improvements.",
    `Target tone: ${input.tone}. Target audience: ${input.audience}.`,
    getLanguageGuidance(input.language),
    "Strict rules:",
    "1. Every issue's `originalText` MUST be an exact, verbatim substring of the input text (matching characters, capitalization, and punctuation exactly).",
    "2. Provide `contextBefore` with the exact 4 to 18 characters immediately preceding `originalText` (or empty string if at the start of the text) so occurrences are uniquely anchored.",
    "3. Keep `originalText` concise (a word, phrase, or short clause—never the entire paragraph unless strictly necessary) so highlights stay crisp.",
    "4. Do not overlap issues. Do not invent errors in already clean prose; if the text is clean, return an empty issues array.",
    "5. Categorize each issue strictly using the English enum key:",
    "   - 'grammar': spelling/typos/错别字, subject-verb agreement, tense, 的/地/得, punctuation, missing/wrong articles or measure words, variant spelling mismatches.",
    "   - 'style': wordiness/冗长, redundancy, passive voice, unclear phrasing/语病, weak verbs, run-on clauses.",
    "   - 'tone': phrasing that clashes with the target tone or audience (e.g., overly abrupt, tentative hedging, overly casual/口语化, or stiff).",
    "6. Keep `shortLabel` concise (2-4 words in English, or 2-6 characters in Chinese).",
    "7. Keep `explanation` to 1 clear, helpful sentence.",
    "8. Keep `detectedTone` concise (1-2 words in English, or 2-4 characters in Chinese) and `toneSummary` to 1 concise sentence.",
  ].join("\n");

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Analyze the following text:\n\n<<<TEXT>>>\n${input.text}\n<<<END>>>`,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            detectedTone: {
              type: Type.STRING,
              description: "Concise label describing the detected tone of the text.",
            },
            toneSummary: {
              type: Type.STRING,
              description: "One concise sentence describing how the writing currently reads.",
            },
            issues: {
              type: Type.ARRAY,
              description: "List of non-overlapping grammar, style, and tone suggestions.",
              items: {
                type: Type.OBJECT,
                properties: {
                  originalText: {
                    type: Type.STRING,
                    description: "Exact verbatim substring from the input text to replace.",
                  },
                  contextBefore: {
                    type: Type.STRING,
                    description: "Exact 4-18 characters immediately preceding originalText.",
                  },
                  replacement: {
                    type: Type.STRING,
                    description: "Suggested replacement text (empty string if suggesting deletion).",
                  },
                  category: {
                    type: Type.STRING,
                    description: "One of: grammar, style, tone.",
                  },
                  shortLabel: {
                    type: Type.STRING,
                    description: "Concise label for the issue in the text's language.",
                  },
                  explanation: {
                    type: Type.STRING,
                    description: "One short sentence explaining why the suggestion improves the writing.",
                  },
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
        },
      },
    })
  );

  const rawJson = (response.text ?? "{}").trim();
  const parsed = JSON.parse(rawJson) as {
    detectedTone?: string;
    toneSummary?: string;
    issues?: RawIssue[];
  };

  const issues = resolveIssuesToOffsets(input.text, Array.isArray(parsed.issues) ? parsed.issues : []);

  return {
    detectedTone: (parsed.detectedTone || "Neutral").trim(),
    toneSummary: (parsed.toneSummary || "Your draft is ready for review.").trim(),
    issues,
  };
}

export async function rewriteText(input: AnalyzeRequest): Promise<RewriteResponse> {
  const ai = getGeminiClient();

  const systemInstruction = [
    "You are a senior multilingual editor rewriting a draft to improve grammar, clarity, and alignment with the requested tone and audience.",
    `Target tone: ${input.tone}. Target audience: ${input.audience}.`,
    getLanguageGuidance(input.language),
    "Preserve all facts, names, dates, numbers, and paragraph breaks from the original text.",
    "Preserve the original language (or convert to Simplified/Traditional Chinese if explicitly selected).",
    "Do not add fabricated claims or unnecessary fluff. Keep the writer's intent intact while making the prose crisp and natural.",
  ].join("\n");

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Rewrite the following text:\n\n<<<TEXT>>>\n${input.text}\n<<<END>>>`,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            rewrittenText: {
              type: Type.STRING,
              description: "The polished full rewrite preserving paragraph structure.",
            },
            summary: {
              type: Type.STRING,
              description: "One brief sentence summarizing the main improvements made, in the same language as the rewritten text.",
            },
          },
          required: ["rewrittenText", "summary"],
        },
      },
    })
  );

  const rawJson = (response.text ?? "{}").trim();
  const parsed = JSON.parse(rawJson) as {
    rewrittenText?: string;
    summary?: string;
  };

  return {
    rewrittenText: parsed.rewrittenText ?? input.text,
    summary: (parsed.summary || "Polished grammar, clarity, and tone.").trim(),
  };
}
