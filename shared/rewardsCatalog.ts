/**
 * SJ Rewards Store — Unified Catalog, Categories & Inventory Types
 * Shared cleanly between Express Backend (authoritative pricing & validation)
 * and React Frontend (UI rendering & inventory management).
 *
 * IMPORTANT: No static image imports here so tsx/Node backend never parses .jpg/.png.
 * Visual artwork keys are mapped to bundled assets & bespoke SVG artwork in components/RewardArtwork.tsx.
 */

import type { BadgeRarity, CosmeticCategory } from './gamificationConfig.js';

export type RewardCategoryId =
  | 'profile_customisation'
  | 'xp_progress'
  | 'exclusive_achievements'
  | 'dashboard_rewards'
  | 'limited_time';

export type RewardSlot =
  | 'avatar'
  | 'profile_frame'
  | 'profile_theme'
  | 'name_effect'
  | 'badge'
  | 'title'
  | 'avatar_accessory'
  | 'dashboard_background'
  | 'dashboard_effects'
  | 'dashboard_widgets'
  | 'greeting_style'
  | 'celebration_style'
  | 'xp_booster'
  | 'mystery_box';

export type RewardKind = 'permanent' | 'consumable';

export type RewardPaymentMethod = 'coins' | 'xp';

export interface RewardCategoryMeta {
  id: RewardCategoryId;
  label: string;
  shortLabel: string;
  description: string;
}

export interface AvatarVariantOption {
  id: string;
  name: string;
  subtitle: string;
  gradientClass: string;
  accentHex: string;
  motif: 'owl' | 'astro' | 'quill' | 'prism';
}

export const EXCLUSIVE_AVATAR_VARIANTS: AvatarVariantOption[] = [
  {
    id: 'avatar_scholar_owl',
    name: 'Sapphire Owl',
    subtitle: 'Wisdom Crest',
    gradientClass: 'from-blue-600 via-indigo-600 to-slate-900',
    accentHex: '#2563EB',
    motif: 'owl',
  },
  {
    id: 'avatar_stellar_voyager',
    name: 'Cosmic Voyager',
    subtitle: 'STEM Explorer',
    gradientClass: 'from-violet-600 via-indigo-700 to-slate-950',
    accentHex: '#7C3AED',
    motif: 'astro',
  },
  {
    id: 'avatar_golden_scribe',
    name: 'Golden Scribe',
    subtitle: 'Honor Scholar',
    gradientClass: 'from-amber-500 via-orange-600 to-slate-900',
    accentHex: '#D97706',
    motif: 'quill',
  },
  {
    id: 'avatar_emerald_sage',
    name: 'Emerald Sage',
    subtitle: 'Mastery Emblem',
    gradientClass: 'from-emerald-500 via-teal-600 to-slate-900',
    accentHex: '#059669',
    motif: 'prism',
  },
];

export interface StoreRewardItem {
  id: string;
  name: string;
  category: RewardCategoryId;
  categoryLabel: string;
  slot: RewardSlot;
  kind: RewardKind;
  costCoins: number;
  costXp?: number;
  description: string;
  shortBenefit: string;
  rarity: BadgeRarity;
  artworkKey: string;
  accentHex: string;
  limitedTime?: boolean;
  /** Seasonal window rule for limited-time items */
  limitedWindowType?: 'end_of_month' | 'festival_window' | 'event_window';
  /** Number of uses granted per redemption for consumable items */
  usesPerRedemption?: number;
  /** Duration in hours once activated (e.g. 24h for Double XP Booster) */
  durationHours?: number;
  /** Optional bridge to existing CosmeticCategory so legacy Profile/Dashboard hooks stay synced */
  cosmeticCategoryBridge?: CosmeticCategory;
  /** Display title text when equipped as a profile title */
  titleBadgeText?: string;
  /** Badge label text when shown in profile badge showcase */
  badgeDisplayLabel?: string;
}

