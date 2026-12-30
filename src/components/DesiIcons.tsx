import React from 'react';

interface IconProps {
  className?: string;
  filled?: boolean;
}

/** Hand-painted truck-art 5-point star */
export const IconStar: React.FC<IconProps> = ({ className = 'w-4 h-4', filled = false }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <path
      d="M12 2.2l2.6 5.9 6.4.6-4.8 4.3 1.5 6.3L12 16l-5.7 3.3 1.5-6.3L3 8.7l6.4-.6L12 2.2z"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={filled ? 1.5 : 2}
      strokeLinejoin="round"
    />
    {filled && (
      <circle cx="12" cy="11.3" r="1.4" fill="rgba(255,248,214,0.85)" />
    )}
  </svg>
);

/** Ornate Indian kavach / shield */
export const IconShield: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <path
      d="M12 2.5L4.5 5.6v5.7c0 5.1 3.2 8.7 7.5 10.2 4.3-1.5 7.5-5.1 7.5-10.2V5.6L12 2.5z"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <path d="M12 6.5v11M8.2 10.8h7.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <circle cx="12" cy="10.8" r="1.8" fill="currentColor" />
  </svg>
);

/** Triangular bazaar pennant flag */
export const IconFlag: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <path d="M5.5 3.5v17.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    <path
      d="M5.5 4.8l13.2 4.4L5.5 14V4.8z"
      fill="currentColor"
      fillOpacity="0.28"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinejoin="round"
    />
    <circle cx="5.5" cy="3.5" r="1.5" fill="currentColor" />
    <path d="M3.5 21h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

/** Cloth bazaar jhola / shopping bag */
export const IconShopBag: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <path
      d="M8.5 8.5V6.6a3.5 3.5 0 0 1 7 0v1.9"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <path
      d="M4.8 8.5h14.4l-1.1 11.2a1.8 1.8 0 0 1-1.8 1.6H7.7a1.8 1.8 0 0 1-1.8-1.6L4.8 8.5z"
      fill="currentColor"
      fillOpacity="0.2"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <path
      d="M9.6 13.1h4.6M9.6 15.6h3.2M10.4 13.1c1.7 0 2.5.9 2.5 2 0 1-.8 1.8-2.2 1.8l2.5 2.3"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/** Painted brass loudspeaker ON */
export const IconSpeakerOn: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <path
      d="M4 9.5h4.2L13 5.2v13.6l-4.8-4.3H4V9.5z"
      fill="currentColor"
      fillOpacity="0.26"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <path d="M16.2 8.8c1.5 1.8 1.5 4.6 0 6.4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    <path d="M18.9 6.2c2.9 3.3 2.9 8.3 0 11.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

/** Painted brass loudspeaker MUTED */
export const IconSpeakerOff: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <path
      d="M4 9.5h4.2L13 5.2v13.6l-4.8-4.3H4V9.5z"
      fill="currentColor"
      fillOpacity="0.18"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <path d="M16.2 9.2l5 5.6M21.2 9.2l-5 5.6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);

/** Heavy riveted metal pause bars */
export const IconPause: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <rect x="5.5" y="4.5" width="4.8" height="15" rx="1" fill="currentColor" fillOpacity="0.28" stroke="currentColor" strokeWidth="2" />
    <rect x="13.7" y="4.5" width="4.8" height="15" rx="1" fill="currentColor" fillOpacity="0.28" stroke="currentColor" strokeWidth="2" />
  </svg>
);

/** Classic keypad mobile phone */
export const IconPhone: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <path d="M16.5 2.5v3.2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    <rect x="6.5" y="4.2" width="11" height="16.8" rx="2.2" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="2" />
    <rect x="8.8" y="6.8" width="6.4" height="5" rx="0.8" fill="currentColor" fillOpacity="0.35" stroke="currentColor" strokeWidth="1.4" />
    <circle cx="9.6" cy="14.5" r="0.9" fill="currentColor" />
    <circle cx="12" cy="14.5" r="0.9" fill="currentColor" />
    <circle cx="14.4" cy="14.5" r="0.9" fill="currentColor" />
    <circle cx="9.6" cy="17.2" r="0.9" fill="currentColor" />
    <circle cx="12" cy="17.2" r="0.9" fill="currentColor" />
    <circle cx="14.4" cy="17.2" r="0.9" fill="currentColor" />
  </svg>
);

