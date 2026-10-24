import React from "react";

interface RuneLogoProps {
  className?: string;
  size?: number;
  glow?: boolean;
}

export function RuneLogo({ className = "", size = 28, glow = false }: RuneLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${className} ${glow ? "drop-shadow-[0_0_12px_rgba(201,162,74,0.6)]" : ""}`}
      aria-hidden="true"
    >
      {/* Equilateral Triangle */}
      <polygon
        points="50,10 90,85 10,85"
        stroke="var(--gold)"
        strokeWidth="4"
        strokeLinejoin="round"
        fill="none"
      />
      {/* Inscribed Circle (Resurrection Stone) */}
      <circle
        cx="50"
        cy="60"
        r="25"
        stroke="var(--gold)"
        strokeWidth="3.5"
        fill="none"
      />
      {/* Vertical Line (Elder Wand) */}
      <line
        x1="50"
        y1="10"
        x2="50"
        y2="85"
        stroke="var(--gold)"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </svg>
  );
}
