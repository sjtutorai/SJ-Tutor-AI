import React, { useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Check,
  Copy,
  Link2,
  Lock,
  LogIn,
  MessageSquare,
  Sparkles,
  UserPlus,
  Volume2,
  VolumeX,
} from 'lucide-react';
import Logo from './Logo';
import { PublicTutorSessionData } from '../utils/firebaseUtils';
import { sanitizeTextForSpeech } from '../utils/speechSanitizer';

interface PublicTutorChatViewProps {
  session: PublicTutorSessionData | null;
  isLoading: boolean;
  isAuthModalOpen: boolean;
  onRequireAuth: (mode: 'signin' | 'signup') => void;
  onGoHome: () => void;
}

const GUEST_SCROLL_TRIGGER_PX = 160;
const GUEST_REOPEN_COOLDOWN_MS = 1600;

export const PublicTutorChatView: React.FC<PublicTutorChatViewProps> = ({
  session,
  isLoading,
  isAuthModalOpen,
  onRequireAuth,
  onGoHome,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const hasAutoPromptedRef = useRef<boolean>(false);
  const lastModalClosedAtRef = useRef<number>(0);
  const prevAuthModalOpenRef = useRef<boolean>(isAuthModalOpen);
  const [hasReachedScrollGate, setHasReachedScrollGate] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);

  // Track when the user dismisses the auth modal so inertia scrolling doesn't immediately bounce-reopen it
  useEffect(() => {
    if (prevAuthModalOpenRef.current && !isAuthModalOpen) {
      lastModalClosedAtRef.current = Date.now();
    }
    prevAuthModalOpenRef.current = isAuthModalOpen;
  }, [isAuthModalOpen]);

  // Reset scroll gate whenever a different session ID loads
  useEffect(() => {
    hasAutoPromptedRef.current = false;
    setHasReachedScrollGate(false);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [session?.id]);

  // Stop speech synthesis on unmount
  useEffect(() => {
    return () => {
      try {
        window.speechSynthesis?.cancel();
      } catch {
        // ignore
      }
    };
  }, []);

  // Filter out the default greeting message when there's an actual conversation
  const displayMessages = useMemo(() => {
    if (!session?.messages?.length) return [];
    const msgs = session.messages;
    if (
      msgs.length > 1 &&
      msgs[0].role === 'model' &&
      (msgs[0].id.startsWith('msg-welcome') || msgs[0].text.includes("I'm **SJ Tutor AI**"))
    ) {
      return msgs.slice(1);
    }
    return msgs;
  }, [session]);

  const triggerGuestAuthPrompt = (preferredMode: 'signin' | 'signup' = 'signin') => {
    if (isAuthModalOpen) return;
    const now = Date.now();
    if (now - lastModalClosedAtRef.current < GUEST_REOPEN_COOLDOWN_MS) return;
    hasAutoPromptedRef.current = true;
    setHasReachedScrollGate(true);
    onRequireAuth(preferredMode);
  };

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el || isAuthModalOpen) return;

    const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
    if (maxScroll <= 24) return;

    const triggerOffset = Math.min(GUEST_SCROLL_TRIGGER_PX, Math.max(64, maxScroll * 0.3));
    const hardCapOffset = triggerOffset + 120;

    if (el.scrollTop >= triggerOffset) {
      if (!hasReachedScrollGate) {
        setHasReachedScrollGate(true);
      }
      if (!hasAutoPromptedRef.current) {
        triggerGuestAuthPrompt('signin');
      } else if (el.scrollTop >= hardCapOffset) {
        // Guest dismissed modal and tried to scroll further down — clamp and prompt again
        el.scrollTop = hardCapOffset;
        triggerGuestAuthPrompt('signin');
      }
    }
  };

  const handleWheelDownAtGate = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.deltaY <= 12 || isAuthModalOpen) return;
    const el = scrollContainerRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
    const triggerOffset = Math.min(GUEST_SCROLL_TRIGGER_PX, Math.max(64, maxScroll * 0.3));
    const hardCapOffset = triggerOffset + 120;

    if (hasReachedScrollGate && (el.scrollTop >= hardCapOffset - 10 || maxScroll <= 24)) {
      triggerGuestAuthPrompt('signin');
    }
  };

  const handleCopyMessage = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  };

  const handleCopyShareLink = () => {
    navigator.clipboard?.writeText(window.location.href).catch(() => {});
    setLinkCopied(true);
    window.setTimeout(() => setLinkCopied(false), 2000);
  };

  const toggleSpeech = (messageId: string, text: string) => {
    try {
      if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
      if (speakingMessageId === messageId) {
        window.speechSynthesis.cancel();
        setSpeakingMessageId(null);
      } else {
        window.speechSynthesis.cancel();
        const cleanText = sanitizeTextForSpeech(text);
        if (!cleanText) {
          setSpeakingMessageId(null);
          return;
        }
        const utterance = new SpeechSynthesisUtterance(cleanText);
        utterance.onend = () => setSpeakingMessageId(null);
        utterance.onerror = () => setSpeakingMessageId(null);
        setSpeakingMessageId(messageId);
        window.speechSynthesis.speak(utterance);
      }
    } catch {
      setSpeakingMessageId(null);
    }
  };

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-white dark:bg-[#212121] text-slate-900 dark:text-slate-100 overflow-hidden">
      {/* Minimal Top Bar */}
      <header className="h-14 px-3 sm:px-5 border-b border-slate-200/80 dark:border-white/10 bg-white/90 dark:bg-[#212121]/90 backdrop-blur-md flex items-center justify-between gap-3 shrink-0 z-20">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onGoHome}
            className="w-8 h-8 rounded-full overflow-hidden border border-primary-500/70 bg-white dark:bg-slate-800 shrink-0 cursor-pointer"
            title="SJ Tutor AI Home"
          >
            <Logo className="w-full h-full" iconOnly noBorder />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-bold tracking-tight text-slate-900 dark:text-white truncate">
                {session?.title || 'SJ Tutor AI'}
              </h1>
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wide bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 shrink-0">
                Shared Chat
              </span>
            </div>
            {session?.subtitle && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {session.subtitle}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {session && (
            <button
              type="button"
              onClick={handleCopyShareLink}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
              title="Copy link"
            >
              {linkCopied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span className="text-emerald-600 dark:text-emerald-400">Copied</span>
                </>
              ) : (
                <>
                  <Link2 className="w-3.5 h-3.5" />
                  <span>Copy Link</span>
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => onRequireAuth('signin')}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => onRequireAuth('signup')}
            className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
          >
            Sign Up
          </button>
        </div>
      </header>

      {/* Scrollable Shared Conversation */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        onWheel={handleWheelDownAtGate}
        className="flex-1 overflow-y-auto custom-scrollbar relative"
      >
        {isLoading ? (
          <div className="min-h-full flex flex-col items-center justify-center px-4 py-16 text-center">
            <div className="w-10 h-10 rounded-full border-2 border-slate-200 dark:border-slate-700 border-t-indigo-600 animate-spin mb-4" />
            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
              Loading shared AI Tutor conversation...
            </p>
          </div>
        ) : !session || displayMessages.length === 0 ? (
          <div className="min-h-full flex flex-col items-center justify-center px-4 py-16 text-center max-w-md mx-auto">
            <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-white/10 flex items-center justify-center mb-4">
              <MessageSquare className="w-7 h-7 text-slate-500 dark:text-slate-300" />
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
              Chat not found
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
              This AI Tutor session link may have been deleted or hasn&apos;t been answered yet. Sign in to start a fresh chat with SJ Tutor AI.
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onRequireAuth('signin')}
                className="px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold hover:opacity-90 transition-opacity cursor-pointer"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => onRequireAuth('signup')}
                className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/10 transition-colors cursor-pointer"
              >
                Create Free Account
              </button>
            </div>
          </div>
        ) : (
          <div className="relative max-w-3xl mx-auto w-full px-4 sm:px-6 pt-6 pb-20">
            <div className="space-y-6">
              {displayMessages.map((msg, idx) => {
                const isUser = msg.role === 'user';
                const shouldSoftBlur = hasReachedScrollGate && idx >= 2;
                return (
                  <div
                    key={msg.id}
                    className={`flex w-full transition-all duration-300 ${
                      isUser ? 'justify-end' : 'justify-start'
                    } ${shouldSoftBlur ? 'blur-[5px] select-none pointer-events-none opacity-60' : ''}`}
                  >
                    {isUser ? (
                      <div className="bg-slate-100 dark:bg-[#2f2f2f] text-slate-900 dark:text-slate-100 rounded-3xl px-5 py-3 text-[15px] leading-relaxed max-w-[85%] sm:max-w-[78%]">
                        {msg.images && msg.images.length > 0 && (
                          <div className="mb-2.5 flex flex-wrap gap-2">
                            {msg.images.map((img, i) => (
                              <img
                                key={`${msg.id}-img-${i}`}
                                src={img}
                                alt="Attachment"
                                className="max-h-56 rounded-xl object-contain border border-slate-200/80 dark:border-white/10"
                              />
                            ))}
                          </div>
                        )}
                        <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                      </div>
                    ) : (
                      <div className="flex items-start gap-3.5 w-full min-w-0">
                        <div className="w-7 h-7 mt-0.5 rounded-full overflow-hidden border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-900 flex items-center justify-center shrink-0">
                          <Logo className="w-full h-full" iconOnly noBorder />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="markdown-body text-[15px] leading-7 text-slate-800 dark:text-slate-100 [&_pre]:rounded-xl [&_pre]:border [&_pre]:border-slate-200 dark:[&_pre]:border-white/10 [&_pre]:overflow-x-auto [&_h2]:mt-5 [&_h2]:mb-2 [&_h2]:text-base [&_h2]:font-bold [&_h2]:text-slate-900 dark:[&_h2]:text-white [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5">
                            <ReactMarkdown
                              remarkPlugins={[remarkGfm]}
                              components={{
                                a: ({ href, children }) => {
                                  const safeHref =
                                    typeof href === 'string' && /^https?:\/\//i.test(href.trim())
                                      ? href.trim()
                                      : undefined;
                                  if (!safeHref) {
                                    return (
                                      <span className="font-medium text-indigo-600 dark:text-indigo-400">
                                        {children}
                                      </span>
                                    );
                                  }
                                  return (
                                    <a
                                      href={safeHref}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="font-medium text-indigo-600 dark:text-indigo-400 underline underline-offset-2"
                                    >
                                      {children}
                                    </a>
                                  );
                                },
                              }}
                            >
                              {msg.text}
                            </ReactMarkdown>
                          </div>

                          {msg.text && !shouldSoftBlur && (
                            <div className="mt-2 flex items-center gap-0.5 text-slate-400 dark:text-slate-500">
                              <button
                                type="button"
                                onClick={() => handleCopyMessage(msg.id, msg.text)}
                                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
                                title={copiedId === msg.id ? 'Copied' : 'Copy'}
                                aria-label="Copy response"
                              >
                                {copiedId === msg.id ? (
                                  <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                                ) : (
                                  <Copy className="w-4 h-4" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleSpeech(msg.id, msg.text)}
                                className={`p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer ${
                                  speakingMessageId === msg.id
                                    ? 'text-blue-600 dark:text-blue-400'
                                    : 'hover:text-slate-700 dark:hover:text-slate-200'
                                }`}
                                title={speakingMessageId === msg.id ? 'Stop reading' : 'Read aloud'}
                                aria-label="Read aloud"
                              >
                                {speakingMessageId === msg.id ? (
                                  <VolumeX className="w-4 h-4" />
                                ) : (
                                  <Volume2 className="w-4 h-4" />
                                )}
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Guest Scroll Sign-In / Sign-Up Gate Card */}
            {hasReachedScrollGate && (
              <div className="sticky bottom-6 mt-8 z-10">
                <div className="rounded-2xl border border-slate-200/90 dark:border-white/15 bg-white/95 dark:bg-[#1a1a1a]/95 backdrop-blur-xl shadow-xl p-5 sm:p-6 text-center">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto mb-3">
                    <Lock className="w-5 h-5" />
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                    Sign in or Sign up to keep reading
                  </h3>
                  <p className="mt-1.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    Unlock the full AI Tutor explanation, save this chat to your library, and ask unlimited follow-up questions.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => onRequireAuth('signin')}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs sm:text-sm font-semibold hover:opacity-90 transition-opacity cursor-pointer"
                    >
                      <LogIn className="w-4 h-4" />
                      <span>Sign In</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRequireAuth('signup')}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>Sign Up Free</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Guest CTA Composer */}
      {session && displayMessages.length > 0 && (
        <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 pb-4 pt-2 shrink-0 bg-white dark:bg-[#212121]">
          <button
            type="button"
            onClick={() => onRequireAuth('signup')}
            className="w-full flex items-center justify-between gap-3 bg-slate-100 dark:bg-[#2f2f2f] hover:bg-slate-200/70 dark:hover:bg-[#383838] border border-slate-200/80 dark:border-white/10 rounded-3xl px-4 py-3 text-left transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span className="text-sm text-slate-600 dark:text-slate-300 truncate">
                Sign in or sign up to continue this conversation with SJ Tutor AI...
              </span>
            </div>
            <span className="px-3 py-1.5 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold shrink-0">
              Continue
            </span>
          </button>
        </div>
      )}
    </div>
  );
};

export default PublicTutorChatView;
