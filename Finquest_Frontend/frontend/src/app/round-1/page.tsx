"use client";

import { useState } from "react";
import Link from "next/link";
import { Sidebar } from "@/components/navigation/Sidebar";
import { RoundVisualStory } from "@/components/cinema/RoundVisualStory";
import {
  Play,
  Maximize2,
  Folder,
  FileText,
  FileCode,
  Save,
  Paperclip,
  CheckCircle2,
  ChevronRight,
  Sparkles,
  ArrowRight,
  Film
} from "lucide-react";

const INITIAL_CODE = `import pandas as pd
import numpy as np

# Load Gringotts data
df_customers = pd.read_csv('data/Customer.csv')
df_loans = pd.read_csv('data/Loan.csv')
df_transactions = pd.read_csv('data/Transaction.csv')

# Identify anomalies and suspicious transactions
# Filtering transactions with irregular amounts and flagged destination accounts
suspicious = df_transactions[
    (df_transactions['amount'] > 10000) |
    (df_transactions['destination_account'].str.contains('MORSMORDRE', na=False))
]

print(f"Total transactions analyzed: {len(df_transactions)}")
print(f"Suspicious transactions found: {len(suspicious)}")
print("\\nFirst 5 suspicious entries:")
print(suspicious[['tx_id', 'source_account', 'amount', 'destination_account']].head())
`;

