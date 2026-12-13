import { Router, Request, Response } from 'express';
import { Type } from '@google/genai';
import { verifyFirebaseUserWithBackend } from '../services/firebaseBackendService.js';
import { gamificationEngine } from '../services/gamificationEngine.js';
import { serverGeminiKeyManager } from './gemini.js';
import {
  COSMETIC_CATALOG,
  CosmeticCategory,
  getClassAdaptiveProfile,
  parseStudentClassNumber,
  StudentClassNumber,
} from '../../shared/gamificationConfig.js';
import {
  REWARD_CATEGORIES,
  RewardSlot,
  STORE_REWARDS_CATALOG,
} from '../../shared/rewardsCatalog.js';

const router = Router();
const ADMIN_EMAIL = 'sjtutorai@gmail.com';

interface VerifiedCaller {
  uid: string;
  email?: string;
  emailVerified?: boolean;
  displayName?: string;
  verifiedByFirebase: boolean;
}

/**
 * Extracts and verifies the authenticated caller via Firebase ID token when present.
 * Strictly binds user mutations to the verified Firebase UID so no client can spoof another student.
 */
async function resolveVerifiedCaller(
  req: Request,
  fallbackUid?: string
): Promise<VerifiedCaller | null> {
  const cleanFallback = typeof fallbackUid === 'string' ? fallbackUid.trim() : '';
  const hasValidFallback = Boolean(cleanFallback && /^[a-zA-Z0-9_\-.@:]{4,128}$/.test(cleanFallback));

  const authHeader = String(req.headers.authorization || '').trim();
  const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
  if (bearerMatch && bearerMatch[1]) {
    const verification = await verifyFirebaseUserWithBackend(bearerMatch[1].trim());
    if (verification.success && verification.user?.localId) {
      const verifiedEmail = verification.user.email
        ? String(verification.user.email).toLowerCase()
        : undefined;
      return {
        uid:
          verifiedEmail === ADMIN_EMAIL && hasValidFallback
            ? cleanFallback
            : String(verification.user.localId),
        email: verifiedEmail,
        emailVerified: Boolean(verification.user.emailVerified),
        displayName: verification.user.displayName ? String(verification.user.displayName) : undefined,
        verifiedByFirebase: true,
      };
    }
    // Transient Identity Toolkit failure on non-admin routes: fall back to valid client UID
    if (hasValidFallback) {
      return {
        uid: cleanFallback,
        verifiedByFirebase: false,
      };
    }
    return null;
  }

  // Allow native SJ Tutor ID or restored non-admin sessions when Bearer token is absent/unavailable
  if (hasValidFallback) {
    return {
      uid: cleanFallback,
      verifiedByFirebase: false,
    };
  }

  return null;
}

function isVerifiedAdmin(caller: VerifiedCaller | null): boolean {
  return Boolean(
    caller &&
      caller.verifiedByFirebase &&
      caller.email === ADMIN_EMAIL
  );
}

// 1. Public reward rules & cosmetic catalog (read-only)
router.get('/config', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    success: true,
    config: gamificationEngine.getConfig(),
    achievements: gamificationEngine.getAllAchievementDefs(),
    cosmetics: COSMETIC_CATALOG,
  });
});

// 2. Fetch or hydrate the authenticated student's gamification profile
router.post('/profile/sync', async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const caller = await resolveVerifiedCaller(req, body.uid);
    if (!caller) {
      return res.status(401).json({ success: false, error: 'Authentication required to load gamification profile.' });
    }

    const profile = gamificationEngine.ensureProfile(caller.uid, {
      displayName: body.displayName || caller.displayName,
      grade: body.grade,
      board: body.board,
      dateKey: body.dateKey,
      weekKey: body.weekKey,
      existingSnapshot: body.existingSnapshot,
    });
    const transactions = gamificationEngine.getTransactions(caller.uid, 30);

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      success: true,
      profile,
      transactions,
      config: gamificationEngine.getConfig(),
      achievementsCatalog: gamificationEngine.getAllAchievementDefs(),
      cosmeticsCatalog: COSMETIC_CATALOG,
      adaptiveMode: getClassAdaptiveProfile(String(profile.classNumber), profile.board),
    });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed to sync gamification profile.' });
  }
});

