import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BorrowerMessagingApp } from "@/features/round-three/borrower-messaging";
import type { BorrowerSession } from "@/features/round-three/borrower-session";

const mocks = vi.hoisted(() => ({
  inbox: vi.fn(),
  scores: vi.fn(),
  open: vi.fn(),
  greet: vi.fn(),
  choose: vi.fn(),
  ask: vi.fn(),
  proceed: vi.fn(),
  offer: vi.fn(),
  negotiate: vi.fn(),
}));

vi.mock("@/lib/api/client", () => ({ borrowerNegotiationApi: mocks }));

const rowan: BorrowerSession = {
  borrower_id: "rowan-thorne",
  name: "Rowan Thorne",
  business_name: "Thorne Excavation Company",
  personality_type: "Sincere and operational",
  outstanding_debt: "64000.0000",
  initials: "RT",
  accent: "#86efac",
  status: "unopened",
  narrative_ending: null,
  questions_asked: 0,
  questions_remaining: 0,
  investigation_open: false,
  negotiation_turns_used: 0,
  negotiation_turns_remaining: 0,
  messages: [],
  choices: [],
  available_questions: [],
  offer: null,
  counteroffer: null,
  agreement: null,
  scheduled_payments: [],
  score: null,
  can_greet: true,
  can_choose: false,
  can_ask: false,
  can_proceed: false,
  can_offer: false,
  can_negotiate: false,
  negotiation_choices: [],
};

const greeted: BorrowerSession = {
  ...rowan,
  status: "in_conversation",
  can_greet: false,
  can_choose: true,
  can_ask: true,
  can_proceed: true,
  questions_remaining: 3,
  investigation_open: true,
  messages: [
    {
      seq: 1,
      sender: "bank",
      kind: "greeting",
      body: "Good morning, Rowan Thorne. I am representing Gringotts Wizarding Bank on behalf of FinQuest.",
      created_at: "2026-11-12T09:00:00Z",
    },
    {
      seq: 2,
      sender: "borrower",
      kind: "opening",
      body: "Thank you for reaching out.",
      created_at: "2026-11-12T09:00:01Z",
    },
  ],
  choices: [
    {
      choice_id: "rowan-thorne:opening:workable",
      text: "I understand your situation. We would like to find a workable arrangement.",
    },
  ],
  available_questions: [
    {
      question_id: "incoming_payments",
      prompt: "Are you expecting any payments or incoming revenue in the coming weeks?",
    },
  ],
};

describe("Borrower negotiation desk", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.inbox.mockResolvedValue({
      assigned_count: 1,
      borrowers: [
        {
          borrower_id: "rowan-thorne",
          name: "Rowan Thorne",
          business_name: "Thorne Excavation Company",
          personality_type: "Sincere and operational",
          outstanding_debt: "64000.0000",
          status: "unopened",
          preview: "Correspondence has not been opened.",
          initials: "RT",
          accent: "#86efac",
          closed: false,
        },
      ],
    });
    mocks.scores.mockResolvedValue({ borrowers: [], scored_borrowers: 0, average_final_score: null });
    mocks.open.mockResolvedValue(rowan);
    mocks.greet.mockResolvedValue(greeted);
  });

  it("lists the assigned borrower and auto-sends the persisted greeting", async () => {
    const user = userEvent.setup();
    mocks.choose.mockResolvedValue({
      ...greeted,
      can_choose: false,
      choices: [],
      messages: [
        ...greeted.messages,
        {
          seq: 3,
          sender: "bank",
          kind: "choice",
          body: "I understand your situation. We would like to find a workable arrangement.",
          created_at: "2026-11-12T09:01:00Z",
        },
      ],
    });
    render(<BorrowerMessagingApp onReturnToDashboard={vi.fn()} />);
    expect(await screen.findByRole("heading", { name: "Rowan Thorne" })).toBeVisible();
    expect(screen.queryByText("Lucius Malfoy")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Rowan Thorne/ }));
    expect(await screen.findByText("Thank you for reaching out.")).toBeVisible();
    await waitFor(() => expect(mocks.greet).toHaveBeenCalledWith("rowan-thorne"));
    expect(screen.getByText(/3 questions available/i)).toBeVisible();
    await user.click(screen.getByRole("button", { name: /workable arrangement/ }));
    await waitFor(() =>
      expect(mocks.choose).toHaveBeenCalledWith("rowan-thorne", "rowan-thorne:opening:workable"),
    );
  });

  it("opens chatOnly envelope deep-links without the inbox grid", async () => {
    render(
      <BorrowerMessagingApp
        onReturnToDashboard={vi.fn()}
        onBackToDesk={vi.fn()}
        initialBorrowerId="rowan-thorne"
        chatOnly
        approvedPrincipal={64000}
      />,
    );
    await waitFor(() => expect(mocks.open).toHaveBeenCalledWith("rowan-thorne"));
    expect(await screen.findByText("Thank you for reaching out.")).toBeVisible();
    expect(screen.queryByText("DEBTOR CORRESPONDENCE TERMINAL")).not.toBeInTheDocument();
    expect(screen.getByText(/Round 2 approved/i)).toBeVisible();
  });

  it("shows the backend score breakdown after an agreement", async () => {
    mocks.open.mockResolvedValue({
      ...rowan,
      status: "accepted",
      can_greet: false,
      narrative_ending: "positive",
      agreement: {
        source: "compromise",
        total_repayment: "30000.0000",
        immediate_payment: "7000.0000",
        narrative_ending: "positive",
      },
      scheduled_payments: [{ sequence_no: 1, amount: "11500.0000", due_date: "2026-12-06" }],
      score: {
        financial_recovery: "87.5000",
        deal_quality: "100.0000",
        negotiation_effectiveness: "79.0000",
        final_score: "89.5500",
        collected_cash: "7000.0000",
        committed_recovery: "30000.0000",
        narrative_ending: "positive",
        breakdown: {
          weights: {
            financial_recovery: "0.5000",
            deal_quality: "0.3000",
            negotiation_effectiveness: "0.2000",
          },
          financial_recovery: {
            points: "87.5000",
            weighted: "43.7500",
            collected_cash: "7000.0000",
            committed_recovery: "30000.0000",
            recovery_benchmark: "8000.0000",
            notes: ["Collected immediate cash is scored against the benchmark."],
          },
          deal_quality: {
            points: "100.0000",
            weighted: "30.0000",
            checks: [
              {
                check: "realistic_total",
                points: "25.0000",
                maximum: "25.0000",
                note: "The agreed total is realistic.",
              },
            ],
          },
          negotiation_effectiveness: {
            points: "79.0000",
            weighted: "15.8000",
            notes: ["Dialogue choices were scored from the catalog."],
          },
          notes: ["The narrative ending does not set the score."],
        },
      },
      messages: [
        {
          seq: 1,
          sender: "borrower",
          kind: "ending",
          body: "We have a settlement the crews can live with.",
          created_at: null,
        },
      ],
    });
    render(<BorrowerMessagingApp onReturnToDashboard={vi.fn()} />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /Rowan Thorne/ }));
    expect(await screen.findByRole("heading", { name: /Final score 89.55/ })).toBeVisible();
    expect(
      screen.getByText(/Scheduled instalments stay commitments|Future instalments below are promises/),
    ).toBeVisible();
    expect(screen.getByText("2026-12-06: 11,500 G scheduled")).toBeVisible();
    expect(screen.getByText(/Collected now 7,000 G/)).toBeVisible();
  });
});
