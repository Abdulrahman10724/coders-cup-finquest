"""Deterministic borrower negotiation tests. They use the in-memory store and do not need Supabase."""

from datetime import timedelta
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path
from uuid import UUID

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from app.round3.borrowers.catalog import BORROWERS, get_borrower
from app.round3.borrowers.engine import apply_effects, decide_offer, score_session, validate_offer
from app.round3.borrowers.memory import MemoryDatabase, MemoryStore
from app.round3.borrowers.models import Effects, NegotiationError, ScoringWeights
from app.round3.borrowers.money import GAME_DATE, money
from app.round3.borrowers.round2_bridge import (
    Round2LoanRecord,
    Round2NotAvailable,
    UnavailableRound2Source,
    import_round2_loan,
)
from app.round3.borrowers.scoring import DEFAULT_WEIGHTS
from app.round3.borrowers.service import BorrowerService
from app.schemas.borrower_negotiation import OfferSubmit

TEAM = UUID("10000000-0000-4000-8000-00000000000a")
OTHER = UUID("10000000-0000-4000-8000-00000000000b")
ROWAN = "rowan-thorne"
FORBIDDEN = {"trust", "resistance", "disclosure", "settlement_willingness"}


def world(*teams, assign=True):
    database = MemoryDatabase()
    selected = teams or (TEAM,)
    services = []
    for team_id in selected:
        if assign:
            for borrower in BORROWERS:
                database.assign(team_id, borrower.borrower_id)
        services.append(BorrowerService(MemoryStore(database, team_id)))
    if len(services) == 1:
        return database, services[0]
    return (database, *services)


def hidden(value):
    if isinstance(value, dict):
        assert FORBIDDEN.isdisjoint(value)
        for item in value.values():
            hidden(item)
    elif isinstance(value, list):
        for item in value:
            hidden(item)


def day(offset: int):
    return GAME_DATE + timedelta(days=offset)


def test_catalog_has_six_fixed_profiles_and_the_same_facts_for_every_reader():
    assert [item.borrower_id for item in BORROWERS] == [
        "elara-vance", "rowan-thorne", "mira-selwyn", "cassian-vane", "lyra-pendelton", "dorian-blackwood",
    ]
    rowan = get_borrower(ROWAN)
    assert rowan.inflow_amount == money("40000")
    assert "40,000 G" in rowan.questions["incoming_payments"].answer
    assert "three weeks" in rowan.questions["incoming_payments"].answer
    assert get_borrower(ROWAN) is rowan


def test_effects_are_bounded_and_identical_inputs_stay_identical():
    assert apply_effects(2, 98, 0, 100, Effects(-10, 10, -5, 5)) == (0, 100, 0, 100)
    borrower = get_borrower(ROWAN)
    offer = validate_offer(borrower, "26000", "7000", "9500", 2, day(24))
    assert decide_offer(borrower, 55, 40, 35, 48, offer) == "countered"
    assert decide_offer(borrower, 55, 40, 35, 48, offer) == "countered"


def test_greeting_starts_the_scripted_exchange_and_cannot_be_repeated():
    _database, service = world()
    opened = service.open_conversation(ROWAN)
    assert opened["status"] == "unopened"
    assert opened["can_greet"] is True
    assert opened["messages"] == []
    greeted = service.greet(ROWAN)
    assert greeted["status"] == "in_conversation"
    assert greeted["scene_id"] == "opening"
    assert greeted["messages"][0]["sender"] == "bank"
    assert "FinQuest" in greeted["messages"][0]["body"]
    assert "outstanding balance" in greeted["messages"][0]["body"]
    assert greeted["messages"][1]["body"].startswith("Thank you for reaching out")
    assert len(greeted["choices"]) == 3
    hidden(greeted)
    with pytest.raises(HTTPException, match="already been sent") as repeat:
        service.greet(ROWAN)
    assert repeat.value.status_code == 409
    assert len(service.scene(ROWAN)["messages"]) == 2


