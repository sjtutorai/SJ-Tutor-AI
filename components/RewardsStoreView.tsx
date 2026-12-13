import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import confetti from 'canvas-confetti';
import {
  AlertCircle,
  ArrowRight,
  Backpack,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Crown,
  Gift,
  History,
  Lock,
  RefreshCw,
  Search,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react';
import { AppMode, UserProfile } from '../types';
import { useGamification } from './GamificationContext';
import {
  EXCLUSIVE_AVATAR_VARIANTS,
  formatRemainingTimeShort,
  getRewardDeadlineTimestamp,
  getRewardXpCost,
  getStoreRewardById,
  isRewardCurrentlyAvailable,
  REWARD_CATEGORIES,
  RewardCategoryId,
  RewardPaymentMethod,
  RewardRedemptionRecord,
  StoreRewardItem,
  StudentInventoryItem,
} from '../shared/rewardsCatalog';
import { EquippedAvatarCrest, RewardArtwork } from './RewardArtwork';
import { ClientRewardRedemptionResponse } from '../services/gamificationService';

interface RewardsStoreViewProps {
  userProfile: UserProfile | null;
  onNavigateMode?: (mode: AppMode) => void;
}

type StoreTab = 'store' | 'inventory' | 'history';
type HistoryFilter = 'all' | 'redeemed' | 'active';
type AvailabilityFilter = 'all' | 'affordable' | 'limited';

function formatDateTime(ts: number): string {
  try {
    return new Date(ts).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Recently';
  }
}

export const RewardsStoreView: React.FC<RewardsStoreViewProps> = ({
  userProfile,
  onNavigateMode,
}) => {
  const {
    profile,
    rewardsCatalog,
    isDoubleXpActive,
    doubleXpExpiresAt,
    isLoading,
    refreshProfile,
    redeemReward,
    equipReward,
    activateReward,
  } = useGamification();

  const [activeTab, setActiveTab] = useState<StoreTab>('store');
  const [paymentMethod, setPaymentMethod] = useState<RewardPaymentMethod>('xp');
  const [modalPaymentMethod, setModalPaymentMethod] = useState<RewardPaymentMethod>('xp');
  const [selectedCategory, setSelectedCategory] = useState<'all' | RewardCategoryId>('all');
  const [availabilityFilter, setAvailabilityFilter] = useState<AvailabilityFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [inventoryFilter, setInventoryFilter] = useState<'all' | 'permanent' | 'consumable'>('all');
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('all');

  // Modal & action state
  const [confirmReward, setConfirmReward] = useState<StoreRewardItem | null>(null);
  const [isRedeeming, setIsRedeeming] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successModal, setSuccessModal] = useState<{
    reward: StoreRewardItem;
    paymentMethod: RewardPaymentMethod;
    response: ClientRewardRedemptionResponse;
  } | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());

  // Tick every 60s so limited-time deadlines & Double XP countdown stay live
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const availableXp = Math.max(0, Math.floor(Number(profile?.totalXP || 0)));
  const totalXpSpent = Math.max(0, Math.floor(Number(profile?.totalXpSpent || 0)));
  const availableCoins = Math.max(0, Math.floor(Number(profile?.availableCoins || 0)));
  const totalCoinsRedeemed = Math.max(0, Math.floor(Number(profile?.totalCoinsRedeemed || 0)));
  const totalCoinsEarned = Math.max(
    availableCoins + totalCoinsRedeemed,
    Math.floor(Number(profile?.totalCoinsEarned || 0))
  );

  const inventory = useMemo(() => profile?.inventory || [], [profile?.inventory]);
  const redemptions = useMemo(() => profile?.redemptions || [], [profile?.redemptions]);
  const equippedRewards = useMemo(() => profile?.equippedRewards || {}, [profile?.equippedRewards]);

  const ownedRewardIds = useMemo(() => {
    const set = new Set<string>();
    for (const item of inventory) {
      if (item.kind === 'permanent') {
        set.add(item.rewardId);
      }
    }
    return set;
  }, [inventory]);

  const consumableCountByRewardId = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of inventory) {
      if (item.kind === 'consumable' && (item.usesRemaining || 0) > 0) {
        map.set(item.rewardId, (map.get(item.rewardId) || 0) + (item.usesRemaining || 0));
      }
    }
    return map;
  }, [inventory]);

  const equippedRewardIds = useMemo(() => {
    return new Set(Object.values(equippedRewards).filter(Boolean) as string[]);
  }, [equippedRewards]);

  const filteredRewards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rewardsCatalog.filter((item) => {
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
      if (availabilityFilter === 'affordable') {
        const xpCost = getRewardXpCost(item);
        if (availableCoins < item.costCoins && availableXp < xpCost) return false;
      }
      if (availabilityFilter === 'limited' && !item.limitedTime) return false;
      if (q) {
        const hay = `${item.name} ${item.description} ${item.categoryLabel} ${item.shortBenefit}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rewardsCatalog, selectedCategory, availabilityFilter, searchQuery, availableCoins, availableXp]);

  const filteredInventory = useMemo(() => {
    return inventory.filter((item) => {
      if (inventoryFilter === 'permanent') return item.kind === 'permanent';
      if (inventoryFilter === 'consumable') return item.kind === 'consumable';
      return true;
    });
  }, [inventory, inventoryFilter]);

  const filteredHistory = useMemo(() => {
    return redemptions.filter((rec) => {
      if (historyFilter === 'all') return true;
      if (historyFilter === 'active') {
        if (rec.activationStatus === 'equipped') return true;
        if (rec.activationStatus === 'active') {
          if (rec.rewardId === 'reward_double_xp_booster') {
            return doubleXpExpiresAt > nowTick;
          }
          return true;
        }
        return false;
      }
      // 'redeemed'
      return rec.transactionStatus === 'completed';
    });
  }, [redemptions, historyFilter, doubleXpExpiresAt, nowTick]);

  const openRedeemModal = (reward: StoreRewardItem, preferredMethod?: RewardPaymentMethod) => {
    setErrorMessage(null);
    const xpCost = getRewardXpCost(reward);
    const initialMethod: RewardPaymentMethod =
      preferredMethod ||
      (paymentMethod === 'xp'
        ? availableXp >= xpCost || availableCoins < reward.costCoins
          ? 'xp'
          : 'coins'
        : availableCoins >= reward.costCoins || availableXp < xpCost
        ? 'coins'
        : 'xp');
    setModalPaymentMethod(initialMethod);
    setConfirmReward(reward);
  };

  const handleConfirmRedemption = async () => {
    if (!confirmReward || isRedeeming) return;
    setIsRedeeming(true);
    setErrorMessage(null);
    const chosenMethod = modalPaymentMethod;
    try {
      const res = await redeemReward(confirmReward.id, chosenMethod);
      const redeemedItem = confirmReward;
      setConfirmReward(null);
      setSuccessModal({ reward: redeemedItem, paymentMethod: chosenMethod, response: res });

      // Trigger celebratory confetti (upgraded to golden starburst if student owns Celebration Animations)
      const hasEnhancedCelebration =
        equippedRewardIds.has('reward_celebration_animations') ||
        redeemedItem.id === 'reward_celebration_animations';
      if (
        typeof window !== 'undefined' &&
        !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      ) {
        confetti({
          particleCount: hasEnhancedCelebration ? 110 : 65,
          spread: hasEnhancedCelebration ? 95 : 70,
          origin: { y: 0.6 },
          colors: hasEnhancedCelebration
            ? ['#F59E0B', '#FBBF24', '#4F46E5', '#38BDF8', '#FFFFFF']
            : ['#4F46E5', '#F59E0B', '#10B981'],
          disableForReducedMotion: true,
        });
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Could not complete reward redemption. Please try again.');
      setConfirmReward(null);
    } finally {
      setIsRedeeming(false);
    }
  };

  const handleEquipToggle = async (item: StudentInventoryItem, variantId?: string) => {
    const busyKey = variantId ? `${item.id}_${variantId}` : item.id;
    setActionBusyId(busyKey);
    setErrorMessage(null);
    try {
      const isCurrentlyEquipped =
        equippedRewards[item.slot] === item.rewardId &&
        (!variantId || profile?.selectedAvatarVariant === variantId);
      await equipReward(item.slot, isCurrentlyEquipped ? null : item.rewardId, variantId);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Unable to update equipped reward.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleActivateBooster = async (item: StudentInventoryItem) => {
    setActionBusyId(item.id);
    setErrorMessage(null);
    try {
      await activateReward(item.id);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Unable to activate booster.');
    } finally {
      setActionBusyId(null);
    }
  };

  const getCardState = (reward: StoreRewardItem) => {
    const isOwned = reward.kind === 'permanent' && ownedRewardIds.has(reward.id);
    const isEquipped = isOwned && equippedRewardIds.has(reward.id);
    const available = isRewardCurrentlyAvailable(reward, nowTick);
    const costXp = getRewardXpCost(reward);
    const canAffordCoins = availableCoins >= reward.costCoins;
    const canAffordXp = availableXp >= costXp;
    const canAffordSelected = paymentMethod === 'xp' ? canAffordXp : canAffordCoins;
    const canAffordAlt = paymentMethod === 'xp' ? canAffordCoins : canAffordXp;
    const coinShortage = Math.max(0, reward.costCoins - availableCoins);
    const xpShortage = Math.max(0, costXp - availableXp);
    const shortage = paymentMethod === 'xp' ? xpShortage : coinShortage;
    const ownedCharges = consumableCountByRewardId.get(reward.id) || 0;
    const deadlineTs = getRewardDeadlineTimestamp(reward, nowTick);

    return {
      isOwned,
      isEquipped,
      available,
      costXp,
      canAffordCoins,
      canAffordXp,
      canAffordSelected,
      canAffordAlt,
      coinShortage,
      xpShortage,
      shortage,
      ownedCharges,
      deadlineTs,
    };
  };

  const equippedCount = Object.values(equippedRewards).filter(Boolean).length;
  const activeBoosterRemainingText =
    isDoubleXpActive && doubleXpExpiresAt > nowTick
      ? formatRemainingTimeShort(doubleXpExpiresAt, nowTick)
      : null;

  return (
    <div className="w-full max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-20 space-y-6">
      {/* Top Rewards Store Header & Wallet Summary */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
        <div className="p-5 sm:p-6 bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-amber-300 text-xs font-semibold uppercase tracking-wider">
                <ShoppingBag className="w-4 h-4" />
                <span>SJ Tutor AI Gamification</span>
                {activeBoosterRemainingText && (
                  <>
                    <span className="text-slate-500">·</span>
                    <span className="inline-flex items-center gap-1 text-emerald-300">
                      <Zap className="w-3.5 h-3.5" />
                      2× XP Active ({activeBoosterRemainingText})
                    </span>
                  </>
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-1.5 text-white">
                SJ Rewards Store
              </h1>
              <p className="text-sm sm:text-base text-slate-300 mt-1">
                Earn XP &amp; Coins. Unlock Rewards. Celebrate Learning.
              </p>
            </div>

            {/* Quick Navigation Shortcuts */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setActiveTab('inventory')}
                className={`min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                  activeTab === 'inventory'
                    ? 'bg-indigo-500 text-white shadow-sm'
                    : 'bg-white/10 hover:bg-white/15 text-white border border-white/15'
                }`}
              >
                <Backpack className="w-4 h-4" />
                <span>My Inventory</span>
                <span className="font-mono tabular-nums text-xs px-1.5 py-0.5 rounded-md bg-black/25">
                  {inventory.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('history')}
                className={`min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                  activeTab === 'history'
                    ? 'bg-indigo-500 text-white shadow-sm'
                    : 'bg-white/10 hover:bg-white/15 text-white border border-white/15'
                }`}
              >
                <History className="w-4 h-4" />
                <span>Redemption History</span>
                <span className="font-mono tabular-nums text-xs px-1.5 py-0.5 rounded-md bg-black/25">
                  {redemptions.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => void refreshProfile()}
                disabled={isLoading}
                aria-label="Refresh wallet balance"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 border border-white/15 transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* 4-Column Wallet Metrics Strip (XP + SJ Coins) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-6 pt-5 border-t border-white/10">
            <div className="rounded-xl bg-white/[0.06] border border-white/10 px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-300">Available XP Balance</p>
                <p className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums text-indigo-300 mt-0.5">
                  {availableXp.toLocaleString()}
                  <span className="text-sm font-bold text-indigo-200/80 ml-1">XP</span>
                </p>
                {totalXpSpent > 0 && (
                  <p className="text-[11px] text-slate-400 mt-0.5 font-mono tabular-nums">
                    {totalXpSpent.toLocaleString()} XP spent
                  </p>
                )}
              </div>
              <div className="w-11 h-11 rounded-xl bg-indigo-400/15 border border-indigo-400/25 flex items-center justify-center text-indigo-300 shrink-0">
                <Zap className="w-5 h-5" />
              </div>
            </div>

            <div className="rounded-xl bg-white/[0.06] border border-white/10 px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-300">Current SJ Coin Balance</p>
                <p className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums text-amber-300 mt-0.5">
                  {availableCoins.toLocaleString()}
                </p>
              </div>
              <div className="w-11 h-11 rounded-xl bg-amber-400/15 border border-amber-400/25 flex items-center justify-center text-amber-300 shrink-0">
                <Coins className="w-5 h-5" />
              </div>
            </div>

            <div className="rounded-xl bg-white/[0.06] border border-white/10 px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-300">Total Coins Earned</p>
                <p className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums text-emerald-300 mt-0.5">
                  {totalCoinsEarned.toLocaleString()}
                </p>
              </div>
              <div className="w-11 h-11 rounded-xl bg-emerald-400/15 border border-emerald-400/25 flex items-center justify-center text-emerald-300 shrink-0">
                <TrendingUp className="w-5 h-5" />
              </div>
            </div>

            <div className="rounded-xl bg-white/[0.06] border border-white/10 px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-300">Total Coins Redeemed</p>
                <p className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums text-sky-300 mt-0.5">
                  {totalCoinsRedeemed.toLocaleString()}
                </p>
              </div>
              <div className="w-11 h-11 rounded-xl bg-sky-400/15 border border-sky-400/25 flex items-center justify-center text-sky-300 shrink-0">
                <Gift className="w-5 h-5" />
              </div>
            </div>
          </div>
        </div>

        {/* Main Section Navigation Tabs */}
        <div className="px-4 sm:px-6 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 flex items-center justify-between gap-4 overflow-x-auto">
          <div className="flex items-center gap-1 sm:gap-2">
            {(
              [
                { id: 'store' as StoreTab, label: 'Rewards Store', icon: ShoppingBag, count: rewardsCatalog.length },
                { id: 'inventory' as StoreTab, label: 'My Inventory', icon: Backpack, count: inventory.length },
                { id: 'history' as StoreTab, label: 'Redemption History', icon: History, count: redemptions.length },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[46px] inline-flex items-center gap-2 px-3 sm:px-4 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
                    active
                      ? 'border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400'
                      : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                  <span className="font-mono tabular-nums text-xs opacity-75">({tab.count})</span>
                </button>
              );
            })}
          </div>

          <p className="hidden md:block text-xs text-slate-500 dark:text-slate-400 shrink-0">
            Buy with XP or SJ Coins · Level &amp; Rank stay intact
          </p>
        </div>
      </section>

      {/* Error Alert Banner */}
      <AnimatePresence>
        {errorMessage && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 flex items-start justify-between gap-3 text-rose-800 dark:text-rose-200"
          >
            <div className="flex items-start gap-2.5 text-sm">
              <AlertCircle className="w-4.5 h-4.5 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              aria-label="Dismiss error"
              className="p-1 rounded-lg hover:bg-rose-200/50 dark:hover:bg-rose-900/50"
            >
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* TAB 1: REWARDS STORE */}
      {activeTab === 'store' && (
        <div className="space-y-5">
          {/* Category Filters & Search Controls */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors border ${
                  selectedCategory === 'all'
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-indigo-400'
                }`}
              >
                All Categories ({rewardsCatalog.length})
              </button>
              {REWARD_CATEGORIES.map((cat) => {
                const count = rewardsCatalog.filter((r) => r.category === cat.id).length;
                const active = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors border ${
                      active
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-indigo-400'
                    }`}
                  >
                    {cat.label} ({count})
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search avatars, themes, badges, boosters..."
                  className="w-full min-h-[42px] pl-10 pr-4 py-2 rounded-xl text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2.5">
                {/* Payment Currency Toggle */}
                <div
                  role="group"
                  aria-label="Choose reward payment currency"
                  className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700"
                >
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('xp')}
                    className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                      paymentMethod === 'xp'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>Pay with XP</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('coins')}
                    className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                      paymentMethod === 'coins'
                        ? 'bg-amber-500 text-slate-950 shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Coins className="w-3.5 h-3.5" />
                    <span>Pay with Coins</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { id: 'all' as AvailabilityFilter, label: 'All' },
                      { id: 'affordable' as AvailabilityFilter, label: 'Can Afford' },
                      { id: 'limited' as AvailabilityFilter, label: 'Limited Time' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAvailabilityFilter(opt.id)}
                      className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                        availabilityFilter === opt.id
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 border-slate-900 dark:border-white'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Loading Skeletons */}
          {isLoading && !profile ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden animate-pulse"
                >
                  <div className="aspect-[16/10] bg-slate-200 dark:bg-slate-800" />
                  <div className="p-4 space-y-3">
                    <div className="h-4 w-2/3 bg-slate-200 dark:bg-slate-800 rounded" />
                    <div className="h-3 w-full bg-slate-100 dark:bg-slate-800/70 rounded" />
                    <div className="h-10 w-full bg-slate-200 dark:bg-slate-800 rounded-xl" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredRewards.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
              <ShoppingBag className="w-10 h-10 text-slate-400 mx-auto mb-3" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                No matching rewards found
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
                {availabilityFilter === 'affordable'
                  ? 'Complete quizzes to earn more XP and SJ Coins, or switch to All rewards to preview upcoming unlocks.'
                  : 'Try clearing your search or choosing another reward category.'}
              </p>
              <div className="mt-4 flex items-center justify-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('all');
                    setAvailabilityFilter('all');
                    setSearchQuery('');
                  }}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-sm font-semibold hover:bg-slate-200 dark:hover:bg-slate-700"
                >
                  Reset Filters
                </button>
                {onNavigateMode && (
                  <button
                    type="button"
                    onClick={() => onNavigateMode(AppMode.QUIZ)}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center gap-1.5"
                  >
                    <span>Take a Quiz to Earn XP &amp; Coins</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
              {filteredRewards.map((reward, index) => {
                const state = getCardState(reward);
                const availabilityText = state.isEquipped
                  ? 'Equipped'
                  : state.isOwned
                  ? 'Owned'
                  : reward.limitedTime && state.deadlineTs
                  ? `Limited Time · ${formatRemainingTimeShort(state.deadlineTs, nowTick)}`
                  : reward.kind === 'consumable'
                  ? state.ownedCharges > 0
                    ? `Consumable · ${state.ownedCharges} in bag`
                    : 'Consumable'
                  : 'Permanent Unlock';

                return (
                  <motion.article
                    key={reward.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22, delay: Math.min(index * 0.025, 0.25) }}
                    className="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm hover:shadow-md hover:border-indigo-300 dark:hover:border-indigo-700 transition-all flex flex-col"
                  >
                    {/* Card Illustration */}
                    <div className="relative aspect-[16/10] w-full overflow-hidden">
                      <RewardArtwork artworkKey={reward.artworkKey} name={reward.name} />
                      {/* Single top-right status/price overlay when limited or equipped */}
                      {reward.limitedTime && !state.isOwned && (
                        <div className="absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-950/80 backdrop-blur-sm text-amber-300 text-[11px] font-bold">
                          <Clock className="w-3.5 h-3.5" />
                          <span>
                            Limited Time
                            {state.deadlineTs
                              ? ` · ${formatRemainingTimeShort(state.deadlineTs, nowTick)}`
                              : ''}
                          </span>
                        </div>
                      )}
                      {state.isEquipped && (
                        <div className="absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600/95 text-white text-[11px] font-bold shadow-sm">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Equipped</span>
                        </div>
                      )}
                      {state.isOwned && !state.isEquipped && (
                        <div className="absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900/85 text-white text-[11px] font-bold">
                          <Check className="w-3.5 h-3.5" />
                          <span>Owned</span>
                        </div>
                      )}
                    </div>

                    {/* Card Details */}
                    <div className="p-4 sm:p-5 flex-1 flex flex-col">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 truncate">
                            {reward.categoryLabel}
                          </p>
                          <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5 leading-snug">
                            {reward.name}
                          </h3>
                        </div>
                        <div className="shrink-0 flex flex-col items-end">
                          {paymentMethod === 'xp' ? (
                            <div className="flex items-center gap-1 text-indigo-600 dark:text-indigo-300 font-mono tabular-nums font-extrabold text-sm bg-indigo-50 dark:bg-indigo-950/50 px-2.5 py-1 rounded-lg border border-indigo-200/80 dark:border-indigo-800/60">
                              <Zap className="w-3.5 h-3.5" />
                              <span>{state.costXp.toLocaleString()} XP</span>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1 text-amber-600 dark:text-amber-400 font-mono tabular-nums font-extrabold text-sm bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1 rounded-lg border border-amber-200/70 dark:border-amber-800/60">
                              <Coins className="w-3.5 h-3.5" />
                              <span>{reward.costCoins.toLocaleString()}</span>
                            </div>
                          )}
                          <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 mt-0.5">
                            {paymentMethod === 'xp'
                              ? `or ${reward.costCoins.toLocaleString()} ${reward.costCoins === 1 ? 'Coin' : 'Coins'}`
                              : `or ${state.costXp.toLocaleString()} XP`}
                          </span>
                        </div>
                      </div>

                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed line-clamp-2 flex-1">
                        {reward.description}
                      </p>

                      {/* Clean unboxed availability metadata */}
                      <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span className="truncate">{availabilityText}</span>
                        <span className="font-semibold text-slate-700 dark:text-slate-300 shrink-0 ml-2">
                          {reward.rarity}
                        </span>
                      </div>

                      {/* Primary Action CTA with dual-currency states */}
                      <div className="mt-3.5">
                        {state.isEquipped ? (
                          <button
                            type="button"
                            onClick={() => setActiveTab('inventory')}
                            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-sm font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition-colors inline-flex items-center justify-center gap-2"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Equipped · Manage</span>
                          </button>
                        ) : state.isOwned ? (
                          <button
                            type="button"
                            onClick={() => setActiveTab('inventory')}
                            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-sm font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors inline-flex items-center justify-center gap-2"
                          >
                            <Backpack className="w-4 h-4" />
                            <span>Owned · Equip in Inventory</span>
                          </button>
                        ) : !state.available ? (
                          <button
                            type="button"
                            disabled
                            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 text-sm font-semibold cursor-not-allowed"
                          >
                            Limited Time Ended
                          </button>
                        ) : state.canAffordSelected ? (
                          <button
                            type="button"
                            onClick={() => openRedeemModal(reward, paymentMethod)}
                            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition-colors inline-flex items-center justify-center gap-2"
                          >
                            {paymentMethod === 'xp' ? (
                              <Zap className="w-4 h-4" />
                            ) : (
                              <Sparkles className="w-4 h-4" />
                            )}
                            <span>
                              {paymentMethod === 'xp'
                                ? reward.limitedTime
                                  ? 'Buy with XP · Limited'
                                  : 'Buy with XP'
                                : reward.limitedTime
                                ? 'Redeem · Limited Time'
                                : 'Redeem with Coins'}
                            </span>
                          </button>
                        ) : state.canAffordAlt ? (
                          <button
                            type="button"
                            onClick={() =>
                              openRedeemModal(reward, paymentMethod === 'xp' ? 'coins' : 'xp')
                            }
                            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition-colors inline-flex items-center justify-center gap-2"
                          >
                            {paymentMethod === 'xp' ? (
                              <Coins className="w-4 h-4" />
                            ) : (
                              <Zap className="w-4 h-4" />
                            )}
                            <span>
                              {paymentMethod === 'xp'
                                ? `Buy with ${reward.costCoins.toLocaleString()} ${reward.costCoins === 1 ? 'Coin' : 'Coins'}`
                                : `Buy with ${state.costXp.toLocaleString()} XP`}
                            </span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openRedeemModal(reward, paymentMethod)}
                            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200/80 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2"
                          >
                            <Lock className="w-3.5 h-3.5" />
                            <span>
                              {paymentMethod === 'xp'
                                ? `Not Enough XP · Need ${state.xpShortage.toLocaleString()} more`
                                : `Not Enough Coins · Need ${state.coinShortage.toLocaleString()} more`}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  </motion.article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MY INVENTORY */}
      {activeTab === 'inventory' && (
        <div className="space-y-5">
          {/* Equipped Summary Strip */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                My Inventory & Equipped Loadout
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                {equippedCount} active customization{equippedCount === 1 ? '' : 's'} equipped ·{' '}
                {activeBoosterRemainingText
                  ? `2× XP Booster running (${activeBoosterRemainingText})`
                  : 'No active XP booster'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {(
                [
                  { id: 'all', label: `All (${inventory.length})` },
                  {
                    id: 'permanent',
                    label: `Permanent (${inventory.filter((i) => i.kind === 'permanent').length})`,
                  },
                  {
                    id: 'consumable',
                    label: `Consumables (${inventory.filter((i) => i.kind === 'consumable').length})`,
                  },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setInventoryFilter(f.id)}
                  className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                    inventoryFilter === f.id
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredInventory.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
              <Backpack className="w-10 h-10 text-slate-400 mx-auto mb-3" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Your Inventory is empty
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
                Redeem avatars, frames, themes, titles, dashboard upgrades, or Double XP Boosters
                from the SJ Rewards Store to customize your learning journey.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('store')}
                className="mt-4 min-h-[44px] px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center gap-2"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>Browse Rewards Store</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredInventory.map((item) => {
                const meta = getStoreRewardById(item.rewardId);
                const isEquipped = equippedRewards[item.slot] === item.rewardId;
                const isDoubleXpItem = item.rewardId === 'reward_double_xp_booster';
                const isMysteryBox = item.rewardId === 'reward_mystery_reward_box';
                const isExclusiveAvatars = item.rewardId === 'reward_exclusive_avatars';
                const usesRemaining = Math.max(0, Number(item.usesRemaining || 0));
                const boosterLive = isDoubleXpItem && isDoubleXpActive && doubleXpExpiresAt > nowTick;

                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl border p-4 sm:p-5 bg-white dark:bg-slate-900 flex flex-col gap-4 transition-colors ${
                      isEquipped || boosterLive
                        ? 'border-indigo-400 dark:border-indigo-500/80 shadow-sm'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-start gap-3.5">
                      <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0 border border-slate-200 dark:border-slate-700">
                        <RewardArtwork
                          artworkKey={meta?.artworkKey || item.rewardId}
                          name={item.name}
                          compact
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                            {item.name}
                          </h3>
                          <span
                            className={`text-[11px] font-bold px-2 py-0.5 rounded-md shrink-0 ${
                              isEquipped || boosterLive
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : item.kind === 'consumable' && usesRemaining === 0
                                ? 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                                : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300'
                            }`}
                          >
                            {isEquipped
                              ? 'Equipped'
                              : boosterLive
                              ? 'Active 2× XP'
                              : item.kind === 'consumable'
                              ? usesRemaining > 0
                                ? `${usesRemaining} use${usesRemaining === 1 ? '' : 's'} left`
                                : 'Used'
                              : 'Unlocked'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {meta?.categoryLabel || 'SJ Reward'} · Unlocked{' '}
                          {formatDateTime(item.acquiredAt)}
                        </p>
                        {meta?.shortBenefit && (
                          <p className="text-xs text-slate-700 dark:text-slate-300 mt-1.5">
                            {meta.shortBenefit}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Avatar Variant Selector for Exclusive Avatars */}
                    {isExclusiveAvatars && (
                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                        <p className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
                          Choose Avatar Style:
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {EXCLUSIVE_AVATAR_VARIANTS.map((variant) => {
                            const selected =
                              isEquipped &&
                              (profile?.selectedAvatarVariant || item.selectedVariant) === variant.id;
                            return (
                              <button
                                key={variant.id}
                                type="button"
                                disabled={actionBusyId !== null}
                                onClick={() => void handleEquipToggle(item, variant.id)}
                                className={`p-2 rounded-xl border text-left flex flex-col items-center gap-1.5 transition-colors ${
                                  selected
                                    ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40'
                                    : 'border-slate-200 dark:border-slate-700 hover:border-indigo-300'
                                }`}
                              >
                                <EquippedAvatarCrest
                                  equippedAvatarId={item.rewardId}
                                  variantId={variant.id}
                                  sizeClass="w-9 h-9"
                                />
                                <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 truncate w-full text-center">
                                  {variant.name}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Consumable Expiry & Outcome Details */}
                    {isDoubleXpItem && (
                      <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/50 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
                        <span>
                          {boosterLive
                            ? `Active now · Expires in ${formatRemainingTimeShort(doubleXpExpiresAt, nowTick)}`
                            : `Each use grants 2× Quiz XP for 24 hours (${usesRemaining}/${item.totalUses || usesRemaining} uses left)`}
                        </span>
                        <Zap className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                      </div>
                    )}

                    {isMysteryBox && item.lastRewardOutcome && (
                      <div className="rounded-xl bg-violet-50/70 dark:bg-violet-950/30 border border-violet-200/70 dark:border-violet-800/50 px-3.5 py-2.5 text-xs text-violet-900 dark:text-violet-200">
                        <span className="font-semibold">Unboxed Result: </span>
                        {item.lastRewardOutcome}
                      </div>
                    )}

                    {/* Inventory Action Button */}
                    <div className="mt-auto pt-1 flex items-center justify-end gap-2">
                      {item.kind === 'permanent' ? (
                        <button
                          type="button"
                          disabled={actionBusyId === item.id}
                          onClick={() =>
                            void handleEquipToggle(
                              item,
                              isExclusiveAvatars
                                ? profile?.selectedAvatarVariant ||
                                    item.selectedVariant ||
                                    EXCLUSIVE_AVATAR_VARIANTS[0].id
                                : undefined
                            )
                          }
                          className={`min-h-[42px] px-4 py-2 rounded-xl text-sm font-semibold transition-colors inline-flex items-center gap-2 ${
                            isEquipped
                              ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                              : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                          }`}
                        >
                          {actionBusyId === item.id ? (
                            <RefreshCw className="w-4 h-4 animate-spin" />
                          ) : isEquipped ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                          ) : (
                            <Sparkles className="w-4 h-4" />
                          )}
                          <span>{isEquipped ? 'Unequip' : 'Equip Now'}</span>
                        </button>
                      ) : isDoubleXpItem ? (
                        usesRemaining > 0 ? (
                          <button
                            type="button"
                            disabled={actionBusyId === item.id}
                            onClick={() => void handleActivateBooster(item)}
                            className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-sm font-bold transition-colors inline-flex items-center gap-2"
                          >
                            {actionBusyId === item.id ? (
                              <RefreshCw className="w-4 h-4 animate-spin" />
                            ) : (
                              <Zap className="w-4 h-4" />
                            )}
                            <span>
                              {boosterLive ? 'Extend +24h (1 Use)' : 'Activate 24h Double XP'}
                            </span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setActiveTab('store')}
                            className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-sm font-semibold hover:bg-slate-200 dark:hover:bg-slate-700"
                          >
                            Get More in Store
                          </button>
                        )
                      ) : (
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Opened & Claimed
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: REDEMPTION HISTORY */}
      {activeTab === 'history' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Redemption History
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                Complete verified ledger of your XP and SJ Coin redemptions and activation status.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {(
                [
                  { id: 'all' as HistoryFilter, label: 'All' },
                  { id: 'redeemed' as HistoryFilter, label: 'Redeemed' },
                  { id: 'active' as HistoryFilter, label: 'Active' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setHistoryFilter(f.id)}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                    historyFilter === f.id
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredHistory.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
              <History className="w-10 h-10 text-slate-400 mx-auto mb-3" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                No redemption records yet
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
                {historyFilter === 'active'
                  ? 'You have no currently equipped or active rewards in this filter.'
                  : 'Once you redeem a reward using your XP or SJ Coins, your verified transaction history will appear here.'}
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('store')}
                className="mt-4 min-h-[42px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
              >
                Explore Rewards Store
              </button>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <th className="py-3.5 px-5">Reward</th>
                      <th className="py-3.5 px-4">Amount Spent</th>
                      <th className="py-3.5 px-4">Redemption Date</th>
                      <th className="py-3.5 px-4">Transaction Status</th>
                      <th className="py-3.5 px-5">Activation Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                    {filteredHistory.map((rec: RewardRedemptionRecord) => {
                      const paidWithXp =
                        rec.paymentMethod === 'xp' || (typeof rec.xpSpent === 'number' && rec.xpSpent > 0);
                      return (
                        <tr
                          key={rec.id}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                        >
                          <td className="py-3.5 px-5">
                            <p className="font-semibold text-slate-900 dark:text-white">
                              {rec.rewardName}
                            </p>
                            {rec.outcomeSummary && (
                              <p className="text-xs text-violet-600 dark:text-violet-400 mt-0.5">
                                {rec.outcomeSummary}
                              </p>
                            )}
                          </td>
                          <td
                            className={`py-3.5 px-4 font-mono tabular-nums font-bold ${
                              paidWithXp
                                ? 'text-indigo-600 dark:text-indigo-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {paidWithXp
                              ? `-${(rec.xpSpent || 0).toLocaleString()} XP`
                              : `-${rec.coinsSpent.toLocaleString()} Coins`}
                          </td>
                          <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 text-xs">
                            {formatDateTime(rec.redeemedAt)}
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {rec.transactionStatus === 'completed' ? 'Completed' : 'Failed'}
                            </span>
                          </td>
                          <td className="py-3.5 px-5">
                            <ActivationStatusBadge
                              rec={rec}
                              doubleXpExpiresAt={doubleXpExpiresAt}
                              nowTick={nowTick}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile / Tablet Stacked Cards */}
              <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                {filteredHistory.map((rec: RewardRedemptionRecord) => {
                  const paidWithXp =
                    rec.paymentMethod === 'xp' || (typeof rec.xpSpent === 'number' && rec.xpSpent > 0);
                  return (
                    <div key={rec.id} className="p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-sm text-slate-900 dark:text-white">
                            {rec.rewardName}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {formatDateTime(rec.redeemedAt)}
                          </p>
                        </div>
                        <span
                          className={`font-mono tabular-nums text-xs font-bold shrink-0 ${
                            paidWithXp
                              ? 'text-indigo-600 dark:text-indigo-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {paidWithXp
                            ? `-${(rec.xpSpent || 0).toLocaleString()} XP`
                            : `-${rec.coinsSpent.toLocaleString()} Coins`}
                        </span>
                      </div>
                      {rec.outcomeSummary && (
                        <p className="text-xs text-violet-600 dark:text-violet-400">
                          {rec.outcomeSummary}
                        </p>
                      )}
                      <div className="flex items-center justify-between pt-1 text-xs">
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          Transaction: {rec.transactionStatus === 'completed' ? 'Completed' : 'Failed'}
                        </span>
                        <ActivationStatusBadge
                          rec={rec}
                          doubleXpExpiresAt={doubleXpExpiresAt}
                          nowTick={nowTick}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* REDEMPTION CONFIRMATION MODAL */}
      <AnimatePresence>
        {confirmReward && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !isRedeeming && setConfirmReward(null)}
            className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
            >
              <div className="relative h-44 w-full">
                <RewardArtwork artworkKey={confirmReward.artworkKey} name={confirmReward.name} />
                <button
                  type="button"
                  disabled={isRedeeming}
                  onClick={() => setConfirmReward(null)}
                  aria-label="Close modal"
                  className="absolute top-3 right-3 w-9 h-9 rounded-xl bg-slate-950/65 text-white hover:bg-slate-950/85 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 sm:p-6">
                <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  {confirmReward.categoryLabel}
                </p>
                <h3 className="text-xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                  {confirmReward.name}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                  {confirmReward.description}
                </p>

                {/* Choose Payment Currency inside Confirmation Modal */}
                {(() => {
                  const modalCostXp = getRewardXpCost(confirmReward);
                  const modalCostCoins = confirmReward.costCoins;
                  const payingXp = modalPaymentMethod === 'xp';
                  const requiredAmount = payingXp ? modalCostXp : modalCostCoins;
                  const currentBalance = payingXp ? availableXp : availableCoins;
                  const currencyUnit = payingXp ? 'XP' : 'Coins';
                  const currencyFullLabel = payingXp ? 'XP' : 'SJ Coins';
                  const canAffordNow = currentBalance >= requiredAmount;

                  return (
                    <>
                      <div className="mt-4 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={isRedeeming}
                          onClick={() => setModalPaymentMethod('xp')}
                          className={`p-2.5 rounded-xl border text-left transition-colors ${
                            payingXp
                              ? 'border-indigo-500 bg-indigo-50/80 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-100'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-indigo-300'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold inline-flex items-center gap-1">
                              <Zap className="w-3.5 h-3.5 text-indigo-500" />
                              Use XP
                            </span>
                            {availableXp >= modalCostXp && (
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                            )}
                          </div>
                          <p className="font-mono tabular-nums text-xs font-extrabold mt-1">
                            {modalCostXp.toLocaleString()} XP
                          </p>
                          <p className="text-[11px] opacity-75 font-mono tabular-nums">
                            Have: {availableXp.toLocaleString()}
                          </p>
                        </button>

                        <button
                          type="button"
                          disabled={isRedeeming}
                          onClick={() => setModalPaymentMethod('coins')}
                          className={`p-2.5 rounded-xl border text-left transition-colors ${
                            !payingXp
                              ? 'border-amber-500 bg-amber-50/80 dark:bg-amber-950/40 text-amber-950 dark:text-amber-100'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-amber-300'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold inline-flex items-center gap-1">
                              <Coins className="w-3.5 h-3.5 text-amber-500" />
                              Use Coins
                            </span>
                            {availableCoins >= modalCostCoins && (
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                            )}
                          </div>
                          <p className="font-mono tabular-nums text-xs font-extrabold mt-1">
                            {modalCostCoins.toLocaleString()} Coins
                          </p>
                          <p className="text-[11px] opacity-75 font-mono tabular-nums">
                            Have: {availableCoins.toLocaleString()}
                          </p>
                        </button>
                      </div>

                      {/* Balance Breakdown */}
                      <div className="mt-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-4 space-y-2.5 text-sm">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-600 dark:text-slate-400">
                            Required {currencyFullLabel}
                          </span>
                          <span
                            className={`font-mono tabular-nums font-bold ${
                              payingXp
                                ? 'text-indigo-600 dark:text-indigo-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {requiredAmount.toLocaleString()} {currencyUnit}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-600 dark:text-slate-400">
                            Your Available {currencyUnit}
                          </span>
                          <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                            {currentBalance.toLocaleString()} {currencyUnit}
                          </span>
                        </div>
                        <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between">
                          {canAffordNow ? (
                            <>
                              <span className="font-semibold text-slate-700 dark:text-slate-300">
                                Balance After Purchase
                              </span>
                              <span className="font-mono tabular-nums font-extrabold text-emerald-600 dark:text-emerald-400">
                                {(currentBalance - requiredAmount).toLocaleString()} {currencyUnit}
                              </span>
                            </>
                          ) : (
                            <>
                              <span className="font-semibold text-rose-600 dark:text-rose-400">
                                {payingXp ? 'XP Shortage' : 'Coin Shortage'}
                              </span>
                              <span className="font-mono tabular-nums font-extrabold text-rose-600 dark:text-rose-400">
                                {(requiredAmount - currentBalance).toLocaleString()} {currencyUnit} needed
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      {payingXp && canAffordNow && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2">
                          Your Level and Rank stay untouched when spending XP in the Rewards Store.
                        </p>
                      )}

                      {!canAffordNow ? (
                        <div className="mt-4 space-y-3">
                          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                            You need{' '}
                            <strong className="text-slate-900 dark:text-white">
                              {(requiredAmount - currentBalance).toLocaleString()} more{' '}
                              {currencyFullLabel}
                            </strong>{' '}
                            to unlock {confirmReward.name}. Complete quizzes and daily study
                            missions to earn more XP and Coins!
                          </p>
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => setConfirmReward(null)}
                              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-sm font-semibold"
                            >
                              Close
                            </button>
                            {onNavigateMode && (
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmReward(null);
                                  onNavigateMode(AppMode.QUIZ);
                                }}
                                className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5"
                              >
                                <span>Earn XP &amp; Coins</span>
                                <ArrowRight className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="mt-5 flex items-center gap-2.5">
                          <button
                            type="button"
                            disabled={isRedeeming}
                            onClick={() => setConfirmReward(null)}
                            className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-sm font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={isRedeeming}
                            onClick={() => void handleConfirmRedemption()}
                            className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm inline-flex items-center justify-center gap-2 disabled:opacity-60"
                          >
                            {isRedeeming ? (
                              <>
                                <RefreshCw className="w-4 h-4 animate-spin" />
                                <span>Redeeming...</span>
                              </>
                            ) : (
                              <>
                                <Check className="w-4 h-4" />
                                <span>
                                  {payingXp ? 'Confirm with XP' : 'Confirm with Coins'}
                                </span>
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* REDEMPTION SUCCESS CELEBRATION MODAL */}
      <AnimatePresence>
        {successModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSuccessModal(null)}
            className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              transition={{ type: 'spring', stiffness: 320, damping: 24 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-6 text-center"
            >
              <div className="mx-auto w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-500 to-indigo-600 text-white flex items-center justify-center shadow-lg mb-4">
                {successModal.response.mysteryOutcome ? (
                  <Gift className="w-8 h-8" />
                ) : (
                  <Crown className="w-8 h-8" />
                )}
              </div>

              <p className="text-xs font-bold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
                Reward Unlocked
              </p>
              <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
                {successModal.reward.name}
              </h3>

              {successModal.response.mysteryOutcome ? (
                <div className="mt-3 rounded-2xl bg-violet-50 dark:bg-violet-950/40 border border-violet-200 dark:border-violet-800 p-4 text-left">
                  <p className="text-sm font-bold text-violet-900 dark:text-violet-200">
                    {successModal.response.mysteryOutcome.title}
                  </p>
                  <p className="text-xs text-violet-700 dark:text-violet-300 mt-1 leading-relaxed">
                    {successModal.response.mysteryOutcome.detail}
                  </p>
                </div>
              ) : (
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-2">
                  Added to {userProfile?.name ? `${userProfile.name}’s` : 'your'} inventory. Updated
                  balance:{' '}
                  {successModal.paymentMethod === 'xp' ? (
                    <strong className="font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                      {availableXp.toLocaleString()} XP
                    </strong>
                  ) : (
                    <strong className="font-mono tabular-nums text-amber-600 dark:text-amber-400">
                      {availableCoins.toLocaleString()} SJ Coins
                    </strong>
                  )}
                  .
                </p>
              )}

              <div className="mt-6 flex flex-col sm:flex-row items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setSuccessModal(null)}
                  className="w-full sm:flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-semibold hover:bg-slate-200 dark:hover:bg-slate-700"
                >
                  Keep Browsing
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const invItem = successModal.response.inventoryItem;
                    const rew = successModal.reward;
                    setSuccessModal(null);
                    if (rew.kind === 'permanent' && invItem) {
                      void handleEquipToggle(invItem);
                    }
                    setActiveTab('inventory');
                  }}
                  className="w-full sm:flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <span>
                    {successModal.reward.kind === 'permanent'
                      ? 'Equip & Open Inventory'
                      : 'Open My Inventory'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

const ActivationStatusBadge: React.FC<{
  rec: RewardRedemptionRecord;
  doubleXpExpiresAt: number;
  nowTick: number;
}> = ({ rec, doubleXpExpiresAt, nowTick }) => {
  const isLiveBooster =
    rec.rewardId === 'reward_double_xp_booster' &&
    rec.activationStatus === 'active' &&
    doubleXpExpiresAt > nowTick;

  if (rec.activationStatus === 'equipped' || isLiveBooster) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
        <CheckCircle2 className="w-3.5 h-3.5" />
        <span>{rec.activationStatus === 'equipped' ? 'Equipped' : 'Active'}</span>
      </span>
    );
  }
  if (rec.activationStatus === 'used' || (rec.activationStatus === 'active' && !isLiveBooster)) {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 text-xs font-semibold">
        Used
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-xs font-semibold">
      Ready in Inventory
    </span>
  );
};

export default RewardsStoreView;
