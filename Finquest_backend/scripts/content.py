"""Validate, dry-run, or explicitly publish centralized competition content."""
import argparse
import hashlib
import json
from pathlib import Path
from urllib.parse import urlparse

import psycopg
from psycopg.conninfo import conninfo_to_dict
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from supabase import create_client

from app.content.loader import ContentValidationError, load_content, publication_plan
from app.core.config import Settings


ROOT = Path(__file__).resolve().parents[2]
CONTENT_ROOT = ROOT / "competition-content"


def _database(settings: Settings):
    if not settings.database_url:
        raise ContentValidationError("DATABASE_URL is required for publication")
    options = conninfo_to_dict(settings.database_url.get_secret_value())
    options.update(sslmode=options.get("sslmode", "require"), connect_timeout=15,
                   application_name="finquest-content-publisher")
    return psycopg.connect(**options, row_factory=dict_row)


def _stage_dataset(bucket, item) -> dict:
    source = item.path.parent / item.public["source_file"]
    body = source.read_bytes()
    digest = hashlib.sha256(body).hexdigest()
    target = item.public["storage_object"]
    try:
        existing = bucket.download(target)
    except Exception:
        existing = None
    if existing is not None:
        if hashlib.sha256(existing).hexdigest() != digest:
            raise ContentValidationError(f"Storage object exists with different bytes: {target}")
    else:
        bucket.upload(target, body, {"content-type": item.public["media_type"], "upsert": "false"})
    return {"storage_object": target, "source_sha256": digest, "size_bytes": len(body)}


def _stage_treasury_documents(bucket, item) -> dict[str, dict]:
    staged: dict[str, dict] = {}
    for source in item.private.get("document_sources", []):
        path = (item.path.parent / source["source_file"]).resolve()
        if item.path.parent.resolve() not in path.parents or not path.is_file():
            raise ContentValidationError(f"Treasury document source is missing: {source['document_key']}")
        body = path.read_bytes()
        digest = hashlib.sha256(body).hexdigest()
        target = source["storage_object"]
        try:
            existing = bucket.download(target)
        except Exception:
            existing = None
        if existing is not None and hashlib.sha256(existing).hexdigest() != digest:
            raise ContentValidationError(f"Treasury record exists with different bytes: {target}")
        if existing is None:
            bucket.upload(target, body, {"content-type": source["media_type"], "upsert": "false"})
        staged[source["document_key"]] = {"sha256": digest, "size_bytes": len(body)}
    return staged