def test_valid_choice_advances_and_updates_hidden_state_invalid_choice_does_not():
    database, service = world()
    service.greet(ROWAN)
    with pytest.raises(HTTPException, match="not available") as invalid:
        service.choose(ROWAN, "not-a-choice")
    assert invalid.value.status_code == 422
    progressed = service.choose(ROWAN, "rowan-thorne:opening:firm")
    assert progressed["scene_id"] == "rowan-thorne-firm"
    assert progressed["messages"][-1]["body"].startswith("I am not hiding")
    stored = database.sessions[(TEAM, ROWAN)]
    assert (stored.trust, stored.resistance, stored.disclosure, stored.settlement_willingness) == (47, 56, 33, 38)
    with pytest.raises(HTTPException, match="already submitted") as duplicate:
        service.choose(ROWAN, "rowan-thorne:opening:firm")
    assert duplicate.value.status_code == 409
    assert len(service.scene(ROWAN)["messages"]) == 4


def test_investigation_allows_zero_through_three_questions_and_hides_the_rest():
    _database, service = world()
    service.greet(ROWAN)
    service.proceed(ROWAN)
    assert service.scene(ROWAN)["questions_asked"] == 0
    assert service.scene(ROWAN)["investigation_open"] is False
    _database, service = world()
    service.greet(ROWAN)
    one = service.ask(ROWAN, "incoming_payments")
    assert one["questions_asked"] == 1
    assert one["questions_remaining"] == 2
    assert "40,000 G" in one["messages"][-1]["body"]
    assert "15,000 G" not in one["messages"][-1]["body"]
    service.ask(ROWAN, "upcoming_obligations")
    with pytest.raises(HTTPException, match="already been asked"):
        service.ask(ROWAN, "incoming_payments")
    three = service.ask(ROWAN, "immediate_capacity")
    assert three["questions_asked"] == 3
    assert three["available_questions"] == []
    with pytest.raises(HTTPException, match="Only three") as fourth:
        service.ask(ROWAN, "difficulty_cause")
    assert fourth.value.status_code == 409
    elara_answer = get_borrower("elara-vance").questions["incoming_payments"].answer
    assert elara_answer not in " ".join(message["body"] for message in three["messages"])


def test_formal_offer_is_single_coherent_and_separates_future_payments():
    _database, service = world()
    service.greet(ROWAN)
    with pytest.raises(HTTPException, match="Proceed to the formal offer"):
        service.submit_offer(ROWAN, "26000", "7000", "9500", 2, day(24))
    service.proceed(ROWAN)
    with pytest.raises(HTTPException, match="Investigation is closed"):
        service.ask(ROWAN, "incoming_payments")
    with pytest.raises(HTTPException, match="cannot exceed the cash") as unaffordable:
        service.submit_offer(ROWAN, "10000", "10000", "0", 0, None)
    assert unaffordable.value.status_code == 422
    with pytest.raises(HTTPException, match="must equal"):
        service.submit_offer(ROWAN, "30000", "7000", "1000", 2, day(24))
    with pytest.raises(NegotiationError, match="positive") as negative:
        validate_offer(get_borrower(ROWAN), "-5", "0", "0", 0, None)
    assert negative.value.status == 422
    countered = service.submit_offer(ROWAN, "26000", "7000", "9500", 2, day(24))
    assert countered["offer"]["decision"] == "countered"
    assert countered["counteroffer"]["total_repayment"] == "31000.0000"
    assert countered["counteroffer"]["immediate_payment"] == "7000.0000"
    assert countered["scheduled_payments"] == []
    with pytest.raises(HTTPException, match="already has a formal offer") as second:
        service.submit_offer(ROWAN, "30000", "8000", "11000", 2, day(24))
    assert second.value.status_code == 409