export interface StudentInventoryItem {
  id: string;
  rewardId: string;
  name: string;
  category: RewardCategoryId;
  slot: RewardSlot;
  kind: RewardKind;
  acquiredAt: number;
  status: 'owned' | 'equipped' | 'active' | 'used' | 'expired';
  usesRemaining?: number;
  totalUses?: number;
  activatedAt?: number;
  expiresAt?: number;
  selectedVariant?: string;
  lastRewardOutcome?: string;
}

export interface RewardRedemptionRecord {
  id: string;
  idempotencyKey: string;
  uid: string;
  rewardId: string;
  rewardName: string;
  category: RewardCategoryId;
  slot: RewardSlot;
  kind: RewardKind;
  paymentMethod?: RewardPaymentMethod;
  coinsSpent: number;
  xpSpent?: number;
  redeemedAt: number;
  transactionStatus: 'completed' | 'failed';
  activationStatus: 'ready' | 'equipped' | 'active' | 'used' | 'expired';
  inventoryItemId: string;
  outcomeSummary?: string;
  receiptSignature?: string;
}

export const REWARD_CATEGORIES: RewardCategoryMeta[] = [
  {
    id: 'profile_customisation',
    label: 'Profile Customisation',
    shortLabel: 'Profile',
    description: 'Avatars, frames, premium themes, and scholar name effects.',
  },
  {
    id: 'xp_progress',
    label: 'XP & Progress Rewards',
    shortLabel: 'XP & Progress',
    description: 'Accelerate quiz XP growth and celebrate study streaks.',
  },
  {
    id: 'exclusive_achievements',
    label: 'Exclusive Achievements',
    shortLabel: 'Achievements',
    description: 'Prestige badges, titles, and emblems for top learners.',
  },
  {
    id: 'dashboard_rewards',
    label: 'Dashboard Rewards',
    shortLabel: 'Dashboard',
    description: 'Custom backgrounds, widgets, greetings, and celebrations.',
  },
  {
    id: 'limited_time',
    label: 'Special Limited-Time Rewards',
    shortLabel: 'Limited Time',
    description: 'Seasonal collector titles, event badges, and mystery boxes.',
  },
];

