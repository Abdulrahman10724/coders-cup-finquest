/* FinQuest Round 1 Python runner: CPython (Pyodide 0.27.7, WebAssembly) inside a Web Worker.
 *
 * Each team's code runs on the team's own laptop, so the server does no work per run.
 * The worker is this page's "process": the page terminates and replaces it on a timeout,
 * so an infinite loop can never freeze the workbench.
 *
 * The Python driver mirrors the server harness (app/execution/workbench.py): the same
 * dataset file names in the working directory, a fresh namespace per run, the script
 * compiled as "audit_pipeline.py", the same exit-code rules, the same output limit and
 * the same export rules for the cleaned CSV.
 */
/* global importScripts, loadPyodide */
"use strict";

const RUNTIME_DIR = "/pyodide/0.27.7/";
importScripts(RUNTIME_DIR + "pyodide.js");

const DRIVER = String.raw`
import hashlib, os, re, shutil, sys, traceback

_FQ_SEED = "/finquest/datasets"
_FQ_ALLOWED = {".csv": "text/csv", ".json": "application/json", ".txt": "text/plain"}
_FQ_SAFE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$")


class _FqOutputLimit(BaseException):
    pass


class _FqSink:
    """Bounded stdout/stderr shared budget, like the server's _BoundedOutput."""

    def __init__(self, budget, name):
        self.budget = budget
        self.name = name

    def write(self, text):
        if not isinstance(text, str):
            text = str(text)
        data = text.encode("utf-8", "replace")
        remaining = self.budget["limit"] - self.budget["used"]
        if len(data) > remaining:
            if remaining > 0:
                self.budget[self.name].append(data[:remaining])
                self.budget["used"] += remaining
            self.budget["truncated"] = True
            raise _FqOutputLimit()
        self.budget[self.name].append(data)
        self.budget["used"] += len(data)
        return len(text)

    def flush(self):
        pass

    def isatty(self):
        return False

    @property
    def encoding(self):
        return "utf-8"


def _fq_run(source, run_id, output_limit):
    run_dir = "/finquest/runs/" + str(run_id)
    os.makedirs(run_dir, exist_ok=True)
    seeded = set()
    for name in sorted(os.listdir(_FQ_SEED)):
        os.symlink(os.path.join(_FQ_SEED, name), os.path.join(run_dir, name))
        seeded.add(name)

    budget = {"limit": int(output_limit), "used": 0, "truncated": False, "stdout": [], "stderr": []}
    real_out, real_err, real_path = sys.stdout, sys.stderr, list(sys.path)
    sys.stdout, sys.stderr = _FqSink(budget, "stdout"), _FqSink(budget, "stderr")
    os.chdir(run_dir)
    sys.path.insert(0, run_dir)
    exit_code = 0
    try:
        try:
            compiled = compile(source, "audit_pipeline.py", "exec")
            namespace = {"__name__": "__main__", "__file__": "audit_pipeline.py", "__builtins__": __builtins__}
            exec(compiled, namespace, namespace)
        except _FqOutputLimit:
            exit_code = 1
        except SystemExit as exc:
            if exc.code is None:
                exit_code = 0
            elif isinstance(exc.code, int):
                exit_code = exc.code
            else:
                print(exc.code, file=sys.stderr)
                exit_code = 1
        except SyntaxError:
            for line in traceback.format_exception_only(*sys.exc_info()[:2]):
                sys.stderr.write(line)
            exit_code = 1
        except BaseException:
            tb_type, tb_val, tb_obj = sys.exc_info()
            frames = [f for f in traceback.extract_tb(tb_obj) if f.filename != "<exec>" and not f.filename.startswith("/finquest/driver")]
            sys.stderr.write("Traceback (most recent call last):\n")
            for line in traceback.format_list(frames):
                sys.stderr.write(line)
            for line in traceback.format_exception_only(tb_type, tb_val):
                sys.stderr.write(line)
            exit_code = 1
    except _FqOutputLimit:
        exit_code = 1
    finally:
        sys.stdout, sys.stderr = real_out, real_err
        sys.path[:] = real_path
        os.chdir("/")

    exports = []
    if exit_code == 0 and not budget["truncated"]:
        candidates = []
        for name in sorted(os.listdir(run_dir)):
            path = os.path.join(run_dir, name)
            if name in seeded or os.path.islink(path) or not os.path.isfile(path):
                continue
            if not name.lower().endswith(tuple(_FQ_ALLOWED)):
                continue
            if os.path.getsize(path) < 1:
                continue
            candidates.append(name)
            if len(candidates) >= 5:
                break
        total = 0
        for name in candidates:
            media_type = _FQ_ALLOWED.get(os.path.splitext(name)[1].lower())
            if not media_type or not _FQ_SAFE.fullmatch(name):
                continue
            path = os.path.join(run_dir, name)
            size = os.path.getsize(path)
            if total + size > 5 * 1024 * 1024:
                continue
            with open(path, "rb") as handle:
                raw = handle.read()
            total += size
            text = raw.decode("utf-8", "replace")
            if media_type == "text/csv":
                rows = max(0, len([line for line in text.splitlines() if line.strip()]) - 1)
            else:
                rows = len(text.splitlines())
            exports.append({
                "filename": name, "media_type": media_type, "size_bytes": size,
                "sha256": hashlib.sha256(raw).hexdigest(), "row_count": rows, "content": text,
            })
    shutil.rmtree(run_dir, ignore_errors=True)
    return {
        "exit_code": exit_code,
        "truncated": budget["truncated"],
        "stdout": b"".join(budget["stdout"]).decode("utf-8", "replace"),
        "stderr": b"".join(budget["stderr"]).decode("utf-8", "replace"),
        "exports": exports,
    }
`;

