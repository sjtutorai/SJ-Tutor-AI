import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import authRoutes from "./server/routes/auth.js";
import geminiRoutes, { serverGeminiKeyManager } from "./server/routes/gemini.js";
import gamificationRoutes from "./server/routes/gamification.js";
import { mountPluginDiscoveryRoutes, pluginRouter, mcpRouter } from "./server/routes/plugin.js";
import { pushNotificationService } from "./server/services/pushNotificationService.js";
import { setupGeminiLiveWebSocket } from "./server/services/geminiLiveService.js";
import { getFirebaseBackendStatus, verifyFirebaseUserWithBackend, checkFirebaseEmailWithBackend } from "./server/services/firebaseBackendService.js";
import path from "path";
import fs from "fs";

// Load .env without overriding already-injected runtime secrets
const envPath = path.resolve(process.cwd(), ".env");
dotenv.config({ path: envPath, override: false });
serverGeminiKeyManager.refresh();

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '50mb' }));
app.use(cors());

// Favicon and brand assets redirect directly to official JPEG logo link
app.get([
  '/favicon.ico',
  '/favicon.png',
  '/favicon-16x16.png',
  '/favicon-32x32.png',
  '/favicon-48x48.png',
  '/favicon-96x96.png',
  '/favicon-144x144.png',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
  '/apple-touch-icon-180x180.png',
  '/android-chrome-192x192.png',
  '/android-chrome-512x512.png',
  '/logo.png',
  '/og-image.png',
  '/images/sjtutor-logo.png'
], (req, res) => {
  res.redirect(302, 'https://i.ibb.co/KpxwNSMS/SJ-Tutor-AI-Logo.jpg');
});

app.get(['/manifest.json', '/site.webmanifest'], (req, res) => {
  const filename = req.path.replace('/', '');
  const filePath = path.resolve(process.cwd(), "public", filename);
  res.setHeader("Content-Type", "application/manifest+json");
  res.setHeader("Cache-Control", "public, max-age=86400");
  res.sendFile(filePath);
});

app.get('/sj_tutor_bg.jpg', (req, res) => {
  const filePath = path.resolve(process.cwd(), "public", "sj_tutor_bg.jpg");
  res.setHeader("Content-Type", "image/jpeg");
  res.setHeader("Cache-Control", "public, max-age=86400");
  res.sendFile(filePath);
});

app.get(['/SJ-Tutor-AI-Logo.jpg', '/logo.jpg', '/SJ-Tutor-AI-Logo.png', '/logo.png'], (req, res) => {
  res.redirect(302, 'https://i.ibb.co/KpxwNSMS/SJ-Tutor-AI-Logo.jpg');
});

// Serve static public assets (favicons, logos, manifests, robots.txt, etc.)
app.use(express.static(path.resolve(process.cwd(), "public"), {
  maxAge: '1d',
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.ico')) {
      res.setHeader('Content-Type', 'image/x-icon');
    }
  }
}));

// Request logging
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// Mount Server-side Gemini API Routes (aliased at /api/ai and /api/gemini)
app.use(["/api/ai", "/api/gemini"], geminiRoutes);
app.use("/api/gamification", gamificationRoutes);

// Mount Universal AI Plugin & MCP (Model Context Protocol) Endpoints
// Enables ChatGPT Custom GPT Actions, Claude/Cursor/Windsurf MCP, Gemini Extensions & AI agents
mountPluginDiscoveryRoutes(app);
app.use("/api/plugin", pluginRouter);
app.use("/api/mcp", mcpRouter);

