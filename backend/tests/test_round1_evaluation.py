from app.services.evaluator import compute_round1_evaluation

def test_empty_submission_scores_zero():
    # Empty submission submitted instantly must score exactly 0.00
    score, details = compute_round1_evaluation({}, None, [], remaining_seconds=7199)
    assert score == 0.0
    assert details["base_score"] == 0.0
    assert details["time_bonus"]["speed_bonus"] == 0.0
    assert details["code_forensics"]["points"] == 0.0
    assert details["cleaned_evidence"]["points"] == 0.0


def test_starter_code_and_raw_dataset_scores_zero():
    starter_code = """# Gringotts Forensic Python Workbench
# Master dataset is mounted as: gringotts_ledger_r1.csv
import pandas as pd

df = pd.read_csv('gringotts_ledger_r1.csv')
print(f"Loaded {len(df)} transactions from gringotts_ledger_r1.csv")

df.to_csv('cleaned_ledger.csv', index=False)
print("Cleaned ledger exported successfully as 'cleaned_ledger.csv'.")
"""
    raw_file = [{"original_filename": "cleaned_ledger.csv", "size_bytes": 104848}]
    score, details = compute_round1_evaluation({}, starter_code, raw_file, remaining_seconds=7150)
    assert score == 0.0
    assert details["base_score"] == 0.0
    assert details["time_bonus"]["speed_bonus"] == 0.0
    assert details["code_forensics"]["points"] == 0.0
    assert details["cleaned_evidence"]["points"] == 0.0


def test_wrong_answers_score_zero():
    wrong_answers = {
        "q1_answer": "999",
        "q2_answer": "wrong",
        "q3_answer": "0",
        "q4_answer": "1234",
        "q5_answer": "Random Corp",
        "q6_answer": "99",
        "q7_answer": "Nobody",
    }
    score, details = compute_round1_evaluation(wrong_answers, "print('no cleaning')", [], remaining_seconds=7100)
    assert score == 0.0
    assert details["base_score"] == 0.0
    assert details["time_bonus"]["speed_bonus"] == 0.0


def test_perfect_submission_with_time_bonus():
    correct_answers = {
        "q1_answer": "45",
        "q2_answer": "30",
        "q3_answer": "22",
        "q4_answer": "4,500",
        "q5_answer": "MORSMORDRE HOLDINGS",
        "q5_answer_part2": "3100",
        "q6_answer": "5",
        "q6_answer_part2": "VLT-711",
        "q7_answer": "AETHELGARD ARCANE RESEARCH",
        "q7_answer_part2": "TX-1950",
    }
    good_code = """
import pandas as pd
df = pd.read_csv('gringotts_ledger_r1.csv')
df = df.drop_duplicates(subset=['tx_code'], keep='first')
df['amount_clean'] = df['amount_galleons'].str.replace('G', '').dropna()
df = df[df['amount_clean'] > 0]
df['expected'] = df['balance_before'] + df['amount_clean']
df = df[(df['expected'] - df['balance_after']).abs() <= 0.01]
mors = df.groupby('morsmordre')['amount_clean'].sum()
df.to_csv('cleaned_ledger.csv')
"""
    clean_files = [{"original_filename": "cleaned_ledger.csv", "size_bytes": 84109}]
    # 50% time remaining -> +5.00 time bonus inside the 100-pt scale (35+30+25+10)
    score, details = compute_round1_evaluation(correct_answers, good_code, clean_files, remaining_seconds=3600)
    assert details["base_score"] == 90.0
    assert details["code_forensics"]["points"] == 30.0
    assert details["cleaned_evidence"]["points"] == 25.0
    assert details["time_bonus"]["speed_bonus"] == 5.0
    assert score == 95.0


def test_perfect_instant_submission_never_exceeds_100():
    correct_answers = {
        "q1_answer": "45",
        "q2_answer": "30",
        "q3_answer": "22",
        "q4_answer": "4,500",
        "q5_answer": "MORSMORDRE HOLDINGS",
        "q5_answer_part2": "3100",
        "q6_answer": "5",
        "q6_answer_part2": "VLT-711",
        "q7_answer": "AETHELGARD ARCANE RESEARCH",
        "q7_answer_part2": "TX-1950",
    }
    good_code = """
import pandas as pd
df = pd.read_csv('gringotts_ledger_r1.csv')
df = df.drop_duplicates(subset=['tx_code'], keep='first')
df['amount_clean'] = df['amount_galleons'].str.replace('G', '').dropna()
df = df[df['amount_clean'] > 0]
df['expected'] = df['balance_before'] + df['amount_clean']
df = df[(df['expected'] - df['balance_after']).abs() <= 0.01]
mors = df.groupby('morsmordre')['amount_clean'].sum()
df.to_csv('cleaned_ledger.csv')
"""
    clean_files = [{"original_filename": "cleaned_ledger.csv", "size_bytes": 92000}]
    score, details = compute_round1_evaluation(correct_answers, good_code, clean_files, remaining_seconds=9000, allocated_seconds=7200)
    assert details["base_score"] == 90.0
    assert details["time_bonus"]["speed_bonus"] == 10.0
    assert score == 100.0


