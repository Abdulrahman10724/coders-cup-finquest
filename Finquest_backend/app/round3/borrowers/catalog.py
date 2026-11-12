"""Provisional Round 3 borrower facts, dialogue, and thresholds.

These figures are competition defaults because Round 2 loan records are not in this
repository. Every team sees the same profiles until an organizer imports a loan override.
Edit this module, then update the seed migration if the database reference rows should match.
The running evaluation engine reads this module, not scattered literals in services.
"""

from decimal import Decimal

from app.round3.borrowers.models import (
    Borrower,
    Choice,
    Effects,
    NegotiationChoice,
    OfferRules,
    QuestionAnswer,
    Scene,
)
from app.round3.borrowers.money import money

M = money
ZERO = M("0")

QUESTIONS: tuple[tuple[str, str], ...] = (
    ("immediate_capacity", "How much are you realistically able to repay at present?"),
    ("incoming_payments", "Are you expecting any payments or incoming revenue in the coming weeks?"),
    ("upcoming_obligations", "Are there any major expenses or financial obligations approaching?"),
    ("difficulty_cause", "Could you explain what has affected your ability to meet the repayment schedule?"),
    ("assets_collateral", "Are there any assets or resources that could support a repayment arrangement?"),
    ("proposed_arrangement", "What repayment arrangement do you believe you could realistically maintain?"),
)
QUESTION_IDS = tuple(item[0] for item in QUESTIONS)


def _choice(choice_id: str, text: str, reply: str, nxt: str, effects: Effects, strategic: int) -> Choice:
    return Choice(choice_id, text, reply, nxt, effects, strategic)


def _scene(scene_id: str, choices: tuple[Choice, ...]) -> Scene:
    return Scene(scene_id, choices)


def _question(question_id: str, answer: str, disclosed: dict[str, str], effects: Effects) -> QuestionAnswer:
    return QuestionAnswer(question_id, answer, disclosed, effects)


def _neg(
    choice_id: str, text: str, reply: str, effects: Effects, resolution: str, effectiveness: int, **kwargs,
) -> NegotiationChoice:
    return NegotiationChoice(choice_id, text, reply, effects, resolution, effectiveness, **kwargs)


def _rules(**kwargs) -> OfferRules:
    return OfferRules(**kwargs)


def _ready(prefix: str) -> Scene:
    return _scene(f"{prefix}-ready", ())


def validate_catalog(borrowers: tuple[Borrower, ...]) -> None:
    if len(borrowers) != 6 or len({item.borrower_id for item in borrowers}) != 6:
        raise ValueError("Exactly six distinct borrowers are required.")
    for borrower in borrowers:
        if borrower.immediate_cash != borrower.admitted_cash + borrower.extra_immediate:
            raise ValueError(f"{borrower.borrower_id} cash identity failed.")
        if borrower.capacity != borrower.immediate_cash + borrower.inflow_amount - borrower.obligation_amount:
            raise ValueError(f"{borrower.borrower_id} capacity identity failed.")
        if borrower.recovery_benchmark > borrower.immediate_cash:
            raise ValueError(f"{borrower.borrower_id} benchmark exceeds immediate cash.")
        rules = borrower.rules
        scheduled = rules.counter_total - rules.counter_immediate
        if scheduled != rules.counter_installment * rules.counter_count:
            raise ValueError(f"{borrower.borrower_id} counteroffer does not add up.")
        if scheduled > borrower.net_inflow or rules.counter_immediate > borrower.immediate_cash:
            raise ValueError(f"{borrower.borrower_id} counteroffer is outside capacity.")
        if rules.counter_count and rules.counter_day < borrower.inflow_days:
            raise ValueError(f"{borrower.borrower_id} counteroffer is dated before the inflow.")
        if rules.counter_total > borrower.capacity or rules.unaffordable_above != borrower.capacity:
            raise ValueError(f"{borrower.borrower_id} capacity ceiling is inconsistent.")
        if set(borrower.questions) != set(QUESTION_IDS):
            raise ValueError(f"{borrower.borrower_id} is missing a financial question.")
        if "opening" not in borrower.scenes or f"{borrower.borrower_id}-ready" not in borrower.scenes:
            raise ValueError(f"{borrower.borrower_id} scene graph is incomplete.")
        seen: set[str] = set()
        for scene in borrower.scenes.values():
            for choice in scene.choices:
                if choice.choice_id in seen or choice.next_scene not in borrower.scenes:
                    raise ValueError(f"Broken choice {choice.choice_id}.")
                if not 0 <= choice.strategic_value <= 100:
                    raise ValueError(f"Strategic value out of range for {choice.choice_id}.")
                seen.add(choice.choice_id)
        if set(borrower.negotiation) != {1, 2}:
            raise ValueError(f"{borrower.borrower_id} must have exactly two negotiation turns.")
        for turn, choices in borrower.negotiation.items():
            if not 2 <= len(choices) <= 3:
                raise ValueError(f"{borrower.borrower_id} turn {turn} needs two or three choices.")
            for choice in choices:
                if turn == 2 and (
                    choice.resolution == "continue"
                    or (choice.resolution == "state_gate" and choice.fail_resolution == "continue")
                ):
                    raise ValueError(f"{choice.choice_id} would open a third negotiation.")
                needs_terms = choice.resolution == "compromise" or (
                    choice.resolution == "state_gate" and choice.success_resolution == "compromise"
                )
                if needs_terms:
                    total = choice.compromise_total or ZERO
                    immediate = choice.compromise_immediate or ZERO
                    count = choice.compromise_count
                    installment = choice.compromise_installment or ZERO
                    if total != immediate + installment * count:
                        raise ValueError(f"{choice.choice_id} compromise does not add up.")
        for ending in ("positive", "neutral", "negative"):
            if ending not in borrower.endings:
                raise ValueError(f"{borrower.borrower_id} is missing the {ending} ending.")


def _questions(answers: dict[str, tuple[str, dict[str, str], Effects]]) -> dict[str, QuestionAnswer]:
    return {
        question_id: _question(question_id, answers[question_id][0], answers[question_id][1], answers[question_id][2])
        for question_id in QUESTION_IDS
    }


def _standard_negotiation(
    prefix: str,
    accept_text: str,
    room_text: str,
    firm_text: str,
    second_compromise_text: str,
    walk_text: str,
    replies: dict[str, str],
    compromise: tuple[str, str, str, int, int],
    room_effects: Effects,
    firm_effects: Effects,
    firm_gate: int | None = None,
) -> dict[int, tuple[NegotiationChoice, ...]]:
    total, immediate, installment, count, day = compromise
    compromise_kwargs = dict(
        compromise_total=M(total),
        compromise_immediate=M(immediate),
        compromise_installment=M(installment),
        compromise_count=count,
        compromise_day=day,
    )
    if firm_gate is None:
        first_firm = _neg(
            f"{prefix}:neg1:firm", firm_text, replies["firm"], firm_effects, "continue", 35,
        )
        second_firm = _neg(
            f"{prefix}:neg2:compromise", second_compromise_text, replies["compromise"],
            Effects(trust=2, resistance=-4, willingness=4), "compromise", 80, **compromise_kwargs,
        )
    else:
        first_firm = _neg(
            f"{prefix}:neg1:firm", firm_text, replies["firm"], firm_effects, "state_gate", 82,
            gate_kind="willingness", gate_min=firm_gate, success_resolution="compromise",
            fail_resolution="continue", **compromise_kwargs,
        )
        second_firm = _neg(
            f"{prefix}:neg2:firm", second_compromise_text, replies["compromise"], firm_effects,
            "state_gate", 82, gate_kind="willingness", gate_min=firm_gate,
            success_resolution="compromise", fail_resolution="reject", **compromise_kwargs,
        )
    return {
        1: (
            _neg(f"{prefix}:neg1:accept", accept_text, replies["accept"], Effects(willingness=2), "accept_counter", 72),
            _neg(f"{prefix}:neg1:room", room_text, replies["room"], room_effects, "continue", 60),
            first_firm,
        ),
        2: (
            _neg(f"{prefix}:neg2:accept", accept_text, replies["accept"], Effects(), "accept_counter", 70),
            second_firm,
            _neg(f"{prefix}:neg2:walk", walk_text, replies["walk"], Effects(resistance=8, willingness=-6), "reject", 20),
        ),
    }