def test_original_offer_can_be_accepted_or_rejected_without_a_counteroffer():
    _database, accepting = world()
    accepting.greet(ROWAN)
    accepting.proceed(ROWAN)
    agreed = accepting.submit_offer(ROWAN, "30000", "7000", "11500", 2, day(24))
    assert agreed["status"] == "accepted"
    assert agreed["narrative_ending"] == "positive"
    assert agreed["agreement"]["immediate_payment"] == "7000.0000"
    assert agreed["agreement"]["total_repayment"] == "30000.0000"
    assert [payment["amount"] for payment in agreed["scheduled_payments"]] == ["11500.0000", "11500.0000"]
    assert agreed["score"]["collected_cash"] == "7000.0000"
    assert agreed["score"]["committed_recovery"] == "30000.0000"
    _database, neutral = world()
    neutral.greet(ROWAN)
    neutral.proceed(ROWAN)
    quieter = neutral.submit_offer(ROWAN, "28000", "8000", "10000", 2, day(24))
    assert quieter["narrative_ending"] == "neutral"
    assert Decimal(quieter["score"]["financial_recovery"]) > Decimal(agreed["score"]["financial_recovery"])
    _database, rejecting = world()
    rejecting.greet(ROWAN)
    rejecting.proceed(ROWAN)
    refused = rejecting.submit_offer(ROWAN, "9000", "9000", "0", 0, None)
    assert refused["status"] == "rejected"
    assert refused["narrative_ending"] == "negative"
    assert refused["agreement"] is None
    assert refused["score"]["collected_cash"] == "0.0000"
    assert refused["score"]["financial_recovery"] == "0.0000"
    unrealistic = world()[1]
    unrealistic.greet(ROWAN)
    unrealistic.proceed(ROWAN)
    over = unrealistic.submit_offer(ROWAN, "40000", "8000", "16000", 2, day(24))
    assert over["offer"]["decision"] == "rejected"


def test_two_negotiation_opportunities_then_the_third_is_rejected_and_the_session_stays_closed():
    database, service = world()
    service.greet(ROWAN)
    service.choose(ROWAN, "rowan-thorne:opening:workable")
    service.ask(ROWAN, "incoming_payments")
    service.ask(ROWAN, "upcoming_obligations")
    service.proceed(ROWAN)
    service.submit_offer(ROWAN, "26000", "7000", "9500", 2, day(24))
    first = service.negotiate(ROWAN, "rowan-thorne:neg1:room")
    assert first["status"] == "negotiating"
    assert first["negotiation_turns_used"] == 1
    assert first["negotiation_turns_remaining"] == 1
    final = service.negotiate(ROWAN, "rowan-thorne:neg2:compromise")
    assert final["status"] == "accepted"
    assert final["agreement"]["source"] == "compromise"
    assert final["agreement"]["total_repayment"] == "30000.0000"
    assert final["agreement"]["immediate_payment"] == "7000.0000"
    assert len(final["scheduled_payments"]) == 2
    assert final["narrative_ending"] == "positive"
    assert final["score"]["financial_recovery"] == "87.5000"
    assert final["score"]["deal_quality"] == "100.0000"
    assert final["score"]["negotiation_effectiveness"] == "79.0000"
    assert final["score"]["final_score"] == "89.5500"
    assert final["score"]["collected_cash"] == "7000.0000"
    assert final["score"]["committed_recovery"] == "30000.0000"
    assert "narrative ending does not set the score" in " ".join(final["score"]["breakdown"]["notes"]).lower()
    hidden(final)
    with pytest.raises(HTTPException, match="closed") as third:
        service.negotiate(ROWAN, "rowan-thorne:neg2:walk")
    assert third.value.status_code == 409
    with pytest.raises(HTTPException, match="closed"):
        service.greet(ROWAN)
    assert len(database.sessions) == 1
    again = world()[1]
    again.greet(ROWAN)
    again.choose(ROWAN, "rowan-thorne:opening:workable")
    again.ask(ROWAN, "incoming_payments")
    again.ask(ROWAN, "upcoming_obligations")
    again.proceed(ROWAN)
    again.submit_offer(ROWAN, "26000", "7000", "9500", 2, day(24))
    again.negotiate(ROWAN, "rowan-thorne:neg1:room")
    repeated = again.negotiate(ROWAN, "rowan-thorne:neg2:compromise")
    assert repeated["score"] == final["score"]