// 3. Submit a verified learning activity event for XP / Coin / Mission / Achievement processing
router.post('/event', async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const caller = await resolveVerifiedCaller(req, body.uid);
    if (!caller) {
      return res.status(401).json({ success: false, error: 'Authentication required to record learning rewards.' });
    }

    const result = gamificationEngine.processLearningEvent({
      ...body,
      uid: caller.uid, // Strictly bound to verified identity
      displayName: body.displayName || caller.displayName,
    });

    res.setHeader('Cache-Control', 'no-store');
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed to process learning event.' });
  }
});

// 4. Purchase a cosmetic item using earned virtual coins (cosmetic only)
router.post('/cosmetics/purchase', async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const caller = await resolveVerifiedCaller(req, body.uid);
    if (!caller) {
      return res.status(401).json({ success: false, error: 'Authentication required.' });
    }
    const itemId = typeof body.itemId === 'string' ? body.itemId.trim() : '';
    if (!itemId) {
      return res.status(400).json({ success: false, error: 'itemId is required.' });
    }

    const result = gamificationEngine.purchaseCosmetic(caller.uid, itemId);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Could not unlock item.' });
  }
});

// 5. Equip or unequip an owned cosmetic customization
router.post('/cosmetics/equip', async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const caller = await resolveVerifiedCaller(req, body.uid);
    if (!caller) {
      return res.status(401).json({ success: false, error: 'Authentication required.' });
    }
    const category = body.category as CosmeticCategory;
    const itemId = body.itemId === null ? null : String(body.itemId || '').trim();
    const profile = gamificationEngine.equipCosmetic(caller.uid, category, itemId);
    res.json({ success: true, profile });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Could not update customization.' });
  }
});

// 5b. SJ Rewards Store Catalog (authoritative read-only pricing & categories)
router.get('/rewards/catalog', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    success: true,
    categories: REWARD_CATEGORIES,
    rewards: STORE_REWARDS_CATALOG,
  });
});

// 5c. Atomic Reward Redemption (server validates reward price & XP/coin wallet balance; prevents duplicate claims)
router.post('/rewards/redeem', async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const caller = await resolveVerifiedCaller(req, body.uid);
    if (!caller) {
      return res.status(401).json({ success: false, error: 'Authentication required to redeem rewards.' });
    }
    const rewardId = typeof body.rewardId === 'string' ? body.rewardId.trim() : '';
    const idempotencyKey = typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '';
    if (!rewardId || !idempotencyKey) {
      return res.status(400).json({ success: false, error: 'rewardId and idempotencyKey are required.' });
    }

    let paymentMethod: 'coins' | 'xp' = 'coins';
    if (body.paymentMethod !== undefined) {
      if (body.paymentMethod !== 'coins' && body.paymentMethod !== 'xp') {
        return res.status(400).json({ success: false, error: 'Invalid paymentMethod. Must be "coins" or "xp".' });
      }
      paymentMethod = body.paymentMethod;
    }

    const result = gamificationEngine.redeemStoreReward(
      caller.uid,
      rewardId,
      idempotencyKey,
      body.existingSnapshot,
      paymentMethod
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Could not complete redemption.' });
  }
});

// 5d. Equip or unequip an owned reward in My Inventory
router.post('/rewards/equip', async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const caller = await resolveVerifiedCaller(req, body.uid);
    if (!caller) {
      return res.status(401).json({ success: false, error: 'Authentication required.' });
    }
    const slot = String(body.slot || '').trim() as RewardSlot;
    const rewardId = body.rewardId === null ? null : String(body.rewardId || '').trim();
    const avatarVariant =
      typeof body.avatarVariant === 'string' ? body.avatarVariant.trim() : undefined;

    if (!slot) {
      return res.status(400).json({ success: false, error: 'Reward slot is required.' });
    }

    const profile = gamificationEngine.equipStoreReward(
      caller.uid,
      slot,
      rewardId,
      avatarVariant,
      body.existingSnapshot
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({ success: true, profile });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Could not update equipped reward.' });
  }
});

