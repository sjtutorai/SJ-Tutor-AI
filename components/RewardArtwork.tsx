import React, { useState } from 'react';
import {
  Award,
  Crown,
  Flame,
  Frame,
  Gift,
  LayoutDashboard,
  MessageSquareHeart,
  Palette,
  PartyPopper,
  Sparkles,
  Star,
  Trophy,
  Wand2,
  Zap,
} from 'lucide-react';
import { EXCLUSIVE_AVATAR_VARIANTS } from '../shared/rewardsCatalog';

// Static imports for our 5 bespoke generated reward store illustrations (client-only so Vite bundles them cleanly)
import rewardScholarAvatarsImg from '../src/assets/images/reward_scholar_avatars_1797007971448.jpg';
import rewardDoubleXpBoosterImg from '../src/assets/images/reward_double_xp_booster_1797007966565.jpg';
import rewardRoyalCrownImg from '../src/assets/images/reward_royal_crown_1797007966988.jpg';
import rewardDashboardAuroraImg from '../src/assets/images/reward_dashboard_aurora_1797007967222.jpg';
import rewardMysteryBoxImg from '../src/assets/images/reward_mystery_box_1797007968250.jpg';

const PHOTO_ARTWORK_MAP: Record<string, { src: string; alt: string }> = {
  exclusive_avatars: {
    src: rewardScholarAvatarsImg,
    alt: 'Exclusive SJ Tutor AI Scholar Avatars collection',
  },
  double_xp_booster: {
    src: rewardDoubleXpBoosterImg,
    alt: 'Double XP Booster energy core illustration',
  },
  royal_crown: {
    src: rewardRoyalCrownImg,
    alt: 'Golden Royal Crown collector emblem',
  },
  dashboard_background: {
    src: rewardDashboardAuroraImg,
    alt: 'Aurora Observatory dashboard background theme',
  },
  mystery_reward_box: {
    src: rewardMysteryBoxImg,
    alt: 'Mystery Reward Box collector chest',
  },
};

interface RewardArtworkProps {
  artworkKey: string;
  name: string;
  compact?: boolean;
  className?: string;
}

