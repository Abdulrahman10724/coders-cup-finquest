/**
 * Gringotts Forensic Python Execution Client
 * Executes real Python 3.14 scripts via the native execution engine.
 * Fully supports:
 * - 1,000+ rows, 10,000+ rows datasets
 * - Multiline list comprehensions, loops, conditionals
 * - Standard library imports: csv, collections, Counter, math, json, re, datetime, sqlite3
 * - Genuine Python tracebacks with line numbers and exit codes
 */

export interface ExecutionOutput {
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs: number;
  linesPrinted: number;
  generatedCleanedCsv?: { filename: string; rowCount: number; content: string } | null;
}

export async function runPythonCode(code: string, csvData: string = ""): Promise<ExecutionOutput> {
  const startTime = performance.now();

  if (!code.trim()) {
    return {
      stdout: "# Empty script buffer.\n",
      stderr: "",
      exitCode: 0,
      durationMs: 0,
      linesPrinted: 1,
    };
  }

  try {
    const response = await fetch("/api/execute-python", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, csvContent: csvData }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      return {
        stdout: "",
        stderr: `Server error (${response.status}): ${errorText}`,
        exitCode: 1,
        durationMs: Math.round(performance.now() - startTime),
        linesPrinted: 0,
      };
    }

    const data = await response.json();
    const stdout = String(data.stdout ?? "");
    const stderr = String(data.stderr ?? "");
    const exitCode = Number(data.exitCode ?? 0);
    const durationMs = Number(data.durationMs ?? Math.round(performance.now() - startTime));

    const linesPrinted = stdout ? stdout.split("\n").length : 0;

    return {
      stdout,
      stderr,
      exitCode,
      durationMs,
      linesPrinted,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      stdout: "",
      stderr: `Network/Execution Failure: ${message}`,
      exitCode: 1,
      durationMs: Math.round(performance.now() - startTime),
      linesPrinted: 0,
    };
  }
}

// Alias for compatibility
export const executePythonScript = runPythonCode;
