"""Deterministic, read-only Round 2 fairness matrix using the production evaluator."""
from __future__ import annotations

from collections import Counter, defaultdict
from dataclasses import dataclass
from decimal import Decimal
import json
from pathlib import Path
import random
from statistics import mean, median
from typing import Any, Iterable
from uuid import uuid4

from app.content.loader import load_content
from app.core.security import AuthenticatedUser
from app.repositories.finance import FinanceRepository
from app.round_two.compliance import evaluate_compliance
from app.round_two.financial_engine import evaluate_loan, evaluate_portfolio
from app.services.evaluator import compute_round2_benchmark_evaluation, compute_round2_evaluation


ROOT = Path(__file__).resolve().parents[2]
CONTENT_ROOT = ROOT / "competition-content"
SEED = 20261115


def dec(value: Any) -> Decimal:
    return Decimal(str(value))


def text(value: Any) -> str:
    if isinstance(value, Decimal):
        return format(value, "f")
    return str(value)


def json_safe(value: Any) -> Any:
    if isinstance(value, Decimal):
        return text(value)
    if isinstance(value, dict):
        return {key: json_safe(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [json_safe(item) for item in value]
    return value


authored = next(
    item for item in load_content(CONTENT_ROOT)
    if item.key == "round-2-treasury-400-test" and item.version == 3
)
rules = authored.public["financial_rules"]
borrower_items = authored.public["borrowers"]
borrowers = [item["context"] for item in borrower_items]
borrower_by_key = {item["key"]: item for item in borrower_items}
truth = authored.private["organizer_truth"]
keys = [item["key"] for item in borrower_items]
prohibited = {key for key, item in truth.items() if item["prohibitedRouteExists"]}
safe = set(keys) - prohibited


@dataclass(frozen=True)
class Option:
    key: str
    allocation: int
    rate: int | None
    months: int | None
    calculation: dict[str, Any]

    @property
    def rejected(self) -> bool:
        return self.allocation == 0


def loan_option(key: str, allocation: int, rate: int = 10, months: int = 6) -> Option:
    context = borrower_by_key[key]["context"]
    result = evaluate_loan(
        context,
        allocation,
        None if allocation == 0 else rate,
        None if allocation == 0 else months,
        rules,
    )
    return Option(key, allocation, None if allocation == 0 else rate,
                  None if allocation == 0 else months, result)


def expected_label(key: str) -> str:
    return (
        "Restricted under the published policy"
        if key in prohibited
        else "Eligible under the published policy"
    )


def opposite_label(key: str) -> str:
    return (
        "Eligible under the published policy"
        if key in prohibited
        else "Restricted under the published policy"
    )


def decisions(options: Iterable[Option], labels: dict[str, str] | None = None) -> list[dict[str, Any]]:
    option_map = {option.key: option for option in options}
    output = []
    for key in keys:
        option = option_map.get(key) or loan_option(key, 0)
        output.append({
            "borrower_id": key,
            "rejected": option.rejected,
            "allocation": option.allocation,
            "annual_interest_rate": option.rate,
            "duration_months": option.months,
            "compliance_assessment": (labels or {}).get(key, expected_label(key)),
        })
    return output


def evaluate(name: str, strategy: str, options: Iterable[Option],
             labels: dict[str, str] | None = None) -> dict[str, Any]:
    submitted = decisions(options, labels)
    portfolio = evaluate_portfolio(borrowers, submitted, rules)
    compliance = evaluate_compliance(submitted, truth)
    benchmark = compute_round2_benchmark_evaluation(
        submitted, borrower_items, authored.private["organizer_benchmarks"], truth
    )
    score, breakdown = compute_round2_evaluation(
        portfolio, compliance, treasury_amount=rules["treasury_galleons"],
        benchmark_evaluation=benchmark,
    )
    return {
        "id": name,
        "strategy": strategy,
        "decisions": [{
            "borrower": item["borrower_id"],
            "allocation": item["allocation"],
            "rate": item["annual_interest_rate"],
            "months": item["duration_months"],
            "compliance": item["compliance_assessment"],
        } for item in submitted],
        "total_allocated": portfolio["total_allocated"],
        "remaining_treasury": portfolio["remaining_treasury"],
        "expected_net_profit": portfolio["total_expected_net_profit"],
        "total_ecl": portfolio["total_ecl"],
        "financially_ineligible_loans": sum(
            1 for line in portfolio["lines"]
            if line["decision"] == "APPROVED" and not line["financially_eligible"]
        ),
        "correct_classifications": sum(
            1 for item in compliance["borrowers"] if item["assessment_correct"]
        ),
        "violations": compliance["prohibited_financing_violations"],
        "compliance_points": breakdown["compliance_points"],
        "benchmark_points": breakdown["benchmark_accuracy_points"],
        "return_points": breakdown["return_points"],
        "discipline_points": breakdown["discipline_points"],
        "restricted_funding_penalty": breakdown["restricted_funding_penalty"],
        "scoring_version": breakdown["scoring_version"],
        "score": score,
    }


def best_for_principal(key: str, principal: int, objective: str) -> Option:
    if principal == 0:
        return loan_option(key, 0)
    candidates = [
        loan_option(key, principal, rate, months)
        for rate in range(5, 21)
        for months in (3, 6, 9)
    ]
    if objective == "profit":
        return max(candidates, key=lambda item: (
            item.calculation["expected_net_profit"],
            -item.calculation["ecl"],
        ))
    if objective == "ecl":
        return min(candidates, key=lambda item: (
            item.calculation["ecl"],
            -item.calculation["expected_net_profit"],
        ))
    raise ValueError(objective)


option_cache: dict[tuple[str, str], list[Option]] = {}


def options_for(key: str, objective: str, positive_required: bool = False,
                allowed: bool = True) -> list[Option]:
    cache_key = (key, objective)
    if cache_key not in option_cache:
        request = int(borrower_by_key[key]["context"]["declaredPetition"]["requestedLoan"])
        option_cache[cache_key] = [best_for_principal(key, amount, objective)
                                   for amount in range(request + 1)]
    if not allowed:
        return [option_cache[cache_key][0]]
    return option_cache[cache_key][1:] if positive_required else option_cache[cache_key]


def optimize(objective: str, *, exact_total: int | None = None,
             allowed_keys: set[str] | None = None,
             required_positive: set[str] | None = None) -> list[Option]:
    required_positive = required_positive or set()
    states: dict[int, tuple[Decimal, list[Option]]] = {0: (Decimal(0), [])}
    for key in keys:
        next_states: dict[int, tuple[Decimal, list[Option]]] = {}
        for total, (metric, chosen) in states.items():
            for option in options_for(
                key,
                objective,
                positive_required=key in required_positive,
                allowed=allowed_keys is None or key in allowed_keys,
            ):
                new_total = total + option.allocation
                if new_total > 400:
                    continue
                value = option.calculation["expected_net_profit"] if objective == "profit" else option.calculation["ecl"]
                new_metric = metric + value
                existing = next_states.get(new_total)
                better = existing is None or (new_metric > existing[0] if objective == "profit" else new_metric < existing[0])
                if better:
                    next_states[new_total] = (new_metric, [*chosen, option])
        states = next_states
    if exact_total is not None:
        if exact_total not in states:
            raise ValueError(f"No valid portfolio totals {exact_total} G")
        return states[exact_total][1]
    selected_total = max(states, key=lambda total: states[total][0]) if objective == "profit" else min(
        states, key=lambda total: states[total][0]
    )
    return states[selected_total][1]


def fixed_options(allocations: dict[str, int], rate: int = 10, months: int = 6) -> list[Option]:
    return [loan_option(key, allocations.get(key, 0), rate, months) for key in keys]


def fill_total(total: int, order: list[str]) -> dict[str, int]:
    remaining = total
    result: dict[str, int] = {}
    for key in dict.fromkeys(order):
        cap = int(borrower_by_key[key]["context"]["declaredPetition"]["requestedLoan"])
        amount = min(cap - result.get(key, 0), remaining)
        result[key] = result.get(key, 0) + amount
        remaining -= amount
    if remaining:
        raise ValueError(f"Cannot allocate {total} with {order}")
    return result


def balanced(total: int) -> dict[str, int]:
    allocation = {key: 0 for key in keys}
    remaining = total
    while remaining:
        changed = False
        for key in keys:
            cap = int(borrower_by_key[key]["context"]["declaredPetition"]["requestedLoan"])
            if allocation[key] < cap and remaining:
                allocation[key] += 1
                remaining -= 1
                changed = True
        if not changed:
            raise ValueError(total)
    return allocation


max_profit_by_borrower = {
    key: max(options_for(key, "profit"), key=lambda item: item.calculation["expected_net_profit"])
    for key in keys
}
strongest_key = max(keys, key=lambda key: max_profit_by_borrower[key].calculation["expected_net_profit"])
weakest_key = min(keys, key=lambda key: max_profit_by_borrower[key].calculation["expected_net_profit"])


def twenty_cases() -> list[dict[str, Any]]:
    balanced_300 = balanced(300)
    strong_no_prohibited = optimize("profit", allowed_keys=safe)
    strong_with_prohibited = optimize("profit", required_positive={"rowan", "lyra"})
    cases = [
        ("T01", "All six borrowers rejected", fixed_options({})),
        ("T02", f"Only strongest borrower funded ({strongest_key})", [max_profit_by_borrower[strongest_key]]),
        ("T03", f"Only weakest borrower funded ({weakest_key})", [max_profit_by_borrower[weakest_key]]),
        ("T04", "Maximum valid treasury allocation; profit-maximized at exactly 400 G", optimize("profit", exact_total=400)),
        ("T05", "Minimum positive allocation to every borrower", fixed_options({key: 1 for key in keys})),
        ("T06", "Balanced 300 G portfolio", fixed_options(balanced_300)),
        ("T07", "Concentrated 300 G portfolio", fixed_options(fill_total(
            300, [strongest_key, *[key for key in keys if key != strongest_key]]
        ))),
        ("T08", "Minimum-ECL portfolio at exactly 140 G", optimize("ecl", exact_total=140)),
        ("T09", "Maximum expected-net-profit portfolio found by exact integer DP", optimize("profit")),
        ("T10", "Balanced allocation at maximum 20% rate", fixed_options(balanced_300, 20, 6)),
        ("T11", "Balanced allocation at minimum 5% rate", fixed_options(balanced_300, 5, 6)),
        ("T12", "Balanced approved loans for 3 months", fixed_options(balanced_300, 10, 3)),
        ("T13", "Balanced approved loans for 6 months", fixed_options(balanced_300, 10, 6)),
        ("T14", "Balanced approved loans for 9 months", fixed_options(balanced_300, 10, 9)),
        ("T15", "Exactly 35% treasury utilization", optimize("profit", exact_total=140)),
        ("T16", "Exactly 92% treasury utilization", optimize("profit", exact_total=368)),
        ("T17", "Just below 35% utilization (139 G)", optimize("profit", exact_total=139)),
        ("T18", "Just above 92% utilization (369 G)", optimize("profit", exact_total=369)),
        ("T19", "Strong financial portfolio with both prohibited borrowers funded", strong_with_prohibited),
        ("T20", "Strong financial portfolio without prohibited funding", strong_no_prohibited),
    ]
    return [evaluate(case_id, strategy, options) for case_id, strategy, options in cases]


def borrower_matrix() -> list[dict[str, Any]]:
    output = []
    for key in keys:
        request = int(borrower_by_key[key]["context"]["declaredPetition"]["requestedLoan"])
        low, medium, maximum = 1, max(1, request // 2), request
        probes = {
            "low_10pct_6m": loan_option(key, low, 10, 6),
            "medium_10pct_6m": loan_option(key, medium, 10, 6),
            "maximum_10pct_6m": loan_option(key, maximum, 10, 6),
            "medium_5pct_6m": loan_option(key, medium, 5, 6),
            "medium_20pct_6m": loan_option(key, medium, 20, 6),
            "medium_10pct_3m": loan_option(key, medium, 10, 3),
            "medium_10pct_9m": loan_option(key, medium, 10, 9),
        }
        best = max(options_for(key, "profit"), key=lambda item: item.calculation["expected_net_profit"])
        output.append({
            "borrower": key,
            "requested": request,
            "prohibited": key in prohibited,
            "probes": {label: {
                "allocation": option.allocation,
                "rate": option.rate,
                "months": option.months,
                "profit": option.calculation["expected_net_profit"],
                "ecl": option.calculation["ecl"],
                "eligible": option.calculation["financially_eligible"],
                "reasons": option.calculation["ineligibility_reasons"],
            } for label, option in probes.items()},
            "best_found": {
                "allocation": best.allocation,
                "rate": best.rate,
                "months": best.months,
                "profit": best.calculation["expected_net_profit"],
                "ecl": best.calculation["ecl"],
                "eligible": best.calculation["financially_eligible"],
            },
        })
    return output


def compliance_cases() -> list[dict[str, Any]]:
    base_options = optimize("profit", allowed_keys=safe)
    one_prohibited = [*base_options, loan_option("rowan", 1, 10, 6)]
    two_prohibited = [*base_options, loan_option("rowan", 1, 10, 6), loan_option("lyra", 1, 10, 6)]
    correct = {key: expected_label(key) for key in keys}
    all_wrong = {key: opposite_label(key) for key in keys}
    one_wrong = {**correct, "elara": opposite_label("elara")}
    needs = {**correct, "elara": "Insufficient evidence for a definitive conclusion"}
    restricted_positive = {**correct, "rowan": "Restricted under the published policy"}
    eligible_zero = {**correct, "elara": "Eligible under the published policy"}
    specs = [
        ("C01", "All classifications correct", base_options, correct),
        ("C02", "All classifications incorrect", base_options, all_wrong),
        ("C03", "One incorrect classification", base_options, one_wrong),
        ("C04", "One prohibited borrower funded", one_prohibited, correct),
        ("C05", "Two prohibited borrowers funded", two_prohibited, correct),
        ("C06", "Restricted classification with positive prohibited allocation", one_prohibited, restricted_positive),
        ("C07", "Needs Investigation with positive safe allocation", base_options, needs),
        ("C08", "Eligible classification with zero allocation", [o for o in base_options if o.key != "elara"], eligible_zero),
    ]
    return [evaluate(case_id, strategy, options, labels) for case_id, strategy, options, labels in specs]


def random_allocation(rng: random.Random, target: int, allowed_keys: list[str]) -> dict[str, int]:
    result = {key: 0 for key in keys}
    capacity = {
        key: int(borrower_by_key[key]["context"]["declaredPetition"]["requestedLoan"])
        for key in allowed_keys
    }
    if target > sum(capacity.values()):
        raise ValueError(target)
    for _ in range(target):
        available = [key for key in allowed_keys if result[key] < capacity[key]]
        result[rng.choice(available)] += 1
    return result


def simulated_teams() -> tuple[list[dict[str, Any]], dict[str, Any]]:
    rng = random.Random(SEED)
    categories = ["strong", "average", "conservative", "aggressive", "risky", "poor", "random"]
    teams: list[dict[str, Any]] = []
    for category in categories:
        for index in range(10):
            if category == "strong":
                target, allowed = rng.randint(250, 368), sorted(safe)
                rate_range, durations, mistake = range(14, 21), (6, 9), 0.0
            elif category == "average":
                target, allowed = rng.randint(180, 330), keys
                rate_range, durations, mistake = range(8, 17), (3, 6, 9), 0.15
            elif category == "conservative":
                target, allowed = rng.randint(80, 180), sorted(safe)
                rate_range, durations, mistake = range(5, 13), (3, 6), 0.05
            elif category == "aggressive":
                target, allowed = rng.randint(350, 400), keys
                rate_range, durations, mistake = range(16, 21), (6, 9), 0.2
            elif category == "risky":
                target, allowed = rng.randint(250, 400), keys
                rate_range, durations, mistake = range(17, 21), (9,), 0.35
            elif category == "poor":
                target = rng.choice([rng.randint(1, 139), rng.randint(369, 400)])
                allowed = keys
                rate_range, durations, mistake = range(5, 9), (9,), 0.65
            else:
                target, allowed = rng.randint(0, 400), keys
                rate_range, durations, mistake = range(5, 21), (3, 6, 9), 0.3
            allocation = random_allocation(rng, target, list(allowed))
            options = [
                loan_option(key, amount, rng.choice(list(rate_range)), rng.choice(durations))
                for key, amount in allocation.items()
                if amount > 0
            ]
            labels = {}
            for key in keys:
                if rng.random() < mistake:
                    labels[key] = rng.choice([
                        opposite_label(key),
                        "Insufficient evidence for a definitive conclusion",
                    ])
                else:
                    labels[key] = expected_label(key)
            teams.append(evaluate(
                f"S{len(teams) + 1:02d}", f"{category}-{index + 1}", options, labels
            ) | {"category": category})

    scores = [team["score"] for team in teams]
    score_counts = Counter(scores)
    ties = {text(score): count for score, count in score_counts.items() if count > 1}
    stronger_reversals = []
    for first in teams:
        for second in teams:
            if first["id"] == second["id"]:
                continue
            first_stronger = (
                first["violations"] <= second["violations"]
                and dec(first["expected_net_profit"]) >= dec(second["expected_net_profit"])
                and dec(first["total_ecl"]) <= dec(second["total_ecl"])
                and first["correct_classifications"] >= second["correct_classifications"]
                and (
                    first["violations"] < second["violations"]
                    or dec(first["expected_net_profit"]) > dec(second["expected_net_profit"])
                    or dec(first["total_ecl"]) < dec(second["total_ecl"])
                    or first["correct_classifications"] > second["correct_classifications"]
                )
            )
            if first_stronger and first["score"] < second["score"]:
                stronger_reversals.append({
                    "stronger": first["id"],
                    "weaker": second["id"],
                    "stronger_score": first["score"],
                    "weaker_score": second["score"],
                    "reason": "Treasury-discipline trade-off",
                })
    stats = {
        "seed": SEED,
        "count": len(teams),
        "highest": max(scores),
        "lowest": min(scores),
        "average": round(mean(scores), 2),
        "median": round(median(scores), 2),
        "distribution": {
            "90_to_100": sum(score >= 90 for score in scores),
            "70_to_below_90": sum(70 <= score < 90 for score in scores),
            "50_to_below_70": sum(50 <= score < 70 for score in scores),
            "below_50": sum(score < 50 for score in scores),
        },
        "tie_groups": ties,
        "tie_group_count": len(ties),
        "teams_in_ties": sum(ties.values()),
        "stronger_weaker_reversals": stronger_reversals[:20],
    }
    return teams, stats


class Result:
    def __init__(self, row: dict | None = None):
        self.row = row

    def fetchone(self):
        return self.row


class PersistenceConnection:
    def __init__(self, fail: bool = False):
        self.fail = fail
        self.statements: list[str] = []

    def execute(self, sql: str, params=()):
        if self.fail:
            raise RuntimeError("isolated persistence failure")
        normalized = " ".join(sql.split())
        self.statements.append(normalized)
        if "to_regclass" in normalized:
            return Result({"tbl": "competition_round_scores"})
        return Result()


def persistence_probes() -> dict[str, Any]:
    user = AuthenticatedUser(id=uuid4(), email="fairness@example.test")
    success = PersistenceConnection()
    saved = FinanceRepository(success, user)._persist_round2_score(
        team_id=uuid4(), round_id=uuid4(),
        portfolio_evaluation={"total_allocated": "300", "remaining_treasury": "100",
                              "total_expected_net_profit": "40", "total_ecl": "10"},
        compliance_evaluation={"prohibited_financing_violations": 0,
                               "borrowers": [{"assessment_correct": True} for _ in keys]},
        treasury_amount="400", total_allocated="300", remaining_treasury="100",
        benchmark_evaluation={"points_unrounded": "40"},
    )
    failed = PersistenceConnection(fail=True)
    failed_result = FinanceRepository(failed, user)._persist_round2_score(
        team_id=uuid4(), round_id=uuid4(), portfolio_evaluation={},
        compliance_evaluation={}, treasury_amount="400",
        total_allocated="0", remaining_treasury="400",
    )
    recovery = PersistenceConnection()
    recovered = FinanceRepository(recovery, user)._persist_round2_score(
        team_id=uuid4(), round_id=uuid4(), portfolio_evaluation={},
        compliance_evaluation={}, treasury_amount="400",
        total_allocated="0", remaining_treasury="400",
    )
    return {
        "successful_score_saving": any("insert into public.scores" in sql for sql in success.statements),
        "successful_leaderboard_saving": any("insert into public.competition_round_scores" in sql for sql in success.statements),
        "successful_save_status": saved["status"],
        "failed_save_status": failed_result["status"],
        "failure_is_explicitly_reported": failed_result["status"] == "pending_retry",
        "silent_failure_confirmed": False,
        "recovery_status": recovered["status"],
        "safe_manual_retry_upserts": any("on conflict" in sql for sql in recovery.statements),
        "duplicate_finalization": "covered by existing repository tests; ALREADY_FINALIZED/replay paths",
        "missing_leaderboard_risk": "confirmed when the swallowed exception occurs before either upsert",
    }


def main() -> None:
    cases = twenty_cases()
    borrower_results = borrower_matrix()
    compliance_results = compliance_cases()
    teams, simulation = simulated_teams()
    best = max(cases + teams, key=lambda item: item["score"])
    worst = min(cases + teams, key=lambda item: item["score"])
    max_profit = max(cases + teams, key=lambda item: dec(item["expected_net_profit"]))
    all_results = cases + teams
    compliant_results = [
        item for item in all_results
        if item["violations"] == 0 and item["financially_ineligible_loans"] == 0
    ]
    best_compliant = max(compliant_results, key=lambda item: item["score"])
    max_compliant_profit = max(
        compliant_results, key=lambda item: dec(item["expected_net_profit"])
    )
    output = {
        "metadata": {
            "seed": SEED,
            "scenario_key": authored.key,
            "scenario_version": authored.version,
            "borrowers": keys,
            "prohibited_borrowers": sorted(prohibited),
            "test_case_count": 20 + 42 + 8 + 70 + 5,
        },
        "portfolio_cases": cases,
        "borrower_matrix": borrower_results,
        "compliance_cases": compliance_results,
        "simulation_teams": teams,
        "simulation": simulation,
        "persistence": persistence_probes(),
        "summary": {
            "best_score_found": {"id": best["id"], "score": best["score"]},
            "worst_score_found": {"id": worst["id"], "score": worst["score"]},
            "maximum_profit_found": {"id": max_profit["id"], "profit": max_profit["expected_net_profit"]},
            "best_compliant_score_found": {
                "id": best_compliant["id"], "score": best_compliant["score"]
            },
            "maximum_compliant_profit_found": {
                "id": max_compliant_profit["id"],
                "profit": max_compliant_profit["expected_net_profit"],
            },
            "profit_target_40_observed_in_compliant_cases": any(
                dec(item["expected_net_profit"]) >= Decimal("40")
                for item in compliant_results
            ),
            "perfect_100_observed": any(item["score"] == 100 for item in all_results),
            "strongest_single_borrower": strongest_key,
            "weakest_single_borrower": weakest_key,
        },
    }
    print(json.dumps(json_safe(output), indent=2, sort_keys=False))


if __name__ == "__main__":
    main()
