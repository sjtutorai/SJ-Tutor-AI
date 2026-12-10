/**
 * Server-side Z.ai (Zhipu GLM) OpenAI-Compatible Client Adapter
 *
 * Exposes a GoogleGenAI-compatible `models.generateContent` and
 * `models.generateContentStream` interface so all existing server AI routes
 * (Quiz, Summary, Homework, AI Tutor, Notes, Timetable, Group Tutor, etc.)
 * seamlessly run on Z.ai when ZAI_API_KEY is configured in process.env.
 */

const DEFAULT_ZAI_BASE_URL = "https://api.z.ai/api/paas/v4";
const DEFAULT_ZAI_MODELS = ["glm-4.5-flash", "glm-4.5", "glm-4.7"];
const DEFAULT_ZAI_VISION_MODEL = "glm-4.5v";

const ALLOWED_ZAI_HOSTS = new Set(["api.z.ai", "open.bigmodel.cn"]);

function resolveSafeZaiBaseUrl(): string {
  const raw = (process.env.ZAI_BASE_URL || "").trim();
  if (!raw) return DEFAULT_ZAI_BASE_URL;
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    const isAllowedHost =
      ALLOWED_ZAI_HOSTS.has(host) ||
      host.endsWith(".z.ai") ||
      host.endsWith(".bigmodel.cn");
    if (parsed.protocol === "https:" && isAllowedHost) {
      return raw.replace(/\/+$/, "");
    }
  } catch {
    // Fall back to default safe Z.ai endpoint
  }
  return DEFAULT_ZAI_BASE_URL;
}

export function getConfiguredZaiModels(): string[] {
  const primary = (process.env.ZAI_MODEL || "").trim();
  const candidates = primary ? [primary, ...DEFAULT_ZAI_MODELS] : [...DEFAULT_ZAI_MODELS];
  const unique: string[] = [];
  for (const m of candidates) {
    if (m && !unique.includes(m)) unique.push(m);
  }
  return unique;
}

export function getConfiguredZaiVisionModel(): string {
  return (process.env.ZAI_VISION_MODEL || "").trim() || DEFAULT_ZAI_VISION_MODEL;
}

type OpenAIMessageContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

interface OpenAIMessage {
  role: "system" | "user" | "assistant";
  content: string | OpenAIMessageContentPart[];
}

function convertPartsToOpenAIContent(
  parts: any[]
): { content: string | OpenAIMessageContentPart[]; hasImages: boolean } {
  const contentParts: OpenAIMessageContentPart[] = [];
  let hasImages = false;

  for (const part of parts) {
    if (!part) continue;
    if (typeof part === "string") {
      if (part.trim()) contentParts.push({ type: "text", text: part });
      continue;
    }
    if (typeof part.text === "string" && part.text.length > 0) {
      contentParts.push({ type: "text", text: part.text });
      continue;
    }
    if (part.inlineData && typeof part.inlineData.data === "string") {
      const mimeType = String(part.inlineData.mimeType || "image/jpeg").split(";")[0].trim().toLowerCase();
      if (mimeType.startsWith("image/")) {
        hasImages = true;
        contentParts.push({
          type: "image_url",
          image_url: { url: `data:${mimeType};base64,${part.inlineData.data}` },
        });
      } else {
        contentParts.push({
          type: "text",
          text: `[Attached file of type ${mimeType}. Rely on the accompanying question text to help the student.]`,
        });
      }
    }
  }

  if (!hasImages) {
    const joined = contentParts
      .map((p) => (p.type === "text" ? p.text : ""))
      .filter(Boolean)
      .join("\n");
    return { content: joined || "Hello", hasImages: false };
  }

  return { content: contentParts, hasImages: true };
}

