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
    # 50% time remaining -> +10.00 time bonus
    score, details = compute_round1_evaluation(correct_answers, good_code, clean_files, remaining_seconds=3600)
    assert details["base_score"] == 100.0
    assert details["time_bonus"]["speed_bonus"] == 10.0
    assert score == 110.0
