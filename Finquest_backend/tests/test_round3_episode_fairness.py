"""Fairness, versioning, continuity and route-status tests for the Round 3 episode engine."""

from __future__ import annotations

from dataclasses import replace
from decimal import Decimal
from itertools import chain, combinations
from uuid import UUID, uuid4

import pytest
from fastapi import HTTPException

from app.round3.borrowers.money import money
from app.round3.episodes import engine as E
from app.round3.episodes.capacity import CAPACITY_VERSION, LEGACY_CAPACITY_VERSION, recovery_capacity
from app.round3.episodes.formula import day15_outstanding
from app.round3.episodes.memory import MemoryEpisodeStore
from app.round3.episodes.repository import default_reason_from_private, route_status_from_truth
from app.round3.episodes.scoring import (
    BEST_RATIOS,
    LEGACY_SCORE_VERSION,
    SCORE_VERSION,
    recovery_score,
)
from app.round3.episodes.service import EpisodeService, FundedContract
from app.round3.episodes.stories import EPISODES, EPISODES_BY_ID, SCRIPT_VERSION

TEAM = UUID("20000000-0000-4000-8000-0000000000aa")
LOANS = [("100", "8"), ("55", "8"), ("20", "15"), ("68", "20"), ("1", "5")]
ORDER = {"bad": 0, "middle": 1, "good": 2}


def _subsets(items):
    pool = list(items)
    return chain.from_iterable(combinations(pool, n) for n in range(len(pool) + 1))


def _run(borrower_id: str, principal: str, rate: str, route: str = "unknown"):
    accrued, outstanding = day15_outstanding(principal, rate, "0")
    return E.new_episode(
        team_id=TEAM, borrower_id=borrower_id, contract_id=None, principal=Decimal(principal),
        annual_interest_rate=Decimal(rate), accrued_interest=accrued, payments=Decimal(0),
        outstanding=outstanding, capacity=recovery_capacity(borrower_id, outstanding),
        capacity_version=CAPACITY_VERSION, route=route,
    )


def all_paths(borrower_id: str, principal: str = "100", rate: str = "8"):
    """Every legal path: 32 question subsets x 3 B1 x the B2 options visible on that path."""
    script = EPISODES_BY_ID[borrower_id]
    paths = []
    for subset in _subsets([q.question_id for q in script.questions]):
        for b1 in script.b1_options:
            probe = _run(borrower_id, principal, rate)
            for question_id in subset:
                E.ask(probe, question_id)
            E.choose(probe, b1.option_id)
            for option in E._options(probe):
                run = _run(borrower_id, principal, rate)
                for question_id in subset:
                    E.ask(run, question_id)
                E.choose(run, b1.option_id)
                E.choose(run, option["id"])
                score = recovery_score(borrower_id, run.initial_outstanding, run.recovered_amount)
                paths.append((subset, b1.option_id, option["id"], run, score))
    return paths


@pytest.fixture(scope="module")
def enumerated():
    return {episode.borrower_id: all_paths(episode.borrower_id) for episode in EPISODES}


def test_best_ratios_match_exhaustive_enumeration(enumerated):
    for borrower_id, paths in enumerated.items():
        best = max(run.recovery_ratio for *_rest, run, _score in paths)
        assert BEST_RATIOS[SCORE_VERSION][borrower_id] == best, borrower_id


def test_every_path_stays_in_range_and_never_exceeds_outstanding():
    for episode in EPISODES:
        for principal, rate in LOANS:
            for _subset, _b1, _b2, run, score in all_paths(episode.borrower_id, principal, rate):
                low, high = episode.ranges[run.ending_type]
                assert low <= run.recovery_ratio <= high
                assert Decimal(0) <= run.recovered_amount <= run.initial_outstanding
                assert run.recovered_amount <= run.recovery_capacity
                assert Decimal(0) <= score <= Decimal(100)
                assert run.calculation["clip_reason"] == "none"


