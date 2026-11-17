"""Versioned Round 3 episode scripts for the six funded borrowers.

The organizer's verbatim 'Round 3 Episode Scripts' file was not in the repository.
These lines follow that specification's story beats, question map, hidden flags,
branch endings, and the Lyra and Dorian exceptions. Settlement wording credits
only money received today. The banking crisis is the fifteenth day, not month 4.

2026.11.17 revision (integration only, pending organizer approval):
- opening letters no longer list the evidence that questions unlock;
- reactions acknowledge discovered facts (continuity lines below);
- Elara's silk-deposit evidence is unlocked by q2 (it is also given in q5);
- Dorian B2C follows the generic rule within his bands (never good);
- Rowan and Lyra acknowledge the Round 2 archive finding when organizer truth
  marks their funded route restricted. Recovery ranges are unchanged.
"""

from __future__ import annotations

from dataclasses import dataclass, field, replace
from decimal import Decimal

from app.round3.episodes.formula import DORIAN_RANGES, STANDARD_RANGES

SCRIPT_VERSION = "episode-script-2026.11.19"

QUESTION_PROMPTS: tuple[tuple[str, str], ...] = (
    ("q1", "Are you expecting any payments or incoming revenue in the coming weeks?"),
    ("q2", "Are there any major expenses or financial obligations approaching?"),
    ("q3", "Could you explain what has affected your ability to meet the repayment schedule?"),
    ("q4", "Are there any assets or resources that could support a repayment arrangement?"),
    ("q5", "What repayment arrangement do you believe you could realistically maintain?"),
)


@dataclass(frozen=True)
class QuestionDef:
    question_id: str
    prompt: str
    answer: str
    trust: int
    pressure: int
    flags: tuple[str, ...]


@dataclass(frozen=True)
class B2Option:
    option_id: str
    text: str
    reaction: str
    ending: str
    trust: int = 0
    pressure: int = 0
    hidden: bool = False
    requires_flag: str | None = None
    clause: str = ""
    mood: str = "neutral"


@dataclass(frozen=True)
class B1Option:
    option_id: str
    text: str
    trust: int
    pressure: int
    branch_id: str


@dataclass(frozen=True)
class Branch:
    branch_id: str
    mood: str
    reaction: str
    options: tuple[B2Option, ...]


@dataclass(frozen=True)
class BorrowerEpisode:
    borrower_id: str
    round2_key: str
    name: str
    business_name: str
    entity: str
    personality: str
    tone: str
    opening_letter: tuple[str, ...]
    opening_line: str
    questions: tuple[QuestionDef, ...]
    b1_options: tuple[B1Option, ...]
    branches: dict[str, Branch]
    ranges: dict[str, tuple[Decimal, Decimal]]
    position_bonuses: dict[str, Decimal]
    # Continuity: a line is appended to a reaction only when its flag was discovered.
    branch_acknowledgements: dict[str, tuple[tuple[str, str], ...]] = field(default_factory=dict)
    option_acknowledgements: dict[str, tuple[tuple[str, str], ...]] = field(default_factory=dict)
    ending_acknowledgements: tuple[tuple[str, str], ...] = ()
    # Server-only variant used when Round 2 organizer truth marks the funded route restricted.
    restricted_letter: tuple[str, ...] = ()
    restricted_opening: str = ""
    # Default notice used when Round 2 organizer data says this loan should never have been
    # made (restricted route, or a 0 G benchmark). Keyed by default reason.
    default_notices: dict[str, "DefaultNotice"] = field(default_factory=dict)


@dataclass(frozen=True)
class DefaultNotice:
    letter: tuple[str, ...]
    line: str
    reaction: str


def _questions(answers: dict[str, tuple[str, int, int, tuple[str, ...]]]) -> tuple[QuestionDef, ...]:
    built: list[QuestionDef] = []
    for question_id, prompt in QUESTION_PROMPTS:
        answer, trust, pressure, flags = answers[question_id]
        built.append(QuestionDef(question_id, prompt, answer, trust, pressure, flags))
    return tuple(built)


def _b1(empathetic: str, clarity: str, firm: str) -> tuple[B1Option, ...]:
    """Borrower-specific wording; effects and branches are identical for every borrower.

    The three approaches are phrased in a formal register with no shared stock opening,
    so the approach has to be read from the meaning, not spotted from a fixed phrase.
    """
    return (
        B1Option("b1_empathetic", empathetic, 1, 0, "b2a"),
        B1Option("b1_clarity", clarity, 0, 0, "b2b"),
        B1Option("b1_firm", firm, 0, 2, "b2c"),
    )


def _branch(branch_id: str, mood: str, reaction: str, options: tuple[B2Option, ...]) -> Branch:
    return Branch(branch_id, mood, reaction, options)


def _opt(
    option_id: str, text: str, reaction: str, ending: str, *,
    trust: int = 0, pressure: int = 0, hidden: bool = False,
    requires_flag: str | None = None, clause: str = "", mood: str = "neutral",
) -> B2Option:
    return B2Option(
        option_id, text, reaction, ending, trust, pressure, hidden, requires_flag, clause, mood,
    )


def _standard_branches(
    *,
    a_reaction: str, b_reaction: str, c_reaction: str,
    realistic: str, lumpsum: str, hidden_a: str, hidden_a_flag: str, hidden_a_clause: str,
    exact: str, vague: str, hidden_b: str, hidden_b_flag: str, hidden_b_clause: str,
    soften: str, press: str, hidden_c: str, hidden_c_flag: str, hidden_c_clause: str,
    reactions: dict[str, str],
    endings: dict[str, str] | None = None,
) -> dict[str, Branch]:
    ending = {
        "b2a_realistic": "good",
        "b2a_lumpsum": "middle",
        "b2a_hidden": "good",
        "b2b_exact": "good",
        "b2b_vague": "middle",
        "b2b_hidden": "good",
        "b2c_soften": "middle",
        "b2c_press": "bad",
        "b2c_hidden": "middle",
    }
    if endings:
        ending.update(endings)
    return {
        "b2a": _branch("b2a", "pleased", a_reaction, (
            _opt("b2a_realistic", realistic, reactions["b2a_realistic"], ending["b2a_realistic"], trust=1, mood="pleased"),
            _opt("b2a_lumpsum", lumpsum, reactions["b2a_lumpsum"], ending["b2a_lumpsum"], pressure=1, mood="tense"),
            _opt(
                "b2a_hidden", hidden_a, reactions["b2a_hidden"], ending["b2a_hidden"],
                trust=1, hidden=True, requires_flag=hidden_a_flag, clause=hidden_a_clause, mood="pleased",
            ),
        )),
        "b2b": _branch("b2b", "neutral", b_reaction, (
            _opt("b2b_exact", exact, reactions["b2b_exact"], ending["b2b_exact"], trust=1, mood="pleased"),
            _opt("b2b_vague", vague, reactions["b2b_vague"], ending["b2b_vague"], mood="neutral"),
            _opt(
                "b2b_hidden", hidden_b, reactions["b2b_hidden"], ending["b2b_hidden"],
                trust=1, hidden=True, requires_flag=hidden_b_flag, clause=hidden_b_clause, mood="pleased",
            ),
        )),
        "b2c": _branch("b2c", "tense", c_reaction, (
            _opt("b2c_soften", soften, reactions["b2c_soften"], ending["b2c_soften"], trust=1, mood="neutral"),
            _opt("b2c_press", press, reactions["b2c_press"], ending["b2c_press"], pressure=2, mood="tense"),
            _opt(
                "b2c_hidden", hidden_c, reactions["b2c_hidden"], ending["b2c_hidden"],
                trust=1, hidden=True, requires_flag=hidden_c_flag, clause=hidden_c_clause, mood="neutral",
            ),
        )),
    }


