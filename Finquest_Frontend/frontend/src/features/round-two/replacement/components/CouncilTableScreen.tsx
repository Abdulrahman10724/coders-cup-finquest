import React, { useState, useEffect } from "react";
import { LayoutGrid, List, Landmark, Check, ArrowRight } from "lucide-react";
import type { BorrowerScenario } from "../data/contracts";
import { GameState, getBorrowerReviewStatus } from "../types/gameState";
import { playContractSeal, playDocumentMove } from "../lib/soundEffects";

interface CouncilTableScreenProps {
  gameState: GameState;
  borrowers: BorrowerScenario[];
  treasuryTotal: number;
  onSelectBorrower: (borrowerId: string) => void;
  onOpenTreasury: () => void;
}

/**
 * Strictly neutral wax seal palette (Revision 1):
 * brass, umber, warm ivory, slate, antique bronze, ink-black.
 * Never red, green, or purple (red & green are reserved for REJECTED / APPROVED stamps).
 */
export const NEUTRAL_WAX_PALETTE: Record<
  string,
  { waxFill: string; waxRim: string; emblemStroke: string; label: string }
> = {
  elara: {
    waxFill: "#B08D4A", // Aged Brass
    waxRim: "#876830",
    emblemStroke: "#1E1411",
    label: "Brass Seal",
  },
  rowan: {
    waxFill: "#5C4028", // Deep Umber
    waxRim: "#3E2A19",
    emblemStroke: "#F3EEE2",
    label: "Umber Seal",
  },
  mira: {
    waxFill: "#D8CCB2", // Warm Ivory
    waxRim: "#A8997C",
    emblemStroke: "#231915",
    label: "Ivory Seal",
  },
  cassian: {
    waxFill: "#5B6B73", // Slate
    waxRim: "#3E4B52",
    emblemStroke: "#F3EEE2",
    label: "Slate Seal",
  },
  lyra: {
    waxFill: "#8A6236", // Antique Bronze
    waxRim: "#634321",
    emblemStroke: "#F3EEE2",
    label: "Bronze Seal",
  },
  dorian: {
    waxFill: "#26201B", // Ink-Black
    waxRim: "#4A3F36",
    emblemStroke: "#D9B45F",
    label: "Ink-Black Seal",
  },
};

export const SealMotifIcon: React.FC<{
  motif: BorrowerScenario["sealMotif"];
  strokeColor?: string;
}> = ({ motif, strokeColor = "#F3EEE2" }) => {
  switch (motif) {
    case "loom":
      return (
        <svg
          className="w-4 h-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.9"
        >
          <path d="M4 6h16M4 12h16M4 18h16M8 4v16M16 4v16" />
        </svg>
      );
    case "pickaxe":
      return (
        <svg
          className="w-4 h-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.9"
        >
          <path d="M14.5 5.5L18.5 9.5M6 18L16.5 7.5M5 7c3-3 9-3 12 0" />
        </svg>
      );
    case "leaf":
      return (
        <svg
          className="w-4 h-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.9"
        >
          <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.4 19 2c1 2 2 4.2 2 8 0 5.5-4.8 10-10 10Z" />
          <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
        </svg>
      );
    case "astrolabe":
      return (
        <svg
          className="w-4 h-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.9"
        >
          <circle cx="12" cy="12" r="8" />
          <ellipse cx="12" cy="12" rx="8" ry="3" transform="rotate(35 12 12)" />
          <circle cx="12" cy="12" r="1.5" />
        </svg>
      );
    case "horology":
      return (
        <svg
          className="w-4 h-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.9"
        >
          <circle cx="12" cy="12" r="7" />
          <path d="M12 9v3l2 1.5M12 2v2M12 20v2M2 12h2M20 12h2" />
        </svg>
      );
    case "wheel":
      return (
        <svg
          className="w-4 h-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.9"
        >
          <circle cx="12" cy="12" r="8" />
          <circle cx="12" cy="12" r="2" />
          <path d="M12 4v6M12 14v6M4 12h6M14 12h6" />
        </svg>
      );
  }
};

/**
 * Shared function that calculates the number of visible 3D coins (0..10) on the 400 G brass treasury disc
 * based on the total saved Approved allocations. Used identically on Council Table and Treasury.
 */
export function computeVisibleTreasuryCoins(
  totalSavedApprovedG: number,
  treasuryTotal = 400,
): number {
  const remainingReserveRatio = Math.max(
    0,
    Math.min(1, (treasuryTotal - totalSavedApprovedG) / treasuryTotal),
  );
  return totalSavedApprovedG >= treasuryTotal
    ? 0
    : Math.max(1, Math.round(remainingReserveRatio * 10));
}

/**
 * Shared 3D SVG Shrinking Gold Coin Stack rendered on the 400 G Brass Treasury Disc
 * on both the Council Table and the Treasury screen.
 */
export const TreasuryShrinkingCoinStack: React.FC<{
  totalSavedApprovedG: number;
  treasuryTotal?: number;
  animateDrop?: boolean;
}> = ({ totalSavedApprovedG, treasuryTotal = 400, animateDrop = false }) => {
  const visibleCenterCoins = computeVisibleTreasuryCoins(
    totalSavedApprovedG,
    treasuryTotal,
  );

  return (
    <div
      className={`h-14 flex flex-col justify-end items-center z-10 my-0.5 ${
        animateDrop ? "animate-council-coin-drop" : ""
      }`}
      title={`Saved allocations: ${totalSavedApprovedG} G of 400 G`}
    >
      {visibleCenterCoins === 0 ? (
        <span className="font-mono text-[11px] text-[#B08D4A] italic">
          Vault Deployed
        </span>
      ) : (
        Array.from({ length: visibleCenterCoins }).map((_, idx) => (
          <svg
            key={idx}
            viewBox="0 0 56 11"
            className={`w-13 h-2.5 shrink-0 ${idx === 0 ? "" : "-mt-1.5"}`}
            style={{ zIndex: visibleCenterCoins - idx }}
            aria-hidden="true"
          >
            <ellipse
              cx="28"
              cy="5.5"
              rx="25"
              ry="4.2"
              fill="#D9B45F"
              stroke="#6E4E16"
              strokeWidth="0.9"
            />
            <ellipse cx="28" cy="4.6" rx="20" ry="2.8" fill="#F7E396" />
          </svg>
        ))
      )}
    </div>
  );
};