def test_partial_answers_with_full_code_and_csv_scores_under_100():
    answers = {
        "q1_answer": "45",
        "q2_answer": "30",
        "q3_answer": "22",
        "q4_answer": "4500",
        "q5_answer": "MORSMORDRE HOLDINGS",
        "q5_answer_part2": "3100",
        "q6_answer": "5",
        "q6_answer_part2": "SA",
        "q7_answer": "AETHELGARD ARCANE RESEARCH",
        "q7_answer_part2": "TX-1950",
    }
    good_code = """
import pandas as pd
df = pd.read_csv('gringotts_ledger_r1.csv')
df = df.drop_duplicates(subset=['tx_code'])
df['amt'] = pd.to_numeric(df['amount_galleons'].str.strip('G'), errors='coerce')
df = df[df['amt'].notna() & (df['amt'] > 0)]
df['expected'] = df['balance_before'] + df['amt']
df.groupby('counterparty_entity')['amt'].sum()
df.to_csv('cleaned_ledger.csv', index=False)
"""
    files = [{"original_filename": "cleaned_ledger.csv", "size_bytes": 98117}]
    score, details = compute_round1_evaluation(answers, good_code, files, remaining_seconds=4739, allocated_seconds=7200)
    assert details["base_score"] == 87.5
    assert details["time_bonus"]["speed_bonus"] == 6.4
    assert score == 93.9
    assert score <= 100.0


def test_multiple_csv_files_selects_best_valid_cleaned_evidence():
    files = [
        {"original_filename": "notes.csv", "size_bytes": 2500},
        {"original_filename": "cleaned_ledger.csv", "size_bytes": 92000},
    ]
    score, details = compute_round1_evaluation({}, None, files, remaining_seconds=0)
    assert details["cleaned_evidence"]["points"] == 25.0
    assert details["cleaned_evidence"]["filename"] == "cleaned_ledger.csv"
    assert score == 25.0


def test_workbench_run_does_not_hold_database_connection(monkeypatch):
    """The round-order check uses a short connection that is released before code runs."""
    from uuid import uuid4
    from fastapi.testclient import TestClient
    from app.api.v1 import executions
    from app.core.config import Settings
    from app.core.database import get_database
    from app.core.security import AuthenticatedUser, get_current_user
    from app.main import create_app

    class Row:
        def __init__(self, row): self.row = row
        def fetchone(self): return self.row

    class RoundOneConnection:
        def execute(self, sql, params=()):
            if "team_members" in sql:
                return Row({"team_id": uuid4()})
            if "challenge_count" in sql:
                return Row({"challenge_count": 1, "completed_count": 0})
            return Row({"complete": False})

    state = {"open": False}

    def connection_provider():
        state["open"] = True
        try:
            yield RoundOneConnection()
        finally:
            state["open"] = False

    real_execute = executions.execute_workbench_code

    def execute_after_release(*args, **kwargs):
        assert state["open"] is False, "database connection held while participant code runs"
        return real_execute(*args, **kwargs)

    monkeypatch.setattr(executions, "execute_workbench_code", execute_after_release)
    app = create_app(Settings(_env_file=None, app_env="test", sandbox_engine="local"))
    app.dependency_overrides[get_database] = connection_provider
    app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(uuid4(), "team@finquest.test")

    res = TestClient(app).post(
        "/api/v1/executions/workbench-run",
        json={"language": "python", "source_code": "print(21 * 2)"},
    )
    assert res.status_code == 200
    assert res.json()["stdout"].strip() == "42"
    assert state["open"] is False


