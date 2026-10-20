import React from 'react';

export interface BadgeProps {
  children: React.ReactNode;
  variant?: 'success' | 'warning' | 'danger' | 'info' | 'gold' | 'neutral' | 'paper';
  size?: 'sm' | 'md';
  className?: string;
  icon?: React.ReactNode;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'neutral',
  size = 'md',
  className = '',
  icon
}) => {
  const sizeStyles = size === 'sm' ? "px-1.5 py-0.5 text-[11px]" : "px-2.5 py-0.5 text-xs";

  const variantStyles = {
    success: "bg-[var(--hl-success-bg)] text-[var(--hl-success)] border border-[var(--hl-success)]/30",
    warning: "bg-[var(--hl-warning-bg)] text-[var(--hl-warning)] border border-[var(--hl-warning)]/30",
    danger: "bg-[var(--hl-danger-bg)] text-[var(--hl-danger)] border border-[var(--hl-danger)]/30",
    info: "bg-[var(--hl-info-bg)] text-[var(--hl-info)] border border-[var(--hl-info)]/30",
    gold: "bg-[var(--hl-forest-900)] text-[var(--hl-gold)] border border-[var(--hl-gold)]/40 font-semibold",
    neutral: "bg-[var(--hl-surface-2)] text-[var(--hl-text-secondary)] border border-[var(--hl-border)]",
    paper: "bg-[var(--hl-paper-aged)] text-[var(--hl-ink)] border border-[var(--hl-paper-shadow)]"
  }[variant];

  return (
    <span className={`inline-flex items-center gap-1.5 font-medium rounded-full ${sizeStyles} ${variantStyles} ${className}`}>
      {icon && <span className="shrink-0">{icon}</span>}
      <span>{children}</span>
    </span>
  );
};