def _elara() -> Borrower:
    prefix = "elara-vance"
    scenes = {
        "opening": _scene("opening", (
            _choice(
                f"{prefix}:opening:careful",
                "I understand. We should look for an arrangement the atelier can actually keep.",
                "That is the tone I hoped for. I will speak plainly if the questions stay within what the business can bear.",
                f"{prefix}-care", Effects(trust=8, resistance=-6, disclosure=4, willingness=6), 78,
            ),
            _choice(
                f"{prefix}:opening:numbers",
                "Before any terms, I need a clear picture of what the atelier can pay.",
                "A fair request. Ask what you need, and I will answer from the studio books.",
                f"{prefix}-numbers", Effects(trust=4, resistance=-2, disclosure=8, willingness=4), 86,
            ),
            _choice(
                f"{prefix}:opening:firm",
                "Gringotts needs a commitment. Leaving the balance open is no longer possible.",
                "Pressure will not make the coin appear faster. I will be careful about any promise I sign.",
                f"{prefix}-firm", Effects(trust=-10, resistance=14, disclosure=-4, willingness=-8), 28,
            ),
        )),
        f"{prefix}-care": _scene(f"{prefix}-care", (
            _choice(
                f"{prefix}:care:listen",
                "Explain the constraint, and we will shape the settlement around it.",
                "Then I am ready to hear a proposal, provided the workshop can finish the commissions already promised.",
                f"{prefix}-ready", Effects(trust=4, resistance=-2, willingness=4), 70,
            ),
            _choice(
                f"{prefix}:care:push",
                "We can be patient, but the first payment still has to be meaningful.",
                "Meaningful, yes. Ruinous, no. Bring me a figure the atelier can sign.",
                f"{prefix}-ready", Effects(trust=-2, resistance=4, willingness=2), 62,
            ),
        )),
        f"{prefix}-numbers": _scene(f"{prefix}-numbers", (
            _choice(
                f"{prefix}:numbers:fit",
                "I will only propose a figure that fits cash you can release and money already earned.",
                "Good. I would rather be judged on the books than on a speech.",
                f"{prefix}-ready", Effects(disclosure=6, willingness=6), 88,
            ),
            _choice(
                f"{prefix}:numbers:now",
                "I have enough to make an offer now.",
                "Then make it a careful one. I will not sign a number the studio cannot meet.",
                f"{prefix}-ready", Effects(disclosure=-2, willingness=-2), 40,
            ),
        )),
        f"{prefix}-firm": _scene(f"{prefix}-firm", (
            _choice(
                f"{prefix}:firm:soften",
                "I was too blunt. The bank wants a settlement you can perform.",
                "Then let us begin again from the books, not from a threat.",
                f"{prefix}-ready", Effects(trust=6, resistance=-8, disclosure=4, willingness=4), 64,
            ),
            _choice(
                f"{prefix}:firm:hold",
                "The bank's position stands. We still need a clear repayment plan.",
                "You may state it. I will not pretend the atelier is richer than it is.",
                f"{prefix}-ready", Effects(trust=-4, resistance=6, willingness=-4), 35,
            ),
        )),
        f"{prefix}-ready": _ready(prefix),
    }
    questions = _questions({
        "immediate_capacity": (
            "At present the atelier can release 18,000 G without missing wages. I will not promise more than that from today's cash.",
            {"admitted_cash": "18000"}, Effects(disclosure=8, trust=2),
        ),
        "incoming_payments": (
            "A commissioned archive sale should bring 36,000 G. The buyer has asked for twenty-one days before the transfer.",
            {"inflow": "36000", "inflow_days": "21"}, Effects(disclosure=8),
        ),
        "upcoming_obligations": (
            "In fourteen days the studio owes 12,000 G for staff and the vault lease. That payment comes before any new promise.",
            {"obligation": "12000", "obligation_days": "14"}, Effects(disclosure=6),
        ),
        "difficulty_cause": (
            "A restoration patron postponed the winter contract. The work is finished; the payment is not.",
            {}, Effects(trust=2, disclosure=4),
        ),
        "assets_collateral": (
            "The manuscripts are real, but they are the stock we sell. Pledging them would stop the studio from earning the archive payment.",
            {"extra_immediate": "0", "admitted_cash": "18000"}, Effects(disclosure=4),
        ),
        "proposed_arrangement": (
            "I could keep 14,000 G now and a further 22,000 G after the archive payment. That is 36,000 G in all.",
            {"proposed_total": "36000"}, Effects(disclosure=6, willingness=2),
        ),
    })
    return Borrower(
        borrower_id=prefix, name="Elara Vance", business_name="Vance Atelier & Archive",
        profile="A restoration atelier whose winter patron has delayed payment on finished work.",
        personality_type="Diplomatic and measured", communication_style="Careful, complete sentences, few promises.",
        tone="Elegant", cooperation_level="Willing when respected", resistance_level="High if threatened",
        disclosure_tendency="Opens the books when questions are specific.",
        outstanding=M("80000"), immediate_cash=M("18000"), admitted_cash=M("18000"), extra_immediate=ZERO,
        inflow_amount=M("36000"), inflow_days=21, obligation_amount=M("12000"), obligation_days=14,
        difficulty="A restoration patron postponed payment for finished work.",
        assets_description="Catalogued manuscripts. They are working stock, not spare collateral.",
        minimum_viable=M("28000"), recovery_benchmark=M("14000"), cushion=M("4000"),
        proposed_total=M("36000"), sensible_total=M("32000"),
        initial_trust=50, initial_resistance=45, initial_disclosure=30, initial_willingness=46,
        opening_line="Thank you for writing so carefully. The atelier has had a thin season, and I would rather we agree something I can keep than a promise that collapses next month.",
        scenes=scenes, questions=questions,
        rules=_rules(
            hard_reject_below=M("20000"), counter_floor=M("24000"), accept_low=M("32000"), accept_high=M("42000"),
            unaffordable_above=M("42000"), min_immediate=M("8000"), max_immediate=M("16000"),
            willingness_flex=M("2000"), tightening=M("3000"), rule="band",
            counter_total=M("36000"), counter_immediate=M("14000"), counter_installment=M("11000"),
            counter_count=2, counter_day=28,
            counter_message="I can sign 36,000 G: 14,000 G now, then 11,000 G twice after the archive payment arrives. I will not strip the wages.",
            accept_message="Those terms respect the studio. I will sign, and the first transfer can leave today.",
            reject_message="I cannot sign that. It either starves the atelier or treats the debt as trivial.",
            positive_immediate=M("12000"), positive_total=M("34000"),
        ),
        negotiation=_standard_negotiation(
            prefix,
            "We accept the atelier's counteroffer.",
            "Could the later payments move until after the archive sale clears?",
            "The bank needs more than that counteroffer.",
            "Would 34,000 G, with 12,000 G today, be a fair compromise?",
            "Then Gringotts will close this discussion.",
            {
                "accept": "Then we are agreed. I will have the first transfer prepared.",
                "room": "The later payments already wait on that sale. I cannot move them earlier.",
                "firm": "A firmer demand does not change the buyer's date. I am still willing to discuss a number I can keep.",
                "compromise": "Yes. 34,000 G, with 12,000 G today, is a promise I can sign.",
                "walk": "Then there is nothing further I can offer. I will not invent coin.",
            },
            ("34000", "12000", "11000", 2, 28),
            Effects(trust=2, resistance=-2),
            Effects(trust=-4, resistance=8, willingness=-4),
        ),
        endings={
            "positive": "The atelier and the bank have a settlement I can keep. You will have what I promised, on the days I named.",
            "neutral": "We have an agreement, though it is tighter than I would have chosen. I will perform it exactly.",
            "negative": "We could not find a promise the atelier can keep. I am sorry. I will not sign one that breaks it.",
        },
        initials="EV", accent="#c9a24a", sort_order=1,
    )