/** Stylized boxy Desi taxi/sedan front-3/4 stencil */
export const IconCar: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <path
      d="M5.5 11.2L7.3 6.2c.3-.8 1-1.2 1.8-1.2h5.8c.8 0 1.5.4 1.8 1.2l1.8 5"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <path
      d="M3.5 12.2c0-.9.7-1.6 1.6-1.6h13.8c.9 0 1.6.7 1.6 1.6v4.6a1.1 1.1 0 0 1-1.1 1.1H4.6a1.1 1.1 0 0 1-1.1-1.1v-4.6z"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <rect x="4.6" y="17.8" width="3.2" height="2.4" rx="0.8" fill="currentColor" />
    <rect x="16.2" y="17.8" width="3.2" height="2.4" rx="0.8" fill="currentColor" />
    <circle cx="6.8" cy="14" r="1.2" fill="currentColor" />
    <circle cx="17.2" cy="14" r="1.2" fill="currentColor" />
    <path d="M9.8 13.8h4.4M9.8 15.6h4.4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

/** Bold painted thunderbolt / turbo boost */
export const IconBoost: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <path
      d="M13.6 2.3L4.7 13.4h6.1l-1.5 8.3 10-11.5h-6.2l.5-7.9z"
      fill="currentColor"
      fillOpacity="0.3"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
    />
  </svg>
);

/** Street-stencil gun crosshair reticle */
export const IconCrosshair: React.FC<IconProps> = ({ className = 'w-7 h-7' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="7.5" stroke="currentColor" strokeWidth="2.1" />
    <circle cx="12" cy="12" r="2.2" fill="currentColor" />
    <path d="M12 2v4.2M12 17.8V22M2 12h4.2M17.8 12H22" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
    <path d="M5.5 5.5l1.6 1.6M16.9 16.9l1.6 1.6M18.5 5.5l-1.6 1.6M7.1 16.9l-1.6 1.6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" opacity="0.65" />
  </svg>
);

/** Brass auto/truck bulb horn */
export const IconHorn: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <path
      d="M7.6 13.2l8.5-4.7v8.2l-8.5-3.5z"
      fill="currentColor"
      fillOpacity="0.28"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinejoin="round"
    />
    <path
      d="M16.1 8.5c1.5-1.1 3.3-.6 3.9.9v6.2c-.6 1.5-2.4 2-3.9.9"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <circle cx="5.2" cy="13.2" r="2.8" fill="currentColor" fillOpacity="0.32" stroke="currentColor" strokeWidth="1.9" />
    <path d="M21 10.6l1.3-.9M21.4 13.2h1.5M21 15.8l1.3.9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

/** Vintage Indian FM transistor radio */
export const IconRadio: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <path d="M5.5 9.2L17 3.8" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    <rect x="3.2" y="9.2" width="17.6" height="10.8" rx="1.8" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="2" />
    <circle cx="8.6" cy="14.6" r="2.8" stroke="currentColor" strokeWidth="1.8" />
    <circle cx="8.6" cy="14.6" r="0.9" fill="currentColor" />
    <path d="M13.6 12.6h4.6M13.6 15h4.6M13.6 17.4h3.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

/** Painted GPS directional compass arrow */
export const IconCompass: React.FC<IconProps> = ({ className = 'w-3 h-3' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <path
      d="M12 2.8l7.6 17.8-7.6-4.2-7.6 4.2L12 2.8z"
      fill="currentColor"
      fillOpacity="0.35"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
    />
  </svg>
);

/** Stylized truck-art flame */
export const IconFlame: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <path
      d="M12.2 2.5c.8 3.6 5.6 5.3 5.6 10.6 0 4.3-2.6 7.8-5.8 7.8S6.2 17.4 6.2 13.1c0-2.6 1.5-4.7 2.8-5.9-.2 2.1 1 3.1 1.7 3.1 0-2.5.4-5.4 1.5-7.8z"
      fill="currentColor"
      fillOpacity="0.35"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinejoin="round"
    />
    <path d="M12 18.8c1.4 0 2.3-1.2 2.3-2.6 0-1.6-1.5-2.6-2.2-3.9-.8 1.3-2.4 2.3-2.4 3.9 0 1.4.9 2.6 2.3 2.6z" fill="currentColor" />
  </svg>
);

/** Compact handset glyph for desktop key strip */
export const IconSmartphone: React.FC<IconProps> = ({ className = 'w-3 h-3' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <rect x="6.5" y="2.8" width="11" height="18.4" rx="2" stroke="currentColor" strokeWidth="2" />
    <path d="M10.2 5.6h3.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    <circle cx="12" cy="18" r="1" fill="currentColor" />
  </svg>
);
