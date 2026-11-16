from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Any


ROUND2_SCORING_VERSION = "round2-40-40-20-benchmark-v1"
ROUND2_PROFIT_TARGET_GALLEONS = Decimal("40")
ROUND2_BENCHMARK_MAX_POINTS = Decimal("40")
ROUND2_FINANCIAL_RETURN_MAX_POINTS = Decimal("40")
ROUND2_COMPLIANCE_MAX_POINTS = Decimal("20")
ROUND2_RESTRICTED_FUNDING_PENALTY = Decimal("10")
_SCORE_QUANTUM = Decimal("0.01")


def compute_round2_benchmark_evaluation(
    decisions: list[dict[str, Any]],
    borrowers: list[dict[str, Any]],
    organizer_benchmarks: dict[str, dict[str, Any]],
    organizer_truth: dict[str, dict[str, Any]],
) -> dict[str, Any]:
    """Compute private allocation-proximity marks using server-only targets.

    Prohibited borrowers always receive an effective safe target of zero.  The
    original organizer target is retained only in this private evaluation and
    is never required by a participant-facing response.
    """
    decision_by_key = {str(item.get("borrower_id")): item for item in decisions}
    borrower_by_key = {str(item.get("key", item.get("id"))): item for item in borrowers}
    expected = set(borrower_by_key)
    if set(decision_by_key) != expected or set(organizer_benchmarks) != expected:
        raise ValueError("Benchmark evaluation requires one decision and target per borrower")

    per_borrower_max = ROUND2_BENCHMARK_MAX_POINTS / Decimal(len(expected))
    lines: list[dict[str, Any]] = []
    total = Decimal("0")
    for key in borrower_by_key:
        decision = decision_by_key[key]
        borrower = borrower_by_key[key]
        allocation = Decimal(str(decision.get("allocation", 0)))
        requested = Decimal(str(borrower.get("requested_amount", borrower.get("declaredPetition", {}).get("requestedLoan"))))
        original_target = Decimal(str(organizer_benchmarks[key]["principal_galleons"]))
        prohibited = bool(organizer_truth.get(key, {}).get("prohibitedRouteExists"))
        effective_target = Decimal("0") if prohibited else original_target
        if effective_target > 0:
            ratio = max(Decimal("0"), Decimal("1") - abs(allocation - effective_target) / effective_target)
            rule = "positive-target-linear-proximity"
        else:
            ratio = max(Decimal("0"), Decimal("1") - allocation / requested) if requested > 0 else Decimal("0")
            rule = "zero-target-request-normalized"
        points = per_borrower_max * ratio
        total += points
        lines.append({
            "borrower_id": key,
            "allocation": str(allocation),
            "organizer_benchmark": str(original_target),
            "effective_benchmark": str(effective_target),
            "effective_target_reason": "official_prohibited_truth" if prohibited else "organizer_benchmark",
            "accuracy_rule": rule,
            "accuracy_points_unrounded": str(points),
        })
    return {
        "max_points": str(ROUND2_BENCHMARK_MAX_POINTS),
        "points_unrounded": str(min(ROUND2_BENCHMARK_MAX_POINTS, total)),
        "borrowers": lines,
    }