def _rowan() -> Borrower:
    prefix = "rowan-thorne"
    scenes = {
        "opening": _scene("opening", (
            _choice(
                f"{prefix}:opening:workable",
                "I understand your situation. We would like to find a workable arrangement.",
                "I appreciate that. If the plan leaves enough to pay the crews, I can work with you.",
                f"{prefix}-workable", Effects(trust=8, resistance=-6, disclosure=4, willingness=6), 80,
            ),
            _choice(
                f"{prefix}:opening:position",
                "Before discussing terms, I would like to understand your current financial position.",
                "Please ask. I would rather you see the contract ledger than guess at it.",
                f"{prefix}-position", Effects(trust=4, resistance=-2, disclosure=10, willingness=4), 90,
            ),
            _choice(
                f"{prefix}:opening:firm",
                "Gringotts cannot afford further delays. We need a clear repayment commitment.",
                "I am not hiding from the debt. A threat does not finish the job that pays it.",
                f"{prefix}-firm", Effects(trust=-8, resistance=16, disclosure=-2, willingness=-10), 32,
            ),
        )),
        f"{prefix}-workable": _scene(f"{prefix}-workable", (
            _choice(
                f"{prefix}:workable:crews",
                "The crews should be paid. Tell me what has to stay in the business, and we will work around it.",
                "Thank you. Ask what you need. I will not dress the numbers up.",
                f"{prefix}-ready", Effects(trust=4, disclosure=4, willingness=4), 76,
            ),
            _choice(
                f"{prefix}:workable:today",
                "A workable plan still needs a payment from cash you hold today.",
                "I can do that, within what the wage chest allows. I am ready for the figure.",
                f"{prefix}-ready", Effects(willingness=2, resistance=2), 68,
            ),
        )),
        f"{prefix}-position": _scene(f"{prefix}-position", (
            _choice(
                f"{prefix}:position:ledger",
                "We will use the contract date and the wage date, not a guess.",
                "That is the right way to do it. I can live with a number built from those two dates.",
                f"{prefix}-ready", Effects(disclosure=4, willingness=6), 92,
            ),
            _choice(
                f"{prefix}:position:skip",
                "The overview is enough. I will make the offer from here.",
                "Then please leave room for the wages. The contract money is not in the chest yet.",
                f"{prefix}-ready", Effects(willingness=-2), 45,
            ),
        )),
        f"{prefix}-firm": _scene(f"{prefix}-firm", (
            _choice(
                f"{prefix}:firm:reset",
                "Let me start again. The bank wants the debt paid without stopping the excavation.",
                "Then we can talk. I was afraid you wanted the wage chest as well.",
                f"{prefix}-ready", Effects(trust=8, resistance=-10, willingness=6), 70,
            ),
            _choice(
                f"{prefix}:firm:hold",
                "The commitment still has to be clear today.",
                "Clear, yes. Impossible, no. Say the number and I will answer honestly.",
                f"{prefix}-ready", Effects(resistance=6, willingness=-4), 36,
            ),
        )),
        f"{prefix}-ready": _ready(prefix),
    }
    questions = _questions({
        "immediate_capacity": (
            "If I keep a small wage reserve, I can send 9,000 G today. That is the cash in the chest.",
            {"admitted_cash": "9000"}, Effects(disclosure=8, trust=2),
        ),
        "incoming_payments": (
            "We are expecting approximately 40,000 G from a completed excavation contract. However, the client has indicated that the transfer may take another three weeks.",
            {"inflow": "40000", "inflow_days": "21"}, Effects(disclosure=8, trust=2),
        ),
        "upcoming_obligations": (
            "The crews are owed 15,000 G in ten days. If that wage payment slips, the contract that funds your settlement stops.",
            {"obligation": "15000", "obligation_days": "10"}, Effects(disclosure=6, trust=2),
        ),
        "difficulty_cause": (
            "A flooded worksite delayed the client's release. The excavation is finished. The transfer is the part I cannot hurry.",
            {}, Effects(trust=2, disclosure=4),
        ),
        "assets_collateral": (
            "The equipment is on the dig. Selling it would stop the crew from closing the contract that pays this debt.",
            {"extra_immediate": "0", "admitted_cash": "9000"}, Effects(disclosure=4),
        ),
        "proposed_arrangement": (
            "I can maintain 7,000 G today and the balance after the contract pays, 31,000 G in total. More than that takes the wages.",
            {"proposed_total": "31000"}, Effects(disclosure=6, willingness=2),
        ),
    })
    return Borrower(
        borrower_id=prefix, name="Rowan Thorne", business_name="Thorne Excavation Company",
        profile="A working excavation company waiting on a finished contract while crew wages come due.",
        personality_type="Sincere and operational", communication_style="Direct, respectful, worried about the crews.",
        tone="Earnest", cooperation_level="High when the business is understood", resistance_level="High under threat",
        disclosure_tendency="Volunteers the ledger when asked plainly.",
        outstanding=M("64000"), immediate_cash=M("9000"), admitted_cash=M("9000"), extra_immediate=ZERO,
        inflow_amount=M("40000"), inflow_days=21, obligation_amount=M("15000"), obligation_days=10,
        difficulty="A flood delayed the client's payment on a completed excavation.",
        assets_description="Excavation equipment needed to finish and certify the job.",
        minimum_viable=M("24000"), recovery_benchmark=M("8000"), cushion=M("1000"),
        proposed_total=M("31000"), sensible_total=M("28000"),
        initial_trust=55, initial_resistance=40, initial_disclosure=35, initial_willingness=48,
        opening_line="Thank you for reaching out. The last few months have been rather difficult for the excavation company. I am hoping we can resolve this without putting the remaining crews at risk.",
        scenes=scenes, questions=questions,
        rules=_rules(
            hard_reject_below=M("16000"), counter_floor=M("20000"), accept_low=M("28000"), accept_high=M("34000"),
            unaffordable_above=M("34000"), min_immediate=M("5000"), max_immediate=M("8000"),
            willingness_flex=M("2000"), tightening=M("2000"), rule="band",
            counter_total=M("31000"), counter_immediate=M("7000"), counter_installment=M("12000"),
            counter_count=2, counter_day=24,
            counter_message="I can do 31,000 G: 7,000 G today, then 12,000 G twice once the contract transfer arrives. That leaves the crews paid.",
            accept_message="That plan pays the crews and the bank. I accept it.",
            reject_message="I cannot take that number home to the crews. The answer is no.",
            positive_immediate=M("7000"), positive_total=M("30000"),
        ),
        negotiation=_standard_negotiation(
            prefix,
            "We accept your counteroffer.",
            "Can we keep the later payments tied to the contract transfer, on a date the crews can survive?",
            "The bank needs a firmer commitment than the one you just offered.",
            "Would 30,000 G work if 7,000 G is paid today and the rest follows the contract?",
            "If that is the limit, Gringotts will record the negotiation as refused.",
            {
                "accept": "Then send the papers. I will meet the 7,000 G today and the rest when the client pays.",
                "room": "The later money cannot move before the client transfers. Three weeks is the honest date.",
                "firm": "A harder line does not bring the client's coin early. I am still here if the figure fits the wage chest.",
                "compromise": "Yes. 30,000 G, with 7,000 G today and the rest after the transfer, is a promise I can keep.",
                "walk": "Then I have to refuse. I will not spend the crew's wages to look agreeable.",
            },
            ("30000", "7000", "11500", 2, 24),
            Effects(trust=2, willingness=4),
            Effects(trust=-4, resistance=12, willingness=-8),
        ),
        endings={
            "positive": "We have a settlement the crews can live with. You will see the first payment today and the rest when the client pays.",
            "neutral": "I can sign this, though it is tighter than the dig can comfortably spare. I will keep the dates.",
            "negative": "I cannot agree those terms without stopping the work that would have paid you. I am sorry.",
        },
        initials="RT", accent="#86efac", sort_order=2,
    )


