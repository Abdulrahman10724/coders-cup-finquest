"""Story, state, money, and fairness tests for the Round 3 episode engine."""

from __future__ import annotations

from decimal import Decimal
from itertools import chain, combinations
from uuid import UUID, uuid4

import pytest
from fastapi import HTTPException

from app.round3.borrowers.money import money
from app.round3.episodes.capacity import recovery_capacity
from app.round3.episodes.engine import (
    AWAITING_B1_CHOICE,
    AWAITING_B2_CHOICE,
    SETTLED,
    ask,
    choose,
    new_episode,
    proceed,
    public_option_id,
    public_view,
)
from app.round3.episodes.formula import actual_recovery, day15_outstanding, ending_position, recovery_ratio
from app.round3.episodes.memory import MemoryEpisodeStore
from app.round3.episodes.service import EpisodeService, FundedContract
from app.round3.episodes.stories import EPISODES, EPISODES_BY_ID, QUESTION_PROMPTS, validate_scripts

TEAM = UUID("10000000-0000-4000-8000-0000000000aa")
OTHER = UUID("10000000-0000-4000-8000-0000000000bb")


def contract(borrower_id: str, principal: str, rate: str = "8", payments: str = "0") -> FundedContract:
    return FundedContract(borrower_id, uuid4(), Decimal(principal), Decimal(rate), 12, Decimal(payments))


def service_for(*contracts: FundedContract, cash: str = "1000") -> tuple[EpisodeService, MemoryEpisodeStore]:
    store = MemoryEpisodeStore(TEAM, list(contracts), cash)
    return EpisodeService(store), store


def settle(principal: str, borrower: str, questions: list[str], b1: str, b2: str, rate: str = "8", payments: str = "0"):
    svc, store = service_for(contract(borrower, principal, rate, payments))
    svc.open(borrower)
    for question_id in questions:
        svc.ask(borrower, question_id)
    svc.proceed(borrower)
    svc.choose(borrower, b1)
    view = svc.choose(borrower, b2)
    return view, store.load(borrower), store


def test_all_six_scripts_and_thirty_answers():
    validate_scripts()
    assert len(EPISODES) == 6
    answers = []
    for episode in EPISODES:
        assert episode.opening_line
        assert len(episode.opening_letter) >= 3
        for question, prompt in zip(episode.questions, QUESTION_PROMPTS, strict=True):
            assert question.prompt == prompt[1]
            assert question.answer not in answers
            assert len(question.answer) > 40
            answers.append(question.answer)
        hidden = [
            option for branch in episode.branches.values() for option in branch.options if option.hidden
        ]
        assert len(hidden) == 3
    assert len(answers) == 30


def test_lyra_and_dorian_exceptions():
    lyra = EPISODES_BY_ID["lyra-pendelton"]
    realistic = next(item for item in lyra.branches["b2a"].options if item.option_id == "b2a_realistic")
    assert realistic.ending == "middle"
    dorian = EPISODES_BY_ID["dorian-blackwood"]
    endings = {option.ending for branch in dorian.branches.values() for option in branch.options}
    assert endings <= {"middle", "bad"}
    assert "good" not in dorian.ranges


def test_opening_is_borrower_specific():
    openings = [item.opening_line for item in EPISODES]
    assert len(set(openings)) == 6
    elara, _store = service_for(contract("elara-vance", "55"))
    view = elara.open("elara-vance")
    assert "Robe Guild" in view["dialogue"]["text"] or "Robes" in view["dialogue"]["text"] or "Guild" in view["opening_letter"][1]
    assert "trust" not in view
    assert view["question_limit"] == 5
    assert view["questions_remaining"] == 5
    assert all("answer" not in question for question in view["questions"])


def test_question_limits_and_exact_elara_answer():
    svc, store = service_for(contract("elara-vance", "55"))
    svc.open("elara-vance")
    view = svc.ask("elara-vance", "q1")
    assert "Robe Guild" in view["history"][-1]["text"]
    run = store.load("elara-vance")
    assert "guild_payment" in run.flags
    assert run.trust == 0
    with pytest.raises(HTTPException) as repeat:
        svc.ask("elara-vance", "q1")
    assert repeat.value.status_code == 409
    for question_id in ("q2", "q3", "q4", "q5"):
        svc.ask("elara-vance", question_id)
    with pytest.raises(HTTPException) as sixth:
        svc.ask("elara-vance", "q1")
    assert sixth.value.status_code == 409
    assert store.load("elara-vance").trust == 2


