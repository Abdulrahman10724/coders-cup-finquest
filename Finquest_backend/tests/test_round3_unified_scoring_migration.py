"""Migration contract tests for unified Round 3 scoring. No live database."""

from pathlib import Path

MIGRATION = (
    Path(__file__).resolve().parents[1]
    / "supabase"
    / "migrations"
    / "20261113000100_round3_unified_scoring.sql"
)
VERIFY = Path(__file__).resolve().parents[1] / "supabase" / "tests" / "verify-schema.sql"
PREVIOUS = (
    Path(__file__).resolve().parents[1]
    / "supabase"
    / "migrations"
    / "20261112000400_round3_borrower_scoring.sql"
)


def test_migration_is_forward_only_after_borrower_scoring():
    assert MIGRATION.name > PREVIOUS.name
    sql = MIGRATION.read_text(encoding="utf-8").lower()
    assert sql.strip().startswith("begin;")
    assert sql.strip().endswith("commit;")


def test_unified_scoring_tables_and_protections():
    sql = MIGRATION.read_text(encoding="utf-8").lower()
    for token in (
        "create table public.round3_scoring_config",
        "create table public.round3_team_scores",
        "create table public.competition_round_scores",
        "enable row level security",
        "is_placeholder",
        "round3_complete",
        "scoring_config_version",
        "asset_liquidation",
        "borrower_recovery",
        "private.reject_round3_score_participant_write",
        "unique (team_id, round_number)",
        "unique (team_id)",
    ):
        assert token in sql
    # Participants must not receive write grants.
    assert "grant insert on public.round3_team_scores to authenticated" not in sql
    assert "grant update on public.competition_round_scores to authenticated" not in sql


def test_verifier_lists_new_scoring_tables():
    sql = VERIFY.read_text(encoding="utf-8").lower()
    for token in ("round3_scoring_config", "round3_team_scores", "competition_round_scores"):
        assert token in sql


def test_provisional_config_seed_present():
    sql = MIGRATION.read_text(encoding="utf-8")
    assert "provisional-v1" in sql
    assert "Unapproved provisional defaults" in sql
