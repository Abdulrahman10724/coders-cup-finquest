"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  FileText,
  Layers,
  LayoutDashboard,
  CheckSquare,
  Trophy,
  ChevronDown,
  Terminal,
  Database,
  FileCode,
  HelpCircle,
  FileCheck,
  ShieldAlert
} from "lucide-react";
import { RuneLogo } from "@/components/brand/RuneLogo";
import { useState } from "react";

interface SidebarProps {
  activeSubitem?: string;
  onSubitemClick?: (subitem: string) => void;
}

export function Sidebar({ activeSubitem = "code", onSubitemClick }: SidebarProps) {
  const pathname = usePathname();
  const [roundsOpen, setRoundsOpen] = useState(true);

  const isHome = pathname === "/";
  const isBriefing = pathname === "/briefing" || pathname === "/round-1/briefing";
  const isRound1 = pathname === "/round-1";
  const isRound2 = pathname === "/round-2";
  const isRound3 = pathname === "/round-3";
  const isDashboard = pathname === "/dashboard";
  const isSubmissions = pathname === "/submissions";
  const isLeaderboard = pathname === "/leaderboard";

  return (
    <aside className="w-64 min-h-screen bg-[#0a0d12] border-r border-[#c9a24a]/20 flex flex-col justify-between shrink-0 select-none">
      <div>
        {/* Brand Header */}
        <div className="h-16 px-6 flex items-center gap-3 border-b border-[#c9a24a]/15">
          <RuneLogo size={24} />
          <span className="font-cinzel text-lg tracking-[0.2em] font-semibold text-[#ebcf86]">
            FINQUEST
          </span>
        </div>

        {/* Main Navigation */}
        <nav className="p-4 space-y-1 text-sm font-spectral">
          {/* Home */}
          <Link
            href="/"
            className={`flex items-center gap-3 px-3.5 py-2.5 rounded transition ${
              isHome
                ? "bg-[#18202b] text-[#ebcf86] border border-[#c9a24a]/40 font-medium"
                : "text-[#a99f88] hover:text-[#f0ede6] hover:bg-[#131820]"
            }`}
          >
            <Home size={17} className={isHome ? "text-[#c9a24a]" : "text-[#7b8794]"} />
            <span>Home</span>
          </Link>

          {/* Briefing */}
          <Link
            href="/briefing"
            className={`flex items-center gap-3 px-3.5 py-2.5 rounded transition ${
              isBriefing
                ? "bg-[#18202b] text-[#ebcf86] border border-[#c9a24a]/40 font-medium"
                : "text-[#a99f88] hover:text-[#f0ede6] hover:bg-[#131820]"
            }`}
          >
            <FileText size={17} className={isBriefing ? "text-[#c9a24a]" : "text-[#7b8794]"} />
            <span>Briefing</span>
          </Link>

          {/* Rounds dropdown */}
          <div>
            <button
              onClick={() => setRoundsOpen(!roundsOpen)}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded transition ${
                isRound1 || isRound2 || isRound3
                  ? "bg-[#18202b] text-[#ebcf86] border border-[#c9a24a]/40 font-medium"
                  : "text-[#a99f88] hover:text-[#f0ede6] hover:bg-[#131820]"
              }`}
            >
              <div className="flex items-center gap-3">
                <Layers size={17} className={isRound1 || isRound2 || isRound3 ? "text-[#c9a24a]" : "text-[#7b8794]"} />
                <span>Rounds</span>
              </div>
              <ChevronDown
                size={15}
                className={`transition-transform duration-200 ${roundsOpen ? "rotate-180" : ""}`}
              />
            </button>

            {/* Sub-menu */}
            {roundsOpen && (
              <div className="ml-5 pl-3 mt-1.5 space-y-1 border-l border-[#c9a24a]/20">
                {isRound1 ? (
                  <>
                    <button
                      onClick={() => onSubitemClick?.("problem")}
                      className={`w-full text-left flex items-center gap-2.5 px-2.5 py-1.5 rounded text-xs transition ${
                        activeSubitem === "problem"
                          ? "bg-[#1c2430] text-[#ebcf86] font-medium"
                          : "text-[#a99f88] hover:text-[#f0ede6]"
                      }`}
                    >
                      <HelpCircle size={14} className="text-[#c9a24a]" />
                      <span>Problem Statement</span>
                    </button>
                    <button
                      onClick={() => onSubitemClick?.("datasets")}
                      className={`w-full text-left flex items-center gap-2.5 px-2.5 py-1.5 rounded text-xs transition ${
                        activeSubitem === "datasets"
                          ? "bg-[#1c2430] text-[#ebcf86] font-medium"
                          : "text-[#a99f88] hover:text-[#f0ede6]"
                      }`}
                    >
                      <Database size={14} className="text-[#c9a24a]" />
                      <span>Datasets</span>
                    </button>
                    <button
                      onClick={() => onSubitemClick?.("code")}
                      className={`w-full text-left flex items-center gap-2.5 px-2.5 py-1.5 rounded text-xs transition ${
                        activeSubitem === "code"
                          ? "bg-[#1c2430] text-[#ebcf86] font-medium"
                          : "text-[#a99f88] hover:text-[#f0ede6]"
                      }`}
                    >
                      <FileCode size={14} className="text-[#c9a24a]" />
                      <span>Code Editor</span>
                    </button>
                    <button
                      onClick={() => onSubitemClick?.("results")}
                      className={`w-full text-left flex items-center gap-2.5 px-2.5 py-1.5 rounded text-xs transition ${
                        activeSubitem === "results"
                          ? "bg-[#1c2430] text-[#ebcf86] font-medium"
                          : "text-[#a99f88] hover:text-[#f0ede6]"
                      }`}
                    >
                      <FileCheck size={14} className="text-[#c9a24a]" />
                      <span>Results</span>
                    </button>
                    <button
                      onClick={() => onSubitemClick?.("questions")}
                      className={`w-full text-left flex items-center gap-2.5 px-2.5 py-1.5 rounded text-xs transition ${
                        activeSubitem === "questions"
                          ? "bg-[#1c2430] text-[#ebcf86] font-medium"
                          : "text-[#a99f88] hover:text-[#f0ede6]"
                      }`}
                    >
                      <Terminal size={14} className="text-[#c9a24a]" />
                      <span>Question List</span>
                    </button>
                  </>
                ) : (
                  <>
                    <Link
                      href="/round-1"
                      className={`block px-2.5 py-1.5 rounded text-xs transition ${
                        isRound1 ? "text-[#ebcf86] font-medium" : "text-[#a99f88] hover:text-[#f0ede6]"
                      }`}
                    >
                      Round 1: The Cursed Ledger
                    </Link>
                    <Link
                      href="/round-2"
                      className={`block px-2.5 py-1.5 rounded text-xs transition ${
                        isRound2 ? "text-[#ebcf86] font-medium" : "text-[#a99f88] hover:text-[#f0ede6]"
                      }`}
                    >
                      Round 2: The Goblin&apos;s Gambit
                    </Link>
                    <Link
                      href="/round-3"
                      className={`block px-2.5 py-1.5 rounded text-xs transition ${
                        isRound3 ? "text-[#ebcf86] font-medium" : "text-[#a99f88] hover:text-[#f0ede6]"
                      }`}
                    >
                      Round 3: The Siege of Gringotts
                    </Link>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Bank Dashboard */}
          <Link
            href="/dashboard"
            className={`flex items-center gap-3 px-3.5 py-2.5 rounded transition ${
              isDashboard
                ? "bg-[#18202b] text-[#ebcf86] border border-[#c9a24a]/40 font-medium"
                : "text-[#a99f88] hover:text-[#f0ede6] hover:bg-[#131820]"
            }`}
          >
            <LayoutDashboard size={17} className={isDashboard ? "text-[#c9a24a]" : "text-[#7b8794]"} />
            <span>Bank Dashboard</span>
          </Link>

          {/* Submissions */}
          <Link
            href="/submissions"
            className={`flex items-center gap-3 px-3.5 py-2.5 rounded transition ${
              isSubmissions
                ? "bg-[#18202b] text-[#ebcf86] border border-[#c9a24a]/40 font-medium"
                : "text-[#a99f88] hover:text-[#f0ede6] hover:bg-[#131820]"
            }`}
          >
            <CheckSquare size={17} className={isSubmissions ? "text-[#c9a24a]" : "text-[#7b8794]"} />
            <span>Submissions</span>
          </Link>

          {/* Leaderboard */}
          <Link
            href="/leaderboard"
            className={`flex items-center gap-3 px-3.5 py-2.5 rounded transition ${
              isLeaderboard
                ? "bg-[#18202b] text-[#ebcf86] border border-[#c9a24a]/40 font-medium"
                : "text-[#a99f88] hover:text-[#f0ede6] hover:bg-[#131820]"
            }`}
          >
            <Trophy size={17} className={isLeaderboard ? "text-[#c9a24a]" : "text-[#7b8794]"} />
            <span>Leaderboard</span>
          </Link>
        </nav>
      </div>

      {/* Footer Profile */}
      <div className="p-4 border-t border-[#c9a24a]/15 bg-[#0e131a]/60">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-[#18202b] border border-[#c9a24a]/40 flex items-center justify-center text-[#c9a24a] font-cinzel text-xs font-bold">
            GK
          </div>
          <div className="overflow-hidden">
            <p className="text-xs font-medium text-[#f0ede6] truncate">The Golden Keys</p>
            <p className="text-[11px] text-[#c9a24a] flex items-center gap-1">
              <ShieldAlert size={11} /> Investigator Tier I
            </p>
          </div>
        </div>
      </div>
    </aside>
  );
}
