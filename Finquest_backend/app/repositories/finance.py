from datetime import datetime, timezone
from contextlib import nullcontext
from decimal import Decimal
import json
import logging
from uuid import UUID, uuid4

import psycopg
from fastapi import HTTPException
from psycopg.types.json import Jsonb

from app.core.security import AuthenticatedUser
from app.finance.calculations import BorrowerRule, FinancialValidationError, ScenarioRule, calculate
from app.round_two.allocation_policy import (
    affordability_evaluation,
    require_active_scoring_content,
    sealing_availability,
)
from app.round_two.compliance import evaluate_compliance, financial_ranking_key
from app.round_two.financial_engine import RoundTwoFinancialError, evaluate_portfolio
from app.round3.borrowers.round2_bridge import sync_team_round2_loans
from app.services.evaluator import (
    ROUND2_SCORING_VERSION,
    compute_round2_benchmark_evaluation,
    compute_round2_evaluation,
)


logger = logging.getLogger("finquest.round2.scoring")

# Tables are never dropped at runtime: once seen, skip the per-request lookup.
_COMPETITION_SCORES_TABLE_SEEN = False


class FinanceRepository:
    def __init__(self, connection: psycopg.Connection, user: AuthenticatedUser):
        self.connection = connection
        self.user = user
        self._team_id: UUID | None = None

    def team_id(self) -> UUID:
        if self._team_id:
            return self._team_id
        row = self.connection.execute(
            """select tm.team_id from public.team_members tm join public.teams t on t.id=tm.team_id
               where tm.user_id=%s and t.status='active'""", (self.user.id,),
        ).fetchone()
        if not row:
            raise HTTPException(403, {"code": "UNAUTHORIZED", "message": "This account is not assigned to an active competition team."})
        self._team_id = row["team_id"]
        return self._team_id

    def scenario(self) -> dict:
        scenario = self.connection.execute(
            """select s.*,cv.content_key,cv.version content_version,cv.public_payload,
                      r.status round_status,r.starts_at,r.ends_at
               from public.financial_scenarios s
               join public.competition_content_versions cv on cv.id=s.content_version_id
               join public.rounds r on r.id=s.round_id
               left join public.round_runtime_controls rc on rc.round_id=r.id
               where cv.state='published' and cv.published_at<=now()
                 and r.status='open' and coalesce(rc.state,'open')='open' and (r.starts_at is null or r.starts_at<=now())
                 and (r.ends_at is null or r.ends_at>now())
               order by cv.published_at desc limit 1"""
        ).fetchone()
        if not scenario:
            raise HTTPException(403, {"code": "ROUND_NOT_AVAILABLE", "message": "Round 2 financial scenario has not been released."})
        borrowers = self.connection.execute(
            """select id,borrower_key key,display_name name,requested_amount,minimum_loan,
                      maximum_loan,dataset_id,public_context context
               from public.financial_borrowers where scenario_id=%s order by sort_order,id""",
            (scenario["id"],),
        ).fetchall()
        public_content = scenario.get("public_payload") or {}
        return {
            **scenario,
            "borrowers": borrowers,
            "schema_version": public_content.get("schema_version", "legacy"),
            "public_content": public_content,
        }

    def session(self, scenario: dict | None = None) -> dict:
        scenario = scenario or self.scenario()
        if scenario.get("schema_version") != "round2-scenario-v2":
            raise HTTPException(409, {"code": "SCENARIO_VERSION_MISMATCH", "message": "This scenario does not support official Round 2 sessions."})
        team_id = self.team_id()
        duration = int(scenario["public_content"]["financial_rules"]["round_duration_seconds"])
        row = self.connection.execute(
            "select * from public.round2_team_sessions where team_id=%s and scenario_id=%s",
            (team_id, scenario["id"]),
        ).fetchone()
        now = self.connection.execute("select now() server_now").fetchone()["server_now"]
        # Session ends_at is immutable (private.reject_round2_session_identity_change).
        # Never UPDATE ends_at — that raise becomes a misleading 503 for participants.
        # In ROUND_ACCESS_TEST_MODE, drop a lapsed session so a reopened round can mint a fresh clock.
        from app.core.config import get_settings

        round_still_open = bool(scenario.get("ends_at") and scenario["ends_at"] > now)
        if (
            row
            and get_settings().round_access_test_mode
            and round_still_open
            and now >= row["ends_at"]
            and not self.connection.execute(
                "select 1 from public.loan_contracts where team_id=%s and scenario_id=%s",
                (team_id, scenario["id"]),
            ).fetchone()
        ):
            self.connection.execute(
                "delete from public.round2_team_sessions where id=%s", (row["id"],),
            )
            row = None
        if not row:
            effective_end = scenario.get("ends_at")
            row = self.connection.execute(
                """insert into public.round2_team_sessions
                   (team_id,scenario_id,content_version_id,ends_at)
                   values(%s,%s,%s,case when %s::timestamptz is null then now()+(%s*interval '1 second')
                     else %s::timestamptz end)
                   on conflict(team_id,scenario_id) do update set team_id=excluded.team_id returning *""",
                (team_id, scenario["id"], scenario["content_version_id"], effective_end, duration, effective_end),
            ).fetchone()
            now = self.connection.execute("select now() server_now").fetchone()["server_now"]
        status = row["status"]
        if status == "active" and now >= row["ends_at"]:
            status = "expired"
            row = self.connection.execute(
                "update public.round2_team_sessions set status='expired' where id=%s returning *", (row["id"],)
            ).fetchone()
        elif status == "expired" and now < row["ends_at"]:
            # Status drifted while the stored clock is still valid — revive without touching ends_at.
            row = self.connection.execute(
                "update public.round2_team_sessions set status='active' where id=%s returning *",
                (row["id"],),
            ).fetchone()
            status = "active"
        return {**row, "status": status, "server_now": now}

    @staticmethod
    def _rule(scenario: dict) -> ScenarioRule:
        return ScenarioRule(
            treasury=Decimal(scenario["treasury_amount"]), reserve=Decimal(scenario["reserve_requirement"]),
            amount_policy=scenario["amount_policy"], allow_partial=scenario["allow_partial"],
            minimum=Decimal(scenario["minimum_loan"]),
            maximum=Decimal(scenario["maximum_loan"]) if scenario["maximum_loan"] is not None else None,
            borrowers=tuple(BorrowerRule(
                key=item["key"], requested=Decimal(item["requested_amount"]),
                minimum=Decimal(item["minimum_loan"]),
                maximum=Decimal(item["maximum_loan"]) if item["maximum_loan"] is not None else None,
            ) for item in scenario["borrowers"]),
        )

    def _calculation(self, scenario: dict, allocations: dict) -> dict:
        try:
            calculated = calculate(self._rule(scenario), allocations)
        except FinancialValidationError as exc:
            raise HTTPException(422, str(exc)) from exc
        return {
            "total_allocated": calculated["total_allocated"],
            "remaining_treasury": calculated["remaining_treasury"],
            "treasury_utilization": calculated["treasury_utilization"],
            "borrower_shortfalls": {line["borrower_key"]: line["shortfall"] for line in calculated["lines"]},
        }

    def _validate_evidence(self, references: list[UUID]) -> None:
        if not references:
            return
        count = self.connection.execute(
            """select count(distinct evidence.id)::int count from (
                 select id from public.submission_draft_files where team_id=%s
                 union all select id from public.submission_files where team_id=%s
                 union all select id from public.investigation_notes where team_id=%s
                 union all select e.id from public.treasury_evidence_catalog e
                   join public.financial_scenarios s on s.id=e.scenario_id
                   join public.competition_content_versions cv on cv.id=e.content_version_id
                   join public.rounds r on r.id=s.round_id
                   where cv.state='published' and cv.published_at<=now()
                     and r.status in ('open','closed') and (r.starts_at is null or r.starts_at<=now())
                     and (
                       coalesce(e.release_policy->>'type','round_open')='round_open'
                       or (e.release_policy->>'type'='organizer_release' and e.release_policy->>'released'='true')
                       or (e.release_policy->>'type'='scheduled' and (e.release_policy->>'release_at')::timestamptz<=now())
                       or (e.release_policy->>'type'='receipt' and exists(
                         select 1 from public.treasury_tool_receipts tr
                         join public.treasury_tool_definitions td on td.id=tr.tool_id
                         where tr.team_id=%s and tr.scenario_id=e.scenario_id
                           and td.tool_key=e.release_policy->>'tool_key'
                           and tr.action=coalesce(e.release_policy->>'action','viewed')
                       ))
                     )
               ) evidence where evidence.id=any(%s)""",
            (self.team_id(), self.team_id(), self.team_id(), self.team_id(), references),
        ).fetchone()["count"]
        if count != len(set(references)):
            raise HTTPException(422, "One or more evidence references do not belong to this team draft.")

    def draft(self, create: bool = True) -> dict | None:
        scenario = self.scenario(); team_id = self.team_id()
        draft = self.connection.execute(
            "select * from public.financial_decision_drafts where team_id=%s and scenario_id=%s",
            (team_id, scenario["id"]),
        ).fetchone()
        if not draft and create:
            draft = self.connection.execute(
                """insert into public.financial_decision_drafts(team_id,scenario_id,content_version_id)
                   values(%s,%s,%s) returning *""", (team_id, scenario["id"], scenario["content_version_id"]),
            ).fetchone()
        if not draft:
            return None
        if draft["content_version_id"] != scenario["content_version_id"]:
            raise HTTPException(409, {"code": "SCENARIO_VERSION_MISMATCH", "message": "The scenario changed after this draft began; an explicit migration is required."})
        return {**draft, "calculations": self._draft_calculation(scenario, draft["allocations"])}

    @staticmethod
    def _json_safe(value):
        return json.loads(json.dumps(value, default=str))

    @staticmethod
    def _public_borrowers(scenario: dict) -> list[dict]:
        return [item["context"] for item in scenario.get("public_content", {}).get("borrowers", [])]

    def _validate_workspace_decisions(self, scenario: dict, decisions: list[dict], final: bool = False) -> None:
        borrowers = {item["id"]: item for item in self._public_borrowers(scenario)}
        documents_by_borrower = {
            key: {doc["id"] for doc in borrower.get("documents", [])}
            for key, borrower in borrowers.items()
        }
        seen: set[str] = set()
        for decision in decisions:
            key = decision["borrower_id"]
            if key not in borrowers or key in seen:
                raise HTTPException(422, {"code": "INVALID_BORROWER", "message": f"Invalid/duplicate borrower: {key}"})
            seen.add(key)
            evidence = set(decision.get("evidence_pins", []))
            evidence.update(item["document_id"] for item in decision.get("evidence_citations", []))
            if not evidence.issubset(documents_by_borrower[key]):
                raise HTTPException(422, {"code": "INVALID_DOCUMENT", "message": "A cited document does not belong to this borrower in the published scenario."})
            if final:
                if not decision.get("saved"):
                    raise HTTPException(422, {"code": "INVALID_BORROWER", "message": f"Decision for {key} has not been sealed and saved."})
                if not decision.get("compliance_assessment"):
                    raise HTTPException(422, {"code": "INVALID_BORROWER", "message": f"Compliance assessment is required for {key}."})
                if not str(decision.get("attestation", "")).strip():
                    raise HTTPException(422, {"code": "INVALID_BORROWER", "message": f"Team attestation is required for {key}."})
                if not decision.get("rejected") and not decision.get("rate_confirmed"):
                    raise HTTPException(422, {"code": "INVALID_RATE", "message": f"Interest rate must be confirmed for {key}."})
        if final and seen != set(borrowers):
            raise HTTPException(422, {"code": "INVALID_BORROWER", "message": "Exactly six unique borrower decisions are required."})

    def save_draft(self, payload) -> dict:
        scenario = self.scenario(); team_id = self.team_id()
        scenario_version = getattr(payload, "scenario_version", None)
        if scenario_version is not None and scenario_version != scenario["content_version"]:
            raise HTTPException(409, {"code": "SCENARIO_VERSION_MISMATCH", "message": "Reload the currently published Round 2 scenario."})
        session = self.session(scenario) if scenario.get("schema_version") == "round2-scenario-v2" else None
        if session and session["status"] != "active":
            raise HTTPException(409, {"code": "ROUND_EXPIRED", "message": "The official Round 2 session has expired."})
        self._validate_evidence(payload.evidence_references)
        payload_decisions = getattr(payload, "decisions", None)
        decisions = [item.model_dump(mode="json") for item in payload_decisions] if payload_decisions is not None else None
        if decisions is not None:
            self._validate_workspace_decisions(scenario, decisions)
        # A draft is a workspace: in-progress answers and allocations must always
        # persist. Structural limits are enforced authoritatively at finalization.
        self._validate_investigation_answers(
            scenario,
            getattr(payload, "interface_state", {}),
            strict=False,
        )
        allocations = payload.allocations
        if decisions is not None:
            allocations = {item["borrower_id"]: Decimal(str(item["allocation"])) for item in decisions}
        calculations = self._draft_calculation(scenario, allocations)
        self.connection.execute("select pg_advisory_xact_lock(hashtextextended(%s,0))", (f"finance:{team_id}:{scenario['id']}",))
        existing = self.connection.execute(
            "select * from public.financial_decision_drafts where team_id=%s and scenario_id=%s for update",
            (team_id, scenario["id"]),
        ).fetchone()
        sealed = self.connection.execute(
            "select id from public.loan_contracts where team_id=%s and scenario_id=%s",
            (team_id, scenario["id"]),
        ).fetchone()
        if sealed:
            raise HTTPException(409, {"code": "ALREADY_FINALIZED", "message": "This Round 2 loan contract is sealed; its draft cannot be changed."})
        if existing and existing["content_version_id"] != scenario["content_version_id"]:
            raise HTTPException(409, {"code": "SCENARIO_VERSION_MISMATCH", "message": "The scenario version changed; this draft was not overwritten."})
        if existing and payload.expected_revision is None:
            raise HTTPException(409, {"code": "DRAFT_CONFLICT", "message": "expected_revision is required when updating an existing team draft."})
        if payload.expected_revision is not None and (not existing or existing["revision"] != payload.expected_revision):
            raise HTTPException(409, {"code": "DRAFT_CONFLICT", "message": "The team draft was updated elsewhere. Reload before saving."})
        if existing:
            saved = self.connection.execute(
                """update public.financial_decision_drafts set allocations=%s,justification=%s,
                     evidence_references=%s,decisions=coalesce(%s,decisions),interface_state=%s,
                     graph_progress=%s,last_saved_by=%s,revision=revision+1,updated_at=now() where id=%s
                   returning *""",
                (Jsonb({key: str(value) for key, value in allocations.items()}), payload.justification,
                 Jsonb([str(value) for value in payload.evidence_references]), Jsonb(decisions) if decisions is not None else None,
                 Jsonb(getattr(payload, "interface_state", {})), Jsonb(getattr(payload, "graph_progress", {})),
                 self.user.id, existing["id"]),
            ).fetchone()
        else:
            saved = self.connection.execute(
                """insert into public.financial_decision_drafts
                   (team_id,scenario_id,content_version_id,allocations,justification,evidence_references,
                    decisions,interface_state,graph_progress,last_saved_by)
                   values(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) returning *""",
                (team_id, scenario["id"], scenario["content_version_id"],
                 Jsonb({key: str(value) for key, value in allocations.items()}), payload.justification,
                 Jsonb([str(value) for value in payload.evidence_references]), Jsonb(decisions or []),
                 Jsonb(getattr(payload, "interface_state", {})), Jsonb(getattr(payload, "graph_progress", {})), self.user.id),
            ).fetchone()
        if not saved:
            return self.draft()
        # Reuse the already-loaded scenario instead of re-reading it (fewer round trips).
        return {**saved, "calculations": calculations}

    def _draft_calculation(self, scenario: dict, allocations: dict) -> dict:
        """Totals for a draft. Credit Council drafts never fail on in-progress amounts."""
        try:
            return self._calculation(scenario, allocations)
        except HTTPException:
            if scenario.get("schema_version") != "round2-scenario-v2":
                raise
        requested = {item["key"]: Decimal(str(item["requested_amount"])) for item in scenario.get("borrowers", [])}
        normalized: dict[str, Decimal] = {}
        for key, value in (allocations or {}).items():
            try:
                amount = Decimal(str(value))
            except Exception:
                amount = Decimal("0")
            normalized[key] = amount if amount.is_finite() and amount > 0 else Decimal("0")
        total = sum(normalized.values(), Decimal("0"))
        treasury = Decimal(str(scenario["treasury_amount"]))
        return {
            "total_allocated": total,
            "remaining_treasury": treasury - total,
            "treasury_utilization": Decimal("0") if treasury == 0 else total / treasury,
            "borrower_shortfalls": {key: requested.get(key, Decimal("0")) - normalized.get(key, Decimal("0")) for key in requested},
        }

    @staticmethod
    def _validate_investigation_answers(scenario: dict, interface_state: dict, strict: bool = True) -> None:
        """Validate persisted participant answers without evaluating hidden truth.

        ``strict=False`` (draft autosave) still rejects malformed structure and
        unknown questions, but tolerates in-progress values (e.g. a half-typed
        number) so one answer can never block the whole draft from saving.
        """
        if not isinstance(interface_state, dict):
            raise HTTPException(422, {"code": "INVALID_INVESTIGATION_ANSWER", "message": "Interface state must be an object."})
        game_state = interface_state.get("game_state")
        if game_state is None:
            return
        if not isinstance(game_state, dict) or not isinstance(game_state.get("borrowers", {}), dict):
            raise HTTPException(422, {"code": "INVALID_INVESTIGATION_ANSWER", "message": "Investigation state is malformed."})
        questions = scenario.get("public_content", {}).get("investigation_question_bank", [])
        question_map = {str(item["id"]): item for item in questions}
        borrower_map = game_state.get("borrowers", {})
        for borrower_key, borrower_state in borrower_map.items():
            if not isinstance(borrower_state, dict):
                raise HTTPException(422, {"code": "INVALID_INVESTIGATION_ANSWER", "message": "Borrower investigation state is malformed."})
            answers = borrower_state.get("investigationAnswers", {})
            if not isinstance(answers, dict):
                raise HTTPException(422, {"code": "INVALID_INVESTIGATION_ANSWER", "message": "Investigation answers must be an object."})
            for question_id, answer in answers.items():
                question = question_map.get(str(question_id))
                if not question or question.get("borrower_id") != borrower_key:
                    raise HTTPException(422, {"code": "INVALID_INVESTIGATION_ANSWER", "message": "Unknown investigation question."})
                value = str(answer)
                validation = question.get("validation", {})
                if len(value) > int(validation.get("maximum_length", 1000)):
                    raise HTTPException(422, {"code": "INVALID_INVESTIGATION_ANSWER", "message": f"Answer for {question_id} is too long."})
                answer_type = question.get("answer_type")
                allowed = validation.get("allowed_values")
                if not strict:
                    continue
                if allowed and value and value not in set(map(str, allowed)):
                    raise HTTPException(422, {"code": "INVALID_INVESTIGATION_ANSWER", "message": f"Answer for {question_id} is not allowed."})
                if answer_type == "numeric" and value:
                    try:
                        numeric = Decimal(value)
                    except Exception as exc:
                        raise HTTPException(422, {"code": "INVALID_INVESTIGATION_ANSWER", "message": f"Answer for {question_id} must be numeric."}) from exc
                    if numeric < Decimal(str(validation.get("minimum", numeric))) or numeric > Decimal(str(validation.get("maximum", numeric))):
                        raise HTTPException(422, {"code": "INVALID_INVESTIGATION_ANSWER", "message": f"Answer for {question_id} is outside the allowed range."})

    def contract(self, contract_id: UUID | None = None) -> dict | None:
        team_id = self.team_id()
        where = "c.id=%s and c.team_id=%s" if contract_id else "c.team_id=%s order by c.finalized_at desc limit 1"
        params = (contract_id, team_id) if contract_id else (team_id,)
        # LEFT JOIN so a valid contract is still readable when a baseline row is missing.
        # Callers that require a baseline must check baseline_id explicitly.
        contract = self.connection.execute(
            f"select c.*,b.id baseline_id from public.loan_contracts c "
            f"left join public.round3_financial_baselines b on b.source_contract_id=c.id "
            f"where {where}",
            params,
        ).fetchone()
        if not contract:
            return None
        lines = self.connection.execute(
            """select l.borrower_id,fb.borrower_key,l.requested_amount,l.approved_amount,l.shortfall,
                      l.decision,l.annual_interest_rate,l.duration_months,l.participant_calculations,
                      l.authoritative_calculations,l.compliance_assessment,l.evidence_citations,l.attestation
               from public.loan_contract_lines l join public.financial_borrowers fb on fb.id=l.borrower_id
               where l.contract_id=%s order by fb.sort_order,fb.id""", (contract["id"],),
        ).fetchall()
        return {**contract, "lines": lines}

    def _replay_finalized_contract(self, contract_id, team_id: UUID) -> dict:
        """Idempotent finalize replay: retry score, heal Round 3 assignments, return receipt."""
        score_status = self._retry_round2_score(contract_id, team_id)
        sync_result = sync_team_round2_loans(self.connection, team_id)
        contract = self.contract(contract_id)
        if not contract:
            raise HTTPException(
                503,
                {"code": "SERVICE_UNAVAILABLE", "message": "The finalized Round 2 contract could not be reloaded."},
            )
        return {
            **contract,
            "score_persistence_status": score_status,
            "round3_assignment_sync": sync_result,
        }

    def finalize(self, payload) -> dict:
        team_id = self.team_id()
        replay = self.connection.execute("select id from public.loan_contracts where team_id=%s and idempotency_key=%s", (team_id, payload.idempotency_key)).fetchone()
        if replay:
            return self._replay_finalized_contract(replay["id"], team_id)
        scenario = self.scenario()
        self.connection.execute("select pg_advisory_xact_lock(hashtextextended(%s,0))", (f"finance-finalize:{team_id}:{scenario['id']}",))
        replay = self.connection.execute("select id from public.loan_contracts where team_id=%s and idempotency_key=%s", (team_id, payload.idempotency_key)).fetchone()
        if replay:
            return self._replay_finalized_contract(replay["id"], team_id)
        sealed = self.connection.execute(
            "select id from public.loan_contracts where team_id=%s and scenario_id=%s", (team_id, scenario["id"]),
        ).fetchone()
        if sealed:
            raise HTTPException(409, {"code": "ALREADY_FINALIZED", "message": "This Round 2 contract has already been finalized."})
        draft = self.connection.execute("select * from public.financial_decision_drafts where team_id=%s and scenario_id=%s for update", (team_id, scenario["id"])).fetchone()
        if not draft:
            raise HTTPException(409, {"code": "DRAFT_CONFLICT", "message": "Save a Round 2 draft before finalizing."})
        if draft["revision"] != payload.expected_revision:
            raise HTTPException(409, {"code": "DRAFT_CONFLICT", "message": "The team draft changed before finalization. Reload and review it."})
        if draft["content_version_id"] != scenario["content_version_id"]:
            raise HTTPException(409, {"code": "SCENARIO_VERSION_MISMATCH", "message": "The draft scenario version is no longer active."})
        if scenario.get("schema_version") == "round2-scenario-v2":
            return self._finalize_credit_council(payload, scenario, draft)
        if "justification" in scenario["required_submission_fields"] and not draft["justification"].strip():
            raise HTTPException(422, "A textual justification is required.")
        self._validate_evidence([UUID(value) for value in draft["evidence_references"]])
        calculation = calculate(self._rule(scenario), draft["allocations"])
        contract = self.connection.execute(
            """insert into public.loan_contracts
               (team_id,scenario_id,content_version_id,draft_revision,idempotency_key,currency_unit,
                treasury_amount,total_allocated,remaining_treasury,treasury_utilization,justification,evidence_references)
               values(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) returning *""",
            (team_id, scenario["id"], scenario["content_version_id"], draft["revision"], payload.idempotency_key,
             scenario["currency_unit"], scenario["treasury_amount"], calculation["total_allocated"],
             calculation["remaining_treasury"], calculation["treasury_utilization"], draft["justification"],
             Jsonb(draft["evidence_references"])),
        ).fetchone()
        borrowers = {item["key"]: item for item in scenario["borrowers"]}
        exposures: dict[str, str] = {}
        for line in calculation["lines"]:
            borrower = borrowers[line["borrower_key"]]
            self.connection.execute(
                """insert into public.loan_contract_lines
                   (contract_id,borrower_id,scenario_id,requested_amount,approved_amount,shortfall)
                   values(%s,%s,%s,%s,%s,%s)""",
                (contract["id"], borrower["id"], scenario["id"], line["requested_amount"],
                 line["approved_amount"], line["shortfall"]),
            )
            exposures[str(borrower["id"])] = str(line["approved_amount"])
        baseline = self.connection.execute(
            """insert into public.round3_financial_baselines
               (team_id,source_contract_id,scenario_id,content_version_id,ruleset_version,
                treasury_amount,total_allocated,remaining_treasury,exposures)
               values(%s,%s,%s,%s,%s,%s,%s,%s,%s) returning id""",
            (team_id, contract["id"], scenario["id"], scenario["content_version_id"], scenario["ruleset_version"],
             scenario["treasury_amount"], calculation["total_allocated"], calculation["remaining_treasury"], Jsonb(exposures)),
        ).fetchone()
        self.connection.execute(
            """insert into public.audit_logs(actor_user_id,action,resource_type,resource_id,metadata)
               values(%s,'round2_contract_finalized','loan_contract',%s,%s)""",
            (self.user.id, contract["id"], Jsonb({"scenario_id": str(scenario["id"]), "content_version_id": str(scenario["content_version_id"]), "evaluation_status": "pending"})),
        )
        score_result = self._persist_round2_score(
            team_id=team_id,
            round_id=scenario["round_id"],
            portfolio_evaluation=None,
            compliance_evaluation=None,
            treasury_amount=scenario["treasury_amount"],
            total_allocated=calculation["total_allocated"],
            remaining_treasury=calculation["remaining_treasury"],
        )
        sync_result = sync_team_round2_loans(self.connection, team_id)
        if not sync_result.get("synced"):
            raise HTTPException(
                500,
                {"code": "HANDOFF_SYNC_FAILED", "message": "Round 2 finalized but Round 3 borrower assignment sync failed."},
            )
        return {**contract, "baseline_id": baseline["id"], "score_persistence_status": score_result["status"],
                "round3_assignment_sync": sync_result,
                "lines": [
            {"borrower_id": borrowers[line["borrower_key"]]["id"], **line} for line in calculation["lines"]
        ]}

    def _persist_round2_score(
        self,
        *,
        team_id: UUID,
        round_id: UUID,
        portfolio_evaluation: dict | None,
        compliance_evaluation: dict | None,
        treasury_amount,
        total_allocated,
        remaining_treasury,
        benchmark_evaluation: dict | None = None,
        persist_public_score: bool = True,
        persist_competition_score: bool = True,
    ) -> dict:
        transaction = getattr(self.connection, "transaction", None)
        try:
            savepoint = transaction() if callable(transaction) else nullcontext()
            with savepoint:
                r2_points, breakdown = compute_round2_evaluation(
                    portfolio_evaluation=portfolio_evaluation,
                    compliance_evaluation=compliance_evaluation,
                    treasury_amount=treasury_amount,
                    total_allocated=total_allocated,
                    remaining_treasury=remaining_treasury,
                    benchmark_evaluation=benchmark_evaluation,
                )
                global _COMPETITION_SCORES_TABLE_SEEN
                if persist_competition_score and not _COMPETITION_SCORES_TABLE_SEEN:
                    has_comp_scores = self.connection.execute(
                        "select to_regclass('public.competition_round_scores') as tbl"
                    ).fetchone()
                    _COMPETITION_SCORES_TABLE_SEEN = bool(has_comp_scores and has_comp_scores["tbl"])
                write_competition = persist_competition_score and _COMPETITION_SCORES_TABLE_SEEN
                if persist_public_score:
                    self.connection.execute(
                        """insert into public.scores(team_id, round_id, automated_score, updated_at)
                           values(%s, %s, %s, now())
                           on conflict(team_id, round_id) do update set
                             automated_score = excluded.automated_score,
                             updated_at = now()""",
                        (team_id, round_id, r2_points),
                    )
                if write_competition:
                    self.connection.execute(
                        """insert into public.competition_round_scores
                           (team_id, round_number, points, is_placeholder, source, notes, updated_at)
                           values (%s, 2, %s, false, 'round2_automated_evaluator', %s, now())
                           on conflict (team_id, round_number) do update set
                             points = excluded.points,
                             is_placeholder = false,
                             source = excluded.source,
                             notes = excluded.notes,
                             updated_at = now()""",
                        (team_id, r2_points,
                         f"Finalized Round 2 Credit Council score ({ROUND2_SCORING_VERSION})"),
                    )
            return {"status": "saved", "points": r2_points, "breakdown": breakdown}
        except Exception:
            logger.exception(
                "Round 2 score persistence failed; contract finalization remains retryable",
                extra={"team_id": str(team_id), "round_id": str(round_id),
                       "scoring_version": ROUND2_SCORING_VERSION},
            )
            return {"status": "pending_retry", "points": None, "breakdown": None}

    def _retry_round2_score(self, contract_id: UUID, team_id: UUID) -> str | None:
        """Retry a missing/new-ruleset score during an idempotent finalize replay.

        Historical contracts are deliberately ignored: only contracts whose
        stored private evaluation declares the current scoring version may be
        upserted by this recovery path.
        """
        try:
            row = self.connection.execute(
                """select c.portfolio_evaluation,c.treasury_amount,c.total_allocated,
                          c.remaining_treasury,s.round_id,e.compliance_evaluation,
                          e.scoring_evaluation
                   from public.loan_contracts c
                   join public.financial_scenarios s on s.id=c.scenario_id
                   left join private.round2_contract_evaluations e on e.contract_id=c.id
                   where c.id=%s and c.team_id=%s""",
                (contract_id, team_id),
            ).fetchone()
            if not row:
                return None
            scoring = row.get("scoring_evaluation") if isinstance(row, dict) else None
            if not isinstance(scoring, dict) or scoring.get("scoring_version") != ROUND2_SCORING_VERSION:
                return None
            public_score_exists = bool(self.connection.execute(
                "select 1 from public.scores where team_id=%s and round_id=%s",
                (team_id, row["round_id"]),
            ).fetchone())
            has_comp_scores = self.connection.execute(
                "select to_regclass('public.competition_round_scores') as tbl"
            ).fetchone()
            competition_table_exists = bool(has_comp_scores and has_comp_scores["tbl"])
            competition_score_exists = (
                bool(self.connection.execute(
                    "select 1 from public.competition_round_scores where team_id=%s and round_number=2",
                    (team_id,),
                ).fetchone())
                if competition_table_exists else True
            )
            if public_score_exists and competition_score_exists:
                return "saved"
            result = self._persist_round2_score(
                portfolio_evaluation=row.get("portfolio_evaluation"),
                compliance_evaluation=row.get("compliance_evaluation"),
                treasury_amount=row.get("treasury_amount"),
                total_allocated=row.get("total_allocated"),
                remaining_treasury=row.get("remaining_treasury"),
                benchmark_evaluation=(scoring.get("benchmark_evaluation") if isinstance(scoring, dict) else None),
                team_id=team_id,
                round_id=row["round_id"],
                persist_public_score=not public_score_exists,
                persist_competition_score=(
                    competition_table_exists and not competition_score_exists
                ),
            )
            return result["status"]
        except Exception:
            logger.exception("Round 2 score recovery failed", extra={"contract_id": str(contract_id)})
            return "pending_retry"

    def _finalize_credit_council(self, payload, scenario: dict, draft: dict) -> dict:
        team_id = self.team_id()
        session = self.session(scenario)
        if session["status"] == "finalized":
            raise HTTPException(409, {"code": "ALREADY_FINALIZED", "message": "This Round 2 contract has already been finalized."})
        if session["status"] != "active":
            raise HTTPException(409, {"code": "ROUND_EXPIRED", "message": "The official Round 2 session has expired."})
        public = scenario["public_content"]
        # Hard gate, checked first: only content published for the active
        # 40/40/20 scorer may be sealed. Nothing is written on refusal.
        private_payload = self._private_payload(scenario)
        require_active_scoring_content(
            public, private_payload, (str(item["id"]) for item in self._public_borrowers(scenario)),
        )
        decisions = draft.get("decisions") or []
        self._validate_workspace_decisions(scenario, decisions, final=True)
        try:
            portfolio = evaluate_portfolio(self._public_borrowers(scenario), decisions, public["financial_rules"])
        except RoundTwoFinancialError as exc:
            message = str(exc)
            if "treasury" in message:
                code = "TREASURY_EXCEEDED"
            elif "interest rate" in message:
                code = "INVALID_RATE"
            elif "duration" in message:
                code = "INVALID_DURATION"
            else:
                code = "INVALID_ALLOCATION"
            raise HTTPException(422, {"code": code, "message": message}) from exc
        # Payment burden above the published ceiling is a soft, scored risk signal
        # under the active policy: it is recorded, never a finalization blocker.
        affordability = affordability_evaluation(
            portfolio,
            public["financial_rules"],
            blocks_finalization=False,
        )
        compliance = evaluate_compliance(decisions, private_payload["organizer_truth"])
        benchmark = compute_round2_benchmark_evaluation(
            decisions=decisions,
            borrowers=public["borrowers"],
            organizer_benchmarks=private_payload["organizer_benchmarks"],
            organizer_truth=private_payload["organizer_truth"],
        )
        final_score, score_breakdown = compute_round2_evaluation(
            portfolio_evaluation=self._json_safe(portfolio),
            compliance_evaluation=compliance,
            treasury_amount=scenario["treasury_amount"],
            total_allocated=portfolio["total_allocated"],
            remaining_treasury=portfolio["remaining_treasury"],
            benchmark_evaluation=benchmark,
        )
        scoring = {
            "scoring_version": ROUND2_SCORING_VERSION,
            "policy_version": public["scoring_policy"]["version"],
            "content_policy_version": public["scoring_policy"]["version"],
            "affordability_evaluation": affordability,
            "final_score": final_score,
            "benchmark_evaluation": benchmark,
            "score_breakdown": score_breakdown,
            "ranking_key": [str(value) for value in financial_ranking_key(portfolio, compliance)],
            "organizer_approval_required_for_compliance_precedence": True,
        }
        contract_id = uuid4()
        receipt_code = f"R2-{str(contract_id)[:8].upper()}"
        total = portfolio["total_allocated"]
        treasury = Decimal(str(scenario["treasury_amount"]))
        utilization = Decimal("0") if treasury == 0 else Decimal(str(total)) / treasury
        contract = self.connection.execute(
            """insert into public.loan_contracts
               (id,team_id,scenario_id,content_version_id,draft_revision,idempotency_key,currency_unit,
                treasury_amount,total_allocated,remaining_treasury,treasury_utilization,justification,
                evidence_references,schema_version,ruleset_version,receipt_code,participant_decisions,portfolio_evaluation)
               values(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) returning *""",
            (contract_id, team_id, scenario["id"], scenario["content_version_id"], draft["revision"],
             payload.idempotency_key, scenario["currency_unit"], treasury, total,
             portfolio["remaining_treasury"], utilization, draft["justification"], Jsonb(draft["evidence_references"]),
             "round2-contract-v1", scenario["ruleset_version"], receipt_code, Jsonb(decisions),
             Jsonb(self._json_safe(portfolio))),
        ).fetchone()
        # Decisions use Credit Council public ids (e.g. "elara"); DB rows are keyed by borrower_key.
        db_borrowers = {item["key"]: item for item in scenario["borrowers"]}
        decision_map = {item["borrower_id"]: item for item in decisions}
        calculation_map = {item["borrower_id"]: item for item in portfolio["lines"]}
        exposures: dict[str, str] = {}
        response_lines: list[dict] = []
        line_params: list = []
        for key, decision in decision_map.items():
            borrower = db_borrowers.get(key)
            if borrower is None:
                raise HTTPException(
                    422,
                    {"code": "INVALID_BORROWER", "message": f"Unknown borrower decision key: {key}"},
                )
            calculation = calculation_map[key]
            approved = Decimal(str(decision["allocation"]))
            line = {
                "contract_id": contract_id, "borrower_id": borrower["id"], "scenario_id": scenario["id"],
                "requested_amount": borrower["requested_amount"], "approved_amount": approved,
                "shortfall": Decimal(str(borrower["requested_amount"])) - approved,
                "decision": calculation["decision"],
                "annual_interest_rate": decision.get("annual_interest_rate"),
                "duration_months": decision.get("duration_months"),
                "participant_calculations": decision.get("manual_calculations", {}),
                "authoritative_calculations": self._json_safe(calculation),
                "compliance_assessment": decision.get("compliance_assessment"),
                "evidence_citations": decision.get("evidence_citations", []),
                "attestation": decision.get("attestation", ""),
            }
            line_params.extend((
                line["contract_id"], line["borrower_id"], line["scenario_id"], line["requested_amount"],
                line["approved_amount"], line["shortfall"], line["decision"], line["annual_interest_rate"],
                line["duration_months"], Jsonb(line["participant_calculations"]),
                Jsonb(line["authoritative_calculations"]), line["compliance_assessment"],
                Jsonb(line["evidence_citations"]), line["attestation"],
            ))
            exposures[str(borrower["id"])] = str(approved)
            response_lines.append({**line, "borrower_key": key})
        # One round trip for all six lines (the database may be far away).
        self.connection.execute(
            """insert into public.loan_contract_lines
               (contract_id,borrower_id,scenario_id,requested_amount,approved_amount,shortfall,decision,
                annual_interest_rate,duration_months,participant_calculations,authoritative_calculations,
                compliance_assessment,evidence_citations,attestation)
               values """ + ",".join(["(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)"] * len(response_lines)),
            tuple(line_params),
        )
        baseline = self.connection.execute(
            """insert into public.round3_financial_baselines
               (team_id,source_contract_id,scenario_id,content_version_id,ruleset_version,
                treasury_amount,total_allocated,remaining_treasury,exposures)
               values(%s,%s,%s,%s,%s,%s,%s,%s,%s) returning id""",
            (team_id, contract_id, scenario["id"], scenario["content_version_id"], scenario["ruleset_version"],
             treasury, total, portfolio["remaining_treasury"], Jsonb(exposures)),
        ).fetchone()
        # Private evaluation, session status and audit entry in a single round trip.
        self.connection.execute(
            """with evaluation as (
                 insert into private.round2_contract_evaluations
                   (contract_id,compliance_evaluation,scoring_evaluation) values(%s,%s,%s)
               ), finalized_session as (
                 update public.round2_team_sessions set status='finalized' where team_id=%s and scenario_id=%s
               )
               insert into public.audit_logs(actor_user_id,action,resource_type,resource_id,metadata)
               values(%s,'round2_contract_finalized','loan_contract',%s,%s)""",
            (contract_id, Jsonb(compliance), Jsonb(scoring), team_id, scenario["id"],
             self.user.id, contract_id, Jsonb({"scenario_id": str(scenario["id"]),
             "content_version_id": str(scenario["content_version_id"]), "ruleset_version": scenario["ruleset_version"]})),
        )
        score_result = self._persist_round2_score(
            team_id=team_id,
            round_id=scenario["round_id"],
            portfolio_evaluation=self._json_safe(portfolio),
            compliance_evaluation=compliance,
            treasury_amount=treasury,
            total_allocated=total,
            remaining_treasury=portfolio["remaining_treasury"],
            benchmark_evaluation=benchmark,
        )
        # Unlock only actually funded borrowers for Round 3 in the same transaction.
        sync_result = sync_team_round2_loans(self.connection, team_id)
        if not sync_result.get("synced"):
            raise HTTPException(
                500,
                {
                    "code": "HANDOFF_SYNC_FAILED",
                    "message": "Round 2 finalized but Round 3 borrower assignment sync failed.",
                },
            )
        return {**contract, "baseline_id": baseline["id"], "lines": response_lines,
                "score_persistence_status": score_result["status"],
                "round3_assignment_sync": sync_result}

    def _private_payload(self, scenario: dict) -> dict | None:
        row = self.connection.execute(
            "select private_payload from private.competition_content_private where content_version_id=%s",
            (scenario["content_version_id"],),
        ).fetchone()
        return row["private_payload"] if row else None

    def bootstrap(self) -> dict:
        scenario = self.scenario()
        session = self.session(scenario)
        draft = self.draft(create=True)
        sealing = None
        if scenario.get("schema_version") == "round2-scenario-v2":
            sealing = sealing_availability(
                scenario["public_content"],
                self._private_payload(scenario),
                (str(item["id"]) for item in self._public_borrowers(scenario)),
            )
        return {
            "schema_version": "round2-bootstrap-v1",
            "scenario": scenario,
            "session": session,
            "draft": draft,
            "contract": self.contract(),
            "sealing": sealing,
        }

    def handoff(self) -> dict:
        contract = self.contract()
        if not contract:
            raise HTTPException(404, {"code": "ROUND_NOT_AVAILABLE", "message": "No finalized Round 2 contract exists."})
        # Heal assignments for contracts finalized before sync was wired into finalize.
        sync_result = sync_team_round2_loans(self.connection, self.team_id())
        if contract.get("baseline_id") is None:
            logger.warning(
                "Round 2 handoff contract missing financial baseline",
                extra={"contract_id": str(contract["id"]), "team_id": str(contract["team_id"])},
            )
        scenario = self.connection.execute(
            """select cv.version,fb.borrower_key,fb.display_name,fb.id borrower_uuid
               from public.financial_scenarios fs join public.competition_content_versions cv on cv.id=fs.content_version_id
               join public.financial_borrowers fb on fb.scenario_id=fs.id where fs.id=%s order by fb.sort_order""",
            (contract["scenario_id"],),
        ).fetchall()
        metadata = {row["borrower_uuid"]: row for row in scenario}
        borrowers = []
        for line in contract["lines"]:
            authoritative = line.get("authoritative_calculations") or {}
            row = metadata[line["borrower_id"]]
            allocated = line["approved_amount"]
            total_repayment = authoritative.get("total_repayment", allocated)
            borrowers.append({
                "borrowerId": row["borrower_key"], "borrowerName": row["display_name"],
                "decision": line["decision"], "allocatedAmount": allocated,
                "annualInterestRate": line.get("annual_interest_rate"), "durationMonths": line.get("duration_months"),
                "monthlyInstalment": authoritative.get("monthly_instalment", "0"),
                "totalInterest": authoritative.get("total_interest", "0"),
                "totalRepayment": total_repayment,
                "outstandingBalance": total_repayment if Decimal(str(allocated or 0)) > 0 else "0",
                "adjustedPD": authoritative.get("adjusted_pd_percent", "0"),
                "LGD": authoritative.get("lgd_percent", "0"), "ECL": authoritative.get("ecl", "0"),
                "expectedNetProfit": authoritative.get("expected_net_profit", "0"),
            })
        evaluation = contract.get("portfolio_evaluation") or {}
        treasury = Decimal(str(contract["treasury_amount"]))
        allocated_total = Decimal(str(contract["total_allocated"]))
        remaining = Decimal(str(contract["remaining_treasury"]))
        return {
            "schemaVersion": "round2-handoff-v1", "teamId": contract["team_id"],
            "round2SubmissionId": contract["id"], "scenarioVersion": scenario[0]["version"],
            "rulesetVersion": contract["ruleset_version"], "totalAllocated": contract["total_allocated"],
            "remainingTreasury": contract["remaining_treasury"],
            "round2MaxAllocation": contract["treasury_amount"],
            "unusedRound2Allocation": remaining,
            "approvedBorrowerCount": evaluation.get("approved_borrower_count", 0),
            "rejectedBorrowerCount": evaluation.get("rejected_borrower_count", 0),
            "finalizedAt": contract["finalized_at"], "borrowers": borrowers,
            # Convenience for Round 3 consumers: unused lending capacity cannot exceed the R2 cap.
            "round3CarryForwardHint": {
                "previousRemainingLiquiditySource": "crisis_opening.unrestricted_cash",
                "unusedRound2Allocation": str(remaining),
                "formula": "opening_liquidity = previous_remaining + (round2_max_allocation - total_allocated)",
                "reconciles": treasury == allocated_total + remaining,
            },
            "round3AssignmentSync": sync_result,
            "baselinePresent": contract.get("baseline_id") is not None,
        }

    def results_after_release(self) -> dict:
        contract = self.contract()
        if not contract or not contract.get("receipt_code"):
            raise HTTPException(404, {"code": "ROUND_NOT_AVAILABLE", "message": "No finalized Round 2 result exists for this team."})
        publication = self.connection.execute(
            """select published_at from public.results_publications
               where status='published' and published_at is not null and published_at >= %s
               order by published_at desc limit 1""", (contract["finalized_at"],),
        ).fetchone()
        if not publication:
            raise HTTPException(403, {"code": "ROUND_NOT_AVAILABLE", "message": "Round 2 results have not been released."})
        evaluation = self.connection.execute(
            """select compliance_evaluation,scoring_evaluation
               from private.round2_contract_evaluations where contract_id=%s""", (contract["id"],),
        ).fetchone()
        if not evaluation:
            raise HTTPException(503, {"code": "SERVICE_UNAVAILABLE", "message": "The released Round 2 evaluation is unavailable."})
        compliance_private = evaluation["compliance_evaluation"] or {}
        compliance_public = {
            "correct_classifications": sum(
                1 for item in (compliance_private.get("borrowers") or [])
                if item.get("assessment_correct")
            ),
            "total_classifications": len(compliance_private.get("borrowers") or []),
            "prohibited_financing_violations": compliance_private.get(
                "prohibited_financing_violations", 0
            ),
        }
        scoring_private = evaluation["scoring_evaluation"] or {}
        breakdown_private = scoring_private.get("score_breakdown") or {}
        breakdown_public = {
            key: value for key, value in breakdown_private.items()
            if key != "benchmark_evaluation"
        }
        scoring_public = {
            "scoring_version": scoring_private.get("scoring_version"),
            "final_score": scoring_private.get("final_score"),
            "score_breakdown": breakdown_public,
        }
        return {
            "schema_version": "round2-results-v1", "released_at": publication["published_at"],
            "receipt_code": contract["receipt_code"],
            "portfolio_evaluation": contract.get("portfolio_evaluation") or {},
            "compliance_evaluation": compliance_public,
            "scoring_evaluation": scoring_public,
        }
