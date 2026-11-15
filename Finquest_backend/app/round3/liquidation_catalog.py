"""Authored Gringotts Round 3 asset-liquidation scenario (10 facilities).

Public financial figures use facility-level revenue/expenses with Gringotts'
ownership share. Net sale proceeds = buyer_offer × ownership% − disposal_deduction.
Nothing in this module is rolled at runtime.
"""

from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal


MONEY = Decimal("0.0001")
SCENARIO_KEY = "round-3-crisis-test"
LIQUIDITY_TARGET = Decimal("800.0000")

# Public indicator thresholds (labels only; figures stay public on the card).
INCOME_GENERATING_MINIMUM = Decimal("10.0000")
HIGH_MAINTENANCE_MINIMUM = Decimal("20.0000")
OPERATIONAL_DEPENDENCY_MINIMUM = 4
FUTURE_GROWTH_MINIMUM = Decimal("0.0500")

INVESTIGATION_LIMIT = 5
MAX_SALES = 3
MIN_SALES_FOR_COMPLETION = 1
EVALUATION_HORIZON_YEARS = 2

# Ledger Archive sale softens borrower recovery efficiency (records access delay).
LEDGER_ARCHIVE_ASSET_ID = "enchanted-ledger-archive"
ARCHIVE_RECOVERY_MULTIPLIER = Decimal("0.90")


def quantize(value: Decimal) -> Decimal:
    return value.quantize(MONEY)


def money(value: str | int | float | Decimal) -> Decimal:
    return quantize(Decimal(str(value)))


def pct(value: str | int | float | Decimal) -> Decimal:
    """Ownership as a fraction (e.g. 60 → 0.60, or 0.60 stays 0.60)."""
    raw = Decimal(str(value))
    if raw > 1:
        raw = raw / Decimal(100)
    return quantize(raw)


@dataclass(frozen=True)
class CatalogAsset:
    asset_id: str
    name: str
    category: str
    description: str
    acquired_year: int
    ownership_pct: Decimal
    co_owner_name: str | None
    co_owner_pct: Decimal
    co_owner_role: str | None
    book_value: Decimal
    buyer_offer: Decimal
    annual_facility_revenue: Decimal
    annual_facility_expenses: Decimal
    disposal_deduction: Decimal
    confidential_hint: str
    strategic_twist: str
    # Scoring / relationship metadata (not random).
    operational_dependency: int
    operational_impact: int
    operational_importance: str
    consequences_of_selling: str
    obligations: str | None
    expected_direction: str
    market_conditions: str
    future_growth_rate: Decimal
    market_uncertainty: bool
    # None = either sell or retain is defensible from the hint; True prefers sell.
    hint_prefers_sell: bool | None
    relationship_tag: str | None
    active: bool
    sort_order: int

    @property
    def net_selling_price(self) -> Decimal:
        gross = quantize(self.buyer_offer * self.ownership_pct)
        return quantize(gross - self.disposal_deduction)

    @property
    def gringotts_gross_sale_proceeds(self) -> Decimal:
        return quantize(self.buyer_offer * self.ownership_pct)

    @property
    def immediate_loss(self) -> Decimal:
        return quantize(self.book_value - self.net_selling_price)

    @property
    def facility_operating_result(self) -> Decimal:
        return quantize(self.annual_facility_revenue - self.annual_facility_expenses)

    @property
    def gringotts_annual_operating_share(self) -> Decimal:
        return quantize(self.facility_operating_result * self.ownership_pct)

    @property
    def annual_income(self) -> Decimal:
        """Gringotts share of facility revenue (always ≥ 0 for storage compatibility)."""
        return quantize(self.annual_facility_revenue * self.ownership_pct)

    @property
    def annual_maintenance(self) -> Decimal:
        """Gringotts share of facility expenses (always ≥ 0)."""
        return quantize(self.annual_facility_expenses * self.ownership_pct)

    @property
    def annual_net_contribution(self) -> Decimal:
        return self.gringotts_annual_operating_share


