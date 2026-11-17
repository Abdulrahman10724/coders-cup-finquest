import { afterEach, describe, expect, it, vi } from "vitest";
import { BrowserEngineUnavailable, browserPython, runWorkbenchPython } from "@/features/round-one/browser-python";
import type { WorkbenchRunResponse } from "@/types/api";

const response = (overrides: Partial<WorkbenchRunResponse> = {}): WorkbenchRunResponse => ({
  execution_id: "x", status: "succeeded", stdout: "ok\n", stderr: "", exit_code: 0, duration_ms: 5,
  runtime_identifier: "test", output_truncated: false, error_category: null, exported_files: [], ...overrides,
});

describe("Round 1 Python engine selection", () => {
  afterEach(() => vi.restoreAllMocks());

  it("runs in the browser and never calls the server", async () => {
    vi.spyOn(browserPython, "supported").mockReturnValue(true);
    vi.spyOn(browserPython, "run").mockResolvedValue(response({ stdout: "browser\n" }));
    const server = vi.fn();
    const result = await runWorkbenchPython("print('x')", server);
    expect(result.engine).toBe("browser");
    expect(result.stdout).toBe("browser\n");
    expect(server).not.toHaveBeenCalled();
  });

  it("does not re-run a team's failing script on the server", async () => {
    vi.spyOn(browserPython, "supported").mockReturnValue(true);
    vi.spyOn(browserPython, "run").mockResolvedValue(response({ status: "failed", exit_code: 1, error_category: "runtime_error" }));
    const server = vi.fn();
    const result = await runWorkbenchPython("raise ValueError()", server);
    expect(result.status).toBe("failed");
    expect(server).not.toHaveBeenCalled();
  });

  it("uses the server only when the browser engine cannot start", async () => {
    vi.spyOn(browserPython, "supported").mockReturnValue(true);
    vi.spyOn(browserPython, "run").mockRejectedValue(new BrowserEngineUnavailable("blocked download"));
    const server = vi.fn().mockResolvedValue(response({ stdout: "server\n" }));
    const result = await runWorkbenchPython("print('x')", server);
    expect(result.engine).toBe("server");
    expect(server).toHaveBeenCalledTimes(1);
  });

  it("uses the server directly in browsers without WebAssembly workers", async () => {
    vi.spyOn(browserPython, "supported").mockReturnValue(false);
    const run = vi.spyOn(browserPython, "run");
    const server = vi.fn().mockResolvedValue(response());
    expect((await runWorkbenchPython("print('x')", server)).engine).toBe("server");
    expect(run).not.toHaveBeenCalled();
  });
});
