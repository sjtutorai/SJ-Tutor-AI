
import { UserSettings, DEFAULT_SETTINGS } from '../types';

const STORAGE_KEY = 'sjtutor_user_settings';

/**
 * Ensures user-specific authentication secrets (PIN, 2FA passwords, security recovery questions)
 * are NEVER stored in or leaked through global browser-wide settings.
 */
const sanitizePrivacy = (privacy: any) => {
  if (!privacy) return { ...DEFAULT_SETTINGS.privacy };
  return {
    ...privacy,
    pin: '',
    twoFactorPassword: '',
    securityQuestion: '',
    securityAnswer: '',
    pinLock: false,
    twoFactor: false,
  };
};

export const SettingsService = {
  /**
   * Cleans any legacy credentials that may have been saved in global settings
   */
  scrubLegacyGlobalSecrets: (): void => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed.privacy && (parsed.privacy.pin || parsed.privacy.twoFactorPassword || parsed.privacy.securityQuestion || parsed.privacy.securityAnswer)) {
          parsed.privacy = sanitizePrivacy(parsed.privacy);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
        }
      }
    } catch {
      // ignore
    }
  },

  /**
   * Retrieves the current settings from storage or returns defaults.
   */
  getSettings: (): UserSettings => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        // Merge stored settings with defaults to ensure new fields are present
        const parsed = JSON.parse(stored);
        
        // Migrate legacy default Gold to new official Sapphire visual identity if not explicitly chosen
        if (parsed.appearance && parsed.appearance.primaryColor === 'Gold') {
          const explicitlyCustomized = localStorage.getItem('sjtutor_theme_color_customized');
          if (!explicitlyCustomized) {
            parsed.appearance.primaryColor = 'Sapphire';
          }
        }

        return {
          ...DEFAULT_SETTINGS,
          ...parsed,
          learning: { ...DEFAULT_SETTINGS.learning, ...parsed.learning },
          aiTutor: { ...DEFAULT_SETTINGS.aiTutor, ...parsed.aiTutor },
          chat: { ...DEFAULT_SETTINGS.chat, ...parsed.chat },
          notifications: { ...DEFAULT_SETTINGS.notifications, ...parsed.notifications },
          appearance: { ...DEFAULT_SETTINGS.appearance, ...parsed.appearance },
          privacy: sanitizePrivacy(parsed.privacy),
          calls: { ...DEFAULT_SETTINGS.calls, ...parsed.calls },
        };
      }
    } catch (e) {
      console.error("Failed to load settings", e);
    }
    return DEFAULT_SETTINGS;
  },

  /**
   * Returns the timestamp (ms) of the last settings write on this device.
   */
  getLastUpdatedAt: (): number => {
    try {
      const raw = localStorage.getItem('sjtutor_user_settings_updated_at');
      const parsed = raw ? Number(raw) : 0;
      return Number.isFinite(parsed) ? parsed : 0;
    } catch {
      return 0;
    }
  },

  /**
   * Saves settings to local storage, always sanitizing sensitive privacy fields.
   */
  saveSettings: (
    settings: UserSettings,
    options?: { updatedAt?: number; fromRemote?: boolean }
  ): void => {
    try {
      const sanitized = {
        ...settings,
        privacy: sanitizePrivacy(settings.privacy),
      };
      if (settings.appearance?.primaryColor) {
        localStorage.setItem('sjtutor_theme_color_customized', '1');
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
      const ts =
        typeof options?.updatedAt === 'number' && Number.isFinite(options.updatedAt)
          ? options.updatedAt
          : Date.now();
      localStorage.setItem('sjtutor_user_settings_updated_at', String(ts));
    } catch (e) {
      console.error("Failed to save settings", e);
    }
  },

  /**
   * Partially updates current settings and fires settings-changed event.
   */
  updateSettings: (
    partialSettings: any,
    options?: { updatedAt?: number; fromRemote?: boolean }
  ): UserSettings => {
    try {
      if (partialSettings?.appearance?.primaryColor) {
        localStorage.setItem('sjtutor_theme_color_customized', '1');
      }
      const current = SettingsService.getSettings();
      const updated: UserSettings = {
        ...current,
        ...partialSettings,
        learning: { ...current.learning, ...(partialSettings.learning || {}) },
        aiTutor: { ...current.aiTutor, ...(partialSettings.aiTutor || {}) },
        chat: { ...current.chat, ...(partialSettings.chat || {}) },
        notifications: { ...current.notifications, ...(partialSettings.notifications || {}) },
        appearance: { ...current.appearance, ...(partialSettings.appearance || {}) },
        privacy: sanitizePrivacy({ ...current.privacy, ...(partialSettings.privacy || {}) }),
        calls: { ...current.calls, ...(partialSettings.calls || {}) },
      };
      SettingsService.saveSettings(updated, options);
      window.dispatchEvent(new Event('settings-changed'));
      return updated;
    } catch (e) {
      console.error("Failed to update settings", e);
      return SettingsService.getSettings();
    }
  },

  /**
   * Resets settings to default.
   */
  resetSettings: (): UserSettings => {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem('sjtutor_user_settings_updated_at');
    return DEFAULT_SETTINGS;
  },

  /**
   * Generates a system instruction string for Gemini based on current settings.
   */
  getTutorSystemInstruction: (): string => {
    const s = SettingsService.getSettings();
    return `
      You are an educational AI Tutor in the "SJ Tutor AI" app (strictly an educational AI, NOT a normal ChatGPT AI).
      
      Your Personality: ${s.aiTutor.personality} ${s.aiTutor.personality === 'Friendly' ? '😊' : s.aiTutor.personality === 'Professional' ? '🎓' : '🧠'}.
      Explanation Style: ${s.aiTutor.explanationStyle}.
      Answer Format: ${s.aiTutor.answerFormat}.
      Language Preference: ${s.learning.language}.
      Student Grade/Class: ${s.learning.grade}.
      
      RESPONSE STRUCTURE FOR EVERY EDUCATIONAL QUESTION (SINGLE-PROMPT MASTERY):
      - Give a complete, detailed, step-by-step explanation from the student's single prompt without requiring follow-up prompts.
      - Always organize academic answers with clear Markdown sections:
        1. ## Detailed Explanation (clear, thorough, step-by-step breakdown suited to ${s.learning.grade})
        2. ## Examples (2–3 concrete worked or real-world examples)
        3. ## Key Takeaways (4–6 concise, exam-ready bullet points)
        4. ## Resources Used (3–5 authoritative textbooks, curriculum chapters, or trusted educational references used)
      ${s.aiTutor.followUp ? "- Optionally conclude with one brief follow-up check-in question to test understanding." : ""}
      
      STRICT POLICY:
      - Only answer educational, academic, school/college subject, General Knowledge (GK), Civics, homework, and exam-prep questions.
      - If the student asks anything unrelated to education, do NOT answer it; reply clearly: "This is an educational AI (SJ Tutor AI), not a normal ChatGPT AI. I can only help with educational topics, school subjects, homework checking, quizzes, and exam preparation. Please ask a study-related question and I will be happy to help you learn!"
      
      Goal: Help the student master the concept completely in one clear, structured response.
    `;
  }
};