// SEO Crawler endpoints
app.get("/robots.txt", (req, res) => {
  const robotsPath = path.resolve(process.cwd(), "public", "robots.txt");
  if (fs.existsSync(robotsPath)) {
    res.setHeader("Content-Type", "text/plain");
    res.sendFile(robotsPath);
  } else {
    res.setHeader("Content-Type", "text/plain");
    res.send(`User-agent: Google-Favicon
Allow: /
Allow: /favicon.ico
Allow: /favicon*
Allow: /apple-touch-icon*
Allow: /android-chrome*

User-agent: Googlebot
Allow: /
Allow: /privacy
Allow: /terms
Allow: /about
Allow: /features
Allow: /contact
Allow: /plugin
Allow: /.well-known/ai-plugin.json
Allow: /openapi.json
Allow: /openapi.yaml
Allow: /llms.txt
Allow: /*.jpg$
Allow: /*.png$
Allow: /*.ico$
Allow: /favicon*
Allow: /apple-touch-icon*
Allow: /android-chrome*
Allow: /logo*
Allow: /SJ-Tutor-AI-Logo.jpg
Allow: /SJ-Tutor-AI-Logo.png
Allow: /og-image.png
Allow: /manifest.json
Allow: /site.webmanifest

Disallow: /dashboard
Disallow: /api/
Disallow: /admin
Disallow: /profile
Disallow: /notes
Disallow: /quiz
Disallow: /chat
Disallow: /groups
Disallow: /notifications
Disallow: /history
Disallow: /auth

User-agent: Googlebot-Image
Allow: /
Allow: /*.jpg$
Allow: /*.png$
Allow: /*.ico$
Allow: /favicon*
Allow: /apple-touch-icon*
Allow: /android-chrome*
Allow: /logo*
Allow: /SJ-Tutor-AI-Logo.jpg
Allow: /SJ-Tutor-AI-Logo.png
Allow: /og-image.png

User-agent: *
Allow: /
Allow: /privacy
Allow: /terms
Allow: /about
Allow: /features
Allow: /contact
Allow: /plugin
Allow: /.well-known/ai-plugin.json
Allow: /openapi.json
Allow: /openapi.yaml
Allow: /llms.txt
Allow: /*.jpg$
Allow: /*.png$
Allow: /*.ico$
Allow: /favicon*
Allow: /apple-touch-icon*
Allow: /android-chrome*
Allow: /logo*
Allow: /SJ-Tutor-AI-Logo.jpg
Allow: /SJ-Tutor-AI-Logo.png
Allow: /og-image.png
Allow: /manifest.json
Allow: /site.webmanifest

Disallow: /dashboard
Disallow: /api/
Disallow: /admin
Disallow: /profile
Disallow: /notes
Disallow: /quiz
Disallow: /chat
Disallow: /groups
Disallow: /notifications
Disallow: /history
Disallow: /auth

Sitemap: https://sjtutorai.vercel.app/sitemap.xml`);
  }
});

