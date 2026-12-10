import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  CheckCircle2,
  Plus,
  RefreshCw,
  Save,
  Shield,
  Sliders,
} from 'lucide-react';
import {
  AdminGamificationOverview,
  createAdminAchievement,
  fetchAdminGamificationOverview,
  updateAdminRewardConfig,
} from '../services/gamificationService';
import {
  AchievementDefinition,
  DEFAULT_REWARD_CONFIG,
  RewardRuleConfig,
} from '../shared/gamificationConfig';

const REWARD_FIELDS: Array<{
  xpKey: keyof RewardRuleConfig;
  coinKey: keyof RewardRuleConfig;
  label: string;
}> = [
  { xpKey: 'tutorSessionXp', coinKey: 'tutorSessionCoins', label: 'AI Tutor Session' },
  { xpKey: 'quizCompleteXp', coinKey: 'quizCompleteCoins', label: 'Complete Quiz' },
  { xpKey: 'quizAccuracy80BonusXp', coinKey: 'quizAccuracy80BonusCoins', label: '80% Accuracy Bonus' },
  { xpKey: 'quizAccuracy100BonusXp', coinKey: 'quizAccuracy100BonusCoins', label: '100% Accuracy Bonus' },
  { xpKey: 'chapterCompleteXp', coinKey: 'chapterCompleteCoins', label: 'Chapter Completion' },
  { xpKey: 'revisionSessionXp', coinKey: 'revisionSessionCoins', label: 'Revision Session' },
  { xpKey: 'dailyMissionXp', coinKey: 'dailyMissionCoins', label: 'Daily Mission' },
  { xpKey: 'weeklyChallengeXp', coinKey: 'weeklyChallengeCoins', label: 'Weekly Challenge' },
  { xpKey: 'practiceMilestoneXp', coinKey: 'practiceMilestoneCoins', label: 'Practice Milestone' },
  { xpKey: 'studyGoalXp', coinKey: 'studyGoalCoins', label: 'Verified Study Goal' },
];