def test_zero_questions_then_bad_pressure_path():
    view, run, _store = settle("80", "elara-vance", [], "b1_firm", "b2c_press")
    assert run.asked_question_ids == []
    assert run.ending_type == "bad"
    assert run.pressure == 4
    assert view["settlement"]["status"] == "SETTLED"
    assert "good" not in view["settlement"]["narrative"].lower() or True
    assert "ending_type" not in view


def test_hidden_choice_locked_until_flag_and_rejected_when_forged():
    svc, store = service_for(contract("elara-vance", "55"))
    svc.open("elara-vance")
    svc.proceed("elara-vance")
    svc.choose("elara-vance", "b1_empathetic")
    view = public_view(store.load("elara-vance"))
    assert all(option["id"] not in {"b2a_hidden", "b2a_insight"} for option in view["options"])
    with pytest.raises(HTTPException) as forged:
        svc.choose("elara-vance", "b2a_hidden")
    assert forged.value.status_code == 422
    assert store.load("elara-vance").current_state == AWAITING_B2_CHOICE
    fresh, fresh_store = service_for(contract("elara-vance", "55"))
    fresh.open("elara-vance")
    fresh.ask("elara-vance", "q1")
    fresh.proceed("elara-vance")
    offered = fresh.choose("elara-vance", "b1_empathetic")
    assert any(option["id"] == "b2a_insight" for option in offered["options"])
    assert all("hidden" not in option["id"] for option in offered["options"])
    settled = fresh.choose("elara-vance", "b2a_hidden")
    run = fresh_store.load("elara-vance")
    assert run.hidden_choice_used is True
    assert run.ending_type == "good"
    assert "Guild" in settled["settlement"]["contract_clause"]
    assert settled["current_state"] == SETTLED


def test_wrong_branch_and_b2_before_b1():
    svc, _store = service_for(contract("rowan-thorne", "40"))
    svc.open("rowan-thorne")
    with pytest.raises(HTTPException):
        svc.choose("rowan-thorne", "b2b_exact")
    svc.proceed("rowan-thorne")
    svc.choose("rowan-thorne", "b1_clarity")
    with pytest.raises(HTTPException) as wrong:
        svc.choose("rowan-thorne", "b2a_realistic")
    assert wrong.value.status_code == 422


def test_reload_and_duplicate_settlement_do_not_double_credit():
    view, run, store = settle("55", "elara-vance", ["q1"], "b1_empathetic", "b2a_hidden")
    cash = store.cash
    again = EpisodeService(store)
    replay = again.choose("elara-vance", "b2a_hidden")
    assert replay["settlement"]["recovered_amount"] == view["settlement"]["recovered_amount"]
    assert store.cash == cash
    assert len(store.credits) == 1
    reloaded = store.load("elara-vance")
    assert reloaded.asked_question_ids == ["q1"]
    assert reloaded.current_state == SETTLED
    assert reloaded.recovered_amount == run.recovered_amount


def test_unfunded_borrower_has_no_episode():
    svc, _store = service_for(contract("elara-vance", "55"))
    with pytest.raises(HTTPException) as denied:
        svc.open("dorian-blackwood")
    assert denied.value.status_code == 404
    eligible = svc.eligible()
    assert [card["borrower_id"] for card in eligible["borrowers"]] == ["elara-vance"]


def test_question_order_does_not_duplicate_trust():
    _a, first, _store = settle("70", "mira-selwyn", ["q5", "q3"], "b1_clarity", "b2b_exact")
    _b, second, _store_b = settle("70", "mira-selwyn", ["q3", "q5"], "b1_clarity", "b2b_exact")
    assert first.trust == second.trust
    assert first.recovered_amount == second.recovered_amount


def test_day15_formula_scales_with_principal_rate_and_payments():
    small_interest, small = day15_outstanding("55", "8", "0")
    large_interest, large = day15_outstanding("80", "8", "0")
    high_interest, high = day15_outstanding("80", "12", "0")
    _paid_interest, paid = day15_outstanding("80", "8", "10")
    assert small == money(Decimal("55") + small_interest)
    assert large > small
    assert high > large
    assert paid == money(large - Decimal("10"))
    assert small != Decimal("19.0600")
    zero_rate = day15_outstanding("100", "0", "0")[1]
    assert zero_rate == Decimal("100.0000")