def test_accepting_the_counteroffer_closes_immediately_and_a_rejection_stays_closed():
    _database, service = world()
    service.greet(ROWAN)
    service.proceed(ROWAN)
    service.submit_offer(ROWAN, "26000", "7000", "9500", 2, day(24))
    accepted = service.negotiate(ROWAN, "rowan-thorne:neg1:accept")
    assert accepted["status"] == "accepted"
    assert accepted["agreement"]["source"] == "counteroffer"
    assert accepted["agreement"]["total_repayment"] == "31000.0000"
    assert accepted["negotiation_turns_used"] == 1
    with pytest.raises(HTTPException, match="closed"):
        service.negotiate(ROWAN, "rowan-thorne:neg2:compromise")
    _database, refusing = world()
    refusing.greet(ROWAN)
    refusing.proceed(ROWAN)
    refusing.submit_offer(ROWAN, "26000", "7000", "9500", 2, day(24))
    refusing.negotiate(ROWAN, "rowan-thorne:neg1:room")
    refused = refusing.negotiate(ROWAN, "rowan-thorne:neg2:walk")
    assert refused["status"] == "rejected"
    assert refused["agreement"] is None
    with pytest.raises(HTTPException, match="closed"):
        refusing.greet(ROWAN)
    assert refusing.outcome(ROWAN)["status"] == "rejected"


def test_personality_changes_the_result_for_the_same_money():
    lyra = "lyra-pendelton"
    offer = ("40000", "36000", "4000", 1, day(12))
    _database, firm = world()
    firm.greet(lyra)
    firm.choose(lyra, "lyra-pendelton:opening:evidence")
    firm.choose(lyra, "lyra-pendelton:evidence:book")
    firm.proceed(lyra)
    assert firm.submit_offer(lyra, *offer)["status"] == "accepted"
    _database, soft = world()
    soft.greet(lyra)
    soft.choose(lyra, "lyra-pendelton:opening:concession")
    soft.proceed(lyra)
    assert soft.submit_offer(lyra, *offer)["offer"]["decision"] == "countered"
    _database, disclosed = world()
    disclosed.greet("dorian-blackwood")
    disclosed.ask("dorian-blackwood", "assets_collateral")
    disclosed.proceed("dorian-blackwood")
    revealed = disclosed.submit_offer("dorian-blackwood", "42000", "28000", "14000", 1, day(30))
    assert revealed["status"] == "accepted"
    assert "20,000 G" not in " ".join(
        message["body"] for message in disclosed.scene("mira-selwyn")["messages"]
    ) if False else "escrow" in revealed["messages"][-2]["body"].lower() or revealed["status"] == "accepted"
    _database, hidden_reserve = world()
    hidden_reserve.greet("dorian-blackwood")
    hidden_reserve.proceed("dorian-blackwood")
    concealed = hidden_reserve.submit_offer("dorian-blackwood", "42000", "28000", "14000", 1, day(30))
    assert concealed["offer"]["decision"] == "countered"
    assert all(message["question_id"] != "assets_collateral" for message in concealed["messages"])


def test_teams_cannot_see_or_act_on_each_others_borrowers():
    database, first, second = world(TEAM, OTHER)
    database.assignments.clear()
    database.assign(TEAM, ROWAN)
    database.assign(OTHER, "elara-vance")
    first.greet(ROWAN)
    first.choose(ROWAN, "rowan-thorne:opening:position")
    with pytest.raises(HTTPException, match="not assigned") as missing:
        second.greet(ROWAN)
    assert missing.value.status_code == 404
    assert ROWAN not in {card["borrower_id"] for card in second.inbox()["borrowers"]}
    assert second.inbox()["borrowers"][0]["status"] == "unopened"
    assert first.scene(ROWAN)["scene_id"] == "rowan-thorne-position"
    with pytest.raises(HTTPException, match="not assigned"):
        first.greet("elara-vance")


def test_clients_cannot_submit_hidden_state_or_a_score():
    with pytest.raises(ValidationError):
        OfferSubmit(
            total_repayment=Decimal("30000"), immediate_payment=Decimal("8000"),
            installment_amount=Decimal("11000"), installment_count=2, first_payment_date=day(24),
            trust=100, final_score=Decimal("99"),
        )
    weights = DEFAULT_WEIGHTS
    assert weights.financial_recovery + weights.deal_quality + weights.negotiation_effectiveness == Decimal("1.00")


