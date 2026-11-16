from dataclasses import dataclass
from decimal import Decimal, InvalidOperation
import hashlib
import json
from pathlib import Path
from typing import Any
from uuid import UUID


STATES = {"draft", "test", "published", "archived"}
TYPES = {"round", "question", "dataset", "scenario", "treasury_toolset"}
CRISIS_ACTIONS = {"pay_withdrawal", "recover_loan", "sell_asset", "emergency_financing", "security_commitment",
                  "route_gold", "pay_obligation", "draw_financing", "recover_debt", "deploy_defense"}
TREASURY_TOOLS = {
    "veritaserum", "pensieve", "griphook", "marauders-map", "goblins-balance",
    "time-turner", "wizengamot", "ministry-audit", "snape-clues",
}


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
        if public.get("schema_version") == "round2-scenario-v2":
            _validate_round2_credit_council(item, borrowers)
    elif public.get("round_key") == "round-3":
        gameplay = item.private.get("gameplay", {})
        configured = {**public, **gameplay}
        if public.get("round2_contract_policy") not in {"require_finalized", "deny_without_contract"}:
            raise ContentValidationError(f"{item.key} has an invalid Round 2 contract policy")
        if not isinstance(public.get("ruleset_version"), str) or not public["ruleset_version"].strip():
            raise ContentValidationError(f"{item.key} requires a ruleset version")
        opening = configured.get("opening")
        if not isinstance(opening, dict):
            raise ContentValidationError(f"{item.key} requires opening financial state")
        for name in ("unrestricted_cash", "restricted_cash", "minimum_required_reserves", "outstanding_withdrawals", "financing_cost_rate"):
            _decimal(opening.get(name), f"{item.key}.opening.{name}")
        categories = set(configured.get("allowed_action_categories", []))
        if not categories or not categories.issubset(CRISIS_ACTIONS):
            raise ContentValidationError(f"{item.key} contains invalid crisis action categories")
        public_chapters = public.get("chapters", [])
        if any(chapter.get("released") is not True and ("objective" in chapter or "events" in chapter) for chapter in public_chapters):
            raise ContentValidationError(f"{item.key} exposes an unreleased chapter objective")
        chapters = configured.get("chapters")
        if not isinstance(chapters, list) or len(chapters) != 4:
            raise ContentValidationError(f"{item.key} requires exactly four public chapters")
        chapter_keys = [str(chapter.get("key", "")).strip() for chapter in chapters]
        if not all(chapter_keys) or len(chapter_keys) != len(set(chapter_keys)):
            raise ContentValidationError(f"{item.key} has invalid chapter keys")
        if configured.get("initial_chapter_key") not in chapter_keys:
            raise ContentValidationError(f"{item.key} initial chapter is missing")
        assets = configured.get("assets", [])
        asset_keys = [str(asset.get("key", "")).strip() for asset in assets]
        if len(asset_keys) != len(set(asset_keys)) or not all(asset_keys):
            raise ContentValidationError(f"{item.key} has invalid asset keys")
        for asset in assets:
            _decimal(asset.get("book_value"), f"{item.key}.asset.book_value")
            _decimal(asset.get("sale_value"), f"{item.key}.asset.sale_value")
            if not str(asset.get("owner", "")).strip() or "encumbered_by" not in asset:
                raise ContentValidationError(f"{item.key} asset ownership/encumbrance is incomplete")
            if not isinstance(asset.get("settlement_turns", 0), int) or asset.get("settlement_turns", 0) < 0:
                raise ContentValidationError(f"{item.key} has an invalid asset settlement delay")
        if any(event.get("released") is not True for event in public.get("released_events", [])):
            raise ContentValidationError(f"{item.key} public events must already be released")
        for key in ("allowed_round2_content_version_ids",):
            for value in configured.get(key, []):
                try: UUID(str(value))
                except ValueError as exc: raise ContentValidationError(f"{item.key} has an invalid compatible content version") from exc
        stations = configured.get("stations")
        if not isinstance(stations, dict) or set(stations) != {"gold_flow","bank_run","debt_recovery","emergency_auction","vault_defense"}:
            raise ContentValidationError(f"{item.key} must define all five living-bank stations")
        nodes = {node.get("key") for node in stations["gold_flow"].get("nodes", [])}
        channels = stations["gold_flow"].get("channels", [])
        if not nodes or len(nodes) != len(stations["gold_flow"].get("nodes", [])):
            raise ContentValidationError(f"{item.key} has duplicate or missing vault nodes")
        channel_keys: set[str] = set()
        for channel in channels:
            if channel.get("key") in channel_keys or channel.get("source") not in nodes or channel.get("target") not in nodes:
                raise ContentValidationError(f"{item.key} has a broken transfer graph")
            channel_keys.add(channel["key"]); _decimal(channel.get("capacity"), f"{item.key}.channel.capacity")
        for chapter in chapters:
            unknown=set(chapter.get("stations",[]))-{"gold-flow","bank-run","debt-recovery","emergency-auction","vault-defense"}
            if unknown: raise ContentValidationError(f"{item.key} chapter references an unknown station")
        sectors={sector.get("key") for sector in stations["vault_defense"].get("sectors",[])}
        defenses={resource.get("key") for resource in stations["vault_defense"].get("resources",[])}
        event_keys:set[str]=set()
        for event in configured.get("events",[]):
            if event.get("key") in event_keys or event.get("type")!="threat" or event.get("sector_key") not in sectors:
                raise ContentValidationError(f"{item.key} has an invalid crisis event")
            if int(event.get("release_turn",0))<1 or int(event.get("resolve_turn",0))<=int(event.get("release_turn",0)):
                raise ContentValidationError(f"{item.key} has invalid event ordering")
            if not set(event.get("eligible_defenses",[])).issubset(defenses):
                raise ContentValidationError(f"{item.key} event references an unknown defense")
            _decimal(event.get("loss_if_unprotected"),f"{item.key}.event.loss")
            event_keys.add(event["key"])