def _asset(
    *,
    asset_id: str,
    name: str,
    category: str,
    description: str,
    acquired_year: int,
    ownership: str,
    co_owner_name: str | None,
    co_owner_pct: str,
    co_owner_role: str | None,
    book_value: str,
    buyer_offer: str,
    annual_revenue: str,
    annual_expenses: str,
    disposal_deduction: str,
    confidential_hint: str,
    strategic_twist: str,
    operational_dependency: int,
    operational_impact: int,
    operational_importance: str,
    consequences_of_selling: str,
    obligations: str | None,
    expected_direction: str,
    market_conditions: str,
    future_growth_rate: str,
    market_uncertainty: bool,
    hint_prefers_sell: bool | None,
    relationship_tag: str | None,
    sort_order: int,
) -> CatalogAsset:
    return CatalogAsset(
        asset_id=asset_id,
        name=name,
        category=category,
        description=description,
        acquired_year=acquired_year,
        ownership_pct=pct(ownership),
        co_owner_name=co_owner_name,
        co_owner_pct=pct(co_owner_pct),
        co_owner_role=co_owner_role,
        book_value=money(book_value),
        buyer_offer=money(buyer_offer),
        annual_facility_revenue=money(annual_revenue),
        annual_facility_expenses=money(annual_expenses),
        disposal_deduction=money(disposal_deduction),
        confidential_hint=confidential_hint,
        strategic_twist=strategic_twist,
        operational_dependency=operational_dependency,
        operational_impact=operational_impact,
        operational_importance=operational_importance,
        consequences_of_selling=consequences_of_selling,
        obligations=obligations,
        expected_direction=expected_direction,
        market_conditions=market_conditions,
        future_growth_rate=money(future_growth_rate),
        market_uncertainty=market_uncertainty,
        hint_prefers_sell=hint_prefers_sell,
        relationship_tag=relationship_tag,
        active=True,
        sort_order=sort_order,
    )