def compute_round1_evaluation(
    structured: dict[str, Any] | None,
    code: str | None,
    files: list[Any] | None,
    remaining_seconds: int | float | None = None,
    allocated_seconds: int | float = 7200,
) -> tuple[float, dict[str, Any]]:
    structured = structured or {}
    details: dict[str, Any] = {}
    total_score = 0.0

    # Q1: Duplicate rows (45)
    q1_ans = str(structured.get("q1_answer", "")).replace(" ", "").lower()
    q1_correct = "45" in q1_ans
    details["q1"] = {
        "title": "Duplicates Count",
        "user_answer": structured.get("q1_answer", ""),
        "correct": q1_correct,
        "points": 5.0 if q1_correct else 0.0,
    }
    if q1_correct:
        total_score += 5.0

    # Q2: Missing amounts count (30)
    q2_ans = str(structured.get("q2_answer", "")).replace(" ", "").lower()
    q2_correct = "30" in q2_ans
    details["q2"] = {
        "title": "Missing Amounts Count",
        "user_answer": structured.get("q2_answer", ""),
        "correct": q2_correct,
        "points": 5.0 if q2_correct else 0.0,
    }
    if q2_correct:
        total_score += 5.0

    # Q3: Amounts <= 0 count (22)
    q3_ans = str(structured.get("q3_answer", "")).replace(" ", "").lower()
    q3_correct = "22" in q3_ans
    details["q3"] = {
        "title": "Amounts <= 0 Count",
        "user_answer": structured.get("q3_answer", ""),
        "correct": q3_correct,
        "points": 5.0 if q3_correct else 0.0,
    }
    if q3_correct:
        total_score += 5.0

    # Q4: Missing gold balance discrepancy (4,500)
    q4_ans = str(structured.get("q4_answer", "")).replace(",", "").replace(" ", "").lower()
    q4_correct = "4500" in q4_ans
    details["q4"] = {
        "title": "Missing Gold Math Discrepancy",
        "user_answer": structured.get("q4_answer", ""),
        "correct": q4_correct,
        "points": 5.0 if q4_correct else 0.0,
    }
    if q4_correct:
        total_score += 5.0

    # Q5: Shell company & Galleons (MORSMORDRE HOLDINGS, 3100)
    q5_raw = (
        str(structured.get("q5_answer", ""))
        + " "
        + str(structured.get("q5_answer_part2", ""))
        + " "
        + str(structured.get("q5_part1", ""))
        + " "
        + str(structured.get("q5_part2", ""))
    ).upper()
    q5_correct = "MORSMORDRE" in q5_raw or "3100" in q5_raw.replace(",", "")
    details["q5"] = {
        "title": "Rogue Shell Entity",
        "user_answer": structured.get("q5_answer", ""),
        "correct": q5_correct,
        "points": 5.0 if q5_correct else 0.0,
    }
    if q5_correct:
        total_score += 5.0

    # Q6: Feeder vaults & Top feeder (5 vaults, VLT-711, 1600)
    q6_raw = (
        str(structured.get("q6_answer", ""))
        + " "
        + str(structured.get("q6_answer_part2", ""))
        + " "
        + str(structured.get("q6_part1", ""))
        + " "
        + str(structured.get("q6_part2", ""))
    ).upper()
    has_feeder = "711" in q6_raw or "1600" in q6_raw or "1,600" in q6_raw
    has_count = "5" in q6_raw or "VLT" in q6_raw or "FIVE" in q6_raw
    if has_feeder and has_count:
        q6_points = 5.0
        q6_correct = True
    elif has_feeder or has_count:
        q6_points = 3.0
        q6_correct = True
    else:
        q6_points = 0.0
        q6_correct = False
    details["q6"] = {
        "title": "Feeder Vaults & Top Feeder",
        "user_answer": structured.get("q6_answer", ""),
        "correct": q6_correct,
        "points": q6_points,
    }
    total_score += q6_points

    # Q7: Round 2 Loan Applicant Bridge (AETHELGARD ARCANE RESEARCH, TX-1950 / TX-992, 850)
    q7_raw = (
        str(structured.get("q7_answer", ""))
        + " "
        + str(structured.get("q7_answer_part2", ""))
        + " "
        + str(structured.get("q7_part1", ""))
        + " "
        + str(structured.get("q7_part2", ""))
    ).upper()
    has_borrower = "AETHELGARD" in q7_raw
    has_tx = "1950" in q7_raw or "992" in q7_raw or "850" in q7_raw
    if has_borrower and has_tx:
        q7_points = 5.0
        q7_correct = True
    elif has_borrower or has_tx:
        q7_points = 3.0
        q7_correct = True
    else:
        q7_points = 0.0
        q7_correct = False
    details["q7"] = {
        "title": "Round 2 Loan Applicant Bridge",
        "user_answer": structured.get("q7_answer", ""),
        "correct": q7_correct,
        "points": q7_points,
    }
    total_score += q7_points

    # Code Forensics Evaluation (35 pts)
    code_points = 0.0
    code_str = str(code or "").strip()
    effective_code = code_str if len(code_str) > 40 else " ".join(str(structured.get(f"q{i}_code", "")) for i in range(1, 8)).strip()
    if len(effective_code) > 30:
        code_lower = effective_code.lower()
        ops_count = sum(
            1 for op in ["dup", "na", "null", "group", "transfer", "morsmordre", "clean", "csv", "balance", "amount"]
            if op in code_lower
        )
        if ops_count >= 2 or len(effective_code) > 100:
            code_points = 35.0
        else:
            code_points = 25.0
    details["code_forensics"] = {
        "has_pipeline_code": bool(len(effective_code) > 30),
        "code_length": len(effective_code),
        "points": code_points,
        "max_points": 35.0,
    }
    total_score += code_points

    # Cleaned Dataset Evidence File Evaluation (30 pts)
    file_points = 0.0
    has_evidence = False
    evidence_name = ""
    for f in (files or []):
        fname = (f.get("original_filename") or "").lower() if isinstance(f, dict) else ""
        if "clean" in fname or "ledger" in fname or fname.endswith(".csv"):
            has_evidence = True
            evidence_name = f.get("original_filename", "")
            file_points = 30.0
            break
    if not has_evidence and files:
        has_evidence = True
        evidence_name = files[0].get("original_filename", "") if isinstance(files[0], dict) else ""
        file_points = 20.0
    details["cleaned_evidence"] = {
        "attached": has_evidence,
        "filename": evidence_name,
        "points": file_points,
        "max_points": 30.0,
    }
    total_score += file_points

    # Time-based judging points (Speed bonus up to 20.00 pts for 120-minute competition)
    if remaining_seconds is None and structured and "remaining_seconds" in structured:
        try:
            remaining_seconds = float(structured["remaining_seconds"])
        except (ValueError, TypeError):
            remaining_seconds = None

    speed_bonus = 0.0
    if remaining_seconds is not None:
        try:
            rem = float(remaining_seconds)
            alloc = float(allocated_seconds) if float(allocated_seconds) > 0 else 7200.0
            if rem > 0 and alloc > 0:
                speed_bonus = round(min(20.0, max(0.0, (rem / alloc) * 20.0)), 2)
        except (ValueError, TypeError):
            speed_bonus = 0.0

    base_score = round(total_score, 2)
    final_score = round(base_score + speed_bonus, 2)

    details["base_score"] = base_score
    details["time_bonus"] = {
        "speed_bonus": speed_bonus,
        "max_bonus": 20.0,
        "remaining_seconds": remaining_seconds,
        "allocated_seconds": allocated_seconds,
        "summary": (
            f"+{speed_bonus:.2f} pts Speed Bonus ({int(float(remaining_seconds) // 60)}m remaining)"
            if speed_bonus > 0 and remaining_seconds is not None
            else "0.00 pts (time expired or untimed)"
        ),
    }
    details["total_with_time_bonus"] = final_score

    return final_score, details