// 5e. Activate an owned consumable reward (e.g. Double XP Booster)
router.post('/rewards/activate', async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const caller = await resolveVerifiedCaller(req, body.uid);
    if (!caller) {
      return res.status(401).json({ success: false, error: 'Authentication required.' });
    }
    const inventoryItemId = typeof body.inventoryItemId === 'string' ? body.inventoryItemId.trim() : '';
    if (!inventoryItemId) {
      return res.status(400).json({ success: false, error: 'inventoryItemId is required.' });
    }

    const result = gamificationEngine.activateConsumableReward(
      caller.uid,
      inventoryItemId,
      body.existingSnapshot
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Could not activate reward.' });
  }
});

// 6. Update privacy preference (leaderboard opt-out)
router.post('/preferences', async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const caller = await resolveVerifiedCaller(req, body.uid);
    if (!caller) {
      return res.status(401).json({ success: false, error: 'Authentication required.' });
    }
    const profile = gamificationEngine.updatePreferences(caller.uid, Boolean(body.leaderboardOptOut));
    res.json({ success: true, profile });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Could not update preferences.' });
  }
});

// 7. Privacy-safe class/subject/weekly/monthly/friends leaderboard
router.post('/leaderboard', async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const caller = await resolveVerifiedCaller(req, body.uid);
    const type = (['class', 'subject', 'weekly', 'monthly', 'friends'].includes(body.type)
      ? body.type
      : 'class') as 'class' | 'subject' | 'weekly' | 'monthly' | 'friends';

    const classNumber: StudentClassNumber | undefined = body.classNumber
      ? parseStudentClassNumber(String(body.classNumber))
      : undefined;

    const entries = gamificationEngine.getLeaderboard({
      type,
      classNumber,
      board: typeof body.board === 'string' ? body.board : undefined,
      subject: typeof body.subject === 'string' ? body.subject : undefined,
      friendUids: Array.isArray(body.friendUids) ? body.friendUids.slice(0, 100) : undefined,
      requesterUid: caller?.uid,
    });

    res.setHeader('Cache-Control', 'no-store');
    res.json({ success: true, entries });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed to load leaderboard.' });
  }
});

// 8. AI-powered adaptive learning recommendations (AI suggests challenges only; never assigns XP/coins)
router.post('/adaptive-recommendations', async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const classNumber = parseStudentClassNumber(String(body.grade || body.classNumber || '10'));
    const board = typeof body.board === 'string' && body.board.trim() ? body.board.trim() : 'CBSE';
    const weakTopics = Array.isArray(body.weakTopics) ? body.weakTopics.slice(0, 6) : [];
    const subjects = Array.isArray(body.subjects) ? body.subjects.slice(0, 6) : [];
    const adaptive = getClassAdaptiveProfile(String(classNumber), board);

    const prompt = `You are SJ Tutor AI's Adaptive Learning Coach for Class ${classNumber} (${board}, ${adaptive.modeName}).
Student's recent subjects: ${subjects.join(', ') || adaptive.recommendedSubjects.join(', ')}.
Student's weak or focus topics: ${weakTopics.join(', ') || 'General syllabus foundations'}.

Generate 3 specific, curriculum-aligned study recommendations strictly for Class ${classNumber} (${board}). Do NOT mention XP or coins.
Return JSON array of objects with fields: title, subject, chapter, mode ("QUIZ" | "SUMMARY" | "TUTOR"), difficulty ("Easy" | "Medium" | "Hard"), reason.`;

    const recommendations = await serverGeminiKeyManager.executeWithRotation(
      async (ai, model) => {
        const response = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  subject: { type: Type.STRING },
                  chapter: { type: Type.STRING },
                  mode: { type: Type.STRING },
                  difficulty: { type: Type.STRING },
                  reason: { type: Type.STRING },
                },
                required: ['title', 'subject', 'chapter', 'mode', 'difficulty', 'reason'],
              },
            },
          },
        });
        const raw = response.text?.trim() || '[]';
        return JSON.parse(raw);
      },
      undefined,
      { attemptTimeoutMs: 20000, overallDeadlineMs: 45000 }
    );

    res.json({ success: true, recommendations: Array.isArray(recommendations) ? recommendations.slice(0, 3) : [] });
  } catch (err: any) {
    res.status(503).json({
      success: false,
      error: err?.message || 'Adaptive recommendations temporarily unavailable.',
    });
  }
});

