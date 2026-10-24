import Image from "next/image";
import Link from "next/link";
import { RuneLogo } from "@/components/brand/RuneLogo";
import { Check, Lock, ArrowRight, Sparkles } from "lucide-react";

export default function RoundTransitionPage() {
  return (
    <div className="relative min-h-screen bg-[#090c10] text-[#f0ede6] flex flex-col justify-between overflow-hidden select-none">
      {/* Background with grand gothic vaulted arches */}
      <div className="absolute inset-0 z-0">
        <Image
          src="/assets/vaults.jpg"
          alt="Gringotts underground vault arches"
          fill
          priority
          sizes="100vw"
          className="object-cover object-center opacity-40 scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#090c10] via-[#090c10]/60 to-[#090c10]/40" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_transparent_30%,_rgba(9,12,16,0.92)_100%)]" />
      </div>

      {/* Top Header */}
      <header className="relative z-20 h-20 px-8 flex items-center justify-between border-b border-[#c9a24a]/15 backdrop-blur-sm">
        <Link href="/" className="flex items-center gap-3">
          <RuneLogo size={24} glow />
          <span className="font-cinzel text-lg font-bold tracking-[0.2em] text-[#ebcf86]">
            FINQUEST
          </span>
        </Link>

        <span className="text-xs font-cinzel text-[#a99f88] tracking-widest uppercase">
          Story Progression
        </span>
      </header>

      {/* Main Content Area */}
      <main className="relative z-10 max-w-6xl mx-auto w-full px-6 py-12 flex flex-col md:flex-row items-center justify-between gap-12">
        {/* Left Vertical Progress Timeline */}
        <div className="space-y-8 w-full md:w-80">
          {/* Round 1 (Completed) */}
          <div className="flex items-start gap-4">
            <div className="w-8 h-8 rounded-full bg-[#1b2620] border border-[#55c57a] flex items-center justify-center text-[#55c57a] shrink-0 mt-0.5 shadow-[0_0_10px_rgba(85,197,122,0.3)]">
              <Check size={16} />
            </div>
            <div>
              <p className="text-xs font-mono text-[#55c57a]">Round 1</p>
              <h3 className="font-cinzel text-sm font-semibold text-[#f0ede6]">The Cursed Ledger</h3>
              <p className="text-[11px] text-[#7b8794] font-spectral">12 anomalies isolated</p>
            </div>
          </div>

          <div className="w-0.5 h-8 bg-[#c9a24a]/30 ml-4" />

          {/* Round 2 (Active) */}
          <div className="flex items-start gap-4">
            <div className="w-8 h-8 rounded-full bg-[#1e1b12] border-2 border-[#c9a24a] flex items-center justify-center text-[#ebcf86] shrink-0 mt-0.5 shadow-[0_0_15px_rgba(201,162,74,0.5)] animate-pulse">
              <Sparkles size={16} />
            </div>
            <div>
              <p className="text-xs font-mono text-[#ebcf86] font-semibold">Round 2</p>
              <h3 className="font-cinzel text-sm font-semibold text-[#ebcf86]">The Dark Lord&apos;s Treasury</h3>
              <p className="text-[11px] text-[#c9a24a] font-spectral">Current Chapter</p>
            </div>
          </div>

          <div className="w-0.5 h-8 bg-[#c9a24a]/20 ml-4" />

          {/* Round 3 (Locked) */}
          <div className="flex items-start gap-4 opacity-50">
            <div className="w-8 h-8 rounded-full bg-[#11161d] border border-[#7b8794]/40 flex items-center justify-center text-[#7b8794] shrink-0 mt-0.5">
              <Lock size={14} />
            </div>
            <div>
              <p className="text-xs font-mono text-[#7b8794]">Round 3</p>
              <h3 className="font-cinzel text-sm font-semibold text-[#a99f88]">The Siege of Gringotts</h3>
              <p className="text-[11px] text-[#7b8794] font-spectral">Locked</p>
            </div>
          </div>
        </div>

        {/* Center Card */}
        <div className="w-full md:max-w-lg rounded-xl bg-[#0e131a]/90 border border-[#c9a24a]/30 p-8 shadow-2xl backdrop-blur-md">
          <span className="inline-block px-3 py-1 rounded text-xs font-cinzel font-semibold tracking-widest bg-[#c9a24a]/15 text-[#ebcf86] border border-[#c9a24a]/30 mb-3">
            Round 2
          </span>
          <h2 className="font-cinzel text-3xl font-bold tracking-[0.15em] text-[#ebcf86]">
            THE DARK LORD&apos;S TREASURY
          </h2>
          <p className="mt-4 font-spectral text-sm text-[#eadfc4]/85 leading-relaxed">
            The consequences are now visible. Analyse loan applications, assess financial risks, and allocate
            limited banking resources.
          </p>
          <div className="mt-8">
            <Link
              href="/round-2"
              className="inline-flex items-center justify-center gap-3 w-full py-3.5 rounded bg-[#c9a24a] hover:bg-[#ebcf86] text-[#090c10] font-cinzel font-semibold text-sm tracking-wider transition shadow-lg shadow-[#c9a24a]/25"
            >
              Proceed to Round 2 <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="relative z-20 h-16 border-t border-[#c9a24a]/15 px-8 flex items-center justify-between text-xs font-spectral text-[#7b8794]">
        <span>Gringotts Security Clearance Level 2</span>
        <span>The Gringotts Chronicles</span>
      </footer>
    </div>
  );
}
