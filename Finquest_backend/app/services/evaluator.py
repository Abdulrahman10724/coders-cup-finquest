from typing import Any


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
) -> tuple[float, dict[str, Any]]:
    """Compute authoritative Round 2 competition points (0.00 - 100.00 base + speed bonus, unitless points)."""
    portfolio = portfolio_evaluation or {}
    compliance = compliance_evaluation or {}

    def _num(value: Any, default: float = 0.0) -> float:
        if value is None or value == "":
            return default
        try:
            return float(value)
        except (TypeError, ValueError):
            return default

    treasury = max(1.0, _num(treasury_amount, _num(portfolio.get("treasury_amount"), 400.0)))
    allocated = _num(portfolio.get("total_allocated"), _num(total_allocated, 0.0))
    remaining = _num(portfolio.get("remaining_treasury"), _num(remaining_treasury, max(0.0, treasury - allocated)))
    net_profit = _num(portfolio.get("total_expected_net_profit"), 0.0)
    total_ecl = _num(portfolio.get("total_ecl"), 0.0)

    if compliance:
        violations = int(_num(compliance.get("prohibited_financing_violations"), 0))
        borrower_checks = compliance.get("borrowers") or []
        correct_count = sum(1 for item in borrower_checks if isinstance(item, dict) and item.get("assessment_correct"))
        total_checks = max(1, len(borrower_checks)) if borrower_checks else 6
        violation_free_pts = max(0.0, 22.0 - (violations * 22.0))
        classification_pts = round((correct_count / total_checks) * 18.0, 2)
        compliance_points = min(40.0, violation_free_pts + classification_pts)
    else:
        compliance_points = 30.0 if allocated > 0 else 15.0

    if portfolio:
        target_profit = max(15.0, treasury * 0.12)
        profit_ratio = max(0.0, min(1.25, net_profit / target_profit))
        ecl_ratio = max(0.0, min(1.0, total_ecl / max(1.0, allocated or treasury)))
        raw_return = (profit_ratio * 34.0) + max(0.0, (1.0 - ecl_ratio * 2.0) * 6.0)
        return_points = round(max(0.0, min(40.0, raw_return)), 2)
    else:
        utilization = max(0.0, min(1.0, allocated / treasury))
        return_points = round(utilization * 28.0, 2)

    utilization = allocated / treasury if treasury > 0 else 0.0
    reserve_ratio = remaining / treasury if treasury > 0 else 0.0
    if allocated < 0 or remaining < 0:
        discipline_points = 0.0
    elif 0.35 <= utilization <= 0.92 and reserve_ratio >= 0.08:
        discipline_points = 20.0
    elif utilization > 0:
        discipline_points = round(max(8.0, 20.0 - abs(utilization - 0.65) * 20.0), 2)
    else:
        discipline_points = 8.0

    base_total = round(min(100.0, max(0.0, compliance_points + return_points + discipline_points)), 2)

    speed_bonus = 0.0
    if remaining_seconds is not None:
        try:
            rem = float(remaining_seconds)
            alloc = float(allocated_seconds) if float(allocated_seconds) > 0 else 7200.0
            if rem > 0 and alloc > 0:
                speed_bonus = round(min(20.0, max(0.0, (rem / alloc) * 20.0)), 2)
        except (ValueError, TypeError):
            speed_bonus = 0.0

    final_total = round(base_total + speed_bonus, 2)

    return final_total, {
        "compliance_points": round(compliance_points, 2),
        "return_points": round(return_points, 2),
        "discipline_points": round(discipline_points, 2),
        "base_score": base_total,
        "speed_bonus": speed_bonus,
        "total_with_time_bonus": final_total,
        "expected_net_profit": round(net_profit, 2),
        "total_ecl": round(total_ecl, 2),
        "treasury_utilization": round(utilization * 100.0, 2),
    }
