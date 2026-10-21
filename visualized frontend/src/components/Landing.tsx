import bank from "@/assets/bank.jpg";
import ledger from "@/assets/ledger.jpg";
import records from "@/assets/records.jpg";
import vaults from "@/assets/vaults.jpg";
import { CASTLE } from "@/components/Cinematic";

type Allegiance = "order" | "goblin" | "dark";
const CHARACTERS: { name: string; initials: string; role: string; side: Allegiance; line: string }[] = [
  { name: "Harry Potter", initials: "HP", role: "The Investigator", side: "order", line: "Leads the field inquiry. Wherever the gold has gone, he intends to follow it." },
  { name: "Hermione Granger", initials: "HG", role: "The Analyst", side: "order", line: "First to notice the ledgers refuse to balance — and the last to accept a convenient answer." },
  { name: "Ron Weasley", initials: "RW", role: "The Strategist", side: "order", line: "A wizard's-chess mind for allocation: every galleon lent is a piece moved on the board." },
  { name: "Albus Dumbledore", initials: "AD", role: "The Mentor", side: "order", line: "Asks the right question at the right time: what are the numbers not telling us?" },
  { name: "Griphook", initials: "Gh", role: "The Goblin Insider", side: "goblin", line: "Raises the alarm on seven vaults. Trusts no wizard, yet needs them now." },
  { name: "Bill Weasley", initials: "BW", role: "The Curse-Breaker", side: "goblin", line: "Gringotts' own curse-breaker, called in to unseal ledgers bewitched to lie." },
  { name: "Bellatrix Lestrange", initials: "BL", role: "The Vault-Keeper", side: "dark", line: "Her high-security vault moves gold it was never meant to hold." },
  { name: "Lord Voldemort", initials: "LV", role: "The Shadow Client", side: "dark", line: "Hides behind a respectable name — Morsmordre Holdings — and a war chest of stolen gold." },
];

const SIDE: Record<Allegiance, { label: string; ring: string; text: string }> = {
  order: { label: "Order of the Phoenix", ring: "ring-galleon/60", text: "text-galleon-light" },
  goblin: { label: "Gringotts", ring: "ring-verdigris/60", text: "text-verdigris" },
  dark: { label: "Death Eaters", ring: "ring-darkmark/40", text: "text-darkmark" },
};

const ROUNDS = [
  {
    n: "I", title: "The Cursed Ledger", img: ledger, accent: "text-galleon-light",
    story: "Someone has bewitched the books. Seven vault ledgers return duplicate entries, phantom withdrawals and balances that sink below zero. Before anyone can follow the gold, the records themselves must be made true.",
    mission: "Clean and reconcile a corrupted transaction ledger: remove duplicates, repair missing values, and flag every impossible entry.",
    skills: ["Data cleaning", "Validation", "Anomaly detection"],
    reveal: "With the noise stripped away, every forged transfer points to a single client: Morsmordre Holdings — Voldemort's front.",
    ally: "Hermione Granger & Bill Weasley",
  },
  {
    n: "II", title: "The Goblin's Gambit", img: records, accent: "text-verdigris",
    story: "To rebuild a war-scarred Diagon Alley, Gringotts opens an interest-free loan fund. The gold is finite, the goblins demand it be lent wisely — and among the honest shopkeepers, one applicant is not what it seems.",
    mission: "Assess every loan application and allocate a fixed pool of gold by risk, need and impact on the wizarding economy.",
    skills: ["Credit risk", "Portfolio allocation", "Fraud detection"],
    reveal: "One application is stitched together by the Dark Lord himself. Identify it before a single galleon is released.",
    ally: "Ron Weasley & Griphook",
  },
  {
    n: "III", title: "The Battle for the Vault", img: vaults, accent: "text-ember",
    story: "Exposed, Voldemort strikes at the bank's heart. Rumours spread through the Daily Prophet, panic follows, and wizards queue to empty their vaults. A run on Gringotts has begun.",
    mission: "Manage a live liquidity crisis — balance reserves, choose which assets to liquidate, and keep the bank solvent until the storm breaks.",
    skills: ["Liquidity management", "Stress testing", "Decisions under pressure"],
    reveal: "Hold the line and Gringotts stands. Fail, and the wizarding economy falls with it.",
    ally: "Harry Potter & Albus Dumbledore",
  },
];

