import re
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Any


ROUND1_SCORING_VERSION = "round1-35-30-25-10-v1"
ROUND1_QUESTIONS_MAX_POINTS = 35.0
ROUND1_CODE_MAX_POINTS = 30.0
ROUND1_CODE_STEP_POINTS = 6.0
ROUND1_EVIDENCE_MAX_POINTS = 25.0
ROUND1_BASE_MAX_POINTS = (
    ROUND1_QUESTIONS_MAX_POINTS + ROUND1_CODE_MAX_POINTS + ROUND1_EVIDENCE_MAX_POINTS
)  # 90.0
ROUND1_TIME_MAX_POINTS = 10.0
ROUND1_MAX_TOTAL_POINTS = 100.0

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
        if decision.get("auto_time_up"):
            # Recorded by the time-up auto-submit: the team made no decision, so no credit.
            ratio = Decimal("0")
            rule = "no-decision-at-time-up"
        elif effective_target > 0:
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
    base_score = 0.0

    def _has_num(val: Any, num: int) -> bool:
        if val is None:
            return False
        clean = str(val).replace(",", "").strip()
        nums = re.findall(r"(?<!\d)\d+(?!\d)", clean)
        return str(num) in nums

    # Q1: Duplicate rows (45) - 5 pts
    q1_raw = str(structured.get("q1_answer") or "").strip().lower()
    q1_correct = _has_num(q1_raw, 45) or "forty-five" in q1_raw or "forty five" in q1_raw
    q1_points = 5.0 if q1_correct else 0.0
    details["q1"] = {
        "title": "Duplicates Count",
        "user_answer": structured.get("q1_answer", ""),
        "correct": q1_correct,
        "points": q1_points,
    }
    base_score += q1_points

    # Q2: Missing amounts count (30) - 5 pts
    q2_raw = str(structured.get("q2_answer") or "").strip().lower()
    q2_correct = _has_num(q2_raw, 30) or "thirty" in q2_raw
    q2_points = 5.0 if q2_correct else 0.0
    details["q2"] = {
        "title": "Missing Amounts Count",
        "user_answer": structured.get("q2_answer", ""),
        "correct": q2_correct,
        "points": q2_points,
    }
    base_score += q2_points

    # Q3: Amounts <= 0 count (22) - 5 pts
    q3_raw = str(structured.get("q3_answer") or "").strip().lower()
    q3_correct = _has_num(q3_raw, 22) or "twenty-two" in q3_raw or "twenty two" in q3_raw
    q3_points = 5.0 if q3_correct else 0.0
    details["q3"] = {
        "title": "Amounts <= 0 Count",
        "user_answer": structured.get("q3_answer", ""),
        "correct": q3_correct,
        "points": q3_points,
    }
    base_score += q3_points

    # Q4: Missing gold balance discrepancy (4,500) - 5 pts
    q4_raw = str(structured.get("q4_answer") or "").strip().lower()
    q4_correct = _has_num(q4_raw, 4500)
    q4_points = 5.0 if q4_correct else 0.0
    details["q4"] = {
        "title": "Missing Gold Math Discrepancy",
        "user_answer": structured.get("q4_answer", ""),
        "correct": q4_correct,
        "points": q4_points,
    }
    base_score += q4_points

    # Q5: Shell company & Galleons (MORSMORDRE HOLDINGS, 3100) - 5 pts (2.5 each)
    q5_raw = (
        str(structured.get("q5_answer") or "")
        + " "
        + str(structured.get("q5_answer_part2") or "")
        + " "
        + str(structured.get("q5_part1") or "")
        + " "
        + str(structured.get("q5_part2") or "")
    ).strip().upper()
    has_morsmordre = "MORSMORDRE" in q5_raw
    has_3100 = _has_num(q5_raw, 3100)
    if has_morsmordre and has_3100:
        q5_points = 5.0
        q5_correct = True
    elif has_morsmordre or has_3100:
        q5_points = 2.5
        q5_correct = True
    else:
        q5_points = 0.0
        q5_correct = False
    details["q5"] = {
        "title": "Rogue Shell Entity",
        "user_answer": structured.get("q5_answer", ""),
        "correct": q5_correct,
        "points": q5_points,
    }
    base_score += q5_points

    # Q6: Feeder vaults & Top feeder (5 vaults, VLT-711) - 5 pts (2.5 each)
    q6_raw = (
        str(structured.get("q6_answer") or "")
        + " "
        + str(structured.get("q6_answer_part2") or "")
        + " "
        + str(structured.get("q6_part1") or "")
        + " "
        + str(structured.get("q6_part2") or "")
    ).strip().upper()
    has_feeder = "711" in q6_raw or "LESTRANGE" in q6_raw
    has_count = _has_num(q6_raw, 5) or "FIVE" in q6_raw
    if has_feeder and has_count:
        q6_points = 5.0
        q6_correct = True
    elif has_feeder or has_count:
        q6_points = 2.5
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
    base_score += q6_points

    # Q7: Round 2 Loan Applicant Bridge (AETHELGARD ARCANE RESEARCH, TX-1950 / TX-992) - 5 pts (2.5 each)
    q7_raw = (
        str(structured.get("q7_answer") or "")
        + " "
        + str(structured.get("q7_answer_part2") or "")
        + " "
        + str(structured.get("q7_part1") or "")
        + " "
        + str(structured.get("q7_part2") or "")
    ).strip().upper()
    has_borrower = "AETHELGARD" in q7_raw
    has_tx = _has_num(q7_raw, 1950) or _has_num(q7_raw, 992) or "TX-1950" in q7_raw or "TX-992" in q7_raw
    if has_borrower and has_tx:
        q7_points = 5.0
        q7_correct = True
    elif has_borrower or has_tx:
        q7_points = 2.5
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
    base_score += q7_points

    # Code Forensics Evaluation (30 pts max: 5 checks x 6.0 pts)
    # Must NOT award points for empty code or unaltered minimal starter template!
    code_points = 0.0
    code_str = str(code or "").strip()
    effective_code = code_str if len(code_str) > 40 else " ".join(str(structured.get(f"q{i}_code", "")) for i in range(1, 8)).strip()

    # Identify if code is just the trivial starter template
    is_starter_template = False
    if "Loaded " in effective_code and "transactions from gringotts_ledger_r1.csv" in effective_code:
        code_without_comments = re.sub(r"#.*", "", effective_code).strip()
        lines = [l.strip() for l in code_without_comments.splitlines() if l.strip()]
        if len(lines) <= 5:
            is_starter_template = True

    if len(effective_code) > 50 and not is_starter_template:
        code_lower = effective_code.lower()
        score_steps = 0.0
        # 1. Deduplication (6 pts)
        if any(kw in code_lower for kw in ["drop_duplicates", "duplicated", "keep="]):
            score_steps += ROUND1_CODE_STEP_POINTS
        # 2. Amount cleaning / null removal (6 pts)
        if any(kw in code_lower for kw in ["dropna", "isna", "isnull", "notna", "notnull", "to_numeric", ".strip(", "replace('g'", 'replace("g"', "replace(' g'", 'replace(" g"']):
            score_steps += ROUND1_CODE_STEP_POINTS
        # 3. Non-positive amount filtering (6 pts)
        if re.search(r"(?:<=|>=|<|>|!=)\s*0\b", code_lower) or ("amount_clean" in code_lower and ">" in code_lower):
            score_steps += ROUND1_CODE_STEP_POINTS
        # 4. Mathematical balance reconciliation (6 pts)
        if any(kw in code_lower for kw in ["balance_before", "balance_after", "deposit", "withdrawal", "discrepancy", "variance", "expected"]):
            score_steps += ROUND1_CODE_STEP_POINTS
        # 5. Entity aggregation / tracing / export (6 pts)
        if any(kw in code_lower for kw in ["groupby", "morsmordre", "aethelgard", "to_csv"]):
            score_steps += ROUND1_CODE_STEP_POINTS
        code_points = min(ROUND1_CODE_MAX_POINTS, score_steps)

    details["code_forensics"] = {
        "has_pipeline_code": bool(len(effective_code) > 50 and not is_starter_template),
        "code_length": len(effective_code),
        "points": code_points,
        "max_points": ROUND1_CODE_MAX_POINTS,
    }
    base_score += code_points

    # Cleaned Dataset Evidence File Evaluation (25 pts max)
    # The raw uncleaned ledger has 1,067 transactions (~104.8 KB).
    # The true cleaned dataset has 952 rows (~84 KB - 98 KB).
    # Empty files (< 2 KB) or raw uncleaned files (>= 104.5 KB) get 0 points!
    file_points = 0.0
    has_evidence = False
    evidence_name = ""

    for f in (files or []):
        if not isinstance(f, dict):
            continue
        fname = (f.get("original_filename") or "").lower()
        size = int(f.get("size_bytes") or 0)
        # Check if file is a CSV evidence file
        if fname.endswith(".csv") or "clean" in fname or "ledger" in fname:
            candidate_name = f.get("original_filename", "")
            # Verify file is not empty and not the raw uncleaned dataset
            if size == 0 or size < 2000 or size >= 104500:
                if size > 0 and not has_evidence:
                    has_evidence = True
                    evidence_name = candidate_name
                candidate_points = 0.0
            elif 80000 <= size <= 100000:
                has_evidence = True
                candidate_points = ROUND1_EVIDENCE_MAX_POINTS
            elif 70000 <= size < 80000 or 100000 < size < 104500:
                has_evidence = True
                candidate_points = 12.5
            else:
                has_evidence = True
                candidate_points = 8.0

            if candidate_points > file_points or (candidate_points == file_points and not evidence_name):
                file_points = candidate_points
                evidence_name = candidate_name

    details["cleaned_evidence"] = {
        "attached": has_evidence,
        "filename": evidence_name,
        "points": file_points,
        "max_points": ROUND1_EVIDENCE_MAX_POINTS,
    }
    base_score += file_points

    # Time-based judging points (Speed bonus up to 10.00 pts inside the 100.00-pt scale)
    # Total score = Answers (35) + Code (30) + CSV (25) + Time (10) = 100.00 max.
    # CRITICAL: Speed bonus scales with accuracy! An empty or wrong submission (base_score == 0)
    # earns exactly 0.00 speed bonus, and total score can never exceed 100.00.
    if remaining_seconds is None and structured and "remaining_seconds" in structured:
        try:
            remaining_seconds = float(structured["remaining_seconds"])
        except (ValueError, TypeError):
            remaining_seconds = None

    speed_bonus = 0.0
    if base_score > 0 and remaining_seconds is not None:
        try:
            rem = float(remaining_seconds)
            alloc = float(allocated_seconds) if float(allocated_seconds) > 0 else 7200.0
            if rem > 0 and alloc > 0:
                time_ratio = min(1.0, max(0.0, rem / alloc))
                accuracy_ratio = min(1.0, max(0.0, base_score / ROUND1_BASE_MAX_POINTS))
                # Speed bonus is proportional to time remaining and accuracy
                speed_bonus = round(
                    min(ROUND1_TIME_MAX_POINTS, time_ratio * ROUND1_TIME_MAX_POINTS * accuracy_ratio),
                    2,
                )
        except (ValueError, TypeError):
            speed_bonus = 0.0

    final_base_score = round(min(ROUND1_BASE_MAX_POINTS, max(0.0, base_score)), 2)
    final_score = round(min(ROUND1_MAX_TOTAL_POINTS, max(0.0, final_base_score + speed_bonus)), 2)

    details["scoring_version"] = ROUND1_SCORING_VERSION
    details["base_score"] = final_base_score
    details["max_base_score"] = ROUND1_BASE_MAX_POINTS
    details["max_score"] = ROUND1_MAX_TOTAL_POINTS
    details["time_bonus"] = {
        "speed_bonus": speed_bonus,
        "max_bonus": ROUND1_TIME_MAX_POINTS,
        "remaining_seconds": remaining_seconds,
        "allocated_seconds": allocated_seconds,
        "summary": (
            f"+{speed_bonus:.2f} pts Speed Bonus ({int(float(remaining_seconds) // 60)}m remaining)"
            if speed_bonus > 0 and remaining_seconds is not None
            else "0.00 pts (time expired, untimed, or zero accuracy)"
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