def publish(settings: Settings, items, confirmation: str) -> list[dict]:
    if not settings.supabase_url or not settings.supabase_service_role_key:
        raise ContentValidationError("SUPABASE_URL and SUPABASE_SECRET_KEY are required")
    project = urlparse(str(settings.supabase_url)).hostname.split(".")[0]
    if confirmation != project:
        raise ContentValidationError("--confirm-project-ref must match the configured Supabase project")
    selected = [item for item in items if item.state == "published"]
    if not selected:
        raise ContentValidationError("No content is marked published; test/draft fixtures are validation-only")
    client = create_client(str(settings.supabase_url).rstrip("/"), settings.supabase_service_role_key.get_secret_value())
    bucket = client.storage.from_("finquest-datasets")
    staged = {item.key: _stage_dataset(bucket, item) for item in selected if item.type == "dataset"}
    records_bucket = client.storage.from_("finquest-treasury-records")
    staged_records = {item.key: _stage_treasury_documents(records_bucket, item)
                      for item in selected if item.type == "treasury_toolset"}
    published: list[dict] = []
    with _database(settings) as connection:
        for item in selected:
            payload = {**item.public, **staged.get(item.key, {})}
            if item.type == "treasury_toolset":
                payload = json.loads(json.dumps(payload))
                document_metadata = staged_records.get(item.key, {})
                for tool in payload.get("tools", []):
                    for document in tool.get("configuration", {}).get("documents", []):
                        document.update(document_metadata.get(document["id"], {}))
            connection.execute("update public.competition_content_versions set state='archived' where content_key=%s and state='published' and id<>%s", (item.key, item.id))
            connection.execute(
                """insert into public.competition_content_versions
                   (id,content_key,content_type,version,state,public_payload,checksum,published_at)
                   values(%s,%s,%s,%s,'published',%s,%s,now())
                   on conflict(content_key,version) do nothing""",
                (item.id, item.key, item.type, item.version, Jsonb(payload), item.checksum),
            )
            existing = connection.execute("select id,checksum from public.competition_content_versions where content_key=%s and version=%s", (item.key, item.version)).fetchone()
            if not existing or existing["id"] != item.id or existing["checksum"] != item.checksum:
                raise ContentValidationError(f"Incompatible published content change: {item.key} v{item.version}")
            if item.private:
                connection.execute("insert into private.competition_content_private(content_version_id,private_payload) values(%s,%s) on conflict(content_version_id) do nothing", (item.id, Jsonb(item.private)))
            published.append({"key": item.key, "version": item.version, "id": str(item.id)})
        by_key = {item.key: item for item in selected}
        round_ids = {}
        for item in selected:
            if item.type != "round":
                continue
            p = item.public
            existing_round = connection.execute("select id from public.rounds where slug=%s", (p["slug"],)).fetchone()
            if existing_round:
                round_id = existing_round["id"]
                connection.execute(
                    """update public.rounds set title=%s,sequence=%s,story_summary=%s,objective=%s
                       where id=%s""",
                    (p["title"], p["sequence"], p.get("description", ""), p.get("objective", p.get("description", "")), round_id),
                )
            else:
                round_id = item.id
                connection.execute(
                    """insert into public.rounds(id,slug,title,sequence,status,story_summary,objective)
                       values(%s,%s,%s,%s,'locked',%s,%s)""",
                    (round_id, p["slug"], p["title"], p["sequence"], p.get("description", ""), p.get("objective", p.get("description", ""))),
                )
            round_ids[item.key] = round_id
        dataset_ids = {}
        for item in selected:
            if item.type != "dataset":
                continue
            p = {**item.public, **staged[item.key]}
            round_id = round_ids.get(p["round_key"])
            if not round_id:
                raise ContentValidationError(f"Published dataset lacks its published round: {item.key}")
            connection.execute(
                """insert into public.datasets
                   (id,name,round_id,storage_path,version,visibility,description,original_filename,
                    media_type,size_bytes,sha256)
                   values(%s,%s,%s,%s,%s,'released',%s,%s,%s,%s,%s)
                   on conflict(id) do nothing""",
                (item.id, p["name"], round_id, p["storage_object"], item.version, p.get("description", ""),
                 p["source_file"], p["media_type"], p["size_bytes"], p["source_sha256"]),
            )
            identity = connection.execute("select round_id,storage_path,version,sha256 from public.datasets where id=%s", (item.id,)).fetchone()
            if not identity or identity["round_id"] != round_id or identity["storage_path"] != p["storage_object"] or identity["version"] != item.version or identity["sha256"] != p["source_sha256"]:
                raise ContentValidationError(f"Dataset identity changed incompatibly: {item.key}")
            dataset_ids[item.key] = item.id
        question_ids = {}
        for item in selected:
            if item.type != "question":
                continue
            p = item.public
            round_id = round_ids.get(p["round_key"])
            if not round_id:
                raise ContentValidationError(f"Published question lacks its published round: {item.key}")
            attached = p.get("dataset_keys", [])
            dataset_id = dataset_ids.get(attached[0]) if attached else None
            existing_question = connection.execute("select id from public.challenges where slug=%s", (p["stable_question_id"],)).fetchone()
            challenge_id = existing_question["id"] if existing_question else item.id
            if existing_question:
                connection.execute(
                    """update public.challenges set round_id=%s,title=%s,description=%s,dataset_id=%s,
                       published_at=now(),provider=%s,briefing=%s,deliverables=%s,evaluation_criteria=%s,
                       configuration=%s where id=%s""",
                    (round_id, p["title"], p["instructions"], dataset_id, p.get("provider", "FinQuest Organizers"),
                     p.get("objective", p["instructions"]), Jsonb(p.get("deliverables", [])),
                     Jsonb(p.get("assessment_criteria", [])), Jsonb({"allowed_tools": p.get("allowed_tools", [])}), challenge_id),
                )
            else:
                connection.execute(
                    """insert into public.challenges
                       (id,round_id,slug,title,description,dataset_id,published_at,provider,briefing,
                        deliverables,evaluation_criteria,configuration)
                       values(%s,%s,%s,%s,%s,%s,now(),%s,%s,%s,%s,%s)""",
                    (challenge_id, round_id, p["stable_question_id"], p["title"], p["instructions"], dataset_id,
                     p.get("provider", "FinQuest Organizers"), p.get("objective", p["instructions"]),
                     Jsonb(p.get("deliverables", [])), Jsonb(p.get("assessment_criteria", [])),
                     Jsonb({"allowed_tools": p.get("allowed_tools", [])})),
                )
            connection.execute(
                """insert into private.challenge_secrets(challenge_id,answer_key,rubric)
                   values(%s,%s,%s) on conflict(challenge_id) do update set
                   answer_key=excluded.answer_key,rubric=excluded.rubric,updated_at=now()""",
                (challenge_id, Jsonb(item.private.get("answer_key", {})), Jsonb(item.private.get("evaluation_rubric", {}))),
            )
            question_ids[item.key] = challenge_id
        # Scenario records are activated only after every content version and dataset exists.
        for item in selected:
            if item.type != "scenario" or item.public.get("round_key") != "round-2":
                continue
            question = by_key.get(item.public["question_key"])
            if not question:
                raise ContentValidationError(f"Published scenario lacks its published question: {item.key}")
            challenge = connection.execute("select c.id,c.round_id from public.challenges c where c.id=%s", (question_ids.get(question.key),)).fetchone()
            if not challenge:
                raise ContentValidationError(f"Challenge row is missing for {question.key}")
            p = item.public
            connection.execute(
                """insert into public.financial_scenarios
                   (id,content_version_id,round_id,challenge_id,currency_unit,treasury_amount,amount_policy,
                    allow_partial,minimum_loan,maximum_loan,reserve_requirement,interest_policy,
                    required_submission_fields,round3_handoff_rules,ruleset_version)
                   values(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
                   on conflict(content_version_id) do nothing""",
                (item.id, item.id, challenge["round_id"], challenge["id"], p["currency_unit"], p["treasury_amount"],
                 p["amount_policy"], p["allow_partial"], p.get("minimum_loan", 0), p.get("maximum_loan"),
                 p.get("reserve_requirement", 0), Jsonb(p.get("interest_policy", {})),
                 Jsonb(p.get("required_submission_fields", [])), Jsonb(p.get("round3_handoff_rules", {})), p["ruleset_version"]),
            )
            for order, borrower in enumerate(p["borrowers"]):
                connection.execute(
                    """insert into public.financial_borrowers
                       (id,scenario_id,borrower_key,display_name,requested_amount,minimum_loan,maximum_loan,public_context,sort_order)
                       values(%s,%s,%s,%s,%s,%s,%s,%s,%s) on conflict(id) do nothing""",
                    (borrower["id"], item.id, borrower["key"], borrower["name"], borrower["requested_amount"],
                     borrower.get("minimum_loan", 0), borrower.get("maximum_loan"), Jsonb(borrower.get("context", {})), order),
                )
        for item in selected:
            if item.type != "scenario" or item.public.get("round_key") != "round-3":
                continue
            question = by_key.get(item.public["question_key"])
            if not question:
                raise ContentValidationError(f"Published crisis scenario lacks its published question: {item.key}")
            challenge = connection.execute("select id,round_id from public.challenges where id=%s", (question_ids.get(question.key),)).fetchone()
            if not challenge:
                raise ContentValidationError(f"Challenge row is missing for {question.key}")
            p = item.public
            configuration = {**p, **item.private.get("gameplay", {})}
            connection.execute(
                """insert into public.round3_crisis_scenarios(id,round_id,challenge_id,ruleset_version,round2_contract_policy,configuration)
                   values(%s,%s,%s,%s,%s,%s) on conflict(id) do nothing""",
                (item.id, challenge["round_id"], challenge["id"], p["ruleset_version"],
                 p["round2_contract_policy"], Jsonb(configuration)),
            )
        for item in selected:
            if item.type != "treasury_toolset":
                continue
            scenario = connection.execute(
                """select fs.id from public.financial_scenarios fs
                   join public.competition_content_versions cv on cv.id=fs.content_version_id
                   where cv.content_key=%s and cv.state='published'""",
                (item.public["scenario_key"],),
            ).fetchone()
            if not scenario:
                raise ContentValidationError(f"Published toolset lacks its published scenario: {item.key}")
            persisted = connection.execute(
                "select public_payload from public.competition_content_versions where id=%s", (item.id,)
            ).fetchone()["public_payload"]
            for order, tool in enumerate(persisted["tools"]):
                connection.execute(
                    """insert into public.treasury_tool_definitions
                       (id,content_version_id,scenario_id,tool_key,title,interaction_type,description,icon_key,
                        capabilities,available_actions,access_policy,configuration,sort_order)
                       values(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) on conflict(id) do nothing""",
                    (tool["id"], item.id, scenario["id"], tool["key"], tool["title"], tool["interaction_type"],
                     tool["description"], tool["icon_key"], Jsonb(tool.get("capabilities", [])),
                     Jsonb(tool.get("available_actions", [])), Jsonb(tool.get("access_policy", {"type": "round_open"})),
                     Jsonb(tool.get("configuration", {})), order),
                )
                for evidence in tool.get("evidence", []):
                    connection.execute(
                        """insert into public.treasury_evidence_catalog
                           (id,content_version_id,scenario_id,tool_id,evidence_key,evidence_type,subject_key,
                            title,provenance,verification_status,release_policy,metadata)
                           values(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) on conflict(id) do nothing""",
                        (evidence["id"], item.id, scenario["id"], tool["id"], evidence["key"], evidence["type"],
                         evidence.get("subject_key"), evidence["title"], evidence["provenance"],
                         evidence["verification_status"], Jsonb(evidence.get("release_policy", {"type": "round_open"})),
                         Jsonb(evidence.get("metadata", {}))),
                    )
    return published


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dry-run", action="store_true", help="Print the validated publication plan")
    parser.add_argument("--publish", action="store_true", help="Publish only entries explicitly marked published")
    parser.add_argument("--confirm-project-ref", default="")
    parser.add_argument("--content-root", type=Path, default=CONTENT_ROOT,
                        help="Alternate competition-content directory (useful for isolated verification fixtures)")
    args = parser.parse_args()
    try:
        items = load_content(args.content_root.resolve())
        if args.publish:
            result = publish(Settings(), items, args.confirm_project_ref)
        else:
            result = publication_plan(items)
        print(json.dumps({"valid": True, "items": result}, indent=2))
        return 0
    except ContentValidationError as exc:
        print(json.dumps({"valid": False, "error": str(exc)}))
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
