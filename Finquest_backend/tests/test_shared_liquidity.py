"""Shared Round 3 liquidity. Asset sales and borrower recoveries use one cash balance.

These tests are in-memory. They do not open Postgres or Supabase.
"""

from datetime import timedelta
from decimal import Decimal
from pathlib import Path
from uuid import UUID, uuid4

import pytest
from fastapi import HTTPException

from app.round3.asset_liquidation import LiquidationService
from app.round3.borrowers.money import GAME_DATE, money
from app.round3.borrowers.service import BorrowerService
from app.round3.shared_liquidity import SessionCashBook
from tests.asset_liquidation_memory import MemoryLiquidationDatabase, MemoryLiquidationStore
from tests.test_borrower_negotiation import world


ROOT = Path(__file__).resolve().parents[1]
BORROWER_REPOSITORY = ROOT / "app" / "repositories" / "borrower_negotiation.py"
TEAM = UUID("10000000-0000-4000-8000-00000000000a")
OTHER = UUID("10000000-0000-4000-8000-00000000000b")
USER = UUID("20000000-0000-4000-8000-00000000000a")
ROWAN = "rowan-thorne"
OPENING = money("1000")
COURIER_NET = money("65")
IMMEDIATE = money("7000")
FUTURE = money("24000")


def day(offset: int):
    return GAME_DATE + timedelta(days=offset)


def desk(team_id=TEAM):
    asset_db = MemoryLiquidationDatabase()
    asset_db.add_team(team_id, unrestricted=OPENING, reserve=money("0"), committed=money("0"))
    asset_db.add_team(OTHER, unrestricted=OPENING, reserve=money("0"), committed=money("0"))
    assets = LiquidationService(MemoryLiquidationStore(asset_db, team_id, USER))
    borrower_db, borrowers = world()
    borrower_db.cash_book = SessionCashBook(asset_db)
    return asset_db, assets, borrowers


def accept_rowan(borrowers: BorrowerService):
    borrowers.greet(ROWAN)
    borrowers.proceed(ROWAN)
    return borrowers.submit_offer(ROWAN, "31000", "7000", "12000", 2, day(24))


def sell_courier(assets: LiquidationService):
    return assets.sell("magical-courier-network", uuid4())


def credits(ledger, team_id):
    return [entry for entry in ledger if entry.get("team_id") == team_id and entry.get("direction") == "credit"]


def test_repository_credits_immediate_cash_and_keeps_future_instalments_as_a_memo():
    source = BORROWER_REPOSITORY.read_text(encoding="utf-8")
    update = source.split("update public.round3_financial_states", 1)[1].split("where session_id", 1)[0]
    assert "unrestricted_cash = unrestricted_cash + %s" in update
    assert "future" not in update
    assert "'borrower_recovery'" in source
    assert "'borrower_recovery_commitment'" in source
    assert "'memo'" in source
    assert "counts_as_collected_cash" in source
    assert "round3-liquidity:" in source


def test_asset_sale_then_recovery_matches_recovery_then_asset_sale():
    first_db, first_assets, first_borrowers = desk()
    sell_courier(first_assets)
    agreed = accept_rowan(first_borrowers)
    second_db, second_assets, second_borrowers = desk()
    accept_rowan(second_borrowers)
    sell_courier(second_assets)

    expected = OPENING + COURIER_NET + IMMEDIATE
    assert first_db.sessions[TEAM].unrestricted_cash == expected
    assert second_db.sessions[TEAM].unrestricted_cash == expected
    assert agreed["score"]["collected_cash"] == "7000.0000"
    assert agreed["score"]["committed_recovery"] == "31000.0000"
    assert agreed["shared_liquidity"]["unrestricted_cash"] == "8065.0000"
    assert sum(Decimal(payment["amount"]) for payment in agreed["scheduled_payments"]) == FUTURE
    assert expected == OPENING + COURIER_NET + IMMEDIATE
    assert expected != OPENING + COURIER_NET + IMMEDIATE + FUTURE


def test_duplicate_agreement_and_rejected_offer_do_not_credit_twice_or_at_all():
    database, _assets, borrowers = desk()
    refused = borrowers.greet(ROWAN) or None
    borrowers.proceed(ROWAN)
    refused = borrowers.submit_offer(ROWAN, "9000", "9000", "0", 0, None)
    assert refused["status"] == "rejected"
    assert refused["agreement"] is None
    assert database.sessions[TEAM].unrestricted_cash == OPENING
    assert credits(database.ledger, TEAM) == []

    database, _assets, borrowers = desk()
    accept_rowan(borrowers)
    stored = database.sessions[TEAM].unrestricted_cash
    session = borrowers.store.load(ROWAN)
    borrowers.store.save(session)
    assert database.sessions[TEAM].unrestricted_cash == stored == OPENING + IMMEDIATE
    recovery_credits = [entry for entry in credits(database.ledger, TEAM) if entry["entry_type"] == "borrower_recovery"]
    assert recovery_credits == [{
        "team_id": TEAM,
        "entry_type": "borrower_recovery",
        "resource_key": ROWAN,
        "amount": IMMEDIATE,
        "future_commitment": FUTURE,
        "direction": "credit",
    }]
    memos = [entry for entry in database.ledger if entry.get("direction") == "memo" and entry.get("team_id") == TEAM]
    assert memos[0]["amount"] == FUTURE
    assert database.sessions[TEAM].unrestricted_cash == OPENING + IMMEDIATE


def test_duplicate_asset_sale_and_other_teams_do_not_share_the_balance():
    database, assets, borrowers = desk()
    sale = sell_courier(assets)
    with pytest.raises(HTTPException, match="already been sold"):
        assets.sell("magical-courier-network", uuid4())
    accept_rowan(borrowers)
    assert sale["liquidity_credited"] is True
    assert database.sessions[TEAM].unrestricted_cash == OPENING + COURIER_NET + IMMEDIATE
    assert database.sessions[OTHER].unrestricted_cash == OPENING
    assert credits(database.ledger, OTHER) == []


def test_missing_crisis_session_rejects_the_agreement_before_it_is_stored():
    database, borrowers = world()
    database.cash_book = SessionCashBook(type("EmptyVault", (), {"sessions": {}, "ledger": []})())
    borrowers.greet(ROWAN)
    borrowers.proceed(ROWAN)
    with pytest.raises(HTTPException, match="has not been initialized"):
        borrowers.submit_offer(ROWAN, "31000", "7000", "12000", 2, day(24))
    assert (TEAM, ROWAN) not in database.sessions or database.sessions[(TEAM, ROWAN)].agreement is None
