'use client';

import React, { useState, useEffect } from 'react';

export const LaptopNotice: React.FC = () => {
  const [isSmall, setIsSmall] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const checkWidth = () => {
      setIsSmall(window.innerWidth < 768);
    };
    checkWidth();
    window.addEventListener('resize', checkWidth);
    return () => window.removeEventListener('resize', checkWidth);
  }, []);

  if (!isSmall || dismissed) return null;

  return (
    <div className="bg-[var(--hl-forest-900)] border-b border-[var(--hl-gold-deep)]/40 px-4 py-2.5 text-xs text-[var(--hl-text-primary)] flex items-center justify-between gap-3 z-50">
      <div className="flex items-center gap-2">
        <span className="text-[var(--hl-gold)] font-bold">⚠️ Viewport Notice:</span>
        <span>The Gringotts investigation console is engineered for laptops (1280px+). Please expand your browser for the full analytical view.</span>
      </div>
      <button 
        onClick={() => setDismissed(true)}
        className="text-[var(--hl-gold)] hover:underline shrink-0 text-xs font-semibold focus-hl"
      >
        Dismiss
      </button>
    </div>
  );
};