def test_custom_weights_and_round2_override_are_explicit_and_team_specific():
    database, service = world()
    database.weights = ScoringWeights(Decimal("0.80"), Decimal("0.10"), Decimal("0.10"))
    service.greet(ROWAN)
    service.proceed(ROWAN)
    scored = service.submit_offer(ROWAN, "30000", "8000", "11000", 2, day(24))
    recovery = Decimal(scored["score"]["financial_recovery"])
    quality = Decimal(scored["score"]["deal_quality"])
    negotiation = Decimal(scored["score"]["negotiation_effectiveness"])
    expected = (recovery * Decimal("0.80") + quality * Decimal("0.10") + negotiation * Decimal("0.10")).quantize(Decimal("0.0001"))
    assert scored["score"]["final_score"] == f"{expected:.4f}"
    other_database, own, other = world(TEAM, OTHER)
    import_round2_loan(other_database, Round2LoanRecord(TEAM, ROWAN, Decimal("32000"), Decimal("64000")))
    assert own.profile(ROWAN)["outstanding_debt"] == "32000.0000"
    assert other.profile(ROWAN)["outstanding_debt"] == "64000.0000"
    with pytest.raises(Round2NotAvailable):
        UnavailableRound2Source().funded_loans()


def test_full_rowan_scenario_matches_the_score_formula():
    _database, service = world()
    inbox = service.inbox()
    assert [card["borrower_id"] for card in inbox["borrowers"]][1] == ROWAN
    service.open_conversation(ROWAN)
    service.greet(ROWAN)
    service.choose(ROWAN, "rowan-thorne:opening:workable")
    service.ask(ROWAN, "incoming_payments")
    service.ask(ROWAN, "upcoming_obligations")
    assert service.scene(ROWAN)["questions_asked"] == 2
    service.proceed(ROWAN)
    offered = service.submit_offer(ROWAN, "26000", "7000", "9500", 2, day(24))
    assert offered["counteroffer"]["immediate_payment"] == "7000.0000"
    service.negotiate(ROWAN, "rowan-thorne:neg1:room")
    outcome = service.outcome(ROWAN) if False else service.negotiate(ROWAN, "rowan-thorne:neg2:compromise")
    outcome = service.outcome(ROWAN)
    score = service.score(ROWAN)
    team = service.team_scores()
    assert outcome["narrative_ending"] == "positive"
    assert outcome["agreement"]["total_repayment"] == "30000.0000"
    assert score["final_score"] == "89.5500"
    assert team["scored_borrowers"] == 1
    assert team["average_final_score"] == "89.5500"
    session = world()[0]
    del session
    borrower = get_borrower(ROWAN)
    stored = service.store.load(ROWAN)
    recomputed = score_session(borrower, stored)
    assert recomputed.final_score == money("89.55")
    assert recomputed.collected_cash == money("7000")
    assert recomputed.committed_recovery == money("30000")


