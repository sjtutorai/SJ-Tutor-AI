import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Check,
  Coins,
  Crown,
  EyeOff,
  History,
  Lock,
  Palette,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Trophy,
  Users,
} from 'lucide-react';
import { useGamification } from './GamificationContext';
import {
  CosmeticCategory,
  GamificationLeaderboardEntry,
  RANK_TIERS,
  StudentClassNumber,
} from '../shared/gamificationConfig';

export type GamificationProfileSubTab = 'progress' | 'customize' | 'leaderboard';

interface ProfileGamificationTabsProps {
  activeSubTab: GamificationProfileSubTab;
  friendUids?: string[];
}

const CATEGORY_LABELS: Record<CosmeticCategory, string> = {
  profile_theme: 'Profile Themes',
  profile_frame: 'Avatar Frames',
  avatar_accessory: 'Avatar Badges',
  dashboard_appearance: 'Dashboard Accents',
  achievement_style: 'Badge Display Styles',
};

const RARITY_STYLES: Record<string, string> = {
  Common: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  Rare: 'bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-300',
  Epic: 'bg-purple-100 text-purple-800 dark:bg-purple-900/50 dark:text-purple-300',
  Legendary: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300',
};

export const ProfileGamificationTabs: React.FC<ProfileGamificationTabsProps> = ({
  activeSubTab,
  friendUids = [],
}) => {
  const {
    profile,
    levelInfo,
    adaptiveProfile,
    transactions,
    achievementsCatalog,
    cosmeticsCatalog,
    purchaseCosmetic,
    equipCosmetic,
    setLeaderboardOptOut,
    fetchLeaderboard,
  } = useGamification();

  const [shopCategory, setShopCategory] = useState<CosmeticCategory>('profile_theme');
  const [shopFeedback, setShopFeedback] = useState<string | null>(null);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);

  const [lbType, setLbType] = useState<'class' | 'subject' | 'weekly' | 'monthly' | 'friends'>('class');
  const [lbSubject, setLbSubject] = useState<string>('Mathematics');
  const [lbEntries, setLbEntries] = useState<GamificationLeaderboardEntry[]>([]);
  const [lbLoading, setLbLoading] = useState(false);

  const unlockedMap = useMemo(() => {
    const map = new Map<string, number>();
    (profile?.achievements || []).forEach((a) => map.set(a.achievementId, a.unlockedAt));
    return map;
  }, [profile?.achievements]);

  const subjectList = useMemo(() => {
    const dynamic = Object.keys(profile?.subjectStats || {});
    return Array.from(new Set([...dynamic, ...adaptiveProfile.recommendedSubjects]));
  }, [profile?.subjectStats, adaptiveProfile.recommendedSubjects]);

  useEffect(() => {
    if (activeSubTab !== 'leaderboard') return;
    let cancelled = false;
    setLbLoading(true);
    fetchLeaderboard({
      type: lbType,
      classNumber: (profile?.classNumber || adaptiveProfile.classNumber) as StudentClassNumber,
      board: profile?.board,
      subject: lbType === 'subject' ? lbSubject : undefined,
      friendUids: lbType === 'friends' ? friendUids : undefined,
    })
      .then((rows) => {
        if (!cancelled) setLbEntries(rows);
      })
      .catch(() => {
        if (!cancelled) setLbEntries([]);
      })
      .finally(() => {
        if (!cancelled) setLbLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    activeSubTab,
    lbType,
    lbSubject,
    profile?.classNumber,
    profile?.board,
    adaptiveProfile.classNumber,
    friendUids,
    fetchLeaderboard,
  ]);

  const handleUnlockOrEquip = async (
    itemId: string,
    category: CosmeticCategory,
    owned: boolean,
    equipped: boolean
  ) => {
    setBusyItemId(itemId);
    setShopFeedback(null);
    try {
      if (owned) {
        await equipCosmetic(category, equipped ? null : itemId);
        setShopFeedback(equipped ? 'Reset to default style.' : 'Applied customization to your profile.');
      } else {
        const res = await purchaseCosmetic(itemId);
        setShopFeedback(res.message);
      }
    } finally {
      setBusyItemId(null);
    }
  };

  if (activeSubTab === 'progress') {
    const ownedStyle = profile?.equippedCosmetics?.achievement_style;
    const examHistory = profile?.examMockHistory || [];

    return (
      <div className="space-y-6">
        {/* Level & 8-Rank Progression Card */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Crown className="w-5 h-5 text-amber-500" />
                <span>Level {levelInfo.level} • {levelInfo.rankTier?.name || levelInfo.rank}</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {levelInfo.rankTier?.description || 'Building consistent academic progress'} — Progress never decreases.
              </p>
            </div>
            <div className="flex items-center gap-3 font-mono tabular-nums text-xs font-bold">
              <span className="px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                {(profile?.totalXP || 0).toLocaleString()} XP
              </span>
              <span className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
                {(profile?.availableCoins || 0).toLocaleString()} Coins
              </span>
            </div>
          </div>

          <div className="w-full h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mb-4">
            <div
              style={{ width: `${Math.max(4, levelInfo.progressPercent)}%` }}
              className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-amber-500 transition-all duration-500"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {RANK_TIERS.map((tier) => {
              const reached = levelInfo.level >= tier.minLevel;
              const isCurrent = levelInfo.rank === tier.name;
              return (
                <div
                  key={tier.name}
                  className={`p-3 rounded-xl border text-xs transition-colors ${
                    isCurrent
                      ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40'
                      : reached
                      ? 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40'
                      : 'border-slate-200/60 dark:border-slate-800 opacity-60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-slate-900 dark:text-white truncate">
                      {tier.name}
                    </span>
                    {reached ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    ) : (
                      <Lock className="w-3 h-3 text-slate-400 shrink-0" />
                    )}
                  </div>
                  <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400 mt-1">
                    Lv. {tier.minLevel}–{tier.maxLevel}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Achievements Showcase */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Trophy className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                <span>Academic Achievements</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {unlockedMap.size} of {achievementsCatalog.length} unlocked
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {achievementsCatalog.map((ach) => {
              const unlockedAt = unlockedMap.get(ach.id);
              const isUnlocked = Boolean(unlockedAt);
              return (
                <div
                  key={ach.id}
                  className={`p-4 rounded-xl border transition-all ${
                    isUnlocked
                      ? ownedStyle === 'style_obsidian'
                        ? 'bg-slate-900 text-white border-amber-400/60 shadow-sm'
                        : 'bg-white dark:bg-slate-800/80 border-indigo-200 dark:border-indigo-800/70 shadow-xs'
                      : 'bg-slate-50/70 dark:bg-slate-900/40 border-slate-200/70 dark:border-slate-800 opacity-75'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        isUnlocked
                          ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-300'
                          : 'bg-slate-200/70 text-slate-400 dark:bg-slate-800'
                      }`}
                    >
                      {isUnlocked ? <Award className="w-4.5 h-4.5" /> : <Lock className="w-4 h-4" />}
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                        RARITY_STYLES[ach.rarity] || RARITY_STYLES.Common
                      }`}
                    >
                      {ach.rarity}
                    </span>
                  </div>
                  <h4
                    className={`text-sm font-bold mt-2.5 ${
                      isUnlocked && ownedStyle === 'style_obsidian'
                        ? 'text-white'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {ach.title}
                  </h4>
                  <p
                    className={`text-xs mt-1 leading-relaxed ${
                      isUnlocked && ownedStyle === 'style_obsidian'
                        ? 'text-slate-300'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {ach.description}
                  </p>
                  <div className="mt-2.5 flex items-center justify-between text-[11px] font-mono tabular-nums">
                    <span className="text-indigo-500 font-bold">
                      +{ach.xpBonus} XP • +{ach.coinBonus} Coins
                    </span>
                    {unlockedAt ? (
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                        {new Date(unlockedAt).toLocaleDateString()}
                      </span>
                    ) : (
                      <span className="text-slate-400">Locked</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Separate Academic Mock Exam History (Board Readiness) */}
        {examHistory.length > 0 && (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
            <div className="flex items-center gap-2 mb-3">
              <ShieldCheck className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Academic Mock Exam Performance (Separate from XP)
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3 font-semibold">Subject &amp; Chapter</th>
                    <th className="py-2 px-3 font-semibold">Score</th>
                    <th className="py-2 px-3 font-semibold">Accuracy</th>
                    <th className="py-2 pl-3 font-semibold text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {examHistory.slice(0, 10).map((m) => (
                    <tr key={m.id}>
                      <td className="py-2.5 pr-3 font-semibold text-slate-800 dark:text-slate-200">
                        {m.subject} — {m.chapter}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {m.score}/{m.totalQuestions}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums font-bold text-blue-600 dark:text-blue-400">
                        {m.percentage}%
                      </td>
                      <td className="py-2.5 pl-3 text-right text-slate-500">
                        {new Date(m.completedAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Verified XP Transaction History */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-3">
            <History className="w-5 h-5 text-slate-600 dark:text-slate-400" />
            <span>Verified XP &amp; Coin Activity Log</span>
          </h3>
          {transactions.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
              Complete a quiz, AI Tutor session, chapter summary, or revision goal to record your first verified XP entry.
            </p>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {transactions.map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {tx.title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {tx.subject ? `${tx.subject} • ` : ''}
                      {new Date(tx.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 font-mono tabular-nums text-xs font-bold shrink-0">
                    {tx.xpDelta > 0 && (
                      <span className="text-indigo-600 dark:text-indigo-400">+{tx.xpDelta} XP</span>
                    )}
                    {tx.coinsDelta !== 0 && (
                      <span
                        className={
                          tx.coinsDelta > 0
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }
                      >
                        {tx.coinsDelta > 0 ? `+${tx.coinsDelta}` : tx.coinsDelta} Coins
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (activeSubTab === 'customize') {
    const items = cosmeticsCatalog.filter((c) => c.category === shopCategory);
    const ownedSet = new Set(profile?.ownedCosmetics || []);
    const equippedId = profile?.equippedCosmetics?.[shopCategory];

    return (
      <div className="space-y-5">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Palette className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                <span>Profile &amp; Dashboard Customization</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Unlock optional cosmetic styles using virtual coins earned from genuine studying. No pay-to-win or academic advantage.
              </p>
            </div>
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 font-mono tabular-nums font-bold text-sm text-amber-700 dark:text-amber-300">
              <Coins className="w-4 h-4" />
              <span>{(profile?.availableCoins || 0).toLocaleString()} Coins</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 mb-5">
            {(Object.keys(CATEGORY_LABELS) as CosmeticCategory[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setShopCategory(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  shopCategory === cat
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>

          {shopFeedback && (
            <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
              {shopFeedback}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {items.map((item) => {
              const owned = ownedSet.has(item.id);
              const equipped = equippedId === item.id;
              const canAfford = (profile?.availableCoins || 0) >= item.costCoins;

              return (
                <div
                  key={item.id}
                  className={`rounded-2xl border p-4 flex flex-col justify-between transition-all ${
                    equipped
                      ? 'border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/30'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40'
                  }`}
                >
                  <div>
                    <div
                      className={`h-14 w-full rounded-xl bg-gradient-to-r ${item.previewClass} mb-3 flex items-center justify-center text-white text-xs font-bold shadow-inner`}
                    >
                      <Sparkles className="w-4 h-4 mr-1.5" />
                      {item.name}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {item.name}
                      </h4>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                          RARITY_STYLES[
                            item.rarity || (item.costCoins >= 60 ? 'Epic' : item.costCoins >= 40 ? 'Rare' : 'Common')
                          ] || RARITY_STYLES.Common
                        }`}
                      >
                        {item.rarity || (item.costCoins >= 60 ? 'Epic' : item.costCoins >= 40 ? 'Rare' : 'Common')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                      {item.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={busyItemId === item.id || (!owned && !canAfford)}
                    onClick={() => handleUnlockOrEquip(item.id, item.category, owned, equipped)}
                    className={`mt-4 w-full py-2 px-3 rounded-xl text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                      equipped
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        : owned
                        ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
                        : 'bg-slate-900 hover:bg-slate-800 dark:bg-amber-600 dark:hover:bg-amber-500 text-white'
                    }`}
                  >
                    {busyItemId === item.id
                      ? 'Updating...'
                      : equipped
                      ? 'Equipped (Click to Unequip)'
                      : owned
                      ? 'Equip Style'
                      : `Unlock for ${item.costCoins} Coins`}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // Leaderboard tab
  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              <span>Student Leaderboards</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Privacy-safe academic standings. No email addresses or personal details are ever displayed.
            </p>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={Boolean(profile?.leaderboardOptOut)}
              onChange={(e) => void setLeaderboardOptOut(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <EyeOff className="w-3.5 h-3.5 text-slate-500" />
            <span>Opt out of leaderboards</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2 mb-4">
          {(
            [
              { id: 'class', label: `Class ${profile?.classNumber || adaptiveProfile.classNumber}` },
              { id: 'subject', label: 'By Subject' },
              { id: 'weekly', label: 'Weekly' },
              { id: 'monthly', label: 'Monthly' },
              { id: 'friends', label: 'Friends' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setLbType(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                lbType === tab.id
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {tab.label}
            </button>
          ))}

          {lbType === 'subject' && (
            <select
              value={lbSubject}
              onChange={(e) => setLbSubject(e.target.value)}
              className="ml-auto px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200"
            >
              {subjectList.map((subj) => (
                <option key={subj} value={subj}>
                  {subj}
                </option>
              ))}
            </select>
          )}
        </div>

        {lbLoading ? (
          <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
            Loading standings...
          </div>
        ) : lbEntries.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
            <BookOpen className="w-7 h-7 mx-auto mb-2 opacity-40" />
            No ranked entries yet for this filter. Complete quizzes and study sessions to appear here!
          </div>
        ) : (
          <div className="space-y-2">
            {lbEntries.map((entry, idx) => {
              const isMe = entry.uid === profile?.uid;
              return (
                <div
                  key={`${entry.uid}-${idx}`}
                  className={`flex items-center justify-between gap-3 p-3 rounded-xl border ${
                    isMe
                      ? 'bg-indigo-50/70 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700'
                      : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200/70 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-black font-mono tabular-nums shrink-0 ${
                        idx === 0
                          ? 'bg-amber-400 text-slate-950'
                          : idx === 1
                          ? 'bg-slate-300 text-slate-900'
                          : idx === 2
                          ? 'bg-orange-300 text-slate-950'
                          : 'bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {entry.displayName} {isMe ? '(You)' : ''}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Class {entry.classNumber} • Lv.{entry.currentLevel} {entry.currentRank}
                      </p>
                    </div>
                  </div>

                  <div className="text-right font-mono tabular-nums shrink-0">
                    <div className="text-xs font-extrabold text-indigo-600 dark:text-indigo-400 flex items-center justify-end gap-1">
                      <TrendingUp className="w-3.5 h-3.5" />
                      {(lbType === 'weekly' || lbType === 'monthly'
                        ? entry.periodXP
                        : entry.totalXP
                      ).toLocaleString()}{' '}
                      XP
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      {entry.averageAccuracy > 0 ? `${entry.averageAccuracy}% avg` : `${entry.quizzesCompleted} quizzes`}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
