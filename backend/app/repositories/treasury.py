from datetime import datetime, timezone
from decimal import Decimal
from types import SimpleNamespace
from typing import Any
from uuid import UUID

import psycopg
from fastapi import HTTPException
from psycopg.types.json import Jsonb

from app.core.security import AuthenticatedUser
from app.finance.calculations import calculate
from app.repositories.finance import FinanceRepository
from app.treasury.calculations import (
    TreasuryCalculationError, calculate_metrics, cashflow_history, compare_records,
)
from app.treasury.rate_limit import expensive_operations


class TreasuryRepository:
    def __init__(self, connection: psycopg.Connection, user: AuthenticatedUser):
        self.connection = connection
        self.user = user
        self.finance = FinanceRepository(connection, user)

    def _context(self) -> tuple[dict, UUID]:
        scenario = self.finance.scenario()
        return scenario, self.finance.team_id()

    def _tool(self, key: str, *, require_available: bool = True) -> tuple[dict, dict, UUID]:
        scenario, team_id = self._context()
        row = self.connection.execute(
            """select t.*,cv.version content_version from public.treasury_tool_definitions t
               join public.competition_content_versions cv on cv.id=t.content_version_id
               where t.scenario_id=%s and cv.state='published' and t.tool_key=%s""",
            (scenario["id"], key),
        ).fetchone()
        if not row:
            raise HTTPException(404, "Investigation tool not found or not released.")
        status = self._tool_status(row, team_id)
        if require_available and status != "available":
            raise HTTPException(403, "This investigation tool is locked.")
        return row, scenario, team_id

    def _tool_status(self, tool: dict, team_id: UUID) -> str:
        policy = tool["access_policy"] or {"type": "round_open"}
        return self._policy_status(policy, team_id, tool["scenario_id"])

    def _policy_status(self, policy: dict, team_id: UUID, scenario_id: UUID) -> str:
        kind = policy.get("type", "round_open")
        if kind == "round_open":
            return "available"
        if kind == "organizer_release":
            return "available" if policy.get("released") is True else "unreleased"
        if kind == "scheduled":
            try:
                moment = datetime.fromisoformat(str(policy["release_at"]).replace("Z", "+00:00"))
            except (KeyError, TypeError, ValueError):
                return "unreleased"
            if moment.tzinfo is None:
                moment = moment.replace(tzinfo=timezone.utc)
            return "available" if moment <= datetime.now(timezone.utc) else "unreleased"
        if kind == "receipt":
            found = self.connection.execute(
                """select 1 from public.treasury_tool_receipts r
                   join public.treasury_tool_definitions t on t.id=r.tool_id
                   where r.team_id=%s and r.scenario_id=%s and t.tool_key=%s and r.action=%s""",
                (team_id, scenario_id, policy.get("tool_key"), policy.get("action", "viewed")),
            ).fetchone()
            return "available" if found else "locked"
        return "unreleased"

    def registry(self) -> dict:
        scenario, team_id = self._context()
        rows = self.connection.execute(
            """select t.*,cv.version content_version from public.treasury_tool_definitions t
               join public.competition_content_versions cv on cv.id=t.content_version_id
               where t.scenario_id=%s and cv.state='published' order by t.sort_order,t.tool_key""",
            (scenario["id"],),
        ).fetchall()
        tools = []
        for row in rows:
            status = self._tool_status(row, team_id)
            hidden = status == "unreleased"
            tools.append({
                "id": row["id"], "key": row["tool_key"],
                "title": "Classified investigation tool" if hidden else row["title"],
                "status": status,
                "interaction_type": None if hidden else row["interaction_type"],
                "description": None if hidden else row["description"],
                "icon_key": None if hidden else row["icon_key"],
                "content_version": None if hidden else row["content_version"],
                "capabilities": [] if hidden else row["capabilities"],
                "available_actions": [] if status != "available" else row["available_actions"],
            })
        return {"scenario_id": scenario["id"], "content_version_id": scenario["content_version_id"],
                "content_version": scenario["content_version"], "tools": tools}

    def record_receipt(self, tool_key: str, action: str, subject_key: str) -> dict:
        tool, scenario, team_id = self._tool(tool_key)
        row = self.connection.execute(
            """insert into public.treasury_tool_receipts
               (team_id,scenario_id,tool_id,subject_key,action,actor_user_id)
               values(%s,%s,%s,%s,%s,%s) on conflict(team_id,tool_id,subject_key,action) do update set
               created_at=treasury_tool_receipts.created_at returning tool_id,subject_key,action,created_at""",
            (team_id, scenario["id"], tool["id"], subject_key, action, self.user.id),
        ).fetchone()
        receipt = self.connection.execute(
            """select id from public.treasury_tool_receipts
               where team_id=%s and tool_id=%s and subject_key=%s and action=%s""",
            (team_id, tool["id"], subject_key, action),
        ).fetchone()
        self._audit("treasury.tool.receipt", "treasury_tool_receipt", receipt["id"],
                    {"tool_key": tool_key, "action": action})
        return row

    def evidence(self) -> list[dict]:
        scenario, team_id = self._context()
        official = self.connection.execute(
            """select e.id,e.evidence_key key,e.evidence_type type,e.subject_key,e.title,e.provenance,
                      e.verification_status,'official' source_kind,e.metadata,e.release_policy
               from public.treasury_evidence_catalog e where e.scenario_id=%s order by e.title limit 300""",
            (scenario["id"],),
        ).fetchall()
        official = [{key: value for key, value in row.items() if key != "release_policy"}
                    for row in official
                    if self._policy_status(row["release_policy"], team_id, scenario["id"]) == "available"]
        participant = self.connection.execute(
            """select f.id,f.original_filename title,'participant_file' type,null::text subject_key,
                      'Participant submission' provenance,'participant_authored' verification_status,
                      'participant' source_kind,jsonb_build_object('media_type',f.media_type,'size_bytes',f.size_bytes) metadata
               from public.submission_files f join public.submissions s on s.id=f.submission_id
               where f.team_id=%s
               union all
               select f.id,f.original_filename,'participant_draft_file',null::text,
                      'Participant draft','participant_authored','participant',
                      jsonb_build_object('media_type',f.media_type,'size_bytes',f.size_bytes)
               from public.submission_draft_files f where f.team_id=%s limit 200""",
            (team_id, team_id),
        ).fetchall()
        return [*official, *participant]

    @staticmethod
    def _subject(config: dict, collection: str, borrower_key: str) -> dict:
        for item in config.get(collection, []):
            if item.get("borrower_key") == borrower_key:
                return item
        raise HTTPException(404, "No authorized investigation record exists for this borrower.")

    def _tool_data(self, tool: dict, scenario: dict, borrower: str | None, data: dict,
                   evidence: list[str] | None = None, warnings: list[str] | None = None) -> dict:
        return {"tool_id": tool["id"], "tool_key": tool["tool_key"], "scenario_id": scenario["id"],
                "content_version_id": tool["content_version_id"], "content_version": tool["content_version"],
                "subject_id": borrower, "data": data,
                "evidence_references": evidence or [], "warnings": warnings or []}

    def comparisons(self, borrower_key: str) -> dict:
        tool, scenario, _ = self._tool("veritaserum")
        subject = self._subject(tool["configuration"], "comparisons", borrower_key)
        rows = compare_records(subject.get("records", []))
        evidence = sorted({value for row in rows for value in row.get("evidence_ids", [])})
        return self._tool_data(tool, scenario, borrower_key, {"records": rows}, evidence)

    def history(self, borrower_key: str) -> dict:
        tool, scenario, _ = self._tool("pensieve")
        subject = self._subject(tool["configuration"], "histories", borrower_key)
        try:
            data = cashflow_history(subject.get("periods", []))
        except TreasuryCalculationError as exc:
            raise HTTPException(422, str(exc)) from exc
        evidence = sorted({value for row in subject.get("periods", []) for value in row.get("evidence_ids", [])})
        return self._tool_data(tool, scenario, borrower_key, data, evidence)

    def documents(self, borrower_key: str) -> dict:
        tool, scenario, _ = self._tool("griphook")
        documents = [
            {key: value for key, value in item.items() if key != "storage_object"}
            for item in tool["configuration"].get("documents", [])
            if item.get("borrower_key") == borrower_key and item.get("released", False)
        ]
        evidence = [item["evidence_id"] for item in documents if item.get("evidence_id")]
        return self._tool_data(tool, scenario, borrower_key, {"documents": documents}, evidence)

    def document_source(self, document_key: str) -> tuple[str, str]:
        expensive_operations.check(f"{self.user.id}:document-download")
        tool, _, _ = self._tool("griphook")
        private = self.connection.execute(
            "select private_payload from private.competition_content_private where content_version_id=%s",
            (tool["content_version_id"],),
        ).fetchone()
        sources = (private or {}).get("private_payload", {}).get("document_sources", [])
        for source in sources:
            if source.get("document_key") == document_key:
                allowed = any(item.get("id") == document_key and item.get("released", False)
                              for item in tool["configuration"].get("documents", []))
                if allowed:
                    return source["storage_object"], source.get("filename", document_key)
        raise HTTPException(404, "Document not found or not released.")

    def relationships(self, borrower_key: str | None = None, relationship_type: str | None = None) -> dict:
        tool, scenario, _ = self._tool("marauders-map")
        graph = tool["configuration"]
        visible_nodes = [node for node in graph.get("nodes", []) if node.get("released", False)]
        node_ids = {node["id"] for node in visible_nodes}
        if borrower_key:
            connected = {borrower_key}
            for edge in graph.get("edges", []):
                if edge.get("released", False) and borrower_key in {edge["source"], edge["target"]}:
                    connected.update((edge["source"], edge["target"]))
            node_ids &= connected
            visible_nodes = [node for node in visible_nodes if node["id"] in node_ids]
        edges = [edge for edge in graph.get("edges", []) if edge.get("released", False)
                 and edge["source"] in node_ids and edge["target"] in node_ids
                 and (not relationship_type or edge["type"] == relationship_type)]
        evidence = sorted({edge["evidence_id"] for edge in edges if edge.get("evidence_id")})
        return self._tool_data(tool, scenario, borrower_key, {"nodes": visible_nodes, "edges": edges}, evidence)

    def analyze(self, borrower_key: str, inputs: dict[str, object]) -> dict:
        expensive_operations.check(f"{self.user.id}:analysis")
        tool, scenario, _ = self._tool("goblins-balance")
        subject = self._subject(tool["configuration"], "borrowers", borrower_key)
        allowed = {item["id"] for item in subject.get("inputs", []) if item.get("participant_editable", False)}
        if set(inputs) - allowed:
            raise HTTPException(422, "One or more analysis inputs are not allowed.")
        merged = {item["id"]: item.get("verified_value") for item in subject.get("inputs", [])}
        merged.update(inputs)
        try:
            metrics = calculate_metrics(subject.get("metrics", []), merged)
        except TreasuryCalculationError as exc:
            raise HTTPException(422, str(exc)) from exc
        evidence = sorted({value for metric in metrics for value in metric.get("source_evidence_ids", [])})
        safe_inputs = [
            {
                "id": item["id"],
                "label": item.get("label", item["id"]),
                "unit": item.get("unit", ""),
                "verified_value": item.get("verified_value"),
                "participant_editable": bool(item.get("participant_editable", False)),
            }
            for item in subject.get("inputs", [])
        ]
        return self._tool_data(
            tool, scenario, borrower_key,
            {"inputs": safe_inputs, "assumptions": inputs, "metrics": metrics}, evidence,
        )

    def _validate_evidence(self, references: list[UUID], scenario_id: UUID, team_id: UUID) -> None:
        if not references:
            return
        official = self.connection.execute(
            "select id,release_policy from public.treasury_evidence_catalog where scenario_id=%s and id=any(%s)",
            (scenario_id, references),
        ).fetchall()
        allowed = {row["id"] for row in official
                   if self._policy_status(row["release_policy"], team_id, scenario_id) == "available"}
        files = self.connection.execute(
            """select id from public.submission_draft_files where team_id=%s and id=any(%s)
               union select id from public.submission_files where team_id=%s and id=any(%s)""",
            (team_id, references, team_id, references),
        ).fetchall()
        allowed.update(row["id"] for row in files)
        if allowed != set(references):
            raise HTTPException(422, "One or more evidence references are unavailable to this team.")

    def notes(self, tool_key: str | None = None, borrower_key: str | None = None) -> list[dict]:
        scenario, team_id = self._context()
        return self.connection.execute(
            """select * from public.investigation_notes where team_id=%s and scenario_id=%s
               and (%s is null or tool_key=%s) and (%s is null or subject_key=%s)
               order by updated_at desc limit 200""",
            (team_id, scenario["id"], tool_key, tool_key, borrower_key, borrower_key),
        ).fetchall()

    def create_note(self, payload) -> dict:
        tool, scenario, team_id = self._tool(payload.tool_key)
        self._validate_evidence(payload.evidence_references, scenario["id"], team_id)
        row = self.connection.execute(
            """insert into public.investigation_notes
               (team_id,scenario_id,content_version_id,tool_key,subject_key,observation,evidence_references,author_user_id)
               values(%s,%s,%s,%s,%s,%s,%s,%s) returning *""",
            (team_id, scenario["id"], tool["content_version_id"], payload.tool_key, payload.subject_key,
             payload.observation, Jsonb([str(value) for value in payload.evidence_references]), self.user.id),
        ).fetchone()
        self._audit("treasury.note.created", "investigation_note", row["id"], {"tool_key": payload.tool_key})
        return row

    def update_note(self, note_id: UUID, payload) -> dict:
        scenario, team_id = self._context()
        self._validate_evidence(payload.evidence_references, scenario["id"], team_id)
        row = self.connection.execute(
            """update public.investigation_notes set observation=%s,evidence_references=%s,
                 revision=revision+1,updated_at=now() where id=%s and team_id=%s and scenario_id=%s
                 and revision=%s returning *""",
            (payload.observation, Jsonb([str(value) for value in payload.evidence_references]), note_id,
             team_id, scenario["id"], payload.expected_revision),
        ).fetchone()
        if not row:
            raise HTTPException(409, "The note changed elsewhere or is unavailable to this team.")
        self._audit("treasury.note.updated", "investigation_note", row["id"], {"revision": row["revision"]})
        return row

    def _strategy_record(self, row: dict, scenario: dict) -> dict:
        return {**row, "calculations": self.finance._calculation(scenario, row["allocations"])}

    def strategies(self) -> list[dict]:
        scenario, team_id = self._context()
        rows = self.connection.execute(
            "select * from public.treasury_strategies where team_id=%s and scenario_id=%s order by updated_at desc limit 20",
            (team_id, scenario["id"]),
        ).fetchall()
        return [self._strategy_record(row, scenario) for row in rows]

    def create_strategy(self, payload) -> dict:
        self._tool("time-turner")
        scenario, team_id = self._context()
        count = self.connection.execute(
            "select count(*)::int count from public.treasury_strategies where team_id=%s and scenario_id=%s",
            (team_id, scenario["id"]),
        ).fetchone()["count"]
        if count >= 20:
            raise HTTPException(409, "The team already has the maximum of 20 saved strategies.")
        duplicate = self.connection.execute(
            "select 1 from public.treasury_strategies where team_id=%s and scenario_id=%s and name=%s",
            (team_id, scenario["id"], payload.name),
        ).fetchone()
        if duplicate:
            raise HTTPException(409, "A strategy with this name already exists.")
        self.finance._calculation(scenario, payload.allocations)
        row = self.connection.execute(
            """insert into public.treasury_strategies
               (team_id,scenario_id,content_version_id,name,allocations,assumptions)
               values(%s,%s,%s,%s,%s,%s) returning *""",
            (team_id, scenario["id"], scenario["content_version_id"], payload.name,
             Jsonb({key: str(value) for key, value in payload.allocations.items()}), Jsonb(payload.assumptions)),
        ).fetchone()
        self._audit("treasury.strategy.created", "treasury_strategy", row["id"], {})
        return self._strategy_record(row, scenario)

    def update_strategy(self, strategy_id: UUID, payload) -> dict:
        self._tool("time-turner")
        scenario, team_id = self._context()
        self.finance._calculation(scenario, payload.allocations)
        duplicate = self.connection.execute(
            """select 1 from public.treasury_strategies where team_id=%s and scenario_id=%s
               and name=%s and id<>%s""", (team_id, scenario["id"], payload.name, strategy_id),
        ).fetchone()
        if duplicate:
            raise HTTPException(409, "A strategy with this name already exists.")
        row = self.connection.execute(
            """update public.treasury_strategies set name=%s,allocations=%s,assumptions=%s,
                 revision=revision+1,updated_at=now() where id=%s and team_id=%s and scenario_id=%s
                 and revision=%s returning *""",
            (payload.name, Jsonb({key: str(value) for key, value in payload.allocations.items()}),
             Jsonb(payload.assumptions), strategy_id, team_id, scenario["id"], payload.expected_revision),
        ).fetchone()
        if not row:
            raise HTTPException(409, "The strategy changed elsewhere or is unavailable to this team.")
        self._audit("treasury.strategy.updated", "treasury_strategy", row["id"], {"revision": row["revision"]})
        return self._strategy_record(row, scenario)

    def compare_strategies(self, ids: list[UUID]) -> dict:
        expensive_operations.check(f"{self.user.id}:strategy-compare")
        rows = {row["id"]: row for row in self.strategies() if row["id"] in ids}
        if len(rows) != len(ids):
            raise HTTPException(404, "One or more strategies are unavailable to this team.")
        ordered = [rows[value] for value in ids]
        return {"strategies": ordered, "differences": [
            {"from_strategy_id": ordered[0]["id"], "to_strategy_id": item["id"],
             "allocated_delta": item["calculations"]["total_allocated"] - ordered[0]["calculations"]["total_allocated"],
             "reserve_delta": item["calculations"]["remaining_treasury"] - ordered[0]["calculations"]["remaining_treasury"]}
            for item in ordered[1:]
        ], "future_outcomes_included": False}

    def restore_strategy(self, strategy_id: UUID, payload) -> dict:
        strategies = {row["id"]: row for row in self.strategies()}
        strategy = strategies.get(strategy_id)
        if not strategy:
            raise HTTPException(404, "Strategy not found.")
        if strategy["revision"] != payload.expected_strategy_revision:
            raise HTTPException(409, "The strategy changed elsewhere. Reload before restoring it.")
        draft = self.finance.draft(create=False)
        request = SimpleNamespace(
            allocations=strategy["allocations"],
            justification=draft["justification"] if draft else "",
            evidence_references=[UUID(value) for value in draft["evidence_references"]] if draft else [],
            expected_revision=payload.expected_draft_revision,
        )
        restored = self.finance.save_draft(request)
        self._audit("treasury.strategy.restored", "treasury_strategy", strategy_id,
                    {"draft_id": str(restored["id"]), "draft_revision": restored["revision"]})
        return restored

    def hearings(self) -> dict:
        tool, scenario, team_id = self._tool("wizengamot")
        transcripts = self.connection.execute(
            """select question_key,borrower_key,response_snapshot,evidence_references,asked_at
               from public.treasury_hearing_transcripts where team_id=%s and scenario_id=%s order by asked_at""",
            (team_id, scenario["id"]),
        ).fetchall()
        questions = [{key: value for key, value in item.items() if key not in {"answer", "evidence_ids"}}
                     for item in tool["configuration"].get("questions", []) if item.get("released", False)]
        return self._tool_data(tool, scenario, None, {"questions": questions, "transcript": transcripts})

    def ask(self, question_key: str, idempotency_key: UUID) -> dict:
        tool, scenario, team_id = self._tool("wizengamot")
        replay = self.connection.execute(
            "select * from public.treasury_hearing_transcripts where team_id=%s and idempotency_key=%s",
            (team_id, idempotency_key),
        ).fetchone()
        if replay:
            if replay["question_key"] != question_key:
                raise HTTPException(409, "This idempotency key was used for another hearing question.")
            return replay
        question = next((item for item in tool["configuration"].get("questions", []) if item["id"] == question_key), None)
        if not question or not question.get("released", False):
            raise HTTPException(404, "Hearing question not found or not released.")
        response = {"question": question["question"], "answer": question["answer"],
                    "speaker": question.get("speaker"), "provenance": "official_authored_response"}
        row = self.connection.execute(
            """insert into public.treasury_hearing_transcripts
               (team_id,scenario_id,content_version_id,question_key,borrower_key,response_snapshot,
                evidence_references,idempotency_key,asked_by) values(%s,%s,%s,%s,%s,%s,%s,%s,%s)
               on conflict(team_id,scenario_id,question_key) do update set question_key=excluded.question_key returning *""",
            (team_id, scenario["id"], tool["content_version_id"], question_key, question["borrower_key"],
             Jsonb(response), Jsonb(question.get("evidence_ids", [])), idempotency_key, self.user.id),
        ).fetchone()
        self._audit("treasury.hearing.asked", "hearing_transcript", row["id"], {"question_key": question_key})
        return row

    def audits(self) -> dict:
        tool, scenario, team_id = self._tool("ministry-audit")
        progress = self.connection.execute(
            "select * from public.treasury_audit_progress where team_id=%s and scenario_id=%s",
            (team_id, scenario["id"]),
        ).fetchall()
        items = [item for item in tool["configuration"].get("items", []) if item.get("released", False)]
        return self._tool_data(tool, scenario, None, {"items": items,
                                                       "progress": progress,
                                                       "assertions_are_verified_facts": False})

    def save_audit(self, item_key: str, payload) -> dict:
        tool, scenario, team_id = self._tool("ministry-audit")
        definition = next((item for item in tool["configuration"].get("items", []) if item["id"] == item_key), None)
        if not definition:
            raise HTTPException(404, "Audit item not found.")
        self._validate_evidence(payload.evidence_references, scenario["id"], team_id)
        if definition.get("evidence_required") and payload.response != "unreviewed" and not payload.evidence_references:
            raise HTTPException(422, "This audit finding requires an evidence reference.")
        current = self.connection.execute(
            "select revision from public.treasury_audit_progress where team_id=%s and scenario_id=%s and checklist_item_key=%s for update",
            (team_id, scenario["id"], item_key),
        ).fetchone()
        if current and payload.expected_revision != current["revision"]:
            raise HTTPException(409, "The audit item changed elsewhere. Reload before saving.")
        if not current and payload.expected_revision is not None:
            raise HTTPException(409, "The audit item does not yet have that revision.")
        row = self.connection.execute(
            """insert into public.treasury_audit_progress
               (team_id,scenario_id,content_version_id,checklist_item_key,response,finding,evidence_references,updated_by)
               values(%s,%s,%s,%s,%s,%s,%s,%s) on conflict(team_id,scenario_id,checklist_item_key) do update set
               response=excluded.response,finding=excluded.finding,evidence_references=excluded.evidence_references,
               revision=treasury_audit_progress.revision+1,updated_by=excluded.updated_by,updated_at=now() returning *""",
            (team_id, scenario["id"], tool["content_version_id"], item_key, payload.response, payload.finding,
             Jsonb([str(value) for value in payload.evidence_references]), self.user.id),
        ).fetchone()
        self._audit("treasury.audit.updated", "treasury_audit_progress", row["id"],
                    {"item_key": item_key, "revision": row["revision"]})
        return row

    def _clue_released(self, clue: dict, team_id: UUID, scenario_id: UUID) -> bool:
        if not clue.get("released", False):
            return False
        release_at = clue.get("release_at")
        if release_at:
            moment = datetime.fromisoformat(str(release_at).replace("Z", "+00:00"))
            if moment.tzinfo is None:
                moment = moment.replace(tzinfo=timezone.utc)
            if moment > datetime.now(timezone.utc):
                return False
        prerequisite = clue.get("prerequisite")
        return not prerequisite or self._policy_status(prerequisite, team_id, scenario_id) == "available"

    def clues(self) -> dict:
        tool, scenario, team_id = self._tool("snape-clues")
        receipts = {row["clue_key"]: row["read_at"] for row in self.connection.execute(
            "select clue_key,read_at from public.treasury_clue_receipts where team_id=%s and scenario_id=%s",
            (team_id, scenario["id"]),
        ).fetchall()}
        clues = [{**item, "read_at": receipts.get(item["id"])} for item in tool["configuration"].get("clues", [])
                 if self._clue_released(item, team_id, scenario["id"])]
        return self._tool_data(tool, scenario, None, {"clues": clues})

    def read_clue(self, clue_key: str, idempotency_key: UUID) -> dict:
        tool, scenario, team_id = self._tool("snape-clues")
        replay = self.connection.execute(
            "select clue_key,read_at from public.treasury_clue_receipts where team_id=%s and idempotency_key=%s",
            (team_id, idempotency_key),
        ).fetchone()
        if replay:
            if replay["clue_key"] != clue_key:
                raise HTTPException(409, "This idempotency key was used for another clue.")
            return replay
        clue = next((item for item in tool["configuration"].get("clues", []) if item["id"] == clue_key), None)
        if not clue or not self._clue_released(clue, team_id, scenario["id"]):
            raise HTTPException(404, "Clue not found or not released.")
        row = self.connection.execute(
            """insert into public.treasury_clue_receipts
               (team_id,scenario_id,content_version_id,clue_key,idempotency_key,read_by)
               values(%s,%s,%s,%s,%s,%s) on conflict(team_id,scenario_id,clue_key) do update set
               read_at=treasury_clue_receipts.read_at returning clue_key,read_at""",
            (team_id, scenario["id"], tool["content_version_id"], clue_key, idempotency_key, self.user.id),
        ).fetchone()
        receipt_id = self.connection.execute(
            "select id from public.treasury_clue_receipts where team_id=%s and scenario_id=%s and clue_key=%s",
            (team_id, scenario["id"], clue_key),
        ).fetchone()["id"]
        self._audit("treasury.clue.read", "treasury_clue_receipt", receipt_id, {"clue_key": clue_key})
        return row

    def _audit(self, action: str, resource_type: str, resource_id: UUID, metadata: dict[str, Any]) -> None:
        self.connection.execute(
            """insert into public.audit_logs(actor_user_id,action,resource_type,resource_id,metadata)
               values(%s,%s,%s,%s,%s)""",
            (self.user.id, action, resource_type, resource_id, Jsonb(metadata)),
        )
