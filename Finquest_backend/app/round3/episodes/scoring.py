"""Versioned Round 3 episode scores. Each settled episode stores the version it used.

r3-episode-recovery-v1 (active)
    score = min(100, 100 x recovered / money(outstanding x best_ratio[borrower]))

    best_ratio is the highest recovery ratio any legal path can reach for that borrower
    under the pinned script. The constants below are fixed and versioned; the test
    suite recomputes them by enumerating every legal path and requires equality, so a
    script change cannot silently inflate scores. The score depends only on Galleons
    actually recovered, so more recovery never scores lower for the same borrower and
    loan, and Good > Middle > Bad whenever recovery is higher.

legacy-compat-v1 (historical only)
    The offer-engine 50/30/20 scorer with constant trust/disclosure inputs. Kept so
    episodes settled under it can be described; it is never used for new settlements.
"""

from __future__ import annotations

from collections.abc import Callable
from decimal import ROUND_HALF_UP, Decimal

from app.round3.borrowers.money import money

LEGACY_SCORE_VERSION = "legacy-compat-v1"
SCORE_VERSION = "r3-episode-recovery-v1"
SCORE_CAP = Decimal("100")
_POINTS = Decimal("0.0001")

BEST_RATIOS: dict[str, dict[str, Decimal]] = {
    SCORE_VERSION: {
        "elara-vance": Decimal("0.87"),
        "rowan-thorne": Decimal("0.87"),
        "mira-selwyn": Decimal("0.87"),
        "cassian-vane": Decimal("0.87"),
        "lyra-pendelton": Decimal("0.885"),
        "dorian-blackwood": Decimal("0.44"),
    },
}


def _points(value: Decimal) -> Decimal:
    return value.quantize(_POINTS, rounding=ROUND_HALF_UP)


def recovery_score(borrower_id: str, outstanding: Decimal, recovered: Decimal | None,
                   version: str = SCORE_VERSION) -> Decimal:
    """Deterministic 0-100 score. Zero balance or zero recovery scores 0."""
    best = BEST_RATIOS[version][borrower_id]
    outstanding = money(outstanding)
    recovered = money(recovered or 0)
    # Compare against the best recovery rounded exactly as real recoveries are (money()),
    # so the best legal path scores 100.0000 rather than 99.9999.
    best_recovery = money(outstanding * best)
    if outstanding <= 0 or recovered <= 0 or best_recovery <= 0:
        return _points(Decimal(0))
    score = recovered / best_recovery * Decimal(100)
    return _points(min(SCORE_CAP, score))


def _legacy_compatibility_score(run) -> Decimal:
    from app.round3.borrowers.catalog import BORROWERS_BY_ID
    from app.round3.borrowers.engine import scale_borrower, score_session
    from app.round3.borrowers.models import Agreement, FormalOffer, Session

    if run.recovered_amount is None or run.ending_type is None:
        return money(0)
    scaled = scale_borrower(BORROWERS_BY_ID[run.borrower_id], run.initial_outstanding)
    ending = {"good": "positive", "middle": "neutral", "bad": "negative"}[run.ending_type]
    recovered = money(run.recovered_amount)
    session = Session(
        session_id=run.episode_id, team_id=run.team_id, borrower_id=run.borrower_id,
        status="accepted", scene_id="settled", trust=50, resistance=40, disclosure=40,
        settlement_willingness=50, narrative_ending=ending,
        agreement=Agreement("formal_offer", recovered, recovered, ending),
        offer=FormalOffer(recovered, recovered, money(0), 0, None, "accepted"),
    )
    return score_session(scaled, session).final_score


def _recovery_rule(run) -> Decimal:
    if run.recovered_amount is None:
        return money(0)
    return recovery_score(run.borrower_id, run.initial_outstanding, run.recovered_amount, SCORE_VERSION)


SCORE_RULES: dict[str, Callable] = {
    LEGACY_SCORE_VERSION: _legacy_compatibility_score,
    SCORE_VERSION: _recovery_rule,
}


def score_episode(run, version: str) -> Decimal:
    try:
        rule = SCORE_RULES[version]
    except KeyError as exc:
        raise ValueError(f"Unknown episode score version {version!r}.") from exc
    return rule(run)
