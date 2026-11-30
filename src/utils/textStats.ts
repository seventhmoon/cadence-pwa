import type { EditorStats, WritingIssue } from "../types/editor";

const CJK_CHAR_REGEX = /[\u4E00-\u9FFF\u3400-\u4DBF\uF900-\uFAFF]/g;

function countSyllables(word: string): number {
  const cleaned = word.toLowerCase().replace(/[^a-z]/g, "");
  if (cleaned.length <= 3) return cleaned.length > 0 ? 1 : 0;
  const trimmed = cleaned.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  const matches = trimmed.match(/[aeiouy]{1,2}/g);
  return matches ? Math.max(1, matches.length) : 1;
}

export function computeEditorStats(text: string): EditorStats {
  const trimmed = text.trim();
  if (!trimmed) {
    return {
      words: 0,
      cjkChars: 0,
      isPrimaryCJK: false,
      characters: 0,
      sentences: 0,
      readingTimeLabel: "0 min read",
      readabilityLabel: "Readability —",
    };
  }

  const cjkMatches = trimmed.match(CJK_CHAR_REGEX);
  const cjkChars = cjkMatches ? cjkMatches.length : 0;
  const nonCjkText = trimmed.replace(CJK_CHAR_REGEX, " ").trim();
  const latinWords = nonCjkText
    ? nonCjkText.split(/[\s，。！？；：、“”‘’（）《》【】—…]+/).filter(Boolean)
    : [];

  const nonWhitespaceLen = trimmed.replace(/\s+/g, "").length;
  const isPrimaryCJK = cjkChars > 0 && cjkChars / Math.max(1, nonWhitespaceLen) >= 0.25;

  const words = isPrimaryCJK ? cjkChars + latinWords.length : latinWords.length + cjkChars;
  const characters = text.length;

  const sentenceMatches = trimmed
    .split(/(?:[.!?]+(?:\s|$)|[。！？；]+)/)
    .filter((s) => s.trim().length > 0);
  const sentences = Math.max(1, sentenceMatches.length);

  // Blended reading time: ~400 CJK chars/min, ~225 English words/min
  const readingMinutesRaw = cjkChars / 400 + latinWords.length / 225;
  const readingTimeLabel =
    readingMinutesRaw < 0.25
      ? "< 1 min read"
      : `${Math.max(1, Math.ceil(readingMinutesRaw))} min read`;

  let readabilityLabel = "Readability —";
  if (isPrimaryCJK) {
    const avgCharsPerSentence = Math.round((cjkChars + latinWords.length) / sentences);
    readabilityLabel = `Avg ${avgCharsPerSentence} 字/句`;
  } else if (latinWords.length >= 12) {
    const syllables = latinWords.reduce((sum, w) => sum + countSyllables(w), 0);
    const fkGrade =
      0.39 * (latinWords.length / sentences) + 11.8 * (syllables / latinWords.length) - 15.59;
    const clamped = Math.max(1, Math.min(16, Math.round(fkGrade)));
    readabilityLabel = `Readability Grade ${clamped}`;
  }

  return {
    words,
    cjkChars,
    isPrimaryCJK,
    characters,
    sentences,
    readingTimeLabel,
    readabilityLabel,
  };
}

/**
 * Splices a single suggestion into the text and shifts all remaining issue offsets cleanly.
 */
export function applyIssueToText(
  text: string,
  issues: WritingIssue[],
  targetId: string
): { nextText: string; nextIssues: WritingIssue[] } {
  const target = issues.find((item) => item.id === targetId);
  if (!target) {
    return { nextText: text, nextIssues: issues };
  }

  if (text.slice(target.start, target.end) !== target.originalText) {
    return {
      nextText: text,
      nextIssues: issues.filter((item) => item.id !== targetId),
    };
  }

  const nextText = text.slice(0, target.start) + target.replacement + text.slice(target.end);
  const delta = target.replacement.length - (target.end - target.start);

  const nextIssues = issues
    .filter((item) => item.id !== targetId)
    .filter((item) => item.end <= target.start || item.start >= target.end)
    .map((item) => {
      if (item.start >= target.end) {
        return {
          ...item,
          start: item.start + delta,
          end: item.end + delta,
        };
      }
      return item;
    });

  return { nextText, nextIssues };
}

/**
 * Applies a subset of non-overlapping suggestions in reverse offset order.
 */
export function applyMultipleIssues(
  text: string,
  allIssues: WritingIssue[],
  idsToApply: Set<string>
): { nextText: string; nextIssues: WritingIssue[] } {
  const sortedTargets = allIssues
    .filter((item) => idsToApply.has(item.id))
    .sort((a, b) => b.start - a.start);

  let currentText = text;
  let currentIssues = [...allIssues];

  for (const target of sortedTargets) {
    const res = applyIssueToText(currentText, currentIssues, target.id);
    currentText = res.nextText;
    currentIssues = res.nextIssues;
  }

  return { nextText: currentText, nextIssues: currentIssues };
}

export interface DiffToken {
  type: "equal" | "add" | "remove";
  value: string;
}

const DIFF_TOKEN_REGEX =
  /[\u4E00-\u9FFF\u3400-\u4DBF\uF900-\uFAFF]|[，。！？；：、“”‘’（）《》【】—…]|[A-Za-z0-9'’-]+|\s+|[^\s]/g;

/**
 * Computes a clean word/CJK-character-level diff between original and rewritten text using LCS.
 */
export function computeWordDiff(original: string, revised: string): DiffToken[] {
  const a = original.match(DIFF_TOKEN_REGEX) ?? [];
  const b = revised.match(DIFF_TOKEN_REGEX) ?? [];

  if (a.length * b.length > 350000) {
    return [
      { type: "remove", value: original },
      { type: "add", value: revised },
    ];
  }

  const m = a.length;
  const n = b.length;
  const dp: Uint16Array[] = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const tokens: DiffToken[] = [];
  let i = 0;
  let j = 0;

  const pushToken = (type: DiffToken["type"], value: string) => {
    const prev = tokens[tokens.length - 1];
    if (prev && prev.type === type) {
      prev.value += value;
    } else {
      tokens.push({ type, value });
    }
  };

  while (i < m && j < n) {
    if (a[i] === b[j]) {
      pushToken("equal", a[i]);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      pushToken("remove", a[i]);
      i++;
    } else {
      pushToken("add", b[j]);
      j++;
    }
  }

  while (i < m) {
    pushToken("remove", a[i++]);
  }
  while (j < n) {
    pushToken("add", b[j++]);
  }

  return tokens;
}