def _episode(**kwargs) -> BorrowerEpisode:
    return BorrowerEpisode(**kwargs)


ELARA = _episode(
    borrower_id="elara-vance",
    round2_key="elara",
    name="Elara Vance",
    business_name="Silverleaf Enchanted Looms",
    entity="looms",
    personality="Diplomatic, precise, and protective of the workshop's reputation.",
    tone="Diplomatic and measured",
    opening_letter=(
        "To the Emergency Treasury, Gringotts,",
        "Silverleaf Enchanted Looms has met every clearing for nineteen years. Fifteen days after you disbursed our loan, the Robe Guild still has not released the payment for the finished silverthread order.",
        "The looms are not idle by choice. If you force the workshop to strip its working coin today, the Guild order cannot be completed.",
        "I will come to the desk and speak plainly. I ask for an arrangement the looms can keep, and I will sign only what can be paid from money that is truly in hand.",
        "Elara Vance, Silverleaf Enchanted Looms",
    ),
    opening_line="Thank you for seeing me in person. The Robe Guild's payment is late and the workshop's coin is already spoken for. The looms can pay from what is real. They cannot invent a clearing that has not arrived.",
    questions=_questions({
        "q1": (
            "Yes. The Robe Guild owes Silverleaf for the finished silverthread order. The invoice is accepted, but their paymaster has moved the release to a named date after this fortnight. I can tell you the date. I cannot pretend the coin is already in our chest.",
            0, 0, ("guild_payment",),
        ),
        "q2": (
            "The looms have wages and warp tension to keep. The larger obligation is the silverthread silk deposit already paid to the filament merchant. If I pull that deposit back, the next warp cannot be dressed and the Guild order stops.",
            0, 0, ("loom_pressure", "silk_deposit"),
        ),
        "q3": (
            "The delay is the Guild payment, not a failed weave. The cloth is finished. The paymaster missed the first fortnight after your disbursement. That is the cause, and I would rather you know it than guess at insolvency.",
            1, 0, ("cause_known",),
        ),
        "q4": (
            "We hold finished fabric on the racks, catalogued and saleable without unpicking the Guild order's reserved bolts. The silk deposit is not spare stock. The finished cloth is.",
            0, 0, ("fabric_stock",),
        ),
        "q5": (
            "A realistic arrangement uses today's chest and, if you will write it as a future promise only, the silk deposit once the merchant releases it. I will not sign a figure the looms cannot meet this week.",
            1, 0, ("realistic_figure", "silk_deposit"),
        ),
    }),
    b1_options=_b1(
        "Your circumstances are not lost on this desk; let the terms be shaped to what the looms can genuinely sustain.",
        "Before anything is drafted, set out precisely what the looms are able to remit.",
        "Gringotts requires a binding undertaking; an open balance can no longer be tolerated.",
    ),
    branches=_standard_branches(
        a_reaction="That is the first useful thing I have heard since the notice arrived. If we shape this around what Silverleaf can actually keep, I will open the workshop's books to you. I will not dress it up.",
        b_reaction="Then let us be exact. The chest holds operating coin. Tell me what else you want counted, and I will not answer with a mood.",
        c_reaction=(
            "A demand is not a plan. If you freeze the looms, the Guild order fails and you collect a closed workshop. "
            "I am still at the desk. Lower the threat, or tell me the clause you actually want signed."
        ),
        realistic="Draft an arrangement the looms can honour, funded only from coin already in hand.",
        lumpsum="Gringotts requires a single settlement today. Realise what you must and bring the balance to this desk.",
        hidden_a="We will date the settlement to the Robe Guild paymaster's release, and credit only what arrives.",
        hidden_a_flag="guild_payment",
        hidden_a_clause=(
            "Guild payment clause: the Robe Guild release date is recorded as a narrative collection date. "
            "Only Galleons actually received at settlement are credited to Gringotts. The later Guild transfer is not cash today."
        ),
        exact="Itemise the chest, the saleable goods, and whatever remains only a Guild promise.",
        vague="Remit whatever can be spared; the remainder can be revisited in due course.",
        hidden_b="Sell the finished fabric stock that is not reserved for the Guild warp, and pay Gringotts from that sale today.",
        hidden_b_flag="fabric_stock",
        hidden_b_clause=(
            "Finished stock clause: unreserved silverleaf bolts may be sold at once. "
            "The proceeds received today are the recovery. Unsold bolts remain the workshop's."
        ),
        soften="No one is seizing the looms. Help me put a credible partial remittance on the desk today.",
        press="Reputation will not fill the vault. Sign over the chest now.",
        hidden_c="Leave the silk deposit in place so the warp can be finished, and settle from the coin that remains.",
        hidden_c_flag="silk_deposit",
        hidden_c_clause=(
            "Silk deposit clause: the filament deposit stays with the merchant so production can finish. "
            "It is not counted as money already received. Today's recovery is the coin Silverleaf can release now."
        ),
        reactions={
            "b2a_realistic": "Then I will sign a kept promise, not a performance. Take what the chest can release today. The Guild date stays a date, not a deposit in your vault.",
            "b2a_lumpsum": "A lump sum means I cut the warp short. I can bring a smaller chest than you want, and I will not pretend the Guild coin is here.",
            "b2a_hidden": "The Guild date is real. Write it down. I will pay today only what has already cleared, and I will not let you book the paymaster's later release as gold in hand.",
            "b2b_exact": "Chest, saleable goods, and the unpaid Guild invoice. You may have the first. The second only if it is truly spare. The third is a date.",
            "b2b_vague": "Vague terms make vague cloth. I will leave a partial remittance and keep the rest of the workshop standing. Do not call that a full cure.",
            "b2b_hidden": "The unreserved bolts can go to market today. I will sign that sale and pay you from it. The Guild warp stays on the loom.",
            "b2c_soften": "If the threat is withdrawn, I can authorize a partial remittance without stopping the looms. It is not everything. It is payable.",
            "b2c_press": "Then take the chest and the relationship with it. The looms will not spin gold out of a closed door.",
            "b2c_hidden": "The silk deposit stays. That is what keeps the order alive. I will settle from the remaining coin, and you will not book the deposit as if it had returned.",
        },
    ),
    ranges=dict(STANDARD_RANGES),
    position_bonuses={},
)

