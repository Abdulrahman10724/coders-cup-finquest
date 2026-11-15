"""Deterministic offer, negotiation, and scoring rules.

Financial recovery scores collected immediate cash against the borrower benchmark.
Future instalments are committed recovery and are not treated as cash already received.
Narrative endings are stored separately and do not set the score.
"""

from datetime import timedelta
from decimal import Decimal, ROUND_HALF_UP

from app.round3.borrowers.catalog import BORROWERS_BY_ID, QUESTIONS
from app.round3.borrowers.models import (
    Agreement,
    Borrower,
    CounterOffer,
    Effects,
    FormalOffer,
    NegotiationChoice,
    NegotiationError,
    OfferRules,
    ScheduledPayment,
    ScoreRecord,
    ScoringWeights,
    Session,
)
from app.round3.borrowers.money import GAME_DATE, INSTALLMENT_GAP_DAYS, MAX_HORIZON_DAYS, money, text_money
from app.round3.borrowers.scoring import DEFAULT_WEIGHTS, require_weights
from app.round3.scoring.scoring_config import BorrowerAdequacyThresholds
from app.round3.scoring.settlement_adequacy import settlement_adequacy_points

POINT = Decimal("0.0001")
HUNDRED = Decimal("100")


def clamp_stat(value: int) -> int:
    return max(0, min(100, value))


def apply_effects(trust: int, resistance: int, disclosure: int, willingness: int, effects: Effects):
    return (
        clamp_stat(trust + effects.trust),
        clamp_stat(resistance + effects.resistance),
        clamp_stat(disclosure + effects.disclosure),
        clamp_stat(willingness + effects.willingness),
    )


def bank_greeting(borrower: Borrower) -> str:
    return (
        f"Good morning, {borrower.name}. I am representing Gringotts Wizarding Bank on behalf of FinQuest. "
        f"We previously approved financing for {borrower.business_name} under an agreed repayment arrangement. "
        f"The outstanding balance is currently {_g(borrower.outstanding)} G. "
        "We would like to review your current financial position and discuss a mutually acceptable recovery plan. "
        "Would you be willing to discuss your situation with us?"
    )


def _g(value: Decimal) -> str:
    amount = money(value)
    if amount == amount.to_integral():
        return f"{int(amount):,}"
    return f"{amount:,.4f}"


def points(value: Decimal) -> Decimal:
    return value.quantize(POINT, rounding=ROUND_HALF_UP)


def question_prompt(question_id: str) -> str:
    for key, prompt in QUESTIONS:
        if key == question_id:
            return prompt
    raise NegotiationError(422, "That financial question is not available.")


def validate_offer(
    borrower: Borrower,
    total: Decimal,
    immediate: Decimal,
    installment_amount: Decimal,
    installment_count: int,
    first_payment_date,
) -> FormalOffer:
    total = money(total)
    immediate = money(immediate)
    installment_amount = money(installment_amount)
    if total <= 0:
        raise NegotiationError(422, "The settlement total must be a positive amount of Galleons.")
    if immediate < 0 or installment_amount < 0 or installment_count < 0:
        raise NegotiationError(422, "Payment amounts and the number of instalments cannot be negative.")
    if installment_count > 12:
        raise NegotiationError(422, "A settlement can include at most twelve future instalments.")
    if total > borrower.outstanding:
        raise NegotiationError(422, "The offer cannot exceed the outstanding balance.")
    if immediate > borrower.immediate_cash:
        raise NegotiationError(
            422,
            f"The immediate payment cannot exceed the cash this borrower can release, {_g(borrower.immediate_cash)} G.",
        )
    if immediate > total:
        raise NegotiationError(422, "The immediate payment cannot be larger than the settlement total.")
    if installment_count == 0:
        if installment_amount != 0 or total != immediate or first_payment_date is not None:
            raise NegotiationError(422, "An immediate-only offer has no instalments and no future payment date.")
        return FormalOffer(total, immediate, installment_amount, 0, None, "pending")
    if installment_amount <= 0 or first_payment_date is None:
        raise NegotiationError(422, "Instalments need an amount and a first payment date.")
    if money(immediate + installment_amount * installment_count) != total:
        raise NegotiationError(422, "The total must equal the immediate payment plus the instalments.")
    if first_payment_date <= GAME_DATE:
        raise NegotiationError(422, "The first future payment must be after 12 November 2026.")
    last = first_payment_date + timedelta(days=INSTALLMENT_GAP_DAYS * (installment_count - 1))
    if last > GAME_DATE + timedelta(days=MAX_HORIZON_DAYS):
        raise NegotiationError(422, "The last instalment must fall within 90 days of 12 November 2026.")
    return FormalOffer(total, immediate, installment_amount, installment_count, first_payment_date, "pending")


