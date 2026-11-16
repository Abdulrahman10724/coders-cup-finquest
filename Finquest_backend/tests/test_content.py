import json
from pathlib import Path
import shutil

import pytest

from app.content.loader import ContentValidationError, load_content, publication_plan
from app.core.config import Settings
from scripts.content import publish


CONTENT = Path(__file__).resolve().parents[2] / "competition-content"


def isolated_test_content(tmp_path):
    copied = tmp_path / "competition-content"
    shutil.copytree(CONTENT, copied)
    manifest = json.loads((copied / "manifest.json").read_text(encoding="utf-8"))
    for relative in manifest["content"]:
        path = copied / relative
        value = json.loads(path.read_text(encoding="utf-8")); value["state"] = "test"
        path.write_text(json.dumps(value), encoding="utf-8")
    return copied


def test_all_three_rounds_and_references_validate(tmp_path):
    items = load_content(isolated_test_content(tmp_path))
    assert {item.public.get("sequence") for item in items if item.type == "round"} == {1, 2, 3}
    assert all(item.state == "test" for item in items)
    assert all(plan["action"] == "validate-only" for plan in publication_plan(items))


def test_missing_dataset_source_is_rejected(tmp_path):
    copied = tmp_path / "competition-content"
    shutil.copytree(CONTENT, copied)
    (copied / "round-1/datasets/ledger-sample.csv").unlink()
    with pytest.raises(ContentValidationError, match="source is missing"):
        load_content(copied)


def test_duplicate_content_identity_is_rejected(tmp_path):
    copied = tmp_path / "competition-content"
    shutil.copytree(CONTENT, copied)
    manifest = json.loads((copied / "manifest.json").read_text())
    manifest["content"].append(manifest["content"][0])
    (copied / "manifest.json").write_text(json.dumps(manifest))
    with pytest.raises(ContentValidationError, match="Duplicate"):
        load_content(copied)


def test_private_answers_are_not_part_of_public_payload():
    question = next(item for item in load_content(CONTENT) if item.key == "round-1-question-01")
    assert "answer_key" not in question.public
    assert "answer_key" in question.private
    scenario = next(item for item in load_content(CONTENT)
                    if item.key == "round-2-treasury-400-test" and item.version == 4)
    assert "organizer_truth" not in scenario.public
    assert "organizer_truth" in scenario.private
    assert "organizer_benchmarks" not in scenario.public
    assert len(scenario.private["organizer_benchmarks"]) == 6
    assert len(scenario.public["investigation_question_bank"]) == 36
    assert sum(len(item["context"]["documents"]) for item in scenario.public["borrowers"]) == 42


def test_round2_broken_document_and_graph_references_are_rejected(tmp_path):
    copied = tmp_path / "round2-broken"
    shutil.copytree(CONTENT, copied)
    path = copied / "round-2/scenarios/credit-council-v2.json"
    value = json.loads(path.read_text(encoding="utf-8"))
    value["public"]["borrowers"][0]["context"]["mapEdges"][0]["sourceDocId"] = "missing-document"
    path.write_text(json.dumps(value), encoding="utf-8")
    with pytest.raises(ContentValidationError, match="broken evidence reference"):
        load_content(copied)


def test_test_fixtures_cannot_be_published(tmp_path):
    with pytest.raises(ContentValidationError, match="No content is marked published"):
        publish(Settings(_env_file=None, SUPABASE_URL="https://example.supabase.co",
                         SUPABASE_SECRET_KEY="test-secret"), load_content(isolated_test_content(tmp_path)), "example")


def test_two_published_round2_scenarios_are_rejected(tmp_path):
    copied = tmp_path / "competition-content"
    shutil.copytree(CONTENT, copied)
    for name in ("treasury-400-test.json", "treasury-600-test.json"):
        path = copied / "round-2/scenarios" / name
        value = json.loads(path.read_text())
        value["state"] = "published"
        path.write_text(json.dumps(value))
    with pytest.raises(ContentValidationError, match="Only one Round 2 scenario"):
        load_content(copied)

def test_living_vault_broken_graph_and_future_public_details_are_rejected(tmp_path):
    copied=tmp_path/"graph"; shutil.copytree(CONTENT,copied)
    path=copied/"round-3/scenarios/crisis-test.json"; value=json.loads(path.read_text(encoding="utf-8"))
    value["private"]["gameplay"]["stations"]["gold_flow"]["channels"][0]["target"]="missing-vault"
    path.write_text(json.dumps(value),encoding="utf-8")
    with pytest.raises(ContentValidationError,match="broken transfer graph"): load_content(copied)
    copied=tmp_path/"leak"; shutil.copytree(CONTENT,copied)
    path=copied/"round-3/scenarios/crisis-test.json"; value=json.loads(path.read_text(encoding="utf-8"))
    value["public"]["chapters"][1]["objective"]="secret future objective"
    path.write_text(json.dumps(value),encoding="utf-8")
    with pytest.raises(ContentValidationError,match="exposes an unreleased"): load_content(copied)
