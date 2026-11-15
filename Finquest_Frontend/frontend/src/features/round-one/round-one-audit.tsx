"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState, memo } from "react";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  Eye,
  FileCode2,
  FileSpreadsheet,
  Film,
  Lightbulb,
  LoaderCircle,
  LogOut,
  Play,
  RotateCcw,
  ScrollText,
  Upload,
  User,
  X,
  BookOpen,
  Paperclip,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { PythonCodeEditor } from "@/features/execution/python-code-editor";
import { useExecutionSession } from "@/features/execution/use-execution-session";
import { ApiError, apiRequest, competitionApi, executionApi } from "@/lib/api/client";
import type { Challenge, RoundSummary, WorkbenchExportedFile } from "@/types/api";
import { ForensicCheatSheet } from "./forensic-cheat-sheet";

interface ExecutionOutput {
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs: number;
  linesPrinted: number;
}

export interface QuestionItem {
  number: number;
  shortTitle: string;
  fullTitle: string;
  prompt: string;
  placeholder: string;
  userAnswer: string;
  userAnswerPart2?: string;
  inputCount?: 1 | 2;
  part1Label?: string;
  part1Placeholder?: string;
  part2Label?: string;
  part2Placeholder?: string;
  status: "resolved" | "current" | "locked";
  thinkingHint: string;
}

const DEFAULT_CHALLENGE_ID = "40000000-0000-0000-0000-000000000001";

export function verifyQuestionAnswer(
  questionNumber: number,
  rawAnswer: string,
  rawAnswerPart2?: string
): { valid: boolean; feedback: string } {
  const ans1 = (rawAnswer || "").trim();
  const ans2 = (rawAnswerPart2 || "").trim();
  if (!ans1 && !ans2) {
    return {
      valid: false,
      feedback: "⚠ Please enter your forensic finding before submitting.",
    };
  }
  const clean1 = ans1.toLowerCase().replace(/[^a-z0-9]/g, "");
  const clean2 = ans2.toLowerCase().replace(/[^a-z0-9]/g, "");
  const combined = `${ans1} ${ans2}`.toLowerCase();

  switch (questionNumber) {
    case 1:
      if (clean1.includes("45") || clean2.includes("45") || combined.includes("forty five") || combined.includes("fortyfive")) {
        return { valid: true, feedback: "✓ Verified: Duplicate transaction count confirmed." };
      }
      return {
        valid: false,
        feedback: "Finding recorded. (Duplicate count does not match expected calculation)",
      };

    case 2:
      if (clean1.includes("30") || clean2.includes("30") || combined.includes("thirty")) {
        return { valid: true, feedback: "✓ Verified: Dropped missing amount rows confirmed." };
      }
      return {
        valid: false,
        feedback: "Finding recorded. (Dropped row count does not match expected calculation)",
      };

    case 3:
      if (clean1.includes("22") || clean2.includes("22") || combined.includes("twenty two") || combined.includes("twentytwo")) {
        return { valid: true, feedback: "✓ Verified: Non-positive amount transactions confirmed." };
      }
      return {
        valid: false,
        feedback: "Finding recorded. (Non-positive count does not match expected calculation)",
      };

    case 4:
      if (clean1.includes("4500") || clean2.includes("4500")) {
        return { valid: true, feedback: "✓ Verified: Reconciliation discrepancy confirmed." };
      }
      return {
        valid: false,
        feedback: "Finding recorded. (Reconciliation discrepancy does not match expected math)",
      };

    case 5: {
      const hasEntity = combined.includes("morsmordre");
      const hasAmount = clean1.includes("3100") || clean2.includes("3100") || combined.includes("3100") || combined.includes("3,100");

      if (hasEntity && hasAmount) {
        return { valid: true, feedback: "✓ Verified: Rogue shell entity and transfer volume confirmed." };
      }
      if (hasEntity && !hasAmount) {
        return { valid: false, feedback: "⚠ Shell company recognized! Please enter the total Galleons transferred into it." };
      }
      if (!hasEntity && hasAmount) {
        return { valid: false, feedback: "⚠ Transfer volume recognized! Please enter the rogue shell company entity name." };
      }
      return {
        valid: false,
        feedback: "Finding recorded. Please ensure both shell entity and transferred amount are provided.",
      };
    }

    case 6: {
      const hasCount = clean1 === "5" || clean2 === "5" || clean1.includes("5") || clean2.includes("5") || combined.includes("five");
      const hasTopVault = clean1.includes("711") || clean2.includes("711") || combined.includes("711");

      if (hasCount && hasTopVault) {
        return { valid: true, feedback: "✓ Verified: Feeder vaults count and top vault contributor confirmed." };
      }
      if (hasCount && !hasTopVault) {
        return { valid: false, feedback: "⚠ Vault count recognized! Please identify which single vault sent the highest total Galleons." };
      }
      if (!hasCount && hasTopVault) {
        return { valid: false, feedback: "⚠ Top contributing vault recognized! Please enter the count of distinct feeder vaults." };
      }
      return {
        valid: false,
        feedback: "Finding recorded. Please ensure both feeder vault count and top vault ID are provided.",
      };
    }

    case 7: {
      const hasBorrower = combined.includes("aethelgard");
      const hasTxCode = clean1.includes("1950") || clean2.includes("1950") || combined.includes("1950") || combined.includes("992") || combined.includes("850");

      if (hasBorrower && hasTxCode) {
        return { valid: true, feedback: "✓ Verified: Round 2 loan applicant and largest transfer code confirmed." };
      }
      if (hasBorrower && !hasTxCode) {
        return { valid: false, feedback: "⚠ Loan applicant recognized! Please enter the transaction code of the largest transfer." };
      }
      if (!hasBorrower && hasTxCode) {
        return { valid: false, feedback: "⚠ Transaction code recognized! Please enter the Round 2 loan applicant entity name." };
      }
      return {
        valid: false,
        feedback: "Finding recorded. Please ensure both loan applicant entity and largest transfer code are provided.",
      };
    }

    default:
      return { valid: true, feedback: "✓ Finding recorded." };
  }
}

const INITIAL_QUESTIONS: QuestionItem[] = [
  {
    number: 1,
    shortTitle: "Question 1",
    fullTitle: "QUESTION 1 OF 7: DUPLICATE LEDGER AUDIT",
    prompt:
      "Inspect the raw ledger (gringotts_ledger_r1.csv). How many duplicate rows share an identical tx_code with an earlier row (i.e., extra copies that must be removed)?",
    placeholder: "",
    userAnswer: "",
    userAnswerPart2: "",
    inputCount: 1,
    status: "current",
    thinkingHint: "",
  },
  {
    number: 2,
    shortTitle: "Question 2",
    fullTitle: "QUESTION 2 OF 7: CORRUPTED AMOUNT SANITIZATION",
    prompt:
      "After removing the duplicate tx_code rows, some rows have missing (NULL/NaN) values in amount_galleons, while others have ' G' text attached (e.g., '145 G'). Strip the ' G' text and drop rows where amount_galleons is missing. How many rows are dropped due to missing (NULL) amounts?",
    placeholder: "",
    userAnswer: "",
    userAnswerPart2: "",
    inputCount: 1,
    status: "locked",
    thinkingHint: "",
  },
  {
    number: 3,
    shortTitle: "Question 3",
    fullTitle: "QUESTION 3 OF 7: ZERO & NEGATIVE AMOUNTS",
    prompt:
      "Gringotts banking rules strictly forbid transaction amounts of 0 or less (amount_galleons <= 0). In your remaining dataset, how many corrupted rows have amount_galleons <= 0? (Remove these rows before proceeding to Q4).",
    placeholder: "",
    userAnswer: "",
    userAnswerPart2: "",
    inputCount: 1,
    status: "locked",
    thinkingHint:
      "Cast amount_galleons to numeric, then filter rows where amount <= 0.",
  },
  {
    number: 4,
    shortTitle: "Question 4",
    fullTitle: "QUESTION 4 OF 7: RECONCILIATION MATH DISCREPANCY",
    prompt:
      "In a valid row, balance_after must equal balance_before + amount_galleons (for 'DEPOSIT') or balance_before - amount_galleons (for 'WITHDRAWAL' and 'TRANSFER'). Across your cleaned rows, what is the total missing gold (in Galleons) across all rows where the recorded balance_after does not match the expected math? (Remove these broken rows after calculating).",
    placeholder: "",
    userAnswer: "",
    userAnswerPart2: "",
    inputCount: 1,
    status: "locked",
    thinkingHint:
      "Reconcile expected vs recorded balance_after by tx_type (Deposit: +amt, Withdrawal/Transfer: -amt) and sum variances.",
  },
  {
    number: 5,
    shortTitle: "Question 5",
    fullTitle: "QUESTION 5 OF 7: THE ROGUE SHELL ENTITY",
    prompt:
      "Standardize counterparty_entity and account_holder (convert to uppercase, replace '_' and '-' with spaces, collapse multiple spaces, and strip leading/trailing whitespace). Which shell company (counterparty_entity) is secretly receiving 'TRANSFER' transactions from multiple dark vaults, and what is the total Galleons transferred into it?",
    placeholder: "",
    userAnswer: "",
    userAnswerPart2: "",
    inputCount: 2,
    part1Label: "Counterparty Entity",
    part1Placeholder: "",
    part2Label: "Total Galleons Transferred",
    part2Placeholder: "",
    status: "locked",
    thinkingHint:
      "Standardize counterparty names (strip, uppercase, replace '-' and '_'), then sum incoming TRANSFER amounts.",
  },
  {
    number: 6,
    shortTitle: "Question 6",
    fullTitle: "QUESTION 6 OF 7: COMPROMISED VAULT FEEDERS",
    prompt:
      "Look at all valid transfers sent into MORSMORDRE HOLDINGS. How many distinct customer vaults (vault_id) funded it, and which single vault_id sent the highest total Galleons?",
    placeholder: "",
    userAnswer: "",
    userAnswerPart2: "",
    inputCount: 2,
    part1Label: "Feeder Vaults Count",
    part1Placeholder: "",
    part2Label: "Top Contributing Vault ID",
    part2Placeholder: "",
    status: "locked",
    thinkingHint:
      "Filter transfers into MORSMORDRE HOLDINGS, count unique vaults, and identify the top contributor.",
  },
  {
    number: 7,
    shortTitle: "Question 7",
    fullTitle: "QUESTION 7 OF 7: THE ROUND 2 TROJAN BORROWER",
    prompt:
      "Now trace where MORSMORDRE HOLDINGS sends its gold (account_holder == 'MORSMORDRE HOLDINGS'). Which Round 2 loan applicant (counterparty_entity) is secretly receiving transfers from MORSMORDRE HOLDINGS, and what is the tx_code of the single largest transfer between them?",
    placeholder: "",
    userAnswer: "",
    userAnswerPart2: "",
    inputCount: 2,
    part1Label: "Counterparty Entity",
    part1Placeholder: "",
    part2Label: "Largest Transfer TX Code",
    part2Placeholder: "",
    status: "locked",
    thinkingHint:
      "Trace outbound transfers from MORSMORDRE HOLDINGS and match counterparty to Round 2 loan applicants.",
  },
  {
    number: 8,
    shortTitle: "Stage 8: Seal",
    fullTitle: "STAGE 8: FINAL CERTIFICATION & SEAL",
    prompt:
      "Review your recorded forensic findings, verify your continuous Python pipeline script, and attach your cleaned dataset (cleaned_ledger.csv) to permanently certify and seal Round 1.",
    placeholder: "",
    userAnswer: "",
    userAnswerPart2: "",
    inputCount: 1,
    status: "locked",
    thinkingHint: "",
  },
];

const MINIMAL_STARTER_CODE = `# Gringotts Forensic Python Workbench
# Master dataset is mounted as: gringotts_ledger_r1.csv
import pandas as pd

# Load master transaction ledger
df = pd.read_csv('gringotts_ledger_r1.csv')
print(f"Loaded {len(df)} transactions from gringotts_ledger_r1.csv")

# Export cleaned forensic ledger
df.to_csv('cleaned_ledger.csv', index=False)
print("Cleaned ledger exported successfully as 'cleaned_ledger.csv'.")
`;

