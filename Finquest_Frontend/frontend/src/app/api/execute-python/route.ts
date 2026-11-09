import { NextRequest, NextResponse } from "next/server";
import { spawn, type ChildProcess } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { Buffer } from "node:buffer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// In-memory dataset caching so disk is never re-read for every participant run
let cachedDefaultCsv = "";
let cachedBorrowersCsv = "";

async function getDefaultCsv(): Promise<string> {
  if (cachedDefaultCsv) return cachedDefaultCsv;
  try {
    const defaultCsvPath = path.join(
      process.cwd(),
      "public/assets/round-1/gringotts_ledger_r1.csv"
    );
    cachedDefaultCsv = await fs.readFile(defaultCsvPath, "utf-8");
  } catch {
    // fallback
  }
  return cachedDefaultCsv;
}

async function getBorrowersCsv(): Promise<string> {
  if (cachedBorrowersCsv) return cachedBorrowersCsv;
  try {
    const borrowersPath = path.join(
      process.cwd(),
      "public/assets/round-1/round2_borrowers.csv"
    );
    cachedBorrowersCsv = await fs.readFile(borrowersPath, "utf-8");
  } catch {
    // fallback
  }
  return cachedBorrowersCsv;
}

// Concurrency queue: ensures 60-70 concurrent teams never exhaust server CPU/RAM
const MAX_CONCURRENT_RUNS = 12;
let activeRuns = 0;
const waitingQueue: Array<() => void> = [];

async function acquireRunSlot(): Promise<() => void> {
  if (activeRuns < MAX_CONCURRENT_RUNS) {
    activeRuns++;
    return () => releaseRunSlot();
  }
  return new Promise((resolve) => {
    waitingQueue.push(() => {
      activeRuns++;
      resolve(() => releaseRunSlot());
    });
  });
}

function releaseRunSlot() {
  activeRuns--;
  if (waitingQueue.length > 0) {
    const next = waitingQueue.shift();
    if (next) next();
  }
}