export default function Landing({ onLogin, onReplay }: { onLogin: () => void; onReplay: () => void }) {
  return (
    <div className="fade-in-slow min-h-screen bg-soot text-parchment">
      <Nav onLogin={onLogin} />
      <Hero onLogin={onLogin} onReplay={onReplay} />
      <Prophet />
      <Characters />
      <Rounds />
      <FinalCall onLogin={onLogin} />
      <footer className="border-t border-galleon/15 px-6 py-10 text-center">
        <p className="font-label text-xs tracking-[0.35em] text-parchment-dim">Finquest</p>
        <p className="mt-2 font-body text-xs text-parchment-dim/60">A fan-made competition. Harry Potter characters belong to their respective owners.</p>
      </footer>
    </div>
  );
}

function Nav({ onLogin }: { onLogin: () => void }) {
  return (
    <header className="fixed inset-x-0 top-0 z-40 border-b border-galleon/10 bg-soot/70 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
        <a href="#top" className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full border border-galleon/60 font-display text-lg text-galleon-light">G</span>
          <span className="font-label text-sm tracking-[0.3em] text-parchment">Finquest</span>
        </a>
        <nav className="hidden items-center gap-8 font-label text-xs tracking-[0.3em] text-parchment-dim md:flex">
          <a href="#prologue" className="transition hover:text-galleon-light">Prologue</a>
          <a href="#characters" className="transition hover:text-galleon-light">Characters</a>
          <a href="#rounds" className="transition hover:text-galleon-light">The Rounds</a>
        </nav>
        <button onClick={onLogin} className="border border-galleon/60 px-5 py-2 font-label text-xs tracking-[0.3em] text-galleon-light transition hover:bg-galleon hover:text-soot">
          Enter vault
        </button>
      </div>
    </header>
  );
}

function Hero({ onLogin, onReplay }: { onLogin: () => void; onReplay: () => void }) {
  return (
    <section id="top" className="grain relative flex min-h-screen items-end overflow-hidden">
      <img src={bank} alt="The marble facade of Gringotts Wizarding Bank" className="anim-in absolute inset-0 h-full w-full object-cover" style={{ ["--dur" as string]: "24s" }} />
      <div className="absolute inset-0 bg-gradient-to-t from-soot via-soot/60 to-soot/20" />
      <div className="vignette absolute inset-0" />
      <div className="relative mx-auto w-full max-w-7xl px-6 pb-20 pt-40">
        <p className="anim-fade-up font-label text-sm tracking-[0.45em] text-galleon">Three rounds · Seven vaults · One Dark Lord</p>
        <h1 className="anim-fade-up mt-6 max-w-5xl font-display text-6xl leading-[0.95] text-parchment text-glow md:text-8xl lg:text-9xl">
          The Secret of the Seven Vaults
        </h1>
        <p className="anim-fade-up mt-8 max-w-2xl font-body text-xl font-light leading-relaxed text-parchment/85 md:text-2xl">
          Gold is vanishing from Gringotts. The goblins have called for investigators who can read numbers the way curse-breakers read runes. Follow the money from a cursed ledger to the Dark Lord's door.
        </p>
        <div className="anim-fade-up mt-12 flex flex-wrap items-center gap-6">
          <button onClick={onLogin} className="bg-galleon px-9 py-4 font-label text-sm tracking-[0.3em] text-soot transition hover:bg-galleon-light">
            Join the investigation
          </button>
          <a href="#prologue" className="font-label text-sm tracking-[0.3em] text-parchment transition hover:text-galleon-light">Read the chronicle ↓</a>
          <button onClick={onReplay} className="font-label text-xs tracking-[0.3em] text-parchment-dim transition hover:text-galleon-light">↺ Replay intro</button>
        </div>
      </div>
    </section>
  );
}