def schedule_supported(borrower: Borrower, total: Decimal, immediate: Decimal, first, count: int) -> bool:
    if count == 0:
        return True
    scheduled = money(total - immediate)
    inflow_date = GAME_DATE + timedelta(days=borrower.inflow_days)
    return scheduled <= borrower.net_inflow and first is not None and first >= inflow_date


def decide_offer(borrower: Borrower, trust: int, resistance: int, disclosure: int, willingness: int, offer: FormalOffer) -> str:
    del trust
    rules = borrower.rules
    if offer.total < rules.hard_reject_below or offer.total > rules.unaffordable_above:
        return "rejected"
    supported = schedule_supported(
        borrower, offer.total, offer.immediate, offer.first_payment_date, offer.installment_count,
    )
    if rules.rule == "band":
        low = rules.accept_low
        if willingness >= 70:
            low -= rules.willingness_flex
        if willingness <= 35 or resistance >= 75:
            low += rules.tightening
        in_band = (
            low <= offer.total <= rules.accept_high
            and rules.min_immediate <= offer.immediate <= rules.max_immediate
        )
        if in_band and supported:
            return "accepted"
    elif rules.rule == "lyra":
        if (
            offer.immediate >= rules.min_immediate
            and offer.immediate <= rules.max_immediate
            and rules.accept_low <= offer.total <= rules.accept_high
            and willingness >= rules.gate_willingness
            and supported
        ):
            return "accepted"
    elif rules.rule == "dorian":
        path_a = (
            rules.path_a_low <= offer.total <= rules.path_a_high
            and offer.immediate <= rules.path_a_immediate_max
            and supported
        )
        path_b = (
            rules.path_b_low <= offer.total <= rules.path_b_high
            and rules.path_b_immediate_min <= offer.immediate <= rules.path_b_immediate_max
            and disclosure >= rules.gate_disclosure
            and supported
        )
        if path_a or path_b:
            return "accepted"
    else:
        raise NegotiationError(500, "This borrower has no acceptance rule.")
    if offer.total >= rules.counter_floor:
        return "countered"
    return "rejected"


def counteroffer_for(borrower: Borrower) -> CounterOffer:
    rules = borrower.rules
    return CounterOffer(
        total=rules.counter_total,
        immediate=rules.counter_immediate,
        installment_amount=rules.counter_installment,
        installment_count=rules.counter_count,
        first_payment_date=GAME_DATE + timedelta(days=rules.counter_day),
        message=rules.counter_message,
    )


def negotiation_choice(borrower: Borrower, turn: int, choice_id: str) -> NegotiationChoice:
    for choice in borrower.negotiation.get(turn, ()):
        if choice.choice_id == choice_id:
            return choice
    raise NegotiationError(422, "That negotiation response is not available.")


def resolve_negotiation(choice: NegotiationChoice, disclosure: int, willingness: int, turn: int) -> str:
    resolution = choice.resolution
    if resolution == "state_gate":
        current = willingness if choice.gate_kind == "willingness" else disclosure
        resolution = choice.success_resolution if current >= choice.gate_min else choice.fail_resolution
    if resolution == "continue" and turn >= 2:
        raise NegotiationError(409, "No further negotiation is available.")
    if resolution not in {"accept_counter", "compromise", "reject", "continue"}:
        raise NegotiationError(500, "The negotiation choice has no valid result.")
    return resolution


def agreement_terms(borrower: Borrower, choice: NegotiationChoice, resolution: str):
    rules = borrower.rules
    if resolution == "accept_counter":
        return (
            "counteroffer", rules.counter_total, rules.counter_immediate,
            rules.counter_installment, rules.counter_count, rules.counter_day,
        )
    if resolution == "compromise":
        return (
            "compromise", choice.compromise_total, choice.compromise_immediate,
            choice.compromise_installment, choice.compromise_count, choice.compromise_day,
        )
    return None


