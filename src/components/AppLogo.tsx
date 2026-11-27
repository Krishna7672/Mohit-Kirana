import React from 'react';

interface Props {
  className?: string;
  size?: number | string;
}

/**
 * AppLogo - High-resolution vector emblem for Mohit Kirana.
 * Features an organic emerald squircle, fresh 'M'-shaped sprouts, 
 * modern retail tote basket, and a golden Rupee (₹) coin.
 */
export const AppLogo: React.FC<Props> = ({ className = 'w-full h-full' }) => {
  return (
    <svg
      viewBox="0 0 512 512"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Mohit Kirana Logo"
    >
      <defs>
        {/* Background Gradient: Vibrant Emerald to Deep Botanical Forest */}
        <linearGradient id="logoBgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#10b981" />
          <stop offset="45%" stopColor="#059669" />
          <stop offset="100%" stopColor="#022c22" />
        </linearGradient>

        {/* Top Gloss Glass Sweep */}
        <linearGradient id="logoGlassGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity={0.32} />
          <stop offset="100%" stopColor="#ffffff" stopOpacity={0.0} />
        </linearGradient>

        {/* Warm Honey Gold Gradient */}
        <linearGradient id="logoGoldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="45%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#d97706" />
        </linearGradient>

        {/* Fresh Mint Accent Gradient */}
        <linearGradient id="logoMintGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#a7f3d0" />
          <stop offset="100%" stopColor="#34d399" />
        </linearGradient>

        {/* Basket Body Gradient */}
        <linearGradient id="logoBasketGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#f1f5f9" />
        </linearGradient>

        {/* Soft Ambient Drop Shadow */}
        <filter id="logoDropShadow" x="-15%" y="-15%" width="130%" height="130%">
          <feDropShadow dx="0" dy="14" stdDeviation="16" floodColor="#011f18" floodOpacity={0.45} />
        </filter>
      </defs>

      {/* Squircle Base */}
      <rect width="512" height="512" rx="118" fill="url(#logoBgGrad)" />

      {/* Inner Contrast Ring */}
      <rect x="6" y="6" width="500" height="500" rx="112" fill="none" stroke="#ffffff" strokeWidth="3" strokeOpacity={0.22} />

      {/* Top Glass Highlight Arc */}
      <path d="M0 118 C0 52.8 52.8 0 118 0 L394 0 C459.2 0 512 52.8 512 118 L512 215 C330 255 170 255 0 215 Z" fill="url(#logoGlassGrad)" />

      {/* Main Emblem Group with Drop Shadow */}
      <g filter="url(#logoDropShadow)">
        {/* Fresh Organic Sprout Leaves (Monogram 'M' for Mohit) */}
        <path d="M256 162 C228 108 166 112 154 162 C170 196 220 188 256 162 Z" fill="url(#logoMintGrad)" />
        <path d="M184 168 C212 152 238 158 256 162" stroke="#047857" strokeWidth="3.5" strokeLinecap="round" />

        <path d="M256 162 C284 104 350 110 358 158 C340 192 292 184 256 162 Z" fill="url(#logoGoldGrad)" />
        <path d="M328 164 C300 152 274 158 256 162" stroke="#b45309" strokeWidth="3.5" strokeLinecap="round" />

        <circle cx="256" cy="162" r="7" fill="#ffffff" />

        {/* Shopping Basket Handle */}
        <path d="M178 214 V164 C178 121 213 86 256 86 C299 86 334 121 334 164 V214" 
              stroke="#ffffff" strokeWidth="24" strokeLinecap="round" />

        {/* Basket Rim */}
        <rect x="112" y="204" width="288" height="32" rx="16" fill="#ffffff" />

        {/* Basket Body */}
        <path d="M138 236 L164 374 C167 390 181 402 197 402 L315 402 C331 402 345 390 348 374 L374 236 Z" 
              fill="url(#logoBasketGrad)" />

        {/* Slats */}
        <g stroke="#cbd5e1" strokeWidth="5" strokeLinecap="round">
          <line x1="184" y1="262" x2="200" y2="380" />
          <line x1="232" y1="262" x2="238" y2="380" />
          <line x1="280" y1="262" x2="274" y2="380" />
          <line x1="328" y1="262" x2="312" y2="380" />
        </g>

        {/* Golden Rupee Emblem (₹) */}
        <g transform="translate(256, 332)">
          <circle cx="0" cy="0" r="42" fill="url(#logoGoldGrad)" />
          <circle cx="0" cy="0" r="38" fill="none" stroke="#fef3c7" strokeWidth="2.5" />
          <path d="M-15 -18 H15 M-15 -10 H10 M-15 -18 H-2 C7 -18 12 -13 12 -4 C12 5 6 9 -2 9 H-14 L12 22" 
                stroke="#ffffff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </g>

      {/* Top-Right Diamond Sparkle Accent */}
      <g transform="translate(394, 92)" fill="url(#logoGoldGrad)">
        <path d="M0 -20 Q0 0 20 0 Q0 0 0 20 Q0 0 -20 0 Q0 0 0 -20 Z" />
      </g>
      <circle cx="424" cy="116" r="4" fill="#fef08a" opacity="0.85" />
    </svg>
  );
};
