from decimal import Decimal
from uuid import UUID

from fastapi.testclient import TestClient

from app.api.v1.finance import repository
from app.main import app


SCENARIO_ID = UUID("64000000-0000-4000-8000-000000000001")


def scenario(treasury: str, version: int):
    return {
        "id": SCENARIO_ID, "content_version_id": SCENARIO_ID,
        "content_key": "round-2-configurable-test", "content_version": version,
        "ruleset_version": f"test-v{version}",
        "round_id": UUID("20000000-0000-4000-8000-000000000002"),
        "challenge_id": UUID("62000000-0000-4000-8000-000000000002"),
        "currency_unit": "G", "treasury_amount": Decimal(treasury),
        "amount_policy": "integer", "allow_partial": True,
        "minimum_loan": Decimal("0"), "maximum_loan": None,
        "reserve_requirement": Decimal("0"), "interest_policy": {"rate": "0"},
        "required_submission_fields": ["allocations", "justification"],
        "borrowers": [{
            "id": UUID("65000000-0000-4000-8000-000000000001"),
            "key": "borrower-a", "name": "Borrower A (TEST)",
            "requested_amount": Decimal("100"), "minimum_loan": Decimal("0"),
            "maximum_loan": None, "dataset_id": None, "context": {},
        }],
    }


class FakeRepo:
    def __init__(self, payload): self.payload = payload
    def scenario(self): return self.payload


def test_finalize_422_names_the_invalid_request_fields():
    client = TestClient(app)
    app.dependency_overrides[repository] = lambda: None
    try:
        response = client.post(
            "/api/v1/round-2/finalize",
            json={"idempotency_key": "not-a-uuid", "expected_revision": 0},
        )
    finally:
        app.dependency_overrides.clear()
    assert response.status_code == 422
    body = response.json()["error"]
    assert body["code"] == "validation_error"
    assert "idempotency_key" in body["message"]
    assert "expected_revision" in body["message"]
    assert "request_id" in body


def test_unauthenticated_round2_api_is_rejected():
    response = TestClient(app).get("/api/v1/round-2/scenario")
    assert response.status_code == 401
    assert TestClient(app).get("/api/v1/round-2/bootstrap").status_code == 401
    assert TestClient(app).get("/api/v1/round-2/handoff").status_code == 401
    assert TestClient(app).get("/api/v1/round-2/results").status_code == 401


def test_api_response_changes_from_400_to_600_without_route_changes():
    client = TestClient(app)
    try:
        app.dependency_overrides[repository] = lambda: FakeRepo(scenario("400", 1))
        first = client.get("/api/v1/round-2/scenario")
        app.dependency_overrides[repository] = lambda: FakeRepo(scenario("600", 2))
        second = client.get("/api/v1/round-2/scenario")
    finally:
        app.dependency_overrides.clear()
    assert first.status_code == second.status_code == 200
    assert first.json()["treasury_amount"] == "400"
    assert second.json()["treasury_amount"] == "600"
    assert second.json()["content_version"] == 2
