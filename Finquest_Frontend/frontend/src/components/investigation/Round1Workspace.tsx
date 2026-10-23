"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, AlertTriangle, CheckCircle2, Search, Filter, ShieldAlert, BookOpen, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface LedgerTransaction {
  id: string;
  vault: string;
  account: string;
  type: "DEPOSIT" | "WITHDRAWAL" | "TRANSFER";
  amount: number | null;
  balance: number;
  date: string;
  anomaly?: "duplicate" | "balance_error" | "missing_value" | "suspicious_entity";
  suspicious?: boolean;
}

const INITIAL_TRANSACTIONS: LedgerTransaction[] = [
  { id: "TX-71301", vault: "Vault 312", account: "Flourish and Blotts Books", type: "DEPOSIT", amount: 4120, balance: 14500, date: "12 Oct 1993", anomaly: undefined },
  { id: "TX-71302", vault: "Vault 687", account: "Potter Trust Account", type: "WITHDRAWAL", amount: 1950, balance: 48200, date: "14 Oct 1993", anomaly: undefined },
  { id: "TX-71303", vault: "Vault 687", account: "Potter Trust Account", type: "WITHDRAWAL", amount: 1950, balance: 48200, date: "14 Oct 1993", anomaly: "duplicate" },
  { id: "TX-71304", vault: "Vault 492", account: "Ollivanders Wandmakers", type: "DEPOSIT", amount: 820, balance: 9340, date: "15 Oct 1993", anomaly: undefined },
  { id: "TX-71305", vault: "Vault 711", account: "Borgin and Burkes Curios", type: "TRANSFER", amount: 250, balance: -350, date: "17 Oct 1993", anomaly: "balance_error", suspicious: true },
  { id: "TX-71306", vault: "Vault 843", account: "Morsmordre Holdings", type: "TRANSFER", amount: 250, balance: 750, date: "17 Oct 1993", anomaly: "suspicious_entity", suspicious: true },
  { id: "TX-71307", vault: "Vault 521", account: "Daily Prophet Subscriptions", type: "DEPOSIT", amount: null, balance: 18200, date: "18 Oct 1993", anomaly: "missing_value" },
  { id: "TX-71308", vault: "Vault 214", account: "Weasleys' Wizard Wheezes Fund", type: "DEPOSIT", amount: 340, balance: 890, date: "19 Oct 1993", anomaly: undefined },
  { id: "TX-71309", vault: "Vault 843", account: "Morsmordre Holdings", type: "TRANSFER", amount: 300, balance: 1050, date: "20 Oct 1993", anomaly: "suspicious_entity", suspicious: true },
  { id: "TX-71310", vault: "Vault 112", account: "Madam Malkin's Robes", type: "WITHDRAWAL", amount: 180, balance: 4120, date: "20 Oct 1993", anomaly: undefined },
  { id: "TX-71311", vault: "Vault 843", account: "Morsmordre Holdings", type: "TRANSFER", amount: 200, balance: 1250, date: "21 Oct 1993", anomaly: "suspicious_entity", suspicious: true },
  { id: "TX-71312", vault: "Vault 713", account: "High Security · Ministry Depository", type: "WITHDRAWAL", amount: 0, balance: 0, date: "22 Oct 1993", anomaly: undefined },
];