def _mira() -> Borrower:
    prefix = "mira-selwyn"
    scenes = {
        "opening": _scene("opening", (
            _choice(
                f"{prefix}:opening:respect",
                "The bank is here to agree a precise settlement, not to question the standing of the glasshouse.",
                "That is the correct footing. Precision I can answer. Pity I will not.",
                f"{prefix}-respect", Effects(trust=6, resistance=-8, disclosure=8, willingness=8), 84,
            ),
            _choice(
                f"{prefix}:opening:soft",
                "I am sorry the season has been hard. We will do whatever feels comfortable.",
                "Comfort is not a term. If Gringotts has a figure, state it as a figure.",
                f"{prefix}-soft", Effects(trust=-4, resistance=8, disclosure=-4, willingness=-10), 22,
            ),
            _choice(
                f"{prefix}:opening:firm",
                "The debt is due. The glasshouse's reputation does not change the balance.",
                "Nor does a lecture change my cash. Speak to the number, or we will finish quickly.",
                f"{prefix}-firm", Effects(trust=-6, resistance=10, disclosure=2, willingness=-4), 48,
            ),
        )),
        f"{prefix}-respect": _scene(f"{prefix}-respect", (
            _choice(
                f"{prefix}:respect:books",
                "I will use the commission and the guild dues, and I will not ask the glasshouse to look distressed.",
                "Good. The books are available. The apology is not required.",
                f"{prefix}-ready", Effects(disclosure=6, willingness=4), 86,
            ),
            _choice(
                f"{prefix}:respect:offer",
                "Then I will put a proposal in front of you.",
                "Do. I will accept a precise arrangement and refuse a sentimental one.",
                f"{prefix}-ready", Effects(willingness=2), 64,
            ),
        )),
        f"{prefix}-soft": _scene(f"{prefix}-soft", (
            _choice(
                f"{prefix}:soft:correct",
                "You are right. Let me stay with the figures.",
                "Better. I will answer a commercial question.",
                f"{prefix}-ready", Effects(trust=4, resistance=-6, disclosure=6, willingness=6), 60,
            ),
            _choice(
                f"{prefix}:soft:hold",
                "I was only trying to make this easier on the house.",
                "Ease is not the point. The house is solvent. The timing is the issue.",
                f"{prefix}-ready", Effects(resistance=4, willingness=-4), 24,
            ),
        )),
        f"{prefix}-firm": _scene(f"{prefix}-firm", (
            _choice(
                f"{prefix}:firm:commercial",
                "Then here is the commercial point: a dated settlement, not a judgement on the name.",
                "That, I will hear.",
                f"{prefix}-ready", Effects(trust=4, resistance=-4, disclosure=4, willingness=4), 70,
            ),
            _choice(
                f"{prefix}:firm:hold",
                "The balance is the only point I intend to discuss.",
                "Then make the offer. I will not fill the silence for you.",
                f"{prefix}-ready", Effects(resistance=4, disclosure=-2), 40,
            ),
        )),
        f"{prefix}-ready": _ready(prefix),
    }
    questions = _questions({
        "immediate_capacity": (
            "The house can release 27,000 G today without closing a furnace. I keep a reserve because a cold kiln is not a saving.",
            {"admitted_cash": "27000"}, Effects(disclosure=6),
        ),
        "incoming_payments": (
            "A gallery commission of 22,000 G is due in thirty days. It is contracted. It is not in the drawer.",
            {"inflow": "22000", "inflow_days": "30"}, Effects(disclosure=8),
        ),
        "upcoming_obligations": (
            "Guild dues and kiln fuel come to 6,000 G in twelve days. They are paid before any gesture to the bank.",
            {"obligation": "6000", "obligation_days": "12"}, Effects(disclosure=6),
        ),
        "difficulty_cause": (
            "A patron cancelled a large commission after the glass was already drawn. I do not advertise that fact.",
            {}, Effects(disclosure=8, resistance=-2),
        ),
        "assets_collateral": (
            "The glasshouse and the finished pieces are the business. They are not spare stock I will pledge for a faster signature.",
            {"extra_immediate": "0", "admitted_cash": "27000"}, Effects(disclosure=2, resistance=2),
        ),
        "proposed_arrangement": (
            "A serious arrangement is 36,000 G: 20,000 G now and the rest after the gallery pays. Anything smaller looks like a favour.",
            {"proposed_total": "36000"}, Effects(willingness=2, disclosure=4),
        ),
    })
    return Borrower(
        borrower_id=prefix, name="Mira Selwyn", business_name="Selwyn Glassworks",
        profile="A proud glasshouse with real cash and a cancelled commission it does not like to discuss.",
        personality_type="Proud and composed", communication_style="Formal, defensive, precise.",
        tone="Sophisticated", cooperation_level="Conditional on respect", resistance_level="High if patronised",
        disclosure_tendency="Withholds the cancelled commission unless asked directly.",
        outstanding=M("95000"), immediate_cash=M("27000"), admitted_cash=M("27000"), extra_immediate=ZERO,
        inflow_amount=M("22000"), inflow_days=30, obligation_amount=M("6000"), obligation_days=12,
        difficulty="A patron cancelled a commission after the glass had been drawn.",
        assets_description="The glasshouse and finished pieces. They are the operating business.",
        minimum_viable=M("30000"), recovery_benchmark=M("20000"), cushion=M("7000"),
        proposed_total=M("36000"), sensible_total=M("34000"),
        initial_trust=40, initial_resistance=62, initial_disclosure=22, initial_willingness=44,
        opening_line="The glasshouse meets its obligations when the books allow it. I do not intend to discuss the Selwyn name as though it were a failing shop.",
        scenes=scenes, questions=questions,
        rules=_rules(
            hard_reject_below=M("22000"), counter_floor=M("26000"), accept_low=M("32000"), accept_high=M("40000"),
            unaffordable_above=M("43000"), min_immediate=M("16000"), max_immediate=M("22000"),
            willingness_flex=M("2000"), tightening=M("3000"), rule="band",
            counter_total=M("36000"), counter_immediate=M("20000"), counter_installment=M("8000"),
            counter_count=2, counter_day=32,
            counter_message="I will sign 36,000 G: 20,000 G today and 8,000 G twice after the gallery pays. That is a commercial offer, not a plea.",
            accept_message="The figures are precise enough. I accept.",
            reject_message="That proposal is either an insult or a way to stop the furnaces. I decline.",
            positive_immediate=M("18000"), positive_total=M("34000"),
        ),
        negotiation=_standard_negotiation(
            prefix,
            "The glasshouse's counteroffer is accepted.",
            "Can the later instalments wait until the gallery commission is in hand?",
            "Gringotts considers that counteroffer light against the balance.",
            "A compromise of 34,000 G, with 18,000 G today, would settle this cleanly.",
            "Then the bank will close the correspondence.",
            {
                "accept": "Agreed. Have the instrument drawn. I will release 20,000 G today.",
                "room": "They already wait on the gallery. I will not pretend the money is early.",
                "firm": "Light is your word. The furnaces still have to fire. I will look at one precise alternative.",
                "compromise": "34,000 G, with 18,000 G today, is acceptable. Do not ask me to call it generous.",
                "walk": "Then we are finished. I will not haggle for the appearance of distress.",
            },
            ("34000", "18000", "8000", 2, 32),
            Effects(resistance=-2, willingness=2),
            Effects(resistance=6, willingness=-2),
        ),
        endings={
            "positive": "The glasshouse has signed. The payment will be made as a commercial settlement, not as a rescue.",
            "neutral": "I have signed a lesser arrangement. It will be performed. It will not be discussed.",
            "negative": "There is no agreement. The glasshouse remains open, and this correspondence is closed.",
        },
        initials="MS", accent="#c084fc", sort_order=3,
    )