def test_endings_are_strictly_ordered_by_money(enumerated):
    for borrower_id, paths in enumerated.items():
        by_ending: dict[str, list[Decimal]] = {}
        for *_rest, run, _score in paths:
            by_ending.setdefault(run.ending_type, []).append(run.recovered_amount)
        ordered = sorted(by_ending, key=ORDER.get)
        for lower, higher in zip(ordered, ordered[1:]):
            assert max(by_ending[lower]) < min(by_ending[higher]), (borrower_id, lower, higher)
        if borrower_id == "dorian-blackwood":
            assert set(by_ending) == {"middle", "bad"}
        else:
            assert set(by_ending) == {"good", "middle", "bad"}


def test_more_recovery_never_scores_lower_same_borrower_and_loan():
    for episode in EPISODES:
        for principal, rate in LOANS:
            pairs = sorted(
                (run.recovered_amount, score) for *_rest, run, score in all_paths(episode.borrower_id, principal, rate)
            )
            for (cash_a, score_a), (cash_b, score_b) in zip(pairs, pairs[1:]):
                assert score_b >= score_a, (episode.borrower_id, principal, cash_a, cash_b, score_a, score_b)
            assert pairs[-1][1] == Decimal("100.0000")


def test_strong_average_poor_are_strictly_ordered(enumerated):
    for borrower_id, paths in enumerated.items():
        def find(subset, b1, b2):
            return next(p for p in paths if p[0] == subset and p[1] == b1 and p[2] == b2)
        strong = max(paths, key=lambda p: (p[3].recovered_amount, -len(p[0])))
        average = find(("q1", "q2"), "b1_clarity", "b2b_vague")
        poor = find((), "b1_firm", "b2c_press")
        assert strong[3].recovered_amount > average[3].recovered_amount > poor[3].recovered_amount, borrower_id
        assert strong[4] > average[4] > poor[4], borrower_id
        worst = min(paths, key=lambda p: p[3].recovered_amount)
        assert worst[3].recovered_amount == poor[3].recovered_amount


def test_zero_questions_is_strictly_worse_than_best_play(enumerated):
    for borrower_id, paths in enumerated.items():
        best_any = max(run.recovered_amount for *_rest, run, _score in paths)
        best_no_questions = max(run.recovered_amount for subset, _b1, _b2, run, _s in paths if not subset)
        assert best_any > best_no_questions, borrower_id


def test_score_edge_cases():
    assert recovery_score("elara-vance", Decimal(0), Decimal(5)) == Decimal("0.0000")
    assert recovery_score("elara-vance", Decimal(50), Decimal(0)) == Decimal("0.0000")
    assert recovery_score("elara-vance", Decimal(50), None) == Decimal("0.0000")
    assert recovery_score("elara-vance", Decimal("100"), Decimal("200")) == Decimal("100.0000")
    assert recovery_score("elara-vance", Decimal("100"), Decimal("43.5")) == Decimal("50.0000")
    assert recovery_score("dorian-blackwood", Decimal("20.1233"), Decimal("2.0123")).as_tuple().exponent == -4
    with pytest.raises(KeyError):
        recovery_score("elara-vance", Decimal(1), Decimal(1), version="unknown-version")


def test_elara_silk_deposit_unlocks_from_q2():
    run = _run("elara-vance", "55", "8")
    E.ask(run, "q2")
    E.choose(run, "b1_firm")
    ids = [option["id"] for option in E._options(run)]
    assert "b2c_insight" in ids
    E.choose(run, "b2c_insight")
    assert run.hidden_choice_used and run.ending_type == "middle"


def test_dorian_b2c_follows_generic_rule_within_his_bands():
    dorian = EPISODES_BY_ID["dorian-blackwood"]
    endings = {o.option_id: o.ending for o in dorian.branches["b2c"].options}
    assert endings == {"b2c_soften": "middle", "b2c_press": "bad", "b2c_hidden": "middle"}
    assert "good" not in dorian.ranges


def test_acknowledgements_only_mention_discovered_facts():
    for episode in EPISODES:
        for b1 in episode.b1_options:
            blind = _run(episode.borrower_id, "50", "8")
            E.choose(blind, b1.option_id)
            reaction = blind.history[-1]["text"]
            assert reaction == episode.branches[b1.branch_id].reaction, episode.borrower_id
            informed = _run(episode.borrower_id, "50", "8")
            for question in episode.questions:
                E.ask(informed, question.question_id)
            E.choose(informed, b1.option_id)
            assert informed.history[-1]["text"].startswith(episode.branches[b1.branch_id].reaction)
            extra = informed.history[-1]["text"][len(episode.branches[b1.branch_id].reaction):].strip()
            if episode.branch_acknowledgements.get(b1.branch_id):
                assert extra, (episode.borrower_id, b1.branch_id)
            assert extra.count(".") <= 4