function Prophet() {
  return (
    <section id="prologue" className="relative px-6 py-28">
      <div className="mx-auto max-w-5xl parchment-bg px-8 py-12 text-ink shadow-2xl shadow-black/60 md:px-14 md:py-16">
        <div className="flex items-center justify-between border-b-2 border-ink/70 pb-2 font-label text-[11px] tracking-[0.25em] text-ink/70">
          <span>Late Edition</span><span>Price: one knut</span>
        </div>
        <h2 className="py-4 text-center font-blackletter text-5xl md:text-7xl">The Daily Prophet</h2>
        <div className="border-y border-ink/60 py-1 text-center font-label text-[11px] tracking-[0.3em] text-ink/70">The Prologue · How the Gold Went Missing</div>
        <h3 className="mt-10 text-center font-display text-3xl leading-tight md:text-5xl">Goblins Report Discrepancies in Seven Vaults</h3>
        <p className="mt-3 text-center font-fell text-xl italic text-ink/75">"Records that do not add up," says senior goblin. Ministry declines to comment.</p>
        <div className="mt-10 gap-10 font-body text-[17px] leading-relaxed text-ink/90 md:columns-2">
          <p className="first-letter:float-left first-letter:mr-2 first-letter:font-display first-letter:text-7xl first-letter:leading-[0.8] first-letter:text-oxblood">
            It began with a single cart returning from the deep vaults lighter than it went down. By morning, seven ledgers held figures that contradicted one another: deposits recorded twice, withdrawals from vaults that do not exist, and balances no honest arithmetic could produce.
          </p>
          <p className="mt-4">
            Griphook, the goblin who once guided a certain boy to Vault 687, brought the matter not to the Ministry but to Hogwarts. "If these records cannot be trusted," he is reported to have said, "neither can the trail they reveal."
          </p>
          <p className="mt-4">
            Professor Dumbledore has since assembled a circle of investigators — Harry Potter, Hermione Granger and Ron Weasley among them — with Gringotts' curse-breaker Bill Weasley lending his expertise. Their instruction is simple: find the truth hidden among the numbers.
          </p>
          <p className="mt-4">
            What they do not yet know is whose name waits at the end of the trail. Whispers in Knockturn Alley speak of a new firm, rich beyond reason, named for the very spell that summons the Dark Mark.
          </p>
        </div>
        <blockquote className="mt-12 border-l-2 border-oxblood pl-6 font-fell text-2xl italic leading-snug md:text-3xl">
          "Enter, stranger, but take heed of what awaits the sin of greed."
          <footer className="mt-2 font-label text-xs not-italic tracking-[0.3em] text-ink/60">Inscription · Gringotts inner doors</footer>
        </blockquote>
      </div>
    </section>
  );
}