def _validate_round2_credit_council(item: AuthoredContent, borrowers: list[dict[str, Any]]) -> None:
    """Validate the complete six-borrower public dossier without reading private answers."""
    public = item.public
    expected_tabs = {
        "Loan Petition", "Supplier Contract", "Financial Statement", "Collateral Register",
        "Bank Statement", "Historical Transaction Extract", "Monthly Records",
    }
    if len(borrowers) != 6:
        raise ContentValidationError(f"{item.key} requires exactly six borrowers")
    rules = public.get("financial_rules")
    if not isinstance(rules, dict) or rules.get("calculation_version") != "r2-flat-interest-v1":
        raise ContentValidationError(f"{item.key} requires the versioned Round 2 financial rules")
    if int(rules.get("round_duration_seconds", 0)) != 2700:
        raise ContentValidationError(f"{item.key} must use the official 2700-second duration")
    if set(rules.get("allowed_durations_months", [])) != {3, 6, 9}:
        raise ContentValidationError(f"{item.key} has invalid allowed durations")
    if _decimal(rules.get("treasury_galleons"), "treasury") != _decimal(public["treasury_amount"], "treasury"):
        raise ContentValidationError(f"{item.key} ruleset treasury does not match the scenario")
    all_document_ids: set[str] = set()
    official_profiles = {
        "elara": ("ELARA-01", "GRC-EL-110", "110", "62", "28", "10", "24", "725", "150"),
        "rowan": ("ROWAN-02", "GRC-RT-140", "140", "85", "42", "15", "28", "680", "200"),
        "mira": ("MIRA-03", "GRC-MS-095", "95", "58", "25", "7", "26", "740", "130"),
        "cassian": ("CASSIAN-04", "GRC-CV-120", "120", "68", "30", "8", "30", "760", "160"),
        "lyra": ("LYRA-05", "GRC-LP-085", "85", "54", "20", "4", "30", "790", "120"),
        "dorian": ("DORIAN-06", "GRC-DB-100", "100", "56", "31", "12", "13", "585", "40"),
    }
    for borrower in borrowers:
        context = borrower.get("context")
        if not isinstance(context, dict) or context.get("id") != borrower.get("key"):
            raise ContentValidationError(f"{item.key}.{borrower.get('key')} has invalid UI context")
        petition = context.get("declaredPetition", {})
        profile = official_profiles.get(str(borrower.get("key")))
        if profile is None:
            raise ContentValidationError(f"{item.key} contains an unknown official borrower")
        actual_profile = (
            str(context.get("borrowerId")), str(context.get("applicationRef")),
            str(petition.get("requestedLoan")), str(petition.get("monthlyIncome")),
            str(petition.get("monthlyExpenses")), str(petition.get("existingDebt")),
            str(petition.get("remainingIncome")), str(petition.get("creditScore")),
            str(petition.get("collateralValue")),
        )
        if actual_profile != profile:
            raise ContentValidationError(f"{item.key}.{borrower['key']} does not match the organizer master profile")
        if _decimal(petition.get("requestedLoan"), "request") != _decimal(borrower["requested_amount"], "request"):
            raise ContentValidationError(f"{item.key}.{borrower['key']} request mismatch")
        for field in ("monthlyIncome", "monthlyExpenses", "existingDebt", "creditScore", "collateralValue"):
            _decimal(petition.get(field), f"{item.key}.{borrower['key']}.{field}")
        documents = context.get("documents")
        if not isinstance(documents, list) or len(documents) != 7 or {doc.get("tab") for doc in documents} != expected_tabs:
            raise ContentValidationError(f"{item.key}.{borrower['key']} requires all seven dossier documents")
        local_ids = {str(doc.get("id", "")) for doc in documents}
        if "" in local_ids or len(local_ids) != 7 or all_document_ids.intersection(local_ids):
            raise ContentValidationError(f"{item.key} contains duplicate/blank document IDs")
        all_document_ids.update(local_ids)
        for document in documents:
            for required in ("title", "referenceNumber", "date", "issuer", "sealText", "introText", "signature"):
                if not str(document.get(required, "")).strip():
                    raise ContentValidationError(f"{document.get('id')} is missing {required}")
            for field in document.get("fields", []):
                linked = field.get("linkedTab")
                if linked is not None and linked not in expected_tabs:
                    raise ContentValidationError(f"{document['id']} has a broken dossier cross-link")
            if document["tab"] == "Monthly Records" and not document.get("monthlyRows"):
                raise ContentValidationError(f"{document['id']} is missing monthly records")
        nodes = context.get("mapNodes")
        edges = context.get("mapEdges")
        if not isinstance(nodes, list) or not isinstance(edges, list):
            raise ContentValidationError(f"{borrower['key']} relationship graph is missing")
        node_ids = {node.get("id") for node in nodes}
        edge_ids = {edge.get("id") for edge in edges}
        if None in node_ids or len(node_ids) != len(nodes) or None in edge_ids or len(edge_ids) != len(edges):
            raise ContentValidationError(f"{borrower['key']} graph contains duplicate/blank identities")
        for edge in edges:
            if edge.get("fromNodeId") not in node_ids or edge.get("toNodeId") not in node_ids:
                raise ContentValidationError(f"{edge.get('id')} has a broken graph endpoint")
            if edge.get("sourceDocId") not in local_ids or edge.get("sourceTab") not in expected_tabs:
                raise ContentValidationError(f"{edge.get('id')} has a broken evidence reference")
    if len(all_document_ids) != 42:
        raise ContentValidationError(f"{item.key} must publish exactly 42 unique documents")
    # Optional (retired participant module): validated only when content still carries it.
    questions = public.get("investigation_question_bank")
    if questions is None:
        questions = []
    elif not isinstance(questions, list) or len(questions) != 36:
        raise ContentValidationError(f"{item.key} requires exactly six investigation questions per borrower")
    question_ids: set[str] = set()
    questions_per_borrower = {borrower["key"]: 0 for borrower in borrowers}
    allowed_answer_types = {"numeric", "single_select", "multi_select", "evidence_reference", "short_text"}
    for question in questions:
        question_id = str(question.get("id", ""))
        borrower_key = question.get("borrower_id")
        if not question_id or question_id in question_ids or borrower_key not in questions_per_borrower:
            raise ContentValidationError(f"{item.key} has a duplicate/invalid investigation question")
        if question.get("answer_type") not in allowed_answer_types or not str(question.get("prompt", "")).strip():
            raise ContentValidationError(f"{question_id} has an invalid prompt or answer type")
        references = set(map(str, question.get("evidence_document_ids", [])))
        if not references or not references.issubset(all_document_ids):
            raise ContentValidationError(f"{question_id} references an unknown dossier document")
        question_ids.add(question_id)
        questions_per_borrower[borrower_key] += 1
    if questions and set(questions_per_borrower.values()) != {6}:
        raise ContentValidationError(f"{item.key} must provide six questions for every borrower")
    serialized_public = json.dumps(public).lower()
    if "organizer_truth" in serialized_public or "prohibitedrouteexists" in serialized_public:
        raise ContentValidationError(f"{item.key} leaks private organizer truth in its public payload")
    truth = item.private.get("organizer_truth")
    if not isinstance(truth, dict) or set(truth) != {borrower["key"] for borrower in borrowers}:
        raise ContentValidationError(f"{item.key} private organizer truth is incomplete")
    benchmarks = item.private.get("organizer_benchmarks")
    if not isinstance(benchmarks, dict) or set(benchmarks) != set(questions_per_borrower):
        raise ContentValidationError(f"{item.key} private organizer benchmarks are incomplete")
    for key, benchmark in benchmarks.items():
        principal = _decimal(benchmark.get("principal_galleons"), f"{key}.benchmark")
        request = _decimal(next(b["requested_amount"] for b in borrowers if b["key"] == key), f"{key}.request")
        if principal < 0 or principal > request:
            raise ContentValidationError(f"{key} organizer benchmark is outside the borrower request")