export default function Round1WorkspacePage() {
  // Visual Story plays first before entering the workspace
  const [showVisualStory, setShowVisualStory] = useState(true);

  const [activeFile, setActiveFile] = useState("analysis.py");
  const [activeSubitem, setActiveSubitem] = useState("code");
  const [code, setCode] = useState(INITIAL_CODE);
  const [rightTab, setRightTab] = useState<"question" | "notes">("question");
  const [bottomTab, setBottomTab] = useState<"terminal" | "results" | "tests">("terminal");
  const [notes, setNotes] = useState(
    "Observed 12 duplicate transactions routed to Morsmordre Holdings from 7 separate vault accounts. Average amount: 750 G periodic siphon."
  );
  const [saved, setSaved] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [terminalOutput, setTerminalOutput] = useState<string[]>([
    "$ python analysis.py",
    "✓ Script executed successfully",
    "Total transactions analyzed: 4,820",
    "Suspicious transactions found: 12",
    "Inconsistencies detected: 7 (unbalanced debits in Vaults #112, #394, #713)",
    "Entity match: 'Morsmordre Magical Holdings' (Shell Corporation flag)"
  ]);

  const handleRun = () => {
    setIsRunning(true);
    setTimeout(() => {
      setTerminalOutput([
        "$ python analysis.py",
        "✓ Script executed successfully (0.42s)",
        "Total transactions analyzed: 4,820",
        "Suspicious transactions found: 12",
        "Inconsistencies detected: 7 (unbalanced debits in Vaults #112, #394, #713)",
        "Flagged transfers routed into: 'Morsmordre Holdings'",
        "All 3 forensic tests PASSED."
      ]);
      setIsRunning(false);
    }, 600);
  };

  const handleSave = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  // If visual story is active, render it first
  if (showVisualStory) {
    return (
      <RoundVisualStory
        round={1}
        onComplete={() => setShowVisualStory(false)}
      />
    );
  }

  return (
    <div className="flex h-screen bg-[#090c10] text-[#f0ede6] overflow-hidden">
      {/* Shared Sidebar */}
      <Sidebar activeSubitem={activeSubitem} onSubitemClick={setActiveSubitem} />

      {/* Main Workspace Area (Screen 3) */}
      <main className="flex-1 flex flex-col min-w-0 bg-[#0d1117] overflow-hidden">
        {/* Top Header / Breadcrumb Bar */}
        <header className="h-14 px-6 border-b border-[#c9a24a]/20 bg-[#0a0d12] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 text-xs font-mono text-[#a99f88]">
            <span className="text-[#ebcf86] font-cinzel font-semibold">Round 1</span>
            <ChevronRight size={13} className="text-[#c9a24a]" />
            <span className="text-[#f0ede6]">Code Editor</span>
          </div>

          <div className="flex items-center gap-3">
            {/* Replay Visual Story Button */}
            <button
              onClick={() => setShowVisualStory(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#c9a24a]/30 bg-[#161c24] hover:bg-[#1f2733] text-[#ebcf86] text-xs font-cinzel transition"
            >
              <Film size={12} className="text-[#c9a24a]" />
              <span>Replay Visual Story</span>
            </button>

            {/* Run Button */}
            <button
              onClick={handleRun}
              disabled={isRunning}
              className="flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#1b2620] hover:bg-[#23352a] text-[#55c57a] border border-[#55c57a]/40 text-xs font-mono font-medium transition shadow-[0_0_12px_rgba(85,197,122,0.15)] disabled:opacity-50"
            >
              <Play size={12} className={isRunning ? "animate-spin" : "fill-current"} />
              <span>{isRunning ? "Running..." : "Run"}</span>
            </button>

            {/* Story Progression Link */}
            <Link
              href="/transition/round-2"
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#c9a24a] hover:bg-[#ebcf86] text-[#090c10] text-xs font-cinzel font-semibold tracking-wider transition shadow-sm"
            >
              Next: Round 2 <ArrowRight size={13} />
            </Link>

            {/* Fullscreen icon */}
            <button
              aria-label="Maximize workspace"
              className="p-1.5 rounded text-[#a99f88] hover:text-[#ebcf86] hover:bg-[#161c24] transition"
            >
              <Maximize2 size={15} />
            </button>
          </div>
        </header>

        {/* Center Panes: File Tree | Editor | Question/Notes */}
        <div className="flex-1 flex min-h-0 border-b border-[#c9a24a]/15">
          {/* Left Pane: Files Explorer */}
          <div className="w-56 border-r border-[#c9a24a]/15 bg-[#0a0d12]/70 flex flex-col shrink-0 select-none">
            <div className="p-3 border-b border-[#c9a24a]/10 flex items-center gap-2 text-xs font-cinzel text-[#a99f88] tracking-wider uppercase">
              <Folder size={14} className="text-[#c9a24a]" />
              <span>Files</span>
            </div>

            <div className="p-2 space-y-3 font-mono text-xs overflow-y-auto">
              {/* data folder */}
              <div>
                <p className="flex items-center gap-1.5 text-[#a99f88] px-2 py-1 font-semibold">
                  <Folder size={13} className="text-[#c9a24a]" /> data/
                </p>
                <div className="ml-4 space-y-0.5 mt-0.5 border-l border-[#c9a24a]/15 pl-2">
                  <button
                    onClick={() => setActiveFile("Customer.csv")}
                    className={`w-full text-left flex items-center gap-1.5 px-2 py-1 rounded transition ${
                      activeFile === "Customer.csv"
                        ? "bg-[#18202b] text-[#ebcf86]"
                        : "text-[#7b8794] hover:text-[#f0ede6]"
                    }`}
                  >
                    <FileText size={13} /> Customer.csv
                  </button>
                  <button
                    onClick={() => setActiveFile("Loan.csv")}
                    className={`w-full text-left flex items-center gap-1.5 px-2 py-1 rounded transition ${
                      activeFile === "Loan.csv"
                        ? "bg-[#18202b] text-[#ebcf86]"
                        : "text-[#7b8794] hover:text-[#f0ede6]"
                    }`}
                  >
                    <FileText size={13} /> Loan.csv
                  </button>
                  <button
                    onClick={() => setActiveFile("Transaction.csv")}
                    className={`w-full text-left flex items-center gap-1.5 px-2 py-1 rounded transition ${
                      activeFile === "Transaction.csv"
                        ? "bg-[#18202b] text-[#ebcf86]"
                        : "text-[#7b8794] hover:text-[#f0ede6]"
                    }`}
                  >
                    <FileText size={13} /> Transaction.csv
                  </button>
                </div>
              </div>

              {/* scripts folder */}
              <div>
                <p className="flex items-center gap-1.5 text-[#a99f88] px-2 py-1 font-semibold">
                  <Folder size={13} className="text-[#c9a24a]" /> scripts/
                </p>
                <div className="ml-4 space-y-0.5 mt-0.5 border-l border-[#c9a24a]/15 pl-2">
                  <button
                    onClick={() => setActiveFile("analysis.py")}
                    className={`w-full text-left flex items-center gap-1.5 px-2 py-1 rounded transition ${
                      activeFile === "analysis.py"
                        ? "bg-[#18202b] text-[#ebcf86] font-medium"
                        : "text-[#7b8794] hover:text-[#f0ede6]"
                    }`}
                  >
                    <FileCode size={13} className="text-[#c9a24a]" /> analysis.py
                  </button>
                  <button
                    onClick={() => setActiveFile("utils.py")}
                    className={`w-full text-left flex items-center gap-1.5 px-2 py-1 rounded transition ${
                      activeFile === "utils.py"
                        ? "bg-[#18202b] text-[#ebcf86]"
                        : "text-[#7b8794] hover:text-[#f0ede6]"
                    }`}
                  >
                    <FileCode size={13} /> utils.py
                  </button>
                  <button
                    onClick={() => setActiveFile("requirements.txt")}
                    className={`w-full text-left flex items-center gap-1.5 px-2 py-1 rounded transition ${
                      activeFile === "requirements.txt"
                        ? "bg-[#18202b] text-[#ebcf86]"
                        : "text-[#7b8794] hover:text-[#f0ede6]"
                    }`}
                  >
                    <FileText size={13} /> requirements.txt
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Center Pane: Code Editor */}
          <div className="flex-1 flex flex-col min-w-0 bg-[#0d1117]">
            {/* Editor Tab Bar */}
            <div className="h-9 border-b border-[#c9a24a]/15 bg-[#0a0d12] flex items-center px-4">
              <div className="flex items-center gap-2 px-3 py-1 bg-[#0d1117] border-t-2 border-[#c9a24a] text-xs font-mono text-[#ebcf86] rounded-t">
                <FileCode size={13} className="text-[#c9a24a]" />
                <span>{activeFile}</span>
                <span className="text-[10px] text-[#7b8794] ml-1">✕</span>
              </div>
            </div>

            {/* Code Content */}
            <div className="flex-1 relative overflow-auto p-4 font-mono text-xs leading-relaxed text-[#f0ede6] bg-[#0d1117]">
              {activeFile === "analysis.py" ? (
                <textarea
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  spellCheck={false}
                  className="w-full h-full bg-transparent border-none outline-none resize-none font-mono text-xs text-[#ebcf86]/90 selection:bg-[#c9a24a]/30"
                />
              ) : (
                <div className="text-[#a99f88] space-y-2">
                  <p className="text-[#c9a24a] font-cinzel">File: {activeFile}</p>
                  <pre className="bg-[#11161d] p-3 rounded border border-[#c9a24a]/15 overflow-x-auto text-xs text-[#eadfc4]/80">
                    {activeFile === "requirements.txt"
                      ? "pandas>=2.0.0\nnumpy>=1.24.0\nscikit-learn>=1.3.0"
                      : activeFile === "Customer.csv"
                      ? "customer_id,name,vault_number,risk_rating,status\nCUST_001,Harry Potter,687,LOW,ACTIVE\nCUST_002,Bellatrix Lestrange,713,HIGH,FLAGGED\nCUST_003,Lucius Malfoy,493,MEDIUM,ACTIVE\nCUST_004,Morsmordre Holdings,N/A,CRITICAL,SUSPICIOUS"
                      : "/* Data file loaded from Gringotts Archival Department */"}
                  </pre>
                </div>
              )}
            </div>
          </div>

          {/* Right Pane: Question / Notes Tab */}
          <div className="w-80 border-l border-[#c9a24a]/15 bg-[#0a0d12]/90 flex flex-col shrink-0">
            {/* Tabs */}
            <div className="h-9 border-b border-[#c9a24a]/15 flex items-center px-3 gap-2">
              <button
                onClick={() => setRightTab("question")}
                className={`px-3 py-1 rounded text-xs font-cinzel tracking-wider transition ${
                  rightTab === "question"
                    ? "bg-[#18202b] text-[#ebcf86] border border-[#c9a24a]/30 font-medium"
                    : "text-[#a99f88] hover:text-[#f0ede6]"
                }`}
              >
                Question
              </button>
              <button
                onClick={() => setRightTab("notes")}
                className={`px-3 py-1 rounded text-xs font-cinzel tracking-wider transition ${
                  rightTab === "notes"
                    ? "bg-[#18202b] text-[#ebcf86] border border-[#c9a24a]/30 font-medium"
                    : "text-[#a99f88] hover:text-[#f0ede6]"
                }`}
              >
                Notes
              </button>
            </div>

            {/* Tab Body */}
            <div className="flex-1 p-4 flex flex-col justify-between overflow-y-auto text-xs">
              {rightTab === "question" ? (
                <div className="space-y-4">
                  <div className="p-3 rounded bg-[#131820] border border-[#c9a24a]/20">
                    <p className="text-[#ebcf86] font-cinzel font-semibold mb-1">Investigation Objective</p>
                    <p className="font-spectral text-[#eadfc4]/85 leading-relaxed">
                      Identify suspicious borrowers and transactions. Flag transfers routed into Morsmordre Holdings and discover who is manipulating the wizarding ledger.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <label className="text-[11px] font-cinzel text-[#a99f88] block">Your Findings & Notes</label>
                    <textarea
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Enter your analysis and findings here..."
                      className="w-full h-44 p-3 rounded bg-[#11161d] border border-[#c9a24a]/20 text-[#eadfc4] font-spectral text-xs outline-none focus:border-[#c9a24a] resize-none"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-3 font-spectral text-[#eadfc4]/80">
                  <p className="text-[#c9a24a] font-cinzel font-semibold">Investigator&apos;s Field Log</p>
                  <p>• Vault 713 (Lestrange) had irregular 750 G transfers on 3 consecutive full moons.</p>
                  <p>• Shell entity Morsmordre Holdings is not listed on the Ministry&apos;s registered trade register.</p>
                </div>
              )}

              {/* Bottom Actions */}
              <div className="pt-3 border-t border-[#c9a24a]/15 flex items-center justify-between">
                <button className="flex items-center gap-1.5 text-[11px] font-cinzel text-[#a99f88] hover:text-[#ebcf86] transition">
                  <Paperclip size={13} />
                  <span>Attach File</span>
                </button>
                <button
                  onClick={handleSave}
                  className="flex items-center gap-1.5 px-4 py-1.5 rounded bg-[#c9a24a] hover:bg-[#ebcf86] text-[#090c10] text-xs font-cinzel font-semibold transition"
                >
                  <Save size={13} />
                  <span>{saved ? "Saved ✓" : "Save"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Pane: Terminal / Results / Tests */}
        <div className="h-56 bg-[#0a0d12] flex flex-col shrink-0">
          {/* Bottom Tabs */}
          <div className="h-8 border-b border-[#c9a24a]/15 px-4 flex items-center gap-2">
            <button
              onClick={() => setBottomTab("terminal")}
              className={`px-3 py-1 text-xs font-mono transition ${
                bottomTab === "terminal" ? "text-[#ebcf86] border-b-2 border-[#c9a24a]" : "text-[#7b8794]"
              }`}
            >
              Terminal
            </button>
            <button
              onClick={() => setBottomTab("results")}
              className={`px-3 py-1 text-xs font-mono transition ${
                bottomTab === "results" ? "text-[#ebcf86] border-b-2 border-[#c9a24a]" : "text-[#7b8794]"
              }`}
            >
              Results
            </button>
            <button
              onClick={() => setBottomTab("tests")}
              className={`px-3 py-1 text-xs font-mono transition ${
                bottomTab === "tests" ? "text-[#ebcf86] border-b-2 border-[#c9a24a]" : "text-[#7b8794]"
              }`}
            >
              Tests
            </button>
          </div>

          {/* Terminal Content Split */}
          <div className="flex-1 flex overflow-hidden">
            {/* Terminal Console */}
            <div className="flex-1 p-3 font-mono text-xs overflow-y-auto space-y-1 text-[#f0ede6]">
              {terminalOutput.map((line, idx) => (
                <div
                  key={idx}
                  className={
                    line.startsWith("$")
                      ? "text-[#ebcf86] font-semibold"
                      : line.includes("✓")
                      ? "text-[#55c57a]"
                      : line.includes("Morsmordre")
                      ? "text-[#c9a24a]"
                      : "text-[#a99f88]"
                  }
                >
                  {line}
                </div>
              ))}
            </div>

            {/* Tests Panel on the Right */}
            <div className="w-64 border-l border-[#c9a24a]/15 bg-[#0e131a]/60 p-3 flex flex-col justify-between text-xs font-mono">
              <div>
                <p className="text-[11px] font-cinzel text-[#a99f88] uppercase tracking-wider mb-2">Automated Tests</p>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[#55c57a]">
                    <span>Test 1: Ledger Integrity</span>
                    <span className="flex items-center gap-1"><CheckCircle2 size={12} /> Passed</span>
                  </div>
                  <div className="flex items-center justify-between text-[#55c57a]">
                    <span>Test 2: Anomaly Filter</span>
                    <span className="flex items-center gap-1"><CheckCircle2 size={12} /> Passed</span>
                  </div>
                  <div className="flex items-center justify-between text-[#55c57a]">
                    <span>Test 3: Shell Entity Check</span>
                    <span className="flex items-center gap-1"><CheckCircle2 size={12} /> Passed</span>
                  </div>
                </div>
                <p className="mt-2 text-[#55c57a] font-semibold flex items-center gap-1 text-[11px]">
                  <Sparkles size={12} /> All tests passed!
                </p>
              </div>

              <div className="text-[10px] text-[#7b8794] border-t border-[#c9a24a]/10 pt-2 flex items-center justify-between">
                <span>Environment: Gringotts Sandbox</span>
                <span className="text-[#c9a24a]">Python 3.10</span>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