function Characters() {
  return (
    <section id="characters" className="relative px-6 py-28">
      <div className="mx-auto max-w-7xl">
        <SectionHead eyebrow="Dramatis Personae" title="Those Who Follow the Gold" sub="Allies to guide you, a goblin who needs you, and the shadow you are hunting." />
        <div className="mt-16 grid gap-px bg-galleon/15 sm:grid-cols-2 lg:grid-cols-4">
          {CHARACTERS.map((c) => {
            const s = SIDE[c.side];
            return (
              <article key={c.name} className="reveal group bg-soot p-8 transition hover:bg-umber">
                <div className={`flex h-16 w-16 items-center justify-center rounded-full bg-umber-2 ring-1 ${s.ring} font-display text-2xl ${s.text} transition group-hover:scale-105`}>
                  {c.initials}
                </div>
                <p className={`mt-6 font-label text-[11px] tracking-[0.3em] ${s.text}`}>{s.label}</p>
                <h3 className="mt-2 font-display text-3xl text-parchment">{c.name}</h3>
                <p className="mt-1 font-fell text-lg italic text-parchment-dim">{c.role}</p>
                <p className="mt-4 font-body text-[15px] leading-relaxed text-parchment/75">{c.line}</p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function Rounds() {
  return (
    <section id="rounds" className="relative px-6 py-28">
      <div className="mx-auto max-w-7xl">
        <SectionHead eyebrow="The Three Rounds" title="A Chronicle in Three Acts" sub="Each round is a chapter of the story. Solve it, and the next door opens." />
        <div className="mt-20 space-y-28">
          {ROUNDS.map((r, i) => (
            <article key={r.n} className={`reveal grid items-center gap-12 lg:grid-cols-2 ${i % 2 ? "lg:[&>*:first-child]:order-2" : ""}`}>
              <div className="grain relative aspect-[4/3] overflow-hidden">
                <img src={r.img} alt="" className="h-full w-full object-cover transition duration-[2s] hover:scale-105" />
                <div className="absolute inset-0 bg-gradient-to-t from-soot/90 via-soot/20 to-transparent" />
                <span className={`absolute bottom-4 left-6 font-display text-[9rem] leading-none opacity-90 ${r.accent} text-legible`}>{r.n}</span>
              </div>
              <div>
                <p className={`font-label text-sm tracking-[0.4em] ${r.accent}`}>Round {r.n}</p>
                <h3 className="mt-3 font-display text-5xl leading-tight text-parchment md:text-6xl">{r.title}</h3>
                <p className="mt-6 font-body text-lg font-light leading-relaxed text-parchment/85">{r.story}</p>
                <dl className="mt-8 space-y-5 border-l border-galleon/30 pl-6">
                  <div>
                    <dt className="font-label text-xs tracking-[0.3em] text-galleon">Your mission</dt>
                    <dd className="mt-1 font-body text-base leading-relaxed text-parchment">{r.mission}</dd>
                  </div>
                  <div>
                    <dt className="font-label text-xs tracking-[0.3em] text-galleon">The revelation</dt>
                    <dd className="mt-1 font-fell text-xl italic leading-snug text-parchment">{r.reveal}</dd>
                  </div>
                  <div>
                    <dt className="font-label text-xs tracking-[0.3em] text-galleon">At your side</dt>
                    <dd className="mt-1 font-body text-base text-parchment/80">{r.ally}</dd>
                  </div>
                </dl>
                <ul className="mt-8 flex flex-wrap gap-2">
                  {r.skills.map((s) => (
                    <li key={s} className="border border-parchment/20 px-3 py-1 font-label text-xs tracking-[0.2em] text-parchment-dim">{s}</li>
                  ))}
                </ul>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function FinalCall({ onLogin }: { onLogin: () => void }) {
  return (
    <section className="grain relative overflow-hidden px-6 py-40 text-center">
      <img src={CASTLE} alt="A stone castle beneath a stormy sky" className="absolute inset-0 h-full w-full object-cover opacity-40" />
      <div className="absolute inset-0 bg-gradient-to-b from-soot via-soot/50 to-soot" />
      <div className="relative mx-auto max-w-3xl">
        <p className="font-label text-sm tracking-[0.45em] text-galleon">By Order of the Goblins</p>
        <h2 className="mt-6 font-display text-5xl leading-tight text-parchment text-glow md:text-7xl">Gringotts Needs Investigators</h2>
        <p className="mx-auto mt-6 max-w-xl font-fell text-2xl italic text-parchment/85">The trail begins with the numbers. Will your team be the one to end it?</p>
        <button onClick={onLogin} className="mt-12 bg-galleon px-10 py-4 font-label text-sm tracking-[0.3em] text-soot transition hover:bg-galleon-light">
          Unlock your vault
        </button>
      </div>
    </section>
  );
}

function SectionHead({ eyebrow, title, sub }: { eyebrow: string; title: string; sub: string }) {
  return (
    <div className="mx-auto max-w-3xl text-center">
      <p className="font-label text-sm tracking-[0.45em] text-galleon">{eyebrow}</p>
      <div className="gilt-rule mx-auto my-6 w-40" />
      <h2 className="font-display text-5xl leading-tight text-parchment md:text-6xl">{title}</h2>
      <p className="mt-4 font-body text-lg font-light text-parchment-dim">{sub}</p>
    </div>
  );
}