ROWAN = _episode(
    borrower_id="rowan-thorne",
    round2_key="rowan",
    name="Rowan Thorne",
    business_name="Thorne Deep-Delve Mining",
    entity="mine",
    personality="Blunt, sincere, and more worried about the flooded seam than about appearances.",
    tone="Sincere and operational",
    opening_letter=(
        "To the Gringotts recovery desk,",
        "Thorne Deep-Delve hit water in the Lower Seam. Fifteen days after your disbursement, the ore is still underground.",
        "Nothing dry is coming up, and nothing will until the water is dealt with.",
        "I will not spin a yield I have not assayed. Come and talk, and I will tell you what the mine can pay.",
        "Rowan Thorne",
    ),
    opening_line="The Lower Seam is flooded and nothing dry is coming up. I can pay you from what the mine truly has. I will not promise ore that is still under water.",
    questions=_questions({
        "q1": (
            "The assay office owes us for the last clean shipment. The chit is stamped and the payment date is written. It is not in the strongbox. I can show you the pending assay notice.",
            0, 0, ("pending_assay",),
        ),
        "q2": (
            "The pump repair is the bill that matters. If the pumps stay down, the Lower Seam stays flooded and the next shipment never exists. That invoice is already on the nail by the door.",
            0, 0, ("pump_bill",),
        ),
        "q3": (
            "Water. Not theft, not a vanished vein. The Lower Seam flooded after your coin was disbursed, and we spent the first fortnight keeping the upper galleries from following it.",
            1, 0, ("cause_known",),
        ),
        "q4": (
            "The processing equipment on the terrace is idle. It can be leased to the neighbouring drift until our own ore is dry. The pumps themselves are not spare.",
            0, 0, ("idle_equipment",),
        ),
        "q5": (
            "Pay the pump first, then pay you from the assay when it clears and from whatever lease the idle line will fetch. I will put a figure on what I can hand over today and I will not inflate it.",
            1, 0, ("realistic_figure",),
        ),
    }),
    b1_options=_b1(
        "A flooded seam is no small burden. The bank will entertain terms the mine can honestly bear.",
        "Prior to any terms, lay out in full what the mine can actually remit.",
        "The bank expects a firm undertaking today. An unresolved balance is not an option.",
    ),
    branches=_standard_branches(
        a_reaction="Aye. If the arrangement can survive a wet seam, I will stay and talk numbers. I am not here to be comforted. I am here to keep the drift open.",
        b_reaction="Good. Figures, then. The strongbox is one number. Ask me about anything else and I will not blur it with the strongbox.",
        c_reaction="You can shout at a flooded seam all day. It will not bail itself. If you want a signature, stop treating the pumps as a luxury.",
        realistic="Frame an arrangement around the coin the mine can release today.",
        lumpsum="Bring a single lump sum to the desk today. The mine's timetable is no longer the bank's.",
        hidden_a="We will tie the written schedule to the assay office's payment date, and credit only coin received now.",
        hidden_a_flag="pending_assay",
        hidden_a_clause=(
            "Assay clause: the assay office payment date is a narrative due date. "
            "Gringotts credits only the Galleons received at this settlement."
        ),
        exact="Itemise the strongbox, what the mine is owed, and what it owes.",
        vague="Pay what you can today and we will see about the rest.",
        hidden_b="Lease the idle processing equipment and pay Gringotts from that lease today.",
        hidden_b_flag="idle_equipment",
        hidden_b_clause=(
            "Idle equipment clause: the terrace line may be leased. "
            "Only the lease money received today is recovery. Future rents are not booked as cash."
        ),
        soften="There is no intention to close the drift. Show a payment the mine can make today.",
        press="The balance will not wait on pumps. Empty the strongbox.",
        hidden_c="Repair the pumps first. We will settle from what remains after that bill is acknowledged.",
        hidden_c_flag="pump_bill",
        hidden_c_clause=(
            "Repair-first clause: the pump bill is acknowledged ahead of further extraction promises. "
            "It is not income. Today's recovery excludes any unpaid future ore."
        ),
        reactions={
            "b2a_realistic": "Then I will sign what the strongbox can bear today. Anything the mine is still owed stays a promise on the parchment. It is not gold until it is paid.",
            "b2a_lumpsum": "A lump sum means I choose between you and the pumps. I can hand over less than the whole balance, and the seam stays wet.",
            "b2a_hidden": "Write the assay date. I know it. I will pay today only what is already coined, and I will not let you count the assay as if it had cleared.",
            "b2b_exact": "Strongbox, money owed to us, bills owed by us. Three different things. You can have a true number for each, and only the strongbox moves today.",
            "b2b_vague": "If you do not want the figures, you get a short payment and an open argument. I will still sign the short payment.",
            "b2b_hidden": "The terrace line can go out on lease this week. I will pay you from the money the lease puts in my hand, not from a hope of ore.",
            "b2c_soften": "All right. No more shouting. I can release a partial sum without selling the pumps.",
            "b2c_press": "Then take what is in the box. I will not strip the pumps to decorate your vault, and there will be no second shipment while the seam is drowned.",
            "b2c_hidden": "Pumps first. That bill is the mine. I will settle the rest of today's coin after it is recognised, and I will not call an unpaid repair a receipt.",
        },
    ),
    ranges=dict(STANDARD_RANGES),
    position_bonuses={},
)

MIRA = _episode(
    borrower_id="mira-selwyn",
    round2_key="mira",
    name="Mira Selwyn",
    business_name="Selwyn Apothecary & Botanicals",
    entity="apothecary",
    personality="Seasonal, practical, and impatient with pity.",
    tone="Practical and seasonal",
    opening_letter=(
        "To the counting house,",
        "Selwyn Apothecary does not fail in winter. It goes quiet. Fifteen days after your loan, we are in the lean months: the stillroom is full, the market square is not.",
        "Spring will sell what winter cannot. I will not listen to a speech about misfortune. I will listen to a schedule that understands the season.",
        "Mira Selwyn",
    ),
    opening_line="You picked the lean months to call the note. The tinctures are sound and the square is slow. Pity will not pay you. A seasonal arrangement might.",
    questions=_questions({
        "q1": (
            "Incoming revenue is thin until the thaw. These are the lean months. The spring orders are real, and they are not this week's coin. I can show you the order book and the empty square.",
            0, 0, ("lean_months",),
        ),
        "q2": (
            "Storage. The winter loft, the charcoal, and the sealed crocks. If that cost is missed, the stable stock spoils and you have neither tincture nor payment.",
            0, 0, ("storage_cost",),
        ),
        "q3": (
            "Season, not scandal. The loan fell due in the quiet months, when the apothecary sells little and keeps everything it has already distilled.",
            1, 0, ("cause_known",),
        ),
        "q4": (
            "The stillroom holds stable tinctures that will keep. They can be sold without touching the reserved spring blends. They are inventory, not a story.",
            0, 0, ("stable_stock",),
        ),
        "q5": (
            "I can maintain a smaller sum now and a seasonal step when the square wakes. I will name a figure I can actually keep. I will not name the spring as if it were already banked.",
            1, 0, ("realistic_figure",),
        ),
    }),
    b1_options=_b1(
        "The season's toll is evident. The terms can be fitted to what the apothecary is able to sustain.",
        "Until the apothecary's position is accounted for precisely, no terms will be set.",
        "Gringotts will have a firm commitment; the balance cannot remain outstanding.",
    ),
    branches=_standard_branches(
        a_reaction="Good. Do not soothe me. If the arrangement fits the season, I will work it out with you. If it pretends winter is market day, I will not sign.",
        b_reaction="Clarity is welcome. The till is one number. Ask me for the rest and leave the speeches outside.",
        c_reaction="Pressure does not warm a stillroom. If you want the apothecary closed, say so. If you want money, stop standing on the note as if it were a shovel.",
        realistic="Shape the repayment around the season the apothecary can actually sustain.",
        lumpsum="A lump sum is required on this desk today, not a dissertation on spring.",
        hidden_a="We will write a seasonal schedule around the lean months, and credit only today's coin.",
        hidden_a_flag="lean_months",
        hidden_a_clause=(
            "Seasonal clause: later spring receipts may be written as a narrative schedule. "
            "They are not credited now. Only today's remittance enters the bank."
        ),
        exact="Account for the coin on hand, the season's costs, and what could be sold without spoiling the business.",
        vague="Send what you can and we will talk again after the thaw.",
        hidden_b="Sell the stable tinctures that are not reserved and pay Gringotts from that sale.",
        hidden_b_flag="stable_stock",
        hidden_b_clause=(
            "Tincture sale clause: unreserved stable stock may be sold at once. "
            "Only the sale proceeds in hand today are recovery."
        ),
        soften="That was too sharply put. Keep the apothecary open and agree a sum payable now.",
        press="The lean months are not an excuse. Pay from the till.",
        hidden_c="Pay the storage cost first so the stock survives, and settle Gringotts from what remains.",
        hidden_c_flag="storage_cost",
        hidden_c_clause=(
            "Storage-first clause: the winter loft is paid ahead of any promise about spring. "
            "Storage is an expense, not a receipt. Today's recovery is the remainder in hand."
        ),
        reactions={
            "b2a_realistic": "A seasonal shape I can keep. Take today's till. Write spring as a season, not as coins you have already counted.",
            "b2a_lumpsum": "A lump sum in the lean months is a closed shop. I can give you a shorter payment and keep the crocks sealed.",
            "b2a_hidden": "Then write the lean months into the schedule properly. I will pay what the till holds. The thaw is not a deposit.",
            "b2b_exact": "Till, the season's costs, saleable goods. You shall have the three numbers. Only the till, or something I actually sell, moves today.",
            "b2b_vague": "If you accept a vague answer you will get a vague purse. I will still pay something. I will not call it a plan.",
            "b2b_hidden": "The stable crocks can be sold without touching the reserved blends. I will do that and pay you from the sale, today.",
            "b2c_soften": "Better. I can part with a measured sum and still pay the loft. Do not ask me to be grateful for the scare.",
            "b2c_press": "Then you get the till and a spoiled loft. There will be no spring orders from empty crocks.",
            "b2c_hidden": "Storage first. I will not watch the stock rot so your ledger looks brave. The remainder in the till can be yours today.",
        },
    ),
    ranges=dict(STANDARD_RANGES),
    position_bonuses={},
)