export const STORE_REWARDS_CATALOG: StoreRewardItem[] = [
  // A. Profile Customisation
  {
    id: 'reward_exclusive_avatars',
    name: 'Exclusive Avatars',
    category: 'profile_customisation',
    categoryLabel: 'Profile Customisation',
    slot: 'avatar',
    kind: 'permanent',
    costCoins: 1,
    costXp: 1,
    description: 'Unlock 4 signature scholar avatar crests you can switch between anytime in My Inventory.',
    shortBenefit: '4 switchable scholar avatar styles',
    rarity: 'Rare',
    artworkKey: 'exclusive_avatars',
    accentHex: '#2563EB',
  },
  {
    id: 'reward_profile_frames',
    name: 'Profile Frames',
    category: 'profile_customisation',
    categoryLabel: 'Profile Customisation',
    slot: 'profile_frame',
    kind: 'permanent',
    costCoins: 1,
    costXp: 1,
    description: 'Frame your profile avatar with a luminous sapphire-gold academic halo across the app.',
    shortBenefit: 'Luminous profile avatar border',
    rarity: 'Common',
    artworkKey: 'profile_frames',
    accentHex: '#3B82F6',
    cosmeticCategoryBridge: 'profile_frame',
  },
  {
    id: 'reward_premium_themes',
    name: 'Premium Themes',
    category: 'profile_customisation',
    categoryLabel: 'Profile Customisation',
    slot: 'profile_theme',
    kind: 'permanent',
    costCoins: 1,
    costXp: 1,
    description: 'Transform your profile banner and workspace headers with the Midnight Obsidian & Sapphire academic theme.',
    shortBenefit: 'Signature dark-sapphire profile & header theme',
    rarity: 'Epic',
    artworkKey: 'premium_themes',
    accentHex: '#6366F1',
    cosmeticCategoryBridge: 'profile_theme',
  },
  {
    id: 'reward_name_effects',
    name: 'Name Effects',
    category: 'profile_customisation',
    categoryLabel: 'Profile Customisation',
    slot: 'name_effect',
    kind: 'permanent',
    costCoins: 1,
    costXp: 1,
    description: 'Give your student display name a subtle sapphire-amber shimmer in the header and profile.',
    shortBenefit: 'Shimmer gradient display name styling',
    rarity: 'Rare',
    artworkKey: 'name_effects',
    accentHex: '#8B5CF6',
  },

  // B. XP & Progress Rewards
  {
    id: 'reward_double_xp_booster',
    name: 'Double XP Booster',
    category: 'xp_progress',
    categoryLabel: 'XP & Progress Rewards',
    slot: 'xp_booster',
    kind: 'consumable',
    costCoins: 1,
    costXp: 1,
    description: 'Activate from My Inventory to earn 2× XP on every completed quiz for a full 24 hours.',
    shortBenefit: '2× Quiz XP for 24h (1 use per pack)',
    rarity: 'Epic',
    artworkKey: 'double_xp_booster',
    accentHex: '#F59E0B',
    usesPerRedemption: 1,
    durationHours: 24,
  },
  {
    id: 'reward_streak_master_badge',
    name: 'Streak Master Badge',
    category: 'xp_progress',
    categoryLabel: 'XP & Progress Rewards',
    slot: 'badge',
    kind: 'permanent',
    costCoins: 1,
    costXp: 1,
    description: 'Showcase an ember-forged Streak Master badge on your profile and study dashboard.',
    shortBenefit: 'Displayable Streak Master crest',
    rarity: 'Epic',
    artworkKey: 'streak_master_badge',
    accentHex: '#EA580C',
    badgeDisplayLabel: 'Streak Master',
  },

  // C. Exclusive Achievements
  {
    id: 'reward_champion_badge',
    name: 'Champion Badge',
    category: 'exclusive_achievements',
    categoryLabel: 'Exclusive Achievements',
    slot: 'badge',
    kind: 'permanent',
    costCoins: 1,
    costXp: 1,
    description: 'Honor your academic discipline with a sculpted cobalt-and-gold Champion Badge.',
    shortBenefit: 'Prestige Champion profile crest',
    rarity: 'Epic',
    artworkKey: 'champion_badge',
    accentHex: '#2563EB',
    badgeDisplayLabel: 'SJ Champion',
  },
  {
    id: 'reward_legend_title',
    name: 'Legend Title',
    category: 'exclusive_achievements',
    categoryLabel: 'Exclusive Achievements',
    slot: 'title',
    kind: 'permanent',
    costCoins: 1,
    costXp: 1,
    description: 'Wear the coveted "SJ Legend" prestige title beneath your name on your profile and dashboard.',
    shortBenefit: 'Equippable "SJ Legend" title',
    rarity: 'Legendary',
    artworkKey: 'legend_title',
    accentHex: '#D97706',
    titleBadgeText: 'SJ Legend',
  },
  {
    id: 'reward_royal_crown',
    name: 'Royal Crown',
    category: 'exclusive_achievements',
    categoryLabel: 'Exclusive Achievements',
    slot: 'avatar_accessory',
    kind: 'permanent',
    costCoins: 1,
    costXp: 1,
    description: 'Crown your student avatar with a miniature golden Royal Crown emblem across SJ Tutor AI.',
    shortBenefit: 'Golden Royal Crown avatar emblem',
    rarity: 'Legendary',
    artworkKey: 'royal_crown',
    accentHex: '#EAB308',
    cosmeticCategoryBridge: 'avatar_accessory',
  },

  // D. Dashboard Rewards
  {
    id: 'reward_dashboard_background',
    name: 'Dashboard Background',
    category: 'dashboard_rewards',
    categoryLabel: 'Dashboard Rewards',
    slot: 'dashboard_background',
    kind: 'permanent',
    costCoins: 1,
    costXp: 1,
    description: 'Elevate your Student Dashboard with an Aurora Observatory gradient header canvas.',
    shortBenefit: 'Aurora Observatory dashboard backdrop',
    rarity: 'Rare',
    artworkKey: 'dashboard_background',
    accentHex: '#0EA5E9',
    cosmeticCategoryBridge: 'dashboard_appearance',
  },
  {
    id: 'reward_animated_dashboard_effects',
    name: 'Animated Dashboard Effects',
    category: 'dashboard_rewards',
    categoryLabel: 'Dashboard Rewards',
    slot: 'dashboard_effects',
    kind: 'permanent',
    costCoins: 1,
    costXp: 1,
    description: 'Add gentle drifting ambient light pulses and shimmering progress accents to your Dashboard.',
    shortBenefit: 'Ambient shimmer & motion accents',
    rarity: 'Epic',
    artworkKey: 'animated_dashboard_effects',
    accentHex: '#8B5CF6',
  },
  {
    id: 'reward_exclusive_dashboard_widgets',
    name: 'Exclusive Dashboard Widgets',
    category: 'dashboard_rewards',
    categoryLabel: 'Dashboard Rewards',
    slot: 'dashboard_widgets',
    kind: 'permanent',
    costCoins: 1,
    costXp: 1,
    description: 'Unlock the Scholar Mastery & Velocity Analytics widget right on your main Dashboard.',
    shortBenefit: 'Scholar Velocity & Mastery analytics card',
    rarity: 'Epic',
    artworkKey: 'exclusive_dashboard_widgets',
    accentHex: '#10B981',
  },
  {
    id: 'reward_special_greeting_messages',
    name: 'Special Greeting Messages',
    category: 'dashboard_rewards',
    categoryLabel: 'Dashboard Rewards',
    slot: 'greeting_style',
    kind: 'permanent',
    costCoins: 1,
    costXp: 1,
    description: 'Receive personalized scholar greetings and motivational study notes every time you visit the Dashboard.',
    shortBenefit: 'Curated scholar welcome notes',
    rarity: 'Common',
    artworkKey: 'special_greeting_messages',
    accentHex: '#0284C7',
  },
  {
    id: 'reward_celebration_animations',
    name: 'Celebration Animations',
    category: 'dashboard_rewards',
    categoryLabel: 'Dashboard Rewards',
    slot: 'celebration_style',
    kind: 'permanent',
    costCoins: 1,
    costXp: 1,
    description: 'Upgrade quiz completions and reward unlocks with a golden starburst confetti celebration.',
    shortBenefit: 'Golden starburst confetti on milestones',
    rarity: 'Rare',
    artworkKey: 'celebration_animations',
    accentHex: '#F59E0B',
  },

  // E. Special Limited-Time Rewards
  {
    id: 'reward_monthly_champion_title',
    name: 'Monthly Champion Title',
    category: 'limited_time',
    categoryLabel: 'Special Limited-Time Rewards',
    slot: 'title',
    kind: 'permanent',
    costCoins: 1,
    costXp: 1,
    description: 'Claim this month’s collector "Monthly Champion" title before the monthly cycle resets.',
    shortBenefit: 'Collector "Monthly Champion" title',
    rarity: 'Legendary',
    artworkKey: 'monthly_champion_title',
    accentHex: '#EAB308',
    limitedTime: true,
    limitedWindowType: 'end_of_month',
    titleBadgeText: 'Monthly Champion',
  },
  {
    id: 'reward_festival_special_theme',
    name: 'Festival Special Theme',
    category: 'limited_time',
    categoryLabel: 'Special Limited-Time Rewards',
    slot: 'profile_theme',
    kind: 'permanent',
    costCoins: 1,
    costXp: 1,
    description: 'Limited-season warm lantern gold and royal indigo festival palette for your profile & header.',
    shortBenefit: 'Seasonal lantern-gold & indigo theme',
    rarity: 'Epic',
    artworkKey: 'festival_special_theme',
    accentHex: '#F59E0B',
    limitedTime: true,
    limitedWindowType: 'festival_window',
    cosmeticCategoryBridge: 'profile_theme',
  },
  {
    id: 'reward_limited_edition_avatar',
    name: 'Limited Edition Avatar',
    category: 'limited_time',
    categoryLabel: 'Special Limited-Time Rewards',
    slot: 'avatar',
    kind: 'permanent',
    costCoins: 1,
    costXp: 1,
    description: 'Collector-grade Celestial Phoenix Scholar avatar available only during the current season.',
    shortBenefit: 'Collector Celestial Phoenix avatar',
    rarity: 'Legendary',
    artworkKey: 'limited_edition_avatar',
    accentHex: '#EC4899',
    limitedTime: true,
    limitedWindowType: 'event_window',
  },
  {
    id: 'reward_mystery_reward_box',
    name: 'Mystery Reward Box',
    category: 'limited_time',
    categoryLabel: 'Special Limited-Time Rewards',
    slot: 'mystery_box',
    kind: 'consumable',
    costCoins: 1,
    costXp: 1,
    description: 'Open for a verified surprise reward: bonus SJ Coins, a 24h Double XP charge, or a collector Star Emblem!',
    shortBenefit: 'Guaranteed surprise bonus inside',
    rarity: 'Epic',
    artworkKey: 'mystery_reward_box',
    accentHex: '#7C3AED',
    limitedTime: true,
    limitedWindowType: 'event_window',
    usesPerRedemption: 1,
  },
  {
    id: 'reward_special_event_badge',
    name: 'Special Event Badge',
    category: 'limited_time',
    categoryLabel: 'Special Limited-Time Rewards',
    slot: 'badge',
    kind: 'permanent',
    costCoins: 1,
    costXp: 1,
    description: 'Commemorate the current SJ Tutor AI academic season with a limited-mint Event Laureate badge.',
    shortBenefit: 'Seasonal Event Laureate profile badge',
    rarity: 'Epic',
    artworkKey: 'special_event_badge',
    accentHex: '#14B8A6',
    limitedTime: true,
    limitedWindowType: 'festival_window',
    badgeDisplayLabel: 'Season Laureate',
  },
];