def future_payments(installment: Decimal, count: int, first) -> list[ScheduledPayment]:
    if count == 0:
        return []
    return [
        ScheduledPayment(
            sequence_no=index,
            amount=money(installment),
            due_date=first + timedelta(days=INSTALLMENT_GAP_DAYS * (index - 1)),
        )
        for index in range(1, count + 1)
    ]


def narrative_ending(borrower: Borrower, agreement: Agreement | None) -> str:
    if agreement is None:
        return "negative"
    if agreement.immediate >= borrower.rules.positive_immediate and agreement.total >= borrower.rules.positive_total:
        return "positive"
    return "neutral"


def scale_borrower(borrower: Borrower, outstanding: Decimal) -> Borrower:
    """Scale money fields when a future Round 2 balance replaces the seed balance."""
    outstanding = money(outstanding)
    if outstanding <= 0:
        raise NegotiationError(422, "An imported outstanding balance must be positive.")
    if outstanding == borrower.outstanding:
        return borrower
    ratio = outstanding / borrower.outstanding

    def scale(value: Decimal) -> Decimal:
        return money(value * ratio)

    rules = borrower.rules
    scaled_rules = OfferRules(
        hard_reject_below=scale(rules.hard_reject_below),
        counter_floor=scale(rules.counter_floor),
        accept_low=scale(rules.accept_low),
        accept_high=scale(rules.accept_high),
        unaffordable_above=scale(rules.unaffordable_above),
        min_immediate=scale(rules.min_immediate),
        max_immediate=scale(rules.max_immediate),
        willingness_flex=scale(rules.willingness_flex),
        tightening=scale(rules.tightening),
        rule=rules.rule,
        counter_total=scale(rules.counter_total),
        counter_immediate=scale(rules.counter_immediate),
        counter_installment=scale(rules.counter_installment),
        counter_count=rules.counter_count,
        counter_day=rules.counter_day,
        counter_message=rules.counter_message,
        accept_message=rules.accept_message,
        reject_message=rules.reject_message,
        positive_immediate=scale(rules.positive_immediate),
        positive_total=scale(rules.positive_total),
        gate_willingness=rules.gate_willingness,
        gate_disclosure=rules.gate_disclosure,
        path_a_low=scale(rules.path_a_low),
        path_a_high=scale(rules.path_a_high),
        path_a_immediate_max=scale(rules.path_a_immediate_max),
        path_b_low=scale(rules.path_b_low),
        path_b_high=scale(rules.path_b_high),
        path_b_immediate_min=scale(rules.path_b_immediate_min),
        path_b_immediate_max=scale(rules.path_b_immediate_max),
    )
    negotiation = {}
    for turn, choices in borrower.negotiation.items():
        scaled_choices = []
        for choice in choices:
            scaled_choices.append(NegotiationChoice(
                choice_id=choice.choice_id, text=choice.text, reply=choice.reply, effects=choice.effects,
                resolution=choice.resolution, effectiveness=choice.effectiveness,
                compromise_total=None if choice.compromise_total is None else scale(choice.compromise_total),
                compromise_immediate=None if choice.compromise_immediate is None else scale(choice.compromise_immediate),
                compromise_installment=None if choice.compromise_installment is None else scale(choice.compromise_installment),
                compromise_count=choice.compromise_count, compromise_day=choice.compromise_day,
                gate_kind=choice.gate_kind, gate_min=choice.gate_min,
                success_resolution=choice.success_resolution, fail_resolution=choice.fail_resolution,
            ))
        negotiation[turn] = tuple(scaled_choices)
    return Borrower(
        borrower_id=borrower.borrower_id, name=borrower.name, business_name=borrower.business_name,
        profile=borrower.profile, personality_type=borrower.personality_type,
        communication_style=borrower.communication_style, tone=borrower.tone,
        cooperation_level=borrower.cooperation_level, resistance_level=borrower.resistance_level,
        disclosure_tendency=borrower.disclosure_tendency, outstanding=outstanding,
        immediate_cash=scale(borrower.immediate_cash), admitted_cash=scale(borrower.admitted_cash),
        extra_immediate=scale(borrower.extra_immediate), inflow_amount=scale(borrower.inflow_amount),
        inflow_days=borrower.inflow_days, obligation_amount=scale(borrower.obligation_amount),
        obligation_days=borrower.obligation_days, difficulty=borrower.difficulty,
        assets_description=borrower.assets_description, minimum_viable=scale(borrower.minimum_viable),
        recovery_benchmark=scale(borrower.recovery_benchmark), cushion=scale(borrower.cushion),
        proposed_total=scale(borrower.proposed_total), sensible_total=scale(borrower.sensible_total),
        initial_trust=borrower.initial_trust, initial_resistance=borrower.initial_resistance,
        initial_disclosure=borrower.initial_disclosure, initial_willingness=borrower.initial_willingness,
        opening_line=borrower.opening_line, scenes=borrower.scenes, questions=borrower.questions,
        rules=scaled_rules, negotiation=negotiation, endings=borrower.endings,
        initials=borrower.initials, accent=borrower.accent, sort_order=borrower.sort_order,
    )


