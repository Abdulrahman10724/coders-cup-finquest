import { Sidebar } from "@/components/navigation/Sidebar";
import { CheckCircle2, FileCode, FileText, Database, ShieldCheck, Eye, ExternalLink } from "lucide-react";
import Link from "next/link";

export default function SubmissionsPage() {
  return (
    <div className="flex min-h-screen bg-[#090c10] text-[#f0ede6]">
      {/* Shared Navigation Sidebar */}
      <Sidebar />

      {/* Main Submissions Area */}
      <main className="flex-1 p-8 lg:p-10 overflow-y-auto max-w-4xl space-y-8">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#c9a24a]/15 pb-6">
          <div>
            <h1 className="font-cinzel text-2xl md:text-3xl font-bold tracking-[0.15em] text-[#ebcf86]">
              Submission Status
            </h1>
            <p className="mt-1 font-spectral text-sm text-[#a99f88]">
              Verify delivered artifacts and automated audit scores
            </p>
          </div>

          <span className="px-3 py-1 rounded bg-[#161c24] border border-[#7b8794]/30 text-xs font-mono text-[#a99f88]">
            Round 1 Closed
          </span>
        </div>

        {/* Main Status Card */}
        <div className="rounded-xl bg-[#0e131a] border border-[#c9a24a]/25 p-7 shadow-xl space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#c9a24a]/15">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-full bg-[#1b2620] border border-[#55c57a]/50 flex items-center justify-center text-[#55c57a] shrink-0 shadow-[0_0_15px_rgba(85,197,122,0.25)]">
                <CheckCircle2 size={24} />
              </div>
              <div>
                <h2 className="font-cinzel text-lg font-bold text-[#ebcf86]">
                  Round 1 Submission
                </h2>
                <p className="text-xs font-mono text-[#a99f88] mt-1">
                  Submitted on 14 Apr, 2025 · 01:32 PM
                </p>
              </div>
            </div>

            <button className="flex items-center gap-2 px-4 py-2 rounded bg-[#161c24] hover:bg-[#1f2733] border border-[#c9a24a]/30 text-xs font-cinzel text-[#ebcf86] transition">
              <Eye size={14} />
              <span>View Submission</span>
            </button>
          </div>

          {/* What you submitted */}
          <div>
            <h3 className="font-cinzel text-xs uppercase tracking-wider text-[#a99f88] mb-3">
              What you submitted
            </h3>

            <div className="space-y-2.5 font-mono text-xs">
              <div className="flex items-center justify-between p-3 rounded bg-[#131820] border border-[#c9a24a]/10">
                <div className="flex items-center gap-3">
                  <span className="text-[#55c57a]">✓</span>
                  <FileCode size={15} className="text-[#c9a24a]" />
                  <span className="text-[#f0ede6]">Python code (analysis.py)</span>
                </div>
                <span className="text-[11px] text-[#7b8794]">sha256: 4e91b...</span>
              </div>

              <div className="flex items-center justify-between p-3 rounded bg-[#131820] border border-[#c9a24a]/10">
                <div className="flex items-center gap-3">
                  <span className="text-[#55c57a]">✓</span>
                  <Database size={15} className="text-[#c9a24a]" />
                  <span className="text-[#f0ede6]">Data analysis results (summary.csv)</span>
                </div>
                <span className="text-[11px] text-[#7b8794]">4,820 rows</span>
              </div>

              <div className="flex items-center justify-between p-3 rounded bg-[#131820] border border-[#c9a24a]/10">
                <div className="flex items-center gap-3">
                  <span className="text-[#55c57a]">✓</span>
                  <Database size={15} className="text-[#c9a24a]" />
                  <span className="text-[#f0ede6]">Suspicious records (suspicious_records.csv)</span>
                </div>
                <span className="text-[11px] text-[#7b8794]">12 flagged txs</span>
              </div>

              <div className="flex items-center justify-between p-3 rounded bg-[#131820] border border-[#c9a24a]/10">
                <div className="flex items-center gap-3">
                  <span className="text-[#55c57a]">✓</span>
                  <FileText size={15} className="text-[#c9a24a]" />
                  <span className="text-[#f0ede6]">Evidence (evidence.pdf)</span>
                </div>
                <span className="text-[11px] text-[#7b8794]">Verified by Hermione</span>
              </div>
            </div>
          </div>

          {/* Submission accepted banner */}
          <div className="p-3.5 rounded-lg bg-[#14231b] border border-[#55c57a]/30 flex items-center justify-between text-xs text-[#55c57a]">
            <div className="flex items-center gap-2">
              <ShieldCheck size={16} />
              <span className="font-semibold font-cinzel">Submission accepted</span>
              <span className="text-[#a99f88] font-spectral hidden sm:inline">— All automated validation rules passed</span>
            </div>
            <Link href="/leaderboard" className="font-cinzel text-xs text-[#ebcf86] hover:underline flex items-center gap-1">
              Check Leaderboard <ExternalLink size={12} />
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