export function getStoreRewardById(rewardId: string): StoreRewardItem | undefined {
  return STORE_REWARDS_CATALOG.find((item) => item.id === rewardId);
}

/**
 * Authoritative XP price for any SJ Rewards Store item.
 * Defaults to a clean 1:1 ratio with costCoins when costXp is not overridden.
 */
export function getRewardXpCost(reward: StoreRewardItem): number {
  return typeof reward.costXp === 'number' && reward.costXp > 0
    ? Math.floor(reward.costXp)
    : reward.costCoins;
}

/**
 * Returns the active UTC deadline timestamp (ms) for a limited-time reward.
 * Uses rolling calendar windows so seasonal items always display a genuine, accurate deadline.
 */
export function getRewardDeadlineTimestamp(reward: StoreRewardItem, now = Date.now()): number | null {
  if (!reward.limitedTime) return null;
  const d = new Date(now);
  if (reward.limitedWindowType === 'end_of_month') {
    const endOfMonth = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0, 23, 59, 59, 999);
    // If within last 6 hours of the month, keep active until end of next month
    if (endOfMonth - now < 6 * 60 * 60 * 1000) {
      return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 2, 0, 23, 59, 59, 999);
    }
    return endOfMonth;
  }
  if (reward.limitedWindowType === 'festival_window') {
    // Active through end of the current quarter
    const nextQuarterMonth = Math.floor(d.getUTCMonth() / 3) * 3 + 3;
    return Date.UTC(d.getUTCFullYear(), nextQuarterMonth, 0, 23, 59, 59, 999);
  }
  // Event window: active through the 28th of the current or next month
  const targetThisMonth = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 28, 23, 59, 59, 999);
  if (targetThisMonth - now > 24 * 60 * 60 * 1000) {
    return targetThisMonth;
  }
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 28, 23, 59, 59, 999);
}

export function isRewardCurrentlyAvailable(reward: StoreRewardItem, now = Date.now()): boolean {
  const deadline = getRewardDeadlineTimestamp(reward, now);
  if (deadline === null) return true;
  return now <= deadline;
}

export function formatRemainingTimeShort(targetTimestamp: number, now = Date.now()): string {
  const diff = Math.max(0, targetTimestamp - now);
  const totalMinutes = Math.floor(diff / 60_000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h left`;
  if (hours > 0) return `${hours}h ${minutes}m left`;
  return `${Math.max(1, minutes)}m left`;
}