def _cassian() -> Borrower:
    prefix = "cassian-vane"
    scenes = {
        "opening": _scene("opening", (
            _choice(
                f"{prefix}:opening:precise",
                "We will tie any proposal to cash you hold and receipts you have already earned.",
                "Good. Cash, the factoring receipt, and the supplier diary. Those are the only inputs that matter.",
                f"{prefix}-precise", Effects(trust=4, resistance=-4, disclosure=8, willingness=12), 92,
            ),
            _choice(
                f"{prefix}:opening:empathy",
                "I know this is a difficult moment. We want a result that feels fair.",
                "Fair is not a quantity. Bring me dates and amounts, or we are wasting the meeting.",
                f"{prefix}-empathy", Effects(trust=-4, resistance=6, disclosure=-4, willingness=-10), 24,
            ),
            _choice(
                f"{prefix}:opening:firm",
                "The exposure is large. Gringotts will expect a substantial immediate payment.",
                "Substantial is acceptable if it survives the supplier settlement. Name the constraint.",
                f"{prefix}-firm", Effects(resistance=6, disclosure=4, willingness=2), 55,
            ),
        )),
        f"{prefix}-precise": _scene(f"{prefix}-precise", (
            _choice(
                f"{prefix}:precise:diary",
                "I will not schedule the bank ahead of a supplier settlement you have already dated.",
                "Then your offer has a chance of being rational. Continue.",
                f"{prefix}-ready", Effects(disclosure=4, willingness=4), 90,
            ),
            _choice(
                f"{prefix}:precise:now",
                "I have the shape of it. I will put the offer in writing.",
                "Put the arithmetic in writing. I will check it against the diary.",
                f"{prefix}-ready", Effects(willingness=2), 70,
            ),
        )),
        f"{prefix}-empathy": _scene(f"{prefix}-empathy", (
            _choice(
                f"{prefix}:empathy:correct",
                "Understood. I will stay with cash, the receipt, and the supplier date.",
                "That is a usable correction.",
                f"{prefix}-ready", Effects(trust=4, resistance=-4, disclosure=8, willingness=8), 66,
            ),
            _choice(
                f"{prefix}:empathy:hold",
                "I am still mainly concerned that the outcome feels sustainable.",
                "Then we do not yet have a proposal. Feelings do not clear a ledger.",
                f"{prefix}-ready", Effects(willingness=-8, resistance=4), 20,
            ),
        )),
        f"{prefix}-firm": _scene(f"{prefix}-firm", (
            _choice(
                f"{prefix}:firm:buffer",
                "Substantial, yes, but not a payment that breaks the supplier settlement.",
                "Correct. A buffer stays. The rest can be discussed.",
                f"{prefix}-ready", Effects(willingness=6, disclosure=4), 78,
            ),
            _choice(
                f"{prefix}:firm:hold",
                "The immediate payment is the part the bank will judge first.",
                "Then calculate it after the suppliers, not before. I will review the offer.",
                f"{prefix}-ready", Effects(resistance=4, willingness=-2), 48,
            ),
        )),
        f"{prefix}-ready": _ready(prefix),
    }
    questions = _questions({
        "immediate_capacity": (
            "Operating cash is 35,000 G. A rational offer leaves the supplier buffer untouched. I can discuss up to 30,000 G of it.",
            {"admitted_cash": "35000"}, Effects(disclosure=8),
        ),
        "incoming_payments": (
            "A factoring receipt of 50,000 G is due in fourteen days. It is assigned, and it is not early.",
            {"inflow": "50000", "inflow_days": "14"}, Effects(disclosure=8),
        ),
        "upcoming_obligations": (
            "Suppliers are due 28,000 G in seven days. That settlement is senior to any new instalment.",
            {"obligation": "28000", "obligation_days": "7"}, Effects(disclosure=8),
        ),
        "difficulty_cause": (
            "A buyer paid by factoring rather than cash. The receipt exists. The timing does not match the old schedule.",
            {}, Effects(disclosure=4),
        ),
        "assets_collateral": (
            "The factoring receipt is the asset that matters. The office and the books do not raise extra cash this week.",
            {"extra_immediate": "0", "admitted_cash": "35000"}, Effects(disclosure=4),
        ),
        "proposed_arrangement": (
            "The rational settlement is 50,000 G: 28,000 G now and 22,000 G after the receipt, once suppliers are paid.",
            {"proposed_total": "50000"}, Effects(willingness=4, disclosure=4),
        ),
    })
    return Borrower(
        borrower_id=prefix, name="Cassian Vane", business_name="Vane & Meridian Factors",
        profile="A factoring house with cash, a dated receipt, and a supplier settlement it will not skip.",
        personality_type="Analytical and commercial", communication_style="Short, numerical, impatient with vague language.",
        tone="Precise", cooperation_level="High when the arithmetic is explicit", resistance_level="High when the talk is vague",
        disclosure_tendency="States figures when the question is a figure.",
        outstanding=M("120000"), immediate_cash=M("35000"), admitted_cash=M("35000"), extra_immediate=ZERO,
        inflow_amount=M("50000"), inflow_days=14, obligation_amount=M("28000"), obligation_days=7,
        difficulty="A buyer paid through factoring, so the cash arrives later than the old schedule.",
        assets_description="The assigned factoring receipt. Premises do not produce extra immediate cash.",
        minimum_viable=M("40000"), recovery_benchmark=M("30000"), cushion=M("5000"),
        proposed_total=M("50000"), sensible_total=M("48000"),
        initial_trust=48, initial_resistance=50, initial_disclosure=40, initial_willingness=52,
        opening_line="State the proposed recovery in numbers. I will compare it with cash, dated receipts, and the supplier settlement already in the diary.",
        scenes=scenes, questions=questions,
        rules=_rules(
            hard_reject_below=M("30000"), counter_floor=M("36000"), accept_low=M("45000"), accept_high=M("56000"),
            unaffordable_above=M("57000"), min_immediate=M("20000"), max_immediate=M("32000"),
            willingness_flex=M("3000"), tightening=M("4000"), rule="band",
            counter_total=M("50000"), counter_immediate=M("28000"), counter_installment=M("11000"),
            counter_count=2, counter_day=18,
            counter_message="My counteroffer is 50,000 G: 28,000 G today and 11,000 G twice after the factoring receipt. Suppliers stay ahead of you.",
            accept_message="The arithmetic holds. I accept.",
            reject_message="The proposal fails the diary. I reject it.",
            positive_immediate=M("26000"), positive_total=M("48000"),
        ),
        negotiation=_standard_negotiation(
            prefix,
            "We accept the 50,000 G counteroffer.",
            "Can the instalments stay behind the supplier settlement and the factoring date?",
            "The bank wants a larger immediate figure than 28,000 G.",
            "48,000 G, with 26,000 G today, would leave your supplier buffer intact.",
            "Then the offer is withdrawn.",
            {
                "accept": "Accepted. 28,000 G will be released today. The rest follows the receipt.",
                "room": "They are already behind both dates. There is nothing earlier to offer.",
                "firm": "A larger immediate figure collides with the suppliers. I will consider one alternative if the buffer survives.",
                "compromise": "48,000 G with 26,000 G today clears the diary. I accept that compromise.",
                "walk": "Then the discussion is closed. I will not break a supplier date for a speech.",
            },
            ("48000", "26000", "11000", 2, 18),
            Effects(willingness=2),
            Effects(resistance=8, willingness=-6),
        ),
        endings={
            "positive": "The settlement matches the diary. You have an agreement, and the dates are the ones in the books.",
            "neutral": "I have accepted a workable compromise. It is not the figure I would have opened with.",
            "negative": "No agreement. The proposal did not survive the supplier date.",
        },
        initials="CV", accent="#7dd3fc", sort_order=4,
    )


