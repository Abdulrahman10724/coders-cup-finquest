import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Clock, Users, Laptop, Scroll, Sparkles } from "lucide-react";
import { RuneLogo } from "@/components/brand/RuneLogo";

export default function Home() {
  return (
    <div className="relative min-h-screen flex flex-col justify-between overflow-hidden bg-[var(--background)] text-[var(--foreground)] selection:bg-[var(--gold)] selection:text-[var(--background)]">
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
        <div className="absolute inset-0 bg-gradient-to-t from-[var(--background)] via-[var(--background)]/70 to-[var(--background)]/40" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_transparent_30%,_rgba(9,12,16,0.95)_100%)]" />
      </div>

      {/* Top Header */}
      <header className="relative z-20 h-20 px-8 max-w-7xl mx-auto w-full flex items-center justify-between border-b border-[var(--gold)]/15 backdrop-blur-sm">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-3 group">
          <RuneLogo size={26} glow />
          <span className="font-cinzel text-xl font-bold tracking-[0.22em] text-[var(--gold-light)] group-hover:text-[var(--foreground)] transition">
            FINQUEST
          </span>
        </Link>

        {/* Center Nav Links */}
        <nav className="hidden md:flex items-center gap-9 text-sm font-spectral tracking-wider text-[var(--muted)]">
          <Link href="/briefing" className="hover:text-[var(--gold-light)] transition">Competition brief</Link>
          <Link href="/login" className="hover:text-[var(--gold-light)] transition">Participant access</Link>
          <Link href="/login" className="text-[var(--gold)] hover:text-[var(--gold-light)] transition flex items-center gap-1.5">
            <Sparkles size={13} /> Sign in
          </Link>
        </nav>

        {/* Right CTA */}
        <div>
          <Link
            href="/login"
            className="px-5 py-2 rounded border border-[var(--gold)]/50 text-xs font-cinzel tracking-[0.2em] text-[var(--gold-light)] hover:bg-[var(--gold)]/10 hover:border-[var(--gold)] transition"
          >
            Participant Login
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
        <h1 className="font-cinzel text-6xl md:text-8xl font-bold tracking-[0.25em] text-[var(--gold-light)] drop-shadow-[0_0_35px_rgba(201,162,74,0.4)]">
          FINQUEST
        </h1>

        {/* Thematic Subtitle */}
        <p className="mt-4 font-cinzel text-xs md:text-sm tracking-[0.3em] uppercase text-[var(--gold)] font-semibold">
          A Harry Potter-Inspired FinTech & Data Science Competition
        </p>

        {/* Narrative Description */}
        <p className="mt-6 max-w-2xl font-spectral text-base md:text-lg text-[var(--parchment)]/85 leading-relaxed">
          Uncover the conspiracy. Follow the evidence to Vault Zero. Protect Gringotts before the Ninth Bell.
        </p>

        {/* CTA Button */}
        <div className="mt-8 flex items-center gap-4">
          <Link
            href="/login"
            className="inline-flex items-center gap-3 px-8 py-3.5 rounded bg-[var(--gold)] hover:bg-[var(--gold-light)] text-[var(--background)] font-cinzel font-semibold text-sm tracking-[0.15em] transition-all duration-200 shadow-[0_0_20px_rgba(201,162,74,0.35)] hover:shadow-[0_0_30px_rgba(201,162,74,0.6)]"
          >
            Enter the Bank <ArrowRight size={16} />
          </Link>
          <Link
            href="/briefing"
            className="inline-flex items-center gap-2 px-6 py-3.5 rounded border border-[var(--gold)]/40 text-[var(--gold-light)] hover:bg-[var(--surface-interactive)] font-cinzel text-xs tracking-[0.15em] transition"
          >
            Read competition brief
          </Link>
        </div>
      </main>

      {/* Bottom Info Strip */}
      <footer className="relative z-20 pb-8 px-6 max-w-5xl mx-auto w-full">
        <div className="bg-[var(--surface)]/85 border border-[var(--gold)]/25 rounded-lg py-4 px-6 md:px-10 backdrop-blur-md shadow-2xl flex flex-wrap items-center justify-between gap-6 text-[var(--muted)]">
          {/* Duration */}
          <div className="flex items-center gap-3">
            <Clock size={19} className="text-[var(--gold)]" />
            <div>
              <p className="text-[11px] uppercase tracking-wider text-[var(--muted-quiet)] font-spectral">Duration</p>
              <p className="text-sm font-cinzel font-semibold text-[var(--foreground)]">2 Hours</p>
            </div>
          </div>

          <div className="hidden sm:block h-8 w-px bg-[var(--gold)]/20" />

          {/* Team Size */}
          <div className="flex items-center gap-3">
            <Users size={19} className="text-[var(--gold)]" />
            <div>
              <p className="text-[11px] uppercase tracking-wider text-[var(--muted-quiet)] font-spectral">Team Size</p>
              <p className="text-sm font-cinzel font-semibold text-[var(--foreground)]">2–4 Members</p>
            </div>
          </div>

          <div className="hidden sm:block h-8 w-px bg-[var(--gold)]/20" />

          {/* Mode */}
          <div className="flex items-center gap-3">
            <Laptop size={19} className="text-[var(--gold)]" />
            <div>
              <p className="text-[11px] uppercase tracking-wider text-[var(--muted-quiet)] font-spectral">Mode</p>
              <p className="text-sm font-cinzel font-semibold text-[var(--foreground)]">On-Site</p>
            </div>
          </div>

          <div className="hidden sm:block h-8 w-px bg-[var(--gold)]/20" />

          {/* Format */}
          <div className="flex items-center gap-3">
            <Scroll size={19} className="text-[var(--gold)]" />
            <div>
              <p className="text-[11px] uppercase tracking-wider text-[var(--muted-quiet)] font-spectral">Format</p>
              <p className="text-sm font-cinzel font-semibold text-[var(--foreground)]">3 Rounds</p>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
