"""Deterministic negotiation state machine. Story text lives in stories.py."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from decimal import Decimal
from uuid import UUID, uuid4

from app.round3.borrowers.money import money, text_money
from app.round3.episodes.capacity import CAPACITY_VERSION, recovery_capacity
from app.round3.episodes.formula import actual_recovery, ending_position, recovery_ratio
from app.round3.episodes.scoring import LEGACY_SCORE_VERSION, SCORE_VERSION
from app.round3.episodes.stories import (
    ROUTE_CLEAR,
    ROUTE_FLAGS,
    ROUTE_RESTRICTED,
    ROUTE_UNKNOWN,
    DEFAULT_OPTION_ID,
    DEFAULT_OPTION_TEXT,
    DEFAULT_REASONS,
    SCRIPT_VERSION,
    BorrowerEpisode,
    EPISODES_BY_ID,
    acknowledgements,
    default_notice,
)

SCENARIO_VERSION = "day15-immediate-v1"
QUESTION_LIMIT = 5

NOT_STARTED = "NOT_STARTED"
ACTIVE_QUESTIONING = "ACTIVE_QUESTIONING"
AWAITING_B1_CHOICE = "AWAITING_B1_CHOICE"
AWAITING_B2_CHOICE = "AWAITING_B2_CHOICE"
SETTLED = "SETTLED"

QUESTION_STATES = {ACTIVE_QUESTIONING, AWAITING_B1_CHOICE, AWAITING_B2_CHOICE}

ROUTE_STATUS_FLAGS = {"restricted": ROUTE_RESTRICTED, "clear": ROUTE_CLEAR, "unknown": ROUTE_UNKNOWN}

# A loan Round 2 organizer data says should never have been made (restricted route, or a
# 0 G benchmark) defaults in Round 3: no negotiation, 0 G recovered, the balance is written off.
RECOVERY_POLICY_VERSION = "r3-default-on-unfundable-v1"
DEFAULT_FLAG_PREFIX = "default:"
DEFAULTED_MESSAGE = "This borrower has defaulted. There is nothing left to negotiate."


def default_reason(run: "EpisodeRun") -> str | None:
    for flag in run.flags:
        if flag.startswith(DEFAULT_FLAG_PREFIX):
            return flag[len(DEFAULT_FLAG_PREFIX):]
    return None

MIGRATION_POLICY = (
    "Settled episodes are immutable. An unsettled episode whose pinned script, capacity or "
    "score version is older than the active one is migrated explicitly when it is next "
    "opened or acted on, before the action: asked questions, flags, trust, pressure, branch "
    "and B1 choice are kept (all ids are compatible), capacity is recomputed under the "
    "active rule from the pinned Day-15 outstanding, the new versions are pinned, and a "
    "'rules_migrated' event records the before/after values. No money has been credited "
    "before settlement, so nothing financial is rewritten."
)

# Participant-facing ids never contain "hidden"; internal ids stay stable for persisted runs.
_PUBLIC_SUFFIX = "_insight"
_INTERNAL_SUFFIX = "_hidden"


def public_option_id(option_id: str) -> str:
    if option_id.endswith(_INTERNAL_SUFFIX):
        return option_id[: -len(_INTERNAL_SUFFIX)] + _PUBLIC_SUFFIX
    return option_id


def internal_option_id(option_id: str) -> str:
    if option_id.endswith(_PUBLIC_SUFFIX):
        return option_id[: -len(_PUBLIC_SUFFIX)] + _INTERNAL_SUFFIX
    return option_id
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


def pinned_score_version(run: EpisodeRun) -> str:
    """Episodes created before score versioning used the legacy scorer."""
    return str((run.calculation or {}).get("score_version") or LEGACY_SCORE_VERSION)


def route_status(run: EpisodeRun) -> str:
    for status, flag in ROUTE_STATUS_FLAGS.items():
        if flag in run.flags:
            return status
    return "unknown"


def _opening_line(script: BorrowerEpisode, flags: set[str]) -> str:
    if ROUTE_RESTRICTED in flags and script.restricted_opening:
        return f"{script.opening_line} {script.restricted_opening}"
    return script.opening_line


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
    route: str = "unknown",
    default: str | None = None,
) -> EpisodeRun:
    script = script_for(borrower_id)
    if default is not None and default not in DEFAULT_REASONS:
        raise ValueError(f"Unknown default reason {default!r}.")
    if outstanding <= 0:
        raise EpisodeError(422, "This loan has no Day-15 balance left to negotiate.")
    if route not in ROUTE_STATUS_FLAGS:
        raise ValueError(f"Unknown route status {route!r}.")
    route_flag = ROUTE_STATUS_FLAGS[route]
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
        flags={route_flag} | ({DEFAULT_FLAG_PREFIX + default} if default else set()),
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
        calculation={
            "score_version": SCORE_VERSION,
            "route_status": route,
            "recovery_policy": RECOVERY_POLICY_VERSION,
            "default_reason": default,
        },
        history=[{
            "id": "opening",
            "speaker": script.name,
            "kind": "borrower",
            "text": default_notice(script, default).line if default else _opening_line(script, {route_flag}),
            "mood": "tense" if default else "neutral",
        }],
        capacity_version=capacity_version,
    )
    _event(run, "episode_started", {
        "state": ACTIVE_QUESTIONING,
        "script_version": SCRIPT_VERSION,
        "capacity_version": capacity_version,
        "score_version": SCORE_VERSION,
        "route_status": route,
        "default_reason": default,
    })
    return run


def needs_migration(run: EpisodeRun, default: str | None = None) -> bool:
    if run.current_state == SETTLED:
        return False
    if default and default_reason(run) != default:
        return True
    return (
        run.episode_script_version != SCRIPT_VERSION
        or run.capacity_version != CAPACITY_VERSION
        or pinned_score_version(run) != SCORE_VERSION
        or not (run.flags & ROUTE_FLAGS)
    )


def migrate_unsettled_run(run: EpisodeRun, route: str = "unknown", default: str | None = None) -> bool:
    """Explicit, idempotent migration of an unsettled episode (see MIGRATION_POLICY)."""
    if not needs_migration(run, default):
        return False
    if route not in ROUTE_STATUS_FLAGS:
        raise ValueError(f"Unknown route status {route!r}.")
    before = {
        "script_version": run.episode_script_version,
        "capacity_version": run.capacity_version,
        "score_version": pinned_score_version(run),
        "recovery_capacity": text_money(run.recovery_capacity),
        "route_status": route_status(run) if run.flags & ROUTE_FLAGS else None,
    }
    run.recovery_capacity = recovery_capacity(run.borrower_id, run.initial_outstanding, CAPACITY_VERSION)
    run.capacity_version = CAPACITY_VERSION
    run.episode_script_version = SCRIPT_VERSION
    if not run.flags & ROUTE_FLAGS:
        run.flags.add(ROUTE_STATUS_FLAGS[route])
    if default and default_reason(run) != default:
        if default not in DEFAULT_REASONS:
            raise ValueError(f"Unknown default reason {default!r}.")
        run.flags.add(DEFAULT_FLAG_PREFIX + default)
        before["default_reason"] = None
    run.calculation = {
        **(run.calculation or {}),
        "score_version": SCORE_VERSION,
        "route_status": route_status(run),
        "recovery_policy": RECOVERY_POLICY_VERSION,
        "default_reason": default_reason(run),
    }
    after = {
        "script_version": run.episode_script_version,
        "capacity_version": run.capacity_version,
        "score_version": SCORE_VERSION,
        "recovery_capacity": text_money(run.recovery_capacity),
        "route_status": route_status(run),
        "default_reason": default_reason(run),
    }
    _event(run, "rules_migrated", {"policy": "explicit-unsettled-migration-v1", "before": before, "after": after})
    return True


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
    if default_reason(run):
        raise EpisodeError(409, DEFAULTED_MESSAGE)
    if run.current_state == AWAITING_B1_CHOICE:
        return run
    if run.current_state != ACTIVE_QUESTIONING:
        raise EpisodeError(409, "The negotiation has already moved past questioning.")
    run.current_state = AWAITING_B1_CHOICE
    _event(run, "proceed", {"state": run.current_state, "questions_asked": list(run.asked_question_ids)})
    return run


def ask(run: EpisodeRun, question_id: str) -> EpisodeRun:
    _guard_open(run)
    if default_reason(run):
        raise EpisodeError(409, DEFAULTED_MESSAGE)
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


def _settle_default(run: EpisodeRun, reason: str) -> EpisodeRun:
    script = script_for(run.borrower_id)
    notice = default_notice(script, reason)
    run.chosen_b2_option = DEFAULT_OPTION_ID
    run.ending_type = "default"
    run.ending_position = Decimal(0)
    run.recovery_ratio = Decimal(0)
    run.recovered_amount = money(0)
    run.remaining_outstanding = money(run.initial_outstanding)
    run.hidden_choice_used = False
    run.current_state = SETTLED
    run.completion_timestamp = datetime.now(timezone.utc)
    cause = {
        "restricted_route": "the loan proceeds were routed to an organisation the Credit Council restricted",
        "not_creditworthy": "the borrower is not financially stable and cannot carry any repayment",
    }[reason]
    clause = (
        f"Default clause: {cause}. Gringotts records 0 Galleons received and writes off the full Day-15 balance."
    )
    run.calculation = {
        **(run.calculation or {}),
        "score_version": pinned_score_version(run),
        "route_status": route_status(run),
        "recovery_policy": RECOVERY_POLICY_VERSION,
        "default_reason": reason,
        "contract_clause": clause,
        "scenario_version": run.scenario_version,
        "script_version": run.episode_script_version,
        "capacity_version": run.capacity_version,
        "principal": text_money(run.principal),
        "annual_interest_rate_percent": format(run.annual_interest_rate, "f"),
        "accrued_interest": text_money(run.accrued_interest),
        "payments_received": text_money(run.payments_received),
        "outstanding": text_money(run.initial_outstanding),
        "recovery_capacity": text_money(0),
        "ending_type": "default",
        "recovery_ratio": "0",
        "calculated_recovery": text_money(0),
        "actual_recovered": text_money(0),
        "written_off": text_money(run.initial_outstanding),
        "clip_reason": "default",
        "immediate_credit": text_money(0),
        "delayed_credit": "0.0000",
        "payout_policy": "immediate_100",
    }
    run.history.append({"id": "b2-default", "speaker": "Treasury Envoy", "kind": "envoy",
                        "text": DEFAULT_OPTION_TEXT, "mood": "tense"})
    run.history.append({"id": "ending-default", "speaker": script.name, "kind": "borrower",
                        "text": notice.reaction, "mood": "tense"})
    _event(run, "default_recorded", {"default_reason": reason, "written_off": text_money(run.initial_outstanding)})
    return run


def choose(run: EpisodeRun, option_id: str) -> EpisodeRun:
    option_id = internal_option_id(option_id)
    reason = default_reason(run)
    if reason:
        if run.current_state == SETTLED:
            if option_id == run.chosen_b2_option:
                return run
            raise EpisodeError(409, "This negotiation is settled and cannot be changed.")
        if option_id != DEFAULT_OPTION_ID:
            raise EpisodeError(422, "That response is not available.")
        if needs_migration(run):
            raise EpisodeError(409, "This negotiation must be reopened before it can be settled.")
        return _settle_default(run, reason)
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
        lines = acknowledgements(
            script.branch_acknowledgements.get("*", ()) + script.branch_acknowledgements.get(option.branch_id, ()),
            run.flags,
        )
        run.history.append({
            "id": f"b1-reaction-{option.branch_id}",
            "speaker": script.name,
            "kind": "borrower",
            "text": " ".join([branch.reaction, *lines]),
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
    if needs_migration(run):
        # Never change rules silently at settlement: callers migrate explicitly first.
        raise EpisodeError(409, "This negotiation must be reopened before it can be settled.")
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
    closing_lines = acknowledgements(
        script.ending_acknowledgements + script.option_acknowledgements.get(option.option_id, ()),
        run.flags,
    )
    clause = option.clause or (
        "The parchment may mention a later date. Gringotts credits only the Galleons received at this settlement."
    )
    run.calculation = {
        "score_version": pinned_score_version(run),
        "route_status": route_status(run),
        "contract_clause": clause,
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
        "id": f"b2-{public_option_id(option.option_id)}",
        "speaker": "Treasury Envoy",
        "kind": "envoy",
        "text": option.text,
        "mood": option.mood,
    })
    run.history.append({
        "id": f"ending-{public_option_id(option.option_id)}",
        "speaker": script.name,
        "kind": "borrower",
        "text": " ".join([option.reaction, *closing_lines]),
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
    if default_reason(run):
        return [] if run.current_state == SETTLED else [{"id": DEFAULT_OPTION_ID, "text": DEFAULT_OPTION_TEXT}]
    if run.current_state == AWAITING_B1_CHOICE:
        return [{"id": item.option_id, "text": item.text} for item in script.b1_options]
    if run.current_state == AWAITING_B2_CHOICE:
        _, visible = _visible_b2(run)
        return [{"id": public_option_id(item.option_id), "text": item.text} for item in visible]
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
    # Settled episodes are immutable: show what was stored at settlement, not today's script.
    stored_clause = (run.calculation or {}).get("contract_clause")
    clause = stored_clause
    if not clause:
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
    narrative = _current_dialogue(run)["text"]
    return {
        "status": SETTLED,
        "recovered_amount": text_money(run.recovered_amount),
        "remaining_outstanding": text_money(run.remaining_outstanding or 0),
        "narrative": narrative,
        "contract_clause": clause,
        "bank_cash": None if run.bank_cash is None else text_money(run.bank_cash),
    }


def _opening_letter(script: BorrowerEpisode, flags: set[str]) -> list[str]:
    for flag in flags:
        if flag.startswith(DEFAULT_FLAG_PREFIX):
            return list(default_notice(script, flag[len(DEFAULT_FLAG_PREFIX):]).letter)
    letter = list(script.opening_letter)
    if ROUTE_RESTRICTED in flags and script.restricted_letter:
        letter = letter[:-1] + list(script.restricted_letter) + letter[-1:]
    return letter


def public_view(run: EpisodeRun) -> dict:
    """Participant payload. Hidden engine fields are omitted on purpose."""
    script = script_for(run.borrower_id)
    asked = set(run.asked_question_ids)
    dialogue = _current_dialogue(run)
    defaulted = default_reason(run) is not None
    settled = run.current_state == SETTLED
    return {
        "episode_id": str(run.episode_id),
        "borrower_id": run.borrower_id,
        "name": script.name,
        "business_name": script.business_name,
        "tone": script.tone,
        "current_state": run.current_state,
        "opening_letter": _opening_letter(script, run.flags),
        "dialogue": dialogue,
        "options": _options(run),
        # A defaulted borrower has no interview: only the default can be recorded.
        "questions": [] if defaulted else [
            {"id": item.question_id, "text": item.prompt, "asked": item.question_id in asked}
            for item in script.questions
        ],
        "questions_asked": len(run.asked_question_ids),
        "questions_remaining": 0 if defaulted else max(0, QUESTION_LIMIT - len(run.asked_question_ids)),
        "question_limit": QUESTION_LIMIT,
        "can_ask": (not defaulted) and run.current_state in QUESTION_STATES and len(run.asked_question_ids) < QUESTION_LIMIT,
        "can_proceed": (not defaulted) and run.current_state == ACTIVE_QUESTIONING,
        "can_choose": (not settled) if defaulted else run.current_state in {AWAITING_B1_CHOICE, AWAITING_B2_CHOICE},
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