CASSIAN = _episode(
    borrower_id="cassian-vane",
    round2_key="cassian",
    name="Cassian Vane",
    business_name="Vane Astrolabe & Chrono-Glass",
    entity="workshop",
    personality="Exacting, proud of his instruments, and uneasy about a single late customer.",
    tone="Precise and reserved",
    opening_letter=(
        "To the Emergency Treasury,",
        "Vane Astrolabe & Chrono-Glass is owed on a finished instrument. Fifteen days after your disbursement, that customer's invoice is still open. Most of this season's cash was expected from that one house.",
        "I deal in measurements. I will not offer you a rounded hope.",
        "Cassian Vane",
    ),
    opening_line="The principal invoice is late, and too much of the workshop depended on it. I will give you measurements, not comfort.",
    questions=_questions({
        "q1": (
            "One customer owes the finished astrolabe invoice. It is due on a written date and it has not been paid. I can show you the invoice. I cannot show you the coin.",
            0, 0, ("invoice_due",),
        ),
        "q2": (
            "The next case needs precision components that are already on order. If I cancel them I lose the deposit and the following commission. That cost is close.",
            0, 0, ("component_cost",),
        ),
        "q3": (
            "Customer concentration. The house that commissioned the finished instrument delayed payment in this first fortnight. The workshop's other receipts are irregular and small.",
            1, 0, ("cause_known",),
        ),
        "q4": (
            "There is a research institution that will buy a completed demonstration instrument if I release it from the cabinet. It is an asset with a named buyer, not a rumour about the late invoice.",
            0, 0, ("research_buyer",),
        ),
        "q5": (
            "I can maintain a payment from the cabinet and the small receipts already in, and I can name the figure without borrowing the unpaid invoice. Irregular cash is still cash when it is here.",
            1, 0, ("realistic_figure",),
        ),
    }),
    b1_options=_b1(
        "A single defaulting patron is a hard blow. Terms may be framed around what the workshop can truly sustain.",
        "Ahead of any terms, itemise exactly what the workshop is able to remit.",
        "The bank requires a definite undertaking. The balance may not be left unsettled.",
    ),
    branches=_standard_branches(
        a_reaction="If the arrangement is one the workshop can keep, I will set the calipers down and talk. I would rather a true small sum than a handsome fiction.",
        b_reaction="Clarity is the only courtesy I trust. The drawer is one measurement. Name anything else you are pricing.",
        c_reaction="A threat does not grind a lens. If Gringotts wants a closed bench, the unpaid invoice becomes worthless. I am still willing to measure a real payment.",
        realistic="Settle on an arrangement drawn from receipts the workshop already holds.",
        lumpsum="The bank requires a lump sum today. The open invoice is not an answer.",
        hidden_a="Link the written schedule to the customer's invoice date, and credit only money received today.",
        hidden_a_flag="invoice_due",
        hidden_a_clause=(
            "Invoice clause: the customer's due date is narrative. "
            "The unpaid invoice is not credited. Only Galleons received now are recovery."
        ),
        exact="Itemise the unpaid invoice, the workshop's committed costs, and the coin already in the drawer.",
        vague="Pay something today and we will treat the rest as understood.",
        hidden_b="Sell the demonstration instrument to the research institution and pay Gringotts from that sale.",
        hidden_b_flag="research_buyer",
        hidden_b_clause=(
            "Instrument clause: the cabinet piece may be sold to the research buyer. "
            "Only the price received today counts. A promise to buy does not."
        ),
        soften="That was pressed too hard. Propose a payment that leaves the bench able to finish the next case.",
        press="The concentration risk is yours. Empty the drawer.",
        hidden_c="Concede the component payment so the next case survives, and settle from the remaining drawer.",
        hidden_c_flag="component_cost",
        hidden_c_clause=(
            "Component clause: the bespoke component bill is conceded as a cost that stays ahead of new promises. "
            "It is not income. Today's recovery is the remaining drawer."
        ),
        reactions={
            "b2a_realistic": "A kept figure. I will pay from the drawer today. The customer's invoice remains a date on paper, not a sum you have collected.",
            "b2a_lumpsum": "A lump sum forces the component order to break. I can bring less, and I will say so before I sign.",
            "b2a_hidden": "Write the invoice date if you must. I will not let you enter it as received. Today's payment is the coined remainder.",
            "b2b_exact": "Invoice amount, committed costs, drawer. Three measurements. Only the drawer is money.",
            "b2b_vague": "Understood is not a number. I will leave a partial payment and keep my objection to the vagueness in the margin.",
            "b2b_hidden": "The research buyer can take the cabinet instrument. I will sell it and pay you from that price, not from the late invoice.",
            "b2c_soften": "Then we can still finish the case. I will authorize a partial remittance from the drawer.",
            "b2c_press": "Take the drawer. The lens bench stops, and the invoice you are chasing becomes a souvenir.",
            "b2c_hidden": "The components stay on order. That cost is the next instrument. I will settle the rest of the drawer and not an invented receipt.",
        },
    ),
    ranges=dict(STANDARD_RANGES),
    position_bonuses={},
)