def _lyra() -> Borrower:
    prefix = "lyra-pendelton"
    scenes = {
        "opening": _scene("opening", (
            _choice(
                f"{prefix}:opening:evidence",
                "The timetable still has an unpaid balance. I want the cash position, not the story.",
                "The cash position is healthy. That does not mean I intend to empty it because a bell rang.",
                f"{prefix}-evidence", Effects(trust=2, disclosure=8, willingness=10), 88,
            ),
            _choice(
                f"{prefix}:opening:concession",
                "We can be flexible if a smaller figure would help the new route.",
                "How practical of you. A smaller figure would help me enormously.",
                f"{prefix}-concession", Effects(trust=4, resistance=-6, willingness=-12), 18,
            ),
            _choice(
                f"{prefix}:opening:firm",
                "The bank will not be talked out of a serious payment. The route can afford one.",
                "Afford is a word bankers enjoy. Make the case with the ticket book, not with a warning.",
                f"{prefix}-firm", Effects(trust=-2, resistance=6, disclosure=4, willingness=14), 80,
            ),
        )),
        f"{prefix}-evidence": _scene(f"{prefix}-evidence", (
            _choice(
                f"{prefix}:evidence:book",
                "The ticket book can support a serious immediate payment and still fly the route.",
                "If you can say that from the book, I will listen. I do not concede it yet.",
                f"{prefix}-ready", Effects(willingness=8, disclosure=4), 84,
            ),
            _choice(
                f"{prefix}:evidence:soft",
                "Perhaps a modest payment would be enough to show goodwill.",
                "Goodwill is cheap. I am glad we agree.",
                f"{prefix}-ready", Effects(willingness=-8, resistance=-4), 22,
            ),
        )),
        f"{prefix}-concession": _scene(f"{prefix}-concession", (
            _choice(
                f"{prefix}:concession:recover",
                "I misspoke. Flexibility does not mean a token payment.",
                "A pity. For a moment this was going to be easy.",
                f"{prefix}-ready", Effects(willingness=10, resistance=4), 58,
            ),
            _choice(
                f"{prefix}:concession:hold",
                "A reduced settlement really would be the simplest path.",
                "Then write the small number down. I am unlikely to argue with it.",
                f"{prefix}-ready", Effects(willingness=-6), 16,
            ),
        )),
        f"{prefix}-firm": _scene(f"{prefix}-firm", (
            _choice(
                f"{prefix}:firm:case",
                "Dock fees are small beside the cash already in the route. The balance should move.",
                "You have at least read the distinction. Continue.",
                f"{prefix}-ready", Effects(willingness=6, disclosure=4), 82,
            ),
            _choice(
                f"{prefix}:firm:bluster",
                "I expect a payment today because the bank expects one.",
                "Expectation is not a reason. Try again with a fact, or don't.",
                f"{prefix}-ready", Effects(trust=-4, resistance=6, willingness=-4), 30,
            ),
        )),
        f"{prefix}-ready": _ready(prefix),
    }
    questions = _questions({
        "immediate_capacity": (
            "The route is holding 42,000 G. I can pay from it. Whether I will is the conversation you are having.",
            {"admitted_cash": "42000"}, Effects(disclosure=6),
        ),
        "incoming_payments": (
            "Ticket receipts of about 12,000 G arrive in ten days. They are useful. They are not the point. The cash is already here.",
            {"inflow": "12000", "inflow_days": "10"}, Effects(disclosure=4),
        ),
        "upcoming_obligations": (
            "Dock fees of 6,000 G fall due in five days. They are ordinary. They are not a reason to leave your balance untouched.",
            {"obligation": "6000", "obligation_days": "5"}, Effects(disclosure=4),
        ),
        "difficulty_cause": (
            "I put receipts into a new route. Call it timing if you need a softer word. The cash did not disappear.",
            {}, Effects(disclosure=8, resistance=2),
        ),
        "assets_collateral": (
            "Two sky barges secure the route. Selling one would amuse nobody and is not required to pay you.",
            {"extra_immediate": "0", "admitted_cash": "42000"}, Effects(disclosure=2),
        ),
        "proposed_arrangement": (
            "If you want this done quietly, 28,000 G today closes the noise. I would not offer more than that unprompted.",
            {"proposed_total": "28000"}, Effects(willingness=-4),
        ),
    })
    compromise = dict(
        compromise_total=M("40000"), compromise_immediate=M("36000"),
        compromise_installment=M("4000"), compromise_count=1, compromise_day=12,
    )
    negotiation = {
        1: (
            _neg(
                f"{prefix}:neg1:accept",
                "We will take the counteroffer and close the file.",
                "Sensible. I prefer a file that closes.",
                Effects(willingness=-2), "accept_counter", 40,
            ),
            _neg(
                f"{prefix}:neg1:room",
                "Could we spread more of this over the ticket receipts so the route keeps its cash?",
                "Spreading it is convenient for me. It is not much of a negotiation.",
                Effects(willingness=-6), "continue", 25,
            ),
            _neg(
                f"{prefix}:neg1:firm",
                "The route is holding the cash. A serious settlement is 40,000 G, most of it now.",
                "You are finally talking about the money that exists. I will answer that properly if you hold the line.",
                Effects(willingness=12, resistance=4), "state_gate", 84,
                gate_kind="willingness", gate_min=60, success_resolution="compromise",
                fail_resolution="continue", **compromise,
            ),
        ),
        2: (
            _neg(
                f"{prefix}:neg2:accept",
                "We accept the counteroffer.",
                "Then we are done. The smaller paper will do.",
                Effects(), "accept_counter", 35,
            ),
            _neg(
                f"{prefix}:neg2:firm",
                "This is the last opportunity. 40,000 G, with 36,000 G today, matches the cash you hold.",
                "Very well. The route can pay 36,000 G today and 4,000 G when the tickets clear. Do not expect a thank-you.",
                Effects(willingness=8, resistance=2), "state_gate", 84,
                gate_kind="willingness", gate_min=60, success_resolution="compromise",
                fail_resolution="reject", **compromise,
            ),
            _neg(
                f"{prefix}:neg2:walk",
                "If you will not move, the bank closes this correspondence.",
                "Close it, then. I was never short of an exit.",
                Effects(resistance=6), "reject", 15,
            ),
        ),
    }
    return Borrower(
        borrower_id=prefix, name="Lyra Pendelton", business_name="Pendelton Skyroute",
        profile="A liquid air route that diverted receipts into expansion and does not feel short of cash.",
        personality_type="Confident and persuasive", communication_style="Quick, dismissive, commercially sharp.",
        tone="Assured", cooperation_level="Low unless the officer holds a serious line",
        resistance_level="Performs cooperation while pushing the number down",
        disclosure_tendency="Admits the cash is there and argues about whether to use it.",
        outstanding=M("70000"), immediate_cash=M("42000"), admitted_cash=M("42000"), extra_immediate=ZERO,
        inflow_amount=M("12000"), inflow_days=10, obligation_amount=M("6000"), obligation_days=5,
        difficulty="Receipts were diverted into a new route and described as a timing issue.",
        assets_description="Two sky barges. They are operating assets, and the cash is already available.",
        minimum_viable=M("25000"), recovery_benchmark=M("40000"), cushion=M("2000"),
        proposed_total=M("28000"), sensible_total=M("38000"),
        initial_trust=42, initial_resistance=58, initial_disclosure=28, initial_willingness=38,
        opening_line="The route is flying and the ticket book is healthy. I assume Gringotts called because someone prefers a dramatic story to a timetable.",
        scenes=scenes, questions=questions,
        rules=_rules(
            hard_reject_below=M("18000"), counter_floor=M("22000"), accept_low=M("38000"), accept_high=M("48000"),
            unaffordable_above=M("48000"), min_immediate=M("30000"), max_immediate=M("40000"),
            willingness_flex=ZERO, tightening=ZERO, rule="lyra", gate_willingness=55,
            counter_total=M("34000"), counter_immediate=M("28000"), counter_installment=M("6000"),
            counter_count=1, counter_day=12,
            counter_message="I will go to 34,000 G: 28,000 G today and 6,000 G when the next tickets clear. That is more than enough theatre.",
            accept_message="Fine. The route can pay that without a speech. Draw it up.",
            reject_message="No. Come back when the number sounds like a negotiation rather than a hope or a lecture.",
            positive_immediate=M("34000"), positive_total=M("38000"),
        ),
        negotiation=negotiation,
        endings={
            "positive": "The route will pay. You held the number. I dislike that, and I will still honour it.",
            "neutral": "You have a signature. It is not the recovery your bells were ringing for, but it is a signature.",
            "negative": "No agreement. The route continues, and this conversation does not.",
        },
        initials="LP", accent="#fbbf24", sort_order=5,
    )


