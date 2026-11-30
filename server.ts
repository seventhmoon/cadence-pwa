import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import {
  analyzeText,
  rewriteText,
  type TargetAudience,
  type TargetTone,
  type WritingLanguage,
} from "./server/gemini.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === "production";

const VALID_TONES = new Set<TargetTone>(["neutral", "professional", "friendly", "direct", "academic"]);
const VALID_AUDIENCES = new Set<TargetAudience>(["general", "executive", "technical", "casual"]);
const VALID_LANGUAGES = new Set<WritingLanguage>(["auto", "en-US", "en-GB", "zh-CN", "zh-TW"]);

function parseRequestBody(body: unknown) {
  if (!body || typeof body !== "object") {
    return { error: "Request body must be a JSON object." };
  }
  const { text, tone, audience, language, dialect } = body as Record<string, unknown>;

  if (typeof text !== "string") {
    return { error: "Field 'text' must be a string." };
  }
  if (text.trim().length === 0) {
    return { error: "Text cannot be empty." };
  }
  if (text.length > 20000) {
    return { error: "Text exceeds the 20,000 character limit." };
  }

  const resolvedTone: TargetTone =
    typeof tone === "string" && VALID_TONES.has(tone as TargetTone)
      ? (tone as TargetTone)
      : "professional";
  const resolvedAudience: TargetAudience =
    typeof audience === "string" && VALID_AUDIENCES.has(audience as TargetAudience)
      ? (audience as TargetAudience)
      : "general";

  let resolvedLanguage: WritingLanguage = "auto";
  if (typeof language === "string" && VALID_LANGUAGES.has(language as WritingLanguage)) {
    resolvedLanguage = language as WritingLanguage;
  } else if (dialect === "US") {
    resolvedLanguage = "en-US";
  } else if (dialect === "UK") {
    resolvedLanguage = "en-GB";
  }

  return {
    data: {
      text,
      tone: resolvedTone,
      audience: resolvedAudience,
      language: resolvedLanguage,
    },
  };
}

function formatApiError(err: unknown): { status: number; message: string } {
  const errorObj = err as { status?: number; code?: number; message?: string } | undefined;
  const status = typeof errorObj?.status === "number" ? errorObj.status : 500;
  const rawMessage = errorObj?.message || "Unexpected error while analyzing text.";

  if (status === 403 || rawMessage.includes("PERMISSION_DENIED") || rawMessage.includes("API_KEY_INVALID")) {
    return {
      status: 403,
      message: "API key rejected. Check your Gemini API key in Settings > Secrets.",
    };
  }
  if (status === 429 || rawMessage.includes("RESOURCE_EXHAUSTED")) {
    return {
      status: 429,
      message: "Rate limit reached. Please wait a moment and retry.",
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: rawMessage,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.post("/api/analyze", async (req, res) => {
    const parsed = parseRequestBody(req.body);
    if ("error" in parsed) {
      res.status(400).json({ error: parsed.error });
      return;
    }

    try {
      const result = await analyzeText(parsed.data);
      res.json(result);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post("/api/rewrite", async (req, res) => {
    const parsed = parseRequestBody(req.body);
    if ("error" in parsed) {
      res.status(400).json({ error: parsed.error });
      return;
    }

    try {
      const result = await rewriteText(parsed.data);
      res.json(result);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Cadence server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
