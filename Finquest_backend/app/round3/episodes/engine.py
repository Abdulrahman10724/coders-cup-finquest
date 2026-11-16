"""Deterministic negotiation state machine. Story text lives in stories.py."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from decimal import Decimal
from uuid import UUID, uuid4

from app.round3.borrowers.money import money, text_money
from app.round3.episodes.formula import actual_recovery, ending_position, recovery_ratio
from app.round3.episodes.stories import SCRIPT_VERSION, BorrowerEpisode, EPISODES_BY_ID

SCENARIO_VERSION = "day15-immediate-v1"
QUESTION_LIMIT = 5

NOT_STARTED = "NOT_STARTED"
ACTIVE_QUESTIONING = "ACTIVE_QUESTIONING"
AWAITING_B1_CHOICE = "AWAITING_B1_CHOICE"
AWAITING_B2_CHOICE = "AWAITING_B2_CHOICE"
SETTLED = "SETTLED"

QUESTION_STATES = {ACTIVE_QUESTIONING, AWAITING_B1_CHOICE, AWAITING_B2_CHOICE}
B1_STATES = {ACTIVE_QUESTIONING, AWAITING_B1_CHOICE}


class EpisodeError(Exception):
    def __init__(self, status: int, message: str) -> None:
        super().__init__(message)
        self.status = status
        self.message = message


@dataclass
class EpisodeRun:
    episode_id: UUID
    team_id: UUID
    borrower_id: str
    round2_contract_id: UUID | None
    scenario_version: str
    episode_script_version: str
    current_state: str
    active_branch: str | None
    asked_question_ids: list[str]
    chosen_b1_option: str | None
    chosen_b2_option: str | None
    trust: int
    pressure: int
    flags: set[str]
    hidden_choice_used: bool
    ending_type: str | None
    ending_position: Decimal | None
    recovery_ratio: Decimal | None
    initial_outstanding: Decimal
    recovery_capacity: Decimal
    recovered_amount: Decimal | None
    remaining_outstanding: Decimal | None
    principal: Decimal
    annual_interest_rate: Decimal
    accrued_interest: Decimal
    payments_received: Decimal
    calculation: dict
    history: list[dict]
    events: list[dict] = field(default_factory=list)
    completion_timestamp: datetime | None = None
    cash_credited: bool = False
    compatibility_score: Decimal | None = None
    bank_cash: Decimal | None = None
    capacity_version: str = ""


def script_for(borrower_id: str) -> BorrowerEpisode:
    try:
        return EPISODES_BY_ID[borrower_id]
    except KeyError as exc:
        raise EpisodeError(404, "That borrower is not part of this round.") from exc


def new_episode(
    *,
    team_id: UUID,
    borrower_id: str,
    contract_id: UUID | None,
    principal: Decimal,
    annual_interest_rate: Decimal,
    accrued_interest: Decimal,
    payments: Decimal,
    outstanding: Decimal,
    capacity: Decimal,
    capacity_version: str,
) -> EpisodeRun:
    script = script_for(borrower_id)
    if outstanding <= 0:
        raise EpisodeError(422, "This loan has no Day-15 balance left to negotiate.")
    run = EpisodeRun(
        episode_id=uuid4(),
        team_id=team_id,
        borrower_id=borrower_id,
        round2_contract_id=contract_id,
        scenario_version=SCENARIO_VERSION,
        episode_script_version=SCRIPT_VERSION,
        current_state=ACTIVE_QUESTIONING,
        active_branch=None,
        asked_question_ids=[],
        chosen_b1_option=None,
        chosen_b2_option=None,
        trust=0,
        pressure=0,
        flags=set(),
        hidden_choice_used=False,
        ending_type=None,
        ending_position=None,
        recovery_ratio=None,
        initial_outstanding=money(outstanding),
        recovery_capacity=money(capacity),
        recovered_amount=None,
        remaining_outstanding=None,
        principal=money(principal),
        annual_interest_rate=Decimal(str(annual_interest_rate)),
        accrued_interest=money(accrued_interest),
        payments_received=money(payments),
        calculation={},
        history=[{
            "id": "opening",
            "speaker": script.name,
            "kind": "borrower",
            "text": script.opening_line,
            "mood": "neutral",
        }],
        capacity_version=capacity_version,
    )
    _event(run, "episode_started", {"state": ACTIVE_QUESTIONING})
    return run


def _event(run: EpisodeRun, event_type: str, payload: dict) -> None:
    run.events.append({
        "seq": len(run.events) + 1,
        "event_type": event_type,
        "payload": payload,
        "created_at": datetime.now(timezone.utc).isoformat(),
    })


def _guard_open(run: EpisodeRun) -> None:
    if run.current_state == SETTLED:
        raise EpisodeError(409, "This negotiation is settled and cannot be changed.")


def proceed(run: EpisodeRun) -> EpisodeRun:
    _guard_open(run)
    if run.current_state == AWAITING_B1_CHOICE:
        return run
    if run.current_state != ACTIVE_QUESTIONING:
        raise EpisodeError(409, "The negotiation has already moved past questioning.")
    run.current_state = AWAITING_B1_CHOICE
    _event(run, "proceed", {"state": run.current_state, "questions_asked": list(run.asked_question_ids)})
    return run


def ask(run: EpisodeRun, question_id: str) -> EpisodeRun:
    _guard_open(run)
    if run.current_state not in QUESTION_STATES:
        raise EpisodeError(409, "Questions are closed for this negotiation.")
    script = script_for(run.borrower_id)
    if question_id in run.asked_question_ids:
        raise EpisodeError(409, "That question has already been asked.")
    if len(run.asked_question_ids) >= QUESTION_LIMIT:
        raise EpisodeError(409, "Five questions is the maximum for this borrower.")
    match = next((item for item in script.questions if item.question_id == question_id), None)
    if match is None:
        raise EpisodeError(422, "That question is not part of this interview.")
    run.asked_question_ids.append(question_id)
    run.trust += match.trust
    run.pressure += match.pressure
    run.flags.update(match.flags)
    run.history.append({
        "id": f"ask-{question_id}",
        "speaker": "Treasury Envoy",
        "kind": "question",
        "text": match.prompt,
        "mood": "neutral",
    })
    run.history.append({
        "id": f"answer-{question_id}",
        "speaker": script.name,
        "kind": "borrower",
        "text": match.answer,
        "mood": "neutral",
    })
    _event(run, "question_asked", {
        "question_id": question_id,
        "trust_delta": match.trust,
        "pressure_delta": match.pressure,
        "flags": list(match.flags),
    })
    return run


def _visible_b2(run: EpisodeRun):
    script = script_for(run.borrower_id)
    branch = script.branches[run.active_branch or ""]
    visible = []
    for option in branch.options:
        if option.hidden and option.requires_flag not in run.flags:
            continue
        visible.append(option)
    return branch, visible


def choose(run: EpisodeRun, option_id: str) -> EpisodeRun:
    if run.current_state == SETTLED:
        if option_id == run.chosen_b2_option:
            return run
        raise EpisodeError(409, "This negotiation is settled and cannot be changed.")
    script = script_for(run.borrower_id)
    if run.current_state in B1_STATES:
        option = next((item for item in script.b1_options if item.option_id == option_id), None)
        if option is None:
            raise EpisodeError(422, "That response is not available.")
        if run.current_state == ACTIVE_QUESTIONING:
            run.current_state = AWAITING_B1_CHOICE
        run.chosen_b1_option = option.option_id
        run.trust += option.trust
        run.pressure += option.pressure
        run.active_branch = option.branch_id
        run.current_state = AWAITING_B2_CHOICE
        branch = script.branches[option.branch_id]
        run.history.append({
            "id": f"b1-{option.option_id}",
            "speaker": "Treasury Envoy",
            "kind": "envoy",
            "text": option.text,
            "mood": branch.mood,
        })
        run.history.append({
            "id": f"b1-reaction-{option.branch_id}",
            "speaker": script.name,
            "kind": "borrower",
            "text": branch.reaction,
            "mood": branch.mood,
        })
        _event(run, "b1_selected", {
            "option_id": option.option_id,
            "branch": option.branch_id,
            "trust_delta": option.trust,
            "pressure_delta": option.pressure,
        })
        return run
    if run.current_state != AWAITING_B2_CHOICE:
        raise EpisodeError(409, "Choose a first response before the final terms.")
    branch, visible = _visible_b2(run)
    option = next((item for item in visible if item.option_id == option_id), None)
    if option is None:
        hidden = next((item for item in branch.options if item.option_id == option_id and item.hidden), None)
        if hidden is not None:
            raise EpisodeError(422, "That response is not available.")
        raise EpisodeError(422, "That response belongs to a different path.")
    run.chosen_b2_option = option.option_id
    run.trust += option.trust
    run.pressure += option.pressure
    run.hidden_choice_used = option.hidden
    if option.ending not in script.ranges:
        raise EpisodeError(500, "This path has no approved recovery range.")
    position, position_breakdown = ending_position(
        trust=run.trust,
        pressure=run.pressure,
        hidden_choice_used=run.hidden_choice_used,
        flags=run.flags,
        position_bonuses=script.position_bonuses,
    )
    low, high = script.ranges[option.ending]
    ratio = recovery_ratio(low, high, position)
    calculated, recovered, clip = actual_recovery(run.initial_outstanding, ratio, run.recovery_capacity)
    remaining = money(run.initial_outstanding - recovered)
    run.ending_type = option.ending
    run.ending_position = position
    run.recovery_ratio = ratio
    run.recovered_amount = recovered
    run.remaining_outstanding = remaining
    run.current_state = SETTLED
    run.completion_timestamp = datetime.now(timezone.utc)
    run.calculation = {
        "scenario_version": run.scenario_version,
        "script_version": run.episode_script_version,
        "capacity_version": run.capacity_version,
        "principal": text_money(run.principal),
        "annual_interest_rate_percent": format(run.annual_interest_rate, "f"),
        "accrued_interest": text_money(run.accrued_interest),
        "payments_received": text_money(run.payments_received),
        "outstanding": text_money(run.initial_outstanding),
        "recovery_capacity": text_money(run.recovery_capacity),
        "ending_type": option.ending,
        "range_min": format(low, "f"),
        "range_max": format(high, "f"),
        "position": position_breakdown,
        "recovery_ratio": format(ratio, "f"),
        "calculated_recovery": text_money(calculated),
        "actual_recovered": text_money(recovered),
        "clip_reason": clip,
        "immediate_credit": text_money(recovered),
        "delayed_credit": "0.0000",
        "payout_policy": "immediate_100",
    }
    run.history.append({
        "id": f"b2-{option.option_id}",
        "speaker": "Treasury Envoy",
        "kind": "envoy",
        "text": option.text,
        "mood": option.mood,
    })
    run.history.append({
        "id": f"ending-{option.option_id}",
        "speaker": script.name,
        "kind": "borrower",
        "text": option.reaction,
        "mood": option.mood,
    })
    _event(run, "b2_selected", {
        "option_id": option.option_id,
        "hidden": option.hidden,
        "trust_delta": option.trust,
        "pressure_delta": option.pressure,
        "ending_type": option.ending,
        "calculation": run.calculation,
    })
    return run


def _options(run: EpisodeRun) -> list[dict]:
    script = script_for(run.borrower_id)
    if run.current_state == AWAITING_B1_CHOICE:
        return [{"id": item.option_id, "text": item.text} for item in script.b1_options]
    if run.current_state == AWAITING_B2_CHOICE:
        _, visible = _visible_b2(run)
        return [{"id": item.option_id, "text": item.text} for item in visible]
    return []


def _current_dialogue(run: EpisodeRun) -> dict:
    script = script_for(run.borrower_id)
    for item in reversed(run.history):
        if item["kind"] == "borrower":
            return {
                "speaker": script.name,
                "text": item["text"],
                "mood": item.get("mood", "neutral"),
            }
    return {"speaker": script.name, "text": script.opening_line, "mood": "neutral"}


def _settlement(run: EpisodeRun) -> dict | None:
    if run.current_state != SETTLED or run.recovered_amount is None:
        return None
    script = script_for(run.borrower_id)
    option = None
    if run.active_branch and run.chosen_b2_option:
        option = next(
            (item for item in script.branches[run.active_branch].options if item.option_id == run.chosen_b2_option),
            None,
        )
    clause = option.clause if option and option.clause else (
        "The parchment may mention a later date. Gringotts credits only the Galleons received at this settlement."
    )
    narrative = option.reaction if option else _current_dialogue(run)["text"]
    return {
        "status": SETTLED,
        "recovered_amount": text_money(run.recovered_amount),
        "remaining_outstanding": text_money(run.remaining_outstanding or 0),
        "narrative": narrative,
        "contract_clause": clause,
        "bank_cash": None if run.bank_cash is None else text_money(run.bank_cash),
    }


def public_view(run: EpisodeRun) -> dict:
    """Participant payload. Hidden engine fields are omitted on purpose."""
    script = script_for(run.borrower_id)
    asked = set(run.asked_question_ids)
    dialogue = _current_dialogue(run)
    return {
        "episode_id": str(run.episode_id),
        "borrower_id": run.borrower_id,
        "name": script.name,
        "business_name": script.business_name,
        "tone": script.tone,
        "current_state": run.current_state,
        "opening_letter": list(script.opening_letter),
        "dialogue": dialogue,
        "options": _options(run),
        "questions": [
            {"id": item.question_id, "text": item.prompt, "asked": item.question_id in asked}
            for item in script.questions
        ],
        "questions_asked": len(run.asked_question_ids),
        "questions_remaining": max(0, QUESTION_LIMIT - len(run.asked_question_ids)),
        "question_limit": QUESTION_LIMIT,
        "can_ask": run.current_state in QUESTION_STATES and len(run.asked_question_ids) < QUESTION_LIMIT,
        "can_proceed": run.current_state == ACTIVE_QUESTIONING,
        "can_choose": run.current_state in {AWAITING_B1_CHOICE, AWAITING_B2_CHOICE},
        "outstanding": text_money(run.initial_outstanding),
        "history": [
            {"id": item["id"], "speaker": item["speaker"], "kind": item["kind"], "text": item["text"]}
            for item in run.history
        ],
        "settlement": _settlement(run),
    }


def assert_public_safe(payload: dict) -> None:
    forbidden = {
        "trust", "pressure", "flags", "ending_type", "ending_position", "recovery_ratio",
        "recovery_capacity", "hidden", "requires_flag", "calculation", "formula",
        "position_bonus", "capacity_version", "good", "middle", "bad",
    }

    def walk(value, path: str) -> None:
        if isinstance(value, dict):
            for key, item in value.items():
                if key in forbidden:
                    raise AssertionError(f"Public episode payload leaked {path}.{key}")
                walk(item, f"{path}.{key}")
        elif isinstance(value, list):
            for index, item in enumerate(value):
                walk(item, f"{path}[{index}]")

    walk(payload, "episode")