def test_elara_guild_acknowledged_only_after_q1():
    without = _run("elara-vance", "55", "8")
    E.choose(without, "b1_empathetic")
    assert "named a release date" not in without.history[-1]["text"]
    with_q1 = _run("elara-vance", "55", "8")
    E.ask(with_q1, "q1")
    E.choose(with_q1, "b1_empathetic")
    assert "named a release date" in with_q1.history[-1]["text"]


def test_openings_no_longer_list_unlockable_evidence():
    leaks = {
        "elara-vance": ["racks", "silk deposit"],
        "rowan-thorne": ["assay office", "assay chit", "idle", "terrace", "pump"],
        "mira-selwyn": ["storage"],
        "cassian-vane": ["component", "research"],
        "lyra-pendelton": ["cabinet", "machinery", "lathe"],
        "dorian-blackwood": ["Hallow Street", "transfer", "carts", "suppliers"],
    }
    for borrower_id, words in leaks.items():
        script = EPISODES_BY_ID[borrower_id]
        opening = " ".join(script.opening_letter) + " " + script.opening_line
        for word in words:
            assert word.lower() not in opening.lower(), (borrower_id, word)


@pytest.mark.parametrize("borrower_id,name", [("rowan-thorne", "Aethelgard"), ("lyra-pendelton", "Morsmordre")])
def test_restricted_route_changes_story_not_money(borrower_id, name):
    restricted = _run(borrower_id, "60", "10", route="restricted")
    clear = _run(borrower_id, "60", "10", route="clear")
    unknown = _run(borrower_id, "60", "10", route="unknown")
    assert name in " ".join(E.public_view(restricted)["opening_letter"])
    assert name in restricted.history[0]["text"]
    for run in (clear, unknown):
        assert name not in " ".join(E.public_view(run)["opening_letter"])
        assert name not in run.history[0]["text"]
    for run in (restricted, clear, unknown):
        for question in ("q1", "q3", "q5"):
            E.ask(run, question)
        E.choose(run, "b1_empathetic")
        E.choose(run, "b2a_insight")
    assert restricted.recovered_amount == clear.recovered_amount == unknown.recovered_amount
    assert name in restricted.history[-1]["text"] or name in restricted.history[-3]["text"]
    view = E.public_view(restricted)
    assert "route" not in str({k: v for k, v in view.items() if k not in {"history", "opening_letter", "dialogue", "settlement"}})
    assert "route:" not in str(view)
    assert restricted.calculation["route_status"] == "restricted"
    assert unknown.calculation["route_status"] == "unknown"


def test_route_status_from_truth_never_assumes_clear():
    assert route_status_from_truth(None, "rowan") == "unknown"
    assert route_status_from_truth({}, "rowan") == "unknown"
    assert route_status_from_truth({"rowan": {}}, "rowan") == "unknown"
    assert route_status_from_truth({"rowan": {"prohibitedRouteExists": "yes"}}, "rowan") == "unknown"
    assert route_status_from_truth({"rowan": {"prohibitedRouteExists": True}}, "rowan") == "restricted"
    assert route_status_from_truth({"mira": {"prohibitedRouteExists": False}}, "mira") == "clear"


def _legacy_run(borrower_id="elara-vance", settle_with=None):
    """An episode exactly as the previous engine version stored it."""
    run = _run(borrower_id, "55", "8")
    outstanding = run.initial_outstanding
    run.episode_script_version = "episode-script-2026.11.16"
    run.capacity_version = LEGACY_CAPACITY_VERSION
    run.recovery_capacity = recovery_capacity(borrower_id, outstanding, LEGACY_CAPACITY_VERSION)
    run.calculation = {}
    run.flags = set()
    run.events = run.events[:1]
    if settle_with:
        for question in settle_with[0]:
            E.ask(run, question)
        E.choose(run, settle_with[1])
    return run