/**
 * Fixed layout & perspective depth for the 6 folders around the round walnut table:
 * 1. Elara Vance (Back-Left, smaller)
 * 2. Rowan Thorne (Back-Right, smaller)
 * 3. Mira Selwyn (Mid-Right, medium)
 * 4. Cassian Vane (Front-Right, larger)
 * 5. Lyra Pendelton (Front-Left, larger)
 * 6. Dorian Blackwood (Mid-Left, medium)
 */
interface FolderSeatConfig {
  top: string;
  left: string;
  depthScale: number;
  baseTiltDeg: number;
  enterX: string;
  enterY: string;
  tooltipSide:
    | "left-top"
    | "right-top"
    | "left-mid"
    | "right-mid"
    | "left-up"
    | "right-up";
}

const FOLDER_SEATS: FolderSeatConfig[] = [
  // 0: Elara Vance (Back-Left)
  {
    top: "20%",
    left: "28%",
    depthScale: 0.91,
    baseTiltDeg: -4,
    enterX: "-42px",
    enterY: "-28px",
    tooltipSide: "left-top",
  },
  // 1: Rowan Thorne (Back-Right)
  {
    top: "20%",
    left: "72%",
    depthScale: 0.91,
    baseTiltDeg: 4,
    enterX: "42px",
    enterY: "-28px",
    tooltipSide: "right-top",
  },
  // 2: Mira Selwyn (Mid-Right)
  {
    top: "49%",
    left: "82%",
    depthScale: 0.98,
    baseTiltDeg: 3,
    enterX: "48px",
    enterY: "0px",
    tooltipSide: "right-mid",
  },
  // 3: Cassian Vane (Front-Right)
  {
    top: "77%",
    left: "70%",
    depthScale: 1.05,
    baseTiltDeg: -2.5,
    enterX: "38px",
    enterY: "34px",
    tooltipSide: "right-up",
  },
  // 4: Lyra Pendelton (Front-Left)
  {
    top: "77%",
    left: "30%",
    depthScale: 1.05,
    baseTiltDeg: 2.5,
    enterX: "-38px",
    enterY: "34px",
    tooltipSide: "left-up",
  },
  // 5: Dorian Blackwood (Mid-Left)
  {
    top: "49%",
    left: "18%",
    depthScale: 0.98,
    baseTiltDeg: -3,
    enterX: "-48px",
    enterY: "0px",
    tooltipSide: "left-mid",
  },
];

// Session tracking so the 6-folder entrance plays once on first load, and returning animates only the active folder back
let hasPlayedInitialTableEntrance = false;
const LAST_OPENED_BORROWER_KEY = "finquest:r2:last-opened-borrower";

function readLastOpenedBorrower(): string | null {
  return typeof window === "undefined"
    ? null
    : window.sessionStorage.getItem(LAST_OPENED_BORROWER_KEY);
}

