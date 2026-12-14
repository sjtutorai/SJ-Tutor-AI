import React, { useMemo, useState } from 'react';
import {
  Blocks,
  Check,
  Copy,
  ExternalLink,
  Play,
  Sparkles,
  Terminal,
  BookOpen,
  BrainCircuit,
  FileText,
  Calendar,
  Award,
  CheckCircle2,
  ShieldCheck,
  Loader2,
  AlertCircle,
} from 'lucide-react';

type PlatformTab = 'chatgpt' | 'mcp' | 'openapi' | 'curl';

type DemoToolId =
  | 'explain'
  | 'quiz'
  | 'summary'
  | 'check-homework'
  | 'study-plan'
  | 'rewards-catalog';

interface DemoToolConfig {
  id: DemoToolId;
  mcpName: string;
  label: string;
  method: 'GET' | 'POST';
  path: string;
  description: string;
  icon: React.FC<{ className?: string }>;
  samplePayload?: Record<string, unknown>;
}

const PLUGIN_TOOLS: DemoToolConfig[] = [
  {
    id: 'explain',
    mcpName: 'sj_explain_topic',
    label: 'Explain Topic (Single-Prompt Mastery)',
    method: 'POST',
    path: '/api/plugin/explain',
    description:
      'Returns Detailed Explanation, Worked Examples, Key Takeaways, and Resources Used from a single prompt.',
    icon: Sparkles,
    samplePayload: {
      question: "Explain Newton's Second Law of Motion",
      subject: 'Physics',
      gradeClass: 'Class 9',
      board: 'CBSE',
      language: 'English',
    },
  },
  {
    id: 'quiz',
    mcpName: 'sj_generate_quiz',
    label: 'Generate Practice Quiz',
    method: 'POST',
    path: '/api/plugin/quiz',
    description:
      'Generates curriculum-aligned multiple-choice questions with 4 options, correct answer index, and explanations.',
    icon: BrainCircuit,
    samplePayload: {
      subject: 'Science',
      chapterName: 'Photosynthesis',
      gradeClass: 'Class 10',
      board: 'CBSE',
      difficulty: 'Medium',
      questionCount: 3,
      language: 'English',
    },
  },
  {
    id: 'summary',
    mcpName: 'sj_generate_summary',
    label: 'Chapter Summary & Notes',
    method: 'POST',
    path: '/api/plugin/summary',
    description:
      'Creates structured syllabus-aligned revision notes with definitions, examples, takeaways, and references.',
    icon: FileText,
    samplePayload: {
      subject: 'Biology',
      chapterName: 'Cell Structure and Function',
      gradeClass: 'Class 9',
      board: 'CBSE',
      difficulty: 'Medium',
      language: 'English',
    },
  },
  {
    id: 'check-homework',
    mcpName: 'sj_check_homework',
    label: 'Homework Answer Checker',
    method: 'POST',
    path: '/api/plugin/check-homework',
    description:
      "Evaluates a student's attempted homework answer with a clear verdict, mistake explanation, and right answer.",
    icon: BookOpen,
    samplePayload: {
      question: 'Solve for x: 2x + 6 = 14',
      studentAnswer: 'x = 5',
      subject: 'Mathematics',
      gradeClass: 'Class 8',
      board: 'CBSE',
      language: 'English',
    },
  },
  {
    id: 'study-plan',
    mcpName: 'sj_create_study_plan',
    label: 'Exam Study Timetable',
    method: 'POST',
    path: '/api/plugin/study-plan',
    description: 'Builds a realistic multi-day study plan tailored to subjects, daily study hours, and exam date.',
    icon: Calendar,
    samplePayload: {
      subjects: 'Mathematics, Science, English',
      examDate: '2026-12-30',
      hoursPerDay: 3,
      gradeClass: 'Class 10',
      language: 'English',
    },
  },
  {
    id: 'rewards-catalog',
    mcpName: 'sj_list_rewards_store',
    label: 'SJ Rewards Store Catalog',
    method: 'GET',
    path: '/api/plugin/rewards-catalog',
    description: 'Lists all 19 SJ Rewards Store items with their Coin and XP prices across all 5 categories.',
    icon: Award,
  },
];

