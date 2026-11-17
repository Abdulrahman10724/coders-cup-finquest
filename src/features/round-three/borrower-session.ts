export interface BorrowerCard {
  borrower_id: string;
  name: string;
  business_name: string;
  personality_type: string;
  outstanding_debt: string;
  status: "unopened" | "in_conversation" | "offer_stage" | "negotiating" | "accepted" | "rejected";
  preview: string;
  initials: string;
  accent: string;
  closed: boolean;
}

export interface BorrowerInbox {
  borrowers: BorrowerCard[];
  assigned_count: number;
}

export interface ChatEntry {
  seq: number;
  sender: "bank" | "borrower" | "system";
  kind: string;
  body: string;
  created_at: string | null;
}

export interface DialogueChoice {
  choice_id: string;
  text: string;
}

export interface FinancialQuestion {
  question_id: string;
  prompt: string;
}

export interface MoneyTerms {
  total_repayment: string;
  immediate_payment: string;
  installment_amount: string;
  installment_count: number;
  first_payment_date: string | null;
  decision?: string;
  message?: string;
}

export interface ScoreCheck {
  check: string;
  points: string;
  maximum: string;
  note: string;
}

export interface BorrowerScore {
  financial_recovery: string;
  deal_quality: string;
  negotiation_effectiveness: string;
  final_score: string;
  collected_cash: string;
  committed_recovery: string;
  narrative_ending: string | null;
  breakdown: {
    weights: { financial_recovery: string; deal_quality: string; negotiation_effectiveness: string };
    financial_recovery: { points: string; weighted: string; collected_cash: string; committed_recovery: string; recovery_benchmark: string; notes: string[] };
    deal_quality: { points: string; weighted: string; checks: ScoreCheck[] };
    negotiation_effectiveness: { points: string; weighted: string; notes: string[] };
    notes: string[];
  };
}

export interface BorrowerSession {
  borrower_id: string;
  name: string;
  business_name: string;
  personality_type: string;
  profile?: string;
  tone?: string;
  communication_style?: string;
  outstanding_debt: string;
  approved_principal?: string | null;
  initials: string;
  accent: string;
  status: BorrowerCard["status"];
  narrative_ending: "positive" | "neutral" | "negative" | null;
  questions_asked: number;
  questions_remaining: number;
  investigation_open: boolean;
  negotiation_turns_used: number;
  negotiation_turns_remaining: number;
  messages: ChatEntry[];
  choices: DialogueChoice[];
  available_questions: FinancialQuestion[];
  offer: MoneyTerms | null;
  counteroffer: MoneyTerms | null;
  agreement: { source: string; total_repayment: string; immediate_payment: string; narrative_ending: string | null } | null;
  scheduled_payments: { sequence_no: number; amount: string; due_date: string }[];
  score: BorrowerScore | null;
  can_greet: boolean;
  can_choose: boolean;
  can_ask: boolean;
  can_proceed: boolean;
  can_offer: boolean;
  can_negotiate: boolean;
  negotiation_choices: DialogueChoice[];
  shared_liquidity?: { available_liquidity: string; unrestricted_cash: string } | null;
}

export function isClosedSession(session: Pick<BorrowerSession, "status">): boolean {
  return session.status === "accepted" || session.status === "rejected";
}

export interface OfferDraft {
  total_repayment: string;
  immediate_payment: string;
  installment_amount: string;
  installment_count: number;
  first_payment_date: string | null;
}

export interface TeamScoreReport {
  borrowers: { borrower_id: string; name: string; status: string; narrative_ending: string | null; score: BorrowerScore | null }[];
  scored_borrowers: number;
  average_final_score: string | null;
}

export const STATUS_LABEL: Record<BorrowerCard["status"], string> = {
  unopened: "Unopened",
  in_conversation: "In progress",
  offer_stage: "Offer pending",
  negotiating: "Negotiating",
  accepted: "Accepted",
  rejected: "Rejected",
};

export function galleons(value: string | number): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return String(value);
  return `${amount.toLocaleString("en-GB", { maximumFractionDigits: 4 })} G`;
}
