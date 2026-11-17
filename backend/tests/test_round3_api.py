from uuid import UUID
from fastapi import HTTPException
from fastapi.testclient import TestClient
from app.api.v1.round3 import repository
from app.main import app

SCENARIO=UUID("64000000-0000-4000-8000-000000000003")
SESSION=UUID("81000000-0000-4000-8000-000000000001")
CONTRACT=UUID("81000000-0000-4000-8000-000000000002")
VERSION=UUID("66000000-0000-4000-8000-000000000001")

def response():
    return {"session_id":SESSION,"scenario_id":SCENARIO,"state_revision":1,"current_chapter_key":"withdrawal-run","current_turn":1,"turn_status":"open","source_contract_id":CONTRACT,"source_round2_content_version_id":VERSION,"source_round2_ruleset_version":"r2-v1","round3_ruleset_version":"r3-v1","state":{"unrestricted_cash":"300.00","restricted_cash":"100.00"},"available_liquidity":"340.00","public_scenario":{"ruleset_version":"r3-v1","current_chapter":{"key":"withdrawal-run"},"released_events":[]}}

class FakeRepo:
    def released_scenario(self): return {"id":str(SCENARIO),"current_chapter":{"key":"withdrawal-run"},"released_events":[]}
    def initialize(self,_): return response()
    def state(self,_): return response()
    def preview(self,payload): return {"state":response(),"ledger_preview":[],"received":payload.expected_revision}
    def commit(self,payload): return {"receipt_id":UUID("82000000-0000-4000-8000-000000000001"),"state":response(),"idempotent_replay":False}
    def history(self,_): return []
    def station(self,scenario_id,station_id): return {"scenario_id":scenario_id,"content_version":1,"chapter_id":"bells-of-gringotts","turn_id":1,"state_revision":1,"station_id":station_id,"objects":{},"available_actions":[],"constraints":[],"objectives":[],"known_events":[],"warnings":[],"financial_summary":{}}
    def advance_turn(self,payload): return {"receipt_id":UUID("82000000-0000-4000-8000-000000000001"),"state":response(),"idempotent_replay":False}
    def close_chapter(self,payload): return self.advance_turn(payload)

def test_round3_routes_require_authentication():
    client=TestClient(app)
    for method,path in (("get","/api/v1/round-3/scenario"),("post",f"/api/v1/round-3/sessions/{SCENARIO}/initialize"),("get",f"/api/v1/round-3/sessions/{SCENARIO}/state"),("get",f"/api/v1/round-3/sessions/{SCENARIO}/history")):
        assert getattr(client,method)(path).status_code == 401

def test_api_returns_decimal_strings_and_only_current_chapter():
    client=TestClient(app); app.dependency_overrides[repository]=lambda:FakeRepo()
    try:
        scenario=client.get("/api/v1/round-3/scenario")
        state=client.get(f"/api/v1/round-3/sessions/{SCENARIO}/state")
    finally: app.dependency_overrides.clear()
    assert scenario.status_code == state.status_code == 200
    assert "chapters" not in scenario.json()
    assert state.json()["available_liquidity"] == "340.00"
    assert state.json()["public_scenario"]["current_chapter"]["key"] == "withdrawal-run"

def test_action_payload_is_bounded_and_strict():
    client=TestClient(app); app.dependency_overrides[repository]=lambda:FakeRepo()
    try:
        invalid=client.post("/api/v1/round-3/actions/preview",json={"scenario_id":str(SCENARIO),"expected_revision":1,"actions":[{"kind":"sell_asset"}]})
        arbitrary=client.post("/api/v1/round-3/actions/preview",json={"scenario_id":str(SCENARIO),"expected_revision":1,"actions":[{"kind":"pay_withdrawal","amount":"1","formula":"cash = 999"}]})
    finally: app.dependency_overrides.clear()
    assert invalid.status_code == arbitrary.status_code == 422

def test_phase6b_station_and_transition_contracts_are_reachable():
    client=TestClient(app); app.dependency_overrides[repository]=lambda:FakeRepo()
    body={"scenario_id":str(SCENARIO),"expected_revision":1,"idempotency_key":"83000000-0000-4000-8000-000000000001"}
    try:
        station=client.get(f"/api/v1/round-3/sessions/{SCENARIO}/stations/gold-flow")
        turn=client.post("/api/v1/round-3/turns/advance",json=body)
        chapter=client.post("/api/v1/round-3/chapters/close",json=body)
    finally: app.dependency_overrides.clear()
    assert station.status_code==turn.status_code==chapter.status_code==200
    assert station.json()["station_id"]=="gold-flow"