CATALOG: tuple[CatalogAsset, ...] = (
    _asset(
        asset_id="dragon-reserve",
        name="Dragon Reserve & Containment Grounds",
        category="Magical Wildlife & Conservation",
        description=(
            "The reserve maintains dragon habitats, feeding facilities, medical care, and containment systems. "
            "It earns revenue through conservation and containment agreements, but increasing maintenance and "
            "medical expenses have made operations unprofitable."
        ),
        acquired_year=1892,
        ownership="60",
        co_owner_name="Dragon Conservation Trust",
        co_owner_pct="40",
        co_owner_role="The Trust manages animal welfare and daily conservation operations.",
        book_value="320",
        buyer_offer="300",
        annual_revenue="60",
        annual_expenses="78",
        disposal_deduction="10",
        confidential_hint=(
            "Two dragon enclosures have structural safety concerns. The Conservation Trust has requested "
            "emergency reinforcement funding. If Gringotts retains its ownership, additional capital may be required."
        ),
        strategic_twist=(
            "The asset is currently loss-making and may require further investment. However, Gringotts cannot "
            "independently control every operational decision because of the co-owner."
        ),
        operational_dependency=2,
        operational_impact=2,
        operational_importance="Limited. Conservation operations are co-managed; retail banking does not depend on the reserve.",
        consequences_of_selling="Gringotts exits a loss-making wildlife stake and avoids further capital calls, but loses co-governance influence.",
        obligations="Co-ownership covenant with the Dragon Conservation Trust.",
        expected_direction="Loss-making without further capital; Trust may request emergency reinforcement funding.",
        market_conditions="Buyer offer 300 G for the whole facility; Gringotts 60% share nets 170 G after a 10 G disposal deduction.",
        future_growth_rate="0",
        market_uncertainty=False,
        hint_prefers_sell=True,
        relationship_tag=None,
        sort_order=1,
    ),
    _asset(
        asset_id="goblin-foundry",
        name="Abandoned Goblin Foundry",
        category="Industrial Manufacturing",
        description=(
            "The foundry manufactures enchanted metal components and specialised vault mechanisms. Customer orders "
            "have declined, machinery is ageing, and a significant amount of production capacity is unused. "
            "Gringotts finances part of the machinery."
        ),
        acquired_year=1911,
        ownership="75",
        co_owner_name="Goblin Industrial Guild",
        co_owner_pct="25",
        co_owner_role="The Guild manages specialist manufacturing operations.",
        book_value="270",
        buyer_offer="240",
        annual_revenue="96",
        annual_expenses="108",
        disposal_deduction="20",
        confidential_hint=(
            "The foundry's largest remaining customer has not renewed its contract. Without new orders, production "
            "may fall further below break-even next year."
        ),
        strategic_twist=(
            "The asset is currently losing money, but its machinery and production capabilities still have commercial "
            "value. New customers could potentially restore profitability."
        ),
        operational_dependency=2,
        operational_impact=2,
        operational_importance="Limited. Specialist manufacturing is separate from deposit halls and vault rails.",
        consequences_of_selling="Exits a loss-making foundry stake; machinery value transfers with the sale.",
        obligations="Machinery financing shared with the Goblin Industrial Guild.",
        expected_direction="Currently below break-even; further decline possible without new orders.",
        market_conditions="Buyer offer 240 G; Gringotts 75% share nets 160 G after a 20 G disposal deduction.",
        future_growth_rate="0",
        market_uncertainty=True,
        hint_prefers_sell=True,
        relationship_tag=None,
        sort_order=2,
    ),
    _asset(
        asset_id="black-lake-port",
        name="Black Lake Freight Port",
        category="Transport & Logistics",
        description=(
            "The port handles magical cargo and industrial materials and connects northern trading markets. Freight "
            "activity has declined, while maintenance and access costs remain high."
        ),
        acquired_year=1904,
        ownership="80",
        co_owner_name="Northern Shipping Cooperative",
        co_owner_pct="20",
        co_owner_role="The Cooperative manages shipping relationships and port operations.",
        book_value="250",
        buyer_offer="220",
        annual_revenue="120",
        annual_expenses="128",
        disposal_deduction="26",
        confidential_hint=(
            "A proposed northern shipping route may pass through Black Lake. The Cooperative has approached Gringotts "
            "about a long-term freight agreement, but no agreement has been signed."
        ),
        strategic_twist=(
            "The asset currently loses money but may become strategically valuable if the proposed shipping route "
            "becomes operational. The opportunity is uncertain, not guaranteed."
        ),
        operational_dependency=2,
        operational_impact=2,
        operational_importance="Limited for day-to-day banking; strategic for northern freight optionality.",
        consequences_of_selling="Raises immediate liquidity from a loss-making port; forgoes uncertain northern route upside.",
        obligations="Operations shared with the Northern Shipping Cooperative.",
        expected_direction="Currently loss-making; proposed northern route is unsigned and uncertain.",
        market_conditions="Buyer offer 220 G; Gringotts 80% share nets 150 G after a 26 G disposal deduction.",
        future_growth_rate="0.05",
        market_uncertainty=True,
        hint_prefers_sell=None,
        relationship_tag="future_growth_uncertain",
        sort_order=3,
    ),
    _asset(
        asset_id="grand-vault-wing",
        name="Grand Vault Wing",
        category="Banking Infrastructure",
        description=(
            "The Grand Vault Wing provides premium underground storage for institutions and wealthy magical families. "
            "It operates through long-term storage agreements. Its customers also maintain wider banking relationships "
            "with Gringotts."
        ),
        acquired_year=1885,
        ownership="100",
        co_owner_name=None,
        co_owner_pct="0",
        co_owner_role=None,
        book_value="210",
        buyer_offer="190",
        annual_revenue="108",
        annual_expenses="78",
        disposal_deduction="55",
        confidential_hint=(
            "Three major institutional clients have renewed their storage agreements for another five years. Early "
            "disposal would require alternative storage arrangements and could affect these relationships."
        ),
        strategic_twist=(
            "The asset is profitable and provides stable recurring income. Selling it produces less than its book value "
            "and sacrifices an annual operating contribution of 30 G. The 55 G disposal deduction represents aggregate "
            "contractual transfer and relocation settlements."
        ),
        operational_dependency=4,
        operational_impact=4,
        operational_importance="High. Premium storage underpins institutional banking relationships.",
        consequences_of_selling="Sacrifices 30 G annual operating share and may disrupt institutional clients.",
        obligations="Long-term storage agreements with institutional clients.",
        expected_direction="Stable profitable storage income with multi-year renewals.",
        market_conditions="Buyer offer 190 G; 100% ownership nets 135 G after a 55 G disposal deduction.",
        future_growth_rate="0",
        market_uncertainty=False,
        hint_prefers_sell=False,
        relationship_tag="banking_core",
        sort_order=4,
    ),
    _asset(
        asset_id="floo-exchange-hall",
        name="Floo Network Exchange Hall",
        category="Magical Transportation",
        description=(
            "The Exchange Hall provides regulated Floo access to merchants, institutions, and travellers. It earns "
            "access and service fees and connects important banking and trading locations."
        ),
        acquired_year=1920,
        ownership="80",
        co_owner_name="Floo Transit Authority",
        co_owner_pct="20",
        co_owner_role="The Authority controls network certification.",
        book_value="190",
        buyer_offer="175",
        annual_revenue="96",
        annual_expenses="60",
        disposal_deduction="20",
        confidential_hint=(
            "The hall has guaranteed minimum annual access payments for another four years, even during periods of "
            "reduced customer activity. The agreement may be renegotiated if ownership changes."
        ),
        strategic_twist="The asset has stable recurring income and contractual protection. Selling sacrifices a profitable income stream.",
        operational_dependency=3,
        operational_impact=3,
        operational_importance="Moderate. Connects banking and trading locations via regulated Floo access.",
        consequences_of_selling="Gives up a profitable fee stream with guaranteed minimum payments.",
        obligations="Network certification controlled by the Floo Transit Authority.",
        expected_direction="Stable fee income with four years of guaranteed minimum access payments.",
        market_conditions="Buyer offer 175 G; Gringotts 80% share nets 120 G after a 20 G disposal deduction.",
        future_growth_rate="0",
        market_uncertainty=False,
        hint_prefers_sell=False,
        relationship_tag=None,
        sort_order=5,
    ),
    _asset(
        asset_id="diagon-arcade",
        name="Diagon Alley Commercial Arcade",
        category="Commercial Real Estate",
        description=(
            "The arcade contains retail units rented to apothecaries, robe makers, and specialist merchants. It benefits "
            "from diversified rental income, high occupancy, and its location near important banking services."
        ),
        acquired_year=1938,
        ownership="75",
        co_owner_name="Diagon Property Partnership",
        co_owner_pct="25",
        co_owner_role="The Partnership shares property management.",
        book_value="180",
        buyer_offer="160",
        annual_revenue="84",
        annual_expenses="60",
        disposal_deduction="10",
        confidential_hint=(
            "Several tenants have requested lease renewals at higher rental rates. Current forecasts suggest rental "
            "income could increase."
        ),
        strategic_twist=(
            "The arcade is profitable and has potential rental growth. Selling it sacrifices future income and "
            "potentially valuable commercial relationships."
        ),
        operational_dependency=2,
        operational_impact=2,
        operational_importance="Limited for vault operations; commercially valuable near banking services.",
        consequences_of_selling="Sacrifices diversified rental income and potential rent growth.",
        obligations="Shared property management with the Diagon Property Partnership.",
        expected_direction="Profitable with potential rental growth on renewals.",
        market_conditions="Buyer offer 160 G; Gringotts 75% share nets 110 G after a 10 G disposal deduction.",
        future_growth_rate="0.06",
        market_uncertainty=False,
        hint_prefers_sell=False,
        relationship_tag=None,
        sort_order=6,
    ),
    _asset(
        asset_id="enchanted-silver-mine",
        name="Enchanted Silver Mine",
        category="Mining & Natural Resources",
        description=(
            "The mine supplies silver to potion laboratories and magical manufacturers. It is profitable, but its "
            "extraction machinery is becoming less efficient."
        ),
        acquired_year=1876,
        ownership="70",
        co_owner_name="Silver Extraction Consortium",
        co_owner_pct="30",
        co_owner_role="The Consortium manages extraction.",
        book_value="200",
        buyer_offer="180",
        annual_revenue="60",
        annual_expenses="36",
        disposal_deduction="21",
        confidential_hint=(
            "Substantial reserves remain underground. A new extraction system could improve production and reduce costs. "
            "The Consortium is willing to contribute towards the upgrade if Gringotts retains its ownership."
        ),
        strategic_twist=(
            "The mine is profitable and has an investment opportunity, but improving it requires capital and cooperation "
            "with the minority owner."
        ),
        operational_dependency=2,
        operational_impact=2,
        operational_importance="Limited for banking halls; profitable natural-resource stake.",
        consequences_of_selling="Exits a profitable mine and forgoes a co-funded upgrade option.",
        obligations="Extraction managed by the Silver Extraction Consortium.",
        expected_direction="Profitable; upgrade option available if ownership is retained.",
        market_conditions="Buyer offer 180 G; Gringotts 70% share nets 105 G after a 21 G disposal deduction.",
        future_growth_rate="0.05",
        market_uncertainty=False,
        hint_prefers_sell=False,
        relationship_tag=None,
        sort_order=7,
    ),
    _asset(
        asset_id="hogsmeade-branch",
        name="Hogsmeade Banking Branch",
        category="Retail Banking Infrastructure",
        description=(
            "The branch serves local residents and merchants through deposits, withdrawals, and small loans. It maintains "
            "important customer relationships and supports regional lending activity."
        ),
        acquired_year=1945,
        ownership="80",
        co_owner_name="Hogsmeade Commercial Trust",
        co_owner_pct="20",
        co_owner_role="Regional commercial co-stewardship.",
        book_value="145",
        buyer_offer="130",
        annual_revenue="48",
        annual_expenses="30",
        disposal_deduction="9",
        confidential_hint=(
            "Several established commercial customers maintain substantial deposits at this branch. Closing it may cause "
            "these customers to transfer their deposits to competing banks."
        ),
        strategic_twist=(
            "Its direct operating profit does not fully reflect the strategic value of its deposit base, customer "
            "relationships, and connection to borrower activity."
        ),
        operational_dependency=4,
        operational_impact=4,
        operational_importance="High for regional deposits, customer relationships, and lending links.",
        consequences_of_selling="Risk of deposit flight and weaker regional borrower relationships.",
        obligations="Co-ownership with the Hogsmeade Commercial Trust.",
        expected_direction="Modest direct profit; strategic deposit and lending franchise.",
        market_conditions="Buyer offer 130 G; Gringotts 80% share nets 95 G after a 9 G disposal deduction.",
        future_growth_rate="0",
        market_uncertainty=False,
        hint_prefers_sell=False,
        relationship_tag="customer_deposits",
        sort_order=8,
    ),
    _asset(
        asset_id="enchanted-ledger-archive",
        name="Enchanted Ledger Archive",
        category="Information & Records Infrastructure",
        description=(
            "The archive stores historical banking ledgers, loan agreements, and transaction records. These records "
            "support audits, legal investigations, and borrower recovery."
        ),
        acquired_year=1810,
        ownership="90",
        co_owner_name="Magical Records Foundation",
        co_owner_pct="10",
        co_owner_role="The Foundation oversees historical preservation.",
        book_value="115",
        buyer_offer="100",
        annual_revenue="36",
        annual_expenses="33",
        disposal_deduction="15",
        confidential_hint=(
            "Several defaulted borrower accounts currently under investigation have original agreements stored "
            "exclusively in this archive. Transferring ownership could delay access to those records and slow down recovery."
        ),
        strategic_twist=(
            "The archive generates very little direct profit, but it directly supports the Round 3 borrower recovery "
            "process. Its strategic value may exceed its operating profit."
        ),
        operational_dependency=5,
        operational_impact=5,
        operational_importance="Critical for audits, legal investigations, and borrower recovery documentation.",
        consequences_of_selling="May delay access to defaulted-borrower agreements and slow recovery efficiency.",
        obligations="Historical preservation oversight by the Magical Records Foundation.",
        expected_direction="Thin direct profit; strategic support for borrower recovery.",
        market_conditions="Buyer offer 100 G; Gringotts 90% share nets 75 G after a 15 G disposal deduction.",
        future_growth_rate="0",
        market_uncertainty=False,
        hint_prefers_sell=False,
        relationship_tag="borrower_recovery",
        sort_order=9,
    ),
    _asset(
        asset_id="magical-courier-network",
        name="Magical Courier Network",
        category="Communication & Delivery Services",
        description=(
            "The network transports correspondence, financial documents, and packages between branches and commercial "
            "partners. It is integrated into Gringotts' internal document-handling operations."
        ),
        acquired_year=1952,
        ownership="80",
        co_owner_name="Independent Courier Guild",
        co_owner_pct="20",
        co_owner_role="The Guild manages the delivery workforce.",
        book_value="105",
        buyer_offer="90",
        annual_revenue="42",
        annual_expenses="40",
        disposal_deduction="7",
        confidential_hint=(
            "An external company has offered to replace the courier network. However, its annual service contract would "
            "cost more than the current network's operating expenses. Sensitive document handling would also need to be transitioned."
        ),
        strategic_twist=(
            "The asset generates very little profit, but selling and outsourcing its operations may actually increase future expenses."
        ),
        operational_dependency=3,
        operational_impact=3,
        operational_importance="Moderate. Integrated into internal document-handling between branches.",
        consequences_of_selling="May force a more expensive outsourced courier contract after transition.",
        obligations="Delivery workforce managed by the Independent Courier Guild.",
        expected_direction="Thin profit; outsourcing replacement would cost more than current expenses.",
        market_conditions="Buyer offer 90 G; Gringotts 80% share nets 65 G after a 7 G disposal deduction.",
        future_growth_rate="0",
        market_uncertainty=False,
        hint_prefers_sell=False,
        relationship_tag=None,
        sort_order=10,
    ),
)