export const RewardArtwork: React.FC<RewardArtworkProps> = ({
  artworkKey,
  name,
  compact = false,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const photo = PHOTO_ARTWORK_MAP[artworkKey];

  if (photo && !imgFailed) {
    return (
      <div
        className={`relative w-full h-full overflow-hidden bg-slate-900 ${className}`}
      >
        <img
          src={photo.src}
          alt={photo.alt || name}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/50 via-transparent to-transparent" />
      </div>
    );
  }

  // Bespoke high-craft editorial vector/gradient artwork for each reward
  const config = getVectorArtworkStyle(artworkKey);
  const Icon = config.icon;

  return (
    <div
      className={`relative w-full h-full overflow-hidden flex items-center justify-center bg-gradient-to-br ${config.gradient} ${className}`}
      aria-label={name}
    >
      {/* Subtle geometric architectural grid */}
      <svg
        className="pointer-events-none absolute inset-0 w-full h-full opacity-20"
        viewBox="0 0 320 200"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <pattern
            id={`grid-${artworkKey}`}
            width="24"
            height="24"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 24 0 L 0 0 0 24"
              fill="none"
              stroke="white"
              strokeWidth="0.6"
              strokeOpacity="0.45"
            />
          </pattern>
        </defs>
        <rect width="320" height="200" fill={`url(#grid-${artworkKey})`} />
        <circle cx="265" cy="36" r="68" fill="white" fillOpacity="0.12" />
        <circle cx="48" cy="175" r="54" fill="white" fillOpacity="0.08" />
      </svg>

      {/* Center sculpted emblem */}
      <div className="relative z-10 flex flex-col items-center justify-center gap-2 px-4 text-center">
        <div
          className={`${
            compact ? 'w-12 h-12 rounded-2xl' : 'w-16 h-16 rounded-2xl'
          } bg-white/15 backdrop-blur-md border border-white/25 shadow-lg flex items-center justify-center text-white transition-transform duration-300 group-hover:scale-105`}
        >
          <Icon className={compact ? 'w-6 h-6' : 'w-8 h-8'} strokeWidth={1.9} />
        </div>
        {!compact && config.caption && (
          <span className="text-[11px] font-semibold tracking-wider uppercase text-white/85">
            {config.caption}
          </span>
        )}
      </div>
    </div>
  );
};

function getVectorArtworkStyle(artworkKey: string): {
  gradient: string;
  icon: React.FC<any>;
  caption?: string;
} {
  switch (artworkKey) {
    case 'profile_frames':
      return {
        gradient: 'from-blue-700 via-indigo-700 to-slate-900',
        icon: Frame,
        caption: 'Sapphire Halo',
      };
    case 'premium_themes':
      return {
        gradient: 'from-slate-900 via-indigo-900 to-blue-950',
        icon: Palette,
        caption: 'Midnight Obsidian',
      };
    case 'name_effects':
      return {
        gradient: 'from-indigo-600 via-violet-700 to-amber-500',
        icon: Sparkles,
        caption: 'Prism Shimmer',
      };
    case 'streak_master_badge':
      return {
        gradient: 'from-orange-600 via-amber-600 to-rose-800',
        icon: Flame,
        caption: 'Ember Crest',
      };
    case 'champion_badge':
      return {
        gradient: 'from-blue-600 via-indigo-700 to-amber-600',
        icon: Trophy,
        caption: 'Honor Crest',
      };
    case 'legend_title':
      return {
        gradient: 'from-amber-600 via-yellow-600 to-slate-900',
        icon: Award,
        caption: 'SJ Legend',
      };
    case 'animated_dashboard_effects':
      return {
        gradient: 'from-violet-700 via-indigo-800 to-sky-700',
        icon: Wand2,
        caption: 'Ambient Glow',
      };
    case 'exclusive_dashboard_widgets':
      return {
        gradient: 'from-emerald-600 via-teal-700 to-slate-900',
        icon: LayoutDashboard,
        caption: 'Mastery Analytics',
      };
    case 'special_greeting_messages':
      return {
        gradient: 'from-sky-600 via-blue-700 to-indigo-900',
        icon: MessageSquareHeart,
        caption: 'Scholar Notes',
      };
    case 'celebration_animations':
      return {
        gradient: 'from-amber-500 via-orange-600 to-indigo-700',
        icon: PartyPopper,
        caption: 'Golden Starburst',
      };
    case 'monthly_champion_title':
      return {
        gradient: 'from-yellow-500 via-amber-600 to-slate-900',
        icon: Crown,
        caption: 'Monthly Collector',
      };
    case 'festival_special_theme':
      return {
        gradient: 'from-amber-600 via-rose-700 to-indigo-900',
        icon: Sparkles,
        caption: 'Lantern Festival',
      };
    case 'limited_edition_avatar':
      return {
        gradient: 'from-fuchsia-600 via-purple-700 to-indigo-950',
        icon: Star,
        caption: 'Celestial Phoenix',
      };
    case 'special_event_badge':
      return {
        gradient: 'from-teal-500 via-emerald-600 to-slate-900',
        icon: Award,
        caption: 'Season Laureate',
      };
    case 'double_xp_booster':
      return {
        gradient: 'from-amber-500 via-orange-600 to-indigo-900',
        icon: Zap,
        caption: '2× Quiz XP',
      };
    case 'royal_crown':
      return {
        gradient: 'from-amber-500 via-yellow-600 to-slate-900',
        icon: Crown,
        caption: 'Royal Crest',
      };
    case 'mystery_reward_box':
      return {
        gradient: 'from-violet-600 via-indigo-700 to-amber-600',
        icon: Gift,
        caption: 'Surprise Vault',
      };
    default:
      return {
        gradient: 'from-indigo-600 via-blue-700 to-slate-900',
        icon: Sparkles,
        caption: 'SJ Exclusive',
      };
  }
}

interface EquippedAvatarCrestProps {
  equippedAvatarId?: string;
  variantId?: string;
  sizeClass?: string;
}

/**
 * Renders the student's equipped Rewards Store Avatar (either one of the 4 Exclusive Avatar crests
 * or the collector Limited Edition Celestial Phoenix Avatar).
 */
export const EquippedAvatarCrest: React.FC<EquippedAvatarCrestProps> = ({
  equippedAvatarId,
  variantId,
  sizeClass = 'w-10 h-10',
}) => {
  if (equippedAvatarId === 'reward_limited_edition_avatar') {
    return (
      <div
        className={`${sizeClass} rounded-full bg-gradient-to-br from-fuchsia-500 via-violet-600 to-amber-500 flex items-center justify-center text-white shadow-md shrink-0`}
        title="Limited Edition Celestial Phoenix Avatar"
      >
        <Star className="w-1/2 h-1/2 fill-current" />
      </div>
    );
  }

  const variant =
    EXCLUSIVE_AVATAR_VARIANTS.find((v) => v.id === variantId) || EXCLUSIVE_AVATAR_VARIANTS[0];

  return (
    <div
      className={`${sizeClass} rounded-full bg-gradient-to-br ${variant.gradientClass} flex items-center justify-center text-white shadow-md shrink-0`}
      title={`Exclusive Avatar: ${variant.name}`}
    >
      {variant.motif === 'owl' && <Award className="w-1/2 h-1/2" />}
      {variant.motif === 'astro' && <Sparkles className="w-1/2 h-1/2" />}
      {variant.motif === 'quill' && <Trophy className="w-1/2 h-1/2" />}
      {variant.motif === 'prism' && <Zap className="w-1/2 h-1/2" />}
    </div>
  );
};
