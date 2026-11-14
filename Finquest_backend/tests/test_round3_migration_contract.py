from pathlib import Path

MIGRATION=Path(__file__).resolve().parents[1]/"supabase/migrations/20261026000300_phase6a_round3_crisis_engine.sql"
VERIFY=MIGRATION.parents[1]/"tests/verify-schema.sql"
PHASE6B=MIGRATION.with_name("20261026000400_phase6b_living_vault.sql")

def test_phase6_migration_contains_isolation_integrity_and_immutability_controls():
    sql=MIGRATION.read_text(encoding="utf-8").lower()
    for token in ("unique(team_id, scenario_id)","unique(team_id, idempotency_key)","enable row level security","private.belongs_to_team","before update or delete","source_round2_content_version_id","pending_asset_settlements","collateral_commitments"):
        assert token in sql
    assert "grant select on public.round3_crisis_scenarios" not in sql

def test_action_history_has_relational_ledger_links():
    sql=MIGRATION.read_text(encoding="utf-8").lower()
    assert "foreign key(receipt_id, session_id) references public.round3_action_receipts(id, session_id)" in sql
    assert "session_id uuid not null references public.round3_game_sessions(id)" in sql
    assert "foreign key(session_id, team_id) references public.round3_game_sessions(id, team_id)" in sql

def test_post_migration_verifier_covers_phase6_security():
    sql=VERIFY.read_text(encoding="utf-8").lower()
    for token in ("round3_crisis_scenarios","round3_game_sessions","round3_financial_states",
                  "round3_action_receipts","round3_financial_ledger_entries",
                  "round3_chapter_results","round3_scenario_immutable","round3_receipt_immutable","round3_ledger_immutable","round3_chapter_result_immutable"):
        assert token in sql

def test_phase6b_migration_extends_canonical_state_and_protects_results():
    sql=PHASE6B.read_text(encoding="utf-8").lower()
    for token in ("alter table public.round3_financial_states","vault_balances","pending_transfers",
                  "financing_facilities","known_threats","round3_chapter_results",
                  "enable row level security","private.belongs_to_team","round3_chapter_result_immutable"):
        assert token in sql