def test_round1_save_draft_preserves_recorded_answers():
    from datetime import datetime, timedelta, timezone
    from uuid import uuid4
    from app.core.security import AuthenticatedUser
    from app.repositories.competition import CompetitionRepository

    team_id = uuid4()
    challenge_id = uuid4()
    saved_payloads = []

    class FakeResult:
        def __init__(self, one=None, many=None):
            self._one = one
            self._many = many or []

        def fetchone(self):
            return self._one

        def fetchall(self):
            return self._many

    class FakeConn:
        def execute(self, sql, params=None):
            norm = " ".join(sql.split()).lower()
            if "from public.challenges c join public.rounds r" in norm:
                return FakeResult({
                    "id": challenge_id,
                    "title": "The Cursed Ledger Audit",
                    "round_sequence": 1,
                    "round_status": "open",
                    "starts_at": datetime.now(timezone.utc) - timedelta(minutes=10),
                    "ends_at": datetime.now(timezone.utc) + timedelta(minutes=50),
                    "runtime_state": "open",
                    "effective_deadline": datetime.now(timezone.utc) + timedelta(minutes=50),
                })
            if "from public.team_members tm" in norm:
                return FakeResult({
                    "team_id": team_id,
                    "role": "captain",
                    "team_name": "Team 1",
                    "team_status": "active",
                    "display_name": "Capt",
                    "intro_completed_at": None,
                })
            if "from public.submissions where team_id=" in norm:
                return FakeResult(None)
            if "select revision, structured_answer from public.submission_drafts" in norm:
                return FakeResult({
                    "revision": 1,
                    "structured_answer": {"q1_answer": "45", "q2_answer": ""},
                })
            if "insert into public.submission_drafts" in norm:
                saved_payloads.append(params[2].obj)
                return FakeResult({
                    "id": uuid4(),
                    "team_id": team_id,
                    "challenge_id": challenge_id,
                    "structured_answer": params[2].obj,
                    "code": params[3],
                    "revision": 2,
                })
            return FakeResult(None, [])

    repo = CompetitionRepository(FakeConn(), AuthenticatedUser(uuid4(), "t@example.com"))
    res = repo.save_draft(
        challenge_id,
        {"q1_answer": "999_tampered", "q2_answer": "30"},
        "print(1)",
        None,
    )
    assert res["structured_answer"]["q1_answer"] == "45"
    assert res["structured_answer"]["q2_answer"] == "30"


def test_compact_formatting_and_no_space_operators_are_scored_fairly():
    answers = {
        "q1_answer": "45",
        "q2_answer": "30",
        "q3_answer": "22",
        "q4_answer": "4500G",
        "q5_answer": "MORSMORDRE HOLDINGS",
        "q5_answer_part2": "3100G",
        "q6_answer": "5",
        "q6_answer_part2": "VLT-711",
        "q7_answer": "AETHELGARD ARCANE RESEARCH",
        "q7_answer_part2": "TX1950",
    }
    compact_code = """
import pandas as pd
df = pd.read_csv('gringotts_ledger_r1.csv')
df = df.drop_duplicates(subset=['tx_code'])
df['amt'] = pd.to_numeric(df['amount_galleons'].str.strip('G'), errors='coerce')
df = df[df['amt'].notna()]
df = df[df['amt']>0]
df['expected'] = df['balance_before'] + df['amt']
df = df[(df['expected']-df['balance_after']).abs()<=0.01]
df.groupby('counterparty_entity')['amt'].sum()
df.to_csv('cleaned_ledger.csv', index=False)
"""
    clean_files = [{"original_filename": "cleaned_ledger.csv", "size_bytes": 92763}]
    score, details = compute_round1_evaluation(answers, compact_code, clean_files, remaining_seconds=0)
    assert details["base_score"] == 90.0
    assert details["time_bonus"]["speed_bonus"] == 0.0
    assert score == 90.0


def test_server_round1_evaluation_ignores_client_remaining_seconds():
    from uuid import uuid4
    from app.core.security import AuthenticatedUser
    from app.repositories.competition import CompetitionRepository

    recorded = {}

    class FakeResult:
        def __init__(self, one=None):
            self._one = one

        def fetchone(self):
            return self._one

    class FakeConn:
        def execute(self, sql, params=None):
            norm = " ".join(sql.split()).lower()
            if "from public.team_members tm" in norm:
                return FakeResult({
                    "team_id": uuid4(), "role": "captain", "team_name": "T1",
                    "team_status": "active", "display_name": "C", "intro_completed_at": None,
                })
            if "from public.rounds r join public.round_runtime_controls" in norm:
                return FakeResult(None)
            if "select ends_at from public.rounds" in norm:
                return FakeResult(None)
            if "insert into public.evaluation_results" in norm:
                recorded["score"] = params[1]
                recorded["details"] = params[2].obj
            if "join public.challenges c on c.id=s.challenge_id" in norm:
                return FakeResult(None)
            return FakeResult(None)

    repo = CompetitionRepository(FakeConn(), AuthenticatedUser(uuid4(), "t@example.com"))
    repo._evaluate_round_1_submission(
        uuid4(),
        {"q1_answer": "45", "remaining_seconds": 7200},
        None,
        [],
    )
    assert recorded["score"] == 5.0
    assert recorded["details"]["time_bonus"]["speed_bonus"] == 0.0