def _dorian() -> Borrower:
    prefix = "dorian-blackwood"
    scenes = {
        "opening": _scene("opening", (
            _choice(
                f"{prefix}:opening:patient",
                "I will ask only for the records that change a settlement, and I will read them before I name a figure.",
                "A disciplined approach. I am more inclined to set a paper on the table for someone who intends to read it.",
                f"{prefix}-patient", Effects(trust=6, resistance=-4, disclosure=8, willingness=4), 86,
            ),
            _choice(
                f"{prefix}:opening:blunt",
                "We do not have time for a tour of the conservatory. What can you pay this week?",
                "This week, what I choose to mention. A blunt question usually receives a narrow answer.",
                f"{prefix}-blunt", Effects(trust=-8, resistance=10, disclosure=-6, willingness=-4), 30,
            ),
            _choice(
                f"{prefix}:opening:firm",
                "Selective answers will not reduce the balance. The bank expects a complete picture.",
                "Completeness is a matter of relevance. Ask a relevant question and I may answer it.",
                f"{prefix}-firm", Effects(resistance=8, disclosure=2, willingness=2), 58,
            ),
        )),
        f"{prefix}-patient": _scene(f"{prefix}-patient", (
            _choice(
                f"{prefix}:patient:relevant",
                "Relevant means cash, dated income, obligations, and any reserve that can actually be released.",
                "That is a fair boundary. I will stay inside it.",
                f"{prefix}-ready", Effects(disclosure=6, trust=2, willingness=2), 88,
            ),
            _choice(
                f"{prefix}:patient:hurry",
                "I would rather move to a number now.",
                "Then you will be pricing the page I have shown you, not the page I have not.",
                f"{prefix}-ready", Effects(disclosure=-2), 42,
            ),
        )),
        f"{prefix}-blunt": _scene(f"{prefix}-blunt", (
            _choice(
                f"{prefix}:blunt:repair",
                "That was too sharp. I need the reserve and the wages, not a tour.",
                "A better question. I can answer a better question.",
                f"{prefix}-ready", Effects(trust=4, resistance=-4, disclosure=6), 64,
            ),
            _choice(
                f"{prefix}:blunt:hold",
                "A narrow answer is still an answer. I can offer on that basis.",
                "You can. You should not expect it to describe the whole conservatory.",
                f"{prefix}-ready", Effects(disclosure=-2, resistance=4), 28,
            ),
        )),
        f"{prefix}-firm": _scene(f"{prefix}-firm", (
            _choice(
                f"{prefix}:firm:specific",
                "Then I will be specific. I want operating cash, the tuition date, the wages, and any client reserve.",
                "Specific questions are easier to respect. Ask them.",
                f"{prefix}-ready", Effects(disclosure=6, resistance=-2), 80,
            ),
            _choice(
                f"{prefix}:firm:hold",
                "I will decide which papers matter.",
                "Of course. And I will decide which papers you receive.",
                f"{prefix}-ready", Effects(resistance=4, disclosure=-4), 34,
            ),
        )),
        f"{prefix}-ready": _ready(prefix),
    }
    questions = _questions({
        "immediate_capacity": (
            "From the operating drawer, 15,000 G. I would not call any larger sum available today.",
            {"admitted_cash": "15000"}, Effects(disclosure=4),
        ),
        "incoming_payments": (
            "Tuition receipts of 25,000 G are expected in twenty-eight days. Students have enrolled. The bursar has not yet received the draft.",
            {"inflow": "25000", "inflow_days": "28"}, Effects(disclosure=6),
        ),
        "upcoming_obligations": (
            "Faculty wages of 8,000 G are due in nine days. A conservatory that misses wages does not remain a conservatory.",
            {"obligation": "8000", "obligation_days": "9"}, Effects(disclosure=6),
        ),
        "difficulty_cause": (
            "A patron's draft was held by his estate. The students remain. The timing of the old note does not.",
            {}, Effects(disclosure=4, trust=2),
        ),
        "assets_collateral": (
            "There is a client escrow of 20,000 G that can be released within five days. I do not usually mention it beside the 15,000 G in the operating drawer.",
            {"extra_immediate": "20000", "admitted_cash": "15000"}, Effects(disclosure=35, trust=-2),
        ),
        "proposed_arrangement": (
            "On the papers I usually show, 31,000 G is maintainable: 15,000 G now and 16,000 G after tuition.",
            {"proposed_total": "31000"}, Effects(disclosure=2),
        ),
    })
    revealed = dict(
        compromise_total=M("40000"), compromise_immediate=M("26000"),
        compromise_installment=M("14000"), compromise_count=1, compromise_day=30,
    )
    negotiation = {
        1: (
            _neg(
                f"{prefix}:neg1:accept",
                "We accept the counteroffer based on the operating drawer.",
                "A tidy outcome. I will have the 15,000 G released.",
                Effects(), "accept_counter", 55,
            ),
            _neg(
                f"{prefix}:neg1:escrow",
                "The client escrow can support a more complete settlement. I would like the offer to include it.",
                "You have been reading carefully. If that reserve is truly on the table, I can discuss a larger paper.",
                Effects(disclosure=4, resistance=2), "state_gate", 86,
                gate_kind="disclosure", gate_min=50, success_resolution="compromise",
                fail_resolution="continue", **revealed,
            ),
            _neg(
                f"{prefix}:neg1:rest",
                "We can stay with the smaller arrangement if the reserve is uncomfortable to discuss.",
                "Comfort is a pleasant word. The smaller paper remains my offer.",
                Effects(resistance=-2), "continue", 40,
            ),
        ),
        2: (
            _neg(
                f"{prefix}:neg2:accept",
                "We accept the counteroffer.",
                "Then let us sign the paper that is actually in front of us.",
                Effects(), "accept_counter", 50,
            ),
            _neg(
                f"{prefix}:neg2:escrow",
                "This is the last chance to include the escrow. 40,000 G, with 26,000 G now, uses the reserve and leaves the wages.",
                "Since you have named it properly, I will include it. 26,000 G now and 14,000 G after tuition.",
                Effects(disclosure=2), "state_gate", 86,
                gate_kind="disclosure", gate_min=50, success_resolution="compromise",
                fail_resolution="reject", **revealed,
            ),
            _neg(
                f"{prefix}:neg2:walk",
                "If the reserve stays off the table, Gringotts will close the file.",
                "Then the file closes. I do not fill silence with extra coin.",
                Effects(resistance=4), "reject", 25,
            ),
        ),
    }
    return Borrower(
        borrower_id=prefix, name="Dorian Blackwood", business_name="Blackwood Conservatory",
        profile="A polished conservatory that volunteers the operating drawer and keeps a client escrow unmentioned.",
        personality_type="Diplomatic and evasive", communication_style="Polished, selective, never quite complete.",
        tone="Courteous", cooperation_level="Formal, limited", resistance_level="High when pressed carelessly",
        disclosure_tendency="Reveals the escrow only when assets are asked about, and resents a blunt demand.",
        outstanding=M("110000"), immediate_cash=M("35000"), admitted_cash=M("15000"), extra_immediate=M("20000"),
        inflow_amount=M("25000"), inflow_days=28, obligation_amount=M("8000"), obligation_days=9,
        difficulty="A patron's estate held a draft. Tuition remains, but the old date does not.",
        assets_description="A client escrow of 20,000 G, releasable within five days, plus the operating drawer.",
        minimum_viable=M("30000"), recovery_benchmark=M("30000"), cushion=M("5000"),
        proposed_total=M("31000"), sensible_total=M("38000"),
        initial_trust=44, initial_resistance=55, initial_disclosure=20, initial_willingness=42,
        opening_line="How good of you to write. The conservatory's affairs are in hand, though of course one must be selective about which papers one sets on the table.",
        scenes=scenes, questions=questions,
        rules=_rules(
            hard_reject_below=M("18000"), counter_floor=M("22000"), accept_low=M("36000"), accept_high=M("50000"),
            unaffordable_above=M("52000"), min_immediate=M("20000"), max_immediate=M("32000"),
            willingness_flex=ZERO, tightening=ZERO, rule="dorian", gate_disclosure=50,
            path_a_low=M("26000"), path_a_high=M("36000"), path_a_immediate_max=M("15000"),
            path_b_low=M("38000"), path_b_high=M("50000"), path_b_immediate_min=M("22000"),
            path_b_immediate_max=M("32000"),
            counter_total=M("31000"), counter_immediate=M("15000"), counter_installment=M("16000"),
            counter_count=1, counter_day=30,
            counter_message="On the operating drawer, I can offer 31,000 G: 15,000 G now and 16,000 G after tuition.",
            accept_message="The paper you have drawn matches a reserve I am prepared to use. I accept.",
            reject_message="I will not sign a figure built on a guess. The correspondence can end here.",
            positive_immediate=M("26000"), positive_total=M("38000"),
        ),
        negotiation=negotiation,
        endings={
            "positive": "You read the page I do not usually offer. The conservatory will pay the larger settlement, on the dates named.",
            "neutral": "We have signed the quieter paper. It is complete as far as it goes.",
            "negative": "No agreement. Some papers remain in the drawer, and this conversation is over.",
        },
        initials="DB", accent="#94a3b8", sort_order=6,
    )


BORROWERS: tuple[Borrower, ...] = (
    _elara(), _rowan(), _mira(), _cassian(), _lyra(), _dorian(),
)
BORROWERS_BY_ID: dict[str, Borrower] = {item.borrower_id: item for item in BORROWERS}


def get_borrower(borrower_id: str) -> Borrower:
    try:
        return BORROWERS_BY_ID[borrower_id]
    except KeyError as exc:
        raise KeyError(borrower_id) from exc


validate_catalog(BORROWERS)
