from decimal import Decimal
from uuid import UUID

from fastapi.testclient import TestClient

from app.api.v1.treasury import repository
from app.main import app


SCENARIO = UUID("64000000-0000-4000-8000-000000000001")
VERSION = UUID("66000000-0000-4000-8000-000000000001")


class FakeRepository:
    def registry(self):
        return {"scenario_id": SCENARIO, "content_version_id": VERSION, "content_version": 1,
                "tools": [{"id": UUID("67000000-0000-4000-8000-000000000001"),
                           "key": "veritaserum", "title": "Veritaserum", "status": "available",
                           "interaction_type": "record_comparison", "description": "Compare",
                           "icon_key": "vial", "content_version": 1,
                           "capabilities": ["compare"], "available_actions": ["open"]}]}

    def compare_strategies(self, ids):
        return {"strategies": [], "differences": [], "future_outcomes_included": False}


def test_unauthenticated_treasury_api_is_rejected():
    assert TestClient(app).get("/api/v1/treasury/tools").status_code == 401


def test_registry_contract_and_static_compare_route_are_reachable():
    client = TestClient(app)
    app.dependency_overrides[repository] = lambda: FakeRepository()
    try:
        registry = client.get("/api/v1/treasury/tools")
        compared = client.post("/api/v1/treasury/strategies/compare", json={
            "strategy_ids": ["70000000-0000-4000-8000-000000000001", "70000000-0000-4000-8000-000000000002"]
        })
    finally:
        app.dependency_overrides.clear()
    assert registry.status_code == 200
    assert registry.json()["tools"][0]["interaction_type"] == "record_comparison"
    assert compared.status_code == 200
    assert compared.json()["future_outcomes_included"] is False
