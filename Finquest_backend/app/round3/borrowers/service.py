"""Borrower negotiation use-cases. Routes stay thin; this module enforces every limit."""

from datetime import datetime, timedelta, timezone
from decimal import Decimal
from uuid import uuid4

from fastapi import HTTPException

from app.round3.borrowers.catalog import BORROWERS, BORROWERS_BY_ID, QUESTIONS
from app.round3.borrowers.engine import (
    agreement_terms,
    apply_effects,
    bank_greeting,
    counteroffer_for,
    decide_offer,
    future_payments,
    narrative_ending,
    negotiation_choice,
    question_prompt,
    resolve_negotiation,
    scale_borrower,
    score_session,
    validate_offer,
)
from app.round3.borrowers.models import (
    Agreement,
    Message,
    NegotiationError,
    NegotiationTurn,
    QuestionRecord,
    Session,
)
from app.round3.borrowers.money import GAME_DATE, money, text_money


def _now() -> datetime:
    return datetime.now(timezone.utc)


class BorrowerService:
    def __init__(self, store) -> None:
        self.store = store

    def _call(self, action):
        try:
            return action()
        except NegotiationError as exc:
            raise HTTPException(exc.status, exc.message) from exc

    def inbox(self):
        return self._call(self._inbox)

    def profile(self, borrower_id: str):
        return self._call(lambda: self._profile(borrower_id))

    def open_conversation(self, borrower_id: str):
        return self._call(lambda: self._open(borrower_id))

    def greet(self, borrower_id: str):
        return self._call(lambda: self._greet(borrower_id))

    def scene(self, borrower_id: str):
        return self._call(lambda: self._scene(borrower_id))

    def choose(self, borrower_id: str, choice_id: str):
        return self._call(lambda: self._choose(borrower_id, choice_id))

    def questions(self, borrower_id: str):
        return self._call(lambda: self._questions(borrower_id))

    def ask(self, borrower_id: str, question_id: str):
        return self._call(lambda: self._ask(borrower_id, question_id))

    def proceed(self, borrower_id: str):
        return self._call(lambda: self._proceed(borrower_id))

    def submit_offer(self, borrower_id: str, total, immediate, installment_amount, installment_count, first_payment_date):
        return self._call(lambda: self._offer(
            borrower_id, total, immediate, installment_amount, installment_count, first_payment_date,
        ))

    def counteroffer(self, borrower_id: str):
        return self._call(lambda: self._counteroffer(borrower_id))

    def negotiate(self, borrower_id: str, choice_id: str):
        return self._call(lambda: self._negotiate(borrower_id, choice_id))

    def negotiation_status(self, borrower_id: str):
        return self._call(lambda: self._scene(borrower_id))

    def outcome(self, borrower_id: str):
        return self._call(lambda: self._outcome(borrower_id))

    def score(self, borrower_id: str):
        return self._call(lambda: self._score(borrower_id))

    def team_scores(self):
        return self._call(self._team_scores)

    def _borrower(self, borrower_id: str):
        if borrower_id not in BORROWERS_BY_ID:
            raise NegotiationError(404, "That borrower is not part of this round.")
        if not self.store.is_assigned(borrower_id):
            raise NegotiationError(404, "This borrower is not assigned to your team.")
        borrower = BORROWERS_BY_ID[borrower_id]
        override = self.store.loan_override(borrower_id)
        if override is None:
            return borrower
        return scale_borrower(borrower, override.outstanding)

    def _blank(self, borrower) -> Session:
        return Session(
            session_id=uuid4(),
            team_id=self.store.team_id(),
            borrower_id=borrower.borrower_id,
            status="unopened",
            scene_id="unopened",
            trust=borrower.initial_trust,
            resistance=borrower.initial_resistance,
            disclosure=borrower.initial_disclosure,
            settlement_willingness=borrower.initial_willingness,
        )

    def _load(self, borrower_id: str) -> Session:
        self._borrower(borrower_id)
        session = self.store.load(borrower_id)
        if session is None:
            raise NegotiationError(404, "Open the conversation before taking this action.")
        return session

    def _closed(self, session: Session) -> None:
        if session.status in {"accepted", "rejected"}:
            raise NegotiationError(409, "This conversation is closed and cannot be reopened.")

    def _once(self, session: Session, key: str, message: str) -> None:
        if key in session.decision_keys:
            raise NegotiationError(409, message)
        session.decision_keys.add(key)

    def _say(self, session: Session, sender: str, kind: str, body: str, **kwargs) -> None:
        session.messages.append(Message(
            seq=len(session.messages) + 1, sender=sender, kind=kind, body=body,
            created_at=_now(), **kwargs,
        ))

    def _apply(self, session: Session, effects) -> None:
        session.trust, session.resistance, session.disclosure, session.settlement_willingness = apply_effects(
            session.trust, session.resistance, session.disclosure, session.settlement_willingness, effects,
        )

    def _weights(self):
        return self.store.weights()

    def _finish_agreement(self, session: Session, borrower, source: str, total, immediate, installment, count, first, preface: str | None) -> None:
        if preface:
            self._say(session, "borrower", "decision", preface)
        session.agreement = Agreement(
            source=source, total=money(total), immediate=money(immediate), narrative_ending="pending",
        )
        session.payments = future_payments(money(installment), count, first)
        session.narrative_ending = narrative_ending(borrower, session.agreement)
        session.agreement.narrative_ending = session.narrative_ending
        session.status = "accepted"
        session.closed_at = _now()
        session.investigation_closed = True
        self._say(session, "borrower", "ending", borrower.endings[session.narrative_ending])
        session.score = score_session(borrower, session, self._weights())

    def _finish_rejection(self, session: Session, borrower, preface: str | None) -> None:
        if preface:
            self._say(session, "borrower", "decision", preface)
        session.status = "rejected"
        session.narrative_ending = "negative"
        session.closed_at = _now()
        session.investigation_closed = True
        self._say(session, "borrower", "ending", borrower.endings["negative"])
        session.score = score_session(borrower, session, self._weights())

    def _inbox(self):
        cards = []
        for borrower_id in self.store.assigned_ids():
            if borrower_id not in BORROWERS_BY_ID:
                continue
            borrower = self._borrower(borrower_id)
            session = self.store.load(borrower_id)
            status = session.status if session else "unopened"
            preview = session.messages[-1].body if session and session.messages else "Correspondence has not been opened."
            cards.append({
                "borrower_id": borrower.borrower_id,
                "name": borrower.name,
                "business_name": borrower.business_name,
                "personality_type": borrower.personality_type,
                "outstanding_debt": text_money(borrower.outstanding),
                "status": status,
                "preview": preview,
                "initials": borrower.initials,
                "accent": borrower.accent,
                "closed": status in {"accepted", "rejected"},
            })
        cards.sort(key=lambda item: BORROWERS_BY_ID[item["borrower_id"]].sort_order)
        return {"borrowers": cards, "assigned_count": len(cards)}

    def _profile(self, borrower_id: str):
        borrower = self._borrower(borrower_id)
        session = self.store.load(borrower_id)
        return {
            "borrower_id": borrower.borrower_id,
            "name": borrower.name,
            "business_name": borrower.business_name,
            "profile": borrower.profile,
            "personality_type": borrower.personality_type,
            "communication_style": borrower.communication_style,
            "tone": borrower.tone,
            "outstanding_debt": text_money(borrower.outstanding),
            "status": session.status if session else "unopened",
            "initials": borrower.initials,
            "accent": borrower.accent,
        }

    def _open(self, borrower_id: str):
        with self.store.transaction():
            self.store.lock(borrower_id)
            borrower = self._borrower(borrower_id)
            session = self.store.load(borrower_id)
            if session is None:
                session = self._blank(borrower)
                self.store.save(session)
            return self._view(borrower, session)

    def _greet(self, borrower_id: str):
        with self.store.transaction():
            self.store.lock(borrower_id)
            borrower = self._borrower(borrower_id)
            session = self.store.load(borrower_id) or self._blank(borrower)
            self._closed(session)
            if session.status != "unopened":
                raise NegotiationError(409, "A greeting has already been sent to this borrower.")
            self._once(session, "greeting", "A greeting has already been sent to this borrower.")
            session.status = "in_conversation"
            session.scene_id = "opening"
            session.greeting_sent_at = _now()
            self._say(session, "bank", "greeting", bank_greeting(borrower))
            self._say(session, "borrower", "opening", borrower.opening_line)
            self.store.save(session)
            return self._view(borrower, session)

    def _scene(self, borrower_id: str):
        borrower = self._borrower(borrower_id)
        session = self.store.load(borrower_id)
        if session is None:
            return self._view(borrower, self._blank(borrower))
        return self._view(borrower, session)

    def _choose(self, borrower_id: str, choice_id: str):
        with self.store.transaction():
            self.store.lock(borrower_id)
            borrower = self._borrower(borrower_id)
            session = self._load(borrower_id)
            self._closed(session)
            if f"choice:{choice_id}" in session.decision_keys:
                raise NegotiationError(409, "That response was already submitted.")
            if session.status != "in_conversation":
                raise NegotiationError(422, "Dialogue choices are not available at this stage.")
            scene = borrower.scenes.get(session.scene_id)
            choice = next((item for item in (scene.choices if scene else ()) if item.choice_id == choice_id), None)
            if choice is None:
                raise NegotiationError(422, "That response is not available in this scene.")
            self._once(session, f"choice:{choice_id}", "That response was already submitted.")
            self._apply(session, choice.effects)
            session.scene_id = choice.next_scene
            self._say(session, "bank", "choice", choice.text, choice_id=choice_id)
            self._say(session, "borrower", "reply", choice.reply)
            self.store.save(session)
            return self._view(borrower, session)

    def _questions(self, borrower_id: str):
        view = self._scene(borrower_id)
        return {
            "questions": view["available_questions"],
            "questions_asked": view["questions_asked"],
            "questions_remaining": view["questions_remaining"],
            "investigation_open": view["investigation_open"],
        }

    def _ask(self, borrower_id: str, question_id: str):
        with self.store.transaction():
            self.store.lock(borrower_id)
            borrower = self._borrower(borrower_id)
            session = self._load(borrower_id)
            self._closed(session)
            if session.status != "in_conversation" or session.investigation_closed:
                raise NegotiationError(409, "Investigation is closed.")
            if len(session.questions) >= 3:
                raise NegotiationError(409, "Only three financial questions can be asked.")
            answer = borrower.questions.get(question_id)
            if answer is None:
                raise NegotiationError(422, "That financial question is not available.")
            if any(item.question_id == question_id for item in session.questions):
                raise NegotiationError(409, "That question has already been asked.")
            self._once(session, f"question:{question_id}", "That question has already been asked.")
            self._apply(session, answer.effects)
            session.questions.append(QuestionRecord(question_id, answer.answer, dict(answer.disclosed)))
            self._say(session, "bank", "question", question_prompt(question_id), question_id=question_id)
            self._say(session, "borrower", "answer", answer.answer, question_id=question_id)
            self.store.save(session)
            return self._view(borrower, session)

    def _proceed(self, borrower_id: str):
        with self.store.transaction():
            self.store.lock(borrower_id)
            borrower = self._borrower(borrower_id)
            session = self._load(borrower_id)
            self._closed(session)
            if session.status != "in_conversation":
                raise NegotiationError(422, "The conversation is not ready for a formal offer.")
            self._once(session, "proceed", "The formal offer stage has already been opened.")
            session.status = "offer_stage"
            session.scene_id = "offer"
            session.investigation_closed = True
            self._say(
                session, "system", "proceed",
                "Investigation is now closed. You have one formal settlement offer. It cannot be replaced or withdrawn.",
            )
            self.store.save(session)
            return self._view(borrower, session)

    def _offer(self, borrower_id, total, immediate, installment_amount, installment_count, first_payment_date):
        with self.store.transaction():
            self.store.lock(borrower_id)
            borrower = self._borrower(borrower_id)
            session = self._load(borrower_id)
            self._closed(session)
            if session.offer is not None:
                raise NegotiationError(409, "This borrower already has a formal offer.")
            if session.status != "offer_stage":
                raise NegotiationError(422, "Proceed to the formal offer before submitting terms.")
            offer = validate_offer(
                borrower, Decimal(str(total)), Decimal(str(immediate)), Decimal(str(installment_amount)),
                int(installment_count), first_payment_date,
            )
            decision = decide_offer(
                borrower, session.trust, session.resistance, session.disclosure,
                session.settlement_willingness, offer,
            )
            offer.decision = decision
            session.offer = offer
            session.offer_submitted_at = _now()
            session.investigation_closed = True
            self._once(session, "offer", "This borrower already has a formal offer.")
            self._say(session, "bank", "offer", _offer_text(offer), payload=_offer_payload(offer))
            if decision == "accepted":
                self._finish_agreement(
                    session, borrower, "formal_offer", offer.total, offer.immediate,
                    offer.installment_amount, offer.installment_count, offer.first_payment_date,
                    borrower.rules.accept_message,
                )
            elif decision == "rejected":
                self._finish_rejection(session, borrower, borrower.rules.reject_message)
            else:
                counter = counteroffer_for(borrower)
                session.counteroffer = counter
                session.status = "negotiating"
                self._say(session, "borrower", "counteroffer", counter.message, payload=_counter_payload(counter))
            self.store.save(session)
            return self._view(borrower, session)

    def _counteroffer(self, borrower_id: str):
        view = self._scene(borrower_id)
        if view["counteroffer"] is None:
            raise NegotiationError(404, "The borrower has not made a counteroffer.")
        return view["counteroffer"]

    def _negotiate(self, borrower_id: str, choice_id: str):
        with self.store.transaction():
            self.store.lock(borrower_id)
            borrower = self._borrower(borrower_id)
            session = self._load(borrower_id)
            self._closed(session)
            if session.status != "negotiating" or session.counteroffer is None:
                raise NegotiationError(422, "There is no counteroffer to negotiate.")
            if len(session.turns) >= 2:
                raise NegotiationError(409, "Both negotiation opportunities have been used.")
            turn_number = len(session.turns) + 1
            choice = negotiation_choice(borrower, turn_number, choice_id)
            self._once(session, f"negotiation:{choice.choice_id}", "That negotiation response was already submitted.")
            self._once(session, f"negotiation-turn:{turn_number}", "This negotiation opportunity was already used.")
            self._apply(session, choice.effects)
            resolution = resolve_negotiation(
                choice, session.disclosure, session.settlement_willingness, turn_number,
            )
            outcome = {"accept_counter": "accepted", "compromise": "accepted", "reject": "rejected", "continue": "continue"}[resolution]
            session.turns.append(NegotiationTurn(
                turn_number=turn_number, choice_id=choice.choice_id, choice_text=choice.text,
                borrower_reply=choice.reply, outcome=outcome,
            ))
            self._say(session, "bank", "negotiation", choice.text, choice_id=choice.choice_id)
            self._say(session, "borrower", "negotiation_reply", choice.reply)
            if resolution == "continue":
                self.store.save(session)
                return self._view(borrower, session)
            if resolution == "reject":
                self._finish_rejection(session, borrower, None)
            else:
                source, total, immediate, installment, count, day = agreement_terms(borrower, choice, resolution)
                first = None if count == 0 else GAME_DATE + timedelta(days=day)
                self._finish_agreement(
                    session, borrower, source, total, immediate, installment, count, first, None,
                )
            self.store.save(session)
            return self._view(borrower, session)

    def _outcome(self, borrower_id: str):
        view = self._scene(borrower_id)
        if view["status"] not in {"accepted", "rejected"}:
            raise NegotiationError(409, "This conversation is still open.")
        return view

    def _score(self, borrower_id: str):
        view = self._scene(borrower_id)
        if view["score"] is None:
            raise NegotiationError(409, "This conversation has not been scored yet.")
        return view["score"]

    def _team_scores(self):
        rows = []
        finals = []
        for borrower_id in self.store.assigned_ids():
            if borrower_id not in BORROWERS_BY_ID:
                continue
            borrower = self._borrower(borrower_id)
            session = self.store.load(borrower_id)
            score = None if session is None or session.score is None else _score_view(session)
            if score is not None:
                finals.append(Decimal(score["final_score"]))
            rows.append({
                "borrower_id": borrower.borrower_id,
                "name": borrower.name,
                "status": session.status if session else "unopened",
                "narrative_ending": session.narrative_ending if session else None,
                "score": score,
            })
        rows.sort(key=lambda item: BORROWERS_BY_ID[item["borrower_id"]].sort_order)
        average = None if not finals else text_money(sum(finals) / Decimal(len(finals)))
        return {
            "borrowers": rows,
            "scored_borrowers": len(finals),
            "average_final_score": average,
        }

    def _view(self, borrower, session: Session) -> dict:
        scene = borrower.scenes.get(session.scene_id)
        choices = []
        if session.status == "in_conversation" and scene is not None:
            choices = [{"choice_id": choice.choice_id, "text": choice.text} for choice in scene.choices]
        asked = {item.question_id for item in session.questions}
        available = []
        investigation_open = session.status == "in_conversation" and not session.investigation_closed and len(asked) < 3
        if investigation_open:
            available = [
                {"question_id": question_id, "prompt": prompt}
                for question_id, prompt in QUESTIONS if question_id not in asked
            ]
        negotiation_choices = []
        if session.status == "negotiating" and len(session.turns) < 2:
            turn = len(session.turns) + 1
            negotiation_choices = [
                {"choice_id": choice.choice_id, "text": choice.text}
                for choice in borrower.negotiation.get(turn, ())
            ]
        override = self.store.loan_override(borrower.borrower_id)
        approved_principal = None
        if override is not None and override.disbursed is not None:
            approved_principal = text_money(override.disbursed)
        view = {
            "borrower_id": borrower.borrower_id,
            "name": borrower.name,
            "business_name": borrower.business_name,
            "profile": borrower.profile,
            "personality_type": borrower.personality_type,
            "communication_style": borrower.communication_style,
            "tone": borrower.tone,
            "outstanding_debt": text_money(borrower.outstanding),
            "approved_principal": approved_principal,
            "initials": borrower.initials,
            "accent": borrower.accent,
            "status": session.status,
            "scene_id": session.scene_id,
            "narrative_ending": session.narrative_ending,
            "questions_asked": len(session.questions),
            "questions_remaining": max(0, 3 - len(session.questions)) if investigation_open else 0,
            "investigation_open": investigation_open,
            "negotiation_turns_used": len(session.turns),
            "negotiation_turns_remaining": max(0, 2 - len(session.turns)) if session.status == "negotiating" else 0,
            "messages": [_message_view(message) for message in session.messages],
            "choices": choices,
            "available_questions": available,
            "offer": None if session.offer is None else _offer_payload(session.offer),
            "counteroffer": None if session.counteroffer is None else _counter_payload(session.counteroffer),
            "agreement": None if session.agreement is None else {
                "source": session.agreement.source,
                "total_repayment": text_money(session.agreement.total),
                "immediate_payment": text_money(session.agreement.immediate),
                "narrative_ending": session.narrative_ending,
            },
            "scheduled_payments": [
                {"sequence_no": payment.sequence_no, "amount": text_money(payment.amount), "due_date": payment.due_date.isoformat()}
                for payment in session.payments
            ],
            "score": None if session.score is None else _score_view(session),
            "can_greet": session.status == "unopened",
            "can_choose": bool(choices),
            "can_ask": investigation_open,
            "can_proceed": session.status == "in_conversation",
            "can_offer": session.status == "offer_stage" and session.offer is None,
            "can_negotiate": bool(negotiation_choices),
            "negotiation_choices": negotiation_choices,
        }
        quoted = None
        if hasattr(self.store, "shared_liquidity"):
            quoted = self.store.shared_liquidity()
        if quoted is not None:
            view["shared_liquidity"] = quoted
        return view