def _choice_values(session: Session) -> list[int]:
    values = []
    borrower = BORROWERS_BY_ID[session.borrower_id]
    lookup = {
        choice.choice_id: choice.strategic_value
        for scene in borrower.scenes.values() for choice in scene.choices
    }
    for message in session.messages:
        if message.kind == "choice" and message.choice_id in lookup:
            values.append(lookup[message.choice_id])
    return values


def _reference(session: Session):
    if session.agreement is not None:
        first = session.payments[0].due_date if session.payments else None
        count = len(session.payments)
        installment = session.payments[0].amount if session.payments else Decimal("0")
        return session.agreement.total, session.agreement.immediate, installment, count, first
    if session.offer is not None:
        return (
            session.offer.total, session.offer.immediate, session.offer.installment_amount,
            session.offer.installment_count, session.offer.first_payment_date,
        )
    return None


def _information(borrower: Borrower, session: Session) -> tuple[Decimal, list[str]]:
    score = Decimal(18)
    notes = ["Asking nothing is allowed. This part starts at 18 of 30, so skipping investigation is not an automatic penalty."]
    reference = _reference(session)
    disclosed = {item.question_id: item.disclosed for item in session.questions}
    if reference is None:
        notes.append("No offer was available to compare with disclosed facts.")
        return points(score), notes
    total, immediate, _installment, _count, first = reference
    scheduled = money(total - immediate)
    if "immediate_capacity" in disclosed:
        admitted = money(disclosed["immediate_capacity"]["admitted_cash"])
        if immediate > admitted and "assets_collateral" not in disclosed:
            score -= 4
            notes.append("The offer used more immediate cash than the borrower had admitted, and the asset question was never asked.")
        elif Decimal("0") < immediate <= admitted:
            score += 4
            notes.append("The immediate payment stays inside the cash the borrower said was available.")
        else:
            notes.append("The capacity answer was not the fact that set the immediate payment.")
    if "incoming_payments" in disclosed:
        inflow = money(disclosed["incoming_payments"]["inflow"])
        inflow_date = GAME_DATE + timedelta(days=int(disclosed["incoming_payments"]["inflow_days"]))
        if scheduled == 0:
            notes.append("The incoming payment was disclosed and was not used to schedule a future instalment.")
        elif scheduled <= inflow and first is not None and first >= inflow_date:
            score += 4
            notes.append("Future payments fit the incoming amount and fall on or after its date.")
        else:
            score -= 4
            notes.append("Future payments contradict the incoming amount or arrive before that cash.")
    if "upcoming_obligations" in disclosed:
        obligation_date = GAME_DATE + timedelta(days=int(disclosed["upcoming_obligations"]["obligation_days"]))
        if scheduled == 0:
            notes.append("The obligation was disclosed and no future instalment collides with it.")
        elif first is not None and first > obligation_date:
            score += 4
            notes.append("The first instalment is dated after the disclosed obligation.")
        else:
            score -= 4
            notes.append("A future instalment is dated on or before the disclosed obligation.")
    if "assets_collateral" in disclosed:
        extra = money(disclosed["assets_collateral"].get("extra_immediate", "0"))
        admitted = money(disclosed["assets_collateral"].get("admitted_cash", "0"))
        if extra > 0 and immediate > admitted:
            score += 4
            notes.append("The immediate payment uses the extra reserve disclosed with the assets.")
        elif extra == 0:
            notes.append("The asset answer disclosed no extra immediate cash, so it does not change the score.")
        else:
            notes.append("The escrow was disclosed and the immediate payment did not rely on it.")
    if "proposed_arrangement" in disclosed:
        proposal = money(disclosed["proposed_arrangement"]["proposed_total"])
        if proposal < borrower.rules.accept_low and borrower.rules.rule != "dorian":
            notes.append("The borrower's own suggestion sits below the acceptance floor, so copying it is not treated as informed use.")
        elif proposal * Decimal("0.85") <= total <= proposal * Decimal("1.15"):
            score += 4
            notes.append("The settlement is close to the arrangement the borrower said was maintainable.")
        elif total < proposal * Decimal("0.50"):
            score -= 4
            notes.append("The settlement is less than half of a serious arrangement the borrower described.")
        else:
            notes.append("The proposed arrangement was heard and was not closely followed.")
    if "difficulty_cause" in disclosed:
        notes.append("The cause explains the delay. It does not change the figures, so asking it adds no points.")
    return points(max(Decimal(0), min(Decimal(30), score))), notes