def test_unsettled_legacy_run_is_migrated_explicitly_and_idempotently():
    run = _legacy_run(settle_with=(("q1",), "b1_empathetic"))
    assert E.needs_migration(run)
    with pytest.raises(E.EpisodeError) as refused:
        E.choose(run, "b2a_insight")
    assert refused.value.status == 409
    assert run.current_state == E.AWAITING_B2_CHOICE
    store = MemoryEpisodeStore(TEAM, [FundedContract("elara-vance", None, Decimal("55"), Decimal("8"), 6, Decimal(0), "clear")])
    store.runs["elara-vance"] = run
    svc = EpisodeService(store)
    svc.open("elara-vance")
    migrated = store.load("elara-vance")
    events = [item for item in migrated.events if item["event_type"] == "rules_migrated"]
    assert len(events) == 1
    assert events[0]["payload"]["before"]["capacity_version"] == LEGACY_CAPACITY_VERSION
    assert events[0]["payload"]["after"]["capacity_version"] == CAPACITY_VERSION
    assert migrated.recovery_capacity == migrated.initial_outstanding
    assert migrated.episode_script_version == SCRIPT_VERSION
    assert migrated.asked_question_ids == ["q1"] and migrated.chosen_b1_option == "b1_empathetic"
    assert "guild_payment" in migrated.flags and E.route_status(migrated) == "clear"
    svc.open("elara-vance")
    assert len([item for item in store.load("elara-vance").events if item["event_type"] == "rules_migrated"]) == 1
    settled = svc.choose("elara-vance", "b2a_insight")
    final = store.load("elara-vance")
    assert final.calculation["score_version"] == SCORE_VERSION
    assert final.calculation["capacity_version"] == CAPACITY_VERSION
    assert Decimal(settled["settlement"]["recovered_amount"]) == final.recovered_amount
    assert len(store.credits) == 1


def test_settled_legacy_episode_is_immutable():
    run = _run("elara-vance", "55", "8")
    E.ask(run, "q1")
    E.choose(run, "b1_empathetic")
    E.choose(run, "b2a_insight")
    # Rewrite the stored fields to what the previous engine persisted for this settlement.
    legacy_capacity = recovery_capacity("elara-vance", run.initial_outstanding, LEGACY_CAPACITY_VERSION)
    run.capacity_version = LEGACY_CAPACITY_VERSION
    run.episode_script_version = "episode-script-2026.11.16"
    run.recovery_capacity = legacy_capacity
    run.recovered_amount = legacy_capacity
    run.remaining_outstanding = money(run.initial_outstanding - legacy_capacity)
    run.calculation = {"actual_recovered": str(legacy_capacity), "clip_reason": "capacity"}
    run.flags.discard("route:unknown")
    run.compatibility_score = Decimal("87.6000")
    run.cash_credited = True
    snapshot = (run.recovered_amount, run.recovery_capacity, run.compatibility_score, run.capacity_version,
                run.episode_script_version, dict(run.calculation), list(run.history))
    store = MemoryEpisodeStore(TEAM, [FundedContract("elara-vance", None, Decimal("55"), Decimal("8"), 6, Decimal(0))])
    store.runs["elara-vance"] = run
    svc = EpisodeService(store)
    assert not E.needs_migration(run)
    view = svc.open("elara-vance")
    replay = svc.choose("elara-vance", "b2a_insight")
    again = svc.choose("elara-vance", "b2a_hidden")
    after = store.load("elara-vance")
    assert (after.recovered_amount, after.recovery_capacity, after.compatibility_score, after.capacity_version,
            after.episode_script_version, dict(after.calculation), list(after.history)) == snapshot
    assert view["settlement"] == replay["settlement"] == again["settlement"]
    assert store.credits == []


