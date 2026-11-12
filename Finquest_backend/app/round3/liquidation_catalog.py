"""Authored Gringotts asset-liquidation scenario.

These ten assets are the only marketplace. Indicators are derived from the
thresholds below. Nothing in this module is rolled at runtime.
"""

from dataclasses import dataclass
from decimal import Decimal


MONEY = Decimal("0.0001")
SCENARIO_KEY = "round-3-crisis-test"

# Public indicator thresholds. A card shows the label only when the test is true.
INCOME_GENERATING_MINIMUM = Decimal("10.0000")
HIGH_MAINTENANCE_MINIMUM = Decimal("20.0000")
OPERATIONAL_DEPENDENCY_MINIMUM = 4
FUTURE_GROWTH_MINIMUM = Decimal("0.0500")

# Sub-round rules from the asset-liquidation brief. A released catalog row may
# override them; these are the defaults written for the seeded scenario.
INVESTIGATION_LIMIT = 5
MAX_SALES = 3
MIN_SALES_FOR_COMPLETION = 1
EVALUATION_HORIZON_YEARS = 2


def quantize(value: Decimal) -> Decimal:
    return value.quantize(MONEY)


def money(value: str) -> Decimal:
    return quantize(Decimal(value))


@dataclass(frozen=True)
class CatalogAsset:
    asset_id: str
    name: str
    category: str
    description: str
    book_value: Decimal
    net_selling_price: Decimal
    annual_income: Decimal
    annual_maintenance: Decimal
    operational_dependency: int
    operational_impact: int
    operational_importance: str
    consequences_of_selling: str
    obligations: str | None
    expected_direction: str
    market_conditions: str
    future_growth_rate: Decimal
    market_uncertainty: bool
    active: bool
    sort_order: int

    @property
    def immediate_loss(self) -> Decimal:
        return quantize(self.book_value - self.net_selling_price)

    @property
    def annual_net_contribution(self) -> Decimal:
        return quantize(self.annual_income - self.annual_maintenance)