app.get("/sitemap.xml", (req, res) => {
  const sitemapPath = path.resolve(process.cwd(), "public", "sitemap.xml");
  if (fs.existsSync(sitemapPath)) {
    res.setHeader("Content-Type", "application/xml");
    res.sendFile(sitemapPath);
  } else {
    res.setHeader("Content-Type", "application/xml");
    res.send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://sjtutorai.vercel.app/</loc>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>https://sjtutorai.vercel.app/about</loc>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://sjtutorai.vercel.app/features</loc>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://sjtutorai.vercel.app/privacy</loc>
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
  </url>
  <url>
    <loc>https://sjtutorai.vercel.app/terms</loc>
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
  </url>
  <url>
    <loc>https://sjtutorai.vercel.app/contact</loc>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>
  <url>
    <loc>https://sjtutorai.vercel.app/plugin</loc>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
</urlset>`);
  }
});

// API routes
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// Firebase Backend Status & Hosting Information
app.get("/api/firebase/status", (_req, res) => {
  res.json(getFirebaseBackendStatus());
});

app.get("/api/firebase/hosting-info", (_req, res) => {
  const status = getFirebaseBackendStatus();
  res.json({
    site: status.hostingSite,
    url: status.hostingUrl,
    domains: status.hostingDomainAliases,
    projectId: status.projectId,
    status: "active"
  });
});

app.post("/api/firebase/verify-token", async (req, res) => {
  try {
    const { idToken } = req.body;
    if (!idToken) {
      return res.status(400).json({ error: "idToken is required" });
    }
    const result = await verifyFirebaseUserWithBackend(idToken);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Internal server error" });
  }
});

app.post("/api/firebase/check-email", async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ error: "email is required" });
    }
    const result = await checkFirebaseEmailWithBackend(email);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Internal server error" });
  }
});

app.use("/api/auth", authRoutes);

// Push Notification Subscription Endpoints
app.get("/api/push/vapid-public-key", (req, res) => {
  try {
    const publicKey = pushNotificationService.getPublicKey();
    res.json({ success: true, publicKey });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post("/api/push/subscribe", (req, res) => {
  try {
    const { userId, subscription, userAgent } = req.body;
    if (!userId || !subscription) {
      return res.status(400).json({ success: false, error: "userId and subscription are required" });
    }
    const saved = pushNotificationService.saveSubscription(userId, subscription, userAgent);
    res.json({ success: saved });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post("/api/push/unsubscribe", (req, res) => {
  try {
    const { endpoint, userId } = req.body;
    if (endpoint) {
      pushNotificationService.removeSubscription(endpoint, userId);
    }
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Send general push notification
app.post("/api/notifications/push", async (req, res) => {
  try {
    const { targetUserId = "all", title, body, category, url } = req.body;
    const result = await pushNotificationService.sendGeneralPushNotification(targetUserId, {
      title,
      body,
      category,
      url,
    });
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Call notification dispatch endpoint
app.post("/api/calls/notify", async (req, res) => {
  try {
    const { callId, callerId, callerName, callerAvatar, receiverId, receiverName, type = "audio" } = req.body;
    console.log(`[CALL NOTIFY API] Incoming ${type} call from ${callerName} (${callerId}) to ${receiverName} (${receiverId}), callId: ${callId}`);

    // Trigger high-priority Web Push to receiver's background devices
    let pushResult = { sentCount: 0, failureCount: 0 };
    if (receiverId) {
      pushResult = await pushNotificationService.sendCallPushNotification(receiverId, {
        callId,
        callerId,
        callerName: callerName || "A Scholar",
        callerAvatar,
        type: type === "video" ? "video" : "audio",
      });
    }

    res.json({ 
      success: true, 
      callId, 
      sentCount: pushResult.sentCount,
      failureCount: pushResult.failureCount,
      message: "Call notification broadcasted successfully" 
    });
  } catch (err: any) {
    console.error("[CALL NOTIFY API Error]:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Call decline endpoint (called from background Service Worker notification button)
app.post("/api/calls/decline", async (req, res) => {
  try {
    const { callId } = req.body;
    console.log(`[CALL DECLINE API] Call declined via background notification: ${callId}`);
    res.json({ success: true, callId });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Call dismiss endpoint to clear active call notifications across devices
app.post("/api/calls/dismiss", async (req, res) => {
  try {
    const { callId, receiverId, callerId } = req.body;
    console.log(`[CALL DISMISS API] Call notification dismissed: ${callId} for receiver: ${receiverId}, caller: ${callerId}`);
    if (receiverId) {
      pushNotificationService.sendDismissCallPushNotification(receiverId, callId).catch(() => {});
    }
    if (callerId) {
      pushNotificationService.sendDismissCallPushNotification(callerId, callId).catch(() => {});
    }
    res.json({ success: true, callId });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Audio Transcription Endpoint using Gemini AI
app.post("/api/transcribe-audio", async (req, res) => {
  try {
    const { audio, mimeType = "audio/webm", language = "English" } = req.body || {};
    if (!audio) {
      return res.status(400).json({ success: false, error: "Audio data is required" });
    }

    let cleanBase64 = audio;
    let finalMimeType = mimeType;
    if (typeof audio === "string" && audio.startsWith("data:")) {
      const parts = audio.split(";base64,");
      if (parts.length === 2) {
        finalMimeType = parts[0].replace("data:", "");
        cleanBase64 = parts[1];
      }
    }
    // Strip codec suffixes (e.g. "audio/webm;codecs=opus" -> "audio/webm") for Gemini API compatibility
    const normalizedMimeType = String(finalMimeType || "audio/webm").split(";")[0].trim() || "audio/webm";

    const prompt = `Transcribe all spoken words in this audio recording accurately and faithfully. 
Preserve the speaker's language (primarily ${language} or any spoken language in the audio).
Return ONLY the raw transcription text with proper capitalization and punctuation. 
Do NOT include any timestamps, markdown labels, explanations, or quotes. 
If the audio is completely silent or contains no discernible speech, return an empty string.`;

    const transcript = await serverGeminiKeyManager.executeWithRotation(
      async (ai, modelName) => {
        const response = await ai.models.generateContent({
          model: modelName,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: normalizedMimeType,
                  data: cleanBase64,
                },
              },
              {
                text: prompt,
              },
            ],
          },
        });

        return response.text?.trim() || "";
      },
      ["gemini-3.5-transcribe", "gemini-3.5-flash-lite", "gemini-4-hydrogen"],
      { attemptTimeoutMs: 25000, overallDeadlineMs: 60000 }
    );

    res.json({ success: true, transcript });
  } catch (error: any) {
    console.error("[Audio Transcription API Error]:", error);
    const status = Number(error?.status || error?.statusCode) === 429 ? 429 : 500;
    const msg = String(error?.message || "");
    const friendly =
      status === 429 || msg.toLowerCase().includes("quota") || msg.toLowerCase().includes("resource_exhausted")
        ? "Audio transcription quota is temporarily full. Please wait a moment and try again."
        : msg || "Failed to transcribe audio";
    res.status(status).json({ success: false, error: friendly });
  }
});

// Ensure any unmatched /api/* route always returns JSON rather than falling through to Vite/SPA with an empty 404
app.use("/api", (_req, res) => {
  res.status(404).json({
    success: false,
    error: "API endpoint not found",
  });
});

// Global Error Handler
// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: any, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("❌ Global Error Handler:", err);
  if (res.headersSent) {
    if (!res.writableEnded) res.end();
    return;
  }
  res.status(err?.status || 500).json({ 
    success: false,
    message: "Internal Server Error", 
    error: err.message || "Unknown error" 
  });
});

// Vite middleware for development
async function startServer() {
  app.get("/quiz/:classSlug/:subjectSlug/:chapterSlug", async (req, res, next) => {
    try {
      const { classSlug, subjectSlug, chapterSlug } = req.params;
      
      const formatTitle = (s: string) => s.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      const chapterStr = formatTitle(chapterSlug);
      const classStr = formatTitle(classSlug);
      const subjectStr = formatTitle(subjectSlug);
      
      const title = `${chapterStr} Quiz | ${classStr} ${subjectStr} | SJ Tutor AI`;
      const desc = `📚 Test your knowledge with this quiz on ${chapterStr} (Class ${classStr}, ${subjectStr}) in SJ Tutor AI. Challenge yourself now!`;
      
      const metaTags = `
        <title>${title}</title>
        <meta name="description" content="${desc}">
        <meta property="og:title" content="📖 ${chapterStr} Quiz">
        <meta property="og:description" content="${classStr} ${subjectStr} Practice with SJ Tutor AI">
        <meta property="og:type" content="website">
        <meta name="twitter:card" content="summary_large_image">
        <meta name="twitter:title" content="${title}">
        <meta name="twitter:description" content="${desc}">
        <link rel="canonical" href="https://sjtutorai.vercel.app/quiz/${classSlug}/${subjectSlug}/${chapterSlug}">
      `;

      if (process.env.NODE_ENV !== "production") {
         next();
      } else {
         const indexPath = path.resolve(process.cwd(), "dist", "index.html");
         let html = await fs.promises.readFile(indexPath, 'utf-8');
         html = html.replace(/<title>.*?<\/title>/i, metaTags);
         res.send(html);
      }
    } catch (e) {
      next(e);
    }
  });

  // Handle shared content routes with open graph tags and SPA entry fallback
  app.get(["/share/:shareId", "/shared/:shareId"], async (req, res, next) => {
    try {
      const { shareId } = req.params;
      const title = `Shared Study Material | SJ Tutor AI - Personalised AI Tutor for Students`;
      const desc = `Access interactive practice quizzes, comprehensive chapter summaries, and AI homework solutions on SJ Tutor AI.`;

      const metaTags = `
        <title>${title}</title>
        <meta name="description" content="${desc}">
        <meta property="og:title" content="🎓 ${title}">
        <meta property="og:description" content="${desc}">
        <meta property="og:type" content="website">
        <meta name="twitter:card" content="summary_large_image">
        <meta name="twitter:title" content="${title}">
        <meta name="twitter:description" content="${desc}">
        <link rel="canonical" href="https://sjtutorai.vercel.app/share/${shareId}">
      `;

      if (process.env.NODE_ENV !== "production") {
        next();
      } else {
        const indexPath = path.resolve(process.cwd(), "dist", "index.html");
        if (fs.existsSync(indexPath)) {
          let html = await fs.promises.readFile(indexPath, 'utf-8');
          html = html.replace(/<title>.*?<\/title>/i, metaTags);
          res.send(html);
        } else {
          next();
        }
      }
    } catch (e) {
      next(e);
    }
  });

  let viteServer: any = null;

  if (process.env.NODE_ENV !== "production") {
    app.get("/@vite/client", (_req, res) => {
      res.setHeader("Content-Type", "application/javascript; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
    prune() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    const { createServer: createViteServer } = await import("vite");
    viteServer = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true, hmr: false, ws: false },
      appType: "spa",
    });
    app.use(viteServer.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("{*path}", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const httpServer = app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });

  setupGeminiLiveWebSocket(httpServer);

  httpServer.on("error", (err: any) => {
    console.error("Server listen error:", err);
    process.exit(1);
  });

  const shutdown = async () => {
    httpServer.close(() => {
      if (viteServer) {
        viteServer.close().finally(() => process.exit(0));
      } else {
        process.exit(0);
      }
    });
    setTimeout(() => process.exit(0), 3000).unref();
  };

  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
}

startServer().catch((err) => {
  console.error("Fatal error starting server:", err);
  process.exit(1);
});
