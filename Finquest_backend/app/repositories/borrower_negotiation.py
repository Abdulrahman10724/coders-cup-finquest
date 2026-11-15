"""PostgreSQL adapter for borrower negotiation.

The request connection owns the transaction. This store only reads and writes
the team resolved from team_members. It never trusts a client-supplied team id.
"""

from contextlib import contextmanager
from datetime import datetime
from decimal import Decimal
from uuid import UUID, uuid4, uuid5

import psycopg
from fastapi import HTTPException
from psycopg.errors import UniqueViolation
from psycopg.types.json import Jsonb

from app.core.security import AuthenticatedUser
from app.round3.borrowers.catalog import BORROWERS_BY_ID
from app.round3.borrowers.models import (
    Agreement,
    CounterOffer,
    FormalOffer,
    LoanOverride,
    Message,
    NegotiationTurn,
    QuestionRecord,
    ScheduledPayment,
    ScoreRecord,
    ScoringWeights,
    Session,
)
from app.round3.borrowers.money import money, text_money

RECOVERY_NAMESPACE = UUID("6f0c2e1a-7b44-4c1e-9a1d-0c5e8a1b2d33")


class PostgresBorrowerStore:
    def __init__(self, connection: psycopg.Connection, user: AuthenticatedUser):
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
            (f"borrower-negotiation:{self.team_id()}:{borrower_id}",),
        )

    def assigned_ids(self) -> list[str]:
        rows = self.connection.execute(
            """select borrower_id from public.round3_borrower_assignments
               where team_id = %s order by borrower_id""",
            (self.team_id(),),
        ).fetchall()
        return [row["borrower_id"] for row in rows]

    def is_assigned(self, borrower_id: str) -> bool:
        row = self.connection.execute(
            """select 1 from public.round3_borrower_assignments
               where team_id = %s and borrower_id = %s""",
            (self.team_id(), borrower_id),
        ).fetchone()
        return row is not None

    def weights(self) -> ScoringWeights | None:
        row = self.connection.execute(
            """select financial_recovery, deal_quality, negotiation_effectiveness
               from public.round3_borrower_scoring_weights where weight_key = 'default'"""
        ).fetchone()
        if row is None:
            return None
        return ScoringWeights(
            financial_recovery=money(row["financial_recovery"]),
            deal_quality=money(row["deal_quality"]),
            negotiation_effectiveness=money(row["negotiation_effectiveness"]),
        )

    def loan_override(self, borrower_id: str) -> LoanOverride | None:
        row = self.connection.execute(
            """select outstanding_balance, original_disbursed_amount
               from public.round3_team_loan_overrides
               where team_id = %s and borrower_id = %s""",
            (self.team_id(), borrower_id),
        ).fetchone()
        if row is None:
            return None
        disbursed = row["original_disbursed_amount"]
        return LoanOverride(money(row["outstanding_balance"]), None if disbursed is None else money(disbursed))

    def save_override(self, borrower_id: str, outstanding, disbursed) -> None:
        self.connection.execute(
            """insert into public.round3_team_loan_overrides
                 (team_id, borrower_id, outstanding_balance, original_disbursed_amount, source)
               values (%s, %s, %s, %s, 'round2_import')
               on conflict (team_id, borrower_id) do update set
                 outstanding_balance = excluded.outstanding_balance,
                 original_disbursed_amount = excluded.original_disbursed_amount,
                 source = 'round2_import', updated_at = now()""",
            (self.team_id(), borrower_id, outstanding, disbursed),
        )

    def load(self, borrower_id: str) -> Session | None:
        row = self.connection.execute(
            """select * from public.round3_borrower_sessions
               where team_id = %s and borrower_id = %s""",
            (self.team_id(), borrower_id),
        ).fetchone()
        if row is None:
            return None
        session_id = row["id"]
        messages = self.connection.execute(
            """select seq, sender, kind, body, choice_id, question_id, payload, created_at
               from public.round3_borrower_messages where session_id = %s order by seq""",
            (session_id,),
        ).fetchall()
        questions = self.connection.execute(
            """select question_id, answer, disclosed from public.round3_borrower_questions
               where session_id = %s order by asked_at, question_id""",
            (session_id,),
        ).fetchall()
        offer = self.connection.execute(
            "select * from public.round3_borrower_offers where session_id = %s", (session_id,),
        ).fetchone()
        counter = self.connection.execute(
            "select * from public.round3_borrower_counteroffers where session_id = %s", (session_id,),
        ).fetchone()
        turns = self.connection.execute(
            """select turn_number, choice_id, choice_text, borrower_reply, outcome
               from public.round3_borrower_negotiation_turns where session_id = %s order by turn_number""",
            (session_id,),
        ).fetchall()
        agreement = self.connection.execute(
            "select * from public.round3_borrower_agreements where session_id = %s", (session_id,),
        ).fetchone()
        payments = self.connection.execute(
            """select sequence_no, amount, due_date from public.round3_borrower_scheduled_payments
               where session_id = %s order by sequence_no""",
            (session_id,),
        ).fetchall()
        score = self.connection.execute(
            "select * from public.round3_borrower_scores where session_id = %s", (session_id,),
        ).fetchone()
        decisions = self.connection.execute(
            "select action_key from public.round3_borrower_decisions where session_id = %s",
            (session_id,),
        ).fetchall()
        return Session(
            session_id=session_id,
            team_id=row["team_id"],
            borrower_id=row["borrower_id"],
            status=row["status"],
            scene_id=row["scene_id"],
            trust=row["trust"],
            resistance=row["resistance"],
            disclosure=row["disclosure"],
            settlement_willingness=row["settlement_willingness"],
            investigation_closed=row["investigation_closed"],
            greeting_sent_at=row["greeting_sent_at"],
            offer_submitted_at=row["offer_submitted_at"],
            closed_at=row["closed_at"],
            narrative_ending=row["narrative_ending"],
            messages=[
                Message(
                    seq=item["seq"], sender=item["sender"], kind=item["kind"], body=item["body"],
                    choice_id=item["choice_id"], question_id=item["question_id"],
                    payload=item["payload"] or {}, created_at=item["created_at"], persisted=True,
                )
                for item in messages
            ],
            questions=[
                QuestionRecord(item["question_id"], item["answer"], item["disclosed"], persisted=True)
                for item in questions
            ],
            decision_keys={item["action_key"] for item in decisions},
            offer=None if offer is None else FormalOffer(
                money(offer["total_repayment"]), money(offer["immediate_payment"]),
                money(offer["installment_amount"]), offer["installment_count"],
                offer["first_payment_date"], offer["decision"], persisted=True,
            ),
            counteroffer=None if counter is None else CounterOffer(
                money(counter["total_repayment"]), money(counter["immediate_payment"]),
                money(counter["installment_amount"]), counter["installment_count"],
                counter["first_payment_date"], counter["message"], persisted=True,
            ),
            turns=[
                NegotiationTurn(
                    item["turn_number"], item["choice_id"], item["choice_text"],
                    item["borrower_reply"], item["outcome"], persisted=True,
                )
                for item in turns
            ],
            agreement=None if agreement is None else Agreement(
                agreement["source"], money(agreement["total_repayment"]),
                money(agreement["immediate_payment"]), agreement["narrative_ending"], persisted=True,
            ),
            payments=[
                ScheduledPayment(item["sequence_no"], money(item["amount"]), item["due_date"], persisted=True)
                for item in payments
            ],
            score=None if score is None else ScoreRecord(
                money(score["financial_recovery"]), money(score["deal_quality"]),
                money(score["negotiation_effectiveness"]), money(score["final_score"]),
                money(score["collected_cash"]), money(score["committed_recovery"]),
                score["breakdown"], persisted=True,
            ),
            persisted=True,
        )

    def save(self, session: Session) -> None:
        if session.team_id != self.team_id():
            raise HTTPException(403, "This conversation belongs to another team.")
        questions_asked = len(session.questions)
        turns_used = len(session.turns)
        if session.persisted:
            self.connection.execute(
                """update public.round3_borrower_sessions set
                     status=%s, scene_id=%s, trust=%s, resistance=%s, disclosure=%s,
                     settlement_willingness=%s, questions_asked=%s, investigation_closed=%s,
                     negotiation_turns_used=%s, narrative_ending=%s, greeting_sent_at=%s,
                     offer_submitted_at=%s, closed_at=%s, updated_at=now()
                   where id=%s and team_id=%s""",
                (
                    session.status, session.scene_id, session.trust, session.resistance, session.disclosure,
                    session.settlement_willingness, questions_asked, session.investigation_closed, turns_used,
                    session.narrative_ending, session.greeting_sent_at, session.offer_submitted_at,
                    session.closed_at, session.session_id, session.team_id,
                ),
            )
        else:
            self.connection.execute(
                """insert into public.round3_borrower_sessions (
                     id, team_id, borrower_id, status, scene_id, trust, resistance, disclosure,
                     settlement_willingness, questions_asked, investigation_closed, negotiation_turns_used,
                     narrative_ending, greeting_sent_at, offer_submitted_at, closed_at
                   ) values (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
                (
                    session.session_id, session.team_id, session.borrower_id, session.status, session.scene_id,
                    session.trust, session.resistance, session.disclosure, session.settlement_willingness,
                    questions_asked, session.investigation_closed, turns_used, session.narrative_ending,
                    session.greeting_sent_at, session.offer_submitted_at, session.closed_at,
                ),
            )
            session.persisted = True
        for message in session.messages:
            if message.persisted:
                continue
            self.connection.execute(
                """insert into public.round3_borrower_messages
                     (session_id, team_id, seq, sender, kind, body, choice_id, question_id, payload, created_at)
                   values (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
                (
                    session.session_id, session.team_id, message.seq, message.sender, message.kind, message.body,
                    message.choice_id, message.question_id, Jsonb(message.payload or {}),
                    message.created_at or datetime.now(),
                ),
            )
            message.persisted = True
        for question in session.questions:
            if question.persisted:
                continue
            self.connection.execute(
                """insert into public.round3_borrower_questions
                     (session_id, team_id, question_id, answer, disclosed)
                   values (%s,%s,%s,%s,%s)""",
                (session.session_id, session.team_id, question.question_id, question.answer, Jsonb(question.disclosed)),
            )
            question.persisted = True
        for key in sorted(session.decision_keys):
            self.connection.execute(
                """insert into public.round3_borrower_decisions (session_id, action_key)
                   values (%s,%s) on conflict (session_id, action_key) do nothing""",
                (session.session_id, key),
            )
        if session.offer is not None and not session.offer.persisted:
            offer = session.offer
            self.connection.execute(
                """insert into public.round3_borrower_offers (
                     session_id, team_id, total_repayment, immediate_payment, installment_amount,
                     installment_count, first_payment_date, decision
                   ) values (%s,%s,%s,%s,%s,%s,%s,%s)""",
                (
                    session.session_id, session.team_id, offer.total, offer.immediate, offer.installment_amount,
                    offer.installment_count, offer.first_payment_date, offer.decision,
                ),
            )
            offer.persisted = True
        if session.counteroffer is not None and not session.counteroffer.persisted:
            counter = session.counteroffer
            self.connection.execute(
                """insert into public.round3_borrower_counteroffers (
                     session_id, team_id, total_repayment, immediate_payment, installment_amount,
                     installment_count, first_payment_date, message
                   ) values (%s,%s,%s,%s,%s,%s,%s,%s)""",
                (
                    session.session_id, session.team_id, counter.total, counter.immediate, counter.installment_amount,
                    counter.installment_count, counter.first_payment_date, counter.message,
                ),
            )
            counter.persisted = True
        for turn in session.turns:
            if turn.persisted:
                continue
            self.connection.execute(
                """insert into public.round3_borrower_negotiation_turns (
                     session_id, team_id, turn_number, choice_id, choice_text, borrower_reply, outcome
                   ) values (%s,%s,%s,%s,%s,%s,%s)""",
                (
                    session.session_id, session.team_id, turn.turn_number, turn.choice_id,
                    turn.choice_text, turn.borrower_reply, turn.outcome,
                ),
            )
            turn.persisted = True
        if session.agreement is not None and not session.agreement.persisted:
            agreement = session.agreement
            self._credit_recovery(session)
            self.connection.execute(
                """insert into public.round3_borrower_agreements (
                     session_id, team_id, borrower_id, source, total_repayment, immediate_payment, narrative_ending
                   ) values (%s,%s,%s,%s,%s,%s,%s)""",
                (
                    session.session_id, session.team_id, session.borrower_id, agreement.source,
                    agreement.total, agreement.immediate, agreement.narrative_ending,
                ),
            )
            agreement.persisted = True
        for payment in session.payments:
            if payment.persisted:
                continue
            self.connection.execute(
                """insert into public.round3_borrower_scheduled_payments
                     (session_id, team_id, sequence_no, amount, due_date)
                   values (%s,%s,%s,%s,%s)""",
                (session.session_id, session.team_id, payment.sequence_no, payment.amount, payment.due_date),
            )
            payment.persisted = True
        if session.score is not None and not session.score.persisted:
            score = session.score
            self.connection.execute(
                """insert into public.round3_borrower_scores (
                     session_id, team_id, borrower_id, financial_recovery, deal_quality,
                     negotiation_effectiveness, final_score, collected_cash, committed_recovery, breakdown
                   ) values (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
                (
                    session.session_id, session.team_id, session.borrower_id, score.financial_recovery,
                    score.deal_quality, score.negotiation_effectiveness, score.final_score,
                    score.collected_cash, score.committed_recovery, Jsonb(score.breakdown),
                ),
            )
            score.persisted = True

    def shared_liquidity(self) -> dict | None:
        row = self._open_financial_state(lock=False)
        if row is None:
            return None
        available = money(row["unrestricted_cash"]) + money(row["unallocated_round2_reserve"]) - money(row["committed_liquidity"])
        return {
            "available_liquidity": text_money(available),
            "unrestricted_cash": text_money(money(row["unrestricted_cash"])),
        }

    def _open_financial_state(self, *, lock: bool):
        locking = " for update of sess, st" if lock else ""
        return self.connection.execute(
            f"""select sess.id as session_id, sess.state_revision,
                      st.unrestricted_cash, st.unallocated_round2_reserve, st.committed_liquidity
               from public.round3_game_sessions sess
               join public.round3_financial_states st on st.session_id = sess.id
               join public.round3_crisis_scenarios sc on sc.id = sess.scenario_id
               join public.competition_content_versions cv on cv.id = sc.id
               join public.rounds r on r.id = sc.round_id
               left join public.round_runtime_controls rc on rc.round_id = r.id
               where sess.team_id = %s and sess.turn_status = 'open'
                 and cv.state = 'published' and cv.published_at <= now()
                 and r.status = 'open' and coalesce(rc.state, 'open') = 'open'
                 and (r.starts_at is null or r.starts_at <= now())
                 and (r.ends_at is null or r.ends_at > now())
               order by cv.published_at desc
               limit 1{locking}""",
            (self.team_id(),),
        ).fetchone()

    def _credit_recovery(self, session: Session) -> None:
        """Credit only the immediate payment. Future instalments stay a memo."""
        agreement = session.agreement
        if agreement is None:
            return
        immediate = money(agreement.immediate)
        future = money(sum((payment.amount for payment in session.payments), Decimal("0")))
        self.connection.execute(
            "select pg_advisory_xact_lock(hashtextextended(%s, 0))",
            (f"round3-liquidity:{session.team_id}",),
        )
        row = self._open_financial_state(lock=True)
        if row is None:
            raise HTTPException(404, "Round 3 session has not been initialized.")
        if session.team_id != self.team_id():
            raise HTTPException(403, "This conversation belongs to another team.")
        # Ledger Archive sale softens recovery efficiency (delayed exclusive agreements).
        from app.round3.asset_relationships import apply_recovery_efficiency

        sold_keys = {
            str(item["asset_key"])
            for item in self.connection.execute(
                """select a.asset_key
                   from public.round3_asset_sales s
                   join public.round3_liquidation_assets a on a.id = s.asset_id
                   where s.team_id = %s""",
                (session.team_id,),
            ).fetchall()
        }
        credited_immediate = apply_recovery_efficiency(immediate, sold_keys)
        before = money(row["unrestricted_cash"])
        after = money(before + credited_immediate)
        available_before = before + money(row["unallocated_round2_reserve"]) - money(row["committed_liquidity"])
        receipt_id = uuid4()
        idempotency_key = uuid5(RECOVERY_NAMESPACE, f"borrower-recovery:{session.session_id}")
        metadata = {
            "team_id": str(session.team_id),
            "transaction_type": "borrower_recovery",
            "borrower_id": session.borrower_id,
            "agreement_session_id": str(session.session_id),
            "immediate_payment": format(immediate, "f"),
            "credited_immediate_payment": format(credited_immediate, "f"),
            "archive_efficiency_applied": credited_immediate != immediate,
            "future_commitment": format(future, "f"),
            "collected_cash": format(credited_immediate, "f"),
        }
        before_state = {
            "unrestricted_cash": format(before, "f"),
            "available_liquidity": format(available_before, "f"),
        }
        after_state = {
            "unrestricted_cash": format(after, "f"),
            "available_liquidity": format(available_before + credited_immediate, "f"),
            "future_commitment": format(future, "f"),
        }
        try:
            self.connection.execute(
                """insert into public.round3_action_receipts(
                     id, session_id, team_id, idempotency_key, expected_revision, resulting_revision,
                     action_plan, before_state, after_state, actor_user_id)
                   values (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
                (
                    receipt_id, row["session_id"], session.team_id, idempotency_key,
                    row["state_revision"], row["state_revision"] + 1,
                    Jsonb([{"kind": "borrower_recovery", "borrower_id": session.borrower_id}]),
                    Jsonb(before_state), Jsonb(after_state), self.user.id,
                ),
            )
            revised = self.connection.execute(
                """update public.round3_game_sessions
                   set state_revision = state_revision + 1, updated_at = now()
                   where id = %s and team_id = %s and state_revision = %s""",
                (row["session_id"], session.team_id, row["state_revision"]),
            )
            if revised.rowcount != 1:
                raise HTTPException(409, "State has changed; refresh before confirming this agreement.")
            credited = self.connection.execute(
                """update public.round3_financial_states
                   set unrestricted_cash = unrestricted_cash + %s, updated_at = now()
                   where session_id = %s""",
                (credited_immediate, row["session_id"]),
            )
            if credited.rowcount != 1:
                raise HTTPException(404, "Round 3 session has not been initialized.")
            self.connection.execute(
                """insert into public.round3_financial_ledger_entries(
                     session_id, receipt_id, action_index, entry_type, resource_key, amount, direction, metadata)
                   values (%s,%s,0,'borrower_recovery',%s,%s,'credit',%s)""",
                (row["session_id"], receipt_id, session.borrower_id, credited_immediate, Jsonb(metadata)),
            )
            if future > 0:
                self.connection.execute(
                    """insert into public.round3_financial_ledger_entries(
                         session_id, receipt_id, action_index, entry_type, resource_key, amount, direction, metadata)
                       values (%s,%s,1,'borrower_recovery_commitment',%s,%s,'memo',%s)""",
                    (
                        row["session_id"], receipt_id, session.borrower_id, future,
                        Jsonb({**metadata, "counts_as_collected_cash": False}),
                    ),
                )
        except UniqueViolation as exc:
            raise HTTPException(409, "This recovery was already credited.") from exc


class ConnectionOverrides:
    """Admin-side target for import_round2_loan."""

    def __init__(self, connection: psycopg.Connection):
        self.connection = connection

    def set_override(self, team_id: UUID, borrower_id: str, outstanding, disbursed) -> None:
        if borrower_id not in BORROWERS_BY_ID:
            raise HTTPException(404, "That borrower cannot be imported.")
        self.connection.execute(
            """insert into public.round3_team_loan_overrides
                 (team_id, borrower_id, outstanding_balance, original_disbursed_amount, source)
               values (%s,%s,%s,%s,'round2_import')
               on conflict (team_id, borrower_id) do update set
                 outstanding_balance = excluded.outstanding_balance,
                 original_disbursed_amount = excluded.original_disbursed_amount,
                 source = 'round2_import', updated_at = now()""",
            (team_id, borrower_id, outstanding, disbursed),
        )


def list_negotiation_records(connection: psycopg.Connection) -> list[dict]:
    rows = connection.execute(
        """select s.team_id, t.name as team_name, s.borrower_id, b.name as borrower_name,
                  s.status, s.narrative_ending, s.questions_asked, s.negotiation_turns_used,
                  o.total_repayment as offered_total, o.decision as offer_decision,
                  a.source as agreement_source, a.total_repayment, a.immediate_payment,
                  sc.final_score, sc.financial_recovery, sc.deal_quality, sc.negotiation_effectiveness,
                  sc.collected_cash, sc.committed_recovery
           from public.round3_borrower_sessions s
           join public.teams t on t.id = s.team_id
           join public.round3_borrowers b on b.borrower_id = s.borrower_id
           left join public.round3_borrower_offers o on o.session_id = s.id
           left join public.round3_borrower_agreements a on a.session_id = s.id
           left join public.round3_borrower_scores sc on sc.session_id = s.id
           order by t.name, b.sort_order"""
    ).fetchall()
    return [dict(row) for row in rows]


def assign_borrower(connection: psycopg.Connection, team_id: UUID, borrower_id: str) -> None:
    if borrower_id not in BORROWERS_BY_ID:
        raise HTTPException(404, "That borrower is not part of this round.")
    team = connection.execute("select id from public.teams where id = %s", (team_id,)).fetchone()
    if team is None:
        raise HTTPException(404, "That team does not exist.")
    connection.execute(
        """insert into public.round3_borrower_assignments (team_id, borrower_id)
           values (%s, %s) on conflict do nothing""",
        (team_id, borrower_id),
    )