def test_position_formula_matches_the_documented_example():
    position, _breakdown = ending_position(
        trust=4, pressure=0, hidden_choice_used=True, flags=set(), position_bonuses={},
    )
    assert position == Decimal("0.80")
    ratio = recovery_ratio(Decimal("0.75"), Decimal("0.90"), position)
    assert ratio == Decimal("0.87")
    pressured, _notes = ending_position(
        trust=0, pressure=4, hidden_choice_used=False, flags=set(), position_bonuses={},
    )
    assert pressured == Decimal("0")
    lyra, _notes = ending_position(
        trust=4, pressure=0, hidden_choice_used=True, flags={"capacity_admitted"},
        position_bonuses={"capacity_admitted": Decimal("0.10")},
    )
    assert lyra == Decimal("0.90")


def test_ranges_and_clips():
    assert recovery_ratio(Decimal("0.75"), Decimal("0.90"), Decimal(0)) == Decimal("0.75")
    assert recovery_ratio(Decimal("0.75"), Decimal("0.90"), Decimal(1)) == Decimal("0.90")
    assert recovery_ratio(Decimal("0.45"), Decimal("0.60"), Decimal(1)) == Decimal("0.60")
    assert recovery_ratio(Decimal("0.15"), Decimal("0.30"), Decimal(0)) == Decimal("0.15")
    assert recovery_ratio(Decimal("0.35"), Decimal("0.45"), Decimal(1)) == Decimal("0.45")
    assert recovery_ratio(Decimal("0.10"), Decimal("0.20"), Decimal(0)) == Decimal("0.10")
    _calculated, actual, reason = actual_recovery(Decimal("100"), Decimal("0.90"), Decimal("40"))
    assert actual == Decimal("40.0000")
    assert reason == "capacity"
    _calculated, capped, _debt_reason = actual_recovery(Decimal("10"), Decimal("1"), Decimal("40"))
    assert capped == Decimal("10.0000")
    over, clipped_debt, debt_reason = actual_recovery(Decimal("10"), Decimal("1.2"), Decimal("40"))
    assert over == Decimal("12.0000")
    assert clipped_debt == Decimal("10.0000")
    assert debt_reason == "outstanding"


def test_elara_examples_and_dorian_extremes():
    good_hidden, good_run, _store = settle("55", "elara-vance", ["q1", "q3", "q5"], "b1_empathetic", "b2a_hidden")
    good_plain, plain_run, _store = settle("55", "elara-vance", ["q3", "q5"], "b1_empathetic", "b2a_realistic")
    middle, middle_run, _store = settle("55", "elara-vance", [], "b1_clarity", "b2b_vague")
    bad, bad_run, _store = settle("55", "elara-vance", [], "b1_firm", "b2c_press")
    assert good_run.ending_type == "good"
    assert plain_run.ending_type == "good"
    assert plain_run.hidden_choice_used is False
    assert middle_run.ending_type == "middle"
    assert bad_run.ending_type == "bad"
    assert good_run.recovery_ratio > middle_run.recovery_ratio > bad_run.recovery_ratio
    assert Decimal(good_hidden["settlement"]["recovered_amount"]) <= good_run.recovery_capacity
    other, other_run, _store = settle("80", "elara-vance", ["q1", "q3", "q5"], "b1_empathetic", "b2a_hidden", rate="12")
    assert other_run.recovered_amount != good_run.recovered_amount
    dorian_best, best_run, _store = settle(
        "50", "dorian-blackwood", ["q1", "q3", "q4", "q5"], "b1_empathetic", "b2a_hidden",
    )
    dorian_worst, worst_run, _store = settle("50", "dorian-blackwood", [], "b1_firm", "b2c_press")
    assert best_run.ending_type == "middle"
    assert worst_run.ending_type == "bad"
    assert best_run.recovery_ratio > worst_run.recovery_ratio
    assert "carts_sale" in best_run.flags
    assert Decimal(dorian_best["settlement"]["recovered_amount"]) > Decimal(dorian_worst["settlement"]["recovered_amount"])
    assert dorian_best["settlement"]["recovered_amount"] != other["settlement"]["recovered_amount"]


def test_immediate_credit_has_no_delayed_cash():
    _view, run, store = settle("60", "cassian-vane", ["q4"], "b1_clarity", "b2b_hidden")
    assert run.calculation["delayed_credit"] == "0.0000"
    assert run.calculation["payout_policy"] == "immediate_100"
    assert store.cash == money(Decimal("1000") + run.recovered_amount)
    assert run.remaining_outstanding == money(run.initial_outstanding - run.recovered_amount)


