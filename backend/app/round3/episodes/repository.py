"""PostgreSQL episode store. Private columns stay behind the service role."""

from __future__ import annotations

from contextlib import contextmanager
from decimal import Decimal
from uuid import UUID, uuid4, uuid5

import psycopg
from fastapi import HTTPException
from psycopg.errors import UniqueViolation
from psycopg.types.json import Jsonb

from app.core.security import AuthenticatedUser
from app.round3.borrowers.money import money, text_money
from app.round3.borrowers.round2_bridge import ROUND2_KEY_TO_ROUND3_ID
from app.round3.episodes.engine import EpisodeRun
from app.round3.episodes.service import FundedContract

RECOVERY_NAMESPACE = UUID("c2a4d6e8-1b30-4f57-9a68-0d1e2f3a4b5c")


def route_status_from_truth(truth: dict | None, round2_key: str) -> str:
    """restricted / clear only when organizer truth says so explicitly; otherwise unknown."""
    if not isinstance(truth, dict):
        return "unknown"
    entry = truth.get(round2_key)
    if not isinstance(entry, dict):
        return "unknown"
    value = entry.get("prohibitedRouteExists")
    if value is True:
        return "restricted"
    if value is False:
        return "clear"
    return "unknown"


def default_reason_from_private(truth: dict | None, benchmarks: dict | None, round2_key: str) -> str | None:
    """Why a funded loan defaults in Round 3, from explicit organizer data only.

    restricted_route: organizer truth marks the funded route as prohibited.
    not_creditworthy: the organizer benchmark lends this borrower 0 G.
    Missing data never invents a default (the negotiation runs normally).
    """
    if route_status_from_truth(truth, round2_key) == "restricted":
        return "restricted_route"
    entry = benchmarks.get(round2_key) if isinstance(benchmarks, dict) else None
    principal = entry.get("principal_galleons") if isinstance(entry, dict) else None
    if principal is not None:
        try:
            if Decimal(str(principal)) == 0:
                return "not_creditworthy"
        except Exception:
            return None
    return None


def _loads(value, default):
    if value is None:
        return default
    return value


