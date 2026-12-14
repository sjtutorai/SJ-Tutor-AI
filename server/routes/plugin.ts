import crypto from "crypto";
import express, { Express, Request, Response, NextFunction, Router } from "express";
import { Type } from "@google/genai";
import {
  buildLowLatencyThinkingConfig,
  classifyGeminiHttpError,
  DETAILED_TUTOR_RESPONSE_POLICY,
  EDUCATIONAL_AI_GUARDRAIL,
  HOMEWORK_CHECKER_INSTRUCTION,
  serverGeminiKeyManager,
} from "./gemini.js";
import { getClassAdaptiveProfile } from "../../shared/gamificationConfig.js";
import { STORE_REWARDS_CATALOG, getRewardXpCost } from "../../shared/rewardsCatalog.js";

const PLUGIN_VERSION = "1.0.0";
const MCP_PROTOCOL_VERSION = "2025-03-26";
const DEFAULT_PUBLIC_ORIGIN = "https://sjtutorai.vercel.app";
const OFFICIAL_LOGO_URL = "https://i.ibb.co/KpxwNSMS/SJ-Tutor-AI-Logo.jpg";
const CONTACT_EMAIL = "sjtutorai@gmail.com";

// Sliding-window in-memory rate limiter for plugin AI executions (per IP)
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const RATE_LIMIT_MAX_EXECUTIONS = 40;
const rateBuckets = new Map<string, number[]>();

function getClientIp(req: Request): string {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  return req.socket?.remoteAddress || "unknown";
}

function enforceRateLimit(req: Request, res: Response): boolean {
  const ip = getClientIp(req);
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;
  const timestamps = (rateBuckets.get(ip) || []).filter((ts) => ts > windowStart);

  if (timestamps.length >= RATE_LIMIT_MAX_EXECUTIONS) {
    const retryAfterSec = Math.max(1, Math.ceil((timestamps[0] + RATE_LIMIT_WINDOW_MS - now) / 1000));
    res.setHeader("Retry-After", String(retryAfterSec));
    res.status(429).json({
      success: false,
      error: `Rate limit exceeded. Please wait ${retryAfterSec}s before calling the SJ Tutor AI plugin again.`,
    });
    return true;
  }

  timestamps.push(now);
  rateBuckets.set(ip, timestamps);
  if (rateBuckets.size > 2000) {
    for (const [key, list] of rateBuckets.entries()) {
      const fresh = list.filter((ts) => ts > windowStart);
      if (fresh.length === 0) rateBuckets.delete(key);
      else rateBuckets.set(key, fresh);
    }
  }
  return false;
}

function checkRateLimit(req: Request, res: Response, next: NextFunction) {
  if (enforceRateLimit(req, res)) return;
  return next();
}

function applySafeActionCors(req: Request, res: Response, next: NextFunction) {
  const authProtected = Boolean((process.env.SJ_PLUGIN_API_KEY || "").trim());
  const reqOrigin = typeof req.headers.origin === "string" ? req.headers.origin.trim() : "";

  if (!authProtected) {
    res.setHeader("Access-Control-Allow-Origin", "*");
  } else if (reqOrigin) {
    const allowedOrigins = new Set([
      resolveSafePublicOrigin(req),
      DEFAULT_PUBLIC_ORIGIN,
      "https://chatgpt.com",
      "https://chat.openai.com",
      "https://claude.ai",
    ]);
    if (allowedOrigins.has(reqOrigin)) {
      res.setHeader("Access-Control-Allow-Origin", reqOrigin);
      res.setHeader("Vary", "Origin");
    }
  }

  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-SJ-Plugin-Key, Mcp-Session-Id");
  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }
  return next();
}

/**
 * Optional server-side Bearer key verification.
 * When SJ_PLUGIN_API_KEY is configured in Settings > Secrets, callers must pass
 * `Authorization: Bearer <token>` or `X-SJ-Plugin-Key: <token>`.
 * When unset, plugin routes remain openly callable for ChatGPT Custom GPT Actions & MCP clients.
 */
function verifyOptionalPluginKey(req: Request): { ok: boolean; protectedMode: boolean } {
  const configured = (process.env.SJ_PLUGIN_API_KEY || "").trim();
  if (!configured) {
    return { ok: true, protectedMode: false };
  }

  const authHeader = typeof req.headers.authorization === "string" ? req.headers.authorization.trim() : "";
  const bearerToken = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const headerToken = typeof req.headers["x-sj-plugin-key"] === "string"
    ? req.headers["x-sj-plugin-key"].trim()
    : "";
  const supplied = bearerToken || headerToken;

  if (!supplied) {
    return { ok: false, protectedMode: true };
  }

  const expectedBuf = Buffer.from(configured, "utf8");
  const suppliedBuf = Buffer.from(supplied, "utf8");
  if (expectedBuf.length !== suppliedBuf.length) {
    return { ok: false, protectedMode: true };
  }

  return {
    ok: crypto.timingSafeEqual(expectedBuf, suppliedBuf),
    protectedMode: true,
  };
}

function requirePluginAuth(req: Request, res: Response, next: NextFunction) {
  const check = verifyOptionalPluginKey(req);
  if (!check.ok) {
    return res.status(401).json({
      success: false,
      error: "Unauthorized plugin request. Supply a valid Bearer token matching SJ_PLUGIN_API_KEY.",
    });
  }
  return next();
}

/**
 * Safely resolves the canonical public origin for ai-plugin.json, OpenAPI, and llms.txt.
 * Validates host syntax to prevent Host header injection.
 */
