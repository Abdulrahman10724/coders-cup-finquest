"""Contract tests for Round 3 asset catalog migrations (file-level, no live writes)."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "supabase" / "migrations"
V2 = ROOT / "20261116000100_round3_asset_catalog_v2.sql"
PUBLIC_FINANCE = ROOT / "20261116000200_round3_asset_public_finance_columns.sql"


def test_v2_catalog_migration_replaces_ten_facility_keys():
    sql = V2.read_text(encoding="utf-8").lower()
    for key in (
        "dragon-reserve",
        "goblin-foundry",
        "black-lake-port",
        "grand-vault-wing",
        "floo-exchange-hall",
        "diagon-arcade",
        "enchanted-silver-mine",
        "hogsmeade-branch",
        "enchanted-ledger-archive",
        "magical-courier-network",
    ):
        assert key in sql
    assert "delete from public.round3_liquidation_assets" in sql or "on conflict" in sql


def test_public_finance_migration_is_additive():
    sql = PUBLIC_FINANCE.read_text(encoding="utf-8").lower()
    assert "begin;" in sql and "commit;" in sql
    assert "add column if not exists ownership_pct" in sql
    assert "add column if not exists buyer_offer" in sql
    assert "add column if not exists disposal_deduction" in sql
    assert "add column if not exists annual_facility_revenue" in sql
    assert "add column if not exists confidential_hint" in sql
    assert "drop table" not in sql
    assert "truncate" not in sql


def test_team_decision_tables_remain_team_scoped_in_prior_migrations():
    """Team investigations/sales must stay on team tables, not the shared catalog."""
    earlier = sorted(ROOT.glob("*round3*asset*.sql")) + sorted(ROOT.glob("*liquidation*.sql"))
    joined = "\n".join(path.read_text(encoding="utf-8").lower() for path in earlier)
    assert "round3_team_asset_states" in joined or "team_asset" in joined
    assert "unique" in joined