def catalog_by_id() -> dict[str, CatalogAsset]:
    return {asset.asset_id: asset for asset in CATALOG}


def validate_catalog(assets: tuple[CatalogAsset, ...] = CATALOG) -> None:
    if len(assets) != 10:
        raise RuntimeError("Asset liquidation requires exactly 10 authored assets.")
    keys = [asset.asset_id for asset in assets]
    if any(not key or key != key.strip() for key in keys) or len(set(keys)) != len(keys):
        raise RuntimeError("Asset liquidation keys must be unique and non-blank.")
    orders = [asset.sort_order for asset in assets]
    if sorted(orders) != list(range(1, 11)):
        raise RuntimeError("Asset sort order must be 1 through 10.")
    expected_nets = {
        "dragon-reserve": money("170"),
        "goblin-foundry": money("160"),
        "black-lake-port": money("150"),
        "grand-vault-wing": money("135"),
        "floo-exchange-hall": money("120"),
        "diagon-arcade": money("110"),
        "enchanted-silver-mine": money("105"),
        "hogsmeade-branch": money("95"),
        "enchanted-ledger-archive": money("75"),
        "magical-courier-network": money("65"),
    }
    for asset in assets:
        if asset.book_value < 0 or asset.buyer_offer < 0 or asset.disposal_deduction < 0:
            raise RuntimeError(f"{asset.asset_id} has a negative money field.")
        if asset.annual_facility_revenue < 0 or asset.annual_facility_expenses < 0:
            raise RuntimeError(f"{asset.asset_id} has a negative facility flow.")
        if not (Decimal("0") < asset.ownership_pct <= Decimal("1")):
            raise RuntimeError(f"{asset.asset_id} ownership must be in (0, 1].")
        if quantize(asset.ownership_pct + asset.co_owner_pct) != money("1") and asset.co_owner_name:
            # Allow 100% sole ownership with zero co-owner share.
            if asset.ownership_pct != money("1"):
                raise RuntimeError(f"{asset.asset_id} ownership shares must sum to 100%.")
        if not 0 <= asset.operational_dependency <= 5 or not 0 <= asset.operational_impact <= 5:
            raise RuntimeError(f"{asset.asset_id} breaks the 0-5 operational scale.")
        if asset.obligations is not None and not asset.obligations.strip():
            raise RuntimeError(f"{asset.asset_id} has an empty obligations string.")
        if not asset.name.strip() or not asset.description.strip():
            raise RuntimeError(f"{asset.asset_id} is missing public text.")
        if not asset.confidential_hint.strip():
            raise RuntimeError(f"{asset.asset_id} is missing a confidential hint.")
        if asset.net_selling_price != expected_nets[asset.asset_id]:
            raise RuntimeError(
                f"{asset.asset_id} net proceeds {asset.net_selling_price} != {expected_nets[asset.asset_id]}"
            )
        # Disposal applied once: net == ownership-adjusted gross − deduction.
        gross = quantize(asset.buyer_offer * asset.ownership_pct)
        if asset.net_selling_price != quantize(gross - asset.disposal_deduction):
            raise RuntimeError(f"{asset.asset_id} disposal deduction is applied incorrectly.")


validate_catalog()
