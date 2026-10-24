import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Clock, Users, Laptop, Scroll, Sparkles } from "lucide-react";
import { RuneLogo } from "@/components/brand/RuneLogo";

export default function Home() {
  return (
    <div className="relative min-h-screen flex flex-col justify-between overflow-hidden bg-[#090c10] text-[#f0ede6] selection:bg-[#c9a24a] selection:text-[#090c10]">
      {/* Background with gothic hall, marble pillars & warm lantern chandeliers */}
      <div className="absolute inset-0 z-0">
        <Image
          src="/assets/bank.jpg"
          alt="Gringotts Wizarding Bank grand hall"
          fill
          priority
          sizes="100vw"
          className="object-cover object-center opacity-45 scale-105 transition-transform duration-1000 ease-out"
        />
        {/* Dark subtle radial vignette & gradients */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#090c10] via-[#090c10]/70 to-[#090c10]/40" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_transparent_30%,_rgba(9,12,16,0.95)_100%)]" />
      </div>

      {/* Top Header */}
      <header className="relative z-20 h-20 px-8 max-w-7xl mx-auto w-full flex items-center justify-between border-b border-[#c9a24a]/15 backdrop-blur-sm">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-3 group">
          <RuneLogo size={26} glow />
          <span className="font-cinzel text-xl font-bold tracking-[0.22em] text-[#ebcf86] group-hover:text-[#f7e6b8] transition">
            FINQUEST
          </span>
        </Link>

        {/* Center Nav Links */}
        <nav className="hidden md:flex items-center gap-9 text-sm font-spectral tracking-wider text-[#a99f88]">
          <Link href="#about" className="hover:text-[#ebcf86] transition">About</Link>
          <Link href="#rules" className="hover:text-[#ebcf86] transition">Rules</Link>
          <Link href="#faq" className="hover:text-[#ebcf86] transition">FAQ</Link>
          <Link href="/story" className="text-[#c9a24a] hover:text-[#ebcf86] transition flex items-center gap-1.5">
            <Sparkles size={13} /> Visual Story
          </Link>
        </nav>

        {/* Right CTA */}
        <div>
          <Link
            href="/briefing"
            className="px-5 py-2 rounded border border-[#c9a24a]/50 text-xs font-cinzel tracking-[0.2em] text-[#ebcf86] hover:bg-[#c9a24a]/10 hover:border-[#c9a24a] transition"
          >
            Join Competition
          </Link>
        </div>
      </header>

      {/* Center Hero Section */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center text-center px-6 py-12 max-w-4xl mx-auto">
        {/* Glowing Gold Triangle Rune Emblem */}
        <div className="mb-6 animate-pulse">
          <RuneLogo size={80} glow />
        </div>

        {/* Main Title */}
        <h1 className="font-cinzel text-6xl md:text-8xl font-bold tracking-[0.25em] text-[#ebcf86] drop-shadow-[0_0_35px_rgba(201,162,74,0.4)]">
          FINQUEST
        </h1>

        {/* Thematic Subtitle */}
        <p className="mt-4 font-cinzel text-xs md:text-sm tracking-[0.3em] uppercase text-[#c9a24a] font-semibold">
          A Harry Potter-Inspired FinTech & Data Science Competition
        </p>

        {/* Narrative Description */}
        <p className="mt-6 max-w-2xl font-spectral text-base md:text-lg text-[#eadfc4]/85 leading-relaxed">
          Uncover the conspiracy. Follow the evidence to Vault Zero. Protect Gringotts before the Ninth Bell.
        </p>

        {/* CTA Button */}
        <div className="mt-8 flex items-center gap-4">
          <Link
            href="/briefing"
            className="inline-flex items-center gap-3 px-8 py-3.5 rounded bg-[#c9a24a] hover:bg-[#ebcf86] text-[#090c10] font-cinzel font-semibold text-sm tracking-[0.15em] transition-all duration-200 shadow-[0_0_20px_rgba(201,162,74,0.35)] hover:shadow-[0_0_30px_rgba(201,162,74,0.6)]"
          >
            Enter the Bank <ArrowRight size={16} />
          </Link>
          <Link
            href="/round-1"
            className="inline-flex items-center gap-2 px-6 py-3.5 rounded border border-[#c9a24a]/40 text-[#ebcf86] hover:bg-[#151c24] font-cinzel text-xs tracking-[0.15em] transition"
          >
            Direct to Round 1
          </Link>
        </div>
      </main>

      {/* Bottom Info Strip */}
      <footer className="relative z-20 pb-8 px-6 max-w-5xl mx-auto w-full">
        <div className="bg-[#0e131a]/85 border border-[#c9a24a]/25 rounded-lg py-4 px-6 md:px-10 backdrop-blur-md shadow-2xl flex flex-wrap items-center justify-between gap-6 text-[#a99f88]">
          {/* Duration */}
          <div className="flex items-center gap-3">
            <Clock size={19} className="text-[#c9a24a]" />
            <div>
              <p className="text-[11px] uppercase tracking-wider text-[#7b8794] font-spectral">Duration</p>
              <p className="text-sm font-cinzel font-semibold text-[#f0ede6]">2 Hours</p>
            </div>
          </div>

          <div className="hidden sm:block h-8 w-px bg-[#c9a24a]/20" />

          {/* Team Size */}
          <div className="flex items-center gap-3">
            <Users size={19} className="text-[#c9a24a]" />
            <div>
              <p className="text-[11px] uppercase tracking-wider text-[#7b8794] font-spectral">Team Size</p>
              <p className="text-sm font-cinzel font-semibold text-[#f0ede6]">2–4 Members</p>
            </div>
          </div>

          <div className="hidden sm:block h-8 w-px bg-[#c9a24a]/20" />

          {/* Mode */}
          <div className="flex items-center gap-3">
            <Laptop size={19} className="text-[#c9a24a]" />
            <div>
              <p className="text-[11px] uppercase tracking-wider text-[#7b8794] font-spectral">Mode</p>
              <p className="text-sm font-cinzel font-semibold text-[#f0ede6]">On-Site</p>
            </div>
          </div>

          <div className="hidden sm:block h-8 w-px bg-[#c9a24a]/20" />

          {/* Format */}
          <div className="flex items-center gap-3">
            <Scroll size={19} className="text-[#c9a24a]" />
            <div>
              <p className="text-[11px] uppercase tracking-wider text-[#7b8794] font-spectral">Format</p>
              <p className="text-sm font-cinzel font-semibold text-[#f0ede6]">3 Rounds</p>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
