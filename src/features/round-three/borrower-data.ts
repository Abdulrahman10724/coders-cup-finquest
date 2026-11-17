export interface BorrowerProfile {
  id: string;
  key: string;
  name: string;
  estate: string;
  title: string;
  avatarInitials: string;
  avatarBg: string;
  avatarBorder: string;
  principal: number;
  currentRate: number;
  remainingMonths: number;
  financialIndicator: string;
  repaymentHistory: string;
  riskRating: string;
  collateralDetails: string;
  personality: string;
  signature: string;
  initialDialogue: string;
  step3DialogueA: string;
  step3DialogueB: string;
  step3DialogueC: string;
  maxAcceptableHaircutPct: number;
  maxAcceptableRate: number;
  acceptedDialogue: string;
  rejectedDialogue: string;
  counterDialogue: string;
  counterTerms: {
    upfront: number;
    rate: number;
    months: number;
  };
}

export const SIX_BORROWERS: BorrowerProfile[] = [
  {
    id: "BOR-001",
    key: "malfoy-estates",
    name: "Lucius Malfoy",
    estate: "Malfoy Manor Holdings",
    title: "Lord of Malfoy Manor",
    avatarInitials: "LM",
    avatarBg: "linear-gradient(135deg, #162a22, #0d1a14)",
    avatarBorder: "#34d399",
    principal: 450,
    currentRate: 6.5,
    remainingMonths: 24,
    financialIndicator: "Prime Aristocratic · High Net Worth",
    repaymentHistory: "Regular semi-annual bullion transfers of 45 G; zero default records.",
    riskRating: "AAA (Wiltshire Estate)",
    collateralDetails: "First-priority lien on Wiltshire ancestral grounds and silver vaults.",
    personality: "Confident & Aristocratic",
    signature: "L. Malfoy, Lord of Malfoy Manor",
    initialDialogue: "An early settlement? State what concession Gringotts is offering my estate.",
    step3DialogueA: "I can wire immediate bullion if the principal haircut is fair.",
    step3DialogueB: "A revised rate structure is sensible. Show me the specific numbers.",
    step3DialogueC: "Present the covenant. If reasonable, my procurator will sign.",
    maxAcceptableHaircutPct: 25,
    maxAcceptableRate: 9.5,
    acceptedDialogue: "Your terms are acceptable. The Malfoy gold transfer has been dispatched.",
    rejectedDialogue: "Unacceptable terms. Revise your demand if you expect any coin today.",
    counterDialogue: "Too aggressive upfront. I can offer 240 G if capped at 6.0%.",
    counterTerms: { upfront: 240, rate: 6.0, months: 18 },
  },
  {
    id: "BOR-002",
    key: "ollivander-wands",
    name: "Garrick Ollivander",
    estate: "Ollivanders Wandmakers Workshop",
    title: "Master Wandmaker",
    avatarInitials: "GO",
    avatarBg: "linear-gradient(135deg, #2b2216, #17120a)",
    avatarBorder: "#fbbf24",
    principal: 180,
    currentRate: 7.0,
    remainingMonths: 18,
    financialIndicator: "Prime Artisan · High Inventory",
    repaymentHistory: "Pristine monthly payments since 1938; seasonal peaks in August.",
    riskRating: "AA (Artisan Monopoly)",
    collateralDetails: "Warehouse stockpile of dragon heartstrings and rare wand-woods.",
    personality: "Hesitant but Willing Artisan",
    signature: "Garrick Ollivander, Master Wandmaker",
    initialDialogue: "An emergency in the vaults? How might my wand workshop assist?",
    step3DialogueA: "I can convert seasonal supplies to coin if the figure is manageable.",
    step3DialogueB: "Lower rates would protect my workshop apprentices. Present your terms.",
    step3DialogueC: "Lay out the figures and let us find a harmonious agreement.",
    maxAcceptableHaircutPct: 20,
    maxAcceptableRate: 9.0,
    acceptedDialogue: "A gentlemanly covenant. The wandmakers guild stands by Gringotts.",
    rejectedDialogue: "That would close my shop. I cannot drain working capital so heavily.",
    counterDialogue: "A bit tight for my supplies. Would Gringotts consider 110 G at 7.0%?",
    counterTerms: { upfront: 110, rate: 7.0, months: 12 },
  },
  {
    id: "BOR-003",
    key: "weasleys-wizard-wheezes",
    name: "Fred & George Weasley",
    estate: "Weasleys' Wizard Wheezes Ltd.",
    title: "Proprietors & Inventors",
    avatarInitials: "WW",
    avatarBg: "linear-gradient(135deg, #331d16, #1a0e0a)",
    avatarBorder: "#f97316",
    principal: 220,
    currentRate: 8.5,
    remainingMonths: 30,
    financialIndicator: "Rapid Expansion · Strong Cashflow",
    repaymentHistory: "Accelerated repayments funded by explosive Skiving Snackbox sales.",
    riskRating: "A (Commercial Retail)",
    collateralDetails: "Diagon Alley prime retail leasehold and proprietary patent covenants.",
    personality: "Impatient & Sharp Wit",
    signature: "Fred & George Weasley, Proprietors",
    initialDialogue: "Emergency bells ringing? What kind of deal are you pitching, bankers?",
    step3DialogueA: "We have cash from summer sales ready if exit penalties are waived.",
    step3DialogueB: "Sounds good to us. Keep rates fair and we will shake on it.",
    step3DialogueC: "Put it on parchment! Let us see what you have cooked up.",
    maxAcceptableHaircutPct: 18,
    maxAcceptableRate: 10.0,
    acceptedDialogue: "Deal sealed! Gold is heading directly to your main counter.",
    rejectedDialogue: "Too steep for an honest joke shop! We will pass on those terms.",
    counterDialogue: "How about 130 G in gold right now, with 9 months on the rest?",
    counterTerms: { upfront: 130, rate: 8.5, months: 9 },
  },
  {
    id: "BOR-004",
    key: "borgin-burkes",
    name: "Caractacus Burke",
    estate: "Borgin & Burkes Antiquities",
    title: "Senior Partner, Knockturn Alley",
    avatarInitials: "BB",
    avatarBg: "linear-gradient(135deg, #241624, #120b12)",
    avatarBorder: "#c084fc",
    principal: 320,
    currentRate: 9.5,
    remainingMonths: 15,
    financialIndicator: "High Risk · Ministry Inquest Active",
    repaymentHistory: "Erratic settlement schedule tied to private auctions; freeze orders.",
    riskRating: "CCC (Restricted Collateral)",
    collateralDetails: "Cursed antique consignments and dark artifact collection.",
    personality: "Cautious & Shady Dealer",
    signature: "C. Burke, Borgin & Burkes",
    initialDialogue: "Calling in debts already? What discount are you prepared to write off?",
    step3DialogueA: "I have sovereign coin, provided you take a substantial haircut.",
    step3DialogueB: "Lower the interest burden and we might strike a quick pact.",
    step3DialogueC: "Show me the covenant and let us test the Council's resolve.",
    maxAcceptableHaircutPct: 35,
    maxAcceptableRate: 12.0,
    acceptedDialogue: "Agreed. Knockturn gold is on its way to your emergency reserves.",
    rejectedDialogue: "You take me for a fool? Revise or receive nothing today.",
    counterDialogue: "Too greedy. I can do 170 G immediately if you write off 25%.",
    counterTerms: { upfront: 170, rate: 9.0, months: 12 },
  },
  {
    id: "BOR-005",
    key: "madam-rosmerta",
    name: "Madam Rosmerta",
    estate: "The Three Broomsticks, Hogsmeade",
    title: "Proprietress",
    avatarInitials: "MR",
    avatarBg: "linear-gradient(135deg, #261f18, #14100c)",
    avatarBorder: "#e2b774",
    principal: 140,
    currentRate: 6.0,
    remainingMonths: 20,
    financialIndicator: "Stable Hospitality · Consistent",
    repaymentHistory: "Reliable weekly deposits via Hogsmeade postal owl; zero arrears.",
    riskRating: "AA (Hospitality Franchise)",
    collateralDetails: "Three Broomsticks commercial freehold and oak-matured mead cellars.",
    personality: "Warm & Cooperative Tavern Keeper",
    signature: "Madam Rosmerta, Three Broomsticks",
    initialDialogue: "A settlement today? What terms are you proposing for the tavern?",
    step3DialogueA: "I can release cellar reserves today if the terms are fair.",
    step3DialogueB: "A gentle interest rate would ease winter trade. Let's see it.",
    step3DialogueC: "Let's review the numbers together, dear.",
    maxAcceptableHaircutPct: 15,
    maxAcceptableRate: 8.0,
    acceptedDialogue: "Wonderfully fair! I have authorized the vault draft immediately.",
    rejectedDialogue: "I couldn't manage that without putting staff out of pocket.",
    counterDialogue: "Could we agree to 75 G upfront at 6.5% over 14 months?",
    counterTerms: { upfront: 75, rate: 6.5, months: 14 },
  },
  {
    id: "BOR-006",
    key: "amos-diggory",
    name: "Amos Diggory",
    estate: "Diggory Homestead & Forest Holdings",
    title: "Senior Ministry Official",
    avatarInitials: "AD",
    avatarBg: "linear-gradient(135deg, #1c261e, #0e140f)",
    avatarBorder: "#86efac",
    principal: 260,
    currentRate: 5.5,
    remainingMonths: 36,
    financialIndicator: "Senior Ministry Pension · Landed",
    repaymentHistory: "Monthly payroll deduction from Ministry Department of Finance.",
    riskRating: "A+ (Ministry Guaranteed)",
    collateralDetails: "Ottery St Catchpole agricultural estate and certified pension covenant.",
    personality: "Stressed Ministry Official",
    signature: "Amos Diggory, Dept. of Magical Creatures",
    initialDialogue: "An early settlement? What arrangement does the Council require?",
    step3DialogueA: "I can draw from my Ministry pension reserve for immediate transfer.",
    step3DialogueB: "A balanced rate serves both parties honorably. I am listening.",
    step3DialogueC: "Present the covenant and let us assist with this crisis.",
    maxAcceptableHaircutPct: 20,
    maxAcceptableRate: 7.5,
    acceptedDialogue: "An honorable agreement. Disbursing funds to Gringotts right away.",
    rejectedDialogue: "This places an intolerable burden on my family. Revise your terms.",
    counterDialogue: "A bit heavy. I can disburse 140 G if structured at 5.5%.",
    counterTerms: { upfront: 140, rate: 5.5, months: 24 },
  },
];