export function resolveSafePublicOrigin(req: Request): string {
  const rawHost =
    (typeof req.headers["x-forwarded-host"] === "string" ? req.headers["x-forwarded-host"].split(",")[0].trim() : "") ||
    (typeof req.headers.host === "string" ? req.headers.host.trim() : "");

  // Strict RFC host[:port] allowlist pattern (blocks CRLF, path, spaces, or injection chars)
  const hostValid = /^[a-zA-Z0-9.-]+(?::\d{1,5})?$/.test(rawHost);
  if (!rawHost || !hostValid) {
    return DEFAULT_PUBLIC_ORIGIN;
  }

  const rawProto =
    typeof req.headers["x-forwarded-proto"] === "string"
      ? req.headers["x-forwarded-proto"].split(",")[0].trim().toLowerCase()
      : req.protocol?.toLowerCase() || "https";
  const isLocal = rawHost.startsWith("localhost") || rawHost.startsWith("127.0.0.1");
  const proto = isLocal ? "http" : rawProto === "http" || rawProto === "https" ? rawProto : "https";
  return `${proto}://${rawHost}`;
}

function sanitizeText(value: unknown, maxLen: number, fallback = ""): string {
  if (typeof value !== "string") return fallback;
  return value.replace(/\0/g, "").trim().slice(0, maxLen);
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function safeParseJson<T>(raw: string): T {
  const trimmed = (raw || "").replace(/^\uFEFF/, "").trim();
  const cleaned = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstBracket = cleaned.indexOf("[");
    const lastBracket = cleaned.lastIndexOf("]");
    if (firstBracket !== -1 && lastBracket > firstBracket) {
      return JSON.parse(cleaned.slice(firstBracket, lastBracket + 1)) as T;
    }
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as T;
    }
    throw new Error("AI returned an incomplete JSON response. Please retry.");
  }
}

/* ============================================================================
 * Core Reusable Plugin Tool Executors (shared by REST /api/plugin/* and MCP /api/mcp)
 * ========================================================================== */

async function executeExplainTool(args: Record<string, unknown>) {
  const question = sanitizeText(args.question || args.topic || args.prompt, 2500);
  if (!question) {
    throw Object.assign(new Error("Field 'question' is required."), { status: 400 });
  }
  const subject = sanitizeText(args.subject, 100, "General Academics");
  const gradeClass = sanitizeText(args.gradeClass || args.grade, 60, "Class 10");
  const board = sanitizeText(args.board, 60, "CBSE");
  const language = sanitizeText(args.language, 60, "English");

  const systemInstruction = `You are SJ Tutor AI operating as an external AI Plugin for ChatGPT, Claude, Gemini, and other AI assistants.
Student Context: Grade/Class ${gradeClass}, Board ${board}, Subject ${subject}, Language ${language}.
Respond strictly in ${language}.

${DETAILED_TUTOR_RESPONSE_POLICY}

${EDUCATIONAL_AI_GUARDRAIL}`;

  const explanation = await serverGeminiKeyManager.executeWithRotation(
    async (ai, model) => {
      const response = await ai.models.generateContent({
        model,
        contents: `Subject: ${subject}\nClass/Grade: ${gradeClass} (${board})\nLanguage: ${language}\n\nStudent Question:\n${question}`,
        config: {
          ...buildLowLatencyThinkingConfig(model),
          systemInstruction,
        },
      });
      const text = response.text?.trim() || "";
      if (!text) throw new Error("AI returned an empty response.");
      return text;
    },
    undefined,
    { attemptTimeoutMs: 30000, overallDeadlineMs: 60000 }
  );

  return {
    tool: "sj_explain_topic",
    subject,
    gradeClass,
    board,
    language,
    explanation,
    source: "SJ Tutor AI",
  };
}

async function executeQuizTool(args: Record<string, unknown>) {
  const subject = sanitizeText(args.subject, 120);
  const chapterName = sanitizeText(args.chapterName || args.topic, 200);
  if (!subject || !chapterName) {
    throw Object.assign(new Error("Fields 'subject' and 'chapterName' are required."), { status: 400 });
  }
  const gradeClass = sanitizeText(args.gradeClass || args.grade, 60, "Class 10");
  const board = sanitizeText(args.board, 60, "CBSE");
  const language = sanitizeText(args.language, 60, "English");
  const rawDifficulty = sanitizeText(args.difficulty, 20, "Medium");
  const difficulty =
    rawDifficulty === "Easy" || rawDifficulty === "Medium" || rawDifficulty === "Hard"
      ? rawDifficulty
      : "Medium";
  const questionCount = clampInt(args.questionCount, 1, 20, 5);
  const adaptiveProfile = getClassAdaptiveProfile(gradeClass, board);

  const prompt = `Create an academic multiple-choice quiz with EXACTLY ${questionCount} questions in ${language.toUpperCase()}.
Subject: ${subject}
Chapter/Topic: ${chapterName}
Class: ${gradeClass} (${board})
Difficulty: ${difficulty}
Class-Adaptive Focus (${adaptiveProfile.modeName}): ${adaptiveProfile.quizPromptDirectives}
Return a valid JSON array of ${questionCount} objects with: question (string), options (array of 4 distinct strings), correctAnswerIndex (0..3 integer, randomized across questions), explanation (1-2 sentence explanation).`;

  const questions = await serverGeminiKeyManager.executeWithRotation(
    async (ai, model) => {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          ...buildLowLatencyThinkingConfig(model),
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                question: { type: Type.STRING },
                options: { type: Type.ARRAY, items: { type: Type.STRING } },
                correctAnswerIndex: { type: Type.INTEGER },
                explanation: { type: Type.STRING },
              },
              required: ["question", "options", "correctAnswerIndex", "explanation"],
            },
          },
        },
      });
      if (!response.text?.trim()) throw new Error("AI returned an empty JSON response.");
      const parsed = safeParseJson<any[]>(response.text);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        throw new Error("Quiz generator returned an empty list.");
      }
      return parsed.slice(0, questionCount).map((q) => ({
        question: String(q.question || "").trim(),
        options: Array.isArray(q.options) ? q.options.map((o: unknown) => String(o).trim()).slice(0, 4) : [],
        correctAnswerIndex: clampInt(q.correctAnswerIndex, 0, 3, 0),
        explanation: String(q.explanation || "").trim(),
      }));
    },
    undefined,
    { attemptTimeoutMs: 35000, overallDeadlineMs: 65000 }
  );

  return {
    tool: "sj_generate_quiz",
    subject,
    chapterName,
    gradeClass,
    board,
    difficulty,
    language,
    questionCount: questions.length,
    questions,
    source: "SJ Tutor AI",
  };
}

