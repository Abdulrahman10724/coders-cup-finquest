from dataclasses import dataclass
from decimal import Decimal, InvalidOperation
import hashlib
import json
from pathlib import Path
from typing import Any
from uuid import UUID


STATES = {"draft", "test", "published", "archived"}
TYPES = {"round", "question", "dataset", "scenario"}


class ContentValidationError(ValueError):
    pass


@dataclass(frozen=True)
class AuthoredContent:
    path: Path
    id: UUID
    key: str
    type: str
    version: int
    state: str
    public: dict[str, Any]
    private: dict[str, Any]
    checksum: str


def _decimal(value: object, label: str) -> Decimal:
    try:
        number = Decimal(str(value))
    except (InvalidOperation, ValueError) as exc:
        raise ContentValidationError(f"{label} must be an exact decimal amount") from exc
    if not number.is_finite() or number < 0:
        raise ContentValidationError(f"{label} must be finite and non-negative")
    return number


def _validate_scenario(item: AuthoredContent) -> None:
    public = item.public
    if public.get("round_key") == "round-2":
        treasury = _decimal(public.get("treasury_amount"), f"{item.key}.treasury_amount")
        reserve = _decimal(public.get("reserve_requirement", 0), f"{item.key}.reserve_requirement")
        if reserve > treasury:
            raise ContentValidationError(f"{item.key} reserve exceeds treasury")
        if public.get("amount_policy") not in {"integer", "fractional"}:
            raise ContentValidationError(f"{item.key} has an invalid amount policy")
        borrowers = public.get("borrowers")
        if not isinstance(borrowers, list) or not borrowers:
            raise ContentValidationError(f"{item.key} requires borrowers")
        borrower_ids: set[str] = set()
        borrower_keys: set[str] = set()
        for borrower in borrowers:
            UUID(str(borrower.get("id")))
            key = str(borrower.get("key", "")).strip()
            if not key or key in borrower_keys or str(borrower["id"]) in borrower_ids:
                raise ContentValidationError(f"{item.key} contains duplicate/blank borrower identity")
            borrower_keys.add(key)
            borrower_ids.add(str(borrower["id"]))
            _decimal(borrower.get("requested_amount"), f"{item.key}.{key}.requested_amount")


def load_content(root: Path) -> list[AuthoredContent]:
    manifest_path = root / "manifest.json"
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise ContentValidationError("competition-content/manifest.json is missing or invalid") from exc
    paths = manifest.get("content")
    if not isinstance(paths, list) or not paths:
        raise ContentValidationError("manifest content list is empty")
    loaded: list[AuthoredContent] = []
    identities: set[tuple[str, int]] = set()
    ids: set[UUID] = set()
    for relative in paths:
        path = (root / str(relative)).resolve()
        if root.resolve() not in path.parents:
            raise ContentValidationError("manifest path escapes competition-content")
        try:
            raw = path.read_bytes()
            value = json.loads(raw)
            item = AuthoredContent(
                path=path, id=UUID(str(value["id"])), key=str(value["key"]).strip(),
                type=str(value["type"]), version=int(value["version"]), state=str(value["state"]),
                public=value["public"], private=value.get("private", {}),
                checksum=hashlib.sha256(raw).hexdigest(),
            )
        except (OSError, KeyError, TypeError, ValueError, json.JSONDecodeError) as exc:
            raise ContentValidationError(f"Invalid content file: {relative}") from exc
        if not item.key or item.type not in TYPES or item.state not in STATES or item.version < 1:
            raise ContentValidationError(f"Invalid metadata in {relative}")
        identity = (item.key, item.version)
        if identity in identities or item.id in ids:
            raise ContentValidationError(f"Duplicate content identity: {item.key} v{item.version}")
        identities.add(identity); ids.add(item.id)
        if item.type == "dataset":
            source = path.parent / str(item.public.get("source_file", ""))
            if not source.is_file():
                raise ContentValidationError(f"Dataset source is missing for {item.key}")
        if item.type == "scenario":
            _validate_scenario(item)
        loaded.append(item)
    keys = {item.key for item in loaded}
    for item in loaded:
        for reference in (item.public.get("round_key"), item.public.get("question_key")):
            if reference and reference not in keys:
                raise ContentValidationError(f"{item.key} references unknown content {reference}")
        for dataset_key in item.public.get("dataset_keys", []):
            if dataset_key not in keys:
                raise ContentValidationError(f"{item.key} references unknown dataset {dataset_key}")
    if {item.public.get("sequence") for item in loaded if item.type == "round"} != {1, 2, 3}:
        raise ContentValidationError("All three round definitions are required")
    published_round2 = [item for item in loaded if item.type == "scenario"
                        and item.state == "published" and item.public.get("round_key") == "round-2"]
    if len(published_round2) > 1:
        raise ContentValidationError("Only one Round 2 scenario may be published at a time")
    return loaded


def publication_plan(items: list[AuthoredContent]) -> list[dict[str, object]]:
    return [{"key": item.key, "version": item.version, "type": item.type,
             "state": item.state, "checksum": item.checksum,
             "action": "publish" if item.state == "published" else "validate-only"}
            for item in items]