class PostgresEpisodeStore:
    def __init__(self, connection: psycopg.Connection, user: AuthenticatedUser) -> None:
        self.connection = connection
        self.user = user
        self._team_id: UUID | None = None

    def team_id(self) -> UUID:
        if self._team_id:
            return self._team_id
        row = self.connection.execute(
            """select tm.team_id from public.team_members tm
               join public.teams t on t.id = tm.team_id
               where tm.user_id = %s and t.status = 'active'""",
            (self.user.id,),
        ).fetchone()
        if not row:
            raise HTTPException(403, "This account is not assigned to an active competition team.")
        self._team_id = row["team_id"]
        return self._team_id

    @contextmanager
    def transaction(self):
        with self.connection.transaction():
            yield

    def lock(self, borrower_id: str) -> None:
        self.connection.execute(
            "select pg_advisory_xact_lock(hashtextextended(%s, 0))",
            (f"round3-episode:{self.team_id()}:{borrower_id}",),
        )

    def funded_contracts(self) -> list[FundedContract]:
        contract = self.connection.execute(
            """select id, content_version_id from public.loan_contracts
               where team_id = %s
               order by finalized_at desc
               limit 1""",
            (self.team_id(),),
        ).fetchone()
        if not contract:
            return []
        private = self._private_payload(contract.get("content_version_id"))
        truth = private.get("organizer_truth") if isinstance(private, dict) else None
        benchmarks = private.get("organizer_benchmarks") if isinstance(private, dict) else None
        rows = self.connection.execute(
            """select l.id as line_id, l.approved_amount, l.decision, l.annual_interest_rate,
                      l.duration_months, l.authoritative_calculations, fb.borrower_key
               from public.loan_contract_lines l
               join public.financial_borrowers fb
                 on fb.id = l.borrower_id and fb.scenario_id = l.scenario_id
               where l.contract_id = %s
               order by fb.sort_order, fb.borrower_key""",
            (contract["id"],),
        ).fetchall()
        funded: list[FundedContract] = []
        for row in rows:
            if str(row.get("decision") or "").upper() != "APPROVED":
                continue
            borrower_id = ROUND2_KEY_TO_ROUND3_ID.get(str(row["borrower_key"]))
            if borrower_id is None:
                continue
            principal = money(row["approved_amount"] or 0)
            if principal <= 0:
                continue
            authoritative = row.get("authoritative_calculations") or {}
            if not isinstance(authoritative, dict):
                authoritative = {}
            from app.round3.episodes.formula import payments_received

            funded.append(FundedContract(
                borrower_id=borrower_id,
                contract_id=contract["id"],
                principal=principal,
                annual_interest_rate=Decimal(str(row.get("annual_interest_rate") or 0)),
                duration_months=row.get("duration_months"),
                payments_received=payments_received(authoritative),
                route_status=route_status_from_truth(truth, str(row["borrower_key"])),
                default_reason=default_reason_from_private(truth, benchmarks, str(row["borrower_key"])),
            ))
        return funded

    def _private_payload(self, content_version_id) -> dict | None:
        """Private Round 2 organizer data for the contract's own content version, if present."""
        if content_version_id is None:
            return None
        row = self.connection.execute(
            "select private_payload from private.competition_content_private where content_version_id = %s",
            (content_version_id,),
        ).fetchone()
        payload = row.get("private_payload") if row else None
        return payload if isinstance(payload, dict) else None

    def funded_contract(self, borrower_id: str) -> FundedContract | None:
        for contract in self.funded_contracts():
            if contract.borrower_id == borrower_id:
                return contract
        return None

    def load(self, borrower_id: str) -> EpisodeRun | None:
        row = self.connection.execute(
            """select * from public.round3_episode_runs
               where team_id = %s and borrower_id = %s
               for update""",
            (self.team_id(), borrower_id),
        ).fetchone()
        if row is None:
            return None
        events = self.connection.execute(
            """select seq, event_type, payload, created_at
               from public.round3_episode_events
               where episode_id = %s
               order by seq""",
            (row["id"],),
        ).fetchall()
        return _row_to_run(row, events)

    def save(self, run: EpisodeRun) -> None:
        if run.team_id != self.team_id():
            raise HTTPException(403, "This negotiation belongs to another team.")
        self.connection.execute(
            """insert into public.round3_episode_runs (
                 id, team_id, borrower_id, round2_contract_id, scenario_version, episode_script_version,
                 current_state, active_branch, asked_question_ids, chosen_b1_option, chosen_b2_option,
                 trust, pressure, flags, hidden_choice_used, ending_type, ending_position, recovery_ratio,
                 initial_outstanding, recovery_capacity, recovered_amount, remaining_outstanding,
                 principal, annual_interest_rate, accrued_interest, payments_received, calculation,
                 public_history, completion_timestamp, cash_credited, compatibility_score, capacity_version
               ) values (
                 %s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s
               )
               on conflict (team_id, borrower_id) do update set
                 current_state = excluded.current_state,
                 active_branch = excluded.active_branch,
                 asked_question_ids = excluded.asked_question_ids,
                 chosen_b1_option = excluded.chosen_b1_option,
                 chosen_b2_option = excluded.chosen_b2_option,
                 trust = excluded.trust,
                 pressure = excluded.pressure,
                 flags = excluded.flags,
                 hidden_choice_used = excluded.hidden_choice_used,
                 ending_type = excluded.ending_type,
                 ending_position = excluded.ending_position,
                 recovery_ratio = excluded.recovery_ratio,
                 recovered_amount = excluded.recovered_amount,
                 remaining_outstanding = excluded.remaining_outstanding,
                 calculation = excluded.calculation,
                 public_history = excluded.public_history,
                 completion_timestamp = excluded.completion_timestamp,
                 cash_credited = excluded.cash_credited,
                 compatibility_score = excluded.compatibility_score,
                 capacity_version = excluded.capacity_version,
                 updated_at = now()
               where round3_episode_runs.current_state <> 'SETTLED'
                  or excluded.current_state = 'SETTLED'""",
            (
                run.episode_id, run.team_id, run.borrower_id, run.round2_contract_id,
                run.scenario_version, run.episode_script_version, run.current_state, run.active_branch,
                Jsonb(run.asked_question_ids), run.chosen_b1_option, run.chosen_b2_option,
                run.trust, run.pressure, Jsonb(sorted(run.flags)), run.hidden_choice_used,
                run.ending_type, run.ending_position, run.recovery_ratio,
                run.initial_outstanding, run.recovery_capacity, run.recovered_amount, run.remaining_outstanding,
                run.principal, run.annual_interest_rate, run.accrued_interest, run.payments_received,
                Jsonb(run.calculation), Jsonb(run.history), run.completion_timestamp,
                run.cash_credited, run.compatibility_score, run.capacity_version,
            ),
        )
        existing = self.connection.execute(
            "select coalesce(max(seq), 0) as seq from public.round3_episode_events where episode_id = %s",
            (run.episode_id,),
        ).fetchone()
        start = int(existing["seq"]) if existing else 0
        for event in run.events:
            if int(event["seq"]) <= start:
                continue
            self.connection.execute(
                """insert into public.round3_episode_events (episode_id, team_id, seq, event_type, payload)
                   values (%s,%s,%s,%s,%s)""",
                (run.episode_id, run.team_id, event["seq"], event["event_type"], Jsonb(event["payload"])),
            )

    def credit(self, run: EpisodeRun) -> None:
        if run.cash_credited or run.recovered_amount is None:
            return
        if money(run.recovered_amount) == 0:
            return  # a default credits nothing; no receipt or ledger line is written
        amount = money(run.recovered_amount)
        self.connection.execute(
            "select pg_advisory_xact_lock(hashtextextended(%s, 0))",
            (f"round3-liquidity:{run.team_id}",),
        )
        row = self.connection.execute(
            """select gs.id as session_id, gs.state_revision, st.unrestricted_cash,
                      st.unallocated_round2_reserve, st.committed_liquidity
               from public.round3_game_sessions gs
               join public.round3_financial_states st on st.session_id = gs.id
               where gs.team_id = %s
               for update""",
            (run.team_id,),
        ).fetchone()
        if row is None:
            raise HTTPException(409, {
                "code": "TREASURY_SESSION_MISSING",
                "message": "The Round 3 treasury session has not been activated for your team. "
                           "Open the Round 3 dashboard once the organizers have released the crisis scenario, then settle again.",
            })
        before = money(row["unrestricted_cash"])
        after = money(before + amount)
        receipt_id = uuid4()
        idempotency_key = uuid5(RECOVERY_NAMESPACE, f"episode-recovery:{run.episode_id}")
        metadata = {
            "team_id": str(run.team_id),
            "transaction_type": "borrower_recovery",
            "borrower_id": run.borrower_id,
            "episode_id": str(run.episode_id),
            "immediate_payment": text_money(amount),
            "future_commitment": "0.0000",
            "payout_policy": "immediate_100",
        }
        try:
            self.connection.execute(
                """insert into public.round3_action_receipts(
                     id, session_id, team_id, idempotency_key, expected_revision, resulting_revision,
                     action_plan, before_state, after_state, actor_user_id)
                   values (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
                (
                    receipt_id, row["session_id"], run.team_id, idempotency_key,
                    row["state_revision"], row["state_revision"] + 1,
                    Jsonb([{"kind": "episode_recovery", "borrower_id": run.borrower_id}]),
                    Jsonb({"unrestricted_cash": text_money(before)}),
                    Jsonb({"unrestricted_cash": text_money(after), "future_commitment": "0.0000"}),
                    self.user.id,
                ),
            )
        except UniqueViolation as exc:
            raise HTTPException(409, "This recovery was already credited.") from exc
        revised = self.connection.execute(
            """update public.round3_game_sessions
               set state_revision = state_revision + 1, updated_at = now()
               where id = %s and team_id = %s and state_revision = %s""",
            (row["session_id"], run.team_id, row["state_revision"]),
        )
        if revised.rowcount != 1:
            raise HTTPException(409, "Treasury state changed. Refresh before settling again.")
        credited = self.connection.execute(
            """update public.round3_financial_states
               set unrestricted_cash = unrestricted_cash + %s, updated_at = now()
               where session_id = %s""",
            (amount, row["session_id"]),
        )
        if credited.rowcount != 1:
            raise HTTPException(409, "Round 3 treasury session has not been initialized.")
        self.connection.execute(
            """insert into public.round3_financial_ledger_entries(
                 session_id, receipt_id, action_index, entry_type, resource_key, amount, direction, metadata)
               values (%s,%s,0,'borrower_recovery',%s,%s,'credit',%s)""",
            (row["session_id"], receipt_id, run.borrower_id, amount, Jsonb(metadata)),
        )

    def bank_cash(self) -> Decimal | None:
        row = self.connection.execute(
            """select st.unrestricted_cash
               from public.round3_game_sessions gs
               join public.round3_financial_states st on st.session_id = gs.id
               where gs.team_id = %s""",
            (self.team_id(),),
        ).fetchone()
        if row is None:
            return None
        return money(row["unrestricted_cash"])


def _row_to_run(row, events) -> EpisodeRun:
    history = _loads(row["public_history"], [])
    flags = _loads(row["flags"], [])
    asked = _loads(row["asked_question_ids"], [])
    calculation = _loads(row["calculation"], {})
    return EpisodeRun(
        episode_id=row["id"],
        team_id=row["team_id"],
        borrower_id=row["borrower_id"],
        round2_contract_id=row["round2_contract_id"],
        scenario_version=row["scenario_version"],
        episode_script_version=row["episode_script_version"],
        current_state=row["current_state"],
        active_branch=row["active_branch"],
        asked_question_ids=list(asked),
        chosen_b1_option=row["chosen_b1_option"],
        chosen_b2_option=row["chosen_b2_option"],
        trust=int(row["trust"]),
        pressure=int(row["pressure"]),
        flags=set(flags),
        hidden_choice_used=bool(row["hidden_choice_used"]),
        ending_type=row["ending_type"],
        ending_position=None if row["ending_position"] is None else Decimal(str(row["ending_position"])),
        recovery_ratio=None if row["recovery_ratio"] is None else Decimal(str(row["recovery_ratio"])),
        initial_outstanding=money(row["initial_outstanding"]),
        recovery_capacity=money(row["recovery_capacity"]),
        recovered_amount=None if row["recovered_amount"] is None else money(row["recovered_amount"]),
        remaining_outstanding=None if row["remaining_outstanding"] is None else money(row["remaining_outstanding"]),
        principal=money(row["principal"]),
        annual_interest_rate=Decimal(str(row["annual_interest_rate"])),
        accrued_interest=money(row["accrued_interest"]),
        payments_received=money(row["payments_received"]),
        calculation=calculation,
        history=list(history),
        events=[
            {
                "seq": item["seq"],
                "event_type": item["event_type"],
                "payload": item["payload"],
                "created_at": item["created_at"].isoformat() if hasattr(item["created_at"], "isoformat") else item["created_at"],
            }
            for item in events
        ],
        completion_timestamp=row["completion_timestamp"],
        cash_credited=bool(row["cash_credited"]),
        compatibility_score=None if row["compatibility_score"] is None else money(row["compatibility_score"]),
        capacity_version=row.get("capacity_version") or "",
    )