def test_public_and_internal_option_ids_are_both_accepted_once():
    svc = EpisodeService(MemoryEpisodeStore(TEAM, [FundedContract("mira-selwyn", None, Decimal("59"), Decimal("10"), 6, Decimal(0))]))
    svc.open("mira-selwyn")
    svc.ask("mira-selwyn", "q4")
    offered = svc.choose("mira-selwyn", "b1_clarity")
    assert [o["id"] for o in offered["options"]] == ["b2b_exact", "b2b_vague", "b2b_insight"]
    first = svc.choose("mira-selwyn", "b2b_insight")
    assert svc.choose("mira-selwyn", "b2b_hidden")["settlement"] == first["settlement"]
    with pytest.raises(HTTPException) as other:
        svc.choose("mira-selwyn", "b2b_exact")
    assert other.value.status_code == 409


def test_new_episode_pins_all_versions():
    run = _run("cassian-vane", "68", "9")
    assert run.episode_script_version == SCRIPT_VERSION
    assert run.capacity_version == CAPACITY_VERSION
    assert run.calculation["score_version"] == SCORE_VERSION
    assert run.recovery_capacity == run.initial_outstanding == money(Decimal("68") + Decimal("68") * Decimal("0.09") * 15 / 365)
    started = run.events[0]["payload"]
    assert started["score_version"] == SCORE_VERSION and started["capacity_version"] == CAPACITY_VERSION


def test_settled_transcript_ids_never_expose_internal_option_names():
    for episode in EPISODES:
        run = _run(episode.borrower_id, "50", "8")
        for question in episode.questions:
            E.ask(run, question.question_id)
        E.choose(run, "b1_clarity")
        E.choose(run, "b2b_insight")
        view = E.public_view(run)
        assert all("hidden" not in item["id"] for item in view["history"]), episode.borrower_id
        assert "_hidden" not in str(view)



def _run_default(borrower_id: str, reason: str, principal: str = "64", rate: str = "10"):
    accrued, outstanding = day15_outstanding(principal, rate, "0")
    return E.new_episode(
        team_id=TEAM, borrower_id=borrower_id, contract_id=None, principal=Decimal(principal),
        annual_interest_rate=Decimal(rate), accrued_interest=accrued, payments=Decimal(0),
        outstanding=outstanding, capacity=recovery_capacity(borrower_id, outstanding),
        capacity_version=CAPACITY_VERSION, route="restricted" if reason == "restricted_route" else "clear",
        default=reason,
    )


@pytest.mark.parametrize("borrower_id,reason,name", [
    ("rowan-thorne", "restricted_route", "Aethelgard"),
    ("lyra-pendelton", "restricted_route", "Morsmordre"),
    ("dorian-blackwood", "not_creditworthy", "real receipts"),
    ("elara-vance", "not_creditworthy", "could not carry any repayment"),
])
def test_funded_unfundable_borrower_defaults_at_zero(borrower_id, reason, name):
    run = _run_default(borrower_id, reason)
    view = E.public_view(run)
    assert name in " ".join(view["opening_letter"])
    assert view["questions"] == [] and view["questions_remaining"] == 0
    assert view["can_ask"] is False and view["can_proceed"] is False and view["can_choose"] is True
    assert [o["id"] for o in view["options"]] == ["acknowledge_default"]
    for action in (lambda: E.ask(run, "q1"), lambda: E.proceed(run)):
        with pytest.raises(E.EpisodeError) as refused:
            action()
        assert refused.value.status == 409
    for wrong in ("b1_empathetic", "b2a_insight", "b2a_hidden"):
        with pytest.raises(E.EpisodeError):
            E.choose(run, wrong)
    E.choose(run, "acknowledge_default")
    assert run.current_state == E.SETTLED and run.ending_type == "default"
    assert run.recovered_amount == Decimal("0.0000")
    assert run.remaining_outstanding == run.initial_outstanding
    assert run.calculation["written_off"] == f"{run.initial_outstanding:.4f}"
    assert recovery_score(borrower_id, run.initial_outstanding, run.recovered_amount) == Decimal("0.0000")
    assert E.choose(run, "acknowledge_default") is run
    with pytest.raises(E.EpisodeError):
        E.choose(run, "b1_clarity")
    settled = E.public_view(run)
    assert settled["options"] == [] and settled["can_choose"] is False
    assert "default:" not in str(settled) and "not_creditworthy" not in str(settled)