def _dialogue(session: Session) -> tuple[Decimal, list[str]]:
    values = _choice_values(session)
    if not values:
        return Decimal(20), ["No dialogue choice was made. The dialogue part stays at a neutral 20 of 40."]
    average = sum(Decimal(value) for value in values) / Decimal(len(values))
    scored = points(average / HUNDRED * Decimal(40))
    return scored, [f"Dialogue choices averaged {average.quantize(POINT)} strategic value, worth {scored} of 40."]


def _response(session: Session) -> tuple[Decimal, list[str]]:
    if session.offer is None:
        return Decimal(0), ["No formal offer was made."]
    if session.offer.decision == "accepted" and not session.turns:
        return Decimal(30), ["The formal offer was accepted, so no concession was required."]
    if session.offer.decision == "rejected" and not session.turns:
        return Decimal(8), ["The offer was rejected before a counteroffer, so response credit is 8 of 30."]
    if not session.turns:
        return Decimal(8), ["There was no negotiation response to score."]
    borrower = BORROWERS_BY_ID[session.borrower_id]
    lookup = {
        choice.choice_id: choice.effectiveness
        for choices in borrower.negotiation.values() for choice in choices
    }
    values = [lookup[turn.choice_id] for turn in session.turns if turn.choice_id in lookup]
    average = sum(Decimal(value) for value in values) / Decimal(len(values))
    if session.agreement is None:
        scored = points(average / HUNDRED * Decimal(15))
        return scored, ["The negotiation ended without an agreement, so response credit is capped at half."]
    scored = points(average / HUNDRED * Decimal(30))
    return scored, [f"Negotiation responses averaged {average.quantize(POINT)} effectiveness, worth {scored} of 30."]


def _deal_quality(
    borrower: Borrower,
    session: Session,
    adequacy: BorrowerAdequacyThresholds | None = None,
) -> tuple[Decimal, list[dict]]:
    if session.agreement is None:
        return Decimal(0), [{
            "check": "agreement", "points": "0.0000", "maximum": "100.0000",
            "note": "There is no agreement, so deal quality is 0. The narrative ending is recorded separately.",
        }]
    total = session.agreement.total
    immediate = session.agreement.immediate
    scheduled = money(total - immediate)
    first = session.payments[0].due_date if session.payments else None
    last = session.payments[-1].due_date if session.payments else None
    checks = []

    def add(name: str, earned: Decimal | int, maximum: int, note: str) -> None:
        checks.append({
            "check": name,
            "points": text_money(Decimal(earned)),
            "maximum": text_money(Decimal(maximum)),
            "note": note,
        })

    if borrower.minimum_viable <= total <= borrower.capacity:
        add("realistic_total", 25, 25, "The agreed total sits between the minimum viable settlement and repayment capacity.")
    else:
        add("realistic_total", 0, 25, "The agreed total falls outside what this borrower can realistically maintain.")
    cushion_left = borrower.immediate_cash - immediate
    if immediate <= borrower.immediate_cash and cushion_left >= borrower.cushion:
        add("affordable_immediate", 20, 20, "The immediate payment is affordable and leaves the configured operating cushion.")
    else:
        add("affordable_immediate", 0, 20, "The immediate payment uses more cash than the operating cushion allows.")
    inflow_date = GAME_DATE + timedelta(days=borrower.inflow_days)
    if scheduled == 0 and borrower.net_inflow < money("10000"):
        add("supported_schedule", 25, 25, "Little future cash remains after obligations, so an immediate settlement can still be sound.")
    elif scheduled > 0 and scheduled <= borrower.net_inflow and first is not None and first >= inflow_date:
        add("supported_schedule", 25, 25, "Future instalments are covered by incoming cash after obligations and start on time.")
    elif scheduled > 0 and scheduled <= borrower.net_inflow:
        add("supported_schedule", 12, 25, "The instalment amount fits the net inflow, but the first date is earlier than that cash.")
    elif scheduled == 0:
        add("supported_schedule", 10, 25, "Supported future cash was left unused. The amount itself is not scored again here.")
    else:
        add("supported_schedule", 0, 25, "Future instalments are larger than incoming cash after obligations.")
    horizon = GAME_DATE + timedelta(days=MAX_HORIZON_DAYS)
    if last is None or (first > GAME_DATE and last <= horizon):
        add("realistic_dates", 15, 15, "Payment dates fall inside the 90-day horizon, or there is no future date to judge.")
    else:
        add("realistic_dates", 0, 15, "A payment date falls outside the 90-day horizon.")
    # Settlement adequacy replaces the fixed sensible_compromise band with configurable
    # capacity/benchmark ratios. Realistic low settlements are not unfairly penalized.
    adequacy_points, adequacy_note = settlement_adequacy_points(
        signed_total=total,
        immediate=immediate,
        capacity=borrower.capacity,
        recovery_benchmark=borrower.recovery_benchmark,
        minimum_viable=borrower.minimum_viable,
        thresholds=adequacy,
    )
    add("settlement_adequacy", adequacy_points, 15, adequacy_note)
    earned = sum(Decimal(item["points"]) for item in checks)
    return points(earned), checks