LYRA = _episode(
    borrower_id="lyra-pendelton",
    round2_key="lyra",
    name="Lyra Pendelton",
    business_name="Pendelton Precision Horology",
    entity="horology house",
    personality="Charming, persuasive, and dangerous when a smile is allowed to replace a figure.",
    tone="Charming and persuasive",
    opening_letter=(
        "To my friends at the recovery desk,",
        "Pendelton Precision Horology has a commission on the bench and a patron who pays when the watch is in their hand. Fifteen days after your kind disbursement, that payment has not yet arrived.",
        "I am sure we can find a civilised path. I am also sure you would rather a promise made beautifully than a number made carefully. Please insist on the number.",
        "Yours, with every gear in place, Lyra Pendelton",
    ),
    opening_line="You have caught us between a commission and its payment. I can make this sound effortless. You should not let me.",
    questions=_questions({
        "q1": (
            "The patron pays when the commissioned watch is delivered. I have the delivery date. It is soon, and it is not today. Charm does not move their paymaster any earlier.",
            0, 0, ("delivery_date",),
        ),
        "q2": (
            "The timing lathe and the casing press need replacement. The machinist's bill is the obligation that will stop the house if it is ignored. I have the estimate, not a wish.",
            0, 0, ("machine_cost",),
        ),
        "q3": (
            "The repayment fell in the gap between disbursement and delivery. The work is not late because I forgot the bank. It is late because the patron's contract pays on delivery and the delivery is dated after this fortnight.",
            1, 0, ("cause_known",),
        ),
        "q4": (
            "Finished watches in the cabinet can be sold without touching the commissioned piece. They are stock. They wind, they keep time, and they can be priced.",
            0, 0, ("watch_stock",),
        ),
        "q5": (
            "If I stop performing, the house can maintain a smaller immediate sum and admit the limit of the cabinet and the drawer. That admission is the realistic figure. The smile was never the collateral.",
            1, 0, ("realistic_figure", "capacity_admitted"),
        ),
    }),
    b1_options=_b1(
        "The interval before delivery is plainly a strain; the terms can be fitted to what the house can sustain.",
        "Before anything is agreed, quantify precisely what the horology house can remit.",
        "Gringotts expects an unequivocal commitment. The balance will not be left in abeyance.",
    ),
    branches=_standard_branches(
        a_reaction=(
            "How thoughtful. I knew you would be reasonable. We might say the house will of course do what is right, in its own time, "
            "in a way that feels generous to everyone in the room."
        ),
        b_reaction="If you want the picture without the perfume, I can give it. The drawer is one dial. Which others are you reading?",
        c_reaction="There is no need to be harsh with a house that has always wound your clocks. But if you are going to be harsh, at least be specific.",
        realistic="Agree an arrangement the horology house can honour.",
        lumpsum="A lump sum is required today. A charming delay is still a delay.",
        hidden_a="Payment is due when the commissioned watch is delivered. Write that date, and credit only coin in hand.",
        hidden_a_flag="delivery_date",
        hidden_a_clause=(
            "Delivery clause: the patron's delivery date is a narrative due date. "
            "The unpaid delivery is not cash. Only today's receipt is credited."
        ),
        exact="Put the commission payment, the house's costs, and today's drawer into exact figures.",
        vague="Your assurance will suffice. Remit whatever feels comfortable.",
        hidden_b="Sell finished watches from the cabinet and pay Gringotts from those sales today.",
        hidden_b_flag="watch_stock",
        hidden_b_clause=(
            "Watch stock clause: finished cabinet watches may be sold now. "
            "Only sale proceeds received today are recovery."
        ),
        soften="There is no wish to bruise the house. Record a sum that can actually be paid.",
        press="The smile is not a remittance. Commit the drawer.",
        hidden_c="Phase the machinery replacement, and settle the bank from the coin that is not needed for the first instalment of that bill.",
        hidden_c_flag="machine_cost",
        hidden_c_clause=(
            "Machinery clause: replacement costs may be phased. "
            "Future machine instalments are not money received. Today's recovery is the released remainder."
        ),
        reactions={
            "b2a_realistic": "A realistic arrangement, yes, of course, something civilised and entirely in hand when the moment is right. You will notice I still have not given you a figure you could audit.",
            "b2a_lumpsum": "A lump sum is unbecoming, but I can gather a lesser purse without selling the commissioned watch. Do not dress it as the whole debt.",
            "b2a_hidden": "The delivery date is real. Write it. I will pay today only what the drawer holds, and I will not let the patron's later purse be entered as if it had arrived with me.",
            "b2b_exact": "Then here are the numbers without the smile. Drawer, cabinet price, machine estimate, delivery date. Only the first two can become coin today, and only if we sell or release them.",
            "b2b_vague": "Comfort is my specialty. If you accept comfort, you will leave with a softer purse than the cabinet could have paid.",
            "b2b_hidden": "The cabinet watches can go this afternoon. I will stop talking and price them. You are paid from that sale, not from my delivery story.",
            "b2c_soften": "Since you asked properly, I will drop the performance and authorize a partial sum the house can spare.",
            "b2c_press": "Then take the drawer and the insult with it. The commissioned watch stays unfinished and the patron will not pay a rumor.",
            "b2c_hidden": "Phase the machinery. The first part of that bill is a cost, not a trick. The rest of today's coin can be yours, and nothing beyond it.",
        },
        endings={"b2a_realistic": "middle"},
    ),
    ranges=dict(STANDARD_RANGES),
    position_bonuses={"capacity_admitted": Decimal("0.10")},
)