function extractSystemInstructionText(systemInstruction: any): string {
  if (!systemInstruction) return "";
  if (typeof systemInstruction === "string") return systemInstruction.trim();
  if (typeof systemInstruction === "object" && Array.isArray(systemInstruction.parts)) {
    return systemInstruction.parts
      .map((p: any) => (typeof p?.text === "string" ? p.text : ""))
      .filter(Boolean)
      .join("\n")
      .trim();
  }
  return "";
}

function buildOpenAIMessages(
  contents: any,
  config?: any
): { messages: OpenAIMessage[]; hasImages: boolean } {
  const messages: OpenAIMessage[] = [];
  let hasImages = false;

  const sysLines: string[] = [];
  const rawSys = extractSystemInstructionText(config?.systemInstruction);
  if (rawSys) sysLines.push(rawSys);

  if (config?.responseMimeType === "application/json") {
    sysLines.push(
      "CRITICAL OUTPUT FORMAT: Return ONLY valid raw JSON matching the requested schema. Do NOT wrap the output in markdown code blocks (no ```json), and include no extra text before or after the JSON."
    );
  }

  if (sysLines.length > 0) {
    messages.push({ role: "system", content: sysLines.join("\n\n") });
  }

  if (typeof contents === "string") {
    messages.push({ role: "user", content: contents });
  } else if (Array.isArray(contents)) {
    // Either array of { role, parts } turns OR array of bare Part objects/strings
    const looksLikeTurns = contents.some(
      (item) => item && typeof item === "object" && ("role" in item || "parts" in item)
    );
    if (looksLikeTurns) {
      for (const turn of contents) {
        if (!turn) continue;
        if (typeof turn === "string") {
          messages.push({ role: "user", content: turn });
          continue;
        }
        const role: "user" | "assistant" =
          turn.role === "model" || turn.role === "assistant" ? "assistant" : "user";
        const parts = Array.isArray(turn.parts) ? turn.parts : [turn];
        const converted = convertPartsToOpenAIContent(parts);
        if (converted.hasImages) hasImages = true;
        messages.push({ role, content: converted.content });
      }
    } else {
      const converted = convertPartsToOpenAIContent(contents);
      if (converted.hasImages) hasImages = true;
      messages.push({ role: "user", content: converted.content });
    }
  } else if (contents && typeof contents === "object" && Array.isArray(contents.parts)) {
    const converted = convertPartsToOpenAIContent(contents.parts);
    if (converted.hasImages) hasImages = true;
    messages.push({ role: "user", content: converted.content });
  } else if (contents != null) {
    messages.push({ role: "user", content: String(contents) });
  }

  return { messages, hasImages };
}

async function parseZaiError(res: Response): Promise<Error> {
  let rawText = "";
  try {
    rawText = await res.text();
  } catch {
    rawText = "";
  }
  let message = `Z.ai API error (HTTP ${res.status})`;
  try {
    const parsed = JSON.parse(rawText);
    const errObj = parsed?.error || parsed;
    if (typeof errObj?.message === "string" && errObj.message.trim()) {
      message = errObj.message.trim();
    } else if (typeof parsed?.msg === "string" && parsed.msg.trim()) {
      message = parsed.msg.trim();
    }
  } catch {
    if (rawText.trim()) {
      message = rawText.trim().slice(0, 300);
    }
  }
  const err: any = new Error(message);
  err.status = res.status;
  err.statusCode = res.status;
  return err;
}

export interface ZaiCompatibleClient {
  models: {
    generateContent: (params: {
      model: string;
      contents: any;
      config?: any;
    }) => Promise<{ text: string }>;
    generateContentStream: (params: {
      model: string;
      contents: any;
      config?: any;
    }) => Promise<AsyncIterable<{ text: string }>>;
  };
}