def test_default_episode_credits_nothing_and_scores_zero_through_the_service():
    store = MemoryEpisodeStore(TEAM, [FundedContract("dorian-blackwood", None, Decimal("20"), Decimal("15"), 6,
                                                     Decimal(0), "clear", "not_creditworthy")], opening_cash="50")
    svc = EpisodeService(store)
    svc.open("dorian-blackwood")
    done = svc.choose("dorian-blackwood", "acknowledge_default")
    assert done["settlement"]["recovered_amount"] == "0.0000"
    assert store.cash == Decimal("50.0000")
    assert store.load("dorian-blackwood").compatibility_score == Decimal("0.0000")


def test_default_reason_comes_only_from_explicit_organizer_data():
    truth = {"rowan": {"prohibitedRouteExists": True}, "dorian": {"prohibitedRouteExists": False},
             "elara": {"prohibitedRouteExists": False}}
    bench = {"dorian": {"principal_galleons": "0"}, "elara": {"principal_galleons": "55"}, "rowan": {"principal_galleons": "64"}}
    assert default_reason_from_private(truth, bench, "rowan") == "restricted_route"
    assert default_reason_from_private(truth, bench, "dorian") == "not_creditworthy"
    assert default_reason_from_private(truth, bench, "elara") is None
    assert default_reason_from_private(None, None, "dorian") is None
    assert default_reason_from_private({}, {"dorian": {"principal_galleons": "abc"}}, "dorian") is None


def test_published_content_defaults_exactly_rowan_lyra_and_dorian():
    import json
    from pathlib import Path
    content = json.loads((Path(__file__).resolve().parents[2] / "competition-content/round-2/scenarios/credit-council-v2.json").read_text())
    private = content["private"]
    reasons = {key: default_reason_from_private(private["organizer_truth"], private["organizer_benchmarks"], key)
               for key in private["organizer_truth"]}
    assert reasons == {"elara": None, "rowan": "restricted_route", "mira": None, "cassian": None,
                       "lyra": "restricted_route", "dorian": "not_creditworthy"}


def test_unsettled_negotiation_becomes_default_through_explicit_migration():
    store = MemoryEpisodeStore(TEAM, [FundedContract("lyra-pendelton", None, Decimal("69"), Decimal("8"), 6,
                                                     Decimal(0), "restricted", None)])
    svc = EpisodeService(store)
    svc.open("lyra-pendelton")
    svc.ask("lyra-pendelton", "q1")
    store.contracts["lyra-pendelton"].default_reason = "restricted_route"
    view = svc.open("lyra-pendelton")
    run = store.load("lyra-pendelton")
    assert [o["id"] for o in view["options"]] == ["acknowledge_default"]
    migrated = [e for e in run.events if e["event_type"] == "rules_migrated"]
    assert len(migrated) == 1 and migrated[0]["payload"]["after"]["default_reason"] == "restricted_route"
    assert svc.choose("lyra-pendelton", "acknowledge_default")["settlement"]["recovered_amount"] == "0.0000"


def test_choices_do_not_open_with_giveaway_phrases():
    import re
    tell = re.compile(r"^(I understand|I need|I want|Let us|I am|I do not|I will|I spoke|I pushed)\b")
    for episode in EPISODES:
        texts = [o.text for o in episode.b1_options]
        texts += [o.text for branch in episode.branches.values() for o in branch.options]
        assert not [t for t in texts if tell.match(t)], episode.borrower_id
    # Each borrower words its three approaches differently from the others.
    for option_id in ("b1_empathetic", "b1_clarity", "b1_firm"):
        wording = {next(o.text for o in e.b1_options if o.option_id == option_id) for e in EPISODES}
        assert len(wording) == len(EPISODES), option_id


def test_dorian_funded_defaults_as_not_financially_stable():
    run = _run_default("dorian-blackwood", "not_creditworthy", principal="20", rate="15")
    view = E.public_view(run)
    assert "not financially stable" in " ".join(view["opening_letter"])
    assert "not financially stable" in view["dialogue"]["text"]
    settled = E.public_view(E.choose(run, "acknowledge_default"))
    assert settled["settlement"]["recovered_amount"] == "0.0000"
    assert "not financially stable" in settled["settlement"]["contract_clause"]
    assert settled["settlement"]["remaining_outstanding"] == f"{run.initial_outstanding:.4f}"
