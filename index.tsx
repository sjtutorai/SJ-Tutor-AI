
import React, { ReactNode, ErrorInfo } from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import { NotificationProvider } from './components/NotificationContext';
import { StreakProvider } from './components/StreakContext';
import { GamificationProvider } from './components/GamificationContext';
import { purgeBloatedLocalStorage } from './utils/storageGuard';

interface ErrorBoundaryProps {
  children?: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

const isRecoverableFirestoreCrash = (error: unknown): boolean => {
  const msg =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
      ? error
      : String((error as { message?: string })?.message || '');
  return (
    msg.includes('INTERNAL ASSERTION FAILED') ||
    msg.includes('ID: b815') ||
    msg.includes('ID: ca9') ||
    msg.includes('Loading chunk') ||
    msg.includes('Failed to fetch dynamically imported module')
  );
};

// Resilient Error Boundary Component with automatic recovery for transient Firestore SDK assertions
class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState;
  public props: ErrorBoundaryProps;

  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.props = props;
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Uncaught error:", error, errorInfo);
    if (typeof window !== 'undefined' && isRecoverableFirestoreCrash(error)) {
      try {
        const lastAutoReload = Number(sessionStorage.getItem('sjtutor_last_auto_recovery') || '0');
        const now = Date.now();
        if (now - lastAutoReload > 12000) {
          sessionStorage.setItem('sjtutor_last_auto_recovery', String(now));
          purgeBloatedLocalStorage();
          window.location.reload();
        }
      } catch {
        // Fall through to clean manual recovery button
      }
    }
  }

  render() {
    if (this.state.hasError) {
      const isTransientSync = isRecoverableFirestoreCrash(this.state.error);
      return (
        <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-slate-50 dark:bg-slate-950 text-center font-sans">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-7">
            <h1 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
              {isTransientSync ? 'Reconnecting to SJ Tutor AI' : 'Something went wrong'}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 mb-6 leading-relaxed">
              {isTransientSync
                ? 'A temporary cloud sync hiccup occurred. Your study data is safe—click below to reload cleanly.'
                : 'An unexpected display issue occurred. Reloading the page will restore your session safely.'}
            </p>
            <button
              type="button"
              onClick={() => {
                purgeBloatedLocalStorage();
                window.location.reload();
              }}
              className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl shadow-sm transition-colors cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

// Global error guards to suppress unhandled errors and transient Firestore watch-stream assertions
if (typeof window !== 'undefined') {
  window.onerror = function(msg, url, line, col, error) {
    if (isRecoverableFirestoreCrash(error || msg)) {
      console.warn('[SJ Tutor AI Intercepted Firestore Sync Reset]:', msg);
      return true;
    }
    console.warn('[SJ Tutor AI Intercepted Window Error]:', msg, url ? `${url}:${line}:${col}` : '', error);
    return true;
  };

  window.addEventListener('error', (event) => {
    if (!event) return;
    if (typeof event.preventDefault === 'function') event.preventDefault();
    if (typeof event.stopPropagation === 'function') event.stopPropagation();
    if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation();
  }, true);

  window.addEventListener('unhandledrejection', (event) => {
    if (!event) return;
    const reasonStr = (event.reason && (event.reason.message || event.reason.toString())) || '';
    if (
      reasonStr.includes('WebSocket') ||
      reasonStr.includes('vite') ||
      isRecoverableFirestoreCrash(event.reason)
    ) {
      if (typeof event.preventDefault === 'function') event.preventDefault();
      if (typeof event.stopPropagation === 'function') event.stopPropagation();
      if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation();
      return;
    }
    console.warn('[SJ Tutor AI Handled Unhandled Rejection]:', event.reason);
    if (typeof event.preventDefault === 'function') event.preventDefault();
    if (typeof event.stopPropagation === 'function') event.stopPropagation();
    if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation();
  }, true);
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <ErrorBoundary>
      <NotificationProvider>
        <StreakProvider>
          <GamificationProvider>
            <App />
          </GamificationProvider>
        </StreakProvider>
      </NotificationProvider>
    </ErrorBoundary>
  </React.StrictMode>
);
