import type { WorkbenchRunResponse } from "@/types/api";

/**
 * Round 1 Python runs in the team's own browser (Pyodide in a Web Worker).
 *
 * Why: a server process that imports pandas costs ~0.5-2 s of CPU and ~65 MB of RAM per
 * run, so one small Render instance cannot serve 100+ teams at once. In the browser,
 * every laptop brings its own CPU and memory, a run takes milliseconds after a one-time
 * download, and the backend does no work at all. The server endpoint stays as a
 * fallback for browsers that cannot start the engine.
 */

const WORKER_URL = "/pyodide/finquest-runner.js";
const LEDGER_URL = "/assets/round-1/gringotts_ledger_r1.csv";
// Same limits as the server sandbox (execution_wall_seconds, execution_max_output_bytes).
export const BROWSER_RUN_TIMEOUT_MS = 20_000;
const OUTPUT_LIMIT_BYTES = 102_400;
// Slow venue Wi-Fi: the first download is ~23 MB, cached afterwards.
const INIT_TIMEOUT_MS = 180_000;

export class BrowserEngineUnavailable extends Error {}

type Pending = { resolve: (value: WorkbenchRunResponse) => void; reject: (reason: Error) => void; timer: number };

class BrowserPythonEngine {
  private worker: Worker | null = null;
  private ready: Promise<void> | null = null;
  private pending = new Map<number, Pending>();
  private nextId = 1;
  private failures = 0;
  private booted = false;

  /** True once the engine has started and a run will begin immediately. */
  isReady(): boolean {
    return this.booted && this.worker !== null;
  }

  supported(): boolean {
    return typeof window !== "undefined" && typeof Worker !== "undefined" && typeof WebAssembly !== "undefined";
  }

  /** Starts downloading and booting the engine; safe to call repeatedly. */
  warm(): Promise<void> {
    if (!this.supported()) return Promise.reject(new BrowserEngineUnavailable("This browser cannot run Python locally."));
    if (this.ready) return this.ready;
    const worker = new Worker(WORKER_URL);
    this.worker = worker;
    this.ready = new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => fail("The in-browser Python engine took too long to start."), INIT_TIMEOUT_MS);
      const fail = (message: string) => {
        window.clearTimeout(timer);
        this.discard(worker);
        this.failures += 1;
        reject(new BrowserEngineUnavailable(message));
      };
      worker.onerror = (event) => fail(event.message || "The in-browser Python engine failed to load.");
      worker.onmessage = (event: MessageEvent) => {
        const data = event.data as { type: string; message?: string };
        if (data.type === "ready") {
          window.clearTimeout(timer);
          this.failures = 0;
          this.booted = true;
          worker.onmessage = (message: MessageEvent) => this.onResult(message.data);
          worker.onerror = () => this.crash(worker, "The in-browser Python engine stopped unexpectedly.");
          resolve();
        } else if (data.type === "init-error") {
          fail(data.message || "The in-browser Python engine failed to start.");
        }
      };
      worker.postMessage({ type: "init", ledgerUrl: LEDGER_URL });
    });
    return this.ready;
  }

  /** True after repeated start failures: stop retrying and use the server. */
  givenUp(): boolean {
    return this.failures >= 2;
  }

  async run(source: string, timeoutMs = BROWSER_RUN_TIMEOUT_MS): Promise<WorkbenchRunResponse> {
    await this.warm();
    const worker = this.worker;
    if (!worker) throw new BrowserEngineUnavailable("The in-browser Python engine is not running.");
    const id = this.nextId++;
    const started = performance.now();
    return new Promise<WorkbenchRunResponse>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        // Like killing a process: terminate the worker, answer "timed out", boot a fresh one.
        this.pending.delete(id);
        this.discard(worker);
        void this.warm().catch(() => undefined);
        resolve(timedOut(Math.round(performance.now() - started)));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      worker.postMessage({ type: "run", id, source, outputLimit: OUTPUT_LIMIT_BYTES });
    });
  }

  private onResult(data: { type: string; id: number; result?: Omit<WorkbenchRunResponse, "execution_id" | "runtime_identifier">; message?: string }) {
    const entry = this.pending.get(data.id);
    if (!entry) return;
    this.pending.delete(data.id);
    window.clearTimeout(entry.timer);
    if (data.type === "result" && data.result) {
      entry.resolve({ ...data.result, execution_id: `browser-${data.id}`, runtime_identifier: "pyodide-0.27.7-cpython-3.12" });
    } else {
      entry.reject(new Error(data.message || "The script could not be executed."));
    }
  }

  private crash(worker: Worker, message: string) {
    for (const [id, entry] of this.pending) {
      window.clearTimeout(entry.timer);
      entry.reject(new BrowserEngineUnavailable(message));
      this.pending.delete(id);
    }
    this.discard(worker);
  }

  private discard(worker: Worker) {
    worker.terminate();
    if (this.worker === worker) {
      this.worker = null;
      this.ready = null;
      this.booted = false;
    }
  }
}

function timedOut(durationMs: number): WorkbenchRunResponse {
  return {
    execution_id: "browser-timeout",
    status: "timed_out",
    stdout: "",
    stderr: `Execution stopped: the script ran longer than ${BROWSER_RUN_TIMEOUT_MS / 1000} seconds.`,
    exit_code: 1,
    duration_ms: Math.max(1, durationMs),
    runtime_identifier: "pyodide-0.27.7-cpython-3.12",
    output_truncated: false,
    error_category: "timeout",
    exported_files: [],
  };
}

export const browserPython = new BrowserPythonEngine();

/**
 * Runs the script in the browser; uses `serverRun` only when the browser engine cannot
 * start (old browser, blocked download). Script errors and timeouts are real results
 * and are never retried on the server.
 */
export async function runWorkbenchPython(
  source: string,
  serverRun: () => Promise<WorkbenchRunResponse>,
): Promise<WorkbenchRunResponse & { engine: "browser" | "server" }> {
  if (browserPython.supported() && !browserPython.givenUp()) {
    try {
      return { ...(await browserPython.run(source)), engine: "browser" };
    } catch (error) {
      if (!(error instanceof BrowserEngineUnavailable)) throw error;
    }
  }
  return { ...(await serverRun()), engine: "server" };
}
