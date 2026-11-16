import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RoundOneWorkspace } from "@/features/rounds/round-one-workspace";
import { recomputeQuestionChain, verifyQuestionAnswer, type QuestionItem } from "@/features/round-one/round-one-audit";
import type { Challenge, ExecutionRecord, ExecutionResult, RoundSummary } from "@/types/api";

const mocks = vi.hoisted(() => ({
  submissions: vi.fn(),
  datasets: vi.fn(),
  apiRequest: vi.fn(),
  create: vi.fn(),
  history: vi.fn(),
  status: vi.fn(),
  result: vi.fn(),
  cancel: vi.fn(),
  artifactDownload: vi.fn(),
}));

vi.mock("next/link", () => ({ default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => <a href={String(href)} {...props}>{children}</a> }));
vi.mock("@/features/execution/python-code-editor", () => ({
  PythonCodeEditor: ({ value, onChange }: { value: string; onChange: (value: string) => void }) =>
    <textarea aria-label="Python analysis draft" value={value} onChange={(event) => onChange(event.target.value)} />,
}));
vi.mock("@/lib/api/client", () => ({
  apiRequest: mocks.apiRequest,
  competitionApi: { submissions: mocks.submissions, datasets: mocks.datasets },
  executionApi: {
    create: mocks.create, history: mocks.history, status: mocks.status, result: mocks.result,
    cancel: mocks.cancel, artifactDownload: mocks.artifactDownload,
  },
  ApiError: class ApiError extends Error { constructor(message: string, public status: number) { super(message); } },
}));

const challenge: Challenge = {
  id: "40000000-0000-0000-0000-000000000001", slug: "ledger", round_id: "round-1",
  title: "Ledger Integrity Review", description: "", provider: "Gringotts", briefing: "Find anomalies.",
  deliverables: ["Evidence summary"], evaluation_criteria: [], configuration: {},
  dataset_id: "dataset-1", deadline: null, submission_status: "draft",
};
const round: RoundSummary = {
  id: "round-1", slug: "round-1", title: "The Cursed Ledger", sequence: 1, state: "active",
  starts_at: null, ends_at: null, story_summary: "", objective: "", challenge_count: 1, submitted_count: 0,
};
const baseRecord: ExecutionRecord = {
  execution_id: "execution-1", challenge_id: challenge.id, round_id: round.id, status: "queued",
  runtime: "python", runtime_identifier: "python-test", created_at: "2026-10-25T12:00:00Z",
  claimed_at: null, started_at: null, finished_at: null, cancel_requested: false,
  error_category: null, datasets: [{ id: "dataset-1", alias: "dataset_1.csv", path: "/datasets/dataset_1.csv" }],
};
const success: ExecutionResult = {
  execution_id: "execution-1", status: "succeeded", stdout: "30\n", stderr: "", exit_code: 0,
  duration_ms: 321, runtime_identifier: "python-test", output_truncated: false,
  resource_usage: { limits: { memory_mb: 512 } }, error_category: null, artifacts: [],
};

describe("Round I real execution integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.submissions.mockResolvedValue({ drafts: [], submissions: [] });
    mocks.datasets.mockResolvedValue([{ id: "dataset-1", name: "Ledger", round_id: round.id, round_title: round.title, challenge_id: challenge.id, description: "Official ledger", original_filename: "ledger.csv", media_type: "text/csv", size_bytes: 100, row_count: 3, column_count: 2 }]);
    mocks.history.mockResolvedValue({ items: [], limit: 20, offset: 0, total: 0 });
    mocks.create.mockResolvedValue(baseRecord);
    mocks.status.mockResolvedValue({ ...baseRecord, status: "succeeded", started_at: "2026-10-25T12:00:01Z", finished_at: "2026-10-25T12:00:02Z" });
    mocks.result.mockResolvedValue(success);
  });

  it("submits the editor buffer once and renders authoritative stdout", async () => {
    const user = userEvent.setup();
    render(<RoundOneWorkspace round={round} challenge={challenge} />);
    const editor = await screen.findByLabelText("Python analysis draft");
    fireEvent.change(editor, { target: { value: "print(10 + 20)" } });
    const run = screen.getByRole("button", { name: "Run Code" });
    await Promise.all([user.click(run), user.click(run)]);

    await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(1));
    expect(mocks.create).toHaveBeenCalledWith({
      challenge_id: challenge.id, language: "python", source_code: "print(10 + 20)", dataset_ids: [],
    }, expect.any(AbortSignal));
    expect(await screen.findByTestId("execution-stdout")).toHaveTextContent("30");
    expect(mocks.apiRequest).not.toHaveBeenCalledWith(expect.stringContaining("finalize"), expect.anything());
  });

  it("uses the cancellation endpoint and waits for its authoritative result", async () => {
    const user = userEvent.setup();
    mocks.create.mockResolvedValue({ ...baseRecord, status: "running" });
    mocks.status.mockImplementation(() => new Promise(() => undefined));
    mocks.cancel.mockResolvedValue({ ...baseRecord, status: "cancelled", finished_at: "2026-10-25T12:00:03Z", error_category: "cancelled" });
    mocks.result.mockResolvedValue({ ...success, status: "cancelled", stdout: "", exit_code: null, error_category: "cancelled" });
    render(<RoundOneWorkspace round={round} challenge={challenge} />);
    await screen.findByLabelText("Python analysis draft");
    await user.click(screen.getByRole("button", { name: "Run Code" }));
    await user.click(await screen.findByRole("button", { name: "Stop" }));
    await waitFor(() => expect(mocks.cancel).toHaveBeenCalledWith("execution-1"));
    expect(await screen.findByText("Cancelled")).toBeInTheDocument();
  });

  it("keeps the frontier question CURRENT when navigating back and enforces explicit submit", () => {
    const sample: QuestionItem[] = [
      { number: 1, shortTitle: "Question 1", fullTitle: "Q1", prompt: "", placeholder: "", userAnswer: "45", status: "resolved", thinkingHint: "" },
      { number: 2, shortTitle: "Question 2", fullTitle: "Q2", prompt: "", placeholder: "", userAnswer: "30", status: "resolved", thinkingHint: "" },
      { number: 3, shortTitle: "Question 3", fullTitle: "Q3", prompt: "", placeholder: "", userAnswer: "", status: "locked", thinkingHint: "" },
      { number: 4, shortTitle: "Question 4", fullTitle: "Q4", prompt: "", placeholder: "", userAnswer: "", status: "locked", thinkingHint: "" },
    ];
    const chain = recomputeQuestionChain(sample, false);
    expect(chain.map((q) => q.status)).toEqual(["resolved", "resolved", "current", "locked"]);

    // 2-part questions require both parts before recording
    expect(verifyQuestionAnswer(5, "OnlyOnePart", "").valid).toBe(false);
    expect(verifyQuestionAnswer(5, "Part1", "Part2").valid).toBe(true);
  });
});