def _message_view(message: Message) -> dict:
    return {
        "seq": message.seq,
        "sender": message.sender,
        "kind": message.kind,
        "body": message.body,
        "choice_id": message.choice_id,
        "question_id": message.question_id,
        "payload": message.payload,
        "created_at": None if message.created_at is None else message.created_at.isoformat(),
    }


def _offer_text(offer) -> str:
    if offer.installment_count == 0:
        return f"Formal settlement offer: {_g(offer.total)} G, all of it payable now."
    return (
        f"Formal settlement offer: {_g(offer.total)} G in total, with {_g(offer.immediate)} G now "
        f"and {offer.installment_count} instalments of {_g(offer.installment_amount)} G "
        f"starting {offer.first_payment_date.isoformat()}."
    )


def _offer_payload(offer) -> dict:
    return {
        "total_repayment": text_money(offer.total),
        "immediate_payment": text_money(offer.immediate),
        "installment_amount": text_money(offer.installment_amount),
        "installment_count": offer.installment_count,
        "first_payment_date": None if offer.first_payment_date is None else offer.first_payment_date.isoformat(),
        "decision": offer.decision,
    }


def _counter_payload(counter) -> dict:
    return {
        "total_repayment": text_money(counter.total),
        "immediate_payment": text_money(counter.immediate),
        "installment_amount": text_money(counter.installment_amount),
        "installment_count": counter.installment_count,
        "first_payment_date": counter.first_payment_date.isoformat(),
        "message": counter.message,
    }


def _score_view(session: Session) -> dict:
    score = session.score
    return {
        "financial_recovery": text_money(score.financial_recovery),
        "deal_quality": text_money(score.deal_quality),
        "negotiation_effectiveness": text_money(score.negotiation_effectiveness),
        "final_score": text_money(score.final_score),
        "collected_cash": text_money(score.collected_cash),
        "committed_recovery": text_money(score.committed_recovery),
        "narrative_ending": session.narrative_ending,
        "breakdown": score.breakdown,
    }


def _g(value: Decimal) -> str:
    amount = money(value)
    if amount == amount.to_integral():
        return f"{int(amount):,}"
    return f"{amount:,.4f}"


def assigned_catalog():
    """Public borrower order for seeds and tests."""
    return tuple(item.borrower_id for item in BORROWERS)