export const PluginHubView: React.FC = () => {
  const [activePlatform, setActivePlatform] = useState<PlatformTab>('chatgpt');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedToolId, setSelectedToolId] = useState<DemoToolId>('rewards-catalog');
  const [payloadText, setPayloadText] = useState<string>('');
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [testError, setTestError] = useState<string | null>(null);
  const [testDurationMs, setTestDurationMs] = useState<number | null>(null);

  const origin = useMemo(() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      return window.location.origin;
    }
    return 'https://sjtutorai.vercel.app';
  }, []);

  const endpoints = useMemo(
    () => [
      {
        id: 'openapi-json',
        label: 'ChatGPT Custom GPT Actions (OpenAPI 3.1 JSON)',
        url: `${origin}/openapi.json`,
        hint: 'Paste directly into ChatGPT -> Create a GPT -> Actions -> Import from URL',
      },
      {
        id: 'ai-plugin',
        label: 'OpenAI AI Plugin Manifest (ai-plugin.json)',
        url: `${origin}/.well-known/ai-plugin.json`,
        hint: 'Standard /.well-known/ai-plugin.json discovery manifest',
      },
      {
        id: 'mcp-server',
        label: 'MCP Server Endpoint (Claude, Cursor, Windsurf, ChatGPT MCP)',
        url: `${origin}/api/mcp`,
        hint: 'Model Context Protocol (JSON-RPC 2.0 Streamable HTTP) exposing all 6 SJ Tutor AI tools',
      },
      {
        id: 'llms-txt',
        label: 'AI Agent Discovery Index (llms.txt)',
        url: `${origin}/llms.txt`,
        hint: 'Machine-readable capabilities directory for Perplexity, Claude, and web AI agents',
      },
    ],
    [origin]
  );

  const selectedTool = useMemo(
    () => PLUGIN_TOOLS.find((t) => t.id === selectedToolId) || PLUGIN_TOOLS[0],
    [selectedToolId]
  );

  const handleSelectTool = (tool: DemoToolConfig) => {
    setSelectedToolId(tool.id);
    setPayloadText(tool.samplePayload ? JSON.stringify(tool.samplePayload, null, 2) : '');
    setTestResult(null);
    setTestError(null);
    setTestDurationMs(null);
  };

  const handleCopy = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      // Fallback ignored silently
    }
  };

  const mcpConfigSnippet = useMemo(
    () =>
      JSON.stringify(
        {
          mcpServers: {
            'sj-tutor-ai': {
              url: `${origin}/api/mcp`,
              transport: 'http',
            },
          },
        },
        null,
        2
      ),
    [origin]
  );

  const curlSnippet = useMemo(
    () => `curl -X POST "${origin}/api/plugin/explain" \\
  -H "Content-Type: application/json" \\
  -d '{
    "question": "Explain Photosynthesis step by step",
    "subject": "Biology",
    "gradeClass": "Class 10",
    "board": "CBSE",
    "language": "English"
  }'`,
    [origin]
  );

  const handleRunLiveTest = async () => {
    setIsTesting(true);
    setTestResult(null);
    setTestError(null);
    setTestDurationMs(null);
    const startedAt = performance.now();

    try {
      let parsedBody: Record<string, unknown> | undefined;
      if (selectedTool.method === 'POST') {
        try {
          parsedBody = payloadText.trim() ? JSON.parse(payloadText) : selectedTool.samplePayload;
        } catch {
          throw new Error('Request JSON is invalid. Please fix the JSON syntax before running.');
        }
      }

      const res = await fetch(selectedTool.path, {
        method: selectedTool.method,
        headers: selectedTool.method === 'POST' ? { 'Content-Type': 'application/json' } : undefined,
        body: selectedTool.method === 'POST' ? JSON.stringify(parsedBody || {}) : undefined,
      });

      const data = await res.json();
      setTestDurationMs(Math.round(performance.now() - startedAt));
      if (!res.ok) {
        setTestError(data?.error || `Request failed with status ${res.status}`);
      } else {
        setTestResult(JSON.stringify(data, null, 2));
      }
    } catch (err: any) {
      setTestDurationMs(Math.round(performance.now() - startedAt));
      setTestError(err?.message || 'Failed to test plugin endpoint.');
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <div className="w-full max-w-6xl mx-auto pb-12 space-y-6">
      {/* Header Banner */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              <Blocks className="w-4 h-4" />
              <span>Universal AI Plugin &amp; MCP Server</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Connect SJ Tutor AI to ChatGPT &amp; Other AI Assistants
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
              Use SJ Tutor AI directly inside ChatGPT (Custom GPT Actions), Claude, Cursor, Windsurf, Gemini, or any OpenAPI / MCP-compatible AI agent.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <a
              href={`${origin}/openapi.json`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition-colors"
            >
              <span>OpenAPI Spec</span>
              <ExternalLink className="w-4 h-4" />
            </a>
            <a
              href={`${origin}/.well-known/ai-plugin.json`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 text-sm font-semibold transition-colors"
            >
              <span>ai-plugin.json</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </div>

        {/* Live Discovery URLs */}
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {endpoints.map((ep) => (
            <div
              key={ep.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 flex flex-col justify-between gap-2"
            >
              <div>
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200">{ep.label}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{ep.hint}</p>
              </div>
              <div className="flex items-center gap-2">
                <code className="flex-1 text-xs font-mono text-indigo-700 dark:text-indigo-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-2 truncate">
                  {ep.url}
                </code>
                <button
                  type="button"
                  onClick={() => handleCopy(ep.id, ep.url)}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                >
                  {copiedId === ep.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Step-by-Step Connection Guides */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Quick Setup Guides
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Choose your AI platform to connect SJ Tutor AI in under 60 seconds.
            </p>
          </div>
          <div className="inline-flex flex-wrap gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
            {(
              [
                { id: 'chatgpt', label: 'ChatGPT' },
                { id: 'mcp', label: 'Claude / Cursor (MCP)' },
                { id: 'openapi', label: 'Gemini / OpenAPI' },
                { id: 'curl', label: 'REST / cURL' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActivePlatform(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  activePlatform === tab.id
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {activePlatform === 'chatgpt' && (
          <div className="space-y-4">
            <ol className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
              <li className="flex gap-3">
                <span className="w-6 h-6 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <span>
                  Open <strong>ChatGPT</strong> → go to <strong>Explore GPTs</strong> → click <strong>Create</strong> → switch to the <strong>Configure</strong> tab.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="w-6 h-6 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <span>
                  Scroll down to <strong>Actions</strong>, click <strong>Create new action</strong>, then click <strong>Import from URL</strong>.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="w-6 h-6 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  3
                </span>
                <div className="flex-1 space-y-2">
                  <span>Paste this OpenAPI URL and click <strong>Import</strong>:</span>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 text-xs font-mono bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 text-indigo-700 dark:text-indigo-300 truncate">
                      {origin}/openapi.json
                    </code>
                    <button
                      type="button"
                      onClick={() => handleCopy('chatgpt-url', `${origin}/openapi.json`)}
                      className="px-3 py-2 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedId === 'chatgpt-url' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedId === 'chatgpt-url' ? 'Copied' : 'Copy URL'}</span>
                    </button>
                  </div>
                </div>
              </li>
              <li className="flex gap-3">
                <span className="w-6 h-6 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  4
                </span>
                <span>
                  Set <strong>Privacy Policy</strong> to <code className="font-mono text-xs">{origin}/privacy</code> and save. ChatGPT can now explain topics, generate quizzes, summarize chapters, check homework, and build study plans via SJ Tutor AI!
                </span>
              </li>
            </ol>
          </div>
        )}

        {activePlatform === 'mcp' && (
          <div className="space-y-3">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Add this Streamable HTTP MCP server entry to <strong>Claude Desktop</strong>, <strong>Cursor</strong>, <strong>Windsurf</strong>, <strong>Cline</strong>, or <strong>ChatGPT MCP Connectors</strong>:
            </p>
            <div className="relative">
              <pre className="rounded-xl bg-slate-950 text-slate-100 p-4 text-xs font-mono overflow-x-auto border border-slate-800">
                {mcpConfigSnippet}
              </pre>
              <button
                type="button"
                onClick={() => handleCopy('mcp-json', mcpConfigSnippet)}
                className="absolute top-3 right-3 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedId === 'mcp-json' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedId === 'mcp-json' ? 'Copied' : 'Copy JSON'}</span>
              </button>
            </div>
          </div>
        )}

        {activePlatform === 'openapi' && (
          <div className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
            <p>
              Compatible with <strong>Vertex AI Agent Builder</strong>, <strong>Google Gemini Extensions</strong>, <strong>LangChain OpenAPI Toolkit</strong>, <strong>Dify</strong>, and <strong>Make / Zapier AI Actions</strong>.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200">OpenAPI 3.1 JSON</p>
                <code className="block text-xs font-mono text-indigo-600 dark:text-indigo-400 truncate">
                  {origin}/openapi.json
                </code>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200">OpenAPI 3.1 YAML</p>
                <code className="block text-xs font-mono text-indigo-600 dark:text-indigo-400 truncate">
                  {origin}/openapi.yaml
                </code>
              </div>
            </div>
          </div>
        )}

        {activePlatform === 'curl' && (
          <div className="space-y-3">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Call any SJ Tutor AI plugin endpoint directly from your own AI agent, backend, or automation workflow:
            </p>
            <div className="relative">
              <pre className="rounded-xl bg-slate-950 text-slate-100 p-4 text-xs font-mono overflow-x-auto border border-slate-800">
                {curlSnippet}
              </pre>
              <button
                type="button"
                onClick={() => handleCopy('curl-cmd', curlSnippet)}
                className="absolute top-3 right-3 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedId === 'curl-cmd' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedId === 'curl-cmd' ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>
        )}

        <div className="flex items-start gap-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/50 p-3.5 text-xs text-emerald-800 dark:text-emerald-300">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            <strong>Built-in Protection:</strong> All plugin endpoints run server-side with rate limiting, strict input validation, and educational-only guardrails. You can optionally require Bearer token authentication by setting <code className="font-mono">SJ_PLUGIN_API_KEY</code> in Settings &gt; Secrets.
          </span>
        </div>
      </section>

      {/* Interactive Live Plugin Tool Tester */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Terminal className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              <span>Available Plugin Tools &amp; Live Tester</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Select any tool exposed to ChatGPT &amp; MCP clients and test it live right here.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Tool Selector List */}
          <div className="lg:col-span-5 space-y-2">
            {PLUGIN_TOOLS.map((tool) => {
              const Icon = tool.icon;
              const isSelected = tool.id === selectedTool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => handleSelectTool(tool)}
                  className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-indigo-50/80 dark:bg-indigo-950/40 border-indigo-400 dark:border-indigo-700'
                      : 'bg-slate-50/60 dark:bg-slate-950/40 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Icon className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                      <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {tool.label}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 shrink-0">
                      {tool.method}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                    {tool.description}
                  </p>
                  <p className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400 mt-1.5">
                    {tool.path} · MCP: {tool.mcpName}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Interactive Runner Panel */}
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 p-4 flex flex-col gap-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-indigo-600 text-white">
                  {selectedTool.method}
                </span>
                <code className="text-xs font-mono text-slate-800 dark:text-slate-200 truncate">
                  {selectedTool.path}
                </code>
              </div>
              <button
                type="button"
                onClick={handleRunLiveTest}
                disabled={isTesting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
              >
                {isTesting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Running...</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>Test Plugin Live</span>
                  </>
                )}
              </button>
            </div>

            {selectedTool.method === 'POST' ? (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  JSON Request Body
                </label>
                <textarea
                  value={payloadText}
                  onChange={(e) => setPayloadText(e.target.value)}
                  rows={7}
                  spellCheck={false}
                  className="w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                This is a read-only GET endpoint — click <strong>Test Plugin Live</strong> to fetch the live JSON response.
              </p>
            )}

            <div className="space-y-1.5 flex-1 flex flex-col">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <span>Live Plugin Response</span>
                  {testDurationMs !== null && (
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      ({testDurationMs}ms)
                    </span>
                  )}
                </span>
                {testResult && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    200 OK
                  </span>
                )}
              </div>

              {testError ? (
                <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-3.5 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{testError}</span>
                </div>
              ) : testResult ? (
                <pre className="rounded-xl bg-slate-950 text-emerald-300 p-3.5 text-xs font-mono overflow-auto max-h-80 border border-slate-800 whitespace-pre-wrap break-words">
                  {testResult}
                </pre>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  Click <strong>Test Plugin Live</strong> to verify the real response returned to ChatGPT, Claude, and other AI clients.
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