CATALOG: tuple[CatalogAsset, ...] = (
    CatalogAsset(
        asset_id="golden-astrolabe",
        name="The Golden Astrolabe",
        category="Magical Artefacts",
        description="A sealed celestial instrument held since a nineteenth-century estate foreclosure. It is a display asset and is not used to move or count customer gold.",
        book_value=money("380"),
        net_selling_price=money("320"),
        annual_income=money("0"),
        annual_maintenance=money("12"),
        operational_dependency=1,
        operational_impact=1,
        operational_importance="Low. The astrolabe is a custody exhibit. Daily withdrawals, vault transfers, and statement certification do not use it.",
        consequences_of_selling="Gringotts loses the exhibit and its 12 G annual storage cost. No vault, payment hall, or certification process stops.",
        obligations=None,
        expected_direction="Flat. The instrument earns no income. Storage continues at 12 G a year if the bank keeps it.",
        market_conditions="Collector demand is active. The authored sale price is 320 G against a 380 G book, and the buyer pool is not marked uncertain.",
        future_growth_rate=money("0"),
        market_uncertainty=False,
        active=True,
        sort_order=1,
    ),
    CatalogAsset(
        asset_id="silver-bullion",
        name="Goblin-Forged Silver Bullion",
        category="Collectibles",
        description="Certified goblin-silver reserve ingots in the central reserve. They are not required to move customer deposits.",
        book_value=money("200"),
        net_selling_price=money("185"),
        annual_income=money("0"),
        annual_maintenance=money("2"),
        operational_dependency=2,
        operational_impact=1,
        operational_importance="Limited. The ingots sit in the reserve book. An equivalent weight can be bought back in the bullion market.",
        consequences_of_selling="The bank exchanges 200 G of book reserves for 185 G of cash. Custody is only 2 G a year. Customer withdrawals do not depend on these specific ingots.",
        obligations=None,
        expected_direction="No coupon is paid. The authored price path is 1% expected annual appreciation, which is below the future-growth indicator threshold.",
        market_conditions="Settlement is immediate at 185 G, a 15 G discount to the 200 G book. The sale price is not marked uncertain.",
        future_growth_rate=money("0.01"),
        market_uncertainty=False,
        active=True,
        sort_order=2,
    ),
    CatalogAsset(
        asset_id="diagon-real-estate",
        name="Commercial Deed — #12 Horizont Alley",
        category="Real Estate",
        description="The freehold of a leased shop at 12 Horizont Alley. Tenants occupy the building.",
        book_value=money("450"),
        net_selling_price=money("360"),
        annual_income=money("48"),
        annual_maintenance=money("18"),
        operational_dependency=2,
        operational_impact=2,
        operational_importance="Limited. This is an investment property. Branch operations do not run from the shop.",
        consequences_of_selling="The bank stops receiving 48 G of annual rent and stops spending 18 G on upkeep. Net rent given up is 30 G a year. The tenant stays under the transferred lease.",
        obligations="A five-year shop lease has three years left. The lease transfers to the buyer, and Gringotts must give the tenant 30 days' notice.",
        expected_direction="Rent is expected to rise by 6% a year from the current 48 G. That growth is lost if the freehold is sold.",
        market_conditions="The authored crisis price is 360 G against a 450 G book. Demand for the alley shop is treated as stable.",
        future_growth_rate=money("0.06"),
        market_uncertainty=False,
        active=True,
        sort_order=3,
    ),
    CatalogAsset(
        asset_id="dragon-egg",
        name="Hungarian Horntail Unhatched Egg",
        category="Magical Artefacts",
        description="A viable dragon egg kept under stasis in a flame-warded cell. Removal needs a creature permit.",
        book_value=money("320"),
        net_selling_price=money("250"),
        annual_income=money("0"),
        annual_maintenance=money("36"),
        operational_dependency=1,
        operational_impact=2,
        operational_importance="Minimal for banking operations. The egg is impounded collateral, not equipment the payment hall uses.",
        consequences_of_selling="Containment costs of 36 G a year stop, and the egg earns no income. Annual net contribution sacrificed is -36 G, so keeping it loses 36 G a year. The creature permit must still transfer.",
        obligations="A Department for the Regulation of Magical Creatures permit must be transferred before the buyer can remove the egg.",
        expected_direction="No income growth is authored. Until sale or hatching, the position remains a 36 G annual cost.",
        market_conditions="Licensed buyers exist, but the 250 G price against a 320 G book depends on an uncertain hatch. The market is marked uncertain.",
        future_growth_rate=money("0"),
        market_uncertainty=True,
        active=True,
        sort_order=4,
    ),
    CatalogAsset(
        asset_id="flamel-crucibles",
        name="Nicolas Flamel Tribute Alchemical Vats",
        category="Banking Equipment",
        description="Alchemical vats used for contracted refining. They sit in the workshop wing, not on the payment hall.",
        book_value=money("260"),
        net_selling_price=money("215"),
        annual_income=money("36"),
        annual_maintenance=money("22"),
        operational_dependency=3,
        operational_impact=3,
        operational_importance="Moderate. The vats earn contracted fees. Tellers and vault rails do not depend on them.",
        consequences_of_selling="Refining income of 36 G and maintenance of 22 G both leave the bank. Net contribution sacrificed is 14 G a year. The St Mungo's contract moves with the vats.",
        obligations="A two-year potion-supply contract with St Mungo's has 14 months remaining and moves with the vats.",
        expected_direction="Fees are expected to grow by 2% a year, below the 5% future-growth indicator threshold.",
        market_conditions="The authored sale price is 215 G against a 260 G book. The buyer market is not marked uncertain.",
        future_growth_rate=money("0.02"),
        market_uncertainty=False,
        active=True,
        sort_order=5,
    ),
    CatalogAsset(
        asset_id="ministry-bonds",
        name="Ministry of Magic 4% Perpetual Consols",
        category="Investments",
        description="Perpetual Ministry consols carried in the investment book. They are freely transferable securities.",
        book_value=money("280"),
        net_selling_price=money("230"),
        annual_income=money("11.2000"),
        annual_maintenance=money("0"),
        operational_dependency=1,
        operational_impact=1,
        operational_importance="Minimal. The consols are an investment. No vault process uses them as equipment.",
        consequences_of_selling="The bank gives up the 11.20 G annual coupon, which is 4% of the 280 G book, and pays no maintenance. Net contribution sacrificed is 11.20 G a year.",
        obligations=None,
        expected_direction="The coupon stays fixed. No growth in the annual income is authored.",
        market_conditions="The crisis sale price is 230 G against a 280 G book. Ministry payment of the coupon is treated as stable.",
        future_growth_rate=money("0"),
        market_uncertainty=False,
        active=True,
        sort_order=6,
    ),
    CatalogAsset(
        asset_id="phoenix-feathers",
        name="Parcel of Fawkes Ancestral Feathers",
        category="Collectibles",
        description="A finite parcel of ancestral phoenix feathers held for licensed wandcraft supply.",
        book_value=money("160"),
        net_selling_price=money("140"),
        annual_income=money("8"),
        annual_maintenance=money("4"),
        operational_dependency=1,
        operational_impact=1,
        operational_importance="Minimal. Wandmaker supply is not part of deposit taking or vault transport.",
        consequences_of_selling="Licensing income of 8 G and preservation cost of 4 G both end. Net contribution sacrificed is 4 G a year. The bank has no breeding stock that can replace the parcel.",
        obligations=None,
        expected_direction="A 3% annual rise in licensing income is authored. That rate is below the 5% future-growth indicator threshold.",
        market_conditions="The sale price is 140 G against a 160 G book. Because the supply cannot be replaced, the resale market is marked uncertain.",
        future_growth_rate=money("0.03"),
        market_uncertainty=True,
        active=True,
        sort_order=7,
    ),
    CatalogAsset(
        asset_id="mine-cart-fleet",
        name="Subterranean Vault Mine Carts (x6)",
        category="Banking Equipment",
        description="Six rail carts that run between the lower vaults and the payment hall.",
        book_value=money("120"),
        net_selling_price=money("90"),
        annual_income=money("0"),
        annual_maintenance=money("24"),
        operational_dependency=5,
        operational_impact=5,
        operational_importance="Critical. These six carts are the only fleet that moves gold between the lower vaults and the payment hall.",
        consequences_of_selling="Vault transfers stop until a replacement fleet exists. No spare fleet is on the books, and replacement takes 11 months. Annual upkeep of 24 G also stops. The carts earn no rental income.",
        obligations="The Gringotts engineering guild service contract covers these carts through next winter and is not transferable.",
        expected_direction="The carts are not expected to start earning income. Upkeep stays about 24 G a year if they are kept.",
        market_conditions="A mining buyer will pay the authored 90 G against a 120 G book. Buyer demand is not marked uncertain. The operational loss is separate from that price.",
        future_growth_rate=money("0"),
        market_uncertainty=False,
        active=True,
        sort_order=8,
    ),
    CatalogAsset(
        asset_id="ledger-presses",
        name="Goblin Certified Ledger Press Battery",
        category="Banking Equipment",
        description="The presses that stamp certified Gringotts statements and vault seals.",
        book_value=money("540"),
        net_selling_price=money("410"),
        annual_income=money("22"),
        annual_maintenance=money("35"),
        operational_dependency=5,
        operational_impact=5,
        operational_importance="Critical. Certified statements and vault seals are produced only on this press battery.",
        consequences_of_selling="The bank cannot issue certified statements until a new battery is commissioned. No second battery is on the books. Fees of 22 G a year stop and Foundry maintenance of 35 G a year stops, so annual net contribution sacrificed is -13 G.",
        obligations="The Foundry maintenance covenant forbids transfer for 18 months. Selling now breaks that covenant.",
        expected_direction="Fee income is authored to grow by 1% a year. Maintenance stays larger than income, so the presses remain a net annual cost if they are kept.",
        market_conditions="The authored sale price is 410 G against a 540 G book. The price is not marked uncertain. The covenant breach and the certification outage are the material risks.",
        future_growth_rate=money("0.01"),
        market_uncertainty=False,
        active=True,
        sort_order=9,
    ),
    CatalogAsset(
        asset_id="knockturn-warehouse",
        name="Knockturn Warehouse Leasehold",
        category="Real Estate",
        description="A leasehold storehouse on Knockturn Alley with no current tenant.",
        book_value=money("190"),
        net_selling_price=money("150"),
        annual_income=money("6"),
        annual_maintenance=money("31"),
        operational_dependency=1,
        operational_impact=1,
        operational_importance="Minimal. No deposit, vault-rail, or certification process uses this warehouse.",
        consequences_of_selling="Stall income of 6 G stops and ward-tax plus rates of 31 G stop. Annual net contribution sacrificed is -25 G, so the sale removes a loss-making site. There is no tenant to relocate.",
        obligations="Ward-tax is prepaid only through the current quarter. No tenant is in occupation.",
        expected_direction="Income is expected to fall by 8% a year from the current 6 G. The site is not a growth asset.",
        market_conditions="Knockturn demand is marked uncertain. The authored sale price is 150 G against a 190 G book.",
        future_growth_rate=money("-0.08"),
        market_uncertainty=True,
        active=True,
        sort_order=10,
    ),
)


