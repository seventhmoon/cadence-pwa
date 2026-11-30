import type { IssueCategory, WritingIssue } from "../types/editor";

export interface RawIssue {
  originalText: string;
  contextBefore?: string;
  replacement?: string;
  category?: string;
  shortLabel?: string;
  explanation?: string;
}

export function resolveIssuesToOffsets(text: string, rawIssues: RawIssue[]): WritingIssue[] {
  const occupied: Array<{ start: number; end: number }> = [];
  const resolved: WritingIssue[] = [];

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
      id: `local-issue-${start}-${end}-${i}`,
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