def _validate_toolset(
    item: AuthoredContent,
    by_key: dict[str, AuthoredContent],
    by_identity: dict[tuple[str, int], AuthoredContent],
) -> None:
    public = item.public
    scenario_key = str(public.get("scenario_key"))
    scenario_version = public.get("scenario_version")
    scenario = (
        by_identity.get((scenario_key, int(scenario_version)))
        if scenario_version is not None
        else by_key.get(scenario_key)
    )
    if not scenario or scenario.type != "scenario" or scenario.public.get("round_key") != "round-2":
        raise ContentValidationError(f"{item.key} references an unknown Round 2 scenario")
    borrower_keys = {value["key"] for value in scenario.public.get("borrowers", [])}
    supported_units = set(public.get("supported_units", []))
    if not supported_units:
        raise ContentValidationError(f"{item.key} requires supported_units")
    tools = public.get("tools")
    if not isinstance(tools, list) or {tool.get("key") for tool in tools} != TREASURY_TOOLS:
        raise ContentValidationError(f"{item.key} must define each of the nine treasury tools exactly once")
    tool_ids: set[str] = set()
    evidence_ids: set[str] = set()
    dependencies: dict[str, str] = {}
    allowed_release = {"round_open", "scheduled", "organizer_release", "receipt"}
    for tool in tools:
        try:
            tool_id = str(UUID(str(tool["id"])))
        except (KeyError, ValueError) as exc:
            raise ContentValidationError(f"{item.key} has an invalid tool ID") from exc
        if tool_id in tool_ids:
            raise ContentValidationError(f"{item.key} contains a duplicate tool ID")
        tool_ids.add(tool_id)
        policy = tool.get("access_policy", {"type": "round_open"})
        if policy.get("type") not in allowed_release:
            raise ContentValidationError(f"{tool['key']} has an invalid release rule")
        if policy.get("type") == "receipt":
            dependency = policy.get("tool_key")
            if dependency not in TREASURY_TOOLS or dependency == tool["key"]:
                raise ContentValidationError(f"{tool['key']} has an invalid prerequisite")
            dependencies[tool["key"]] = dependency
        for evidence in tool.get("evidence", []):
            try:
                evidence_id = str(UUID(str(evidence["id"])))
            except (KeyError, ValueError) as exc:
                raise ContentValidationError(f"{tool['key']} has an invalid evidence ID") from exc
            if evidence_id in evidence_ids:
                raise ContentValidationError(f"{item.key} contains duplicate evidence IDs")
            evidence_ids.add(evidence_id)
            evidence_policy = evidence.get("release_policy", {"type": "round_open"})
            if evidence_policy.get("type") not in allowed_release:
                raise ContentValidationError(f"{tool['key']} evidence has an invalid release rule")
    for origin in dependencies:
        seen = {origin}; cursor = origin
        while cursor in dependencies:
            cursor = dependencies[cursor]
            if cursor in seen:
                raise ContentValidationError(f"{item.key} contains circular tool prerequisites")
            seen.add(cursor)
    evidence_references: set[str] = set()
    for tool in tools:
        config = tool.get("configuration", {})
        for collection in ("comparisons", "histories", "borrowers"):
            for subject in config.get(collection, []):
                if subject.get("borrower_key") not in borrower_keys:
                    raise ContentValidationError(f"{tool['key']} references an unknown borrower")
        for comparison in config.get("comparisons", []):
            for record in comparison.get("records", []):
                evidence_references.update(map(str, record.get("evidence_ids", [])))
                for key in ("declared_unit", "verified_unit"):
                    if record.get(key) not in supported_units:
                        raise ContentValidationError(f"{tool['key']} uses unsupported unit {record.get(key)}")
        for history in config.get("histories", []):
            periods = [period.get("period") for period in history.get("periods", [])]
            if periods != sorted(periods) or len(periods) != len(set(periods)):
                raise ContentValidationError(f"{tool['key']} has invalid chronology")
            for period in history.get("periods", []):
                evidence_references.update(map(str, period.get("evidence_ids", [])))
        for document in config.get("documents", []):
            if document.get("borrower_key") not in borrower_keys:
                raise ContentValidationError(f"{tool['key']} references an unknown borrower")
            if document.get("evidence_id"):
                evidence_references.add(str(document["evidence_id"]))
        node_ids = {node.get("id") for node in config.get("nodes", [])}
        if len(node_ids) != len(config.get("nodes", [])):
            raise ContentValidationError(f"{tool['key']} contains duplicate graph nodes")
        edge_ids: set[str] = set()
        for edge in config.get("edges", []):
            if edge.get("id") in edge_ids or edge.get("source") not in node_ids or edge.get("target") not in node_ids:
                raise ContentValidationError(f"{tool['key']} contains a broken graph")
            edge_ids.add(edge["id"])
            if edge.get("evidence_id"):
                evidence_references.add(str(edge["evidence_id"]))
        for borrower in config.get("borrowers", []):
            input_ids = {definition.get("id") for definition in borrower.get("inputs", [])}
            for definition in borrower.get("inputs", []):
                if definition.get("unit") not in supported_units:
                    raise ContentValidationError(f"{tool['key']} uses an unsupported calculator unit")
            for metric in borrower.get("metrics", []):
                if metric.get("formula") not in {"add", "subtract", "ratio", "minimum"}:
                    raise ContentValidationError(f"{tool['key']} uses an invalid financial formula")
                if not set(metric.get("inputs", [])).issubset(input_ids):
                    raise ContentValidationError(f"{tool['key']} metric references an unknown input")
                evidence_references.update(map(str, metric.get("source_evidence_ids", [])))
        for question in config.get("questions", []):
            if question.get("borrower_key") not in borrower_keys:
                raise ContentValidationError(f"{tool['key']} references an unknown borrower")
            evidence_references.update(map(str, question.get("evidence_ids", [])))
    unknown = evidence_references - evidence_ids
    if unknown:
        raise ContentValidationError(f"{item.key} references unknown evidence {sorted(unknown)[0]}")
    document_ids = {document["id"] for tool in tools for document in tool.get("configuration", {}).get("documents", [])}
    source_ids = {source.get("document_key") for source in item.private.get("document_sources", [])}
    if document_ids != source_ids:
        raise ContentValidationError(f"{item.key} document catalog and private sources do not match")
    for source in item.private.get("document_sources", []):
        source_path = (item.path.parent / str(source.get("source_file", ""))).resolve()
        if item.path.parent.resolve() not in source_path.parents or not source_path.is_file():
            raise ContentValidationError(f"{item.key} treasury document source is missing")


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
    by_key = {item.key: item for item in loaded}
    by_identity = {(item.key, item.version): item for item in loaded}
    for item in loaded:
        for reference in (item.public.get("round_key"), item.public.get("question_key")):
            if reference and reference not in keys:
                raise ContentValidationError(f"{item.key} references unknown content {reference}")
        for dataset_key in item.public.get("dataset_keys", []):
            if dataset_key not in keys:
                raise ContentValidationError(f"{item.key} references unknown dataset {dataset_key}")
        if item.type == "treasury_toolset":
            _validate_toolset(item, by_key, by_identity)
    if {item.public.get("sequence") for item in loaded if item.type == "round"} != {1, 2, 3}:
        raise ContentValidationError("All three round definitions are required")
    published_round2 = [item for item in loaded if item.type == "scenario"
                        and item.state == "published" and item.public.get("round_key") == "round-2"]
    if len(published_round2) > 1:
        raise ContentValidationError("Only one Round 2 scenario may be published at a time")
    published_round3 = [item for item in loaded if item.type == "scenario"
                        and item.state == "published" and item.public.get("round_key") == "round-3"]
    if len(published_round3) > 1:
        raise ContentValidationError("Only one Round 3 crisis scenario may be published at a time")
    return loaded


def publication_plan(items: list[AuthoredContent]) -> list[dict[str, object]]:
    return [{"key": item.key, "version": item.version, "type": item.type,
             "state": item.state, "checksum": item.checksum,
             "action": "publish" if item.state == "published" else "validate-only"}
            for item in items]