export const CouncilTableScreen: React.FC<CouncilTableScreenProps> = ({
  gameState,
  borrowers,
  treasuryTotal,
  onSelectBorrower,
  onOpenTreasury,
}) => {
  const [viewMode, setViewMode] = useState<"table" | "list">("table");
  const [hoveredBorrowerId, setHoveredBorrowerId] = useState<string | null>(
    null,
  );
  const [cursorTilt, setCursorTilt] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const [openingState, setOpeningState] = useState<{
    borrowerId: string;
    crackingSeal: boolean;
  } | null>(null);
  const [isTabHidden, setIsTabHidden] = useState<boolean>(() =>
    typeof document !== "undefined" ? document.hidden : false,
  );

  // Track whether this mount is the initial session entrance or a return from a borrower workspace
  const [playInitialEntrance] = useState<boolean>(
    () => !hasPlayedInitialTableEntrance,
  );
  const [returningBorrowerId, setReturningBorrowerId] = useState<string | null>(
    readLastOpenedBorrower,
  );

  useEffect(() => {
    hasPlayedInitialTableEntrance = true;
    if (readLastOpenedBorrower()) {
      const timer = window.setTimeout(() => {
        window.sessionStorage.removeItem(LAST_OPENED_BORROWER_KEY);
        setReturningBorrowerId(null);
      }, 450);
      return () => window.clearTimeout(timer);
    }
  }, []);

  // Pause all idle animations when browser tab is hidden
  useEffect(() => {
    const handleVisibilityChange = () => {
      setIsTabHidden(document.hidden);
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, []);

  const reviewedCount = borrowers.filter((b) => {
    const bState = gameState.borrowers[b.id];
    return bState?.slipSaved && bState?.savedDecision !== null;
  }).length;

  // Calculate total saved Approved allocations so the central 400 G coin stack visibly shrinks
  const totalSavedApprovedG = borrowers.reduce((sum, b) => {
    const bState = gameState.borrowers[b.id];
    if (bState?.slipSaved && bState.savedDecision?.status === "Approved") {
      return sum + bState.savedDecision.allocation;
    }
    return sum;
  }, 0);

  const handleFolderClick = (borrower: BorrowerScenario) => {
    if (openingState) return;
    const bState = gameState.borrowers[borrower.id];
    const alreadyOpened = Boolean(bState?.dossierOpened);
    window.sessionStorage.setItem(LAST_OPENED_BORROWER_KEY, borrower.id);

    if (gameState.reducedMotion) {
      if (gameState.soundEnabled) playDocumentMove();
      onSelectBorrower(borrower.id);
      return;
    }

    if (!alreadyOpened) {
      // Never opened before: crack wax seal into shards, untie ribbon, scale up (<450ms)
      if (gameState.soundEnabled) playContractSeal();
      setOpeningState({ borrowerId: borrower.id, crackingSeal: true });
      window.setTimeout(() => {
        setOpeningState(null);
        onSelectBorrower(borrower.id);
      }, 410);
    } else {
      // Already opened: skip seal crack and perform crisp scale-up (<300ms)
      if (gameState.soundEnabled) playDocumentMove();
      setOpeningState({ borrowerId: borrower.id, crackingSeal: false });
      window.setTimeout(() => {
        setOpeningState(null);
        onSelectBorrower(borrower.id);
      }, 240);
    }
  };

  const handleFolderMouseMove = (
    e: React.MouseEvent<HTMLButtonElement>,
    borrowerId: string,
  ) => {
    if (gameState.reducedMotion || hoveredBorrowerId !== borrowerId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width - 0.5;
    const relY = (e.clientY - rect.top) / rect.height - 0.5;
    setCursorTilt({ x: relX * 5, y: -relY * 4 });
  };

  /**
   * Returns viewport-clamped positioning classes for each folder's external tooltip
   * so it NEVER overlaps another folder, the central 400 G disc, or the bottom bar (Revision 2).
   */
  const getTooltipPositionClass = (
    side: FolderSeatConfig["tooltipSide"],
  ): string => {
    switch (side) {
      case "left-top":
        return "right-[calc(100%+14px)] top-0";
      case "right-top":
        return "left-[calc(100%+14px)] top-0";
      case "left-mid":
        return "right-[calc(100%+14px)] top-1/2 -translate-y-1/2";
      case "right-mid":
        return "left-[calc(100%+14px)] top-1/2 -translate-y-1/2";
      case "left-up":
        return "right-[calc(100%+14px)] bottom-4";
      case "right-up":
        return "left-[calc(100%+14px)] bottom-4";
    }
  };

  return (
    <div
      className={`h-full min-h-0 w-full overflow-hidden flex flex-col justify-between px-6 py-2.5 relative select-none ${
        isTabHidden ? "council-idle-paused" : ""
      }`}
      style={{
        background:
          "radial-gradient(ellipse 68% 58% at 50% 44%, rgba(227, 168, 87, 0.19) 0%, rgba(76, 51, 36, 0.58) 46%, rgba(30, 20, 17, 0.98) 92%)",
        backgroundColor: "#1E1411",
      }}
    >
      {/* ====================================================================
          ARCHITECTURAL MARBLE COUNCIL HALL BACKDROP (Pure SVG + Static Gradients)
          ==================================================================== */}
      <svg
        viewBox="0 0 1366 712"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full pointer-events-none z-0"
        aria-hidden="true"
      >
        <defs>
          <linearGradient
            id="marblePillarGrad"
            x1="0%"
            y1="0%"
            x2="100%"
            y2="0%"
          >
            <stop offset="0%" stopColor="#2A1D17" />
            <stop offset="30%" stopColor="#5C4738" />
            <stop offset="55%" stopColor="#7A614D" />
            <stop offset="85%" stopColor="#3B2A20" />
            <stop offset="100%" stopColor="#1E1411" />
          </linearGradient>
          <radialGradient id="chandelierCone" cx="50%" cy="6%" r="65%">
            <stop offset="0%" stopColor="#F5D78E" stopOpacity="0.32" />
            <stop offset="45%" stopColor="#E3A857" stopOpacity="0.11" />
            <stop offset="100%" stopColor="#1E1411" stopOpacity="0" />
          </radialGradient>
          <linearGradient
            id="archBrassStroke"
            x1="0%"
            y1="0%"
            x2="0%"
            y2="100%"
          >
            <stop offset="0%" stopColor="#D9B45F" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#8C6D3F" stopOpacity="0.12" />
          </linearGradient>
        </defs>

        {/* Distant Marble Hall Arches & Arched Windows */}
        <g opacity="0.45">
          {/* Left Arched Window */}
          <path
            d="M 110 420 L 110 150 A 85 95 0 0 1 280 150 L 280 420 Z"
            fill="#271B15"
            stroke="url(#archBrassStroke)"
            strokeWidth="2"
          />
          <path
            d="M 135 400 L 135 160 A 60 70 0 0 1 255 160 L 255 400 Z"
            fill="none"
            stroke="#B08D4A"
            strokeWidth="1"
            opacity="0.35"
          />
          <line
            x1="195"
            y1="90"
            x2="195"
            y2="400"
            stroke="#B08D4A"
            strokeWidth="1"
            opacity="0.28"
          />
          <line
            x1="135"
            y1="230"
            x2="255"
            y2="230"
            stroke="#B08D4A"
            strokeWidth="1"
            opacity="0.28"
          />

          {/* Right Arched Window */}
          <path
            d="M 1086 420 L 1086 150 A 85 95 0 0 1 1256 150 L 1256 420 Z"
            fill="#271B15"
            stroke="url(#archBrassStroke)"
            strokeWidth="2"
          />
          <path
            d="M 1111 400 L 1111 160 A 60 70 0 0 1 1231 160 L 1231 400 Z"
            fill="none"
            stroke="#B08D4A"
            strokeWidth="1"
            opacity="0.35"
          />
          <line
            x1="1171"
            y1="90"
            x2="1171"
            y2="400"
            stroke="#B08D4A"
            strokeWidth="1"
            opacity="0.28"
          />
          <line
            x1="1111"
            y1="230"
            x2="1231"
            y2="230"
            stroke="#B08D4A"
            strokeWidth="1"
            opacity="0.28"
          />

          {/* Central Grand Arch & Faint Gringotts Vault Door in the Distance */}
          <path
            d="M 520 320 L 520 120 A 163 115 0 0 1 846 120 L 846 320 Z"
            fill="#231813"
            stroke="url(#archBrassStroke)"
            strokeWidth="2.5"
          />
          {/* Faint Distant Circular Vault Door */}
          <g transform="translate(683, 168)" opacity="0.48">
            <circle
              cx="0"
              cy="0"
              r="68"
              fill="#1C130E"
              stroke="#B08D4A"
              strokeWidth="3"
            />
            <circle
              cx="0"
              cy="0"
              r="56"
              fill="none"
              stroke="#8C6D3F"
              strokeWidth="1.5"
              strokeDasharray="6 4"
            />
            <circle
              cx="0"
              cy="0"
              r="18"
              fill="#2A1D17"
              stroke="#D9B45F"
              strokeWidth="2"
            />
            <line
              x1="-56"
              y1="0"
              x2="-18"
              y2="0"
              stroke="#B08D4A"
              strokeWidth="2"
            />
            <line
              x1="18"
              y1="0"
              x2="56"
              y2="0"
              stroke="#B08D4A"
              strokeWidth="2"
            />
            <line
              x1="0"
              y1="-56"
              x2="0"
              y2="-18"
              stroke="#B08D4A"
              strokeWidth="2"
            />
            <line
              x1="0"
              y1="18"
              x2="0"
              y2="56"
              stroke="#B08D4A"
              strokeWidth="2"
            />
            <line
              x1="-39"
              y1="-39"
              x2="-13"
              y2="-13"
              stroke="#B08D4A"
              strokeWidth="1.5"
            />
            <line
              x1="13"
              y1="13"
              x2="39"
              y2="39"
              stroke="#B08D4A"
              strokeWidth="1.5"
            />
            <line
              x1="39"
              y1="-39"
              x2="13"
              y2="-13"
              stroke="#B08D4A"
              strokeWidth="1.5"
            />
            <line
              x1="-13"
              y1="13"
              x2="-39"
              y2="39"
              stroke="#B08D4A"
              strokeWidth="1.5"
            />
          </g>
        </g>

        {/* Fluted Marble Hall Columns */}
        <g opacity="0.55">
          {/* Left Outer Column */}
          <rect
            x="36"
            y="0"
            width="44"
            height="540"
            fill="url(#marblePillarGrad)"
          />
          <rect
            x="30"
            y="530"
            width="56"
            height="16"
            fill="#4A382B"
            stroke="#8C6D3F"
            strokeWidth="1"
          />
          {/* Left Inner Column */}
          <rect
            x="336"
            y="0"
            width="38"
            height="440"
            fill="url(#marblePillarGrad)"
          />
          <rect
            x="330"
            y="432"
            width="50"
            height="14"
            fill="#4A382B"
            stroke="#8C6D3F"
            strokeWidth="1"
          />
          {/* Right Inner Column */}
          <rect
            x="992"
            y="0"
            width="38"
            height="440"
            fill="url(#marblePillarGrad)"
          />
          <rect
            x="986"
            y="432"
            width="50"
            height="14"
            fill="#4A382B"
            stroke="#8C6D3F"
            strokeWidth="1"
          />
          {/* Right Outer Column */}
          <rect
            x="1286"
            y="0"
            width="44"
            height="540"
            fill="url(#marblePillarGrad)"
          />
          <rect
            x="1280"
            y="530"
            width="56"
            height="16"
            fill="#4A382B"
            stroke="#8C6D3F"
            strokeWidth="1"
          />
        </g>

        {/* Static Radial Cone of Warm Light Falling from the Chandelier */}
        <polygon
          points="560,0 806,0 1290,712 76,712"
          fill="url(#chandelierCone)"
        />

        {/* Hanging Brass Chandelier at Top Center */}
        <g transform="translate(683, 0)">
          <line x1="0" y1="0" x2="0" y2="32" stroke="#B08D4A" strokeWidth="3" />
          <path
            d="M -95 34 Q 0 52 95 34"
            fill="none"
            stroke="#D9B45F"
            strokeWidth="3"
          />
          <path
            d="M -65 24 Q 0 38 65 24"
            fill="none"
            stroke="#B08D4A"
            strokeWidth="1.8"
          />
          <circle cx="0" cy="36" r="7" fill="#D9B45F" />
          {/* Chandelier Candle Lamps */}
          {[-84, -44, 0, 44, 84].map((cx, i) => (
            <g
              key={i}
              transform={`translate(${cx}, ${Math.abs(cx) > 60 ? 31 : 35})`}
            >
              <rect x="-3" y="-8" width="6" height="8" rx="1" fill="#F3EEE2" />
              <path
                d="M 0 -17 C -3 -13 -3 -9 0 -8 C 3 -9 3 -13 0 -17 Z"
                fill="#F5D78E"
              />
            </g>
          ))}
        </g>

        {/* Few Drifting Dust Particles in the Light Cone (Transform & Opacity only) */}
        <g>
          <circle
            cx="545"
            cy="140"
            r="1.8"
            fill="#F5D78E"
            className="council-idle-dust"
          />
          <circle
            cx="790"
            cy="165"
            r="1.5"
            fill="#F3EEE2"
            className="council-idle-dust"
            style={{ animationDelay: "1.4s" }}
          />
          <circle
            cx="630"
            cy="95"
            r="2"
            fill="#F5D78E"
            className="council-idle-dust"
            style={{ animationDelay: "2.8s" }}
          />
          <circle
            cx="735"
            cy="120"
            r="1.4"
            fill="#F3EEE2"
            className="council-idle-dust"
            style={{ animationDelay: "4.1s" }}
          />
        </g>
      </svg>

      {/* ====================================================================
          TOP OVERLAY HUD BAR: "Reviewed: X / 6" Counter + Desk/List View Toggle
          ==================================================================== */}
      <div className="flex items-center justify-between z-30 shrink-0">
        <div className="flex items-center gap-3">
          <div className="px-4 py-1.5 rounded bg-gradient-to-b from-[#3A2A22] to-[#261B15] border border-[#B08D4A] shadow-md flex items-center gap-2.5">
            <span className="w-2 h-2 rounded-full bg-[#D9B45F]" />
            <span className="font-display text-[13px] uppercase tracking-wider text-[#F3EEE2] font-bold">
              Reviewed:{" "}
              <span className="text-[#D9B45F]">{reviewedCount} / 6</span>
            </span>
          </div>
        </div>

        {/* Accessible Desk / List View Toggle */}
        <div className="flex items-center bg-[#231813] p-0.5 rounded border border-[#B08D4A]/70 shadow-md">
          <button
            type="button"
            onClick={() => setViewMode("table")}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-xs text-xs font-display uppercase tracking-wider transition-colors cursor-pointer ${
              viewMode === "table"
                ? "bg-gradient-to-b from-[#E8C97A] to-[#B8923E] text-[#1B1612] font-bold"
                : "text-[#F3EEE2]/80 hover:text-[#F3EEE2]"
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Desk View</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("list")}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-xs text-xs font-display uppercase tracking-wider transition-colors cursor-pointer ${
              viewMode === "list"
                ? "bg-gradient-to-b from-[#E8C97A] to-[#B8923E] text-[#1B1612] font-bold"
                : "text-[#F3EEE2]/80 hover:text-[#F3EEE2]"
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>List View</span>
          </button>
        </div>
      </div>

      {/* ====================================================================
          MAIN STAGE: Perspective Round Walnut Table OR Accessible List View
          ==================================================================== */}
      {viewMode === "table" ? (
        <div className="relative flex-1 min-h-0 w-full max-w-[1160px] mx-auto my-0.5 flex items-center justify-center z-10">
          {/* Large Round Walnut Council Table Seen Slightly from Above in Perspective */}
          <div
            className="relative w-[94%] h-[95%] max-h-[565px] rounded-[50%] flex items-center justify-center
             [--folder-fit:0.74] min-[1400px]:[--folder-fit:0.85]
             [@media(min-height:820px)]:[--folder-fit:1]"
            style={{
              background:
                "radial-gradient(ellipse 64% 60% at 50% 46%, #563D2D 0%, #3D2B20 52%, #291C15 84%, #1F1510 100%)",
              boxShadow:
                "0 26px 55px rgba(14, 9, 6, 0.88), 0 10px 0 #231711, inset 0 2px 18px rgba(227, 168, 87, 0.22), inset 0 -18px 36px rgba(18, 12, 9, 0.85)",
              border: "5px solid #6E5239",
            }}
          >
            {/* Outer Brass Inlay Ring Around the Edge of the Walnut Table */}
            <div className="w-[93%] h-[91%] rounded-[50%] border-2 border-[#C8A55F]/55 pointer-events-none absolute shadow-[inset_0_0_20px_rgba(200,165,95,0.12)]" />
            <div className="w-[89%] h-[87%] rounded-[50%] border border-dashed border-[#B08D4A]/35 pointer-events-none absolute" />
            <div className="w-[46%] h-[46%] rounded-[50%] border border-[#B08D4A]/30 pointer-events-none absolute" />

            {/* ==============================================================
                DECORATIVE TABLE PROPS (Non-Interactive, pointer-events-none)
                ============================================================== */}
            {/* Prop 1: Lit Candle in Brass Holder (Top-Center-Left of Table) */}
            <div
              className="absolute top-[9%] left-[44%] -translate-x-1/2 pointer-events-none z-10"
              aria-hidden="true"
            >
              <svg viewBox="0 0 54 68" className="w-12 h-14 overflow-visible">
                {/* Soft static radial candle glow */}
                <circle cx="27" cy="18" r="24" fill="#E3A857" opacity="0.22" />
                {/* Brass Saucer Base */}
                <ellipse
                  cx="27"
                  cy="58"
                  rx="18"
                  ry="6"
                  fill="#8E6E34"
                  stroke="#1E1411"
                  strokeWidth="1"
                />
                <ellipse cx="27" cy="56" rx="13" ry="4" fill="#C8A55F" />
                {/* Cream Wax Pillar */}
                <rect
                  x="21"
                  y="26"
                  width="12"
                  height="30"
                  rx="2"
                  fill="#F3EEE2"
                  stroke="#C9BA9B"
                  strokeWidth="0.8"
                />
                <path
                  d="M 21 28 Q 24 34 26 29 Q 29 36 33 28"
                  fill="none"
                  stroke="#DFCFAF"
                  strokeWidth="1.2"
                />
                {/* Wick */}
                <line
                  x1="27"
                  y1="22"
                  x2="27"
                  y2="26"
                  stroke="#1E1411"
                  strokeWidth="1.2"
                />
                {/* Flickering Flame */}
                <g className="council-idle-flame">
                  <path
                    d="M 27 7 C 21 14 22 21 27 23 C 32 21 33 14 27 7 Z"
                    fill="#E3A857"
                  />
                  <path
                    d="M 27 11 C 24 15 24 20 27 22 C 30 20 30 15 27 11 Z"
                    fill="#FFF3C4"
                  />
                </g>
              </svg>
            </div>

            {/* Prop 2: Open Ledger on the Table (Top-Center-Right) */}
            <div
              className="absolute top-[11%] left-[57%] -translate-x-1/2 rotate-[8deg] pointer-events-none z-10"
              aria-hidden="true"
            >
              <svg viewBox="0 0 88 58" className="w-20 h-13">
                {/* Leather Binding */}
                <rect
                  x="4"
                  y="6"
                  width="80"
                  height="46"
                  rx="3"
                  fill="#4A2C21"
                  stroke="#1E1411"
                  strokeWidth="1.2"
                />
                {/* Left & Right Parchment Pages */}
                <path
                  d="M 8 9 Q 26 7 44 10 L 44 49 Q 26 46 8 48 Z"
                  fill="#EADFC4"
                  stroke="#B08D4A"
                  strokeWidth="0.7"
                />
                <path
                  d="M 44 10 Q 62 7 80 9 L 80 48 Q 62 46 44 49 Z"
                  fill="#F3EEE2"
                  stroke="#B08D4A"
                  strokeWidth="0.7"
                />
                {/* Ruled Ledger Lines */}
                <line
                  x1="13"
                  y1="17"
                  x2="39"
                  y2="17"
                  stroke="#7A5824"
                  strokeWidth="0.9"
                  opacity="0.65"
                />
                <line
                  x1="13"
                  y1="23"
                  x2="39"
                  y2="23"
                  stroke="#7A5824"
                  strokeWidth="0.9"
                  opacity="0.65"
                />
                <line
                  x1="13"
                  y1="29"
                  x2="35"
                  y2="29"
                  stroke="#7A5824"
                  strokeWidth="0.9"
                  opacity="0.65"
                />
                <line
                  x1="49"
                  y1="17"
                  x2="75"
                  y2="17"
                  stroke="#7A5824"
                  strokeWidth="0.9"
                  opacity="0.65"
                />
                <line
                  x1="49"
                  y1="23"
                  x2="75"
                  y2="23"
                  stroke="#7A5824"
                  strokeWidth="0.9"
                  opacity="0.65"
                />
                <line
                  x1="49"
                  y1="29"
                  x2="70"
                  y2="29"
                  stroke="#7A5824"
                  strokeWidth="0.9"
                  opacity="0.65"
                />
                {/* Brass Bookmark Ribbon */}
                <path d="M 44 49 L 41 56 L 44 54 L 47 56 Z" fill="#B08D4A" />
              </svg>
            </div>

            {/* Prop 3: Ink Pot with Feather Quill (Bottom-Center-Right) */}
            <div
              className="absolute bottom-[10%] left-[56%] -translate-x-1/2 pointer-events-none z-10"
              aria-hidden="true"
            >
              <svg viewBox="0 0 74 64" className="w-16 h-14 overflow-visible">
                {/* Brass & Dark Glass Inkwell */}
                <ellipse
                  cx="26"
                  cy="52"
                  rx="15"
                  ry="5.5"
                  fill="#8E6E34"
                  stroke="#1E1411"
                  strokeWidth="1"
                />
                <path
                  d="M 15 38 L 37 38 L 39 50 L 13 50 Z"
                  fill="#26201B"
                  stroke="#C8A55F"
                  strokeWidth="1.2"
                />
                <ellipse
                  cx="26"
                  cy="38"
                  rx="9"
                  ry="3"
                  fill="#B08D4A"
                  stroke="#1E1411"
                  strokeWidth="1"
                />
                <ellipse cx="26" cy="38" rx="5.5" ry="1.8" fill="#1B1612" />
                {/* Feather Quill Resting in Inkwell */}
                <path
                  d="M 26 38 L 58 6"
                  stroke="#F3EEE2"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <path
                  d="M 33 31 C 40 16 52 8 64 4 C 59 17 48 27 36 33 Z"
                  fill="#EADFC4"
                  stroke="#B08D4A"
                  strokeWidth="0.8"
                />
              </svg>
            </div>

            {/* Prop 4: Small Stack of Loose Gold Coins (Bottom-Center-Left) */}
            <div
              className="absolute bottom-[12%] left-[43%] -translate-x-1/2 pointer-events-none z-10"
              aria-hidden="true"
            >
              <svg viewBox="0 0 58 36" className="w-14 h-9">
                {[0, 1, 2, 3].map((i) => (
                  <g
                    key={i}
                    transform={`translate(${i % 2 === 0 ? 10 : 12}, ${22 - i * 4.5})`}
                  >
                    <ellipse
                      cx="14"
                      cy="6"
                      rx="12"
                      ry="4.2"
                      fill="#D9B45F"
                      stroke="#6E4E16"
                      strokeWidth="0.9"
                    />
                    <ellipse cx="14" cy="5" rx="9" ry="2.8" fill="#F5DC84" />
                  </g>
                ))}
                <ellipse
                  cx="42"
                  cy="25"
                  rx="11"
                  ry="3.8"
                  fill="#C8A55F"
                  stroke="#6E4E16"
                  strokeWidth="0.9"
                />
              </svg>
            </div>

            {/* ==============================================================
                CENTRAL BRASS TREASURY DISC LABELLED "400 G" + SHRINKING COIN STACK
                ============================================================== */}
            <div className="relative z-10 w-36 h-36 [@media(min-height:820px)]:w-44 [@media(min-height:820px)]:h-44 rounded-full bg-gradient-to-b from-[#E5C883] via-[#B08D4A] to-[#6E501D] p-2 shadow-[0_14px_34px_rgba(14,9,6,0.85)] flex items-center justify-center">
              <div className="w-full h-full rounded-full bg-gradient-to-b from-[#2E2019] to-[#1D1410] border-2 border-[#D9B45F] flex flex-col items-center justify-between py-3 px-2 relative overflow-hidden">
                {/* Slowly Rotating Inner Engraved Brass Ring */}
                <svg
                  viewBox="0 0 140 140"
                  className="absolute inset-1.5 w-[calc(100%-12px)] h-[calc(100%-12px)] pointer-events-none council-idle-ring"
                  aria-hidden="true"
                >
                  <circle
                    cx="70"
                    cy="70"
                    r="62"
                    fill="none"
                    stroke="#D9B45F"
                    strokeWidth="1.5"
                    strokeDasharray="8 6 2 6"
                    opacity="0.55"
                  />
                  <circle
                    cx="70"
                    cy="70"
                    r="54"
                    fill="none"
                    stroke="#B08D4A"
                    strokeWidth="1"
                    strokeDasharray="3 7"
                    opacity="0.4"
                  />
                </svg>

                <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#EADFC4]/85 z-10">
                  Chamber Treasury
                </span>

                {/* Dynamic Shrinking Gold Coin Stack in the Center (shared with Treasury) */}
                <TreasuryShrinkingCoinStack
                  totalSavedApprovedG={totalSavedApprovedG}
                  treasuryTotal={treasuryTotal}
                  animateDrop={playInitialEntrance}
                />

                {/* Engraved "400 G" Label */}
                <div className="z-10 px-3 py-0.5 rounded bg-gradient-to-b from-[#D9B45F] to-[#9E782F] border border-[#F3EEE2]/60 shadow">
                  <span className="font-mono text-lg font-bold text-[#1B1612] tracking-wider leading-none">
                    {treasuryTotal} G
                  </span>
                </div>
              </div>
            </div>

            {/* ==============================================================
                SIX LARGE PORTRAIT PARCHMENT FOLDERS + FRONT BRASS NAMEPLATES
                ============================================================== */}
            {borrowers.map((borrower, idx) => {
              const seat = FOLDER_SEATS[idx];
              const wax =
                NEUTRAL_WAX_PALETTE[borrower.id] ?? NEUTRAL_WAX_PALETTE.elara;
              const bState = gameState.borrowers[borrower.id];
              const isOpened = Boolean(bState?.dossierOpened);
              const isSaved = Boolean(
                bState?.slipSaved && bState?.savedDecision !== null,
              );
              const savedChoice = bState?.savedDecision?.status;

              const isHovered = hoveredBorrowerId === borrower.id;
              const anotherHovered = hoveredBorrowerId !== null && !isHovered;
              const isOpeningThis = openingState?.borrowerId === borrower.id;
              const isCrackingSeal =
                isOpeningThis && openingState?.crackingSeal;
              const isReturningThis = returningBorrowerId === borrower.id;
              const isHighlighted =
                gameState.highlightedCouncilBorrowerId === borrower.id;

              // Compose perspective depth + hover/click transform
              const activeScale = isOpeningThis
                ? seat.depthScale * 1.16
                : isHovered
                  ? seat.depthScale * 1.06
                  : seat.depthScale;

              const activeRotate = isHovered
                ? seat.baseTiltDeg * 0.35 + cursorTilt.x
                : seat.baseTiltDeg;

              const liftY = isOpeningThis ? -12 : isHovered ? -8 : 0;

              return (
                <div
                  key={borrower.id}
                  style={
                    {
                      top: seat.top,
                      left: seat.left,
                      transform: `translate(-50%, -50%) translateY(${liftY}px) scale(calc(${activeScale} * var(--folder-fit, 1))) rotate(${activeRotate}deg)`,
                      "--enter-x": seat.enterX,
                      "--enter-y": seat.enterY,
                    } as React.CSSProperties
                  }
                  className={`absolute transition-all duration-200 ${
                    isHovered || isOpeningThis ? "z-30" : "z-20"
                  } ${anotherHovered ? "opacity-75" : "opacity-100"}`}
                >
                  {/* Inner wrapper for Staggered Entrance OR Return-to-Table Slide-Back */}
                  <div
                    className={
                      playInitialEntrance
                        ? "animate-council-folder-enter"
                        : isReturningThis
                          ? "animate-council-folder-return"
                          : ""
                    }
                    style={
                      playInitialEntrance
                        ? { animationDelay: `${idx * 120}ms` }
                        : undefined
                    }
                  >
                    <button
                      type="button"
                      onClick={() => handleFolderClick(borrower)}
                      onMouseEnter={() => {
                        setHoveredBorrowerId(borrower.id);
                        setCursorTilt({ x: 0, y: 0 });
                      }}
                      onMouseMove={(e) => handleFolderMouseMove(e, borrower.id)}
                      onMouseLeave={() => {
                        setHoveredBorrowerId(null);
                        setCursorTilt({ x: 0, y: 0 });
                      }}
                      onFocus={() => setHoveredBorrowerId(borrower.id)}
                      onBlur={() => setHoveredBorrowerId(null)}
                      aria-label={`${borrower.fullName}, requested ${borrower.declaredPetition.requestedLoan} Galleons`}
                      className="group flex flex-col items-center focus:outline-none cursor-pointer"
                    >
                      {/* ======================================================
                          PORTRAIT PARCHMENT FOLDER COVER
                          (Holds ONLY ribbon, wax seal, opened dot, saved tick, and APPROVED/REJECTED stamp)
                          ====================================================== */}
                      <div
                        className={`w-[138px] h-[156px] rounded-md relative flex flex-col items-center justify-center transition-shadow duration-200 ${
                          isHighlighted
                            ? "ring-4 ring-[#D9B45F] shadow-[0_18px_38px_rgba(217,180,95,0.45)]"
                            : isHovered
                              ? "shadow-[0_22px_40px_rgba(10,6,4,0.92)]"
                              : "shadow-[0_12px_24px_rgba(10,6,4,0.75)]"
                        }`}
                        style={{
                          background:
                            "linear-gradient(160deg, #F1E6CC 0%, #E5D4B0 55%, #D3BE93 100%)",
                          border: "2px solid #8C6D3F",
                        }}
                      >
                        {/* Top Folder Tab Edge */}
                        <div className="absolute -top-2.5 left-3 px-2 py-0.5 rounded-t bg-[#E5D4B0] border-t border-x border-[#8C6D3F] text-[10px] font-mono uppercase tracking-wider text-[#4A3528] flex items-center gap-1.5">
                          <span>0{idx + 1}</span>
                          {/* Dot = Opened marker */}
                          {isOpened && (
                            <span
                              className="w-2 h-2 rounded-full bg-[#5C4028] inline-block"
                              title="Folder opened"
                            />
                          )}
                          {/* Seal Tick = Decision Slip saved marker */}
                          {isSaved && (
                            <span
                              className="w-3.5 h-3.5 rounded-full bg-[#2A1D17] text-[#D9B45F] inline-flex items-center justify-center"
                              title="Decision Slip saved"
                            >
                              <Check className="w-2.5 h-2.5" />
                            </span>
                          )}
                        </div>

                        {/* Stitched Spine Line on Left Edge of Portrait Folder */}
                        <div className="absolute inset-y-2 left-2.5 w-px border-l border-dashed border-[#8C6D3F]/65 pointer-events-none" />

                        {/* Pointed Parchment Flap Seam */}
                        <svg
                          viewBox="0 0 138 66"
                          className="absolute top-0 inset-x-0 w-full h-16 pointer-events-none"
                          aria-hidden="true"
                        >
                          <path
                            d="M 2 2 L 69 54 L 136 2"
                            fill="none"
                            stroke="#8C6D3F"
                            strokeWidth="1.2"
                            opacity="0.65"
                          />
                        </svg>

                        {/* Leather-Like Ribbon Tie (Loosens on Hover, Unties on Click) */}
                        <div
                          className={`absolute inset-x-0 top-1/2 -translate-y-1/2 h-2.5 bg-gradient-to-b from-[#4A2C21] to-[#2E1A13] border-y border-[#1E1411]/60 transition-transform duration-200 ${
                            isOpeningThis
                              ? "scale-x-75 opacity-30"
                              : isHovered
                                ? "scale-y-110"
                                : ""
                          }`}
                        />
                        <div
                          className={`absolute inset-y-0 left-1/2 -translate-x-1/2 w-2.5 bg-gradient-to-r from-[#4A2C21] to-[#2E1A13] border-x border-[#1E1411]/60 transition-transform duration-200 ${
                            isOpeningThis
                              ? "scale-y-75 opacity-30"
                              : isHovered
                                ? "rotate-2"
                                : ""
                          }`}
                        />

                        {/* Loose Leather Ribbon Tails (Shift outward when ribbon loosens on hover) */}
                        <svg
                          viewBox="0 0 60 40"
                          className={`w-12 h-8 absolute top-[54%] pointer-events-none transition-transform duration-200 ${
                            isOpeningThis
                              ? "translate-y-3 rotate-12 opacity-0"
                              : isHovered
                                ? "translate-y-1 rotate-6"
                                : ""
                          }`}
                          aria-hidden="true"
                        >
                          <path
                            d="M 26 4 Q 18 18 12 34"
                            fill="none"
                            stroke="#3B2219"
                            strokeWidth="3"
                            strokeLinecap="round"
                          />
                          <path
                            d="M 34 4 Q 42 18 48 32"
                            fill="none"
                            stroke="#3B2219"
                            strokeWidth="3"
                            strokeLinecap="round"
                          />
                        </svg>

                        {/* Embossed Neutral Wax Seal Blob + Unique Emblem (or Cracking Shards on 1st Click) */}
                        <div className="relative z-10 flex items-center justify-center">
                          {isCrackingSeal ? (
                            /* Cracking Wax Shards Animation */
                            <div className="relative w-12 h-12 flex items-center justify-center">
                              <span
                                className="w-5 h-5 rounded-tl-full absolute top-1 left-1 animate-shard-tl"
                                style={{ backgroundColor: wax.waxFill }}
                              />
                              <span
                                className="w-5 h-5 rounded-tr-full absolute top-1 right-1 animate-shard-tr"
                                style={{ backgroundColor: wax.waxFill }}
                              />
                              <span
                                className="w-5 h-5 rounded-bl-full absolute bottom-1 left-1 animate-shard-bl"
                                style={{ backgroundColor: wax.waxFill }}
                              />
                              <span
                                className="w-5 h-5 rounded-br-full absolute bottom-1 right-1 animate-shard-br"
                                style={{ backgroundColor: wax.waxFill }}
                              />
                            </div>
                          ) : (
                            <div className="relative w-12 h-12 flex items-center justify-center">
                              {/* Organic Wax Blob SVG */}
                              <svg
                                viewBox="0 0 56 56"
                                className="absolute inset-0 w-full h-full drop-shadow-md"
                                aria-hidden="true"
                              >
                                <path
                                  d="M 28 3 C 36 2 45 7 50 15 C 55 23 53 34 48 42 C 43 50 34 54 25 53 C 15 52 7 46 4 37 C 1 28 4 17 11 10 C 17 4 21 4 28 3 Z"
                                  fill={wax.waxFill}
                                  stroke={wax.waxRim}
                                  strokeWidth="2"
                                />
                                <circle
                                  cx="28"
                                  cy="28"
                                  r="17"
                                  fill="none"
                                  stroke={wax.emblemStroke}
                                  strokeWidth="1.1"
                                  opacity="0.55"
                                />
                              </svg>
                              <div className="relative z-10">
                                <SealMotifIcon
                                  motif={borrower.sealMotif}
                                  strokeColor={wax.emblemStroke}
                                />
                              </div>
                            </div>
                          )}
                        </div>

                        {/* APPROVED (Verdigris) or REJECTED (Oxblood) Stamp on Folder Cover when Saved */}
                        {isSaved && savedChoice && (
                          <div
                            className={`absolute bottom-2.5 inset-x-2 py-0.5 px-1.5 rounded-xs text-center font-mono text-[11px] font-bold uppercase tracking-widest shadow-sm z-20 ${
                              savedChoice === "Approved"
                                ? "bg-[#EADFC4]/95 text-[#2F5D50] border-2 border-[#2F5D50]"
                                : "bg-[#EADFC4]/95 text-[#6B2327] border-2 border-[#6B2327]"
                            } ${
                              isReturningThis
                                ? "animate-council-stamp-thud"
                                : "rotate-[-5deg]"
                            }`}
                          >
                            {savedChoice === "Approved"
                              ? "APPROVED"
                              : "REJECTED"}
                          </div>
                        )}
                      </div>

                      {/* ======================================================
                          FRONT BRASS NAMEPLATE (>= 14px Borrower Name & Amount ONLY)
                          ====================================================== */}
                      <div
                        className="-mt-2 z-20 px-3.5 py-1.5 rounded min-w-[172px] text-center shadow-[0_6px_14px_rgba(0,0,0,0.75)] transition-colors"
                        style={{
                          background:
                            "linear-gradient(180deg, #E6CA82 0%, #C6A052 55%, #9B7631 100%)",
                          border: "1.5px solid #F3EEE2",
                        }}
                      >
                        <div className="font-display text-[14.5px] font-bold text-[#1B1612] leading-tight whitespace-nowrap">
                          {borrower.fullName}
                        </div>
                        <div className="font-mono text-[14px] font-bold text-[#2A1D17] leading-tight mt-0.5">
                          {borrower.declaredPetition.requestedLoan} G
                        </div>
                      </div>
                    </button>

                    {/* ========================================================
                        CLAMPED EXTERNAL TOOLTIP (Never Overlaps Folders, Center Disc, or Bottom Bar)
                        ======================================================== */}
                    {isHovered && (
                      <div
                        className={`absolute ${getTooltipPositionClass(
                          seat.tooltipSide,
                        )} w-64 rounded-md bg-[#231813] border-2 border-[#D9B45F] p-3 text-left text-[#F3EEE2] shadow-[0_16px_36px_rgba(0,0,0,0.9)] pointer-events-none z-40`}
                      >
                        <div className="flex items-center justify-between font-mono text-[12px] text-[#D9B45F] pb-1.5 border-b border-[#B08D4A]/40">
                          <span className="font-bold">
                            {borrower.applicationRef}
                          </span>
                          <span>{borrower.vaultRef}</span>
                        </div>
                        <p className="text-[13px] text-[#EADFC4] mt-1.5 leading-snug font-serif">
                          {borrower.oneLinePurpose}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* ====================================================================
           ACCESSIBLE LIST VIEW ALTERNATIVE
           ==================================================================== */
        <div className="flex-1 w-full max-w-5xl mx-auto my-2 overflow-y-auto z-20">
          <div className="rounded-md bg-[#2A1D17] border border-[#B08D4A]/70 shadow-2xl overflow-hidden">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#1E1411] text-[#D9B45F] font-display text-xs uppercase tracking-wider border-b border-[#B08D4A]/45">
                  <th className="py-3 px-4">Borrower</th>
                  <th className="py-3 px-4">Application Ref</th>
                  <th className="py-3 px-4">Vault Ref</th>
                  <th className="py-3 px-4">Declared Purpose</th>
                  <th className="py-3 px-4 text-right">Requested</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#B08D4A]/25 text-[#F3EEE2]">
                {borrowers.map((borrower) => {
                  const bState = gameState.borrowers[borrower.id];
                  const status = getBorrowerReviewStatus(bState);
                  return (
                    <tr
                      key={borrower.id}
                      className="hover:bg-[#3A2A22]/75 transition-colors"
                    >
                      <td className="py-3 px-4 font-display font-bold text-[15px]">
                        <div className="flex items-center gap-2">
                          <span>{borrower.fullName}</span>
                          {bState?.dossierOpened && (
                            <span
                              className="w-2 h-2 rounded-full bg-[#D9B45F]"
                              title="Folder opened"
                            />
                          )}
                          {bState?.slipSaved && (
                            <Check
                              className="w-4 h-4 text-[#D9B45F]"
                              aria-label="Decision Slip saved"
                            />
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-[#EADFC4]">
                        {borrower.applicationRef}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-[#EADFC4]">
                        {borrower.vaultRef}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#EADFC4] max-w-xs truncate">
                        {borrower.oneLinePurpose}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-[15px] font-bold text-[#D9B45F]">
                        {borrower.declaredPetition.requestedLoan} G
                      </td>
                      <td className="py-3 px-4 text-center font-mono text-xs">
                        <span
                          className={`px-2.5 py-0.5 rounded font-bold uppercase ${
                            status === "Approved"
                              ? "bg-[#2F5D50] text-[#F3EEE2]"
                              : status === "Rejected"
                                ? "bg-[#6B2327] text-[#F3EEE2]"
                                : status === "In progress"
                                  ? "bg-[#3A2A22] text-[#D9B45F] border border-[#B08D4A]"
                                  : "bg-[#1E1411] text-[#EADFC4]/70 border border-[#B08D4A]/35"
                          }`}
                        >
                          {status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleFolderClick(borrower)}
                          className="btn-gold-primary px-3.5 py-1.5 rounded font-display uppercase tracking-wider font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <span>Open Dossier</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ====================================================================
          BOTTOM OVERLAY BAR: Open Treasury Button in the Bottom-Right Corner
          ==================================================================== */}
      <div className="flex items-center justify-between z-30 shrink-0 pt-0.5">
        <div className="text-xs text-[#EADFC4]/80 font-serif italic">
          Select any borrower folder on the Council Table to inspect their
          dossier, map, and decision slip.
        </div>

        <button
          type="button"
          onClick={() => {
            if (gameState.soundEnabled) playDocumentMove();
            onOpenTreasury();
          }}
          className="btn-gold-primary px-5 py-2 rounded font-display text-xs uppercase tracking-[0.15em] font-bold flex items-center gap-2 shadow-xl cursor-pointer"
        >
          <Landmark className="w-4 h-4" />
          <span>Open Treasury</span>
        </button>
      </div>
    </div>
  );
};