async function executeSummaryTool(args: Record<string, unknown>) {
  const subject = sanitizeText(args.subject, 120);
  const chapterName = sanitizeText(args.chapterName || args.topic, 200);
  if (!subject || !chapterName) {
    throw Object.assign(new Error("Fields 'subject' and 'chapterName' are required."), { status: 400 });
  }
  const gradeClass = sanitizeText(args.gradeClass || args.grade, 60, "Class 10");
  const board = sanitizeText(args.board, 60, "CBSE");
  const language = sanitizeText(args.language, 60, "English");
  const rawDifficulty = sanitizeText(args.difficulty, 20, "Medium");
  const difficulty =
    rawDifficulty === "Easy" || rawDifficulty === "Medium" || rawDifficulty === "Hard"
      ? rawDifficulty
      : "Medium";

  const prompt = `Create structured, syllabus-aligned study notes & chapter summary strictly in ${language.toUpperCase()}.
Subject: ${subject}
Chapter/Topic: ${chapterName}
Class/Grade: ${gradeClass} (${board})
Depth: ${difficulty}

Format cleanly in Markdown:
# ${chapterName}
## Overview
## Key Concepts & Definitions
## Worked Examples
## Key Takeaways
## Resources Used`;

  const summary = await serverGeminiKeyManager.executeWithRotation(
    async (ai, model) => {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          ...buildLowLatencyThinkingConfig(model),
          systemInstruction: `You are SJ Tutor AI Notes Generator creating syllabus-aligned revision notes in ${language}.\n\n${EDUCATIONAL_AI_GUARDRAIL}`,
        },
      });
      const text = response.text?.trim() || "";
      if (!text) throw new Error("AI returned an empty summary.");
      return text;
    },
    undefined,
    { attemptTimeoutMs: 30000, overallDeadlineMs: 60000 }
  );

  return {
    tool: "sj_generate_summary",
    subject,
    chapterName,
    gradeClass,
    board,
    difficulty,
    language,
    summary,
    source: "SJ Tutor AI",
  };
}

async function executeCheckHomeworkTool(args: Record<string, unknown>) {
  const question = sanitizeText(args.question, 2000);
  const studentAnswer = sanitizeText(args.studentAnswer || args.attempt, 2500);
  if (!question) {
    throw Object.assign(new Error("Field 'question' is required."), { status: 400 });
  }
  const subject = sanitizeText(args.subject, 100, "General");
  const gradeClass = sanitizeText(args.gradeClass || args.grade, 60, "Class 10");
  const board = sanitizeText(args.board, 60, "CBSE");
  const language = sanitizeText(args.language, 60, "English");

  const prompt = `Evaluate this homework submission in ${language.toUpperCase()}:
Subject: ${subject} | Class: ${gradeClass} (${board})
Question: ${question}
Student's Attempted Answer: ${studentAnswer || "(No attempt provided)"}

Follow the Homework Checker policy strictly.`;

  const evaluation = await serverGeminiKeyManager.executeWithRotation(
    async (ai, model) => {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          ...buildLowLatencyThinkingConfig(model),
          systemInstruction: `You are SJ Tutor AI's Homework Checker and Evaluator. Respond strictly in ${language}.\n\n${EDUCATIONAL_AI_GUARDRAIL}\n\n${HOMEWORK_CHECKER_INSTRUCTION}`,
        },
      });
      const text = response.text?.trim() || "";
      if (!text) throw new Error("AI returned an empty evaluation.");
      return text;
    },
    undefined,
    { attemptTimeoutMs: 30000, overallDeadlineMs: 60000 }
  );

  return {
    tool: "sj_check_homework",
    subject,
    gradeClass,
    board,
    language,
    evaluation,
    source: "SJ Tutor AI",
  };
}

async function executeStudyPlanTool(args: Record<string, unknown>) {
  const subjects = sanitizeText(args.subjects, 400);
  const examDate = sanitizeText(args.examDate, 80);
  if (!subjects || !examDate) {
    throw Object.assign(new Error("Fields 'subjects' and 'examDate' are required."), { status: 400 });
  }
  const hoursPerDay = clampInt(args.hoursPerDay, 1, 16, 3);
  const gradeClass = sanitizeText(args.gradeClass || args.grade, 60, "Class 10");
  const language = sanitizeText(args.language, 60, "English");
  const today = new Date().toISOString().slice(0, 10);

  const prompt = `Current Date: ${today}. Create a focused study timetable in ${language} for a ${gradeClass} student up to exam date ${examDate}.
Subjects: ${subjects}. Daily study target: ${hoursPerDay} hours/day.
Generate up to 7 upcoming study days with realistic time slots, subjects, and concrete activities. Return strict JSON array.`;

  const timetable = await serverGeminiKeyManager.executeWithRotation(
    async (ai, model) => {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          ...buildLowLatencyThinkingConfig(model),
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                day: { type: Type.STRING },
                date: { type: Type.STRING },
                slots: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      time: { type: Type.STRING },
                      subject: { type: Type.STRING },
                      activity: { type: Type.STRING },
                    },
                    required: ["time", "subject", "activity"],
                  },
                },
              },
              required: ["day", "date", "slots"],
            },
          },
        },
      });
      if (!response.text?.trim()) throw new Error("AI returned an empty timetable.");
      return safeParseJson<any[]>(response.text);
    },
    undefined,
    { attemptTimeoutMs: 35000, overallDeadlineMs: 65000 }
  );

  return {
    tool: "sj_create_study_plan",
    examDate,
    subjects,
    hoursPerDay,
    gradeClass,
    language,
    timetable,
    source: "SJ Tutor AI",
  };
}

