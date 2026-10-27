from decimal import Decimal
from uuid import UUID

import psycopg
from fastapi import HTTPException
from psycopg.types.json import Jsonb

from app.core.security import AuthenticatedUser
from app.finance.calculations import BorrowerRule, FinancialValidationError, ScenarioRule, calculate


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
            raise HTTPException(403, "This account is not assigned to an active competition team.")
        self._team_id = row["team_id"]
        return self._team_id

    def scenario(self) -> dict:
        scenario = self.connection.execute(
            """select s.*,cv.content_key,cv.version content_version,r.status round_status,r.starts_at,r.ends_at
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
            raise HTTPException(403, "Round 2 financial scenario has not been released.")
        borrowers = self.connection.execute(
            """select id,borrower_key key,display_name name,requested_amount,minimum_loan,
                      maximum_loan,dataset_id,public_context context
               from public.financial_borrowers where scenario_id=%s order by sort_order,id""",
            (scenario["id"],),
        ).fetchall()
        return {**scenario, "borrowers": borrowers}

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
            raise HTTPException(409, "The scenario changed after this draft began; an explicit migration is required.")
        return {**draft, "calculations": self._calculation(scenario, draft["allocations"])}

    def save_draft(self, payload) -> dict:
        scenario = self.scenario(); team_id = self.team_id()
        self._validate_evidence(payload.evidence_references)
        self._calculation(scenario, payload.allocations)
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
            raise HTTPException(409, "This Round 2 loan contract is sealed; its draft cannot be changed.")
        if existing and existing["content_version_id"] != scenario["content_version_id"]:
            raise HTTPException(409, "The scenario version changed; this draft was not overwritten.")
        if existing and payload.expected_revision is None:
            raise HTTPException(409, "expected_revision is required when updating an existing team draft.")
        if payload.expected_revision is not None and (not existing or existing["revision"] != payload.expected_revision):
            raise HTTPException(409, "The team draft was updated elsewhere. Reload before saving.")
        if existing:
            self.connection.execute(
                """update public.financial_decision_drafts set allocations=%s,justification=%s,
                     evidence_references=%s,revision=revision+1,updated_at=now() where id=%s""",
                (Jsonb({key: str(value) for key, value in payload.allocations.items()}), payload.justification,
                 Jsonb([str(value) for value in payload.evidence_references]), existing["id"]),
            )
        else:
            self.connection.execute(
                """insert into public.financial_decision_drafts
                   (team_id,scenario_id,content_version_id,allocations,justification,evidence_references)
                   values(%s,%s,%s,%s,%s,%s)""",
                (team_id, scenario["id"], scenario["content_version_id"],
                 Jsonb({key: str(value) for key, value in payload.allocations.items()}), payload.justification,
                 Jsonb([str(value) for value in payload.evidence_references])),
            )
        return self.draft()

    def contract(self, contract_id: UUID | None = None) -> dict | None:
        team_id = self.team_id()
        where = "c.id=%s and c.team_id=%s" if contract_id else "c.team_id=%s order by c.finalized_at desc limit 1"
        params = (contract_id, team_id) if contract_id else (team_id,)
        contract = self.connection.execute(f"select c.*,b.id baseline_id from public.loan_contracts c join public.round3_financial_baselines b on b.source_contract_id=c.id where {where}", params).fetchone()
        if not contract:
            return None
        lines = self.connection.execute(
            """select l.borrower_id,fb.borrower_key,l.requested_amount,l.approved_amount,l.shortfall
               from public.loan_contract_lines l join public.financial_borrowers fb on fb.id=l.borrower_id
               where l.contract_id=%s order by fb.sort_order,fb.id""", (contract["id"],),
        ).fetchall()
        return {**contract, "lines": lines}

    def finalize(self, payload) -> dict:
        team_id = self.team_id()
        replay = self.connection.execute("select id from public.loan_contracts where team_id=%s and idempotency_key=%s", (team_id, payload.idempotency_key)).fetchone()
        if replay:
            return self.contract(replay["id"])
        scenario = self.scenario()
        self.connection.execute("select pg_advisory_xact_lock(hashtextextended(%s,0))", (f"finance-finalize:{team_id}:{scenario['id']}",))
        replay = self.connection.execute("select id from public.loan_contracts where team_id=%s and idempotency_key=%s", (team_id, payload.idempotency_key)).fetchone()
        if replay:
            return self.contract(replay["id"])
        draft = self.connection.execute("select * from public.financial_decision_drafts where team_id=%s and scenario_id=%s for update", (team_id, scenario["id"])).fetchone()
        if not draft:
            raise HTTPException(409, "Save a Round 2 draft before finalizing.")
        if draft["revision"] != payload.expected_revision:
            raise HTTPException(409, "The team draft changed before finalization. Reload and review it.")
        if draft["content_version_id"] != scenario["content_version_id"]:
            raise HTTPException(409, "The draft scenario version is no longer active.")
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
        return {**contract, "baseline_id": baseline["id"], "lines": [
            {"borrower_id": borrowers[line["borrower_key"]]["id"], **line} for line in calculation["lines"]
        ]}
