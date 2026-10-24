import { Sidebar } from "@/components/navigation/Sidebar";
import { Trophy, Medal, ArrowRight } from "lucide-react";
import Link from "next/link";

const TEAMS = [
  { rank: 1, name: "The Golden Keys", r1: 92, r2: 88, r3: 95, total: 275, highlight: true },
  { rank: 2, name: "Data Wizards", r1: 88, r2: 91, r3: 89, total: 268 },
  { rank: 3, name: "White Owl", r1: 85, r2: 84, r3: 90, total: 259 },
  { rank: 4, name: "The Ledger Seekers", r1: 82, r2: 78, r3: 85, total: 245 },
  { rank: 5, name: "Phoenix Analysts", r1: 76, r2: 80, r3: 82, total: 238 },
  { rank: 6, name: "Binary Brooms", r1: 72, r2: 75, r3: 78, total: 225 },
  { rank: 7, name: "Gryffindor Quants", r1: 70, r2: 72, r3: 76, total: 218 },
  { rank: 8, name: "Ravenclaw Ledger", r1: 68, r2: 70, r3: 74, total: 212 },
];

export default function LeaderboardPage() {
  return (
    <div className="flex min-h-screen bg-[#090c10] text-[#f0ede6]">
      {/* Shared Navigation Sidebar */}
      <Sidebar />

      {/* Main Content Area */}
      <main className="flex-1 p-8 lg:p-10 overflow-y-auto max-w-5xl space-y-8">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#c9a24a]/15 pb-6">
          <div>
            <h1 className="font-cinzel text-2xl md:text-3xl font-bold tracking-[0.15em] text-[#ebcf86] flex items-center gap-3">
              <Trophy size={26} className="text-[#c9a24a]" />
              Leaderboard
            </h1>
            <p className="mt-1 font-spectral text-sm text-[#a99f88]">
              Official ranking for the Gringotts FinTech & Data Science Tournament
            </p>
          </div>

          <span className="px-3.5 py-1.5 rounded-full bg-[#11161d] border border-[#c9a24a]/25 text-xs font-mono text-[#ebcf86]">
            Total Teams: 12
          </span>
        </div>

        {/* Leaderboard Table Card */}
        <div className="rounded-xl bg-[#0e131a] border border-[#c9a24a]/20 overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm font-spectral">
              <thead className="bg-[#11161d] text-[#c9a24a] font-cinzel text-xs tracking-wider border-b border-[#c9a24a]/15 uppercase">
                <tr>
                  <th className="py-3.5 px-6">Rank</th>
                  <th className="py-3.5 px-6">Team Name</th>
                  <th className="py-3.5 px-6 text-center">Round 1</th>
                  <th className="py-3.5 px-6 text-center">Round 2</th>
                  <th className="py-3.5 px-6 text-center">Round 3</th>
                  <th className="py-3.5 px-6 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#c9a24a]/10 font-mono text-xs">
                {TEAMS.map((team) => (
                  <tr
                    key={team.name}
                    className={`transition ${
                      team.highlight
                        ? "bg-[#18202b]/60 text-[#ebcf86] font-semibold"
                        : "text-[#f0ede6] hover:bg-[#131820]"
                    }`}
                  >
                    <td className="py-4 px-6 flex items-center gap-2">
                      {team.rank === 1 ? (
                        <Medal size={16} className="text-[#c9a24a]" />
                      ) : team.rank === 2 ? (
                        <Medal size={16} className="text-[#94a3b8]" />
                      ) : team.rank === 3 ? (
                        <Medal size={16} className="text-[#b45309]" />
                      ) : (
                        <span className="w-4 text-center text-[#7b8794]">{team.rank}</span>
                      )}
                    </td>
                    <td className="py-4 px-6 font-spectral text-sm font-medium">
                      {team.name} {team.highlight && <span className="text-[10px] text-[#c9a24a] ml-1.5">(Your Team)</span>}
                    </td>
                    <td className="py-4 px-6 text-center text-[#a99f88]">{team.r1}</td>
                    <td className="py-4 px-6 text-center text-[#a99f88]">{team.r2}</td>
                    <td className="py-4 px-6 text-center text-[#a99f88]">{team.r3}</td>
                    <td className="py-4 px-6 text-right font-bold text-[#ebcf86] text-sm">
                      {team.total}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Bottom Banner (Trophy Card) */}
        <div className="rounded-xl bg-gradient-to-r from-[#161c24] via-[#1a222c] to-[#161c24] border border-[#c9a24a]/30 p-6 flex flex-col sm:flex-row items-center justify-between gap-6 shadow-xl">
          <div className="flex items-center gap-5">
            <div className="w-14 h-14 rounded-full bg-[#1e1b12] border-2 border-[#c9a24a]/50 flex items-center justify-center text-[#c9a24a] shrink-0 shadow-[0_0_20px_rgba(201,162,74,0.3)]">
              <Trophy size={28} />
            </div>
            <div>
              <h3 className="font-cinzel text-lg font-bold text-[#ebcf86]">
                Keep going!
              </h3>
              <p className="font-spectral text-sm text-[#eadfc4]/85">
                The next round is even more challenging. Assess credit risks before Gringotts releases its reserves.
              </p>
            </div>
          </div>

          <Link
            href="/round-2"
            className="shrink-0 flex items-center gap-2 px-6 py-3 rounded bg-[#c9a24a] hover:bg-[#ebcf86] text-[#090c10] font-cinzel font-semibold text-xs tracking-wider transition shadow-md"
          >
            <span>View Round 2</span>
            <ArrowRight size={14} />
          </Link>
        </div>
      </main>
    </div>
  );
}