DORIAN = _episode(
    borrower_id="dorian-blackwood",
    round2_key="dorian",
    name="Dorian Blackwood",
    business_name="Blackwood Alchemical Freight",
    entity="freight yard",
    personality="Evasive, smooth, and careful to quote gross receipts that include his own transfers.",
    tone="Evasive and practiced",
    opening_letter=(
        "To the recovery clerks,",
        "Blackwood Alchemical Freight moves valuable cargo and, on the books, a great deal of revenue. Fifteen days after your disbursement, the yard is busy and the box is thin.",
        "I am happy to discuss the gross. I would prefer you did not ask what is real.",
        "Dorian Blackwood",
    ),
    opening_line="The yard is busy. Busy is not the same as collectable. I am happy to discuss the gross, and I would rather you did not ask about the rest.",
    questions=_questions({
        "q1": (
            "If you want a name rather than a total, Hallow Street. That client owes a genuine carriage fee. The rest of the 'incoming revenue' is internal transfers between my own books. Gross is not real.",
            0, 0, ("named_client",),
        ),
        "q2": (
            "Suppliers. Alchemical casks, harness, and the men who will stop loading if they are stalled again. Their pressure is the obligation that arrives before any story about turnover.",
            0, 0, ("supplier_pressure",),
        ),
        "q3": (
            "You asked what affected repayment. The honest answer is that the 56 G I declared was not real income. Eight Galleons of it were breakage claims nobody has paid, and the rest of the gross was padded with transfers between my own ledgers. The real receipts are smaller. That is the gross against the real.",
            1, 0, ("cause_known", "gross_vs_real"),
        ),
        "q4": (
            "The carts can be repaired and, if you force the point, two of the spare wagons can be sold. A cart sale is coin. A transfer between my ledgers is not.",
            0, 0, ("carts_sale",),
        ),
        "q5": (
            "Realistically I can maintain a thin payment from actual receipts, not from the gross. I will say the smaller figure if you are still in the room. I will not repeat the inflated one.",
            1, 0, ("realistic_figure",),
        ),
    }),
    b1_options=_b1(
        "A yard under strain deserves a hearing; the terms can be fitted to what it can genuinely sustain.",
        "Until the real figures are on the table, no terms will be drafted.",
        "The bank requires a binding undertaking now. The balance cannot stay open.",
    ),
    branches=_standard_branches(
        a_reaction="An arrangement the yard can keep. That would be unusual. Most desks prefer the gross, because the gross flatters them. I can work with the smaller habit if you mean it.",
        b_reaction="A clear picture. Dangerous hobby. Gross receipts look handsome. If you mix them with real ones, that is your error, not mine.",
        c_reaction="Commitment is a large word for a yard whose best page is a transfer. Press if you like. You will still be negotiating with the real receipts, and they are smaller than the speech.",
        realistic="Base the arrangement on actual receipts, not on the gross turnover.",
        lumpsum="The gross figure is what you presented. That lump sum is due today.",
        hidden_a="Repayment will follow actual receipts only. Internal transfers are excluded from the agreement.",
        hidden_a_flag="gross_vs_real",
        hidden_a_clause=(
            "Actual-receipts clause: internal transfers are excluded. "
            "Only real money received at settlement is credited. No later gross is booked as cash."
        ),
        exact="Separate the gross, the real receipts, and anything a client genuinely owes into exact figures.",
        vague="If the yard is basically sound, we can accept a general assurance.",
        hidden_b="Have the Hallow Street client pay Gringotts directly for the sum they already owe.",
        hidden_b_flag="named_client",
        hidden_b_clause=(
            "Direct client clause: Hallow Street may pay Gringotts for the fare already owed. "
            "Only the amount that actually arrives is recovery. The instruction is not itself a receipt."
        ),
        soften="The demand is eased. State what the yard can pay without the invented turnover.",
        press="The books you filed are the books you will pay. Now.",
        hidden_c="Repair the carts first so the yard can earn a real fare, and settle from what is left.",
        hidden_c_flag="supplier_pressure",
        hidden_c_clause=(
            "Repair-first clause: cart and supplier pressure is acknowledged before any new promise. "
            "Repairs are not income. Today's credit is only the remainder in hand."
        ),
        reactions={
            "b2a_realistic": "Actual receipts, then. Smaller, and harder to applaud. I will pay from those and not from a transfer I wrote to myself.",
            "b2a_lumpsum": "You want the gross as a lump sum. The gross is not in the yard. Press that and you get a bad afternoon and a thin box.",
            "b2a_hidden": "Exclude the transfers. I will sign that, because it is the first clause that matches the chest. You are paid from real receipts in hand, and nothing I merely renamed.",
            "b2b_exact": "Gross, real, Hallow Street. I will separate them if you insist. The payment today comes from the real column only.",
            "b2b_vague": "An assurance is the easiest thing I sell. If you buy it, you leave with less than the real column, and you will deserve the shortage.",
            "b2b_hidden": "Hallow Street can pay your desk directly. I will write the instruction. Until their coin arrives, it is an instruction, and I will not let you count it twice.",
            "b2c_soften": "Soft words after a hard opening. I can offer a modest real sum from actual receipts. Do not expect the gross to reappear because you lowered your voice.",
            "b2c_press": "Then we are done being clever. The box is thin because the rest was never there. Take it and stop quoting my transfers back to me.",
            "b2c_hidden": "Repairs and suppliers first, or the carts do not roll. I will settle the remainder and I will not call a mended wheel a payment you have already received.",
        },
        endings={
            "b2a_realistic": "middle",
            "b2a_lumpsum": "bad",
            "b2a_hidden": "middle",
            "b2b_exact": "middle",
            "b2b_vague": "bad",
            "b2b_hidden": "middle",
            "b2c_soften": "middle",
            "b2c_press": "bad",
            "b2c_hidden": "middle",
        },
    ),
    ranges=dict(DORIAN_RANGES),
    position_bonuses={"carts_sale": Decimal("0.10")},
)


# --------------------------------------------------------------------------------------
# Continuity (script 2026.11.17). Every line restates a fact the borrower already gave in
# a question answer, so dialogue never refers to evidence the team has not discovered.
# Server-only flags: ROUTE_RESTRICTED is set from Round 2 organizer truth at episode start.
# --------------------------------------------------------------------------------------
ROUTE_RESTRICTED = "route:restricted"
ROUTE_CLEAR = "route:clear"
ROUTE_UNKNOWN = "route:unknown"
ROUTE_FLAGS = frozenset({ROUTE_RESTRICTED, ROUTE_CLEAR, ROUTE_UNKNOWN})
MAX_ACKNOWLEDGEMENTS = 2

DEFAULT_RESTRICTED_ROUTE = "restricted_route"
DEFAULT_NOT_CREDITWORTHY = "not_creditworthy"
DEFAULT_REASONS = (DEFAULT_RESTRICTED_ROUTE, DEFAULT_NOT_CREDITWORTHY)
DEFAULT_OPTION_ID = "acknowledge_default"
DEFAULT_OPTION_TEXT = "Record the default and write off the balance."

GENERIC_DEFAULT_NOTICES: dict[str, DefaultNotice] = {
    DEFAULT_RESTRICTED_ROUTE: DefaultNotice(
        letter=(
            "To the Gringotts recovery desk,",
            "The loan proceeds left the business through a payment route the Credit Council had restricted. They cannot be called back.",
            "There is nothing left that the bank can recover, today or later.",
        ),
        line="The money went down the route the Council warned you about. There is nothing to pay you.",
        reaction="Write it off. The loss happened when the restricted route was funded.",
    ),
    DEFAULT_NOT_CREDITWORTHY: DefaultNotice(
        letter=(
            "To the Gringotts recovery desk,",
            "The business is not financially stable. It could not carry any repayment, and it has stopped trading. There is no cash left for Gringotts.",
        ),
        line="The business is not financially stable; there was never room for an instalment. The box is empty.",
        reaction="Write it off. The loan was larger than the business could ever repay.",
    ),
}

