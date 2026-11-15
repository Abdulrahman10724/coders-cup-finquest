"""Datatypes for the borrower negotiation game. Dialogue and thresholds live in catalog.py."""

from dataclasses import dataclass, field
from datetime import date, datetime
from decimal import Decimal
from uuid import UUID


class NegotiationError(Exception):
    def __init__(self, status: int, message: str) -> None:
        super().__init__(message)
        self.status = status
        self.message = message


@dataclass(frozen=True)
class Effects:
    trust: int = 0
    resistance: int = 0
    disclosure: int = 0
    willingness: int = 0


@dataclass(frozen=True)
class Choice:
    choice_id: str
    text: str
    reply: str
    next_scene: str
    effects: Effects
    strategic_value: int


@dataclass(frozen=True)
class Scene:
    scene_id: str
    choices: tuple[Choice, ...]


@dataclass(frozen=True)
class QuestionAnswer:
    question_id: str
    answer: str
    disclosed: dict[str, str]
    effects: Effects


@dataclass(frozen=True)
class OfferRules:
    hard_reject_below: Decimal
    counter_floor: Decimal
    accept_low: Decimal
    accept_high: Decimal
    unaffordable_above: Decimal
    min_immediate: Decimal
    max_immediate: Decimal
    willingness_flex: Decimal
    tightening: Decimal
    rule: str
    counter_total: Decimal
    counter_immediate: Decimal
    counter_installment: Decimal
    counter_count: int
    counter_day: int
    counter_message: str
    accept_message: str
    reject_message: str
    positive_immediate: Decimal
    positive_total: Decimal
    gate_willingness: int = 0
    gate_disclosure: int = 0
    path_a_low: Decimal = Decimal("0")
    path_a_high: Decimal = Decimal("0")
    path_a_immediate_max: Decimal = Decimal("0")
    path_b_low: Decimal = Decimal("0")
    path_b_high: Decimal = Decimal("0")
    path_b_immediate_min: Decimal = Decimal("0")
    path_b_immediate_max: Decimal = Decimal("0")


@dataclass(frozen=True)
class NegotiationChoice:
    choice_id: str
    text: str
    reply: str
    effects: Effects
    resolution: str
    effectiveness: int
    compromise_total: Decimal | None = None
    compromise_immediate: Decimal | None = None
    compromise_installment: Decimal | None = None
    compromise_count: int = 0
    compromise_day: int = 0
    gate_kind: str = "willingness"
    gate_min: int = 0
    success_resolution: str = "compromise"
    fail_resolution: str = "continue"


@dataclass(frozen=True)
class Borrower:
    borrower_id: str
    name: str
    business_name: str
    profile: str
    personality_type: str
    communication_style: str
    tone: str
    cooperation_level: str
    resistance_level: str
    disclosure_tendency: str
    outstanding: Decimal
    immediate_cash: Decimal
    admitted_cash: Decimal
    extra_immediate: Decimal
    inflow_amount: Decimal
    inflow_days: int
    obligation_amount: Decimal
    obligation_days: int
    difficulty: str
    assets_description: str
    minimum_viable: Decimal
    recovery_benchmark: Decimal
    cushion: Decimal
    proposed_total: Decimal
    sensible_total: Decimal
    initial_trust: int
    initial_resistance: int
    initial_disclosure: int
    initial_willingness: int
    opening_line: str
    scenes: dict[str, Scene]
    questions: dict[str, QuestionAnswer]
    rules: OfferRules
    negotiation: dict[int, tuple[NegotiationChoice, ...]]
    endings: dict[str, str]
    initials: str
    accent: str
    sort_order: int

    @property
    def net_inflow(self) -> Decimal:
        return self.inflow_amount - self.obligation_amount

    @property
    def capacity(self) -> Decimal:
        return self.immediate_cash + self.net_inflow


@dataclass(frozen=True)
class ScoringWeights:
    financial_recovery: Decimal
    deal_quality: Decimal
    negotiation_effectiveness: Decimal


@dataclass
class Message:
    seq: int
    sender: str
    kind: str
    body: str
    choice_id: str | None = None
    question_id: str | None = None
    payload: dict = field(default_factory=dict)
    created_at: datetime | None = None
    persisted: bool = False


@dataclass
class QuestionRecord:
    question_id: str
    answer: str
    disclosed: dict[str, str]
    persisted: bool = False


@dataclass
class FormalOffer:
    total: Decimal
    immediate: Decimal
    installment_amount: Decimal
    installment_count: int
    first_payment_date: date | None
    decision: str
    persisted: bool = False


@dataclass
class CounterOffer:
    total: Decimal
    immediate: Decimal
    installment_amount: Decimal
    installment_count: int
    first_payment_date: date
    message: str
    persisted: bool = False


@dataclass
class NegotiationTurn:
    turn_number: int
    choice_id: str
    choice_text: str
    borrower_reply: str
    outcome: str
    persisted: bool = False


@dataclass
class ScheduledPayment:
    sequence_no: int
    amount: Decimal
    due_date: date
    persisted: bool = False


@dataclass
class Agreement:
    source: str
    total: Decimal
    immediate: Decimal
    narrative_ending: str
    persisted: bool = False


@dataclass
class ScoreRecord:
    financial_recovery: Decimal
    deal_quality: Decimal
    negotiation_effectiveness: Decimal
    final_score: Decimal
    collected_cash: Decimal
    committed_recovery: Decimal
    breakdown: dict
    persisted: bool = False


@dataclass
class Session:
    session_id: UUID
    team_id: UUID
    borrower_id: str
    status: str
    scene_id: str
    trust: int
    resistance: int
    disclosure: int
    settlement_willingness: int
    investigation_closed: bool = False
    greeting_sent_at: datetime | None = None
    offer_submitted_at: datetime | None = None
    closed_at: datetime | None = None
    narrative_ending: str | None = None
    messages: list[Message] = field(default_factory=list)
    questions: list[QuestionRecord] = field(default_factory=list)
    decision_keys: set[str] = field(default_factory=set)
    offer: FormalOffer | None = None
    counteroffer: CounterOffer | None = None
    turns: list[NegotiationTurn] = field(default_factory=list)
    agreement: Agreement | None = None
    payments: list[ScheduledPayment] = field(default_factory=list)
    score: ScoreRecord | None = None
    persisted: bool = False


@dataclass(frozen=True)
class LoanOverride:
    outstanding: Decimal
    disbursed: Decimal | None
