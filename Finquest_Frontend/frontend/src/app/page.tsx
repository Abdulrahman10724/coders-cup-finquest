import Link from "next/link";
import { ArrowDown, ArrowRight, BookOpen, ChartNoAxesCombined, KeyRound, ShieldCheck } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { VaultBackdrop } from "@/components/vault-backdrop";
import { BankSeal } from "@/components/brand";
import { Button } from "@/components/ui/button";

const rounds = [
  { number: "I", title: "The Cursed Ledger", label: "Investigate", icon: BookOpen, description: "Corrupted records. Missing gold. Follow the evidence hidden in the numbers.", className: "round-gold", href: "/round-1" },
  { number: "II", title: "The Dark Lord’s Treasury", label: "Decide", icon: ChartNoAxesCombined, description: "Limited gold. Uncertain loyalties. Decide who deserves the bank’s trust.", className: "round-emerald", href: "/round-2" },
  { number: "III", title: "The Siege of Gringotts", label: "Defend", icon: ShieldCheck, description: "A bank under siege. A world in panic. Face the consequences of your choices.", className: "round-crimson", href: "/round-3" },
];

export default function Home() {
  return <>
    <SiteHeader />
    <main id="main-content">
      <section className="landing-hero" aria-labelledby="hero-heading">
        <VaultBackdrop />
        <div className="hero-content page-width">
          <div className="hero-copy">
            <p className="competition-tag"><span />Coders Cup <span className="tag-divider" /> FinTech × Data Science</p>
            <h1 id="hero-heading">Some secrets<br />are written<br />in gold.</h1>
            <p className="hero-description">Beyond the vault doors of Gringotts, the numbers no longer add up. Follow the evidence. Question every transaction. Protect what comes next.</p>
            <div className="hero-actions">
              <Button asChild><Link href="/round-1"><KeyRound size={17} aria-hidden="true" /> Enter Round I <ArrowRight size={18} aria-hidden="true" /></Link></Button>
              <Button variant="outline" asChild><Link href="/story">Read Story Brief <BookOpen size={16} aria-hidden="true" /></Link></Button>
            </div>
            <p className="hero-footnote">Three rounds. One connected mystery. Your decisions matter.</p>
          </div>
          <div className="vault-caption"><span className="caption-line" /><div>Gringotts Wizarding Bank<small>Where every Galleon has a story.</small></div></div>
        </div>
        <div className="hero-bottom page-width"><span>Evidence is your most powerful spell.</span><a href="#chronicles" aria-label="Explore the three competition rounds"><ArrowDown size={18} /></a><span>Scroll to uncover the chronicles</span></div>
      </section>

      <section id="chronicles" className="chronicles page-width" aria-labelledby="chronicles-heading">
        <div className="section-heading"><div><p className="section-kicker">The investigation unfolds</p><h2 id="chronicles-heading">One bank. Three defining moments.</h2></div><p>Follow the gold from the first discrepancy<br />to the final stand.</p></div>
        <div className="rounds-grid">{rounds.map(({ number, title, label, icon: Icon, description, className, href }) =>
          <Link key={number} href={href} className="block no-underline group">
            <article className={`round-card ${className} transition-all duration-300 group-hover:-translate-y-1 group-hover:border-[#d4af37]`}>
              <div className="round-card-top"><span className="round-number">{number}</span><Icon size={25} strokeWidth={1.2} aria-hidden="true" /></div>
              <p className="round-label">{label}</p><h3>{title}</h3><p className="round-description">{description}</p>
              <div className="mt-4 text-xs font-mono tracking-wider text-[#d4af37] opacity-80 group-hover:opacity-100 flex items-center gap-1">
                Enter Chapter <ArrowRight size={12} />
              </div>
            </article>
          </Link>
        )}</div>
      </section>

      <section id="your-mission" className="mission-section page-width" aria-labelledby="mission-heading">
        <div className="mission-seal"><BankSeal /></div>
        <div><p className="section-kicker">Your appointment awaits</p><h2 id="mission-heading">A financial investigator.<br />A keeper of the truth.</h2></div>
        <div className="mission-copy"><p>Bring your Python skills, your financial instincts, and a team you trust. Every team starts with the same evidence. Where it leads is up to you.</p><Button variant="outline" asChild><Link href="/story">Read your opening brief <ArrowRight size={17} aria-hidden="true" /></Link></Button></div>
      </section>
    </main>
    <footer className="site-footer page-width"><span>FinQuest <span className="footer-dot">◆</span> Coders Cup</span><p>A wizarding financial investigation.</p><span>Desktop experience <span className="footer-dot">◆</span> Opening preview</span></footer>
  </>;
}