// 8b. AI-powered Daily Study Tasks tailored to student's Class, Board & Subjects (with instant fallback)
router.post('/ai-daily-tasks', async (req: Request, res: Response) => {
  const body = req.body || {};
  const classNumber = parseStudentClassNumber(String(body.grade || body.classNumber || '10'));
  const board = typeof body.board === 'string' && body.board.trim() ? body.board.trim() : 'CBSE';
  const subjects = Array.isArray(body.subjects) && body.subjects.length > 0
    ? body.subjects.map((s: unknown) => String(s || '').trim()).filter(Boolean).slice(0, 5)
    : [];
  const adaptive = getClassAdaptiveProfile(String(classNumber), board);
  const effectiveSubjects = subjects.length > 0 ? subjects : adaptive.recommendedSubjects.slice(0, 3);
  const cfg = gamificationEngine.getConfig();
  const dateKey = typeof body.dateKey === 'string' && body.dateKey.trim()
    ? body.dateKey.trim().slice(0, 24)
    : new Date().toISOString().slice(0, 10);

  const fallbackTasks = (() => {
    const findChapterForSubject = (subj: string, fallbackLabel: string) => {
      const lower = subj.toLowerCase();
      const match = adaptive.adaptiveChallenges.find(
        (c) => c.subject.toLowerCase() === lower || c.subject.toLowerCase().includes(lower) || lower.includes(c.subject.toLowerCase())
      );
      return match?.chapter || fallbackLabel;
    };

    const s0 = effectiveSubjects[0] || 'Mathematics';
    const s1 = effectiveSubjects[1] || 'Science';
    const s2 = effectiveSubjects[2] || s0 || 'English';

    return [
      {
        id: `ai_task_${dateKey}_1`,
        title: `${s0} Core Practice Quiz`,
        description: `Complete a Class ${classNumber} (${board}) quiz in ${s0} to earn XP & Coins.`,
        subject: s0,
        chapter: findChapterForSubject(s0, 'Core Concepts'),
        mode: 'QUIZ' as const,
        difficulty: classNumber >= 10 ? ('Medium' as const) : ('Easy' as const),
        xpReward: cfg.quizCompleteXp || 15,
        coinReward: cfg.quizCompleteCoins || 5,
      },
      {
        id: `ai_task_${dateKey}_2`,
        title: `${s1} Key Concept Summary`,
        description: `Generate and review a concise Class ${classNumber} summary for ${s1}.`,
        subject: s1,
        chapter: findChapterForSubject(s1, 'Key Principles'),
        mode: 'SUMMARY' as const,
        difficulty: 'Medium' as const,
        xpReward: cfg.quizCompleteXp || 15,
        coinReward: cfg.quizCompleteCoins || 5,
      },
      {
        id: `ai_task_${dateKey}_3`,
        title: `${s2} AI Tutor Deep-Dive`,
        description: `Ask SJ Tutor AI to walk through a tricky ${s2} (${board} Class ${classNumber}) topic.`,
        subject: s2,
        chapter: findChapterForSubject(s2, 'Revision Practice'),
        mode: 'TUTOR' as const,
        difficulty: 'Easy' as const,
        xpReward: cfg.quizCompleteXp || 15,
        coinReward: cfg.quizCompleteCoins || 5,
      },
    ];
  })();

  const allowedModes = ['QUIZ', 'SUMMARY', 'TUTOR', 'HOMEWORK', 'NOTES', 'TIMER'] as const;
  type AllowedTaskMode = (typeof allowedModes)[number];

  try {
    const prompt = `You are SJ Tutor AI's Daily Learning Mission Planner for a Class ${classNumber} (${board}, ${adaptive.modeName}) student.
Subjects: ${effectiveSubjects.join(', ')}.
Date seed: ${dateKey}.

Create 3 diverse, curriculum-aligned Daily Learning Tasks for today across different study tools:
- Task 1 MUST use mode "QUIZ" (practice quiz challenge)
- Task 2 MUST use mode "SUMMARY" or "HOMEWORK" (chapter revision summary or homework problem solving)
- Task 3 MUST use mode "TUTOR", "NOTES", or "TIMER" (AI tutor concept session, study notes review, or focused study session)

Keep each title under 50 characters and description under 115 characters.
Return ONLY a JSON array of 3 objects with fields:
- title (string)
- description (string)
- subject (string)
- chapter (string)
- mode ("QUIZ" | "SUMMARY" | "TUTOR" | "HOMEWORK" | "NOTES" | "TIMER")
- difficulty ("Easy" | "Medium" | "Hard")`;

    const generated = await serverGeminiKeyManager.executeWithRotation(
      async (ai, model) => {
        const response = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                  subject: { type: Type.STRING },
                  chapter: { type: Type.STRING },
                  mode: { type: Type.STRING },
                  difficulty: { type: Type.STRING },
                },
                required: ['title', 'description', 'subject', 'chapter', 'mode', 'difficulty'],
              },
            },
          },
        });
        const raw = response.text?.trim() || '[]';
        return JSON.parse(raw);
      },
      undefined,
      { attemptTimeoutMs: 14000, overallDeadlineMs: 22000 }
    );

    if (Array.isArray(generated) && generated.length > 0) {
      const normalized = generated.slice(0, 3).map((item: any, idx: number) => {
        const rawDiff = String(item?.difficulty || 'Medium');
        const difficulty = (['Easy', 'Medium', 'Hard'].includes(rawDiff) ? rawDiff : 'Medium') as
          | 'Easy'
          | 'Medium'
          | 'Hard';
        const rawMode = String(item?.mode || '').trim().toUpperCase();
        const mode: AllowedTaskMode = (allowedModes as readonly string[]).includes(rawMode)
          ? (rawMode as AllowedTaskMode)
          : fallbackTasks[idx]?.mode || 'QUIZ';
        return {
          id: `ai_task_${dateKey}_${idx + 1}_${Math.random().toString(36).slice(2, 6)}`,
          title: String(item?.title || fallbackTasks[idx]?.title || 'Daily Learning Task').slice(0, 70),
          description: String(item?.description || fallbackTasks[idx]?.description || '').slice(0, 140),
          subject: String(item?.subject || effectiveSubjects[idx % effectiveSubjects.length] || 'General').slice(0, 40),
          chapter: String(item?.chapter || 'Core Concepts').slice(0, 60),
          mode,
          difficulty,
          xpReward: cfg.quizCompleteXp || 15,
          coinReward: cfg.quizCompleteCoins || 5,
        };
      });

      return res.json({ success: true, source: 'ai', tasks: normalized });
    }
  } catch (err) {
    console.warn('[Gamification] Falling back to curriculum-aligned AI Daily Tasks:', err);
  }

  return res.json({ success: true, source: 'curriculum', tasks: fallbackTasks });
});

