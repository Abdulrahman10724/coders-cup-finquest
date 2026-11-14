import React from 'react';
import { Shield, Coins, FolderOpen, Clock, ArrowRight } from 'lucide-react';
import { playTreasuryConfirm } from '../lib/soundEffects';

interface BriefingScreenProps {
  onEnterCouncil: () => void;
  soundEnabled: boolean;
}

export const BriefingScreen: React.FC<BriefingScreenProps> = ({
  onEnterCouncil,
  soundEnabled,
}) => {
  const handleStart = () => {
    if (soundEnabled) playTreasuryConfirm();
    onEnterCouncil();
  };

  return (
    <div className="h-[calc(100vh-56px)] w-full overflow-hidden flex items-center justify-center p-6 relative select-none">
      {/* Subtle candle-lit chamber radial glow */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 50% 35%, rgba(212, 175, 55, 0.14) 0%, rgba(28, 19, 14, 0.94) 72%)',
        }}
      />

      {/* Skip Intro link in top-right corner of the chamber */}
      <button
        type="button"
        onClick={handleStart}
        className="absolute top-5 right-8 z-20 text-xs font-mono uppercase tracking-widest text-[#D7C9B1] hover:text-[#D4AF37] underline underline-offset-4 transition-colors"
      >
        Skip Intro →
      </button>

      {/* Main Credit Council Chamber Card */}
      <div className="relative z-10 w-full max-w-2xl rounded-lg bg-gradient-to-b from-[#2A1D17] to-[#1C130E] border-2 border-[#8C6D3F] shadow-[0_24px_60px_rgba(0,0,0,0.85)] p-8 text-center">
        {/* Decorative Corner Brass Studs */}
        <div className="w-2.5 h-2.5 rounded-full bg-[#D4AF37] border border-[#1C130E] absolute top-3 left-3" />
        <div className="w-2.5 h-2.5 rounded-full bg-[#D4AF37] border border-[#1C130E] absolute top-3 right-3" />
        <div className="w-2.5 h-2.5 rounded-full bg-[#D4AF37] border border-[#1C130E] absolute bottom-3 left-3" />
        <div className="w-2.5 h-2.5 rounded-full bg-[#D4AF37] border border-[#1C130E] absolute bottom-3 right-3" />

        {/* Gringotts Crest */}
        <div className="mx-auto w-16 h-16 rounded-full bg-gradient-to-b from-[#D4AF37] via-[#A67C2E] to-[#6E501D] p-1 shadow-lg flex items-center justify-center">
          <div className="w-full h-full rounded-full bg-[#1C130E] flex items-center justify-center border border-[#D4AF37]/40">
            <Shield className="w-8 h-8 text-[#D4AF37]" />
          </div>
        </div>

        <div className="mt-3 font-mono text-xs uppercase tracking-[0.25em] text-[#D4AF37]">
          Gringotts Wizarding Bank · Round II
        </div>

        <h1 className="mt-1.5 font-display text-3xl md:text-4xl font-bold tracking-[0.12em] text-[#F4EFE6] uppercase">
          THE CREDIT COUNCIL
        </h1>

        <p className="mt-1.5 font-serif italic text-base text-[#D4AF37]">
          &ldquo;Six petitions. One treasury. Every decision carries a cost.&rdquo;
        </p>

        {/* Short 4-5 line welcome */}
        <div className="mt-5 mx-auto max-w-xl bg-[#160F0B]/90 border border-[#8C6D3F]/40 rounded p-4 text-xs md:text-sm text-[#D7C9B1] leading-relaxed text-left font-serif space-y-1.5">
          <p>
            Welcome, Senior Investigator. Six wizarding enterprises have laid their credit petitions upon the Council Table, requesting 650 Galleons against a fixed chamber reserve of 400 Galleons.
          </p>
          <p>
            Inspect each borrower&apos;s dossier, trace their payment routes across the Marauder&apos;s Map, compute your underwriting figures manually from your formula sheet, and seal each Decision Slip before locking the Treasury portfolio.
          </p>
        </div>

        {/* Three Key Facts */}
        <div className="mt-5 grid grid-cols-3 gap-3 max-w-xl mx-auto">
          <div className="rounded bg-[#231812] border border-[#8C6D3F]/50 p-3 flex flex-col items-center">
            <Coins className="w-5 h-5 text-[#D4AF37] mb-1" />
            <span className="font-mono text-xl font-bold text-[#F4EFE6]">400 G</span>
            <span className="text-[11px] uppercase tracking-wider text-[#D7C9B1] mt-0.5">
              In the Treasury
            </span>
          </div>

          <div className="rounded bg-[#231812] border border-[#8C6D3F]/50 p-3 flex flex-col items-center">
            <FolderOpen className="w-5 h-5 text-[#D4AF37] mb-1" />
            <span className="font-mono text-xl font-bold text-[#F4EFE6]">6</span>
            <span className="text-[11px] uppercase tracking-wider text-[#D7C9B1] mt-0.5">
              Borrower Cases
            </span>
          </div>

          <div className="rounded bg-[#231812] border border-[#8C6D3F]/50 p-3 flex flex-col items-center">
            <Clock className="w-5 h-5 text-[#D4AF37] mb-1" />
            <span className="font-mono text-xl font-bold text-[#F4EFE6]">45-Minute</span>
            <span className="text-[11px] uppercase tracking-wider text-[#D7C9B1] mt-0.5">
              Council Round
            </span>
          </div>
        </div>

        {/* Actions */}
        <div className="mt-6 flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={handleStart}
            className="btn-gold-primary px-8 py-3 rounded-md font-display text-sm uppercase tracking-[0.16em] font-bold flex items-center gap-2.5 shadow-xl cursor-pointer"
          >
            <span>ENTER THE COUNCIL</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
