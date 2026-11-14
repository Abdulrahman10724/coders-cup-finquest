import json
from pathlib import Path
import shutil

import pytest

from app.content.loader import ContentValidationError, load_content


CONTENT = Path(__file__).resolve().parents[2] / "competition-content"


def copied_content(tmp_path):
    target = tmp_path / "competition-content"
    shutil.copytree(CONTENT, target)
    return target


def mutate_toolset(root, callback):
    path = root / "round-2/tools/treasury-tools-test.json"
    value = json.loads(path.read_text(encoding="utf-8"))
    callback(value)
    path.write_text(json.dumps(value), encoding="utf-8")


def test_all_nine_tools_and_private_document_source_validate(tmp_path):
    root = copied_content(tmp_path)
    path = root / "round-2/tools/treasury-tools-test.json"
    value = json.loads(path.read_text(encoding="utf-8")); value["state"] = "test"
    path.write_text(json.dumps(value), encoding="utf-8")
    item = next(value for value in load_content(root) if value.type == "treasury_toolset")
    assert len(item.public["tools"]) == 9
    assert item.state == "test"
    assert "storage_object" not in str(item.public)
    assert item.private["document_sources"][0]["storage_object"].startswith("test-v1/")


@pytest.mark.parametrize("mutation,match", [
    (lambda value: value["public"]["tools"][3]["configuration"]["edges"][0].update({"target": "missing"}), "broken graph"),
    (lambda value: value["public"]["tools"][4]["configuration"]["borrowers"][0]["metrics"][0].update({"formula": "python"}), "invalid financial formula"),
    (lambda value: value["public"]["tools"][1]["configuration"]["histories"][0]["periods"].reverse(), "invalid chronology"),
    (lambda value: value["public"]["tools"][0]["configuration"]["comparisons"][0]["records"][0].update({"evidence_ids": ["ffffffff-ffff-4fff-8fff-ffffffffffff"]}), "unknown evidence"),
])
def test_invalid_tool_content_is_rejected(tmp_path, mutation, match):
    root = copied_content(tmp_path)
    mutate_toolset(root, mutation)
    with pytest.raises(ContentValidationError, match=match):
        load_content(root)


def test_circular_tool_prerequisites_and_missing_document_are_rejected(tmp_path):
    root = copied_content(tmp_path)
    def circle(value):
        value["public"]["tools"][0]["access_policy"] = {"type": "receipt", "tool_key": "pensieve"}
        value["public"]["tools"][1]["access_policy"] = {"type": "receipt", "tool_key": "veritaserum"}
    mutate_toolset(root, circle)
    with pytest.raises(ContentValidationError, match="circular"):
        load_content(root)
    root = copied_content(tmp_path / "second")
    (root / "round-2/tools/records/statement-a-test.csv").unlink()
    with pytest.raises(ContentValidationError, match="document source is missing"):
        load_content(root)
