"""Read-only validation for the authored Round 2 dossier and question bank."""
from __future__ import annotations

from collections import Counter
from decimal import Decimal
import json
from pathlib import Path

from app.content.loader import load_content


ROOT = Path(__file__).resolve().parents[2]
CONTENT_ROOT = ROOT / "competition-content"


def validate() -> dict:
    scenario = next(
        item for item in load_content(CONTENT_ROOT)
        if item.key == "round-2-treasury-400-test" and item.version == 3
    )
    documents: list[dict] = []
    application_ids: dict[str, str] = {}
    monthly_checks: list[dict] = []
    for borrower in scenario.public["borrowers"]:
        context = borrower["context"]
        application_ids[context["borrowerId"]] = context["applicationRef"]
        documents.extend(context["documents"])
        monthly = next(item for item in context["documents"] if item["tab"] == "Monthly Records")
        expected_debt = Decimal(str(context["declaredPetition"]["existingDebt"]))
        debts = [Decimal(str(row["debtPayments"])) for row in monthly["monthlyRows"]]
        if any(value != expected_debt for value in debts):
            raise ValueError(f"{borrower['key']} monthly debt records do not reconcile")
        monthly_checks.append({
            "borrower_id": context["borrowerId"],
            "months": len(monthly["monthlyRows"]),
            "debt_service_reconciled": True,
        })

    questions = scenario.public.get("investigation_question_bank", [])
    document_ids = {item["id"] for item in documents}
    if len(documents) != 42 or len(document_ids) != 42:
        raise ValueError("Round 2 must contain 42 unique dossier documents")
    if len(questions) != 36:
        raise ValueError("Round 2 must contain 36 investigation questions")
    for question in questions:
        if not set(question["evidence_document_ids"]).issubset(document_ids):
            raise ValueError(f"{question['id']} references an unknown document")
    per_borrower = Counter(question["borrower_id"] for question in questions)
    if set(per_borrower.values()) != {6}:
        raise ValueError("Every borrower must have six investigation questions")

    return {
        "valid": True,
        "scenario_version": scenario.version,
        "borrowers": len(scenario.public["borrowers"]),
        "documents": len(documents),
        "investigation_questions": len(questions),
        "application_ids": application_ids,
        "monthly_checks": monthly_checks,
        "private_benchmark_count": len(scenario.private["organizer_benchmarks"]),
        "private_truth_count": len(scenario.private["organizer_truth"]),
    }


def main() -> int:
    print(json.dumps(validate(), indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