def validate_catalog(assets: tuple[CatalogAsset, ...] = CATALOG) -> None:
    if len(assets) != 10:
        raise RuntimeError("Asset liquidation requires exactly 10 authored assets.")
    keys = [asset.asset_id for asset in assets]
    if any(not key or key != key.strip() for key in keys) or len(set(keys)) != len(keys):
        raise RuntimeError("Asset liquidation keys must be unique and non-blank.")
    orders = [asset.sort_order for asset in assets]
    if sorted(orders) != list(range(1, 11)):
        raise RuntimeError("Asset sort order must be 1 through 10.")
    for asset in assets:
        if asset.book_value < 0 or asset.net_selling_price < 0:
            raise RuntimeError(f"{asset.asset_id} has a negative value.")
        if asset.annual_income < 0 or asset.annual_maintenance < 0:
            raise RuntimeError(f"{asset.asset_id} has a negative annual flow.")
        if not 0 <= asset.operational_dependency <= 5 or not 0 <= asset.operational_impact <= 5:
            raise RuntimeError(f"{asset.asset_id} breaks the 0-5 operational scale.")
        if asset.obligations is not None and not asset.obligations.strip():
            raise RuntimeError(f"{asset.asset_id} has an empty obligations string.")
        if not asset.name.strip() or not asset.description.strip():
            raise RuntimeError(f"{asset.asset_id} is missing public text.")
        if asset.asset_id == "ministry-bonds":
            coupon = quantize(asset.book_value * Decimal("0.04"))
            if asset.annual_income != coupon:
                raise RuntimeError("Ministry consol coupon must equal 4% of book value.")


validate_catalog()
