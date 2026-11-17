import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import BorrowerEpisodeScreen from "@/features/round-three/studio/components/BorrowerEpisodeScreen";
import { BORROWERS } from "@/features/round-three/studio/constants";
import { day15Balance, withDay15Balances, type BorrowerContract } from "@/features/round-three/studio/round2-bridge";
import type { EpisodeView } from "@/lib/api/client";

const api = vi.hoisted(() => ({ list: vi.fn(), open: vi.fn(), ask: vi.fn(), proceed: vi.fn(), choose: vi.fn() }));
vi.mock("@/lib/api/client", () => {
  class ApiError extends Error {
    constructor(message: string, public status: number, public code = "request_failed") { super(message); }
  }
  return { ApiError, episodeApi: api };
});
const { ApiError } = await import("@/lib/api/client");

const elara = BORROWERS.filter((b) => b.slug === "elara-vance");
const QUESTIONS = [
  ["q1", "Are you expecting any payments or incoming revenue in the coming weeks?"],
  ["q2", "Are there any major expenses or financial obligations approaching?"],
  ["q3", "Could you explain what has affected your ability to meet the repayment schedule?"],
  ["q4", "Are there any assets or resources that could support a repayment arrangement?"],
  ["q5", "What repayment arrangement do you believe you could realistically maintain?"],
] as const;
const OPENING = "Thank you for seeing me in person. The Robe Guild's payment is late.";

function view(over: Partial<EpisodeView> & { asked?: string[] } = {}): EpisodeView {
  const asked = over.asked ?? [];
  const rest: Partial<EpisodeView> & { asked?: string[] } = { ...over };
  delete rest.asked;
  return {
    episode_id: "e1", borrower_id: "elara-vance", name: "Elara Vance", business_name: "Silverleaf Enchanted Looms",
    tone: "Diplomatic and measured", current_state: "ACTIVE_QUESTIONING",
    opening_letter: ["To the Emergency Treasury, Gringotts,", "The Robe Guild still has not paid.", "Elara Vance"],
    dialogue: { speaker: "Elara Vance", text: OPENING, mood: "neutral" },
    options: [], questions: QUESTIONS.map(([id, text]) => ({ id, text, asked: asked.includes(id) })),
    questions_asked: asked.length, questions_remaining: 5 - asked.length, question_limit: 5,
    can_ask: true, can_proceed: true, can_choose: false, outstanding: "55.1808",
    history: [{ id: "opening", speaker: "Elara Vance", kind: "borrower", text: OPENING }],
    settlement: null, ...rest,
  } as EpisodeView;
}

const B1 = view({
  current_state: "AWAITING_B1_CHOICE", can_proceed: false, can_choose: true,
  options: [
    { id: "b1_empathetic", text: "I understand. We should look for an arrangement the looms can actually keep." },
    { id: "b1_clarity", text: "Before any terms, I need a clear picture of what the looms can pay." },
    { id: "b1_firm", text: "Gringotts needs a commitment." },
  ],
});
const REACTION = "That is the first useful thing I have heard since the notice arrived.";
const B2 = (insight: boolean) => view({
  current_state: "AWAITING_B2_CHOICE", can_proceed: false, can_choose: true,
  dialogue: { speaker: "Elara Vance", text: REACTION, mood: "pleased" },
  options: [
    { id: "b2a_realistic", text: "Let us write a realistic arrangement." },
    { id: "b2a_lumpsum", text: "Gringotts needs one lump sum today." },
    ...(insight ? [{ id: "b2a_insight", text: "We will date the settlement to the Robe Guild paymaster's release." }] : []),
  ],
  history: [
    { id: "opening", speaker: "Elara Vance", kind: "borrower", text: OPENING },
    { id: "b1-reaction-b2a", speaker: "Elara Vance", kind: "borrower", text: REACTION },
  ],
});
const SETTLED = view({
  current_state: "SETTLED", can_ask: false, can_proceed: false, can_choose: false, asked: ["q1"],
  dialogue: { speaker: "Elara Vance", text: "The Guild date is real. Write it down.", mood: "pleased" },
  settlement: {
    status: "SETTLED", recovered_amount: "48.0073", remaining_outstanding: "7.1735",
    narrative: "The Guild date is real. Write it down.", contract_clause: "Guild payment clause.", bank_cash: "148.0073",
  },
});

const navigate = vi.fn();
const quoted = (text: string) => `\u201c${text}\u201d`;
function renderScreen() {
  return render(<BorrowerEpisodeScreen slug="elara-vance" navigate={navigate} borrowers={elara} />);
}
async function startDialogue() {
  api.open.mockResolvedValueOnce(view());
  api.proceed.mockResolvedValueOnce(B1);
  renderScreen();
  fireEvent.click(await screen.findByRole("button", { name: /Continue/i }));
  await screen.findByText(quoted(B1.options[0].text));
}

