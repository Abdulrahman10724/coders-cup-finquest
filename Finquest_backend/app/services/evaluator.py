from typing import Any


def compute_round1_evaluation(
    structured: dict[str, Any] | None,
    code: str | None,
    files: list[Any] | None,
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
    q5_ans = str(structured.get("q5_answer", "")).upper()
    q5_correct = "MORSMORDRE" in q5_ans
    details["q5"] = {
        "title": "Rogue Shell Entity",
        "user_answer": structured.get("q5_answer", ""),
        "correct": q5_correct,
        "points": 5.0 if q5_correct else 0.0,
    }
    if q5_correct:
        total_score += 5.0

    # Q6: Feeder vaults & Top feeder (5 vaults, VLT-711, 1600)
    q6_ans = str(structured.get("q6_answer", "")).upper()
    has_feeder = "711" in q6_ans or "1600" in q6_ans or "1,600" in q6_ans
    has_count = "5" in q6_ans or "VLT" in q6_ans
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
    q7_ans = str(structured.get("q7_answer", "")).upper()
    has_borrower = "AETHELGARD" in q7_ans
    has_tx = "1950" in q7_ans or "992" in q7_ans or "850" in q7_ans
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

    return total_score, details