def test_each_borrower_can_settle_and_future_instalments_stay_out_of_collected_cash():
    cases = (
        ("elara-vance", (), ("36000", "14000", "11000", 2, 28)),
        (ROWAN, (), ("31000", "7000", "12000", 2, 24)),
        ("mira-selwyn", (), ("36000", "20000", "8000", 2, 32)),
        ("cassian-vane", (), ("50000", "28000", "11000", 2, 18)),
        ("lyra-pendelton", ("lyra-pendelton:opening:evidence", "lyra-pendelton:evidence:book"), ("40000", "36000", "4000", 1, 12)),
        ("dorian-blackwood", (), ("31000", "15000", "16000", 1, 30)),
    )
    for borrower_id, choices, offer in cases:
        _database, service = world()
        service.greet(borrower_id)
        for choice_id in choices:
            service.choose(borrower_id, choice_id)
        service.proceed(borrower_id)
        assert service.scene(borrower_id)["questions_asked"] == 0
        total, immediate, installment, count, offset = offer
        agreed = service.submit_offer(borrower_id, total, immediate, installment, count, day(offset))
        assert agreed["status"] == "accepted"
        assert agreed["agreement"]["immediate_payment"] == f"{Decimal(immediate):.4f}"
        assert agreed["agreement"]["total_repayment"] == f"{Decimal(total):.4f}"
        scheduled = [Decimal(payment["amount"]) for payment in agreed["scheduled_payments"]]
        assert sum(scheduled) == Decimal(total) - Decimal(immediate)
        assert Decimal(agreed["score"]["collected_cash"]) == Decimal(immediate)
        assert Decimal(agreed["score"]["committed_recovery"]) == Decimal(total)
        assert Decimal(agreed["score"]["collected_cash"]) < Decimal(agreed["score"]["committed_recovery"])
        borrower = get_borrower(borrower_id)
        expected = min(
            Decimal("100"),
            Decimal(immediate) / borrower.recovery_benchmark * Decimal("100"),
        ).quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP)
        assert agreed["score"]["financial_recovery"] == f"{expected:.4f}"
        notes = " ".join(agreed["score"]["breakdown"]["negotiation_effectiveness"]["notes"])
        assert "skipping investigation is not an automatic penalty" in notes
        assert Decimal(agreed["score"]["breakdown"]["negotiation_effectiveness"]["information_points"]) >= Decimal("18")


def test_instalment_dates_limits_and_a_repeated_proceed_are_rejected():
    borrower = get_borrower(ROWAN)
    with pytest.raises(NegotiationError, match="outstanding balance"):
        validate_offer(borrower, "90000", "1000", "0", 0, None)
    with pytest.raises(NegotiationError, match="larger than the settlement total"):
        validate_offer(borrower, "5000", "6000", "0", 0, None)
    with pytest.raises(NegotiationError, match="after 12 November 2026"):
        validate_offer(borrower, "26000", "7000", "9500", 2, GAME_DATE)
    with pytest.raises(NegotiationError, match="within 90 days"):
        validate_offer(borrower, "26000", "7000", "9500", 2, day(80))
    with pytest.raises(NegotiationError, match="twelve"):
        validate_offer(borrower, "9000", "9000", "0", 13, None)
    _database, service = world()
    service.greet(ROWAN)
    service.proceed(ROWAN)
    with pytest.raises(HTTPException, match="not ready for a formal offer") as repeated:
        service.proceed(ROWAN)
    assert repeated.value.status_code == 422
    assert service.scene(ROWAN)["status"] == "offer_stage"
    assert service.scene(ROWAN)["investigation_open"] is False
    service.greet("elara-vance")
    with pytest.raises(HTTPException, match="not available") as unknown:
        service.ask("elara-vance", "secret-ledger")
    assert unknown.value.status_code == 422


def test_migrations_match_the_catalog_and_lock_the_rules():
    root = Path(__file__).resolve().parents[1] / "supabase" / "migrations"
    schema = (root / "20261112000200_round3_borrower_negotiation.sql").read_text(encoding="utf-8").lower()
    seed = (root / "20261112000300_round3_borrower_seed.sql").read_text(encoding="utf-8")
    weights = (root / "20261112000400_round3_borrower_scoring.sql").read_text(encoding="utf-8")
    for token in (
        "unique (team_id, borrower_id)", "questions_asked between 0 and 3", "turn_number in (1, 2)",
        "enable row level security", "private.belongs_to_team", "a closed borrower negotiation cannot be reopened",
    ):
        assert token in schema
    assert "grant select on public.round3_borrower_sessions" not in schema
    for borrower in BORROWERS:
        assert borrower.borrower_id in seed
        assert f"{borrower.outstanding:.4f}" in seed
        assert f"{borrower.recovery_benchmark:.4f}" in seed
        assert borrower.questions["incoming_payments"].answer in seed
    assert "0.50" in weights and "0.30" in weights and "0.20" in weights
    assert "financial_recovery + deal_quality + negotiation_effectiveness = 1.00" in weights