let pyodide = null;
let runFn = null;

async function init(ledgerUrl) {
  pyodide = await loadPyodide({
    indexURL: RUNTIME_DIR,
    env: { PYTHONHASHSEED: "0", HOME: "/home/pyodide" },
    stdout: () => {},
    stderr: () => {},
  });
  // pandas pulls numpy, python-dateutil, pytz and six from the same folder.
  await pyodide.loadPackage(["pandas"], { messageCallback: () => {}, errorCallback: () => {} });

  const response = await fetch(ledgerUrl, { cache: "force-cache" });
  if (!response.ok) throw new Error("The Round 1 ledger could not be loaded (" + response.status + ").");
  const ledger = new Uint8Array(await response.arrayBuffer());
  pyodide.FS.mkdirTree("/finquest/datasets");
  pyodide.FS.mkdirTree("/finquest/runs");
  pyodide.FS.mkdirTree("/finquest/driver");
  // Same names the server places next to the script.
  pyodide.FS.writeFile("/finquest/datasets/gringotts_ledger_r1.csv", ledger);
  pyodide.FS.writeFile("/finquest/datasets/dataset_1.csv", ledger);

  pyodide.runPython(DRIVER, { filename: "/finquest/driver/runner.py" });
  // Import pandas once now, so the first team run is as fast as every other run.
  pyodide.runPython("import numpy, pandas");
  runFn = pyodide.globals.get("_fq_run");
}

function sanitize(text) {
  // Same cleanup as the server: drop ANSI escapes and control characters except \n \r \t.
  const noAnsi = text.replace(/\x1b(?:\[[0-?]*[ -/]*[@-~]|\][^\x07]*(?:\x07|\x1b\\))/g, "");
  let out = "";
  for (const ch of noAnsi) {
    const code = ch.codePointAt(0);
    if (ch === "\n" || ch === "\r" || ch === "\t" || code >= 32) out += ch;
  }
  return out;
}

let runCounter = 0;

function run(source, outputLimit) {
  const started = performance.now();
  runCounter += 1;
  const proxy = runFn(source, runCounter, outputLimit);
  const raw = proxy.toJs({ dict_converter: Object.fromEntries });
  proxy.destroy();
  const durationMs = Math.max(1, Math.round(performance.now() - started));
  const stdout = sanitize(raw.stdout);
  const stderr = sanitize(raw.stderr);
  let status;
  let category = null;
  if (raw.truncated) {
    status = "failed";
    category = "output_limit";
  } else if (raw.exit_code === 0) {
    status = "succeeded";
  } else {
    status = "failed";
    category = stderr.includes("SyntaxError") ? "syntax_error" : "runtime_error";
  }
  return {
    status,
    stdout,
    stderr,
    exit_code: raw.exit_code,
    duration_ms: durationMs,
    output_truncated: Boolean(raw.truncated),
    error_category: category,
    exported_files: status === "succeeded" ? raw.exports : [],
  };
}

self.onmessage = async (event) => {
  const message = event.data || {};
  if (message.type === "init") {
    try {
      await init(message.ledgerUrl);
      self.postMessage({ type: "ready" });
    } catch (error) {
      self.postMessage({ type: "init-error", message: String((error && error.message) || error) });
    }
    return;
  }
  if (message.type === "run") {
    try {
      self.postMessage({ type: "result", id: message.id, result: run(message.source, message.outputLimit) });
    } catch (error) {
      self.postMessage({ type: "run-error", id: message.id, message: String((error && error.message) || error) });
    }
  }
};
