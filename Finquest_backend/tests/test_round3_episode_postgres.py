"""Round 3 episodes against a real, isolated PostgreSQL database.

Runs only when FINQUEST_TEST_DATABASE_URL points at a disposable database that has the
repository migrations applied (never a Supabase project). It seeds one team, a finalized
Round 2 contract with organizer truth, and a Round 3 treasury session, then exercises
open -> questions -> B1 -> B2 -> settlement, the bank credit, replay, reload, team isolation,
and two concurrent settlements of the same episode.
"""

from __future__ import annotations

import os
import threading
from decimal import Decimal
from uuid import uuid4

import pytest

psycopg = pytest.importorskip("psycopg")
from psycopg.rows import dict_row  # noqa: E402
from psycopg.types.json import Jsonb  # noqa: E402

from app.core.security import AuthenticatedUser  # noqa: E402
from app.round3.episodes.repository import PostgresEpisodeStore  # noqa: E402
from app.round3.episodes.scoring import SCORE_VERSION  # noqa: E402
from app.round3.episodes.service import EpisodeService  # noqa: E402

DSN = os.environ.get("FINQUEST_TEST_DATABASE_URL", "")
pytestmark = pytest.mark.skipif(
    not DSN or "supabase" in DSN, reason="Set FINQUEST_TEST_DATABASE_URL to a disposable local database."
)

LINES = [  # key, decision, principal, rate
    ("elara", "APPROVED", "55", "8"),
    ("rowan", "APPROVED", "64", "10"),
    ("mira", "APPROVED", "59", "10"),
    ("cassian", "APPROVED", "0", None),
    ("dorian", "REJECTED", "0", None),
]
TRUTH = {  # mira deliberately missing: must resolve to "unknown", never "clear"
    "elara": {"prohibitedRouteExists": False},
    "rowan": {"prohibitedRouteExists": True},
    "cassian": {"prohibitedRouteExists": False},
    "dorian": {"prohibitedRouteExists": False},
}


def _connect():
    return psycopg.connect(DSN, row_factory=dict_row)


def _seed(opening_cash: str = "100") -> AuthenticatedUser:
    user = AuthenticatedUser(id=uuid4(), email=None)
    team, cv, scenario, contract, session, baseline = (uuid4() for _ in range(6))
    with _connect() as conn:
        conn.execute("set session_replication_role = replica")  # seed only: skip unrelated FK chains
        conn.execute("insert into auth.users(id) values (%s)", (user.id,))
        conn.execute("insert into public.profiles(user_id, display_name) values (%s, 'Test')", (user.id,))
        conn.execute("insert into public.teams(id, name, status) values (%s, %s, 'active')", (team, f"T-{team}"))
        conn.execute("insert into public.team_members(team_id, user_id) values (%s, %s)", (team, user.id))
        conn.execute(
            "insert into private.competition_content_private(content_version_id, private_payload) values (%s, %s)",
            (cv, Jsonb({"organizer_truth": TRUTH})),
        )
        conn.execute(
            """insert into public.loan_contracts(id, team_id, scenario_id, content_version_id, draft_revision,
                 idempotency_key, currency_unit, treasury_amount, total_allocated, remaining_treasury,
                 treasury_utilization, justification, evidence_references)
               values (%s,%s,%s,%s,1,%s,'G',400,178,222,0.445,'',%s)""",
            (contract, team, scenario, cv, uuid4(), Jsonb([])),
        )
        for order, (key, decision, principal, rate) in enumerate(LINES):
            borrower = uuid4()
            conn.execute(
                """insert into public.financial_borrowers(id, scenario_id, borrower_key, display_name,
                     requested_amount, sort_order) values (%s,%s,%s,%s,100,%s)""",
                (borrower, scenario, key, key.title(), order),
            )
            conn.execute(
                """insert into public.loan_contract_lines(contract_id, borrower_id, scenario_id, requested_amount,
                     approved_amount, shortfall, decision, annual_interest_rate, duration_months)
                   values (%s,%s,%s,100,%s,0,%s,%s,%s)""",
                (contract, borrower, scenario, Decimal(principal), decision,
                 None if rate is None else Decimal(rate), None if rate is None else 6),
            )
        conn.execute(
            """insert into public.round3_game_sessions(id, team_id, baseline_id, scenario_id, source_contract_id,
                 source_round2_scenario_id, source_round2_content_version_id, source_round2_ruleset_version,
                 round3_ruleset_version, current_chapter_key)
               values (%s,%s,%s,%s,%s,%s,%s,'r2','r3','bells')""",
            (session, team, baseline, uuid4(), contract, scenario, cv),
        )
        conn.execute(
            """insert into public.round3_financial_states(session_id, original_round2_treasury, unrestricted_cash,
                 unallocated_round2_reserve, restricted_cash, minimum_required_reserves, outstanding_withdrawals,
                 loan_exposure, borrower_exposures, assets, liabilities)
               values (%s,400,%s,0,0,0,0,0,'{}','[]','[]')""",
            (session, Decimal(opening_cash)),
        )
        conn.commit()
    return user


