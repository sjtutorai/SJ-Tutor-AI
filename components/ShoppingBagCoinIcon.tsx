import React from 'react';

interface ShoppingBagCoinIconProps {
  className?: string;
}

/**
 * Custom Lucide-matched icon: Shopping bag with an embedded SJ Coin emblem
 * for the slide navigation bar's "Rewards Store" item.
 */
export const ShoppingBagCoinIcon: React.FC<ShoppingBagCoinIconProps> = ({
  className = 'w-5 h-5',
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    {/* Shopping bag body */}
    <path d="M5 7h12a1.5 1.5 0 0 1 1.49 1.66l-.65 6.34" />
    <path d="M5 7 3.9 17.5A2 2 0 0 0 5.89 20H11" />
    {/* Bag handle */}
    <path d="M8 7V5.5a3 3 0 0 1 6 0V7" />
    {/* Coin emblem in bottom-right */}
    <circle cx="17" cy="17" r="4.25" fill="currentColor" fillOpacity="0.14" />
    <path d="M17 15.1v3.8" />
    <path d="M15.8 16.2h2.4" />
  </svg>
);

export default ShoppingBagCoinIcon;