export const AdminGamificationPanel: React.FC = () => {
  const [overview, setOverview] = useState<AdminGamificationOverview | null>(null);
  const [draftConfig, setDraftConfig] = useState<RewardRuleConfig>(DEFAULT_REWARD_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Custom achievement creation form
  const [newAchTitle, setNewAchTitle] = useState('');
  const [newAchDesc, setNewAchDesc] = useState('');
  const [newAchMetric, setNewAchMetric] =
    useState<AchievementDefinition['metricKey']>('totalQuizzesCompleted');
  const [newAchThreshold, setNewAchThreshold] = useState(5);
  const [newAchRarity, setNewAchRarity] = useState<'Common' | 'Rare' | 'Epic' | 'Legendary'>('Rare');
  const [newAchXp, setNewAchXp] = useState(50);
  const [newAchCoins, setNewAchCoins] = useState(15);
  const [creatingAch, setCreatingAch] = useState(false);

  const loadOverview = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAdminGamificationOverview();
      setOverview(data);
      if (data.config) setDraftConfig(data.config);
    } catch (err: any) {
      setError(err?.message || 'Unable to load admin gamification overview.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOverview();
  }, []);

  const handleSaveConfig = async () => {
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const res = await updateAdminRewardConfig(draftConfig);
      setDraftConfig(res.config);
      setMessage('Reward rules updated and synced.');
      await loadOverview();
    } catch (err: any) {
      setError(err?.message || 'Failed to update reward rules.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateAchievement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAchTitle.trim() || !newAchDesc.trim()) return;
    setCreatingAch(true);
    setMessage(null);
    setError(null);
    try {
      await createAdminAchievement({
        title: newAchTitle.trim(),
        description: newAchDesc.trim(),
        rarity: newAchRarity,
        metricKey: newAchMetric,
        threshold: Math.max(1, Number(newAchThreshold) || 1),
        xpBonus: Math.max(0, Number(newAchXp) || 0),
        coinBonus: Math.max(0, Number(newAchCoins) || 0),
      });
      setNewAchTitle('');
      setNewAchDesc('');
      setMessage('Custom achievement published.');
      await loadOverview();
    } catch (err: any) {
      setError(err?.message || 'Failed to create achievement.');
    } finally {
      setCreatingAch(false);
    }
  };

  return (
    <div className="mt-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            <Shield className="w-4 h-4" />
            <span>Admin Gamification Controls</span>
          </div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
            XP Economy, Achievements &amp; Anti-Cheat Monitoring
          </h3>
        </div>
        <button
          type="button"
          onClick={() => void loadOverview()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {message && (
        <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Engagement Overview Metrics */}
      {overview && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Active Learners
            </div>
            <div className="text-xl font-black font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
              {overview.stats.totalStudents}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Total XP Awarded
            </div>
            <div className="text-xl font-black font-mono tabular-nums text-indigo-600 dark:text-indigo-400 mt-0.5">
              {overview.stats.totalXpDistributed.toLocaleString()}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Verified Quizzes
            </div>
            <div className="text-xl font-black font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
              {overview.stats.totalQuizzesCompleted}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Anti-Farm Alerts
            </div>
            <div className="text-xl font-black font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
              {overview.fraudAlerts.length}
            </div>
          </div>
        </div>
      )}

      {/* Reward Rules Table */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Sliders className="w-4 h-4 text-indigo-500" />
            <span>XP &amp; Virtual Coin Reward Rules</span>
          </h4>
          <button
            type="button"
            onClick={() => void handleSaveConfig()}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Rules'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {REWARD_FIELDS.map((field) => (
            <div
              key={field.xpKey}
              className="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800"
            >
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate">
                {field.label}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <label className="flex items-center gap-1 text-[11px] text-slate-500">
                  <span>XP</span>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    value={draftConfig[field.xpKey]}
                    onChange={(e) =>
                      setDraftConfig((prev) => ({
                        ...prev,
                        [field.xpKey]: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-16 px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </label>
                <label className="flex items-center gap-1 text-[11px] text-slate-500">
                  <span>Coins</span>
                  <input
                    type="number"
                    min={0}
                    max={200}
                    value={draftConfig[field.coinKey]}
                    onChange={(e) =>
                      setDraftConfig((prev) => ({
                        ...prev,
                        [field.coinKey]: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-14 px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </label>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Create Custom Achievement */}
      <form
        onSubmit={handleCreateAchievement}
        className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-3"
      >
        <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Award className="w-4 h-4 text-amber-500" />
          <span>Publish Custom Achievement</span>
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            value={newAchTitle}
            onChange={(e) => setNewAchTitle(e.target.value)}
            placeholder="Achievement title (e.g., Physics Pro)"
            required
            className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
          />
          <input
            type="text"
            value={newAchDesc}
            onChange={(e) => setNewAchDesc(e.target.value)}
            placeholder="Short student-facing unlock requirement"
            required
            className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
          />
          <select
            value={newAchMetric}
            onChange={(e) => setNewAchMetric(e.target.value as AchievementDefinition['metricKey'])}
            className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
          >
            <option value="totalQuizzesCompleted">Total Quizzes Completed</option>
            <option value="totalChaptersCompleted">Total Chapters Completed</option>
            <option value="totalTutorSessions">AI Tutor Sessions</option>
            <option value="totalRevisionsCompleted">Revision Sessions</option>
            <option value="totalMathQuestionsSolved">Math Questions Solved</option>
            <option value="totalScienceQuizzesCompleted">Science Quizzes</option>
            <option value="currentStreak">Study Streak Days</option>
            <option value="currentLevel">Student Level</option>
          </select>
          <div className="grid grid-cols-4 gap-2">
            <input
              type="number"
              min={1}
              value={newAchThreshold}
              onChange={(e) => setNewAchThreshold(Number(e.target.value) || 1)}
              title="Target count"
              placeholder="Target"
              className="px-2 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white"
            />
            <select
              value={newAchRarity}
              onChange={(e) => setNewAchRarity(e.target.value as any)}
              className="px-2 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
            >
              <option value="Common">Common</option>
              <option value="Rare">Rare</option>
              <option value="Epic">Epic</option>
              <option value="Legendary">Legendary</option>
            </select>
            <input
              type="number"
              min={0}
              value={newAchXp}
              onChange={(e) => setNewAchXp(Number(e.target.value) || 0)}
              title="XP Bonus"
              placeholder="XP"
              className="px-2 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white"
            />
            <input
              type="number"
              min={0}
              value={newAchCoins}
              onChange={(e) => setNewAchCoins(Number(e.target.value) || 0)}
              title="Coin Bonus"
              placeholder="Coins"
              className="px-2 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={creatingAch}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{creatingAch ? 'Publishing...' : 'Add Achievement'}</span>
        </button>
      </form>

      {/* Fraud Alerts & Audit Log */}
      {overview && (overview.fraudAlerts.length > 0 || overview.auditLogs.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
            <h4 className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1.5 mb-2">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Recent Anti-Farm Detections</span>
            </h4>
            {overview.fraudAlerts.length === 0 ? (
              <p className="text-xs text-slate-500">No suspicious farming activity detected.</p>
            ) : (
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {overview.fraudAlerts.slice(0, 10).map((f) => (
                  <div key={f.id} className="text-[11px] text-slate-600 dark:text-slate-300">
                    <strong>{f.displayName}</strong> ({f.activityType}): {f.reason}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5 mb-2">
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Admin Audit Trail</span>
            </h4>
            {overview.auditLogs.length === 0 ? (
              <p className="text-xs text-slate-500">No configuration changes logged yet.</p>
            ) : (
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {overview.auditLogs.slice(0, 10).map((log) => (
                  <div key={log.id} className="text-[11px] text-slate-600 dark:text-slate-300">
                    <strong>{log.action}</strong> — {log.summary} ({new Date(log.createdAt).toLocaleString()})
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