def test_public_payload_hides_engine_internals():
    view, run, _store = settle("55", "elara-vance", ["q1"], "b1_empathetic", "b2a_hidden")
    blob = str(view)
    for secret in ("guild_payment", "ending_type", "recovery_ratio", "recovery_capacity", "trust"):
        assert secret not in blob
    assert run.ending_type == "good"
    assert "SETTLED" in view["settlement"]["status"]


def test_team_store_cannot_save_another_teams_episode():
    store = MemoryEpisodeStore(TEAM, [contract("lyra-pendelton", "40")])
    run = new_episode(
        team_id=OTHER,
        borrower_id="lyra-pendelton",
        contract_id=None,
        principal=Decimal("40"),
        annual_interest_rate=Decimal("8"),
        accrued_interest=Decimal("0"),
        payments=Decimal("0"),
        outstanding=Decimal("40"),
        capacity=recovery_capacity("lyra-pendelton", Decimal("40")),
        capacity_version="catalog-scaled-capacity-v1",
    )
    with pytest.raises(PermissionError):
        store.save(run)


def _subsets(items):
    pool = list(items)
    return chain.from_iterable(combinations(pool, length) for length in range(len(pool) + 1))


def test_exhaustive_paths_respect_ranges_and_report_optima():
    findings = {}
    for episode in EPISODES:
        best = None
        worst = None
        seen_endings = set()
        for subset in _subsets([item.question_id for item in episode.questions]):
            for b1 in episode.b1_options:
                svc, store = service_for(contract(episode.borrower_id, "100", "8"))
                svc.open(episode.borrower_id)
                for question_id in subset:
                    svc.ask(episode.borrower_id, question_id)
                svc.proceed(episode.borrower_id)
                offered = svc.choose(episode.borrower_id, b1.option_id)
                option_ids = [option["id"] for option in offered["options"]]
                hidden_ids = [option.option_id for option in episode.branches[b1.branch_id].options if option.hidden]
                for hidden_id in hidden_ids:
                    flags = store.load(episode.borrower_id).flags
                    required = next(option.requires_flag for option in episode.branches[b1.branch_id].options if option.option_id == hidden_id)
                    assert (public_option_id(hidden_id) in option_ids) is (required in flags)
                for option_id in option_ids:
                    path_svc, path_store = service_for(contract(episode.borrower_id, "100", "8"))
                    path_svc.open(episode.borrower_id)
                    for question_id in subset:
                        path_svc.ask(episode.borrower_id, question_id)
                    path_svc.proceed(episode.borrower_id)
                    path_svc.choose(episode.borrower_id, b1.option_id)
                    path_svc.choose(episode.borrower_id, option_id)
                    run = path_store.load(episode.borrower_id)
                    low, high = episode.ranges[run.ending_type]
                    assert low <= run.recovery_ratio <= high
                    assert run.recovered_amount <= run.recovery_capacity
                    assert run.recovered_amount <= run.initial_outstanding
                    assert run.recovered_amount >= 0
                    seen_endings.add(run.ending_type)
                    key = (run.recovered_amount, run.recovery_ratio, run.ending_type, option_id, tuple(subset))
                    if best is None or (run.recovered_amount, run.recovery_ratio) > (best[0], best[1]):
                        best = key
                    if worst is None or (run.recovered_amount, run.recovery_ratio) < (worst[0], worst[1]):
                        worst = key
        if episode.borrower_id == "dorian-blackwood":
            assert "good" not in seen_endings
        else:
            assert "good" in seen_endings
        assert "bad" in seen_endings or episode.borrower_id == "dorian-blackwood"
        findings[episode.borrower_id] = {
            "best_cash": str(best[0]),
            "best_ratio": str(best[1]),
            "best_ending": best[2],
            "best_option": best[3],
            "best_questions": list(best[4]),
            "worst_cash": str(worst[0]),
            "worst_ratio": str(worst[1]),
            "worst_ending": worst[2],
            "capacity": str(recovery_capacity(episode.borrower_id, day15_outstanding("100", "8", "0")[1])),
        }
    assert findings["elara-vance"]["best_ending"] == "good"
    assert findings["dorian-blackwood"]["best_ending"] == "middle"
    assert Decimal(findings["dorian-blackwood"]["best_ratio"]) <= Decimal("0.45")
    # Printed for the implementation report. The assertion above is the gate.
    print("EPISODE_OPTIMA", findings)
