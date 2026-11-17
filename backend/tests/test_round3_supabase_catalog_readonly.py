"""Read-only live Supabase checks for Round 3 catalog. Skips when DATABASE_URL is unset."""
from __future__ import annotations

import pytest

from app.core.config import Settings


@pytest.fixture(scope="module")
def live_conn():
    settings = Settings()
    if not settings.database_url:
        pytest.skip("DATABASE_URL not configured — skipping live Supabase catalog check")
    try:
        import psycopg
        from scripts.migrate import connection_options

        conn = psycopg.connect(**connection_options(settings))
        conn.execute("set transaction read only")
    except Exception as exc:  # noqa: BLE001 — surface skip reason without failing CI
        pytest.skip(f"Live Supabase unavailable: {exc}")
    yield conn
    conn.close()


def test_remote_catalog_has_ten_v2_assets_with_public_finance(live_conn):
    with live_conn.cursor() as cur:
        cur.execute(
            """
            select asset_key, ownership_pct, buyer_offer, disposal_deduction, net_selling_price
            from public.round3_liquidation_assets
            where scenario_key = 'round-3-crisis-test' and active = true
            order by sort_order, asset_key
            """
        )
        rows = cur.fetchall()
    assert len(rows) == 10
    keys = [r[0] for r in rows]
    assert keys[0] == "dragon-reserve"
    assert keys[-1] == "magical-courier-network"
    # Net = buyer_offer * ownership_pct - disposal_deduction (DB stored net must match).
    for asset_key, ownership, buyer, disposal, net in rows:
        expected = (buyer * ownership) - disposal
        assert abs(expected - net) < 0.0001, asset_key


def test_remote_migrations_include_round3_catalog_versions(live_conn):
    with live_conn.cursor() as cur:
        cur.execute(
            "select version from private.finquest_schema_migrations order by version"
        )
        versions = {r[0] for r in cur.fetchall()}
    assert "20261116000100" in versions
    assert "20261116000200" in versions


def test_team_asset_state_unique_constraint_exists(live_conn):
    with live_conn.cursor() as cur:
        cur.execute(
            """
            select c.conname
            from pg_constraint c
            join pg_class t on t.oid = c.conrelid
            join pg_namespace n on n.oid = t.relnamespace
            where n.nspname = 'public'
              and t.relname in ('round3_team_asset_states', 'round3_asset_sales')
              and c.contype = 'u'
            """
        )
        names = {r[0] for r in cur.fetchall()}
    assert names, "Expected unique constraints on team asset decision tables"