describe("Round 3 borrower negotiation screen", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it("shows the server opening letter, then the opening line and B1 choices after Continue", async () => {
    api.open.mockResolvedValueOnce(view());
    api.proceed.mockResolvedValueOnce(B1);
    renderScreen();
    expect(await screen.findByText("The Robe Guild still has not paid.")).toBeInTheDocument();
    expect(screen.getByText(/DAY-15 BALANCE 55.1808 G/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    expect(await screen.findByText(OPENING)).toBeInTheDocument();
    expect(api.proceed).toHaveBeenCalledTimes(1);
    expect(screen.getByText(quoted(B1.options[2].text))).toBeInTheDocument();
  });

  it("asks a question and shows that borrower's answer in the conversation", async () => {
    await startDialogue();
    const answer = "Yes. The Robe Guild owes Silverleaf for the finished silverthread order.";
    api.ask.mockResolvedValueOnce({
      ...B1, asked: undefined,
      questions: B1.questions.map((q) => ({ ...q, asked: q.id === "q1" })), questions_asked: 1, questions_remaining: 4,
      history: [...B1.history, { id: "ask-q1", speaker: "Treasury Envoy", kind: "question", text: QUESTIONS[0][1] },
        { id: "answer-q1", speaker: "Elara Vance", kind: "borrower", text: answer }],
    });
    fireEvent.click(screen.getByRole("button", { name: /ASK A QUESTION \(5 left\)/i }));
    fireEvent.click(screen.getByText(QUESTIONS[0][1]));
    expect(await screen.findByText(answer)).toBeInTheDocument();
    expect(api.ask).toHaveBeenCalledWith("elara-vance", "q1");
    fireEvent.click(screen.getByLabelText(/Dialogue panel/i));
    expect(await screen.findByRole("button", { name: /ASK A QUESTION \(4 left\)/i })).toBeInTheDocument();
  });

  it("goes from B1 to B2 and only renders the options the server unlocked", async () => {
    await startDialogue();
    api.choose.mockResolvedValueOnce(B2(false));
    fireEvent.click(screen.getByText(quoted(B1.options[0].text)));
    fireEvent.click(await screen.findByLabelText(/Dialogue panel/i));
    expect(await screen.findByText(REACTION)).toBeInTheDocument();
    expect(screen.getByText(quoted("Gringotts needs one lump sum today."))).toBeInTheDocument();
    expect(screen.queryByText(/paymaster's release/)).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/hidden|insight|guild_payment|trust/i);
  });

  it("keeps the conversation and refreshes state when a question is rejected with 409", async () => {
    await startDialogue();
    api.ask.mockRejectedValueOnce(new ApiError("That question has already been asked.", 409));
    api.open.mockResolvedValueOnce({ ...B1, questions: B1.questions.map((q) => ({ ...q, asked: q.id === "q1" })), questions_remaining: 4 });
    fireEvent.click(screen.getByRole("button", { name: /ASK A QUESTION/i }));
    fireEvent.click(screen.getByText(QUESTIONS[0][1]));
    expect(await screen.findByRole("alert")).toHaveTextContent(/already been asked.*refreshed/i);
    expect(screen.getByRole("heading", { name: /Elara Vance/i })).toBeInTheDocument();
    expect(screen.queryByText(/Not Funded/i)).not.toBeInTheDocument();
    await waitFor(() => expect(api.open).toHaveBeenCalledTimes(2));
    expect(screen.getByText(quoted(B1.options[0].text))).toBeInTheDocument();
  });

  it("shows a 422 message without losing the negotiation", async () => {
    await startDialogue();
    api.choose.mockRejectedValueOnce(new ApiError("That response is not available.", 422));
    api.open.mockResolvedValueOnce(B1);
    fireEvent.click(screen.getByText(quoted(B1.options[1].text)));
    expect(await screen.findByRole("alert")).toHaveTextContent("That response is not available.");
    expect(await screen.findByText(quoted(B1.options[1].text))).toBeInTheDocument();
  });

  it("after a settlement timeout re-reads the server instead of settling twice", async () => {
    await startDialogue();
    api.choose.mockResolvedValueOnce(B2(true));
    fireEvent.click(screen.getByText(quoted(B1.options[0].text)));
    fireEvent.click(await screen.findByLabelText(/Dialogue panel/i));
    await screen.findByText(/paymaster's release/);
    api.choose.mockRejectedValueOnce(new ApiError("The server did not respond in time.", 408, "timeout"));
    api.open.mockResolvedValueOnce(SETTLED);
    fireEvent.click(screen.getByText(/paymaster's release/));
    expect(await screen.findByRole("alert")).toHaveTextContent(/nothing is sent twice/i);
    expect(api.choose).toHaveBeenCalledTimes(2);
    fireEvent.click(await screen.findByLabelText(/Dialogue panel/i));
    expect(await screen.findByText("TOTAL RECOVERED")).toBeInTheDocument();
    expect(api.choose).toHaveBeenCalledTimes(2);
  });

  it("ignores a second click while a response is pending", async () => {
    await startDialogue();
    let release: (value: EpisodeView) => void = () => undefined;
    api.choose.mockReturnValueOnce(new Promise<EpisodeView>((resolve) => { release = resolve; }));
    const option = screen.getByText(quoted(B1.options[0].text));
    fireEvent.click(option);
    fireEvent.click(option);
    await act(async () => release(B2(false)));
    expect(api.choose).toHaveBeenCalledTimes(1);
  });

  it("restores a settled negotiation on reload with Day-15 labels", async () => {
    api.open.mockResolvedValueOnce(SETTLED);
    renderScreen();
    expect(await screen.findByText("TOTAL RECOVERED")).toBeInTheDocument();
    expect(screen.getByText(/DAY-15 BALANCE: 55.1808 G/)).toBeInTheDocument();
    expect(screen.getByText(/SETTLED · 48.007 G of 55.1808 G/)).toBeInTheDocument();
    expect(api.choose).not.toHaveBeenCalled();
  });

  it("shows a specific state for an unfunded borrower and a retry for connection errors", async () => {
    api.open.mockRejectedValueOnce(new ApiError("This borrower was not funded by your Round 2 contract.", 404));
    const first = renderScreen();
    expect(await screen.findByText("Borrower Not Funded")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
    first.unmount();
    api.open.mockRejectedValueOnce(new ApiError("The server could not be reached.", 0, "network_error"));
    api.open.mockResolvedValueOnce(view());
    renderScreen();
    fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
    expect(await screen.findByText("The Robe Guild still has not paid.")).toBeInTheDocument();
  });
});

describe("Defaulted borrower", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows the default notice, no questions, and a 0 G receipt", async () => {
    const notice = "You lent against the gross. The real column could not carry a single instalment. The box is empty.";
    const defaulted = view({
      borrower_id: "elara-vance", current_state: "ACTIVE_QUESTIONING", can_proceed: false, can_choose: true, can_ask: false,
      questions: [], questions_remaining: 0,
      opening_letter: ["To the recovery clerks,", "The yard has stopped.", "Dorian Blackwood"],
      dialogue: { speaker: "Elara Vance", text: notice, mood: "tense" },
      options: [{ id: "acknowledge_default", text: "Record the default and write off the balance." }],
    });
    api.open.mockResolvedValueOnce(defaulted);
    api.choose.mockResolvedValueOnce({
      ...defaulted, current_state: "SETTLED", can_choose: false, options: [],
      dialogue: { speaker: "Elara Vance", text: "Write it off.", mood: "tense" },
      settlement: { status: "SETTLED", recovered_amount: "0.0000", remaining_outstanding: "55.1808",
        narrative: "Write it off.", contract_clause: "Default clause: the borrower cannot repay.", bank_cash: "100.0000" },
    });
    renderScreen();
    expect(await screen.findByText("The yard has stopped.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    expect(api.proceed).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByText(quoted("Record the default and write off the balance.")));
    expect(screen.queryByRole("button", { name: /ASK A QUESTION/i })).not.toBeInTheDocument();
    fireEvent.click(await screen.findByLabelText(/Dialogue panel/i));
    fireEvent.click(await screen.findByLabelText(/Dialogue panel/i));
    expect(await screen.findByText("TOTAL RECOVERED")).toBeInTheDocument();
    expect(screen.getByText(/Default clause/)).toBeInTheDocument();
    expect(screen.getAllByText("0 G").length).toBeGreaterThan(0);
    expect(api.choose).toHaveBeenCalledTimes(1);
  });
});

describe("Borrowers desk Day-15 balance", () => {
  const contract = (slug: string, allocated: number, rate: number | null): BorrowerContract => ({
    slug, round2Key: slug.split("-")[0], allocatedAmount: allocated, outstandingBalance: 57.2,
    annualInterestRate: rate, durationMonths: 6, monthlyInstalment: 9.53, totalRepayment: 57.2, totalInterest: 2.2,
  });

  it("uses the server's Day-15 balance instead of the contractual repayment", () => {
    const [elaraContract] = withDay15Balances([contract("elara-vance", 55, 8)], { "elara-vance": 55.1808 });
    expect(elaraContract.outstandingBalance).toBe(55.1808);
    expect(elaraContract.totalRepayment).toBe(57.2);
  });

  it("falls back to the same simple-interest formula when the server list is unavailable", () => {
    expect(day15Balance(55, 8)).toBe(55.1808);
    expect(day15Balance(64, 10)).toBe(64.263);
    expect(day15Balance(20, null)).toBe(20);
    const [fallback] = withDay15Balances([contract("mira-selwyn", 59, 10)], null);
    expect(fallback.outstandingBalance).toBe(59.2425);
  });
});