def score_session(
    borrower: Borrower,
    session: Session,
    weights: ScoringWeights | None = None,
    adequacy: BorrowerAdequacyThresholds | None = None,
) -> ScoreRecord:
    weights = require_weights(weights or DEFAULT_WEIGHTS)
    collected = session.agreement.immediate if session.agreement else Decimal("0")
    committed = session.agreement.total if session.agreement else Decimal("0")
    if session.agreement is None or borrower.recovery_benchmark <= 0:
        recovery = Decimal("0")
        recovery_notes = ["No immediate cash was agreed, so financial recovery is 0."]
    else:
        recovery = points(min(HUNDRED, collected / borrower.recovery_benchmark * HUNDRED))
        recovery_notes = [
            f"Collected immediate cash {_g(collected)} G is scored against the {_g(borrower.recovery_benchmark)} G benchmark.",
            f"Committed recovery is {_g(committed)} G and is not added to collected cash.",
        ]
    quality, quality_checks = _deal_quality(borrower, session, adequacy=adequacy)
    dialogue, dialogue_notes = _dialogue(session)
    information, information_notes = _information(borrower, session)
    response, response_notes = _response(session)
    negotiation = points(min(HUNDRED, dialogue + information + response))
    final = points(
        recovery * weights.financial_recovery
        + quality * weights.deal_quality
        + negotiation * weights.negotiation_effectiveness
    )
    ending = session.narrative_ending or narrative_ending(borrower, session.agreement)
    breakdown = {
        "method": "collected_immediate_cash_against_benchmark",
        "weights": {
            "financial_recovery": text_money(weights.financial_recovery),
            "deal_quality": text_money(weights.deal_quality),
            "negotiation_effectiveness": text_money(weights.negotiation_effectiveness),
        },
        "financial_recovery": {
            "points": text_money(recovery),
            "weighted": text_money(recovery * weights.financial_recovery),
            "collected_cash": text_money(collected),
            "committed_recovery": text_money(committed),
            "recovery_benchmark": text_money(borrower.recovery_benchmark),
            "notes": recovery_notes,
        },
        "deal_quality": {
            "points": text_money(quality),
            "weighted": text_money(quality * weights.deal_quality),
            "checks": quality_checks,
        },
        "negotiation_effectiveness": {
            "points": text_money(negotiation),
            "weighted": text_money(negotiation * weights.negotiation_effectiveness),
            "dialogue_points": text_money(dialogue),
            "information_points": text_money(information),
            "response_points": text_money(response),
            "notes": dialogue_notes + information_notes + response_notes,
        },
        "narrative_ending": ending,
        "final_score": text_money(final),
        "notes": ["The narrative ending does not set the score. A neutral ending can outscore a positive one."],
    }
    return ScoreRecord(
        financial_recovery=recovery,
        deal_quality=quality,
        negotiation_effectiveness=negotiation,
        final_score=final,
        collected_cash=money(collected),
        committed_recovery=money(committed),
        breakdown=breakdown,
    )