_CONTINUITY: dict[str, dict] = {
    "elara-vance": dict(
        branch_acknowledgements={
            "b2a": (("guild_payment", "You already know the Guild's paymaster has named a release date, so we can write around it honestly."),
                    ("cause_known", "You heard the cause yourself: a late payment, not a failed weave.")),
            "b2b": (("guild_payment", "The Guild invoice you asked about is accepted, dated and unpaid."),
                    ("fabric_stock", "The unreserved finished cloth you asked about is stock, not coin, until it is sold."),
                    ("silk_deposit", "The silk deposit stays committed to the merchant; it is not spare coin.")),
            "b2c": (("silk_deposit", "You know the silk deposit is what keeps the next warp alive."),
                    ("loom_pressure", "You know the looms still have wages and warp tension to keep."),
                    ("cause_known", "You heard the cause: a late Guild payment, not insolvency.")),
        },
        option_acknowledgements={
            "b2a_realistic": (("realistic_figure", "It is the same figure I named when you asked what the looms could keep."),),
            "b2b_exact": (("realistic_figure", "It is the same figure I named when you asked what the looms could keep."),),
        },
    ),
    "rowan-thorne": dict(
        branch_acknowledgements={
            "*": ((ROUTE_RESTRICTED, "And yes, the Aethelgard line in the Council's archive is on your file. I will not pretend otherwise."),),
            "b2a": (("pending_assay", "You know the assay office owes us for a stamped shipment, so we can set dates beside it."),
                    ("cause_known", "You know it was water, not a vanished vein.")),
            "b2b": (("pending_assay", "The assay chit is stamped and unpaid."),
                    ("pump_bill", "The pump invoice is on the nail and comes first."),
                    ("idle_equipment", "The terrace processing line is idle and could be leased.")),
            "b2c": (("pump_bill", "You have heard about the pump bill. That bill is the mine."),
                    ("cause_known", "You know the seam flooded; shouting will not drain it.")),
        },
        option_acknowledgements={
            "b2a_realistic": (("realistic_figure", "It matches the figure I gave you when you asked what I could keep up."),),
            "b2b_exact": (("realistic_figure", "It matches the figure I gave you when you asked what I could keep up."),),
        },
        ending_acknowledgements=(
            (ROUTE_RESTRICTED, "Your auditors will still ask about the Aethelgard Arcane Research clearing account. This settlement does not erase that line."),
        ),
        restricted_letter=(
            "One more thing, so you hear it from me: the Council's archive extract shows the foundry payments under our contract clearing through an account held by Aethelgard Arcane Research. I cannot change what the file says. I can only pay you from what the mine truly has.",
        ),
        restricted_opening="And I know what the Council's archive says about Aethelgard Arcane Research.",
        default_notices={
            DEFAULT_RESTRICTED_ROUTE: DefaultNotice(
                letter=(
                    "To the Gringotts recovery desk,",
                    "There is no easy way to write this. The loan Gringotts released to Thorne Deep-Delve did not stay in the mine. Under the foundry contract it cleared through the account the Council's archive tied to Aethelgard Arcane Research, and it is gone.",
                    "The Lower Seam is flooded, the strongbox is empty, and nothing that left through that account can be called back by me or by you.",
                    "I will not pretend there is a payment coming. There is not.",
                    "Rowan Thorne",
                ),
                line="The money went where the archive said it would. I have nothing to pay you, today or later.",
                reaction="Write it off, then. The Council's warning was on the file before a single Galleon left your vault.",
            ),
        },
    ),
    "mira-selwyn": dict(
        branch_acknowledgements={
            "b2a": (("lean_months", "You have seen the spring order book, so you know the thaw is coming, just not this week."),
                    ("cause_known", "You know it is the season, not a scandal.")),
            "b2b": (("lean_months", "The spring orders are real, and not this week's coin."),
                    ("storage_cost", "The winter loft and its rent come before anything else."),
                    ("stable_stock", "The stable tinctures can be sold without touching the spring blends.")),
            "b2c": (("storage_cost", "You know what the loft costs; skip it and the stock spoils."),
                    ("cause_known", "You heard it yourself: season, not scandal.")),
        },
        option_acknowledgements={
            "b2a_realistic": (("realistic_figure", "It is the smaller sum I told you I could keep."),),
            "b2b_exact": (("realistic_figure", "It is the smaller sum I told you I could keep."),),
        },
    ),
    "cassian-vane": dict(
        branch_acknowledgements={
            "b2a": (("invoice_due", "You know the customer's invoice carries a written due date; we can set the schedule beside it."),
                    ("cause_known", "You understand this is one customer's delay, not the workshop's craft.")),
            "b2b": (("invoice_due", "The finished-instrument invoice has a written date and is unpaid."),
                    ("component_cost", "The component order for the next case is committed."),
                    ("research_buyer", "The research institution is a named buyer for the cabinet instrument, not yet a payer.")),
            "b2c": (("component_cost", "You know the next case's components are already on order."),
                    ("cause_known", "You know the cause: one late customer.")),
        },
        option_acknowledgements={
            "b2a_realistic": (("realistic_figure", "It is the figure I measured for you when you asked."),),
            "b2b_exact": (("realistic_figure", "It is the figure I measured for you when you asked."),),
        },
    ),
    "lyra-pendelton": dict(
        branch_acknowledgements={
            "*": ((ROUTE_RESTRICTED, "And yes, the Morsmordre line in the Council's archive is on your file. Charm will not remove it."),),
            "b2a": (("capacity_admitted", "Though, since I already admitted the limits of the cabinet and the drawer, perhaps I should stop pretending there are none."),
                    ("delivery_date", "You know the patron pays on delivery, and the delivery is dated.")),
            "b2b": (("delivery_date", "The delivery date is soon, and not today."),
                    ("machine_cost", "The machinist's estimate for the lathe and casing press is real."),
                    ("watch_stock", "The finished cabinet watches can be priced and sold.")),
            "b2c": (("machine_cost", "You know the machinery bill is what stops the house if it is ignored."),
                    ("capacity_admitted", "You also heard me admit what the house can truly spare."),
                    ("cause_known", "You know the gap is between disbursement and delivery, not forgetfulness.")),
        },
        option_acknowledgements={
            "b2b_exact": (("realistic_figure", "It is the smaller immediate sum I admitted when you asked."),),
        },
        ending_acknowledgements=(
            (ROUTE_RESTRICTED, "The Morsmordre Holdings clearing account stays on your file. This settlement does not erase it."),
            ("capacity_admitted", "Because I admitted the house's real limit, this sum rests on a number, not on charm."),
        ),
        restricted_letter=(
            "You will have seen the Council's archive: the clearing endorsement under our lathe contract was traced to an account controlled by Morsmordre Holdings. I would rather you heard me name it than discover it later.",
        ),
        restricted_opening="And I know what the Council's archive says about Morsmordre Holdings.",
        default_notices={
            DEFAULT_RESTRICTED_ROUTE: DefaultNotice(
                letter=(
                    "To the recovery desk,",
                    "I will not perfume this. The clearing endorsement under our lathe contract sent your loan to the account the Council's archive tied to Morsmordre Holdings. Those Galleons did not stop with the supplier, and they have not come back.",
                    "The house has no purse left to offer you, and no charm will change the ledger.",
                    "Lyra Pendelton",
                ),
                line="The Galleons followed the endorsement to Morsmordre Holdings. There is nothing in the drawer for Gringotts.",
                reaction="Record it as lost. It was lost the moment the endorsement was signed.",
            ),
        },
    ),
    "dorian-blackwood": dict(
        branch_acknowledgements={
            "b2a": (("gross_vs_real", "You already heard me admit the gross is padded, so we can stop pretending."),
                    ("named_client", "You know Hallow Street owes a genuine fare."),
                    ("cause_known", "You asked what really happened, and you got the honest answer.")),
            "b2b": (("gross_vs_real", "You know the gross includes unpaid breakage claims and my own transfers."),
                    ("named_client", "Hallow Street owes a real carriage fee."),
                    ("supplier_pressure", "The suppliers are knocking and will stop loading if stalled.")),
            "b2c": (("supplier_pressure", "You know the suppliers stop loading if they are stalled again."),
                    ("gross_vs_real", "You heard me admit the real column is smaller than the speech.")),
        },
        option_acknowledgements={
            "b2a_realistic": (("realistic_figure", "It is the thin figure I named from actual receipts."),),
            "b2b_exact": (("realistic_figure", "It is the thin figure I named from actual receipts."),),
        },
        ending_acknowledgements=(
            ("carts_sale", "If the yard runs short, the two spare wagons you asked about can go to auction; that is why I am not quoting you the gross."),
        ),
        default_notices={
            DEFAULT_NOT_CREDITWORTHY: DefaultNotice(
                letter=(
                    "To the recovery clerks,",
                    "Blackwood Alchemical Freight is not financially stable, and it never was for a loan of this size. The real receipts were never the gross I quoted: breakage claims nobody paid and transfers between my own ledgers. After costs and existing debt there was no room for any instalment, and the suppliers have taken what little was left.",
                    "The yard has stopped. There is nothing in the box for Gringotts, now or later.",
                    "Dorian Blackwood",
                ),
                line="The yard is not financially stable. The real column could not carry a single instalment, and the box is empty.",
                reaction="Write it off. A business this unstable could never repay you. Next time, read the real column before the gross.",
            ),
        },
    ),
}

