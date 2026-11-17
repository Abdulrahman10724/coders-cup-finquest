import type { Scene } from "@/features/story/scenes";

/** Lightweight SVG/CSS illustrations, one per story visual key (transform/opacity animations only). */
export function StoryVisual({ kind }: { kind: Scene["visual"] }) {
  switch (kind) {
    case "vault":
      return (
        <svg viewBox="0 0 240 240" className="story-art story-art-vault">
          <circle cx="120" cy="120" r="108" fill="#1a140b" stroke="#c9a24a" strokeWidth="5" />
          <circle cx="120" cy="120" r="92" fill="none" stroke="#c9a24a" strokeOpacity="0.4" strokeDasharray="5 7" />
          <g className="story-vault-dial">
            <circle cx="120" cy="120" r="44" fill="none" stroke="#e6c46c" strokeWidth="6" />
            {[0, 60, 120].map((a) => (
              <rect key={a} x="116" y="68" width="8" height="104" rx="4" fill="#d9b45f" transform={`rotate(${a} 120 120)`} />
            ))}
            <circle cx="120" cy="120" r="12" fill="#2c2210" stroke="#f1d68a" strokeWidth="3" />
          </g>
          {Array.from({ length: 8 }, (_, i) => (
            <rect key={i} x="114" y="14" width="12" height="22" rx="3" fill="#b8913f" transform={`rotate(${i * 45} 120 120)`} />
          ))}
        </svg>
      );
    case "ledger":
      return (
        <svg viewBox="0 0 240 240" className="story-art story-art-ledger">
          <rect x="22" y="26" width="196" height="190" rx="6" fill="#efe2bf" stroke="#7a5824" strokeWidth="3" />
          {Array.from({ length: 8 }, (_, i) => (
            <g key={i} className={i === 2 || i === 5 ? "story-ledger-glitch" : undefined} style={{ animationDelay: `${i * 0.37}s` }}>
              <rect x="40" y={50 + i * 20} width={90 - (i % 3) * 14} height="6" rx="2" fill="#3a2a22" opacity="0.7" />
              <rect x="152" y={50 + i * 20} width="46" height="6" rx="2" fill={i === 2 || i === 5 ? "#8b1e1e" : "#3a2a22"} opacity="0.75" />
            </g>
          ))}
          <line x1="140" y1="40" x2="140" y2="206" stroke="#7a5824" strokeOpacity="0.5" />
        </svg>
      );
    case "evidence":
      return (
        <svg viewBox="0 0 240 240" className="story-art story-art-evidence">
          {[[50, 60], [190, 70], [70, 180], [180, 175]].map(([x, y], i) => (
            <g key={i} className="story-evidence-pin" style={{ animationDelay: `${i * 0.18}s` }}>
              <line x1="120" y1="120" x2={x} y2={y} stroke="#c9a24a" strokeWidth="2" strokeDasharray="4 5" />
              <circle cx={x} cy={y} r="12" fill="#efe2bf" stroke="#7a5824" strokeWidth="2" />
            </g>
          ))}
          <g className="story-evidence-name">
            <rect x="58" y="104" width="124" height="32" rx="4" fill="#2a1d17" stroke="#d9b45f" strokeWidth="2" />
            <text x="120" y="125" textAnchor="middle" fill="#f1d68a" fontSize="11.5" fontFamily="Cinzel, serif">MORSMORDRE</text>
          </g>
          <g className="story-evidence-lens">
            <circle cx="160" cy="70" r="20" fill="rgba(241,214,138,0.12)" stroke="#e6c46c" strokeWidth="4" />
            <rect x="172" y="84" width="8" height="30" rx="4" fill="#b8913f" transform="rotate(-40 176 99)" />
          </g>
        </svg>
      );
    case "letter":
      return (
        <svg viewBox="0 0 240 240" className="story-art story-art-letter">
          <rect x="40" y="70" width="160" height="120" rx="4" fill="#efe2bf" stroke="#7a5824" strokeWidth="3" />
          <g className="story-letter-flap">
            <path d="M40 70 L120 128 L200 70 Z" fill="#e2d0a3" stroke="#7a5824" strokeWidth="3" strokeLinejoin="round" />
          </g>
          <g className="story-letter-lines">
            {Array.from({ length: 4 }, (_, i) => (
              <rect key={i} x="62" y={140 + i * 11} width={116 - i * 18} height="4" rx="2" fill="#3a2a22" opacity="0.6" />
            ))}
          </g>
          <circle className="story-letter-seal" cx="120" cy="128" r="15" fill="#7a1616" stroke="#4a0c0c" strokeWidth="2" />
        </svg>
      );
    case "threat":
      return (
        <svg viewBox="0 0 240 240" className="story-art story-art-threat">
          <circle cx="120" cy="120" r="96" fill="#0b1410" stroke="#2f6b46" strokeOpacity="0.6" strokeWidth="3" />
          <path className="story-threat-mark" d="M120 52 C 92 52 78 76 82 98 C 86 120 106 126 120 126 C 134 126 154 120 158 98 C 162 76 148 52 120 52 Z M104 92 a7 7 0 1 0 0.1 0 M136 92 a7 7 0 1 0 0.1 0"
            fill="#9fd8b0" fillOpacity="0.35" stroke="#9fd8b0" strokeOpacity="0.6" />
          <path d="M120 126 C 120 160 92 168 92 192 M120 126 C 120 160 148 168 148 192" stroke="#6fbf8a" strokeOpacity="0.55" strokeWidth="5" fill="none" />
        </svg>
      );
    case "invitation":
    default:
      return (
        <svg viewBox="0 0 240 240" className="story-art story-art-invitation">
          <g className="story-invite-glow"><circle cx="120" cy="120" r="96" fill="rgba(229,193,88,0.12)" /></g>
          <path d="M40 80 Q120 60 120 80 L120 190 Q120 170 40 186 Z" fill="#efe2bf" stroke="#7a5824" strokeWidth="3" />
          <path d="M200 80 Q120 60 120 80 L120 190 Q120 170 200 186 Z" fill="#f4ead0" stroke="#7a5824" strokeWidth="3" />
          {Array.from({ length: 4 }, (_, i) => (
            <rect key={i} x="56" y={98 + i * 16} width="50" height="4" rx="2" fill="#3a2a22" opacity="0.55" />
          ))}
          <g className="story-invite-quill">
            <path d="M150 168 L198 70 C 206 84 196 120 160 160 Z" fill="#f4ead0" stroke="#7a5824" strokeWidth="2" />
          </g>
        </svg>
      );
  }
}
