import React from 'react';

export type EmblemType = 
  | 'gringotts'
  | 'griphook'
  | 'hermione'
  | 'dumbledore'
  | 'snape'
  | 'vault'
  | 'ninth-bell'
  | 'morsmordre'
  | 'parchment';

interface EmblemProps {
  type: EmblemType;
  className?: string;
  size?: number;
}

/**
 * Original vector emblems and character silhouettes.
 * Avoids copyrighted movie frames/likenesses while providing rich atmospheric wizarding identity.
 */
export const Emblem: React.FC<EmblemProps> = ({ type, className = '', size = 24 }) => {
  switch (type) {
    case 'gringotts':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
          {/* Classical Bank Pillars & Arch */}
          <path d="M3 21h18M4 18h16M12 2L3 7h18l-9-5z" />
          <path d="M6 10v7M10 10v7M14 10v7M18 10v7" />
          <circle cx="12" cy="5" r="1" fill="currentColor" />
        </svg>
      );

    case 'griphook':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
          {/* Goblin Key Master & Vault Scales Emblem */}
          <circle cx="12" cy="7" r="4" />
          <path d="M5 21v-2a7 7 0 0 1 14 0v2" />
          <path d="M15 11l4 4m0 0l-2 2m2-2l2-2" />
          <circle cx="19" cy="15" r="1.5" />
        </svg>
      );

    case 'hermione':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
          {/* Tome of Ancient Inquiries & Quill */}
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
          <path d="M12 6l5 5M17 6l-5 5" strokeWidth="1.2" />
        </svg>
      );

    case 'dumbledore':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
          {/* Crescent Moon & Phoenix Crest */}
          <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 1 12 2z" />
          <circle cx="12" cy="12" r="3" fill="currentColor" fillOpacity="0.2" />
          <path d="M12 7v2M12 15v2M7 12h2M15 12h2" strokeWidth="1.5" />
        </svg>
      );

    case 'snape':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
          {/* Obsidian Serpent & Potion Phial */}
          <path d="M8 21s3-2 3-5-3-4-3-7 4-5 8-5" />
          <path d="M14 14l5-5M19 14l-5-5" strokeWidth="1.2" />
          <circle cx="16" cy="5" r="1.5" fill="currentColor" />
        </svg>
      );

    case 'ninth-bell':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
          {/* Ancient Goblin Toll Bell */}
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
          <circle cx="12" cy="2" r="1" />
        </svg>
      );

    case 'vault':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
          {/* Subterranean Vault Door with Combination Wheel */}
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <circle cx="12" cy="12" r="5" />
          <path d="M12 7v2M12 15v2M7 12h2M15 12h2" />
        </svg>
      );

    case 'morsmordre':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
          {/* The Dark Signet / Silhouette Mark */}
          <path d="M12 2C8 2 6 5 6 9c0 3 2 5 4 7-2 2-3 4-3 6h10c0-2-1-4-3-6 2-2 4-4 4-7 0-4-2-7-6-7z" />
          <circle cx="10" cy="8" r="1" fill="currentColor" />
          <circle cx="14" cy="8" r="1" fill="currentColor" />
        </svg>
      );

    case 'parchment':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="16" y1="13" x2="8" y2="13" />
          <line x1="16" y1="17" x2="8" y2="17" />
          <polyline points="10 9 9 9 8 9" />
        </svg>
      );

    default:
      return null;
  }
};