export function Round1Workspace({ onReplayCinema }: { onReplayCinema: () => void }) {
  const [filter, setFilter] = useState<"all" | "anomalies" | "morsmordre">("all");
  const [search, setSearch] = useState("");
  const [checkedAnomalies, setCheckedAnomalies] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);

  const toggleCheck = (key: string) => {
    setCheckedAnomalies((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const filtered = INITIAL_TRANSACTIONS.filter((tx) => {
    if (filter === "anomalies" && !tx.anomaly) return false;
    if (filter === "morsmordre" && !tx.suspicious) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        tx.id.toLowerCase().includes(q) ||
        tx.vault.toLowerCase().includes(q) ||
        tx.account.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const discoveredMorsmordre = !!checkedAnomalies["morsmordre"];
  const allAudited =
    checkedAnomalies["duplicate"] &&
    checkedAnomalies["balance"] &&
    checkedAnomalies["missing"] &&
    checkedAnomalies["morsmordre"];

  return (
    <div className="min-h-screen bg-[#0b0d10] text-[#f5f1e8] font-sans pb-24">
      {/* Top Banner Navigation */}
      <header className="border-b border-[#465346]/40 bg-[#111712]/90 backdrop-blur-md sticky top-0 z-40 px-6 py-4">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Link href="/" className="font-display font-semibold tracking-widest text-[#d4af37] text-xl">
              FINQUEST
            </Link>
            <span className="text-[#667563]">|</span>
            <span className="text-xs uppercase tracking-[0.3em] font-mono text-[#7ca98a] bg-[#18261d] px-3 py-1 rounded border border-[#305b42]">
              Round I: The Cursed Ledger
            </span>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={onReplayCinema}
              className="text-xs font-mono uppercase tracking-wider text-[#d4af37] border border-[#d4af37]/40 hover:bg-[#d4af37]/10 px-3.5 py-1.5 rounded transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw size={13} /> Replay Cinematic
            </button>
            <Link
              href="/round-2"
              className="text-xs font-mono uppercase tracking-wider bg-[#d4af37] text-[#0b0d10] hover:bg-[#f2d28a] px-4 py-1.5 rounded font-semibold transition-all flex items-center gap-1.5"
            >
              Round II Briefing <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-6 pt-8 space-y-8">
        {/* Story Directive / Hermione & Dumbledore Briefing */}
        <section className="bg-gradient-to-r from-[#141a15] via-[#1b231d] to-[#141a15] border border-[#305b42] rounded-xl p-6 shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-[#7ca98a]/5 rounded-full blur-3xl pointer-events-none" />
          <div className="flex flex-col md:flex-row gap-6 items-start">
            <div className="w-12 h-12 rounded-full border border-[#d4af37] bg-[#173426] flex items-center justify-center font-display text-xl text-[#d4af37] shrink-0">
              ⚡
            </div>
            <div className="space-y-3 flex-1">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs uppercase tracking-[0.3em] text-[#d4af37]">
                  Investigation Intelligence · Hermione Granger
                </span>
                <span className="font-mono text-xs text-[#98a092]">Status: Sub-Level 7 Audit</span>
              </div>
              <p className="font-serif text-lg text-[#ede2cb] italic leading-relaxed">
                “The problem isn&apos;t just that Gringotts records are complicated—we don&apos;t know which records we can trust.
                Look through the transaction folios below. Beyond simple duplicate records and missing amounts, several transfers
                funnel gold across multiple vaults into an unregistered front organization:{" "}
                <span className="text-[#f0a096] font-bold not-italic font-mono underline decoration-wavy">
                  MORSMORDRE HOLDINGS
                </span>
                . Clean the errors, flag the hostile accounts, and document the financial trail for Dumbledore.”
              </p>
            </div>
          </div>
        </section>

        {/* Audit Discovery Checklist */}
        <section className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div
            onClick={() => toggleCheck("duplicate")}
            className={`border rounded-lg p-4 cursor-pointer transition-all ${
              checkedAnomalies["duplicate"]
                ? "bg-[#18261d] border-[#7ca98a] text-[#a3d2ae]"
                : "bg-[#141a15] border-[#465346]/60 text-[#c2c5b8] hover:border-[#7ca98a]/50"
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="font-mono text-xs uppercase tracking-wider">Duplicate Entry</span>
              {checkedAnomalies["duplicate"] ? <CheckCircle2 size={16} /> : <div className="w-4 h-4 rounded-full border border-[#667563]" />}
            </div>
            <p className="text-xs text-[#98a092]">TX-71303 duplicate withdrawal on Potter Vault 687</p>
          </div>

          <div
            onClick={() => toggleCheck("balance")}
            className={`border rounded-lg p-4 cursor-pointer transition-all ${
              checkedAnomalies["balance"]
                ? "bg-[#18261d] border-[#7ca98a] text-[#a3d2ae]"
                : "bg-[#141a15] border-[#465346]/60 text-[#c2c5b8] hover:border-[#7ca98a]/50"
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="font-mono text-xs uppercase tracking-wider">Balance Error</span>
              {checkedAnomalies["balance"] ? <CheckCircle2 size={16} /> : <div className="w-4 h-4 rounded-full border border-[#667563]" />}
            </div>
            <p className="text-xs text-[#98a092]">TX-71305 impossible negative balance (-350 G)</p>
          </div>

          <div
            onClick={() => toggleCheck("missing")}
            className={`border rounded-lg p-4 cursor-pointer transition-all ${
              checkedAnomalies["missing"]
                ? "bg-[#18261d] border-[#7ca98a] text-[#a3d2ae]"
                : "bg-[#141a15] border-[#465346]/60 text-[#c2c5b8] hover:border-[#7ca98a]/50"
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="font-mono text-xs uppercase tracking-wider">Missing Value</span>
              {checkedAnomalies["missing"] ? <CheckCircle2 size={16} /> : <div className="w-4 h-4 rounded-full border border-[#667563]" />}
            </div>
            <p className="text-xs text-[#98a092]">TX-71307 missing amount on Prophet deposit</p>
          </div>

          <div
            onClick={() => toggleCheck("morsmordre")}
            className={`border rounded-lg p-4 cursor-pointer transition-all ${
              checkedAnomalies["morsmordre"]
                ? "bg-[#35211f] border-[#f0a096] text-[#f0a096]"
                : "bg-[#141a15] border-[#465346]/60 text-[#c2c5b8] hover:border-[#f0a096]/50"
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="font-mono text-xs uppercase tracking-wider font-bold">Morsmordre Front</span>
              {checkedAnomalies["morsmordre"] ? <ShieldAlert size={16} /> : <div className="w-4 h-4 rounded-full border border-[#667563]" />}
            </div>
            <p className="text-xs text-[#98a092]">3 suspicious transfers to Vault 843 (Total 750 G)</p>
          </div>
        </section>

        {/* Ledger Table Controls */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setFilter("all")}
                className={`text-xs font-mono uppercase tracking-wider px-3 py-1.5 rounded border transition-all ${
                  filter === "all" ? "bg-[#d4af37] text-[#0b0d10] border-[#d4af37] font-semibold" : "border-[#465346] text-[#98a092] hover:text-[#f5f1e8]"
                }`}
              >
                All Records ({INITIAL_TRANSACTIONS.length})
              </button>
              <button
                onClick={() => setFilter("anomalies")}
                className={`text-xs font-mono uppercase tracking-wider px-3 py-1.5 rounded border transition-all flex items-center gap-1.5 ${
                  filter === "anomalies" ? "bg-[#d4af37] text-[#0b0d10] border-[#d4af37] font-semibold" : "border-[#465346] text-[#98a092] hover:text-[#f5f1e8]"
                }`}
              >
                <AlertTriangle size={13} /> Corrupted Records Only
              </button>
              <button
                onClick={() => setFilter("morsmordre")}
                className={`text-xs font-mono uppercase tracking-wider px-3 py-1.5 rounded border transition-all flex items-center gap-1.5 ${
                  filter === "morsmordre" ? "bg-[#c0392b] text-[#f5f1e8] border-[#c0392b] font-semibold" : "border-[#465346] text-[#f0a096] hover:bg-[#35211f]"
                }`}
              >
                <ShieldAlert size={13} /> Morsmordre Transfers
              </button>
            </div>

            <div className="relative w-full sm:w-64">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#98a092]" />
              <input
                type="text"
                placeholder="Search account or vault..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-[#141a15] border border-[#465346] rounded px-3 pl-8 py-1.5 text-xs text-[#f5f1e8] font-mono focus:border-[#d4af37] focus:outline-none"
              />
            </div>
          </div>

          {/* Ledger Data Table */}
          <div className="border border-[#465346]/60 rounded-xl overflow-hidden bg-[#141a15]/80 shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs font-mono">
                <thead>
                  <tr className="bg-[#1b231d] border-b border-[#465346] text-[#d4af37] uppercase tracking-wider">
                    <th className="py-3 px-4">TX ID</th>
                    <th className="py-3 px-4">Vault</th>
                    <th className="py-3 px-4">Account Holder</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4 text-right">Amount (G)</th>
                    <th className="py-3 px-4 text-right">Balance (G)</th>
                    <th className="py-3 px-4">Date Stamped</th>
                    <th className="py-3 px-4">Anomaly Flag</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#303a31]/60">
                  {filtered.map((tx) => (
                    <tr
                      key={tx.id}
                      className={`hover:bg-[#1f2921]/60 transition-colors ${
                        tx.suspicious ? "bg-[#35211f]/30" : tx.anomaly ? "bg-[#302719]/20" : ""
                      }`}
                    >
                      <td className="py-3 px-4 font-semibold text-[#f5f1e8]">{tx.id}</td>
                      <td className="py-3 px-4 text-[#7ca98a]">{tx.vault}</td>
                      <td className="py-3 px-4 font-serif text-sm text-[#ede2cb]">
                        {tx.account}
                        {tx.suspicious && (
                          <span className="ml-2 text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#c0392b]/30 text-[#f0a096] border border-[#c0392b]/60">
                            HOSTILE ENTITY
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] ${
                            tx.type === "DEPOSIT"
                              ? "bg-[#18261d] text-[#a3d2ae] border border-[#305b42]"
                              : tx.type === "WITHDRAWAL"
                              ? "bg-[#302719] text-[#f1c27b] border border-[#8a7045]"
                              : "bg-[#1c2a31] text-[#b0d2e1] border border-[#465346]"
                          }`}
                        >
                          {tx.type}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-semibold">
                        {tx.amount === null ? (
                          <span className="text-[#f0a096] italic">NULL / MISSING</span>
                        ) : (
                          `${tx.amount.toLocaleString()} G`
                        )}
                      </td>
                      <td className={`py-3 px-4 text-right ${tx.balance < 0 ? "text-[#f0a096] font-bold" : "text-[#c2c5b8]"}`}>
                        {tx.balance.toLocaleString()} G
                      </td>
                      <td className="py-3 px-4 text-[#98a092]">{tx.date}</td>
                      <td className="py-3 px-4">
                        {tx.anomaly === "duplicate" && (
                          <span className="text-[#f1c27b] bg-[#302719] px-2 py-0.5 rounded border border-[#8a7045]">
                            ⚠️ Duplicate
                          </span>
                        )}
                        {tx.anomaly === "balance_error" && (
                          <span className="text-[#f0a096] bg-[#35211f] px-2 py-0.5 rounded border border-[#c0392b]">
                            ❌ Negative Balance
                          </span>
                        )}
                        {tx.anomaly === "missing_value" && (
                          <span className="text-[#f1c27b] bg-[#302719] px-2 py-0.5 rounded border border-[#8a7045]">
                            ⚠️ Missing Amount
                          </span>
                        )}
                        {tx.anomaly === "suspicious_entity" && (
                          <span className="text-[#f0a096] bg-[#35211f] px-2 py-0.5 rounded border border-[#c0392b] font-bold">
                            ⚡ Morsmordre Funnel
                          </span>
                        )}
                        {!tx.anomaly && <span className="text-[#7ca98a]/80">✓ Verified</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Submission & Dumbledore Findings Card */}
        <section className="bg-[#141a15] border border-[#465346] rounded-xl p-6 shadow-xl space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-lg uppercase tracking-wider text-[#d4af37]">
                Official Findings Submission
              </h3>
              <p className="text-xs text-[#98a092]">
                Submit your cleaned ledger audit and documented evidence to the Gringotts High Chamber.
              </p>
            </div>
            <Button
              onClick={() => setSubmitted(true)}
              className="bg-[#d4af37] text-[#0b0d10] hover:bg-[#f2d28a] font-display uppercase tracking-widest text-xs px-6 font-semibold"
            >
              Submit Investigation Report
            </Button>
          </div>

          {submitted && (
            <div className="bg-[#18261d] border border-[#305b42] rounded-lg p-5 space-y-3 animate-in fade-in">
              <div className="flex items-center gap-2 text-[#a3d2ae]">
                <CheckCircle2 size={18} />
                <span className="font-display font-semibold uppercase tracking-wider text-sm">
                  Investigation Report Accepted by Gringotts
                </span>
              </div>
              <p className="text-sm font-serif italic text-[#ede2cb]">
                {discoveredMorsmordre
                  ? "“Excellent work, investigators. By tracing the corrupted entries back to Morsmordre Holdings, you have uncovered Voldemort's clandestine financial pipeline before the Ministry even suspected. This intelligence will be crucial when funding requests arrive in Round II.” — Albus Dumbledore"
                  : "“You have cleaned the basic ledger corruptions, but beware: the Dark Lord has placed subtle traps in the financial records. Proceed with caution into Round II.” — Griphook"}
              </p>
              <div className="pt-2 flex items-center justify-between">
                <span className="text-xs font-mono text-[#d4af37]">
                  Score: {allAudited ? "100 / 100 PTS (Max Distinction)" : "75 / 100 PTS"}
                </span>
                <Link
                  href="/round-2"
                  className="bg-[#d4af37] text-[#0b0d10] hover:bg-[#f2d28a] font-mono text-xs uppercase tracking-wider px-4 py-2 rounded font-semibold inline-flex items-center gap-1.5"
                >
                  Proceed to Round II: The Goblin&apos;s Gambit <ArrowRight size={14} />
                </Link>
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