def _request(user: AuthenticatedUser, action):
    """One request-scoped transaction, exactly like get_database()."""
    with _connect() as conn:
        try:
            result = action(EpisodeService(PostgresEpisodeStore(conn, user)))
            conn.commit()
            return result
        except Exception:
            conn.rollback()
            raise


def _ledger(user):
    with _connect() as conn:
        team = conn.execute("select team_id from public.team_members where user_id=%s", (user.id,)).fetchone()["team_id"]
        cash = conn.execute(
            """select st.unrestricted_cash from public.round3_game_sessions gs
               join public.round3_financial_states st on st.session_id = gs.id where gs.team_id = %s""",
            (team,),
        ).fetchone()["unrestricted_cash"]
        entries = conn.execute(
            """select resource_key, amount from public.round3_financial_ledger_entries le
               join public.round3_game_sessions gs on gs.id = le.session_id where gs.team_id = %s""",
            (team,),
        ).fetchall()
        return Decimal(cash), entries


def test_only_funded_borrowers_and_route_status_from_organizer_truth():
    user = _seed()
    cards = _request(user, lambda s: s.eligible())
    assert [c["borrower_id"] for c in cards["borrowers"]] == ["elara-vance", "rowan-thorne", "mira-selwyn"]
    assert cards["borrowers"][0]["outstanding"] == "55.1808"
    stores = {}

    def statuses(svc):
        return {c.borrower_id: c.route_status for c in svc.store.funded_contracts()}

    stores = _request(user, statuses)
    assert stores == {"elara-vance": "clear", "rowan-thorne": "restricted", "mira-selwyn": "unknown"}
    rowan = _request(user, lambda s: s.open("rowan-thorne"))
    assert "Aethelgard" in " ".join(rowan["opening_letter"])
    mira = _request(user, lambda s: s.open("mira-selwyn"))
    assert "route" not in str(mira) and "Aethelgard" not in str(mira)
    with pytest.raises(Exception):
        _request(user, lambda s: s.open("dorian-blackwood"))


def test_full_negotiation_credits_once_and_survives_reload():
    user = _seed("100")
    _request(user, lambda s: s.open("elara-vance"))
    _request(user, lambda s: s.ask("elara-vance", "q1"))
    offered = _request(user, lambda s: s.choose("elara-vance", "b1_empathetic"))
    assert "b2a_insight" in [o["id"] for o in offered["options"]]
    settled = _request(user, lambda s: s.choose("elara-vance", "b2a_insight"))
    recovered = Decimal(settled["settlement"]["recovered_amount"])
    cash, entries = _ledger(user)
    assert cash == Decimal("100") + recovered
    assert len(entries) == 1 and Decimal(entries[0]["amount"]) == recovered
    replay = _request(user, lambda s: s.choose("elara-vance", "b2a_insight"))
    reloaded = _request(user, lambda s: s.open("elara-vance"))
    assert replay["settlement"] == settled["settlement"] == reloaded["settlement"]
    assert _ledger(user) == (cash, entries)
    with _connect() as conn:
        row = conn.execute(
            "select compatibility_score, calculation, capacity_version, episode_script_version, current_state "
            "from public.round3_episode_runs where borrower_id='elara-vance' and team_id=(select team_id from "
            "public.team_members where user_id=%s)", (user.id,),
        ).fetchone()
    assert row["current_state"] == "SETTLED"
    assert row["calculation"]["score_version"] == SCORE_VERSION
    assert row["capacity_version"] == "ranges-only-v2"
    assert Decimal(row["compatibility_score"]) > 0


def test_other_team_cannot_see_or_settle_this_teams_episode():
    owner = _seed()
    other = _seed()
    _request(owner, lambda s: s.open("elara-vance"))
    other_view = _request(other, lambda s: s.open("elara-vance"))
    assert other_view["history"][-1]["kind"] == "borrower" and len(other_view["history"]) == 1
    _request(owner, lambda s: s.ask("elara-vance", "q3"))
    assert _request(other, lambda s: s.open("elara-vance"))["questions_asked"] == 0


