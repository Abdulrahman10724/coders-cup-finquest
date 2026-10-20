import React from 'react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'gold-outline';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  icon?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  isLoading = false,
  icon,
  className = '',
  disabled,
  ...props
}) => {
  const baseStyles = "inline-flex items-center justify-center font-medium transition-all duration-150 rounded-[7px] focus-hl disabled:opacity-50 disabled:cursor-not-allowed select-none";

  const sizeStyles = {
    sm: "px-2.5 py-1 text-xs gap-1.5",
    md: "px-4 py-2 text-sm gap-2",
    lg: "px-6 py-2.5 text-base gap-2.5"
  }[size];

  const variantStyles = {
    primary: "bg-[var(--hl-gold)] text-[var(--hl-text-inverse)] hover:bg-[var(--hl-gold-pale)] active:bg-[var(--hl-gold-deep)] font-semibold shadow-sm",
    secondary: "bg-[var(--hl-forest-800)] text-[var(--hl-text-primary)] hover:bg-[var(--hl-forest-700)] border border-[var(--hl-border)]",
    ghost: "bg-transparent text-[var(--hl-text-secondary)] hover:text-[var(--hl-text-primary)] hover:bg-[var(--hl-hover-overlay)] border border-transparent",
    danger: "bg-[var(--hl-danger-bg)] text-[var(--hl-danger)] border border-[var(--hl-danger)] hover:bg-[#482825]",
    'gold-outline': "bg-transparent text-[var(--hl-gold)] border border-[var(--hl-gold-deep)] hover:bg-[var(--hl-hover-overlay)]"
  }[variant];

  return (
    <button
      className={`${baseStyles} ${sizeStyles} ${variantStyles} ${className}`}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? (
        <span className="inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
      ) : icon ? (
        <span className="shrink-0">{icon}</span>
      ) : null}
      <span>{children}</span>
    </button>
  );
};
