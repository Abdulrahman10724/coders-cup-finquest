import { useState, type FormEvent } from "react";
import vaults from "@/assets/vaults.jpg";

export default function Login({ onBack }: { onBack: () => void }) {
  const [mode, setMode] = useState<"signin" | "register">("signin");
  const [error, setError] = useState("");
  const [team, setTeam] = useState<string | null>(null);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const email = String(data.get("email") ?? "").trim();
    const key = String(data.get("key") ?? "");
    const teamName = String(data.get("team") ?? "").trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError("That owl address doesn't look right.");
    if (key.length < 6) return setError("A vault key must be at least six characters.");
    if (mode === "register" && !teamName) return setError("Every team needs a name for the ledger.");
    setError("");
    setTeam(teamName || email.split("@")[0]!);
  };

  return (
    <main className="fade-in-slow grid min-h-screen bg-soot text-parchment lg:grid-cols-[1.1fr_1fr]">
      <aside className="grain relative hidden overflow-hidden lg:block">
        <img src={vaults} alt="A corridor of vault doors deep beneath Gringotts" className="anim-in absolute inset-0 h-full w-full object-cover" style={{ ["--dur" as string]: "30s" }} />
        <div className="absolute inset-0 bg-gradient-to-r from-soot/30 via-soot/40 to-soot" />
        <div className="vignette absolute inset-0" />
        <div className="absolute inset-x-12 bottom-14">
          <p className="font-label text-xs tracking-[0.4em] text-galleon">Inscription · Inner doors</p>
          <p className="mt-4 max-w-md font-fell text-3xl italic leading-snug text-parchment text-legible">
            "Enter, stranger, but take heed of what awaits the sin of greed."
          </p>
        </div>
      </aside>

      <section className="flex flex-col px-6 py-10 sm:px-12">
        <button onClick={onBack} className="self-start font-label text-xs tracking-[0.3em] text-parchment-dim transition hover:text-galleon-light">← Back to the chronicle</button>

        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-12">
          {team ? (
            <div className="anim-fade-up text-center">
              <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full border border-galleon/70 font-display text-4xl text-galleon-light text-glow">G</div>
              <p className="mt-8 font-label text-sm tracking-[0.4em] text-verdigris">Vault unlocked</p>
              <h1 className="mt-3 font-display text-5xl text-parchment">Welcome, {team}</h1>
              <p className="mt-5 font-body text-lg font-light text-parchment/80">Griphook has your case file. Round I — The Cursed Ledger — opens when the goblins give the word.</p>
              <button onClick={() => setTeam(null)} className="mt-10 font-label text-xs tracking-[0.3em] text-parchment-dim transition hover:text-galleon-light">Sign out</button>
            </div>
          ) : (
            <>
              <p className="font-label text-sm tracking-[0.4em] text-galleon">Gringotts · Investigator access</p>
              <h1 className="mt-4 font-display text-5xl leading-tight text-parchment md:text-6xl">
                {mode === "signin" ? "Unlock your vault" : "Register your team"}
              </h1>
              <p className="mt-4 font-body text-base font-light text-parchment-dim">
                {mode === "signin" ? "Present your key to the goblins to continue the investigation." : "Enter your team in the ledger to receive Round I's case file."}
              </p>

              <div className="mt-10 grid grid-cols-2 border border-galleon/25 p-1 font-label text-xs tracking-[0.3em]">
                {(["signin", "register"] as const).map((m) => (
                  <button key={m} type="button" onClick={() => { setMode(m); setError(""); }}
                    className={`py-2.5 transition ${mode === m ? "bg-galleon text-soot" : "text-parchment-dim hover:text-parchment"}`}>
                    {m === "signin" ? "Sign in" : "Register"}
                  </button>
                ))}
              </div>

              <form onSubmit={submit} noValidate className="mt-8 space-y-6">
                {mode === "register" && <Field name="team" label="Team name" placeholder="The Order of the Ledger" />}
                <Field name="email" type="email" label="Owl post (email)" placeholder="you@hogwarts.edu" autoComplete="email" />
                <Field name="key" type="password" label="Vault key (password)" placeholder="At least six characters" autoComplete={mode === "signin" ? "current-password" : "new-password"} />
                {error && <p role="alert" className="border-l-2 border-ember pl-3 font-body text-sm text-ember">{error}</p>}
                <button type="submit" className="w-full bg-galleon py-4 font-label text-sm tracking-[0.3em] text-soot transition hover:bg-galleon-light focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-galleon-light">
                  {mode === "signin" ? "Turn the key" : "Enter the ledger"}
                </button>
              </form>
              <p className="mt-8 text-center font-body text-sm text-parchment-dim/70">Lost your key? Send an owl to the competition organisers.</p>
            </>
          )}
        </div>
      </section>
    </main>
  );
}

function Field({ label, name, ...rest }: { label: string; name: string; type?: string; placeholder?: string; autoComplete?: string }) {
  return (
    <label className="block">
      <span className="font-label text-xs tracking-[0.3em] text-parchment-dim">{label}</span>
      <input name={name} {...rest}
        className="mt-2 block w-full border-b border-parchment/25 bg-transparent py-3 font-body text-lg text-parchment placeholder:text-parchment-dim/40 focus:border-galleon focus:outline-none" />
    </label>
  );
}