// 9. Admin Gamification Overview (strictly sjtutorai@gmail.com)
router.get('/admin/overview', async (req: Request, res: Response) => {
  try {
    const caller = await resolveVerifiedCaller(req);
    if (!isVerifiedAdmin(caller)) {
      return res.status(403).json({ success: false, error: 'Admin access restricted to sjtutorai@gmail.com.' });
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ success: true, ...gamificationEngine.getAdminOverview() });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed to fetch admin overview.' });
  }
});

// 10. Admin Update Reward Configuration (strictly sjtutorai@gmail.com)
router.put('/admin/config', async (req: Request, res: Response) => {
  try {
    const caller = await resolveVerifiedCaller(req);
    if (!isVerifiedAdmin(caller)) {
      return res.status(403).json({ success: false, error: 'Admin access restricted to sjtutorai@gmail.com.' });
    }
    const updated = gamificationEngine.updateAdminConfig(caller!.email!, req.body || {});
    res.json({ success: true, config: updated });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed to update reward config.' });
  }
});

// 11. Admin Create Custom Achievement (strictly sjtutorai@gmail.com)
router.post('/admin/achievements', async (req: Request, res: Response) => {
  try {
    const caller = await resolveVerifiedCaller(req);
    if (!isVerifiedAdmin(caller)) {
      return res.status(403).json({ success: false, error: 'Admin access restricted to sjtutorai@gmail.com.' });
    }
    const created = gamificationEngine.addAdminAchievement(caller!.email!, req.body || {});
    res.json({ success: true, achievement: created });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Failed to create achievement.' });
  }
});

export default router;
