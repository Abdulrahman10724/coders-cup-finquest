import React from 'react';

export interface ParchmentProps {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  date?: string;
  sealColor?: 'red' | 'gold' | 'black';
  className?: string;
}

export const Parchment: React.FC<ParchmentProps> = ({
  children,
  title,
  subtitle,
  date,
  sealColor = 'red',
  className = ''
}) => {
  const sealColorStyles = {
    red: 'bg-[#8A2424] text-[#F7E7CE] border-[#5E1717]',
    gold: 'bg-[#C8A45D] text-[#171B16] border-[#8A7045]',
    black: 'bg-[#1C1F1D] text-[#D8B974] border-[#0A0C0B]'
  }[sealColor];

  return (
    <div className={`parchment-sheet p-6 sm:p-8 rounded-[10px] relative text-[var(--hl-ink)] font-serif ${className}`}>
      {/* Decorative Wax Seal */}
      <div className={`absolute -top-3.5 right-6 w-9 h-9 rounded-full border-2 flex items-center justify-center font-bold text-xs shadow-md select-none ${sealColorStyles}`}>
        <span>G</span>
      </div>

      {/* Header if provided */}
      {(title || subtitle || date) && (
        <div className="border-b border-[var(--hl-ink)]/20 pb-4 mb-5">
          <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1">
            {title && <h3 className="text-xl font-bold tracking-tight text-[var(--hl-ink)]">{title}</h3>}
            {date && <span className="text-xs font-sans font-semibold tracking-wider text-[var(--hl-ink-muted)] uppercase">{date}</span>}
          </div>
          {subtitle && <p className="text-sm font-sans text-[var(--hl-ink-secondary)] mt-1">{subtitle}</p>}
        </div>
      )}

      {/* Document Body */}
      <div className="text-sm leading-relaxed whitespace-pre-line font-serif text-[var(--hl-ink)]">
        {children}
      </div>
    </div>
  );
};