// Isolated timer component so 1-second countdown ticks do NOT re-render the main audit interface
const HeaderTimer = memo(function HeaderTimer({ endsAt }: { endsAt?: string | null }) {
  const [seconds, setSeconds] = useState<number>(() => {
    if (endsAt) {
      const diff = Math.floor((new Date(endsAt).getTime() - Date.now()) / 1000);
      if (diff > 0) return diff;
    }
    return 120 * 60;
  });
  const [timerPaused, setTimerPaused] = useState(false);

  useEffect(() => {
    if (!endsAt) return;
    const diff = Math.max(0, Math.floor((new Date(endsAt).getTime() - Date.now()) / 1000));
    setSeconds(diff);
  }, [endsAt]);

  useEffect(() => {
    let active = true;
    const syncOfficial = () => {
      if (document.visibilityState !== "visible") return;
      competitionApi.officialTimers?.()
        .then((res) => {
          if (!active) return;
          if (typeof res.remaining_seconds === "number") {
            setSeconds(Math.max(0, res.remaining_seconds));
          } else if (res.effective_deadline) {
            const offset = new Date(res.server_time).getTime() - Date.now();
            setSeconds(Math.max(0, Math.floor((new Date(res.effective_deadline).getTime() - (Date.now() + offset)) / 1000)));
          }
          setTimerPaused(res.state === "paused" || res.state === "locked");
        })
        .catch(() => undefined);
    };
    syncOfficial();
    const poll = setInterval(syncOfficial, 12_000);
    return () => {
      active = false;
      clearInterval(poll);
    };
  }, []);

  useEffect(() => {
    if (timerPaused) return;
    const t = setInterval(() => setSeconds((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [timerPaused]);

  const hrs = Math.floor(seconds / 3600);
  const mins = String(Math.floor((seconds % 3600) / 60)).padStart(2, "0");
  const secs = String(seconds % 60).padStart(2, "0");
  const formatted = hrs > 0 ? `${String(hrs).padStart(2, "0")}:${mins}:${secs}` : `${mins}:${secs}`;
  return (
    <div className="r1-timer-text-block">
      <span className="r1-timer-label">{timerPaused ? "TIMER PAUSED:" : "TIME REMAINING:"}</span>
      <span className="r1-timer-digits" id="countdownDisplay">
        {formatted}
      </span>
    </div>
  );
});

export function RoundOneAuditInterface({
  round,
  challenge,
  teamName = "TEAM 14",
  onReplayCinematic,
}: {
  round?: RoundSummary;
  challenge?: Challenge;
  teamName?: string;
  onReplayCinematic?: () => void;
}) {
  const router = useRouter();
  const challengeId = challenge?.id || DEFAULT_CHALLENGE_ID;
  const {
    record: executionRecord,
    result: executionResult,
    error: executionError,
    isActive: executionIsActive,
    run: runExecution,
  } = useExecutionSession(challengeId);

  // Team-scoped storage keys so multiple teams never bleed answers or status on the same browser
  const teamScope = useMemo(() => {
    return (teamName || "default").trim().toLowerCase().replace(/[^a-z0-9]/g, "_");
  }, [teamName]);

  const answersStorageKey = `finquest_r1_answers_${teamScope}_${challengeId}`;
  const workbenchStorageKey = `finquest_r1_pipeline_${teamScope}_${challengeId}`;
  const submittedStorageKey = `finquest_r1_submitted_${teamScope}_${challengeId}`;
  const submittedAtStorageKey = `finquest_r1_submitted_at_${teamScope}_${challengeId}`;

  // Questions State: Only questions with non-empty answers can ever be "resolved"
  const [questions, setQuestions] = useState<QuestionItem[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const cached = localStorage.getItem(answersStorageKey);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (parsed && typeof parsed === "object") {
            const list: QuestionItem[] = INITIAL_QUESTIONS.map((base): QuestionItem => {
              const item = parsed[base.number];
              const userAns = typeof item?.userAnswer === "string" ? item.userAnswer.trim() : "";
              let userAnsPart2 = typeof item?.userAnswerPart2 === "string" ? item.userAnswerPart2.trim() : "";
              if (base.inputCount === 2 && !userAnsPart2 && userAns.includes(" | ")) {
                const parts = userAns.split(" | ");
                const hasA = (parts[0]?.trim() || "").length > 0;
                return {
                  ...base,
                  userAnswer: parts[0]?.trim() || "",
                  userAnswerPart2: parts.slice(1).join(" | ").trim(),
                  status: hasA ? "resolved" : "locked",
                };
              }
              const hasAnswer = userAns.length > 0 || userAnsPart2.length > 0;
              return {
                ...base,
                userAnswer: userAns,
                userAnswerPart2: userAnsPart2,
                status: hasAnswer ? "resolved" : "locked",
              };
            });
            let foundCurrent = false;
            for (let i = 0; i < list.length; i++) {
              if (list[i].status === "resolved") continue;
              if (!foundCurrent) {
                list[i].status = "current";
                foundCurrent = true;
              } else {
                list[i].status = "locked";
              }
            }
            return list;
          }
        }
      } catch {
        // ignore
      }
    }
    return INITIAL_QUESTIONS;
  });

  const [activeStepIndex, setActiveStepIndex] = useState<number>(0);
  const [currentAnswer, setCurrentAnswer] = useState<string>("");
  const [currentAnswerPart2, setCurrentAnswerPart2] = useState<string>("");
  const [saveStatus, setSaveStatus] = useState<string>("");
  const [showHint, setShowHint] = useState<boolean>(false);

  // Submission Lockout State (Strictly scoped to current team)
  const [isSubmitted, setIsSubmitted] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      return localStorage.getItem(submittedStorageKey) === "true";
    } catch {
      return false;
    }
  });
  const [submittedAtTime, setSubmittedAtTime] = useState<string>(() => {
    if (typeof window === "undefined") return "";
    try {
      return localStorage.getItem(submittedAtStorageKey) || "";
    } catch {
      return "";
    }
  });

  // Keep lockout state updated whenever teamScope or storage key changes
  useEffect(() => {
    try {
      const isSub = localStorage.getItem(submittedStorageKey) === "true";
      setIsSubmitted(isSub);
      setSubmittedAtTime(localStorage.getItem(submittedAtStorageKey) || "");
    } catch {
      // ignore
    }
  }, [submittedStorageKey, submittedAtStorageKey]);

  // Python Workbench State (One Single Continuous Pipeline Script for Round 1)
  const [showWorkbench, setShowWorkbench] = useState(false);
  const [workbenchCode, setWorkbenchCode] = useState<string>(() => {
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem(workbenchStorageKey);
      if (stored) {
        if (
          stored.includes("with open('gringotts_ledger_r1.csv', 'r') as f:") ||
          stored.includes("Duplicate transactions identified:") ||
          stored.includes("Build your continuous forensic audit pipeline below:") ||
          stored.includes("Cleaned ledger exported successfully as 'cleaned_ledger.csv'.")
        ) {
          localStorage.setItem(workbenchStorageKey, MINIMAL_STARTER_CODE);
          return MINIMAL_STARTER_CODE;
        }
        return stored;
      }
    }
    return MINIMAL_STARTER_CODE;
  });
  const [workbenchOutput, setWorkbenchOutput] = useState<ExecutionOutput | null>({
    stdout: ">>> Gringotts Python Forensic Workbench Ready\n>>> Click 'Run Code' or press Ctrl+Enter to execute script.",
    stderr: "",
    exitCode: 0,
    durationMs: 0,
    linesPrinted: 2,
  });
  const [workbenchIsRunning, setWorkbenchIsRunning] = useState(false);
  const [workbenchNotice, setWorkbenchNotice] = useState("");
  const [workbenchTab, setWorkbenchTab] = useState<"console" | "dataset">("console");
  const [generatedEvidenceCsv, setGeneratedEvidenceCsv] = useState<{
    filename: string;
    rowCount: number;
    content: string;
  } | null>(null);
  const [exportedCsvFiles, setExportedCsvFiles] = useState<WorkbenchExportedFile[]>([]);
  const processedExecutionRef = useRef<string | null>(null);

  useEffect(() => {
    if (!executionError) return;
    const timer = window.setTimeout(() => {
      setWorkbenchOutput({
        stdout: "",
        stderr: executionError,
        exitCode: 1,
        durationMs: 0,
        linesPrinted: 0,
      });
      setWorkbenchIsRunning(false);
      setWorkbenchTab("console");
    }, 0);
    return () => window.clearTimeout(timer);
  }, [executionError]);

  useEffect(() => {
    if (!executionResult || processedExecutionRef.current === executionResult.execution_id) return;
    processedExecutionRef.current = executionResult.execution_id;
    const timer = window.setTimeout(() => {
      setWorkbenchOutput({
        stdout: executionResult.stdout,
        stderr: executionResult.stderr,
        exitCode: executionResult.exit_code ?? 1,
        durationMs: executionResult.duration_ms,
        linesPrinted: executionResult.stdout ? executionResult.stdout.split("\n").length : 0,
      });
      setWorkbenchIsRunning(false);
      setWorkbenchTab("console");
    }, 0);

    const cleaned = executionResult.artifacts.find(
      (artifact) => artifact.filename.toLowerCase() === "cleaned_ledger.csv" || artifact.filename.toLowerCase().endsWith(".csv"),
    );
    if (!cleaned || !executionRecord) return () => window.clearTimeout(timer);

    void executionApi.artifactDownload(executionRecord.execution_id, cleaned.id)
      .then((link) => fetch(link.url))
      .then((response) => {
        if (!response.ok) throw new Error("Generated evidence could not be downloaded.");
        return response.text();
      })
      .then((content) => {
        const rowCount = Math.max(0, content.trim().split("\n").length - 1);
        setGeneratedEvidenceCsv({ filename: cleaned.filename, rowCount, content });
        setExportedCsvFiles([
          {
            filename: cleaned.filename,
            media_type: "text/csv",
            size_bytes: cleaned.size_bytes,
            sha256: cleaned.sha256,
            row_count: rowCount,
            content,
          },
        ]);
        setWorkbenchNotice(`Cleaned CSV ready: ${cleaned.filename} (${rowCount} rows). Download it below.`);
      })
      .catch((reason: unknown) => {
        setWorkbenchNotice(
          reason instanceof Error ? reason.message : "Generated evidence could not be downloaded.",
        );
      });
    return () => window.clearTimeout(timer);
  }, [executionRecord, executionResult]);

  // Modals & Upload State
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);
  const [isCheatSheetOpen, setIsCheatSheetOpen] = useState(false);
  const [isCompletionOpen, setIsCompletionOpen] = useState(false);
  const [isTeamProfileOpen, setIsTeamProfileOpen] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [isSubmittingFinal, setIsSubmittingFinal] = useState(false);

  const handleSignOut = async () => {
    setIsSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
    } catch {
      // ignore
    }
    router.replace("/login");
    router.refresh();
  };
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [uploadedScriptFile, setUploadedScriptFile] = useState<File | null>(null);
  const [uploadStatus, setUploadStatus] = useState<string>("");
  const [remainingSeconds, setRemainingSeconds] = useState<number>(7200);
  const [validationFeedback, setValidationFeedback] = useState<{
    type: "error" | "success";
    message: string;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const stage8FileInputRef = useRef<HTMLInputElement>(null);
  const pipelineFileInputRef = useRef<HTMLInputElement>(null);
  const workbenchCsvInputRef = useRef<HTMLInputElement>(null);
  const answerInputId = useId();

  // Safely clamped activeStepIndex and activeQuestion — GUARANTEED never undefined
  const safeStepIndex = Math.max(0, Math.min(activeStepIndex, questions.length - 1));
  const activeQuestion: QuestionItem = questions[safeStepIndex] ?? INITIAL_QUESTIONS[safeStepIndex] ?? INITIAL_QUESTIONS[0];

  // Check if team already finalized submission on server & register round start
  useEffect(() => {
    let cancelled = false;
    async function checkServerSubmission() {
      try {
        const data = await apiRequest<{
          submissions: Array<{
            id: string;
            status: string;
            submitted_at?: string;
            finalized_at?: string;
            challenge_id: string;
            structured_answer?: Record<string, string>;
          }>;
          drafts?: Array<{
            id: string;
            challenge_id: string;
            code?: string;
            structured_answer?: Record<string, string>;
          }>;
        }>("/submissions");
        if (cancelled) return;
        const normalizedTarget = challengeId.toLowerCase().trim();
        const existing = data.submissions?.find((s) => {
          const sChallenge = String(s.challenge_id || "").toLowerCase().trim();
          return (
            (sChallenge === normalizedTarget || sChallenge.startsWith("40000000")) &&
            (s.status === "submitted" || !s.status || Boolean(s.submitted_at) || Boolean(s.finalized_at))
          );
        });
        if (existing) {
          setIsSubmitted(true);
          const rawTime = existing.finalized_at || existing.submitted_at || new Date().toISOString();
          const formatted = new Date(rawTime).toLocaleString();
          setSubmittedAtTime(formatted);
          try {
            localStorage.setItem(submittedStorageKey, "true");
            localStorage.setItem(submittedAtStorageKey, formatted);
            localStorage.setItem(`finquest_r1_submitted_${challengeId}`, "true");
            localStorage.setItem(`finquest_r1_submitted_at_${challengeId}`, formatted);
          } catch {
            // ignore
          }
          setQuestions((prev) =>
            prev.map((q) => {
              const serverAns = existing.structured_answer?.[`q${q.number}_answer`];
              const serverPart2 = existing.structured_answer?.[`q${q.number}_answer_part2`] || existing.structured_answer?.[`q${q.number}_part2`];
              let effectiveAns = typeof serverAns === "string" && serverAns.trim().length > 0 ? serverAns.trim() : q.userAnswer;
              let effectivePart2 = typeof serverPart2 === "string" && serverPart2.trim().length > 0 ? serverPart2.trim() : (q.userAnswerPart2 || "");
              if (q.inputCount === 2 && !effectivePart2 && effectiveAns.includes(" | ")) {
                const parts = effectiveAns.split(" | ");
                effectiveAns = parts[0]?.trim() || "";
                effectivePart2 = parts.slice(1).join(" | ").trim();
              }
              return {
                ...q,
                status: "resolved",
                userAnswer: effectiveAns,
                userAnswerPart2: effectivePart2,
              };
            })
          );
        } else {
          setIsSubmitted(false);
          setSubmittedAtTime("");
          try {
            localStorage.removeItem(submittedStorageKey);
            localStorage.removeItem(submittedAtStorageKey);
            localStorage.removeItem(`finquest_r1_submitted_${challengeId}`);
            localStorage.removeItem(`finquest_r1_submitted_at_${challengeId}`);
          } catch {
            // ignore
          }

          // Restore draft answers from server if present
          const draft = data.drafts?.find((d) => {
            const dChallenge = String(d.challenge_id || "").toLowerCase().trim();
            return dChallenge === normalizedTarget || dChallenge.startsWith("40000000");
          });
          if (draft?.structured_answer && Object.keys(draft.structured_answer).length > 0) {
            setQuestions((prev) => {
              const mapped: QuestionItem[] = prev.map((q): QuestionItem => {
                const draftAns = draft.structured_answer?.[`q${q.number}_answer`];
                const draftPart2 = draft.structured_answer?.[`q${q.number}_answer_part2`] || draft.structured_answer?.[`q${q.number}_part2`];
                let effectiveAns = typeof draftAns === "string" && draftAns.trim().length > 0 ? draftAns.trim() : q.userAnswer;
                let effectivePart2 = typeof draftPart2 === "string" && draftPart2.trim().length > 0 ? draftPart2.trim() : (q.userAnswerPart2 || "");
                if (q.inputCount === 2 && !effectivePart2 && effectiveAns.includes(" | ")) {
                  const parts = effectiveAns.split(" | ");
                  effectiveAns = parts[0]?.trim() || "";
                  effectivePart2 = parts.slice(1).join(" | ").trim();
                }
                const hasAns = (effectiveAns && effectiveAns.trim().length > 0) || (effectivePart2 && effectivePart2.trim().length > 0);
                return {
                  ...q,
                  userAnswer: effectiveAns,
                  userAnswerPart2: effectivePart2,
                  status: hasAns ? "resolved" : "locked",
                };
              });
              let foundCurrent = false;
              for (let i = 0; i < mapped.length; i++) {
                if (mapped[i].status === "resolved") continue;
                if (!foundCurrent) {
                  mapped[i].status = "current";
                  foundCurrent = true;
                } else {
                  mapped[i].status = "locked";
                }
              }
              return mapped;
            });
          }
          if (draft?.code && typeof draft.code === "string" && draft.code.trim().length > 40) {
            setWorkbenchCode(draft.code);
          }
        }
      } catch {
        // offline or unauthenticated fallback
      }
    }
    void checkServerSubmission();
    return () => {
      cancelled = true;
    };
  }, [challengeId, answersStorageKey, submittedStorageKey, submittedAtStorageKey]);

  // Persist answers state to team-scoped local storage
  useEffect(() => {
    try {
      const answersMap: Record<number, { userAnswer: string; userAnswerPart2?: string; status: string }> = {};
      questions.forEach((q) => {
        answersMap[q.number] = { userAnswer: q.userAnswer, userAnswerPart2: q.userAnswerPart2, status: q.status };
      });
      localStorage.setItem(answersStorageKey, JSON.stringify(answersMap));
    } catch {
      // ignore
    }
  }, [questions, answersStorageKey]);

  // Persist workbench code to team-scoped local storage (debounced to eliminate typing lag)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(workbenchStorageKey, workbenchCode);
      } catch {
        // ignore
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [workbenchCode, workbenchStorageKey]);

  // Sync active question input value when switching steps
  useEffect(() => {
    const timer = window.setTimeout(() => {
      let ans1 = activeQuestion?.userAnswer || "";
      let ans2 = activeQuestion?.userAnswerPart2 || "";
      if (activeQuestion?.inputCount === 2 && !ans2 && ans1.includes(" | ")) {
        const parts = ans1.split(" | ");
        ans1 = parts[0]?.trim() || "";
        ans2 = parts.slice(1).join(" | ").trim();
      }
      setCurrentAnswer(ans1);
      setCurrentAnswerPart2(ans2);
      setSaveStatus("");
      setShowHint(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [safeStepIndex, activeQuestion]);

  // Audio feedback
  const playSound = useCallback((type: "validate" | "seal" | "error") => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx();
      if (audioCtxRef.current.state === "suspended") void audioCtxRef.current.resume();
      const ctx = audioCtxRef.current;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      if (type === "validate") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(330, now + 0.14);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      } else if (type === "error") {
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(140, now);
        osc.frequency.linearRampToValueAtTime(75, now + 0.18);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      } else {
        osc.type = "sine";
        osc.frequency.setValueAtTime(135, now);
        osc.frequency.exponentialRampToValueAtTime(55, now + 0.22);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      }

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.25);
    } catch {
      // ignore
    }
  }, []);

  // Lightweight, throttled dust particles (capped at 30fps with only 12 motes to eliminate CPU/GPU lag)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId: number;
    let lastTick = 0;
    const motes = Array.from({ length: 12 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: Math.random() * 1.2 + 0.5,
      vx: (Math.random() - 0.5) * 0.00015,
      vy: -Math.random() * 0.00025 - 0.00008,
      alpha: Math.random() * 0.4 + 0.15,
    }));

    function resize() {
      if (!canvas) return;
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    }
    resize();
    window.addEventListener("resize", resize);

    function loop(now: number) {
      if (document.hidden) {
        animId = requestAnimationFrame(loop);
        return;
      }
      if (now - lastTick < 33) {
        animId = requestAnimationFrame(loop);
        return;
      }
      lastTick = now;

      if (!canvas || !ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const w = canvas.width;
      const h = canvas.height;

      motes.forEach((m) => {
        m.x += m.vx;
        m.y += m.vy;
        if (m.y < 0) m.y = 1;
        if (m.x < 0) m.x = 1;
        if (m.x > 1) m.x = 0;

        ctx.fillStyle = `rgba(248, 207, 106, ${m.alpha})`;
        ctx.beginPath();
        ctx.arc(m.x * w, m.y * h, m.r, 0, Math.PI * 2);
        ctx.fill();
      });

      animId = requestAnimationFrame(loop);
    }
    animId = requestAnimationFrame(loop);

    return () => {
      window.removeEventListener("resize", resize);
      cancelAnimationFrame(animId);
    };
  }, []);

  // Download raw dataset
  function handleDownloadCSV() {
    playSound("validate");
    const a = document.createElement("a");
    a.href = "/assets/round-1/gringotts_ledger_r1.csv";
    a.download = "gringotts_ledger_r1.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  // Handle Evidence file upload
  async function handleFileUpload(files: FileList | null) {
    if (isSubmitted) return;
    if (!files || !files[0]) return;
    const file = files[0];
    setUploadedFile(file);
    playSound("seal");
    setUploadStatus("Attaching evidence to team docket...");

    try {
      const formData = new FormData();
      formData.set("file", file);
      await apiRequest(`/submissions/${challengeId}/files`, { method: "POST", body: formData });
      setUploadStatus(`✓ ${file.name} attached to vault.`);
    } catch {
      setUploadStatus(`Locally attached: ${file.name}`);
    }
  }

  // Attach CSV generated in Workbench to Stage 8
  async function handleAttachGeneratedCsv() {
    if (!generatedEvidenceCsv || isSubmitted) return;
    const blob = new Blob([generatedEvidenceCsv.content], { type: "text/csv;charset=utf-8;" });
    const file = new File([blob], "cleaned_ledger.csv", { type: "text/csv" });
    setUploadedFile(file);
    playSound("seal");
    setWorkbenchNotice(`✓ Generated cleaned_ledger.csv (${generatedEvidenceCsv.rowCount} rows) attached as Stage 8 Evidence!`);

    try {
      const formData = new FormData();
      formData.set("file", file);
      await apiRequest(`/submissions/${challengeId}/files`, { method: "POST", body: formData });
      setUploadStatus(`✓ cleaned_ledger.csv (${generatedEvidenceCsv.rowCount} rows) attached to vault.`);
    } catch {
      setUploadStatus(`Locally attached: cleaned_ledger.csv (${generatedEvidenceCsv.rowCount} rows)`);
    }
  }

  // Handle local Python script upload from computer (.py)
  function handleScriptUpload(files: FileList | null) {
    if (!files || files.length === 0 || isSubmitted) return;
    const file = files[0];
    setUploadedScriptFile(file);
    const reader = new FileReader();
    reader.onload = (e) => {
      const content = String(e.target?.result ?? "");
      if (content.trim()) {
        setWorkbenchCode(content);
        playSound("validate");
        const lines = content.trim().split("\n").length;
        setSaveStatus(`✓ Attached local script: ${file.name} (${lines} lines · ${Math.round(file.size / 1024 || 1)} KB).`);
        void saveDraftAsync(questions, content);
      }
    };
    reader.readAsText(file);
  }



  // Save draft to backend (AWAITED to avoid race conditions)
  async function saveDraftAsync(updatedQuestions: QuestionItem[], overrideCode?: string): Promise<boolean> {
    const structured: Record<string, unknown> = {};
    updatedQuestions.forEach((q) => {
      if (q.inputCount === 2) {
        const combined = q.userAnswerPart2 ? `${q.userAnswer} | ${q.userAnswerPart2}` : q.userAnswer;
        structured[`q${q.number}_answer`] = combined;
        structured[`q${q.number}_part1`] = q.userAnswer;
        structured[`q${q.number}_part2`] = q.userAnswerPart2 || "";
        structured[`q${q.number}_answer_part2`] = q.userAnswerPart2 || "";
      } else {
        structured[`q${q.number}_answer`] = q.userAnswer;
      }
    });
    if (typeof remainingSeconds === "number") {
      structured["remaining_seconds"] = remainingSeconds;
    }
    structured["client_timestamp"] = new Date().toISOString();

    try {
      await apiRequest(`/submissions/${challengeId}/draft`, {
        method: "PUT",
        body: JSON.stringify({
          code: overrideCode !== undefined ? overrideCode : (workbenchCode || undefined),
          structured_answer: structured,
        }),
      });
      return true;
    } catch {
      // offline / mock fallback
      return false;
    }
  }

  // SUBMIT FINDING & ADVANCE (Records finding into dossier and unlocks next stage)
  async function handleRecordFinding() {
    if (isSubmitted) return;
    const val = currentAnswer.trim();
    const val2 = currentAnswerPart2.trim();
    if (!val && !val2) {
      playSound("error");
      setValidationFeedback({
        type: "error",
        message: "⚠ Please enter your forensic finding before submitting.",
      });
      return;
    }

    const verification = verifyQuestionAnswer(questions[safeStepIndex].number, val, val2);
    if (verification.valid) {
      playSound("validate");
      setValidationFeedback({
        type: "success",
        message: verification.feedback,
      });
      setSaveStatus(verification.feedback);
    } else {
      playSound("seal");
      setValidationFeedback(null);
      setSaveStatus("Finding recorded into team docket.");
    }

    const updated = [...questions];
    updated[safeStepIndex] = {
      ...updated[safeStepIndex],
      userAnswer: val,
      userAnswerPart2: val2,
      status: "resolved",
    };

    const nextIdx = Math.min(questions.length - 1, safeStepIndex + 1);
    if (updated[nextIdx].status === "locked") {
      updated[nextIdx] = {
        ...updated[nextIdx],
        status: "current",
      };
    }

    setQuestions(updated);
    setActiveStepIndex(nextIdx);
    void saveDraftAsync(updated);
  }

  // Move to next question instantly, saving any in-progress answers
  async function handleRecordAndAdvance() {
    if (isSubmitted) {
      setActiveStepIndex((prev) => Math.min(questions.length - 1, prev + 1));
      return;
    }

    const nextIdx = Math.min(questions.length - 1, safeStepIndex + 1);
    const val = currentAnswer.trim();
    const val2 = currentAnswerPart2.trim();

    // Check if next question is locked and current question is not resolved
    if (questions[nextIdx].status === "locked" && !val && !val2 && questions[safeStepIndex].status !== "resolved") {
      playSound("error");
      setValidationFeedback({
        type: "error",
        message: `🔒 Stage ${questions[nextIdx].number === 8 ? "8 (Seal)" : questions[nextIdx].number} is locked. Complete Question ${questions[safeStepIndex].number} before advancing.`,
      });
      return;
    }

    if (val || val2) {
      const verification = verifyQuestionAnswer(questions[safeStepIndex].number, val, val2);
      if (verification.valid) {
        playSound("validate");
        setValidationFeedback({
          type: "success",
          message: verification.feedback,
        });
      } else {
        playSound("seal");
        setValidationFeedback(null);
      }

      const updated = [...questions];
      updated[safeStepIndex] = {
        ...updated[safeStepIndex],
        userAnswer: val,
        userAnswerPart2: val2,
        status: "resolved",
      };

      if (updated[nextIdx].status === "locked") {
        updated[nextIdx] = {
          ...updated[nextIdx],
          status: "current",
        };
      }

      setQuestions(updated);
      setActiveStepIndex(nextIdx);
      void saveDraftAsync(updated);
      return;
    }

    // Advance to next question if unlocked
    playSound("validate");
    setValidationFeedback(null);
    const updated = [...questions];
    if (updated[nextIdx].status === "locked") {
      updated[nextIdx] = {
        ...updated[nextIdx],
        status: "current",
      };
      setQuestions(updated);
    }
    setActiveStepIndex(nextIdx);
  }

  function handleSelectStep(idx: number) {
    const targetIdx = Math.max(0, Math.min(idx, questions.length - 1));
    if (isSubmitted) {
      setActiveStepIndex(targetIdx);
      return;
    }

    const targetQ = questions[targetIdx];
    // Check if clicked question is locked
    if (targetQ.status === "locked") {
      playSound("error");
      setValidationFeedback({
        type: "error",
        message: `🔒 Stage ${targetQ.number === 8 ? "8 (Seal)" : targetQ.number} is locked. You cannot jump ahead until previous stages are recorded.`,
      });
      return;
    }

    // If leaving with typed text, record it
    const val = currentAnswer.trim();
    const val2 = currentAnswerPart2.trim();
    const updated = [...questions];
    if (val || val2) {
      updated[safeStepIndex] = {
        ...updated[safeStepIndex],
        userAnswer: val,
        userAnswerPart2: val2,
        status: "resolved",
      };
      void saveDraftAsync(updated);
    }

    setQuestions(updated);
    setValidationFeedback(null);
    setActiveStepIndex(targetIdx);
  }

  // FINAL SEAL & SUBMIT (Once only, no duplicates)
  async function handleFinalSealAndSubmit() {
    if (isSubmitted) return;

    setIsSubmittingFinal(true);
    setSaveStatus("Saving final audit and certifying ledger...");
    playSound("seal");

    try {
      // 1. Await draft save first (with single official workbenchCode)
      await saveDraftAsync(questions);

      // 2. Finalize submission with valid UUID idempotency key
      const idempotencyKey = crypto.randomUUID();

      await apiRequest(`/submissions/${challengeId}/finalize`, {
        method: "POST",
        body: JSON.stringify({ idempotency_key: idempotencyKey }),
      });

      // 3. Mark submitted and permanently lock
      setIsSubmitted(true);
      const timeStr = new Date().toLocaleString();
      setSubmittedAtTime(timeStr);
      try {
        localStorage.setItem(submittedStorageKey, "true");
        localStorage.setItem(submittedAtStorageKey, timeStr);
        localStorage.setItem(`finquest_r1_submitted_${challengeId}`, "true");
        localStorage.setItem(`finquest_r1_submitted_at_${challengeId}`, timeStr);
      } catch {
        // ignore
      }
      setQuestions((prev) => prev.map((q) => ({ ...q, status: "resolved" })));
      setSaveStatus("✓ Official audit sealed and certified in Gringotts vaults.");
      setIsCompletionOpen(true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (
        msg.includes("already been sealed") ||
        msg.includes("already submitted") ||
        msg.includes("Multiple submissions") ||
        msg.includes("forbidden") ||
        msg.includes("duplicate") ||
        msg.includes("Finalized")
      ) {
        setIsSubmitted(true);
        const timeStr = new Date().toLocaleString();
        setSubmittedAtTime(timeStr);
        try {
          localStorage.setItem(submittedStorageKey, "true");
          localStorage.setItem(submittedAtStorageKey, timeStr);
          localStorage.setItem(`finquest_r1_submitted_${challengeId}`, "true");
          localStorage.setItem(`finquest_r1_submitted_at_${challengeId}`, timeStr);
        } catch {
          // ignore
        }
        setQuestions((prev) => prev.map((q) => ({ ...q, status: "resolved" })));
        setSaveStatus("Notice: Audit has already been officially submitted and sealed.");
        setIsCompletionOpen(true);
      } else {
        setSaveStatus(`Submission error: ${msg}`);
      }
    } finally {
      setIsSubmittingFinal(false);
    }
  }

  // =========================================================================
  // PYTHON WORKBENCH
  // =========================================================================

  function openWorkbench() {
    setWorkbenchNotice("");
    setShowWorkbench(true);
  }

  async function handleRunCode() {
    if (workbenchIsRunning) return;
    if (!workbenchCode.trim()) {
      setWorkbenchNotice("Enter Python code before executing.");
      return;
    }
    setWorkbenchIsRunning(true);
    setWorkbenchNotice("");
    playSound("validate");
    try {
      const inline = await executionApi.workbenchRun({
        challenge_id: challengeId,
        source_code: workbenchCode,
        dataset_ids: challenge?.dataset_id ? [challenge.dataset_id] : [],
      });
      setWorkbenchOutput({
        stdout: inline.stdout || (inline.exit_code === 0 ? "(Script executed with exit code 0 and no stdout output)" : ""),
        stderr: inline.stderr,
        exitCode: inline.exit_code ?? (inline.status === "succeeded" ? 0 : 1),
        durationMs: inline.duration_ms,
        linesPrinted: inline.stdout ? inline.stdout.split("\n").length : 0,
      });
      setWorkbenchTab("console");
      const csvExports = (inline.exported_files ?? []).filter(
        (f) => f.filename.toLowerCase().endsWith(".csv") || f.media_type === "text/csv",
      );
      if (csvExports.length > 0) {
        setExportedCsvFiles(csvExports);
        const preferred =
          csvExports.find((f) => f.filename.toLowerCase() === "cleaned_ledger.csv") ?? csvExports[0];
        setGeneratedEvidenceCsv({
          filename: preferred.filename,
          rowCount: preferred.row_count,
          content: preferred.content,
        });
        setWorkbenchNotice(
          `Cleaned CSV generated: ${preferred.filename} (${preferred.row_count} rows · ${Math.max(1, Math.round(preferred.size_bytes / 1024))} KB). Click 'Attach Cleaned CSV to Stage 8' to attach!`,
        );
      }
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 404) {
        try {
          await runExecution(workbenchCode, challenge?.dataset_id ? [challenge.dataset_id] : []);
          return;
        } catch (fallbackErr: unknown) {
          const fallbackMsg = fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr);
          setWorkbenchOutput({
            stdout: "",
            stderr: `Execution error: ${fallbackMsg}`,
            exitCode: 1,
            durationMs: 0,
            linesPrinted: 0,
          });
          return;
        }
      }
      const msg = err instanceof Error ? err.message : String(err);
      setWorkbenchOutput({
        stdout: "",
        stderr: `Execution error: ${msg}`,
        exitCode: 1,
        durationMs: 0,
        linesPrinted: 0,
      });
    } finally {
      setWorkbenchIsRunning(false);
    }
  }

  function handleDownloadExportedCsv(file?: { filename: string; content: string }) {
    const target = file ?? generatedEvidenceCsv;
    if (!target) return;
    playSound("validate");
    const blob = new Blob([target.content], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = target.filename || "cleaned_ledger.csv";
    document.body.appendChild(a);
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setWorkbenchNotice(`Downloaded ${target.filename} to your computer.`);
  }

  function handleResetStarter() {
    setWorkbenchCode(MINIMAL_STARTER_CODE);
    try {
      localStorage.setItem(workbenchStorageKey, MINIMAL_STARTER_CODE);
    } catch {}
    setWorkbenchNotice("Clean workbench template restored.");
  }

  async function handleSaveWorkbenchCode() {
    playSound("validate");
    setWorkbenchNotice("Saving pipeline script to team audit docket...");
    const ok = await saveDraftAsync(questions);
    if (ok) {
      setWorkbenchNotice("✓ Python pipeline script saved to team draft!");
    } else {
      setWorkbenchNotice("✓ Saved locally in browser.");
    }
  }

  const pipelineLinesCount = useMemo(() => {
    return workbenchCode.trim() ? workbenchCode.split("\n").length : 0;
  }, [workbenchCode]);

  return (
    <div className="round-one-audit-root">
      {/* 1. Subterranean Magical Library Background (Clean 2560x1440 HD, zero UI text) */}
      <div className="r1-archive-environment" aria-hidden="true" />

      {/* Floating Golden Dust Particles Canvas (Lightweight & Throttled) */}
      <canvas ref={canvasRef} className="r1-dust-canvas" aria-hidden="true" />

      {/* 2. Top Header Bar: Clean "FINQUEST ROUND 1: THE CURSED LEDGER AUDIT" */}
      <header className="r1-top-header">
        <div className="r1-header-left">
          <Link href="/dashboard" className="r1-crest-link" title="Return to Vault Dashboard">
            <div className="r1-crest-container">
              <svg viewBox="0 0 64 68" width="100%" height="100%" aria-hidden="true">
                <defs>
                  <linearGradient id="crestGoldR1" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#fbe094" />
                    <stop offset="50%" stopColor="#d49b38" />
                    <stop offset="100%" stopColor="#6e4c16" />
                  </linearGradient>
                </defs>
                <path
                  d="M32 4 C14 4 6 15 6 32 C6 50 18 62 32 66 C46 62 58 50 58 32 C58 15 50 4 32 4 Z"
                  fill="#151b24"
                  stroke="url(#crestGoldR1)"
                  strokeWidth="2.5"
                />
                <circle cx="32" cy="34" r="21" fill="none" stroke="url(#crestGoldR1)" strokeWidth="1.2" />
                <text
                  x="32"
                  y="40"
                  textAnchor="middle"
                  fill="#fbe094"
                  fontFamily="Cinzel, serif"
                  fontWeight="800"
                  fontSize="11"
                >
                  G
                </text>
                <path d="M12 58 Q32 65 52 58 L49 63 Q32 68 15 63 Z" fill="url(#crestGoldR1)" />
              </svg>
            </div>
          </Link>

          <div>
            <h1 className="r1-brand-main-title">
              <span className="r1-large-brand">FINQUEST</span> ROUND 1: THE CURSED LEDGER AUDIT
            </h1>
          </div>
        </div>

        <div className="r1-header-right-cluster">
          {/* Live Countdown Timer (Isolated to avoid re-rendering entire page) */}
          <div className="r1-timer-cluster">
            <HeaderTimer endsAt={round?.ends_at} />

            <div className="r1-hourglass-badge" title="Gringotts Audit Sandglass">
              <svg viewBox="0 0 64 68" width="100%" height="100%" style={{ transform: "rotate(14deg)" }} aria-hidden="true">
                <defs>
                  <radialGradient id="tealSandGlowR1" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#8ff7e8" />
                    <stop offset="55%" stopColor="#38b2a3" />
                    <stop offset="100%" stopColor="#144944" stopOpacity="0" />
                  </radialGradient>
                  <linearGradient id="brassFrameR1" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#fce29c" />
                    <stop offset="50%" stopColor="#c99135" />
                    <stop offset="100%" stopColor="#6e4810" />
                  </linearGradient>
                </defs>
                <circle cx="32" cy="34" r="28" fill="rgba(16, 42, 40, 0.55)" stroke="url(#brassFrameR1)" strokeWidth="2.5" />
                <circle cx="32" cy="34" r="24" fill="url(#tealSandGlowR1)" opacity="0.45" />
                <rect x="17" y="10" width="30" height="4.5" rx="2" fill="url(#brassFrameR1)" stroke="#1a1208" strokeWidth="1" />
                <rect x="17" y="53.5" width="30" height="4.5" rx="2" fill="url(#brassFrameR1)" stroke="#1a1208" strokeWidth="1" />
                <line x1="20" y1="14" x2="20" y2="54" stroke="url(#brassFrameR1)" strokeWidth="2.5" />
                <line x1="44" y1="14" x2="44" y2="54" stroke="url(#brassFrameR1)" strokeWidth="2.5" />
                <path d="M22 15 C22 26 30 31 32 34 C34 31 42 26 42 15 Z" fill="rgba(143, 247, 232, 0.18)" stroke="#9be7dc" strokeWidth="1.3" />
                <path d="M22 53 C22 42 30 37 32 34 C34 37 42 42 42 53 Z" fill="rgba(143, 247, 232, 0.18)" stroke="#9be7dc" strokeWidth="1.3" />
                <path d="M25 22 C26 27 30 31 32 33 C34 31 38 27 39 22 Z" fill="#7ce8d8" />
                <line x1="32" y1="33" x2="32" y2="51" stroke="#9ffcf0" strokeWidth="1.8" strokeDasharray="2 2" />
                <path d="M24 52 C26 46 29 44 32 44 C35 44 38 46 40 52 Z" fill="#6ad9c8" />
              </svg>
            </div>
          </div>

          {/* Team Tag, Download CSV, Cheat Sheet, Story and Python Workbench Toggle */}
          <div className="r1-team-download-block">
            <div className="r1-team-label-row">
              <button
                type="button"
                className="r1-team-name-tag r1-team-profile-trigger"
                onClick={() => setIsTeamProfileOpen(true)}
                title="View Investigator Unit Profile & Sign Out"
                style={{
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  background: "rgba(35, 27, 20, 0.85)",
                  border: "1px solid rgba(212, 175, 55, 0.45)",
                  borderRadius: "4px",
                  padding: "4px 10px",
                  color: "#faeccd",
                  fontFamily: "var(--r1-font-mono)",
                  fontSize: "0.82rem",
                  letterSpacing: "0.05em",
                  transition: "all 0.15s ease",
                }}
              >
                <User size={13} style={{ color: "#f8cf6a" }} />
                <span>{teamName}</span>
              </button>
            </div>

            <div className="r1-header-btn-group">
              {onReplayCinematic && (
                <button
                  type="button"
                  className="r1-workbench-toggle-btn"
                  style={{ background: "rgba(212, 175, 55, 0.18)", borderColor: "#d4af37", color: "#faeccd" }}
                  onClick={onReplayCinematic}
                  title="Replay Round 1 Cinematic Prologue"
                >
                  <Film size={13} strokeWidth={2.2} />
                  <span>Story</span>
                </button>
              )}

              <button
                type="button"
                className="r1-header-download-btn"
                onClick={handleDownloadCSV}
                title="Download gringotts_ledger_r1.csv"
              >
                <Download size={13} strokeWidth={2.5} />
                <span>DOWNLOAD CSV</span>
              </button>

              <button
                type="button"
                className="r1-workbench-toggle-btn"
                style={{ background: "rgba(184, 134, 42, 0.22)", borderColor: "#d4af37", color: "#faeccd" }}
                onClick={() => setIsCheatSheetOpen(true)}
                title="Open Gringotts Forensic Cheat Sheet (Python / Pandas / NumPy Archives)"
              >
                <BookOpen size={13} strokeWidth={2.2} />
                <span>Cheat Sheet</span>
              </button>

              <button
                type="button"
                className="r1-workbench-toggle-btn"
                onClick={openWorkbench}
                title="Open Python Forensic Workbench"
              >
                <Code2 size={13} strokeWidth={2.2} />
                <span>Python Workbench</span>
              </button>

              <Link href="/dashboard" className="r1-back-dashboard-link" title="Return to Dashboard">
                <ArrowLeft size={12} style={{ display: "inline", verticalAlign: "middle", marginRight: "3px" }} />
                Vault
              </Link>
            </div>
          </div>
        </div>
      </header>

      {/* 3. Short, Crisp 8-Stage Stepper Bar: "Question 1", "Question 2", ..., "Stage 8: Seal" */}
      <nav className="r1-stepper-section" aria-label="Audit Stage Progress">
        <div className="r1-stepper-row">
          {questions.map((q, idx) => {
            const isCurrentView = idx === safeStepIndex;
            const hasAnswer = Boolean((q.userAnswer && q.userAnswer.trim().length > 0) || (q.userAnswerPart2 && q.userAnswerPart2.trim().length > 0));
            const isResolved = isSubmitted || (q.status === "resolved" && hasAnswer);
            const isLocked = !isResolved && !isCurrentView && q.status === "locked";

            let stateClass = "locked";
            if (isResolved) {
              stateClass = "resolved";
            } else if (isCurrentView) {
              stateClass = "current";
            }

            return (
              <div key={q.number} style={{ display: "contents" }}>
                <div
                  className={`r1-step-card ${stateClass}`}
                  onClick={() => handleSelectStep(idx)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") handleSelectStep(idx);
                  }}
                  title={isLocked ? `🔒 ${q.fullTitle || q.shortTitle} (Locked)` : (q.fullTitle || q.shortTitle)}
                >
                  {/* Step Number in Gilded Circle */}
                  <div className="r1-step-circle-badge">{q.number === 8 ? "★" : q.number}</div>

                  {/* Clean Short Title */}
                  <div className="r1-step-title">{q.shortTitle}</div>

                  {isResolved ? (
                    <div className="r1-step-status-tag resolved">{q.number === 8 ? "SEALED ✓" : "RECORDED ✓"}</div>
                  ) : isCurrentView ? (
                    <div className="r1-step-status-tag current">CURRENT</div>
                  ) : (
                    <div className="r1-step-status-tag locked">🔒 LOCKED</div>
                  )}
                </div>

                {/* Chevron Connector */}
                {idx < questions.length - 1 ? (
                  <div className="r1-stepper-chevron" aria-hidden="true">
                    ›
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </nav>

      {/* 4. Main Two-Column Interactive Workspace */}
      <main className="r1-main-workspace">
        {/* Left Column: Pure High-Definition Parchment Desk */}
        <section
          className={`r1-parchment-desk-frame ${safeStepIndex === 7 ? "stage-8-fullpage" : ""}`}
          aria-label="Cursed Ledger Question Docket"
        >
          {/* Question Title Bar with Ornate Calligraphic Flourish Divider */}
          <div className="r1-parchment-question-header">
            <h2 className="r1-parchment-q-title">{activeQuestion.fullTitle || "QUESTION"}</h2>
            <svg className="r1-calligraphic-divider" viewBox="0 0 460 20" aria-hidden="true">
              <path d="M10,10 L205,10" stroke="#7a5828" strokeWidth="1.2" strokeLinecap="round" />
              <circle cx="215" cy="10" r="2.5" fill="#7a5828" />
              <path d="M230,4 L236,10 L230,16 L224,10 Z" fill="#916a30" />
              <circle cx="245" cy="10" r="2.5" fill="#7a5828" />
              <path d="M255,10 L450,10" stroke="#7a5828" strokeWidth="1.2" strokeLinecap="round" />
            </svg>
          </div>

          {/* Question Prompt + Input Box OR Stage 8 Dossier */}
          <div className="r1-parchment-body-center">
            <p className="r1-parchment-prompt-text">{activeQuestion.prompt || ""}</p>

            {/* SLEEK, DISCREET METHODOLOGY HINT TOGGLE (Short & Precise, Q3–Q7 only) */}
            {activeQuestion.thinkingHint ? (
              <div className="r1-hint-container">
                <button
                  type="button"
                  className="r1-hint-pill-toggle"
                  onClick={() => setShowHint(!showHint)}
                >
                  <Lightbulb size={12} color="#b5832c" />
                  <span>{showHint ? "Hide Methodology Hint ▲" : "💡 Need a hint?"}</span>
                </button>
                {showHint ? (
                  <div className="r1-hint-pill-content">
                    <strong>Hint:</strong> {activeQuestion.thinkingHint}
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* QUICK FORENSIC CHEAT SHEET LINK */}
            <div style={{ marginTop: "0.35rem", marginBottom: "0.85rem", display: "flex", justifyContent: "center" }}>
              <button
                type="button"
                className="r1-hint-pill-toggle"
                style={{ background: "rgba(184, 134, 42, 0.16)", borderColor: "#916a30", color: "#4d3412" }}
                onClick={() => setIsCheatSheetOpen(true)}
              >
                <BookOpen size={12} color="#916a30" />
                <span>📜 Need Python/Pandas Help? Open Forensic Cheat Sheet</span>
              </button>
            </div>

            {/* STAGE 1 TO 7: Input row + Record Finding */}
            {safeStepIndex < 7 ? (
              <>
                {activeQuestion?.inputCount === 2 ? (
                  <div className="r1-dual-input-row">
                    <div className="r1-dual-inputs-group">
                      {/* Part 1 */}
                      <div className="r1-dual-input-col">
                        <label className="r1-dual-field-label" htmlFor={`${answerInputId}-part1`}>
                          <span>{activeQuestion.part1Label || "Part 1"}</span>
                        </label>
                        <div className="r1-ornate-input-wrapper r1-dual-ornate-wrapper">
                          <svg className="r1-filigree-cap-left" viewBox="0 0 36 54" aria-hidden="true">
                            <path d="M36,4 L18,4 L4,27 L18,50 L36,50" fill="#dfcfad" stroke="#4d3a22" strokeWidth="2.2" />
                            <path d="M36,8 L21,8 L10,27 L21,46 L36,46" fill="none" stroke="#785c37" strokeWidth="1.2" />
                            <circle cx="19" cy="27" r="3" fill="#4d3a22" />
                          </svg>

                          <input
                            id={`${answerInputId}-part1`}
                            type="text"
                            className="r1-ornate-input-box"
                            value={currentAnswer}
                            onChange={(e) => {
                              setCurrentAnswer(e.target.value);
                              setValidationFeedback(null);
                            }}
                            placeholder={activeQuestion.part1Placeholder || ""}
                            autoComplete="off"
                            readOnly={isSubmitted}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") void handleRecordFinding();
                            }}
                          />

                          <svg className="r1-filigree-cap-right" viewBox="0 0 36 54" aria-hidden="true">
                            <path d="M0,4 L18,4 L32,27 L18,50 L0,50" fill="#dfcfad" stroke="#4d3a22" strokeWidth="2.2" />
                            <path d="M0,8 L15,8 L26,27 L15,46 L0,46" fill="none" stroke="#785c37" strokeWidth="1.2" />
                            <circle cx="17" cy="27" r="3" fill="#4d3a22" />
                          </svg>
                        </div>
                      </div>

                      {/* Part 2 */}
                      <div className="r1-dual-input-col">
                        <label className="r1-dual-field-label" htmlFor={`${answerInputId}-part2`}>
                          <span>{activeQuestion.part2Label || "Part 2"}</span>
                        </label>
                        <div className="r1-ornate-input-wrapper r1-dual-ornate-wrapper">
                          <svg className="r1-filigree-cap-left" viewBox="0 0 36 54" aria-hidden="true">
                            <path d="M36,4 L18,4 L4,27 L18,50 L36,50" fill="#dfcfad" stroke="#4d3a22" strokeWidth="2.2" />
                            <path d="M36,8 L21,8 L10,27 L21,46 L36,46" fill="none" stroke="#785c37" strokeWidth="1.2" />
                            <circle cx="19" cy="27" r="3" fill="#4d3a22" />
                          </svg>

                          <input
                            id={`${answerInputId}-part2`}
                            type="text"
                            className="r1-ornate-input-box"
                            value={currentAnswerPart2}
                            onChange={(e) => {
                              setCurrentAnswerPart2(e.target.value);
                              setValidationFeedback(null);
                            }}
                            placeholder={activeQuestion.part2Placeholder || ""}
                            autoComplete="off"
                            readOnly={isSubmitted}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") void handleRecordFinding();
                            }}
                          />

                          <svg className="r1-filigree-cap-right" viewBox="0 0 36 54" aria-hidden="true">
                            <path d="M0,4 L18,4 L32,27 L18,50 L0,50" fill="#dfcfad" stroke="#4d3a22" strokeWidth="2.2" />
                            <path d="M0,8 L15,8 L26,27 L15,46 L0,46" fill="none" stroke="#785c37" strokeWidth="1.2" />
                            <circle cx="17" cy="27" r="3" fill="#4d3a22" />
                          </svg>
                        </div>
                      </div>
                    </div>

                    {!isSubmitted ? (
                      <button
                        type="button"
                        className="r1-validate-finding-btn r1-dual-submit-btn"
                        onClick={() => void handleRecordFinding()}
                        title="Submit both findings for this question"
                      >
                        SUBMIT
                      </button>
                    ) : null}
                  </div>
                ) : (
                  <div className="r1-filigree-input-row">
                    <div className="r1-ornate-input-wrapper">
                      {/* Left Filigree Cap */}
                      <svg className="r1-filigree-cap-left" viewBox="0 0 36 54" aria-hidden="true">
                        <path d="M36,4 L18,4 L4,27 L18,50 L36,50" fill="#dfcfad" stroke="#4d3a22" strokeWidth="2.2" />
                        <path d="M36,8 L21,8 L10,27 L21,46 L36,46" fill="none" stroke="#785c37" strokeWidth="1.2" />
                        <circle cx="19" cy="27" r="3" fill="#4d3a22" />
                      </svg>

                      <input
                        id={answerInputId}
                        type="text"
                        className="r1-ornate-input-box"
                        value={currentAnswer}
                        onChange={(e) => {
                          setCurrentAnswer(e.target.value);
                          setValidationFeedback(null);
                        }}
                        placeholder={activeQuestion?.placeholder || ""}
                        autoComplete="off"
                        readOnly={isSubmitted}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") void handleRecordFinding();
                        }}
                      />

                      {/* Right Filigree Cap */}
                      <svg className="r1-filigree-cap-right" viewBox="0 0 36 54" aria-hidden="true">
                        <path d="M0,4 L18,4 L32,27 L18,50 L0,50" fill="#dfcfad" stroke="#4d3a22" strokeWidth="2.2" />
                        <path d="M0,8 L15,8 L26,27 L15,46 L0,46" fill="none" stroke="#785c37" strokeWidth="1.2" />
                        <circle cx="17" cy="27" r="3" fill="#4d3a22" />
                      </svg>
                    </div>

                    {!isSubmitted ? (
                      <button
                        type="button"
                        className="r1-validate-finding-btn"
                        onClick={() => void handleRecordFinding()}
                        title="Submit finding for this question"
                      >
                        SUBMIT
                      </button>
                    ) : null}
                  </div>
                )}

                {/* Real-time Verification Feedback Banner */}
                {validationFeedback ? (
                  <div className={`r1-verification-feedback-banner ${validationFeedback.type}`}>
                    <span>{validationFeedback.message}</span>
                  </div>
                ) : null}

                {/* Save status notification */}
                <div className="r1-forensic-feedback-box">
                  {saveStatus && !validationFeedback ? (
                    <div className="r1-forensic-badge recorded">
                      <span>{saveStatus}</span>
                    </div>
                  ) : null}
                </div>
              </>
            ) : null}

            {/* STAGE 8: FINAL CERTIFICATION & SEAL SCREEN (One code submission + Cleaned CSV) */}
            {safeStepIndex === 7 ? (
              <div className="r1-final-dossier-checklist">
                {isSubmitted ? (
                  <div
                    style={{
                      background: "linear-gradient(135deg, rgba(13, 38, 28, 0.96) 0%, rgba(6, 22, 16, 0.98) 100%)",
                      border: "2px solid #2d7a5b",
                      borderRadius: "10px",
                      padding: "1.1rem 1.35rem",
                      marginBottom: "1.25rem",
                      color: "#e2f8f3",
                      textAlign: "center",
                      boxShadow: "0 8px 30px rgba(0,0,0,0.55), inset 0 0 20px rgba(45, 122, 91, 0.25)",
                    }}
                  >
                    <div
                      style={{
                        fontSize: "1.05rem",
                        fontWeight: 800,
                        letterSpacing: "0.08em",
                        color: "#f8cf6a",
                        fontFamily: "var(--r1-font-cinzel)",
                        textShadow: "0 0 12px rgba(248, 207, 106, 0.35)",
                      }}
                    >
                      ✓ OFFICIAL AUDIT SEALED &amp; IMMUTABLY COMMITTED
                    </div>
                    <div
                      style={{
                        fontSize: "0.82rem",
                        marginTop: "0.45rem",
                        color: "#d1fae5",
                        fontFamily: "var(--r1-font-mono)",
                        lineHeight: 1.5,
                      }}
                    >
                      {submittedAtTime ? <span>Lodged: <strong style={{ color: "#fef08a" }}>{submittedAtTime}</strong> · </span> : null}
                      Your team&apos;s forensic findings, official Python pipeline code, and cleaned CSV dataset have been permanently registered in the Gringotts Archives. Multiple submissions are strictly blocked.
                    </div>
                  </div>
                ) : null}

                <div className="r1-dossier-heading">
                  <span>ROUND 1 FORENSIC AUDIT DOSSIER SUMMARY</span>
                  <span style={{ fontSize: "0.72rem", color: "#6e4e19" }}>
                    {isSubmitted ? "SEALED SUBMISSION" : "CERTIFICATION REPORT"}
                  </span>
                </div>

                {/* 1. Review of Findings (Q1–Q7) */}
                <div className="r1-dossier-grid">
                  {questions.slice(0, 7).map((q, qIdx) => (
                    <div
                      key={q.number}
                      className="r1-dossier-item"
                      style={{ cursor: isSubmitted ? "default" : "pointer" }}
                      onClick={() => !isSubmitted && handleSelectStep(qIdx)}
                      title={!isSubmitted ? `Click to inspect or edit ${q.shortTitle}` : ""}
                    >
                      <div className="r1-dossier-item-left">
                        <span className="r1-dossier-item-title">{q.shortTitle}</span>
                        <span className="r1-dossier-item-ans">
                          Finding: <strong>
                            {q.inputCount === 2 && (q.userAnswer || q.userAnswerPart2)
                              ? `${q.userAnswer || "—"} · ${q.userAnswerPart2 || "—"}`
                              : (q.userAnswer || "Not answered")}
                          </strong>
                        </span>
                      </div>
                      <span
                        className={`r1-dossier-status-pill ${
                          q.userAnswer || q.userAnswerPart2 ? "attached" : "missing"
                        }`}
                      >
                        {q.userAnswer || q.userAnswerPart2 ? "✓ Recorded" : "⚠ Empty"}
                      </span>
                    </div>
                  ))}
                </div>

                {/* 2. Official Single Python Pipeline Script Card */}
                <div className="r1-stage8-file-box" style={{ marginTop: "1rem" }}>
                  <input
                    ref={pipelineFileInputRef}
                    type="file"
                    accept=".py,.txt"
                    style={{ display: "none" }}
                    disabled={isSubmitted}
                    onChange={(e) => void handleScriptUpload(e.target.files)}
                  />
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.75rem" }}>
                    <div style={{ textAlign: "left", display: "flex", alignItems: "center", gap: "0.75rem" }}>
                      <FileCode2 size={28} color="#b5832c" />
                      <div>
                        <strong style={{ fontFamily: "var(--r1-font-sans)", color: "#1c1510", fontSize: "0.88rem" }}>
                          Official Python Pipeline Script (audit_pipeline.py):
                        </strong>
                        <div style={{ fontFamily: "var(--r1-font-mono)", fontSize: "0.75rem", color: "#3a2714", marginTop: "2px" }}>
                          {uploadedScriptFile
                            ? `✓ Attached script file: ${uploadedScriptFile.name} (${pipelineLinesCount} lines · ${Math.round(uploadedScriptFile.size / 1024 || 1)} KB)`
                            : pipelineLinesCount > 10
                            ? `✓ Audit Pipeline Ready (${pipelineLinesCount} lines · Continuous script)`
                            : "⚠ Starter template only. Complete in workbench or upload your own .py file."}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                      {!isSubmitted ? (
                        <button
                          type="button"
                          className="r1-validate-finding-btn"
                          onClick={() => pipelineFileInputRef.current?.click()}
                          title="Upload python script (.py) from your computer"
                        >
                          <Upload size={13} style={{ display: "inline", verticalAlign: "middle", marginRight: "4px" }} />
                          Upload .py Script
                        </button>
                      ) : null}

                      <button
                        type="button"
                        className="r1-validate-finding-btn"
                        onClick={openWorkbench}
                        title="Open Python Forensic Workbench to inspect or edit script"
                      >
                        <Code2 size={13} style={{ display: "inline", verticalAlign: "middle", marginRight: "4px" }} />
                        {pipelineLinesCount > 10 ? "Inspect Code" : "Open Workbench"}
                      </button>
                    </div>
                  </div>
                </div>

                {/* 3. Cleaned CSV Evidence Attachment Card */}
                <div className="r1-stage8-file-box" style={{ marginTop: "0.75rem" }}>
                  <input
                    ref={stage8FileInputRef}
                    type="file"
                    accept=".csv"
                    style={{ display: "none" }}
                    disabled={isSubmitted}
                    onChange={(e) => void handleFileUpload(e.target.files)}
                  />
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.75rem" }}>
                    <div style={{ textAlign: "left", display: "flex", alignItems: "center", gap: "0.75rem" }}>
                      <FileSpreadsheet size={28} color="#275852" />
                      <div>
                        <strong style={{ fontFamily: "var(--r1-font-sans)", color: "#1c1510", fontSize: "0.88rem" }}>
                          Cleaned Ledger Evidence (cleaned_ledger.csv):
                        </strong>
                        <div style={{ fontFamily: "var(--r1-font-mono)", fontSize: "0.75rem", color: "#3a2714", marginTop: "2px" }}>
                          {uploadedFile ? `✓ Attached: ${uploadedFile.name} (${Math.round(uploadedFile.size / 1024)} KB)` : "⚠ cleaned_ledger.csv not yet attached"}
                        </div>
                      </div>
                    </div>

                    {!isSubmitted ? (
                      <button
                        type="button"
                        className="r1-validate-finding-btn"
                        onClick={() => stage8FileInputRef.current?.click()}
                      >
                        <Upload size={13} style={{ display: "inline", verticalAlign: "middle", marginRight: "4px" }} />
                        {uploadedFile ? "Replace File" : "Upload cleaned_ledger.csv"}
                      </button>
                    ) : (
                      <span style={{ fontFamily: "var(--r1-font-mono)", fontSize: "0.75rem", color: "#1d4d45", fontWeight: 700 }}>
                        LOCKED WITH SEALED AUDIT
                      </span>
                    )}
                  </div>
                </div>

                {saveStatus ? (
                  <div style={{ marginTop: "0.75rem", fontFamily: "var(--r1-font-mono)", fontSize: "0.76rem", color: isSubmitted ? "#1d4d45" : "#6e4e19" }}>
                    {saveStatus}
                  </div>
                ) : null}

                {/* In-Dossier Quick Seal Button so it is immediately reachable right inside the checklist */}
                <div className="r1-dossier-seal-action-box">
                  <div className="r1-dossier-seal-info">
                    <strong>Stage 8 Final Certification:</strong>
                    <span>Review findings above, verify your Python pipeline, and click below to permanently certify Round 1.</span>
                  </div>
                  {!isSubmitted ? (
                    <button
                      type="button"
                      className="r1-submit-next-btn in-dossier"
                      onClick={() => void handleFinalSealAndSubmit()}
                      disabled={isSubmittingFinal}
                    >
                      {isSubmittingFinal ? (
                        <>
                          <LoaderCircle size={15} className="spin" />
                          <span>SEALING AUDIT DOSSIER...</span>
                        </>
                      ) : (
                        <>
                          <span>SEAL &amp; SUBMIT FINAL AUDIT</span>
                          <span style={{ fontSize: "1.15rem" }}>🔒</span>
                        </>
                      )}
                    </button>
                  ) : (
                    <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", justifyContent: "center" }}>
                      <div className="r1-dossier-sealed-badge">
                        ✓ AUDIT SEALED &amp; COMMITTED
                      </div>
                      <Link
                        href="/round-2"
                        className="r1-submit-next-btn in-dossier"
                        style={{
                          background: "linear-gradient(135deg, #d4af37, #996515)",
                          color: "#0a0a0a",
                          fontWeight: 800,
                          textDecoration: "none",
                        }}
                      >
                        <span>PROCEED TO ROUND 2</span>
                        <span style={{ fontSize: "1.15rem" }}>→</span>
                      </Link>
                    </div>
                  )}
                </div>
              </div>
            ) : null}
          </div>

          {/* Bottom Navigation Buttons */}
          {safeStepIndex < 7 ? (
            <div className="r1-parchment-footer-nav">
              <button
                type="button"
                className="r1-prev-question-btn"
                disabled={safeStepIndex === 0}
                onClick={() => handleSelectStep(Math.max(0, safeStepIndex - 1))}
              >
                ← PREVIOUS
              </button>

              <button type="button" className="r1-submit-next-btn" onClick={() => void handleRecordAndAdvance()}>
                <span>
                  {safeStepIndex === 6 ? "PROCEED TO SEAL" : "NEXT"}
                </span>
                <span style={{ fontSize: "1.15rem" }}>→</span>
              </button>
            </div>
          ) : (
            <div className="r1-stage8-bottom-bar">
              <button
                type="button"
                className="r1-prev-question-btn"
                onClick={() => handleSelectStep(6)}
              >
                ← Return to Question 7 Review
              </button>
            </div>
          )}
        </section>

        {/* 5. Right Sidebar: Audit Docket & Resources */}
        <aside className="r1-docket-sidebar">
          <div className="r1-docket-heading">AUDIT DOCKET &amp; RESOURCES</div>

          {/* RAZOR-SHARP ENVELOPE CARD WITH SHIMMER & GLOW */}
          <button
            type="button"
            className="r1-envelope-card-btn"
            onClick={handleDownloadCSV}
            title="Download gringotts_ledger_r1.csv"
          >
            <div className="r1-envelope-wrapper">
              <img
                src="/assets/round-1/docket-envelope-crisp.png"
                alt="Gringotts Cursed Ledger Envelope"
                className="r1-envelope-hd-img"
              />
              <div className="r1-envelope-overlay-text">
                <span className="r1-envelope-hd-title">CSV DATASET</span>
                <span className="r1-envelope-hd-filename">GRINGOTTS_LEDGER_R1.CSV</span>
              </div>
            </div>
          </button>

          {/* DEDICATED LEDGER SCHEMA SPECIFICATION CARD */}
          <div className="r1-sidebar-schema-card">
            <div className="r1-schema-card-header">
              <div className="r1-schema-card-icon-title">
                <ScrollText size={18} color="#f8cf6a" />
                <span className="r1-schema-card-title">LEDGER SCHEMA</span>
              </div>
              <span className="r1-schema-badge">9 COLUMNS</span>
            </div>

            <p className="r1-schema-card-desc">
              Gringotts technical specification for the 1,067 transactions in <code>gringotts_ledger_r1.csv</code>.
            </p>

            <div className="r1-schema-tags-grid">
              <span className="r1-schema-tag">tx_code</span>
              <span className="r1-schema-tag">vault_id</span>
              <span className="r1-schema-tag">account_holder</span>
              <span className="r1-schema-tag">counterparty_entity</span>
              <span className="r1-schema-tag">amount_galleons</span>
              <span className="r1-schema-tag">balance_after</span>
              <span className="r1-schema-tag">tx_type</span>
            </div>

            <button
              type="button"
              className="r1-schema-inspect-btn"
              onClick={() => setIsInspectorOpen(true)}
              title="Inspect full data dictionary and column descriptions"
            >
              <Eye size={13} style={{ display: "inline", verticalAlign: "middle", marginRight: "5px" }} />
              Inspect Full Schema Specification
            </button>
          </div>
        </aside>
      </main>

      {/* CONTINUOUS PIPELINE PYTHON WORKBENCH MODAL (ONE OFFICIAL SCRIPT) */}
      {showWorkbench ? (
        <div className="r1-workbench-modal-backdrop">
          <div className="r1-workbench-container">
            {/* Top Bar */}
            <div className="r1-wb-top-bar">
              <div className="r1-wb-title-cluster">
                <span className="r1-wb-title">
                  <Code2 size={18} color="#f8cf6a" />
                  <span>PYTHON FORENSIC WORKBENCH</span>
                </span>
                <span style={{ fontSize: "0.72rem", color: "#94a3b8", fontFamily: "var(--r1-font-mono)" }}>
                  (audit_pipeline.py · Official Code Submission)
                </span>
              </div>

              {/* Action Controls */}
              <div className="r1-wb-actions">
                <button
                  type="button"
                  className="r1-wb-btn-run"
                  onClick={handleRunCode}
                  disabled={workbenchIsRunning}
                  title="Run Python script against gringotts_ledger_r1.csv"
                >
                  {workbenchIsRunning ? (
                    <>
                      <LoaderCircle size={14} className="spin" />
                      <span>Executing...</span>
                    </>
                  ) : (
                    <>
                      <Play size={14} fill="#e6fffa" />
                      <span>Run Code</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  className="r1-wb-btn-reset"
                  onClick={handleResetStarter}
                  title="Reset to clean template"
                >
                  <RotateCcw size={12} style={{ display: "inline", verticalAlign: "middle", marginRight: "3px" }} />
                  Reset
                </button>

                <button
                  type="button"
                  className="r1-wb-btn-attach"
                  style={{ background: "#4a3319", borderColor: "#d4af37", color: "#faeccd" }}
                  onClick={() => setIsCheatSheetOpen(true)}
                  title="Open Gringotts Forensic Cheat Sheet (Python / Pandas / NumPy Archives)"
                >
                  <BookOpen size={12} style={{ display: "inline", verticalAlign: "middle", marginRight: "3px" }} />
                  <span>Cheat Sheet</span>
                </button>

                {/* Save Pipeline Script to Draft */}
                <button
                  type="button"
                  className="r1-wb-btn-attach"
                  onClick={() => void handleSaveWorkbenchCode()}
                  disabled={isSubmitted}
                  title="Save pipeline code to team audit draft"
                >
                  <FileCode2 size={14} />
                  <span>Save Code Draft</span>
                </button>

                {/* Attach Generated CSV directly to Stage 8 Evidence */}
                {generatedEvidenceCsv ? (
                  <button
                    type="button"
                    className="r1-wb-btn-attach"
                    style={{ background: "#134e48", borderColor: "#2dd4bf", color: "#ccfbf1", fontWeight: 700 }}
                    onClick={() => void handleAttachGeneratedCsv()}
                    disabled={isSubmitted}
                    title="Attach generated cleaned_ledger.csv directly as Stage 8 Evidence"
                  >
                    <FileSpreadsheet size={13} style={{ display: "inline", verticalAlign: "middle", marginRight: "3px" }} />
                    <span>Attach Cleaned CSV to Stage 8 ({generatedEvidenceCsv.rowCount} rows)</span>
                  </button>
                ) : null}

                {/* Attach Local CSV from PC */}
                <input
                  ref={workbenchCsvInputRef}
                  type="file"
                  accept=".csv"
                  style={{ display: "none" }}
                  disabled={isSubmitted}
                  onChange={(e) => {
                    void handleFileUpload(e.target.files);
                    if (e.target.files?.[0]) {
                      setWorkbenchNotice(`✓ Attached ${e.target.files[0].name} to Stage 8 Evidence!`);
                    }
                  }}
                />
                <button
                  type="button"
                  className="r1-wb-btn-attach"
                  style={{ background: "#1e293b", borderColor: "#94a3b8", color: "#f1f5f9" }}
                  onClick={() => workbenchCsvInputRef.current?.click()}
                  disabled={isSubmitted}
                  title="Attach a CSV file (.csv) from your computer to Stage 8 Evidence"
                >
                  <Paperclip size={13} style={{ display: "inline", verticalAlign: "middle", marginRight: "3px" }} />
                  <span>Attach CSV</span>
                </button>

                <button
                  type="button"
                  className="r1-wb-btn-close"
                  onClick={() => setShowWorkbench(false)}
                >
                  <X size={14} />
                  <span>Close</span>
                </button>
              </div>
            </div>

            {/* Workbench Notice Banner */}
            {workbenchNotice ? (
              <div className="r1-wb-notice-banner">
                <span>{workbenchNotice}</span>
                <button
                  type="button"
                  onClick={() => setWorkbenchNotice("")}
                  style={{ background: "transparent", border: "none", color: "#81e6d9", cursor: "pointer" }}
                >
                  ✕
                </button>
              </div>
            ) : null}

            {/* Split Workspace Body */}
            <div className="r1-wb-body-grid">
              {/* Left Column: Monaco Python Editor */}
              <div className="r1-wb-editor-pane">
                <div className="r1-wb-editor-header">
                  <span>audit_pipeline.py</span>
                  <span>{pipelineLinesCount} lines · {workbenchCode.length} bytes</span>
                </div>
                <div className="r1-wb-editor-content">
                  <PythonCodeEditor
                    value={workbenchCode}
                    onRunShortcut={() => void handleRunCode()}
                    onChange={(val) => {
                      setWorkbenchCode(val);
                    }}
                  />
                </div>
              </div>

              {/* Right Column: Terminal Console */}
              <div className="r1-wb-inspector-pane">
                <div className="r1-wb-tabs-bar">
                  <button
                    type="button"
                    className={`r1-wb-tab-btn ${workbenchTab === "console" ? "active" : ""}`}
                    onClick={() => setWorkbenchTab("console")}
                  >
                    Terminal Output {workbenchOutput?.exitCode === 0 ? "✓" : ""}
                  </button>
                  <button
                    type="button"
                    className={`r1-wb-tab-btn ${workbenchTab === "dataset" ? "active" : ""}`}
                    onClick={() => setWorkbenchTab("dataset")}
                  >
                    Dataset (1,067 rows mounted)
                  </button>
                </div>

                <div className="r1-wb-tab-content">
                  {workbenchTab === "console" ? (
                    <div className="r1-wb-terminal">
                      <div className="r1-terminal-meta">
                        <span>
                          <strong>Runtime:</strong> Isolated CPython 3.12+ (Gringotts Workbench)
                        </span>
                        {workbenchOutput ? (
                          <span
                            className={`r1-terminal-status ${
                              workbenchOutput.exitCode === 0 ? "success" : "error"
                            }`}
                          >
                            Exit Code: {workbenchOutput.exitCode} · {workbenchOutput.durationMs}ms
                          </span>
                        ) : null}
                      </div>

                      {workbenchOutput?.stdout ? (
                        <div className="r1-terminal-stdout">{workbenchOutput.stdout}</div>
                      ) : null}

                      {workbenchOutput?.stderr ? (
                        <div className="r1-terminal-stderr">{workbenchOutput.stderr}</div>
                      ) : null}

                      {exportedCsvFiles.length > 0 ? (
                        <div
                          style={{
                            marginTop: "0.9rem",
                            padding: "0.75rem 0.9rem",
                            background: "rgba(20, 73, 68, 0.35)",
                            border: "1px solid #38b2a3",
                            borderRadius: "6px",
                            display: "grid",
                            gap: "0.5rem",
                          }}
                        >
                          <div style={{ fontSize: "0.76rem", fontWeight: 700, color: "#9ffcf0", letterSpacing: "0.05em" }}>
                            EXPORTED CSV ARTIFACTS ({exportedCsvFiles.length})
                          </div>
                          {exportedCsvFiles.map((file) => (
                            <div
                              key={file.filename}
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                flexWrap: "wrap",
                                gap: "0.5rem",
                                fontSize: "0.78rem",
                                color: "#e2f8f3",
                              }}
                            >
                              <span>
                                <strong>{file.filename}</strong> · {file.row_count} rows ·{" "}
                                {Math.max(1, Math.round(file.size_bytes / 1024))} KB
                              </span>
                              <div style={{ display: "flex", gap: "0.45rem" }}>
                                <button
                                  type="button"
                                  className="r1-btn-view-code"
                                  onClick={() => handleDownloadExportedCsv(file)}
                                >
                                  <Download size={11} style={{ display: "inline", marginRight: "4px" }} />
                                  Download CSV
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <div className="r1-wb-dataset-inspector">
                      <div className="r1-wb-dataset-info">
                        <span>
                          <strong>gringotts_ledger_r1.csv</strong> · 1,067 records
                        </span>
                        <button
                          type="button"
                          className="r1-btn-view-code"
                          onClick={handleDownloadCSV}
                        >
                          <Download size={11} style={{ display: "inline", marginRight: "3px" }} />
                          Download CSV
                        </button>
                      </div>
                      <div style={{ padding: "1rem", fontFamily: "var(--r1-font-mono)", fontSize: "0.78rem", color: "#cbd5e1", lineHeight: 1.6 }}>
                        The master dataset is accessible directly by opening <code>gringotts_ledger_r1.csv</code> in your Python script.
                        <br /><br />
                        Columns: <code>tx_code, tx_date, vault_id, account_holder, counterparty_entity, tx_type, amount_galleons, balance_before, balance_after</code>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* MODAL 1: CURSED LEDGER SCHEMA */}
      <div className={`r1-modal-backdrop ${isInspectorOpen ? "open" : ""}`}>
        <div className="r1-modal-parchment">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
              borderBottom: "2px solid #3a2714",
              paddingBottom: "0.75rem",
              marginBottom: "1rem",
            }}
          >
            <div>
              <div
                style={{
                  fontFamily: "var(--r1-font-mono)",
                  fontSize: "0.7rem",
                  color: "#275852",
                  fontWeight: 700,
                  letterSpacing: "0.12em",
                }}
              >
                OFFICIAL DOSSIER SCHEMA // GRINGOTTS_LEDGER_R1.CSV
              </div>
              <h3 style={{ fontFamily: "var(--r1-font-display)", fontSize: "1.5rem", fontWeight: 700 }}>
                The Cursed Gringotts Ledger — Technical Specification
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setIsInspectorOpen(false)}
              style={{
                background: "#3a2714",
                color: "#f4e8ce",
                border: "none",
                padding: "0.35rem 0.75rem",
                borderRadius: "4px",
                fontFamily: "var(--r1-font-mono)",
                fontSize: "0.75rem",
                cursor: "pointer",
              }}
            >
              ✕ Close
            </button>
          </div>

          <p style={{ fontFamily: "var(--r1-font-serif)", fontSize: "1.08rem", marginBottom: "0.85rem" }}>
            The raw archive ledger contains 1,067 transactions spanning Diagon Alley, Knockturn Alley, and subterranean wizarding vaults. Columns included in <code>gringotts_ledger_r1.csv</code>:
          </p>

          <div
            style={{
              background: "rgba(255,255,255,0.48)",
              border: "1px solid #785c37",
              borderRadius: "6px",
              padding: "0.85rem",
              fontFamily: "var(--r1-font-mono)",
              fontSize: "0.82rem",
              color: "#21160a",
              lineHeight: 1.6,
              marginBottom: "1rem",
            }}
          >
            <div><strong>tx_code:</strong> Unique alphanumeric transaction code (e.g., TX-1001)</div>
            <div><strong>tx_date:</strong> Timestamp of transaction recording</div>
            <div><strong>vault_id:</strong> Originating Gringotts vault identifier (e.g., VLT-711)</div>
            <div><strong>account_holder:</strong> Named primary account holder</div>
            <div><strong>counterparty_entity:</strong> External trading or transferring party</div>
            <div><strong>tx_type:</strong> Transaction classification (DEPOSIT, WITHDRAWAL, TRANSFER)</div>
            <div><strong>amount_galleons:</strong> Numeric gold volume in Galleons</div>
            <div><strong>balance_before:</strong> Vault balance immediately prior to transaction</div>
            <div><strong>balance_after:</strong> Vault balance recorded immediately subsequent</div>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.75rem", flexWrap: "wrap" }}>
            <button type="button" className="r1-validate-finding-btn" onClick={handleDownloadCSV}>
              <Download size={13} style={{ display: "inline", verticalAlign: "middle", marginRight: "4px" }} />
              Download gringotts_ledger_r1.csv
            </button>
            <button type="button" className="r1-prev-question-btn" onClick={() => setIsInspectorOpen(false)}>
              Return to Audit Scroll
            </button>
          </div>
        </div>
      </div>

      {/* MODAL 2: ROUND 1 COMPLETION — DUMBLEDORE'S SEALED DISPATCH */}
      <div className={`r1-modal-backdrop ${isCompletionOpen ? "open" : ""}`}>
        <div className="r1-modal-parchment" style={{ textAlign: "center" }}>
          <div
            style={{
              fontFamily: "var(--r1-font-mono)",
              fontSize: "0.72rem",
              color: "#275852",
              fontWeight: 700,
              letterSpacing: "0.16em",
            }}
          >
            ROUND 1 COMPLETE // OFFICIAL AUDIT DOSSIER SEALED
          </div>
          <h3
            style={{
              fontFamily: "var(--r1-font-display)",
              fontSize: "1.85rem",
              fontWeight: 700,
              margin: "0.4rem 0 0.9rem",
            }}
          >
            Sealed Dispatch from Albus Dumbledore
          </h3>
          <blockquote
            style={{
              fontFamily: "var(--r1-font-serif)",
              fontStyle: "italic",
              fontSize: "1.35rem",
              lineHeight: 1.45,
              color: "#2b1d10",
              background: "rgba(255,255,255,0.42)",
              borderLeft: "4px solid #275852",
              padding: "1rem 1.35rem",
              marginBottom: "1.25rem",
              textAlign: "left",
            }}
          >
            “You have discovered something far more perilous than corrupted ledgers. Through your audit,
            the rogue flows into <strong>MORSMORDRE HOLDINGS</strong> and its secret bridge to{" "}
            <strong>Aethelgard Arcane Research</strong> have been laid bare. Proceed with caution to Round 2: The
            Goblin’s Gambit.”
          </blockquote>
          {submittedAtTime ? (
            <p style={{ fontFamily: "var(--r1-font-mono)", fontSize: "0.75rem", color: "#6e4e19", marginBottom: "1.25rem" }}>
              Officially certified and recorded in Gringotts audit vaults at {submittedAtTime}. Submission is immutable.
            </p>
          ) : null}

          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: "100%", maxWidth: "480px", margin: "0 auto", gap: "0.75rem" }}>
            <Link
              href="/round-2"
              className="r1-submit-next-btn"
              style={{
                width: "100%",
                display: "inline-flex",
                justifyContent: "center",
                alignItems: "center",
                gap: "8px",
                background: "linear-gradient(135deg, #d4af37, #996515)",
                color: "#0a0a0a",
                fontWeight: 800,
                boxShadow: "0 0 20px rgba(212,175,55,0.6)",
                textDecoration: "none",
                whiteSpace: "nowrap",
                fontSize: "0.95rem",
                padding: "12px 24px",
                borderRadius: "5px",
                boxSizing: "border-box",
              }}
            >
              <span>PROCEED TO ROUND 2 // LENDING CHALLENGE</span>
              <span style={{ fontSize: "1.25rem" }}>→</span>
            </Link>

            <div style={{ display: "flex", gap: "0.75rem", width: "100%", justifyContent: "center" }}>
              <Link
                href="/dashboard"
                className="r1-prev-question-btn"
                style={{
                  flex: 1,
                  display: "inline-flex",
                  justifyContent: "center",
                  alignItems: "center",
                  textDecoration: "none",
                  whiteSpace: "nowrap",
                  textAlign: "center",
                  padding: "10px 16px",
                  fontSize: "0.85rem",
                  boxSizing: "border-box",
                }}
              >
                Return to Vault Dashboard
              </Link>
              <button
                type="button"
                className="r1-prev-question-btn"
                onClick={() => setIsCompletionOpen(false)}
                style={{
                  flex: 1,
                  display: "inline-flex",
                  justifyContent: "center",
                  alignItems: "center",
                  whiteSpace: "nowrap",
                  textAlign: "center",
                  padding: "10px 16px",
                  fontSize: "0.85rem",
                  boxSizing: "border-box",
                }}
              >
                View Sealed Dossier
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* MODAL 3: GRINGOTTS FORENSIC CHEAT SHEET */}
      <ForensicCheatSheet
        isOpen={isCheatSheetOpen}
        onClose={() => setIsCheatSheetOpen(false)}
        currentStepIndex={safeStepIndex}
        onInsertSnippet={(snippet) => {
          setWorkbenchCode((prev) => {
            const trimmed = (prev || "").trim();
            if (!trimmed || trimmed === MINIMAL_STARTER_CODE.trim()) {
              return MINIMAL_STARTER_CODE + "\n# --- Inserted Forensic Pipeline Step ---\n" + snippet + "\n";
            }
            return prev + "\n\n# --- Inserted Forensic Pipeline Step ---\n" + snippet + "\n";
          });
          setWorkbenchNotice("✓ Code snippet inserted into Python Workbench.");
          setIsCheatSheetOpen(false);
          setShowWorkbench(true);
        }}
      />

      {/* MODAL 4: INVESTIGATOR UNIT PROFILE & SIGN OUT */}
      <div className={`r1-modal-backdrop ${isTeamProfileOpen ? "open" : ""}`}>
        <div
          className="r1-modal-parchment"
          style={{
            maxWidth: "460px",
            textAlign: "center",
            padding: "2rem 2.2rem",
            background: "linear-gradient(180deg, #f7ecd5 0%, #ecd9b7 100%)",
            border: "3px solid #8b6538",
            boxShadow: "0 20px 50px rgba(0,0,0,0.85), inset 0 0 30px rgba(139, 101, 56, 0.2)",
            position: "relative",
          }}
        >
          <button
            type="button"
            onClick={() => setIsTeamProfileOpen(false)}
            style={{
              position: "absolute",
              top: "14px",
              right: "16px",
              background: "transparent",
              border: "none",
              color: "#5c3d18",
              cursor: "pointer",
              fontSize: "1.2rem",
              fontWeight: 700,
            }}
            title="Close"
          >
            ✕
          </button>

          <div style={{ display: "flex", justifyContent: "center", marginBottom: "0.75rem" }}>
            <img
              src="/assets/gringotts-welcome-shield.svg"
              alt="Gringotts Crest"
              style={{ width: "64px", height: "68px", objectFit: "contain", filter: "drop-shadow(0 3px 6px rgba(0,0,0,0.4))" }}
            />
          </div>

          <div
            style={{
              fontFamily: "var(--r1-font-mono)",
              fontSize: "0.74rem",
              color: "#6b4920",
              fontWeight: 700,
              letterSpacing: "0.14em",
              textTransform: "uppercase",
            }}
          >
            Gringotts Special Investigations
          </div>

          <h3
            style={{
              fontFamily: "var(--r1-font-display)",
              fontSize: "1.55rem",
              fontWeight: 700,
              color: "#24180c",
              margin: "0.35rem 0 0.5rem",
            }}
          >
            INVESTIGATOR UNIT
          </h3>

          <div
            style={{
              fontFamily: "var(--r1-font-display)",
              fontSize: "1.25rem",
              fontWeight: 700,
              color: "#7e5318",
              background: "rgba(255, 255, 255, 0.55)",
              border: "1.5px solid #b8862a",
              borderRadius: "4px",
              padding: "0.6rem 1rem",
              margin: "0.75rem 0 1rem",
              letterSpacing: "0.06em",
              textTransform: "uppercase",
            }}
          >
            {teamName}
          </div>

          <p
            style={{
              fontFamily: "var(--r1-font-serif)",
              fontStyle: "italic",
              fontSize: "0.95rem",
              color: "#4a3520",
              lineHeight: 1.45,
              margin: "0 0 1.5rem",
            }}
          >
            Active forensic audit session authenticated in the central Gringotts archives.
            All findings and pipeline drafts are isolated to this unit.
          </p>

          <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={isSigningOut}
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                width: "100%",
                padding: "10px 18px",
                background: "linear-gradient(180deg, #8a2424 0%, #5e1414 100%)",
                border: "1px solid #b93b3b",
                borderRadius: "4px",
                color: "#fff3f3",
                fontFamily: "var(--r1-font-display)",
                fontSize: "0.88rem",
                fontWeight: 700,
                letterSpacing: "0.08em",
                cursor: "pointer",
                boxShadow: "0 3px 10px rgba(0,0,0,0.35)",
              }}
            >
              <LogOut size={15} />
              <span>{isSigningOut ? "SIGNING OUT..." : "SIGN OUT OF UNIT"}</span>
            </button>

            <button
              type="button"
              className="r1-prev-question-btn"
              onClick={() => setIsTeamProfileOpen(false)}
              style={{ width: "100%", padding: "8px 16px", fontSize: "0.85rem", textAlign: "center" }}
            >
              Resume Audit
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