def compute_round2_evaluation(
    portfolio_evaluation: dict[str, Any] | None,
    compliance_evaluation: dict[str, Any] | None = None,
    treasury_amount: float | str | None = None,
    total_allocated: float | str | None = None,
    remaining_treasury: float | str | None = None,
    remaining_seconds: int | float | None = None,
    allocated_seconds: int | float = 7200,
    benchmark_evaluation: dict[str, Any] | None = None,
) -> tuple[float, dict[str, Any]]:
    """Compute the authoritative Round 2 40/40/20 score (0.00 - 100.00 points).

    ``remaining_seconds`` and ``allocated_seconds`` remain in the signature for
    caller compatibility.  The approved Round 2 ruleset has no speed or
    treasury-utilization scoring component.
    """
    portfolio = portfolio_evaluation or {}
    compliance = compliance_evaluation or {}
    benchmark = benchmark_evaluation or {}

    def _decimal(value: Any, default: Decimal = Decimal("0")) -> Decimal:
        if value is None or value == "":
            return default
        try:
            return Decimal(str(value))
        except (InvalidOperation, TypeError, ValueError):
            return default

    treasury = _decimal(treasury_amount, _decimal(portfolio.get("treasury_amount"), Decimal("400")))
    allocated = _decimal(portfolio.get("total_allocated"), _decimal(total_allocated))
    remaining = _decimal(portfolio.get("remaining_treasury"), _decimal(remaining_treasury, treasury - allocated))
    net_profit = _decimal(portfolio.get("total_expected_net_profit"))
    total_ecl = _decimal(portfolio.get("total_ecl"))

    raw_financial_points = (
        net_profit / ROUND2_PROFIT_TARGET_GALLEONS
    ) * ROUND2_FINANCIAL_RETURN_MAX_POINTS
    financial_points = max(
        Decimal("0"), min(ROUND2_FINANCIAL_RETURN_MAX_POINTS, raw_financial_points)
    )
    benchmark_points = max(
        Decimal("0"),
        min(ROUND2_BENCHMARK_MAX_POINTS, _decimal(benchmark.get("points_unrounded"))),
    )

    borrower_checks = compliance.get("borrowers") or []
    valid_checks = [item for item in borrower_checks if isinstance(item, dict)]
    correct_count = sum(1 for item in valid_checks if item.get("assessment_correct"))
    total_checks = len(valid_checks)
    compliance_points = (
        (Decimal(correct_count) / Decimal(total_checks)) * ROUND2_COMPLIANCE_MAX_POINTS
        if total_checks
        else Decimal("0")
    )
    violations = max(0, int(_decimal(compliance.get("prohibited_financing_violations"))))
    restricted_penalty = Decimal(violations) * ROUND2_RESTRICTED_FUNDING_PENALTY

    unrounded_total = benchmark_points + financial_points + compliance_points - restricted_penalty
    final_total_decimal = max(Decimal("0"), min(Decimal("100"), unrounded_total))

    def _score(value: Decimal) -> float:
        return float(value.quantize(_SCORE_QUANTUM, rounding=ROUND_HALF_UP))

    final_total = _score(final_total_decimal)
    utilization = (allocated / treasury * Decimal("100")) if treasury > 0 else Decimal("0")
    financial_points_saved = _score(financial_points)
    benchmark_points_saved = _score(benchmark_points)
    compliance_points_saved = _score(compliance_points)
    penalty_saved = _score(restricted_penalty)

    return final_total, {
        "scoring_version": ROUND2_SCORING_VERSION,
        "benchmark_accuracy_points": benchmark_points_saved,
        "benchmark_accuracy_max_points": float(ROUND2_BENCHMARK_MAX_POINTS),
        "benchmark_evaluation": benchmark,
        "profit_target_galleons": float(ROUND2_PROFIT_TARGET_GALLEONS),
        "financial_return_points": financial_points_saved,
        "financial_return_max_points": float(ROUND2_FINANCIAL_RETURN_MAX_POINTS),
        "compliance_classification_points": compliance_points_saved,
        "compliance_classification_max_points": float(ROUND2_COMPLIANCE_MAX_POINTS),
        "correct_classifications": correct_count,
        "total_published_borrowers": total_checks,
        "restricted_borrowers_funded": violations,
        "restricted_funding_penalty_per_borrower": float(ROUND2_RESTRICTED_FUNDING_PENALTY),
        "restricted_funding_penalty": penalty_saved,
        "restricted_funding_negative_marking": -penalty_saved,
        # Backward-compatible keys consumed by existing admin/report code.
        "compliance_points": compliance_points_saved,
        "return_points": financial_points_saved,
        "treasury_discipline_points": 0.0,
        "discipline_points": 0.0,
        "base_score": final_total,
        "speed_bonus": 0.0,
        "total_with_time_bonus": final_total,
        "expected_net_profit": _score(net_profit),
        "total_ecl": _score(total_ecl),
        "treasury_utilization": _score(utilization),
    }