export async function POST(req: NextRequest) {
  const startTime = Date.now();
  let tmpDir = "";
  let releaseSlot: (() => void) | null = null;

  try {
    const body = await req.json();
    const code = String(body.code ?? "");
    const csvContent = String(body.csvContent ?? "");

    if (!code.trim()) {
      return NextResponse.json({
        stdout: "# Empty script buffer.\n",
        stderr: "",
        exitCode: 0,
        durationMs: 0,
      });
    }

    // Acquire execution slot from concurrency limiter
    releaseSlot = await acquireRunSlot();

    // Create unique temporary workspace directory
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "finquest-exec-"));

    // Write CSV dataset files into the sandbox directory (using fast hard-links)
    let contentToWrite = csvContent;
    if (!contentToWrite || contentToWrite.length < 50) {
      contentToWrite = await getDefaultCsv();
    }

    if (contentToWrite) {
      const primaryCsv = path.join(tmpDir, "gringotts_ledger_r1.csv");
      await fs.writeFile(primaryCsv, contentToWrite, "utf-8");

      // Fast hard links for dataset aliases (0 extra disk writes)
      const aliases = [
        "gringotts_ledger_r1.CSV",
        "DOWNLOAD_LEDGER_R1.CSV",
        "download_ledger_r1.csv",
        "ledger.csv",
        "dataset_1.csv",
        "data/authorized_dataset.csv",
        "data/gringotts_ledger_r1.csv",
        "data/ledger.csv",
      ];
      for (const alias of aliases) {
        const target = path.join(tmpDir, alias);
        try {
          await fs.mkdir(path.dirname(target), { recursive: true });
          await fs.link(primaryCsv, target);
        } catch {
          try {
            await fs.writeFile(target, contentToWrite, "utf-8");
          } catch {
            // ignore
          }
        }
      }
    }

    // Mount round 2 borrowers if available
    const borrowersContent = await getBorrowersCsv();
    if (borrowersContent) {
      await fs.writeFile(path.join(tmpDir, "round2_borrowers.csv"), borrowersContent, "utf-8");
    }

    // Write the Python script
    const scriptPath = path.join(tmpDir, "analysis.py");
    await fs.writeFile(scriptPath, code, "utf-8");

    // Locate Python binary with pandas/numpy installed (prefer virtualenv)
    const candidates = [
      path.resolve(process.cwd(), "../../Finquest_backend/.venv/bin/python3"),
      path.resolve(process.cwd(), "../Finquest_backend/.venv/bin/python3"),
      "/home/darkgem276/Rafay/Coders' Cup Finquest/Finquest_backend/.venv/bin/python3",
      "python3",
    ];
    let pythonBin = "python3";
    for (const candidate of candidates) {
      if (candidate.startsWith("/")) {
        try {
          await fs.access(candidate);
          pythonBin = candidate;
          break;
        } catch {
          // not found, try next
        }
      }
    }

    // Execute Python in a bounded subprocess with SANITIZED environment (NO server secrets leaked)
    const cleanEnv: Record<string, string> = {
      PATH: process.env.PATH || "/usr/local/bin:/usr/bin:/bin",
      LANG: "C.UTF-8",
      LC_ALL: "C.UTF-8",
      PYTHONUNBUFFERED: "1",
      PYTHONDONTWRITEBYTECODE: "1",
      PYTHONIOENCODING: "utf-8",
      HOME: tmpDir,
      TMPDIR: tmpDir,
      NODE_ENV: process.env.NODE_ENV || "production",
    };

    const result = await new Promise<{ stdout: string; stderr: string; exitCode: number }>(
      (resolve) => {
        let stdout = "";
        let stderr = "";
        let timedOut = false;

        const child: ChildProcess = spawn(pythonBin, ["analysis.py"], {
          cwd: tmpDir,
          env: cleanEnv as unknown as NodeJS.ProcessEnv,
          stdio: "pipe",
        });

        const timer = setTimeout(() => {
          timedOut = true;
          child.kill("SIGKILL");
        }, 10000);

        child.stdout?.on("data", (chunk: Buffer | Uint8Array | string) => {
          if (stdout.length < 100000) {
            stdout += chunk.toString();
          }
        });

        child.stderr?.on("data", (chunk: Buffer | Uint8Array | string) => {
          if (stderr.length < 50000) {
            stderr += chunk.toString();
          }
        });

        child.on("close", (code: number | null) => {
          clearTimeout(timer);
          if (timedOut) {
            resolve({
              stdout,
              stderr: "Execution timed out (10.0s limit exceeded).\nCheck for infinite loops.",
              exitCode: 124,
            });
          } else {
            resolve({
              stdout,
              stderr,
              exitCode: code ?? 0,
            });
          }
        });

        child.on("error", (err: Error) => {
          clearTimeout(timer);
          resolve({
            stdout,
            stderr: `Execution error: ${err.message}`,
            exitCode: 1,
          });
        });
      }
    );

    const durationMs = Date.now() - startTime;

    // Check if cleaned_ledger.csv was generated by the script
    let generatedCleanedCsv: { filename: string; rowCount: number; content: string } | null = null;
    try {
      const generatedPath = path.join(tmpDir, "cleaned_ledger.csv");
      const stat = await fs.stat(generatedPath);
      if (stat.isFile() && stat.size > 0) {
        const content = await fs.readFile(generatedPath, "utf-8");
        const lines = content.trim().split("\n");
        generatedCleanedCsv = {
          filename: "cleaned_ledger.csv",
          rowCount: Math.max(0, lines.length - 1),
          content,
        };
      }
    } catch {
      // not generated
    }

    return NextResponse.json({
      stdout: result.stdout,
      stderr: result.stderr,
      exitCode: result.exitCode,
      durationMs,
      generatedCleanedCsv,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      {
        stdout: "",
        stderr: `Server execution fault: ${message}`,
        exitCode: 1,
        durationMs: Date.now() - startTime,
      },
      { status: 500 }
    );
  } finally {
    if (releaseSlot) {
      releaseSlot();
    }
    if (tmpDir) {
      try {
        await fs.rm(tmpDir, { recursive: true, force: true });
      } catch {
        // cleanup ignore
      }
    }
  }
}