export function createZaiCompatibleClient(
  apiKey: string,
  timeoutMs = 55000
): ZaiCompatibleClient {
  const baseUrl = resolveSafeZaiBaseUrl();
  const endpoint = `${baseUrl}/chat/completions`;

  const buildRequestBody = (
    params: { model: string; contents: any; config?: any },
    stream: boolean
  ) => {
    const { messages, hasImages } = buildOpenAIMessages(params.contents, params.config);
    const targetModel = hasImages ? getConfiguredZaiVisionModel() : params.model;
    const isJsonMode = params.config?.responseMimeType === "application/json";
    const schemaType = String(params.config?.responseSchema?.type || "").toUpperCase();

    const body: Record<string, any> = {
      model: targetModel,
      messages,
      stream,
    };

    // Only set json_object response_format when root schema is OBJECT (ARRAY schemas expect [...])
    if (isJsonMode && schemaType === "OBJECT") {
      body.response_format = { type: "json_object" };
    }

    // Keep JSON/structured tasks fast on GLM-4.5+ / GLM-4.7 by disabling extended thinking tokens
    if (isJsonMode && /^glm-4\.[567]/i.test(targetModel)) {
      body.thinking = { type: "disabled" };
    }

    return body;
  };

  return {
    models: {
      async generateContent(params) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const res = await fetch(endpoint, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify(buildRequestBody(params, false)),
            signal: controller.signal,
          });

          if (!res.ok) {
            throw await parseZaiError(res);
          }

          const data: any = await res.json();
          const msg = data?.choices?.[0]?.message;
          const content =
            typeof msg?.content === "string"
              ? msg.content
              : Array.isArray(msg?.content)
              ? msg.content.map((p: any) => p?.text || "").join("")
              : "";
          return { text: content };
        } catch (err: any) {
          if (err?.name === "AbortError") {
            const timeoutErr: any = new Error(`Z.ai ${params.model} timed out after ${timeoutMs}ms`);
            timeoutErr.status = 504;
            throw timeoutErr;
          }
          throw err;
        } finally {
          clearTimeout(timer);
        }
      },

      async generateContentStream(params) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        let res: Response;
        try {
          res = await fetch(endpoint, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify(buildRequestBody(params, true)),
            signal: controller.signal,
          });
        } catch (err: any) {
          clearTimeout(timer);
          if (err?.name === "AbortError") {
            const timeoutErr: any = new Error(`Z.ai stream ${params.model} timed out after ${timeoutMs}ms`);
            timeoutErr.status = 504;
            throw timeoutErr;
          }
          throw err;
        }

        if (!res.ok) {
          clearTimeout(timer);
          throw await parseZaiError(res);
        }

        if (!res.body) {
          clearTimeout(timer);
          throw new Error("Z.ai returned an empty stream body.");
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder("utf-8");

        async function* streamGenerator(): AsyncIterable<{ text: string }> {
          let buffer = "";
          try {
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;

              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split("\n");
              buffer = lines.pop() || "";

              for (const line of lines) {
                const trimmed = line.trim();
                if (!trimmed || !trimmed.startsWith("data:")) continue;
                const payload = trimmed.replace(/^data:\s*/, "");
                if (payload === "[DONE]") return;

                try {
                  const parsed = JSON.parse(payload);
                  const deltaText = parsed?.choices?.[0]?.delta?.content;
                  if (typeof deltaText === "string" && deltaText.length > 0) {
                    yield { text: deltaText };
                  }
                } catch {
                  // Ignore partial SSE chunk parse notices
                }
              }
            }

            if (buffer.trim().startsWith("data:")) {
              const payload = buffer.trim().replace(/^data:\s*/, "");
              if (payload !== "[DONE]") {
                try {
                  const parsed = JSON.parse(payload);
                  const deltaText = parsed?.choices?.[0]?.delta?.content;
                  if (typeof deltaText === "string" && deltaText.length > 0) {
                    yield { text: deltaText };
                  }
                } catch {
                  // Ignore trailing partial chunk
                }
              }
            }
          } finally {
            clearTimeout(timer);
            try {
              reader.releaseLock();
            } catch {
              // ignore
            }
          }
        }

        return streamGenerator();
      },
    },
  };
}