function executeListRewardsStoreTool(args: Record<string, unknown>) {
  const category = sanitizeText(args.category, 60).toLowerCase();
  const filtered = category
    ? STORE_REWARDS_CATALOG.filter(
        (item) =>
          item.category.toLowerCase() === category ||
          item.categoryLabel.toLowerCase().includes(category)
      )
    : STORE_REWARDS_CATALOG;

  return {
    tool: "sj_list_rewards_store",
    totalItems: filtered.length,
    currencyModes: ["coins", "xp"],
    items: filtered.map((item) => ({
      id: item.id,
      name: item.name,
      category: item.categoryLabel,
      kind: item.kind,
      rarity: item.rarity,
      costCoins: item.costCoins,
      costXp: getRewardXpCost(item),
      limitedTime: Boolean(item.limitedTime),
      description: item.description,
    })),
    source: "SJ Tutor AI",
  };
}

/* ============================================================================
 * OpenAPI 3.1.0 Specification Builder (ChatGPT Custom GPT Actions + Legacy Plugins)
 * ========================================================================== */

export function buildOpenApiSpec(origin: string, authProtected: boolean) {
  const securitySection = authProtected
    ? {
        components: {
          securitySchemes: {
            bearerAuth: {
              type: "http",
              scheme: "bearer",
              description: "Optional server Bearer token configured via SJ_PLUGIN_API_KEY.",
            },
          },
        },
        security: [{ bearerAuth: [] }],
      }
    : {};

  return {
    openapi: "3.1.0",
    info: {
      title: "SJ Tutor AI — Educational Tutor, Quiz & Study Plugin",
      description:
        "Connect ChatGPT, Claude, Gemini, and other AI assistants to SJ Tutor AI for curriculum-aligned single-prompt explanations (with worked examples, key takeaways, and academic resources), MCQ quiz creation, chapter summaries, homework answer checking, study timetables, and the SJ Rewards Store catalog.",
      version: PLUGIN_VERSION,
      contact: {
        name: "SJ Tutor AI",
        email: CONTACT_EMAIL,
        url: origin,
      },
    },
    servers: [
      {
        url: origin,
        description: "SJ Tutor AI Production & Live Plugin Server",
      },
    ],
    ...securitySection,
    paths: {
      "/api/plugin/explain": {
        post: {
          operationId: "explainAcademicTopic",
          summary: "Get a detailed single-prompt academic explanation with examples, key takeaways, and resources used",
          description:
            "Answers any school/college academic question in a single structured response containing Detailed Explanation, Worked Examples, Key Takeaways, and Resources Used.",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["question"],
                  properties: {
                    question: {
                      type: "string",
                      description: "The student's academic question or topic to explain.",
                    },
                    subject: {
                      type: "string",
                      description: "Subject name (e.g. Science, Mathematics, Physics, History, Computer Science).",
                      default: "General Academics",
                    },
                    gradeClass: {
                      type: "string",
                      description: "Student class or grade level (e.g. Class 9, Class 10, Class 12, Undergraduate).",
                      default: "Class 10",
                    },
                    board: {
                      type: "string",
                      description: "Curriculum or board (e.g. CBSE, ICSE, State Board, IB, AP).",
                      default: "CBSE",
                    },
                    language: {
                      type: "string",
                      description: "Response language (e.g. English, Hindi, Kannada, Spanish).",
                      default: "English",
                    },
                  },
                },
              },
            },
          },
          responses: {
            "200": {
              description: "Detailed structured explanation returned successfully.",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      success: { type: "boolean" },
                      subject: { type: "string" },
                      gradeClass: { type: "string" },
                      board: { type: "string" },
                      language: { type: "string" },
                      explanation: { type: "string" },
                      source: { type: "string" },
                    },
                  },
                },
              },
            },
          },
        },
      },
      "/api/plugin/quiz": {
        post: {
          operationId: "generatePracticeQuiz",
          summary: "Generate a curriculum-aligned multiple-choice quiz",
          description:
            "Generates a syllabus-aligned MCQ quiz with 4 options per question, randomized correct answer index, and concise explanations.",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["subject", "chapterName"],
                  properties: {
                    subject: { type: "string", description: "Academic subject (e.g. Physics, Biology, History)." },
                    chapterName: { type: "string", description: "Chapter or topic title." },
                    gradeClass: { type: "string", default: "Class 10" },
                    board: { type: "string", default: "CBSE" },
                    difficulty: { type: "string", enum: ["Easy", "Medium", "Hard"], default: "Medium" },
                    questionCount: { type: "integer", minimum: 1, maximum: 20, default: 5 },
                    language: { type: "string", default: "English" },
                  },
                },
              },
            },
          },
          responses: {
            "200": {
              description: "Quiz questions generated successfully.",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      success: { type: "boolean" },
                      questionCount: { type: "integer" },
                      questions: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            question: { type: "string" },
                            options: { type: "array", items: { type: "string" } },
                            correctAnswerIndex: { type: "integer" },
                            explanation: { type: "string" },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      "/api/plugin/summary": {
        post: {
          operationId: "generateChapterSummary",
          summary: "Generate structured chapter study notes and revision summary",
          description:
            "Generates structured Markdown revision notes for a specific school/college subject and chapter.",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["subject", "chapterName"],
                  properties: {
                    subject: { type: "string" },
                    chapterName: { type: "string" },
                    gradeClass: { type: "string", default: "Class 10" },
                    board: { type: "string", default: "CBSE" },
                    difficulty: { type: "string", enum: ["Easy", "Medium", "Hard"], default: "Medium" },
                    language: { type: "string", default: "English" },
                  },
                },
              },
            },
          },
          responses: {
            "200": {
              description: "Structured summary generated successfully.",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      success: { type: "boolean" },
                      summary: { type: "string" },
                    },
                  },
                },
              },
            },
          },
        },
      },
      "/api/plugin/check-homework": {
        post: {
          operationId: "checkHomeworkAttempt",
          summary: "Check and evaluate a student's attempted homework answer",
          description:
            "Evaluates a student's attempted answer with a verdict (Correct / Partially Correct / Incorrect), explains mistakes, and states the exact right answer.",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["question", "studentAnswer"],
                  properties: {
                    question: { type: "string", description: "The homework question." },
                    studentAnswer: { type: "string", description: "The student's attempted answer to check." },
                    subject: { type: "string", default: "General" },
                    gradeClass: { type: "string", default: "Class 10" },
                    board: { type: "string", default: "CBSE" },
                    language: { type: "string", default: "English" },
                  },
                },
              },
            },
          },
          responses: {
            "200": {
              description: "Homework evaluation returned successfully.",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      success: { type: "boolean" },
                      evaluation: { type: "string" },
                    },
                  },
                },
              },
            },
          },
        },
      },
      "/api/plugin/study-plan": {
        post: {
          operationId: "createStudyTimetable",
          summary: "Create an exam preparation study timetable",
          description: "Generates a realistic multi-day study timetable leading up to an exam date.",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["subjects", "examDate"],
                  properties: {
                    subjects: { type: "string", description: "Comma-separated subjects (e.g. Math, Physics, English)." },
                    examDate: { type: "string", description: "Exam target date (YYYY-MM-DD)." },
                    hoursPerDay: { type: "integer", minimum: 1, maximum: 16, default: 3 },
                    gradeClass: { type: "string", default: "Class 10" },
                    language: { type: "string", default: "English" },
                  },
                },
              },
            },
          },
          responses: {
            "200": {
              description: "Study timetable returned successfully.",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      success: { type: "boolean" },
                      timetable: { type: "array", items: { type: "object" } },
                    },
                  },
                },
              },
            },
          },
        },
      },
      "/api/plugin/rewards-catalog": {
        get: {
          operationId: "listRewardsStoreCatalog",
          summary: "List all available SJ Rewards Store items and Coin/XP prices",
          description:
            "Returns the live SJ Tutor AI Rewards Store items across all 5 categories along with their SJ Coin and XP prices.",
          parameters: [
            {
              name: "category",
              in: "query",
              required: false,
              schema: { type: "string" },
              description: "Optional category filter (e.g. profile_customisation, xp_progress, exclusive_achievements, dashboard_rewards, limited_time).",
            },
          ],
          responses: {
            "200": {
              description: "Rewards catalog returned successfully.",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      success: { type: "boolean" },
                      totalItems: { type: "integer" },
                      items: { type: "array", items: { type: "object" } },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  };
}

/**
 * Simple deterministic JSON-to-YAML serializer for serving /openapi.yaml cleanly without extra dependencies.
 */
function toYaml(value: unknown, indent = 0): string {
  const pad = " ".repeat(indent);
  if (value === null || value === undefined) return "null";
  if (typeof value === "boolean" || typeof value === "number") return String(value);
  if (typeof value === "string") {
    if (
      value === "" ||
      /[:#{}[\],&*?|>!'"%@`\\\n\r]/.test(value) ||
      /^\s|\s$/.test(value) ||
      /^(true|false|null|yes|no|\d+(\.\d+)?)$/i.test(value)
    ) {
      return JSON.stringify(value);
    }
    return value;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return "[]";
    return value
      .map((item) => {
        if (item !== null && typeof item === "object") {
          const nested = toYaml(item, indent + 2).trimStart();
          return `${pad}- ${nested}`;
        }
        return `${pad}- ${toYaml(item, indent + 2)}`;
      })
      .join("\n");
  }
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length === 0) return "{}";
  return entries
    .map(([key, val]) => {
      const safeKey = /[:\s/{}]/.test(key) ? JSON.stringify(key) : key;
      if (val !== null && typeof val === "object") {
        const isEmpty = Array.isArray(val) ? val.length === 0 : Object.keys(val).length === 0;
        if (isEmpty) return `${pad}${safeKey}: ${Array.isArray(val) ? "[]" : "{}"}`;
        return `${pad}${safeKey}:\n${toYaml(val, indent + 2)}`;
      }
      return `${pad}${safeKey}: ${toYaml(val, indent + 2)}`;
    })
    .join("\n");
}

/* ============================================================================
 * MCP (Model Context Protocol) Tool Definitions
 * ========================================================================== */

const MCP_TOOLS = [
  {
    name: "sj_explain_topic",
    description:
      "Explain any school or college academic topic in a single comprehensive response containing Detailed Explanation, Worked Examples, Key Takeaways, and Resources Used.",
    inputSchema: {
      type: "object",
      required: ["question"],
      properties: {
        question: { type: "string", description: "Academic question or concept to explain." },
        subject: { type: "string", description: "Subject name (default: General Academics)." },
        gradeClass: { type: "string", description: "Student grade/class (default: Class 10)." },
        board: { type: "string", description: "Education board/curriculum (default: CBSE)." },
        language: { type: "string", description: "Response language (default: English)." },
      },
    },
  },
  {
    name: "sj_generate_quiz",
    description:
      "Generate a syllabus-aligned multiple-choice quiz with 4 options per question, randomized correct answers, and explanations.",
    inputSchema: {
      type: "object",
      required: ["subject", "chapterName"],
      properties: {
        subject: { type: "string", description: "Subject name (e.g. Science, Math, History)." },
        chapterName: { type: "string", description: "Chapter or topic title." },
        gradeClass: { type: "string", description: "Class/Grade level (default: Class 10)." },
        board: { type: "string", description: "Board (default: CBSE)." },
        difficulty: { type: "string", enum: ["Easy", "Medium", "Hard"], description: "Difficulty level." },
        questionCount: { type: "integer", minimum: 1, maximum: 20, description: "Number of questions (1-20)." },
        language: { type: "string", description: "Quiz language (default: English)." },
      },
    },
  },
  {
    name: "sj_generate_summary",
    description: "Generate structured chapter study notes and quick revision summaries aligned to the student's syllabus.",
    inputSchema: {
      type: "object",
      required: ["subject", "chapterName"],
      properties: {
        subject: { type: "string", description: "Subject name." },
        chapterName: { type: "string", description: "Chapter or topic title." },
        gradeClass: { type: "string", description: "Class/Grade level (default: Class 10)." },
        board: { type: "string", description: "Education board (default: CBSE)." },
        difficulty: { type: "string", enum: ["Easy", "Medium", "Hard"] },
        language: { type: "string", description: "Output language (default: English)." },
      },
    },
  },
  {
    name: "sj_check_homework",
    description:
      "Check a student's attempted homework answer, give a clear verdict (Correct / Partially Correct / Incorrect), explain mistakes, and provide the exact right answer.",
    inputSchema: {
      type: "object",
      required: ["question", "studentAnswer"],
      properties: {
        question: { type: "string", description: "The homework question." },
        studentAnswer: { type: "string", description: "The student's attempted answer." },
        subject: { type: "string", description: "Subject name." },
        gradeClass: { type: "string", description: "Student class/grade." },
        board: { type: "string", description: "Education board." },
        language: { type: "string", description: "Language (default: English)." },
      },
    },
  },
  {
    name: "sj_create_study_plan",
    description: "Create a conflict-free exam preparation study timetable tailored to subjects, daily hours, and exam date.",
    inputSchema: {
      type: "object",
      required: ["subjects", "examDate"],
      properties: {
        subjects: { type: "string", description: "Comma-separated list of subjects." },
        examDate: { type: "string", description: "Target exam date (YYYY-MM-DD)." },
        hoursPerDay: { type: "integer", minimum: 1, maximum: 16, description: "Study hours per day (default: 3)." },
        gradeClass: { type: "string", description: "Student class/grade." },
        language: { type: "string", description: "Language (default: English)." },
      },
    },
  },
  {
    name: "sj_list_rewards_store",
    description: "Browse the live SJ Rewards Store catalog including all 5 reward categories and Coin/XP prices.",
    inputSchema: {
      type: "object",
      properties: {
        category: {
          type: "string",
          description: "Optional category filter (profile_customisation, xp_progress, exclusive_achievements, dashboard_rewards, limited_time).",
        },
      },
    },
  },
];

/* ============================================================================
 * Public Discovery Routes (/.well-known/ai-plugin.json, /openapi.json, /openapi.yaml, /llms.txt)
 * ========================================================================== */

export function mountPluginDiscoveryRoutes(app: Express) {
  const applyPluginCors = (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-SJ-Plugin-Key, Mcp-Session-Id");
    if (_req.method === "OPTIONS") {
      return res.status(204).end();
    }
    return next();
  };

  // 1. OpenAI / ChatGPT AI Plugin Manifest
  app.get("/.well-known/ai-plugin.json", applyPluginCors, (req, res) => {
    const origin = resolveSafePublicOrigin(req);
    const authProtected = Boolean((process.env.SJ_PLUGIN_API_KEY || "").trim());
    res.setHeader("Cache-Control", "public, max-age=300");
    res.json({
      schema_version: "v1",
      name_for_human: "SJ Tutor AI",
      name_for_model: "sj_tutor_ai",
      description_for_human:
        "Curriculum-aligned AI Tutor for detailed explanations with examples, key takeaways & resources, MCQ quizzes, chapter summaries, homework checking, and study plans.",
      description_for_model:
        "Use SJ Tutor AI when the user asks to explain school/college academic concepts in detail (with worked examples, key takeaways, and academic resources), generate syllabus-aligned multiple-choice quizzes, create structured chapter summaries, check attempted homework answers, build exam study timetables, or inspect the SJ Rewards Store catalog.",
      auth: authProtected
        ? {
            type: "service_http",
            authorization_type: "bearer",
          }
        : {
            type: "none",
          },
      api: {
        type: "openapi",
        url: `${origin}/openapi.json`,
        is_user_authenticated: false,
      },
      logo_url: OFFICIAL_LOGO_URL,
      contact_email: CONTACT_EMAIL,
      legal_info_url: `${origin}/terms`,
    });
  });

  // 2. OpenAPI 3.1.0 JSON (Direct import URL for ChatGPT Custom GPT Actions & Gemini Extensions)
  app.get("/openapi.json", applyPluginCors, (req, res) => {
    const origin = resolveSafePublicOrigin(req);
    const authProtected = Boolean((process.env.SJ_PLUGIN_API_KEY || "").trim());
    res.setHeader("Cache-Control", "public, max-age=300");
    res.json(buildOpenApiSpec(origin, authProtected));
  });

  // 3. OpenAPI 3.1.0 YAML
  app.get("/openapi.yaml", applyPluginCors, (req, res) => {
    const origin = resolveSafePublicOrigin(req);
    const authProtected = Boolean((process.env.SJ_PLUGIN_API_KEY || "").trim());
    res.setHeader("Content-Type", "application/yaml; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=300");
    res.send(toYaml(buildOpenApiSpec(origin, authProtected)) + "\n");
  });

  // 4. llms.txt (Universal AI crawler & agent discovery standard)
  app.get("/llms.txt", applyPluginCors, (req, res) => {
    const origin = resolveSafePublicOrigin(req);
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=300");
    res.send(`# SJ Tutor AI — Universal AI Learning Plugin

> SJ Tutor AI is a curriculum-aligned educational AI tutor supporting Class 1–12 and college learners across CBSE, ICSE, State Boards, IB, and AP curricula.

## AI Plugin & Agent Endpoints
- OpenAI / ChatGPT Plugin Manifest: ${origin}/.well-known/ai-plugin.json
- ChatGPT Custom GPT Actions OpenAPI (JSON): ${origin}/openapi.json
- OpenAPI Specification (YAML): ${origin}/openapi.yaml
- Model Context Protocol (MCP) Server Endpoint: ${origin}/api/mcp
- Plugin Status & Tool Directory: ${origin}/api/plugin/info
- Interactive Plugin Setup & Tester: ${origin}/plugin

## Available Tools
- POST ${origin}/api/plugin/explain — Single-prompt detailed academic explanation with worked examples, key takeaways, and academic resources used
- POST ${origin}/api/plugin/quiz — Curriculum-aligned multiple-choice quiz generator (1–20 questions)
- POST ${origin}/api/plugin/summary — Structured chapter revision notes & study summary
- POST ${origin}/api/plugin/check-homework — Student homework answer evaluator with verdict and exact correction
- POST ${origin}/api/plugin/study-plan — Exam preparation study timetable generator
- GET ${origin}/api/plugin/rewards-catalog — Live SJ Rewards Store catalog (1 Coin / 1 XP per reward)
`);
  });
}

/* ============================================================================
 * REST Plugin Router (/api/plugin/*)
 * ========================================================================== */

export const pluginRouter: Router = express.Router();

pluginRouter.use(applySafeActionCors);

pluginRouter.get("/info", (req, res) => {
  const origin = resolveSafePublicOrigin(req);
  const authProtected = Boolean((process.env.SJ_PLUGIN_API_KEY || "").trim());
  res.json({
    success: true,
    name: "SJ Tutor AI Plugin",
    version: PLUGIN_VERSION,
    status: "online",
    authMode: authProtected ? "bearer_token" : "open_rate_limited",
    endpoints: {
      aiPluginManifest: `${origin}/.well-known/ai-plugin.json`,
      openApiJson: `${origin}/openapi.json`,
      openApiYaml: `${origin}/openapi.yaml`,
      mcpServer: `${origin}/api/mcp`,
      llmsTxt: `${origin}/llms.txt`,
      pluginHubPage: `${origin}/plugin`,
    },
    tools: MCP_TOOLS.map((t) => ({
      name: t.name,
      description: t.description,
    })),
  });
});

pluginRouter.get("/rewards-catalog", (req, res) => {
  const result = executeListRewardsStoreTool({ category: req.query.category });
  res.json({ success: true, ...result });
});

pluginRouter.post("/explain", requirePluginAuth, checkRateLimit, async (req, res) => {
  try {
    const result = await executeExplainTool(req.body || {});
    res.json({ success: true, ...result });
  } catch (error: any) {
    if (error?.status === 400) {
      return res.status(400).json({ success: false, error: error.message });
    }
    console.error("[Plugin Explain Error]:", error);
    const classified = classifyGeminiHttpError(error, "Plugin topic explanation");
    res.status(classified.status).json({ success: false, error: classified.message });
  }
});

pluginRouter.post("/quiz", requirePluginAuth, checkRateLimit, async (req, res) => {
  try {
    const result = await executeQuizTool(req.body || {});
    res.json({ success: true, ...result });
  } catch (error: any) {
    if (error?.status === 400) {
      return res.status(400).json({ success: false, error: error.message });
    }
    console.error("[Plugin Quiz Error]:", error);
    const classified = classifyGeminiHttpError(error, "Plugin quiz generation");
    res.status(classified.status).json({ success: false, error: classified.message });
  }
});

pluginRouter.post("/summary", requirePluginAuth, checkRateLimit, async (req, res) => {
  try {
    const result = await executeSummaryTool(req.body || {});
    res.json({ success: true, ...result });
  } catch (error: any) {
    if (error?.status === 400) {
      return res.status(400).json({ success: false, error: error.message });
    }
    console.error("[Plugin Summary Error]:", error);
    const classified = classifyGeminiHttpError(error, "Plugin summary generation");
    res.status(classified.status).json({ success: false, error: classified.message });
  }
});

pluginRouter.post("/check-homework", requirePluginAuth, checkRateLimit, async (req, res) => {
  try {
    const result = await executeCheckHomeworkTool(req.body || {});
    res.json({ success: true, ...result });
  } catch (error: any) {
    if (error?.status === 400) {
      return res.status(400).json({ success: false, error: error.message });
    }
    console.error("[Plugin Homework Error]:", error);
    const classified = classifyGeminiHttpError(error, "Plugin homework checking");
    res.status(classified.status).json({ success: false, error: classified.message });
  }
});

pluginRouter.post("/study-plan", requirePluginAuth, checkRateLimit, async (req, res) => {
  try {
    const result = await executeStudyPlanTool(req.body || {});
    res.json({ success: true, ...result });
  } catch (error: any) {
    if (error?.status === 400) {
      return res.status(400).json({ success: false, error: error.message });
    }
    console.error("[Plugin Study Plan Error]:", error);
    const classified = classifyGeminiHttpError(error, "Plugin study timetable");
    res.status(classified.status).json({ success: false, error: classified.message });
  }
});

/* ============================================================================
 * MCP (Model Context Protocol) JSON-RPC 2.0 Streamable HTTP Router (/api/mcp)
 * Works with Claude Desktop, Cursor, Windsurf, ChatGPT MCP Connectors, Cline, etc.
 * ========================================================================== */

export const mcpRouter: Router = express.Router();

mcpRouter.use(applySafeActionCors);

mcpRouter.get("/", (req, res) => {
  const origin = resolveSafePublicOrigin(req);
  res.json({
    name: "sj-tutor-ai",
    title: "SJ Tutor AI MCP Server",
    version: PLUGIN_VERSION,
    protocolVersion: MCP_PROTOCOL_VERSION,
    transport: "streamable-http-jsonrpc",
    endpoint: `${origin}/api/mcp`,
    tools: MCP_TOOLS.map((t) => t.name),
  });
});

mcpRouter.post("/", async (req, res) => {
  const payload = req.body;
  if (!payload || typeof payload !== "object" || payload.jsonrpc !== "2.0" || typeof payload.method !== "string") {
    return res.status(400).json({
      jsonrpc: "2.0",
      id: payload?.id ?? null,
      error: {
        code: -32600,
        message: "Invalid JSON-RPC 2.0 request. Expected { jsonrpc: '2.0', method: string, ... }.",
      },
    });
  }

  const { id = null, method, params = {} } = payload;

  if (method === "notifications/initialized") {
    return res.status(204).end();
  }

  if (method === "ping") {
    return res.json({ jsonrpc: "2.0", id, result: {} });
  }

  if (method === "initialize") {
    return res.json({
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: {
          tools: { listChanged: false },
          resources: { listChanged: false },
        },
        serverInfo: {
          name: "sj-tutor-ai",
          title: "SJ Tutor AI Educational Plugin",
          version: PLUGIN_VERSION,
        },
        instructions:
          "SJ Tutor AI provides curriculum-aligned academic tutoring with detailed single-prompt explanations (examples, key takeaways, resources used), MCQ quizzes, chapter summaries, homework answer evaluation, and study plans.",
      },
    });
  }

  if (method === "tools/list") {
    return res.json({
      jsonrpc: "2.0",
      id,
      result: {
        tools: MCP_TOOLS,
      },
    });
  }

  if (method === "resources/list") {
    return res.json({
      jsonrpc: "2.0",
      id,
      result: {
        resources: [
          {
            uri: "sjtutor://catalog/rewards",
            name: "SJ Rewards Store Catalog",
            description: "Live catalog of all 19 SJ Rewards Store items with Coin and XP pricing.",
            mimeType: "application/json",
          },
          {
            uri: "sjtutor://guide/capabilities",
            name: "SJ Tutor AI Capabilities Overview",
            description: "Overview of supported educational tools, boards, and languages.",
            mimeType: "text/markdown",
          },
        ],
      },
    });
  }

  if (method === "resources/read") {
    const uri = sanitizeText(params?.uri, 200);
    if (uri === "sjtutor://catalog/rewards") {
      const catalog = executeListRewardsStoreTool({});
      return res.json({
        jsonrpc: "2.0",
        id,
        result: {
          contents: [
            {
              uri,
              mimeType: "application/json",
              text: JSON.stringify(catalog, null, 2),
            },
          ],
        },
      });
    }
    if (uri === "sjtutor://guide/capabilities") {
      return res.json({
        jsonrpc: "2.0",
        id,
        result: {
          contents: [
            {
              uri,
              mimeType: "text/markdown",
              text: `# SJ Tutor AI Capabilities\n- **Single-Prompt Detailed Tutor**: Detailed Explanation, Worked Examples, Key Takeaways, and Resources Used.\n- **Quiz Creator**: Syllabus-aligned MCQs (1–20 questions) for Class 1–12 & College.\n- **Chapter Summary**: Concise revision notes.\n- **Homework Checker**: Evaluates attempted student answers with verdict & correction.\n- **Study Timetable**: Multi-day exam preparation planner.`,
            },
          ],
        },
      });
    }
    return res.json({
      jsonrpc: "2.0",
      id,
      error: { code: -32602, message: `Unknown resource URI: ${uri}` },
    });
  }

  if (method === "tools/call") {
    const authCheck = verifyOptionalPluginKey(req);
    if (!authCheck.ok) {
      return res.status(401).json({
        jsonrpc: "2.0",
        id,
        error: { code: -32001, message: "Unauthorized: valid SJ_PLUGIN_API_KEY Bearer token required." },
      });
    }

    const toolName = sanitizeText(params?.name, 80);
    const toolArgs = params?.arguments && typeof params.arguments === "object" ? params.arguments : {};

    // Rate-limit AI-backed tool calls
    if (toolName !== "sj_list_rewards_store" && enforceRateLimit(req, res)) {
      return;
    }

    try {
      let result: any;
      switch (toolName) {
        case "sj_explain_topic":
          result = await executeExplainTool(toolArgs);
          break;
        case "sj_generate_quiz":
          result = await executeQuizTool(toolArgs);
          break;
        case "sj_generate_summary":
          result = await executeSummaryTool(toolArgs);
          break;
        case "sj_check_homework":
          result = await executeCheckHomeworkTool(toolArgs);
          break;
        case "sj_create_study_plan":
          result = await executeStudyPlanTool(toolArgs);
          break;
        case "sj_list_rewards_store":
          result = executeListRewardsStoreTool(toolArgs);
          break;
        default:
          return res.json({
            jsonrpc: "2.0",
            id,
            error: { code: -32601, message: `Unknown tool: ${toolName}` },
          });
      }

      const primaryText =
        result.explanation ||
        result.summary ||
        result.evaluation ||
        JSON.stringify(result, null, 2);

      return res.json({
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: primaryText }],
          structuredContent: result,
          isError: false,
        },
      });
    } catch (error: any) {
      const classified =
        error?.status === 400
          ? { message: error.message }
          : classifyGeminiHttpError(error, `MCP tool ${toolName}`);
      return res.json({
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: classified.message }],
          isError: true,
        },
      });
    }
  }

  return res.json({
    jsonrpc: "2.0",
    id,
    error: { code: -32601, message: `Unsupported MCP method: ${method}` },
  });
});