ELARA, ROWAN, MIRA, CASSIAN, LYRA, DORIAN = (
    replace(item, **_CONTINUITY[item.borrower_id]) for item in (ELARA, ROWAN, MIRA, CASSIAN, LYRA, DORIAN)
)


def default_notice(episode: BorrowerEpisode, reason: str) -> DefaultNotice:
    return episode.default_notices.get(reason) or GENERIC_DEFAULT_NOTICES[reason]


def acknowledgements(lines: tuple[tuple[str, str], ...], flags: set[str], limit: int = MAX_ACKNOWLEDGEMENTS) -> list[str]:
    """Lines whose flag the team has discovered, in authored order, at most `limit`."""
    found = [text for flag, text in lines if flag in flags]
    return found[:limit]


EPISODES: tuple[BorrowerEpisode, ...] = (ELARA, ROWAN, MIRA, CASSIAN, LYRA, DORIAN)
EPISODES_BY_ID: dict[str, BorrowerEpisode] = {item.borrower_id: item for item in EPISODES}
EPISODES_BY_ROUND2_KEY: dict[str, BorrowerEpisode] = {item.round2_key: item for item in EPISODES}


def validate_scripts(episodes: tuple[BorrowerEpisode, ...] = EPISODES) -> None:
    if len(episodes) != 6 or len({item.borrower_id for item in episodes}) != 6:
        raise ValueError("Exactly six borrower episodes are required.")
    required_flags = {
        "elara-vance": {"guild_payment", "fabric_stock", "silk_deposit"},
        "rowan-thorne": {"pending_assay", "idle_equipment", "pump_bill"},
        "mira-selwyn": {"lean_months", "stable_stock", "storage_cost"},
        "cassian-vane": {"invoice_due", "research_buyer", "component_cost"},
        "lyra-pendelton": {"delivery_date", "watch_stock", "machine_cost", "capacity_admitted"},
        "dorian-blackwood": {"gross_vs_real", "named_client", "supplier_pressure", "carts_sale"},
    }
    for episode in episodes:
        if len(episode.questions) != 5:
            raise ValueError(f"{episode.borrower_id} must have five questions.")
        if [item.question_id for item in episode.questions] != [item[0] for item in QUESTION_PROMPTS]:
            raise ValueError(f"{episode.borrower_id} question order drifted.")
        if [item.option_id for item in episode.b1_options] != ["b1_empathetic", "b1_clarity", "b1_firm"]:
            raise ValueError(f"{episode.borrower_id} is missing a b1 path.")
        if episode.b1_options[0].trust != 1 or episode.b1_options[1].trust != 0 or episode.b1_options[2].pressure != 2:
            raise ValueError(f"{episode.borrower_id} b1 effects drifted.")
        flags = {flag for question in episode.questions for flag in question.flags}
        if not required_flags[episode.borrower_id] <= flags:
            raise ValueError(f"{episode.borrower_id} is missing story flags.")
        hidden = []
        for branch_id in ("b2a", "b2b", "b2c"):
            branch = episode.branches[branch_id]
            ordinary = [item for item in branch.options if not item.hidden]
            secret = [item for item in branch.options if item.hidden]
            if len(ordinary) != 2 or len(secret) != 1:
                raise ValueError(f"{episode.borrower_id} {branch_id} must have two ordinary options and one hidden option.")
            if secret[0].requires_flag not in flags:
                raise ValueError(f"{secret[0].option_id} requires a flag the questions never set.")
            if secret[0].ending not in episode.ranges:
                raise ValueError(f"{secret[0].option_id} ending is outside the borrower range.")
            hidden.append(secret[0])
            for option in branch.options:
                if option.ending not in episode.ranges:
                    raise ValueError(f"{option.option_id} uses an unsupported ending.")
                if not option.reaction or not option.text:
                    raise ValueError(f"{option.option_id} is missing story text.")
        if len({item.requires_flag for item in hidden}) != 3:
            raise ValueError(f"{episode.borrower_id} hidden choices must use three different flags.")
        consumed = {item.requires_flag for item in hidden} | set(episode.position_bonuses)
        for lines in list(episode.branch_acknowledgements.values()) + list(episode.option_acknowledgements.values()):
            consumed |= {flag for flag, _text in lines}
        consumed |= {flag for flag, _text in episode.ending_acknowledgements}
        unused = flags - consumed
        if unused:
            raise ValueError(f"{episode.borrower_id} sets flags nothing uses: {sorted(unused)}")
        for branch_id in episode.branch_acknowledgements:
            if branch_id != "*" and branch_id not in episode.branches:
                raise ValueError(f"{episode.borrower_id} acknowledges an unknown branch {branch_id}.")
        option_ids = {item.option_id for branch in episode.branches.values() for item in branch.options}
        if not set(episode.option_acknowledgements) <= option_ids:
            raise ValueError(f"{episode.borrower_id} acknowledges an unknown option.")
        if bool(episode.restricted_letter) != bool(episode.restricted_opening):
            raise ValueError(f"{episode.borrower_id} restricted-route variant is incomplete.")
        if "good" in {item.ending for branch in episode.branches.values() for item in branch.options}:
            if "good" not in episode.ranges:
                raise ValueError(f"{episode.borrower_id} grants a good ending without a range.")
    lyra = EPISODES_BY_ID["lyra-pendelton"]
    if lyra.branches["b2a"].options[0].ending != "middle":
        raise ValueError("Lyra's realistic b2a path must be middle.")
    dorian = EPISODES_BY_ID["dorian-blackwood"]
    if "good" in dorian.ranges or any(
        option.ending == "good" for branch in dorian.branches.values() for option in branch.options
    ):
        raise ValueError("Dorian must not have a good ending.")
    expected_dorian = {
        "b2a_realistic": "middle", "b2a_lumpsum": "bad", "b2a_hidden": "middle",
        "b2b_exact": "middle", "b2b_vague": "bad", "b2b_hidden": "middle",
        "b2c_soften": "middle", "b2c_press": "bad", "b2c_hidden": "middle",
    }
    actual_dorian = {item.option_id: item.ending for branch in dorian.branches.values() for item in branch.options}
    if actual_dorian != expected_dorian:
        raise ValueError("Dorian's endings drifted from the approved rule (never good; B2C soften/hidden middle).")
    elara = EPISODES_BY_ID["elara-vance"]
    if "silk_deposit" not in elara.questions[1].flags:
        raise ValueError("Elara's silk-deposit evidence must be unlocked by q2.")


validate_scripts()
