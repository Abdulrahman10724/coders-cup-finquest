import { Sidebar } from "@/components/navigation/Sidebar";
import {
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  Clock,
  Landmark,
  ShieldAlert,
  ArrowUpRight
} from "lucide-react";

export default function BankDashboardPage() {
  return (
    <div className="flex min-h-screen bg-[#090c10] text-[#f0ede6]">
      {/* Shared Navigation Sidebar */}
      <Sidebar />

      {/* Main Dashboard Area */}
      <main className="flex-1 p-8 lg:p-10 overflow-y-auto space-y-8 max-w-7xl">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#c9a24a]/15 pb-6">
          <div>
            <h1 className="font-cinzel text-2xl md:text-3xl font-bold tracking-[0.15em] text-[#ebcf86] flex items-center gap-3">
              <Landmark size={26} className="text-[#c9a24a]" />
              Gringotts Bank Overview
            </h1>
            <p className="mt-1 font-spectral text-sm text-[#a99f88]">
              Live bank status and key financial indicators
            </p>
          </div>

          <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#11161d] border border-[#c9a24a]/25 text-xs font-mono text-[#a99f88]">
            <Clock size={13} className="text-[#c9a24a]" />
            <span>Last Updated</span>
            <span className="text-[#f0ede6] font-semibold">12:45 PM</span>
          </div>
        </div>

        {/* 4 Key Indicator Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {/* Total Deposits */}
          <div className="rounded-lg bg-[#0e131a] border border-[#c9a24a]/20 p-5 shadow-lg">
            <p className="text-xs font-spectral uppercase tracking-wider text-[#a99f88]">Total Deposits</p>
            <p className="mt-2 text-2xl font-cinzel font-bold text-[#ebcf86]">$ 258.4M</p>
            <div className="mt-2 flex items-center gap-1.5 text-xs font-mono text-[#55c57a]">
              <TrendingUp size={13} />
              <span>↑ 2.3%</span>
              <span className="text-[#7b8794] text-[10px] ml-1">vs last month</span>
            </div>
          </div>

          {/* Total Loans */}
          <div className="rounded-lg bg-[#0e131a] border border-[#c9a24a]/20 p-5 shadow-lg">
            <p className="text-xs font-spectral uppercase tracking-wider text-[#a99f88]">Total Loans</p>
            <p className="mt-2 text-2xl font-cinzel font-bold text-[#ebcf86]">$ 198.7M</p>
            <div className="mt-2 flex items-center gap-1.5 text-xs font-mono text-[#55c57a]">
              <TrendingUp size={13} />
              <span>↑ 1.1%</span>
              <span className="text-[#7b8794] text-[10px] ml-1">vs last month</span>
            </div>
          </div>

          {/* Liquidity Ratio */}
          <div className="rounded-lg bg-[#0e131a] border border-[#c9a24a]/20 p-5 shadow-lg">
            <p className="text-xs font-spectral uppercase tracking-wider text-[#a99f88]">Liquidity Ratio</p>
            <p className="mt-2 text-2xl font-cinzel font-bold text-[#ebcf86]">18.6%</p>
            <div className="mt-2 flex items-center gap-1.5 text-xs font-mono text-[#d97706]">
              <TrendingDown size={13} />
              <span>↓ 4.2%</span>
              <span className="text-[#7b8794] text-[10px] ml-1">below reserve target</span>
            </div>
          </div>

          {/* Potential Exposure */}
          <div className="rounded-lg bg-[#0e131a] border border-[#c9a24a]/20 p-5 shadow-lg">
            <p className="text-xs font-spectral uppercase tracking-wider text-[#a99f88]">Potential Exposure</p>
            <p className="mt-2 text-2xl font-cinzel font-bold text-[#d64545]">$ 42.3M</p>
            <div className="mt-2 flex items-center gap-1.5 text-xs font-mono text-[#d64545]">
              <TrendingUp size={13} />
              <span>↑ 12.7%</span>
              <span className="text-[#7b8794] text-[10px] ml-1">unverified accounts</span>
            </div>
          </div>
        </div>

        {/* Two Columns Grid: Charts | Alerts */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column (2 Cols wide): Charts */}
          <div className="lg:col-span-2 space-y-6">
            {/* Account Distribution (Donut Chart) */}
            <div className="rounded-lg bg-[#0e131a] border border-[#c9a24a]/20 p-6 shadow-lg">
              <h2 className="font-cinzel text-base font-semibold text-[#ebcf86] tracking-wider mb-6">
                Account Distribution
              </h2>
              <div className="flex flex-col sm:flex-row items-center justify-around gap-8">
                {/* SVG Donut */}
                <div className="relative w-44 h-44 shrink-0 flex items-center justify-center">
                  <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                    {/* Background Circle */}
                    <circle cx="50" cy="50" r="38" fill="none" stroke="#161c24" strokeWidth="14" />
                    {/* Individuals: 52% (dash: 124, circumference ~238.7) */}
                    <circle
                      cx="50"
                      cy="50"
                      r="38"
                      fill="none"
                      stroke="#c9a24a"
                      strokeWidth="14"
                      strokeDasharray="124 238.7"
                      strokeDashoffset="0"
                    />
                    {/* Businesses: 28% (dash: 66) */}
                    <circle
                      cx="50"
                      cy="50"
                      r="38"
                      fill="none"
                      stroke="#d97706"
                      strokeWidth="14"
                      strokeDasharray="66 238.7"
                      strokeDashoffset="-124"
                    />
                    {/* Institutions: 12% (dash: 28) */}
                    <circle
                      cx="50"
                      cy="50"
                      r="38"
                      fill="none"
                      stroke="#64748b"
                      strokeWidth="14"
                      strokeDasharray="28 238.7"
                      strokeDashoffset="-190"
                    />
                    {/* Others: 8% (dash: 19) */}
                    <circle
                      cx="50"
                      cy="50"
                      r="38"
                      fill="none"
                      stroke="#8c2225"
                      strokeWidth="14"
                      strokeDasharray="19 238.7"
                      strokeDashoffset="-218"
                    />
                  </svg>
                  <div className="absolute text-center">
                    <p className="text-xs text-[#a99f88] font-spectral">Total</p>
                    <p className="font-cinzel text-base font-bold text-[#ebcf86]">$258.4M</p>
                  </div>
                </div>

                {/* Legend */}
                <div className="space-y-3 font-spectral text-sm">
                  <div className="flex items-center gap-3">
                    <span className="w-3 h-3 rounded-full bg-[#c9a24a]" />
                    <span className="text-[#a99f88] w-28">Individuals</span>
                    <span className="font-mono text-xs font-semibold text-[#f0ede6]">52%</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="w-3 h-3 rounded-full bg-[#d97706]" />
                    <span className="text-[#a99f88] w-28">Businesses</span>
                    <span className="font-mono text-xs font-semibold text-[#f0ede6]">28%</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="w-3 h-3 rounded-full bg-[#64748b]" />
                    <span className="text-[#a99f88] w-28">Institutions</span>
                    <span className="font-mono text-xs font-semibold text-[#f0ede6]">12%</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="w-3 h-3 rounded-full bg-[#8c2225]" />
                    <span className="text-[#a99f88] w-28">Others</span>
                    <span className="font-mono text-xs font-semibold text-[#f0ede6]">8%</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Deposits vs Withdrawals (Trend Chart) */}
            <div className="rounded-lg bg-[#0e131a] border border-[#c9a24a]/20 p-6 shadow-lg">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-cinzel text-base font-semibold text-[#ebcf86] tracking-wider">
                  Deposits vs Withdrawals
                </h2>
                <div className="flex items-center gap-4 text-xs font-mono">
                  <span className="flex items-center gap-1.5 text-[#ebcf86]">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#c9a24a]" /> Deposits
                  </span>
                  <span className="flex items-center gap-1.5 text-[#d64545]">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#d64545]" /> Withdrawals
                  </span>
                </div>
              </div>

              {/* Chart SVG */}
              <div className="h-44 w-full pt-4">
                <svg viewBox="0 0 500 150" className="w-full h-full overflow-visible">
                  {/* Grid Lines */}
                  <line x1="0" y1="30" x2="500" y2="30" stroke="#161c24" strokeDasharray="3 3" />
                  <line x1="0" y1="75" x2="500" y2="75" stroke="#161c24" strokeDasharray="3 3" />
                  <line x1="0" y1="120" x2="500" y2="120" stroke="#161c24" strokeDasharray="3 3" />

                  {/* Deposits Line (Gold) */}
                  <path
                    d="M 20 80 Q 90 60 160 55 T 300 45 T 440 35 T 480 30"
                    fill="none"
                    stroke="#c9a24a"
                    strokeWidth="2.5"
                  />
                  {/* Withdrawals Line (Crimson) */}
                  <path
                    d="M 20 110 Q 90 95 160 100 T 300 85 T 440 60 T 480 40"
                    fill="none"
                    stroke="#d64545"
                    strokeWidth="2.5"
                  />

                  {/* Data Points */}
                  <circle cx="20" cy="80" r="3.5" fill="#c9a24a" />
                  <circle cx="160" cy="55" r="3.5" fill="#c9a24a" />
                  <circle cx="300" cy="45" r="3.5" fill="#c9a24a" />
                  <circle cx="480" cy="30" r="3.5" fill="#c9a24a" />

                  <circle cx="20" cy="110" r="3.5" fill="#d64545" />
                  <circle cx="160" cy="100" r="3.5" fill="#d64545" />
                  <circle cx="300" cy="85" r="3.5" fill="#d64545" />
                  <circle cx="480" cy="40" r="3.5" fill="#d64545" />

                  {/* X Axis Labels */}
                  <text x="20" y="145" fill="#7b8794" fontSize="10" fontFamily="monospace">Jan</text>
                  <text x="100" y="145" fill="#7b8794" fontSize="10" fontFamily="monospace">Feb</text>
                  <text x="180" y="145" fill="#7b8794" fontSize="10" fontFamily="monospace">Mar</text>
                  <text x="260" y="145" fill="#7b8794" fontSize="10" fontFamily="monospace">Apr</text>
                  <text x="340" y="145" fill="#7b8794" fontSize="10" fontFamily="monospace">May</text>
                  <text x="410" y="145" fill="#7b8794" fontSize="10" fontFamily="monospace">Jun</text>
                  <text x="475" y="145" fill="#7b8794" fontSize="10" fontFamily="monospace">Jul</text>
                </svg>
              </div>
            </div>
          </div>

          {/* Right Column: Recent Alerts */}
          <div className="rounded-lg bg-[#0e131a] border border-[#c9a24a]/20 p-6 shadow-lg flex flex-col justify-between">
            <div>
              <h2 className="font-cinzel text-base font-semibold text-[#ebcf86] tracking-wider mb-5 flex items-center gap-2">
                <ShieldAlert size={18} className="text-[#d97706]" />
                Recent Alerts
              </h2>

              <div className="space-y-4">
                {/* Alert 1 */}
                <div className="p-3.5 rounded-lg bg-[#131820] border-l-2 border-[#d97706] flex items-start gap-3">
                  <AlertTriangle size={16} className="text-[#d97706] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-[#f0ede6] font-spectral">
                      Unusual transaction pattern detected
                    </p>
                    <p className="text-[11px] text-[#a99f88] mt-0.5 font-spectral">
                      Periodic 750 G transfers routed into unindexed vault #713.
                    </p>
                    <span className="text-[10px] font-mono text-[#7b8794] mt-1 block">2 hours ago</span>
                  </div>
                </div>

                {/* Alert 2 */}
                <div className="p-3.5 rounded-lg bg-[#131820] border-l-2 border-[#d64545] flex items-start gap-3">
                  <AlertTriangle size={16} className="text-[#d64545] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-[#f0ede6] font-spectral">
                      High risk loan application flagged
                    </p>
                    <p className="text-[11px] text-[#a99f88] mt-0.5 font-spectral">
                      Morsmordre Holdings requesting 185 G with incomplete collateral.
                    </p>
                    <span className="text-[10px] font-mono text-[#7b8794] mt-1 block">3 hours ago</span>
                  </div>
                </div>

                {/* Alert 3 */}
                <div className="p-3.5 rounded-lg bg-[#131820] border-l-2 border-[#c9a24a] flex items-start gap-3">
                  <AlertTriangle size={16} className="text-[#c9a24a] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-[#f0ede6] font-spectral">
                      Liquidity below threshold
                    </p>
                    <p className="text-[11px] text-[#a99f88] mt-0.5 font-spectral">
                      Reserve dropped to 18.6% (target minimum is 20%).
                    </p>
                    <span className="text-[10px] font-mono text-[#7b8794] mt-1 block">4 hours ago</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-[#c9a24a]/15">
              <button className="w-full flex items-center justify-center gap-2 py-2 rounded bg-[#161c24] hover:bg-[#1f2733] border border-[#c9a24a]/20 text-xs font-cinzel text-[#ebcf86] transition">
                <span>View Full Audit Log</span>
                <ArrowUpRight size={13} />
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