def test_two_concurrent_settlements_credit_exactly_once():
    user = _seed("0")
    _request(user, lambda s: s.open("mira-selwyn"))
    _request(user, lambda s: s.ask("mira-selwyn", "q4"))
    _request(user, lambda s: s.choose("mira-selwyn", "b1_clarity"))
    barrier = threading.Barrier(2)
    results, errors = [], []

    def settle():
        try:
            barrier.wait()
            results.append(_request(user, lambda s: s.choose("mira-selwyn", "b2b_insight")))
        except Exception as exc:  # pragma: no cover - reported below
            errors.append(exc)

    threads = [threading.Thread(target=settle) for _ in range(2)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(30)
    assert not errors, errors
    assert len(results) == 2
    assert results[0]["settlement"] == results[1]["settlement"]
    cash, entries = _ledger(user)
    assert len(entries) == 1
    assert cash == Decimal(results[0]["settlement"]["recovered_amount"])


def test_missing_treasury_session_refuses_settlement_without_writing():
    user = _seed()
    with _connect() as conn:
        conn.execute("set session_replication_role = replica")
        conn.execute(
            "delete from public.round3_financial_states where session_id in (select id from public.round3_game_sessions "
            "where team_id=(select team_id from public.team_members where user_id=%s))", (user.id,),
        )
        conn.commit()
    _request(user, lambda s: s.open("elara-vance"))
    _request(user, lambda s: s.choose("elara-vance", "b1_clarity"))
    with pytest.raises(Exception) as refused:
        _request(user, lambda s: s.choose("elara-vance", "b2b_exact"))
    assert getattr(refused.value, "status_code", None) == 409
    view = _request(user, lambda s: s.open("elara-vance"))
    assert view["current_state"] == "AWAITING_B2_CHOICE" and view["settlement"] is None


def test_http_routes_end_to_end_with_round2_sync():
    """Real FastAPI routes (including the Round 2 sync each request runs); auth and the
    round-access gate are overridden, the database is the isolated test database."""
    from fastapi.testclient import TestClient

    from app.api.v1 import round3_episodes as routes
    from app.core.database import get_database
    from app.core.security import get_current_user
    from app.main import create_app

    user = _seed("10")

    def database():
        with _connect() as conn:
            try:
                yield conn
                conn.commit()
            except Exception:
                conn.rollback()
                raise

    app = create_app()
    app.dependency_overrides[get_database] = database
    app.dependency_overrides[get_current_user] = lambda: user
    app.dependency_overrides[routes.round_three_access] = lambda: None
    client = TestClient(app)
    base = "/api/v1/round-3/episodes"
    listed = client.get(base)
    assert listed.status_code == 200, listed.text
    assert [c["borrower_id"] for c in listed.json()["borrowers"]] == ["elara-vance", "rowan-thorne", "mira-selwyn"]
    assert client.post(f"{base}/dorian-blackwood").status_code == 404
    assert client.post(f"{base}/cassian-vane").status_code == 404
    opened = client.post(f"{base}/mira-selwyn").json()
    assert opened["questions_remaining"] == 5 and "trust" not in opened
    assert client.post(f"{base}/mira-selwyn/questions", json={"question_id": "q2"}).status_code == 200
    duplicate = client.post(f"{base}/mira-selwyn/questions", json={"question_id": "q2"})
    assert duplicate.status_code == 409
    # Clients cannot inject engine state: unknown fields are ignored, trust is server-side.
    forged = client.post(f"{base}/mira-selwyn/choices", json={"option_id": "b1_firm", "trust": 99, "ending": "good"})
    assert forged.status_code == 200
    assert "b2c_insight" in [o["id"] for o in forged.json()["options"]]
    locked = client.post(f"{base}/mira-selwyn/choices", json={"option_id": "b2a_insight"})
    assert locked.status_code == 422
    done = client.post(f"{base}/mira-selwyn/choices", json={"option_id": "b2c_insight"}).json()
    assert done["current_state"] == "SETTLED"
    cash, entries = _ledger(user)
    assert cash == Decimal("10") + Decimal(done["settlement"]["recovered_amount"]) and len(entries) == 1
    assert client.post(f"{base}/mira-selwyn/questions", json={"question_id": "q1"}).status_code == 409
    with _connect() as conn:
        assigned = conn.execute(
            "select borrower_id from public.round3_borrower_assignments where team_id=(select team_id from "
            "public.team_members where user_id=%s) order by 1", (user.id,),
        ).fetchall()
    assert [row["borrower_id"] for row in assigned] == ["elara-vance", "mira-selwyn", "rowan-thorne"]


def test_funded_restricted_borrower_defaults_with_zero_and_no_ledger_line():
    user = _seed("100")
    opened = _request(user, lambda s: s.open("rowan-thorne"))
    assert opened["questions"] == [] and opened["can_ask"] is False
    assert [o["id"] for o in opened["options"]] == ["acknowledge_default"]
    with pytest.raises(Exception) as refused:
        _request(user, lambda s: s.ask("rowan-thorne", "q1"))
    assert getattr(refused.value, "status_code", None) == 409
    settled = _request(user, lambda s: s.choose("rowan-thorne", "acknowledge_default"))
    assert settled["settlement"]["recovered_amount"] == "0.0000"
    assert settled["settlement"]["remaining_outstanding"] == opened["outstanding"]
    replay = _request(user, lambda s: s.choose("rowan-thorne", "acknowledge_default"))
    assert replay["settlement"] == settled["settlement"]
    cash, entries = _ledger(user)
    assert cash == Decimal("100") and entries == []
    with _connect() as conn:
        row = conn.execute(
            "select current_state, compatibility_score, cash_credited, calculation from public.round3_episode_runs "
            "where borrower_id='rowan-thorne' and team_id=(select team_id from public.team_members where user_id=%s)",
            (user.id,),
        ).fetchone()
    assert row["current_state"] == "SETTLED" and Decimal(row["compatibility_score"]) == 0
    assert row["calculation"]["default_reason"] == "restricted_route"
