/**
 * Single source of truth for character dialogue and story text.
 * Edit character lines, instructions, and messages here without altering UI components.
 */

export interface CharacterDialogue {
  speaker: string;
  role: string;
  avatarEmblem: string; // SVG icon or symbol key
  text: string;
}

export interface TourStep {
  targetId: string;
  title: string;
  description: string;
  position: 'top' | 'bottom' | 'left' | 'right';
}

export const GRIPHOOK_ARRIVAL = {
  speaker: "Griphook",
  title: "Head Vault Keeper & Senior Goblin Auditor",
  greeting: "Welcome to Gringotts Sub-Level 7, Investigators.",
  dialogue: [
    "You were summoned because the Great Ledger of Gringotts—which has stood unblemished for seven centuries—is lying.",
    "On paper, every vault balances down to the last bronze Knut. Yet when our wardens inspect the subterranean chambers, gold is missing, transactions are registered twice, and loans are marked repaid without a single coin touching our coffers.",
    "Worst of all: the Ninth Bell will toll at midnight. By goblin treaty, when the Ninth Bell strikes, the current ledger becomes immutable law—carved into dragon-iron and irreversible by any magic.",
    "Your objective for Round 1: investigate our customer complaints, reconcile the conflicting transaction records, and expose the anomalous records before the bank's integrity collapses."
  ],
  actionLabel: "Enter Mission Control"
};

export const DASHBOARD_TOUR_STEPS: TourStep[] = [
  {
    targetId: "tour-health-metrics",
    title: "Ledger Health & Integrity",
    description: "Monitor real-time discrepancies, missing field counts, and duplicate transactions detected across our active ledgers.",
    position: "bottom"
  },
  {
    targetId: "tour-balance-gap",
    title: "Ledger vs. Transaction Gap",
    description: "The difference between what vault balances claim and what recorded transactions prove. Right now, there is an unexplained discrepancy of 1,280 Galleons.",
    position: "bottom"
  },
  {
    targetId: "tour-complaints",
    title: "Customer Complaint Dossiers",
    description: "Three urgent customer complaints have reached my desk from Harry Potter, Ron Weasley, and Rubeus Hagrid. Review their parchment letters carefully.",
    position: "right"
  },
  {
    targetId: "tour-ninth-bell",
    title: "The Ninth Bell Indicator",
    description: "The official deadline indicator. As the bell chimes advance, your window to submit verified corrections narrows.",
    position: "left"
  },
  {
    targetId: "tour-counterparties",
    title: "Unknown Counterparties (Locked)",
    description: "Our wardens flagged suspicious offshore entities such as Morsmordre Holdings. This analysis panel unlocks once your initial findings are confirmed.",
    position: "left"
  },
  {
    targetId: "tour-actions",
    title: "Archives & Investigation Console",
    description: "Navigate directly to the Dataset Archives to search raw transaction records or open the Investigation Workspace to format your findings.",
    position: "top"
  }
];

export const HERMIONE_INVESTIGATION_GUIDE = {
  speaker: "Hermione Granger",
  role: "Lead Research Advisor",
  title: "Evidence & Methodology Guide",
  generalAdvice: "Don't let the numbers overwhelm you! In banking data science, a corrupted ledger always leaves footprints. Cross-reference account IDs with transaction hashes and look for records where the math doesn't add up.",
  complaintTips: {
    harry: "Harry's vault balance shows 5,420 Galleons, but his personal records say he should have 6,240 Galleons. Notice that a transfer of 820 Galleons appears to be missing or misrouted. Check for unverified debits!",
    ron: "Ron reported being charged twice at Weasleys' Wizard Wheezes. Look for identical timestamps, duplicate reference IDs, or repeated transaction amounts that were executed without separate authorization.",
    hagrid: "Hagrid's transaction for magical creature feed has an empty amount field. In Gringotts' double-entry system, a null value can cause a reconciliation bypass, letting gold slip through unmonitored."
  }
};

export const CUSTOMER_COMPLAINTS = [
  {
    id: "complaint-harry",
    customer: "Harry Potter",
    vault: "Vault 687",
    date: "14 Oct 1993",
    subject: "Discrepancy in Vault Balance (820 Galleons Missing)",
    letterText: "Dear Griphook and the Gringotts Audit Division,\n\nI went to deposit my tournament prize money and checked my vault ledger. My records clearly show my balance should be 6,240 Galleons. However, your tally stones report only 5,420 Galleons.\n\nThere is an unrecorded debit or phantom transfer of exactly 820 Galleons that I never authorized. Please verify my recent transaction logs immediately.\n\nSincerely,\nHarry Potter",
    hint: "Reconciliation gap: Reported balance does not match sum of historical credits and debits."
  },
  {
    id: "complaint-ron",
    customer: "Ron Weasley",
    vault: "Vault 712",
    date: "16 Oct 1993",
    subject: "Duplicate Charge for Joke Shop Supplies (45 Galleons)",
    letterText: "To Whoever Is In Charge of the Books,\n\nI just checked my account parchment. I bought joke sweets and trick wands from George and Fred's wholesale account for 45 Galleons, but looking at my slip, the exact same charge was deducted twice within four seconds!\n\nI don't have 45 spare Galleons to throw into thin air. Can someone remove the second transaction and refund my vault?\n\nRon Weasley",
    hint: "Duplicate record: Check for identical amounts, timestamps, and merchant accounts within tight windows."
  },
  {
    id: "complaint-hagrid",
    customer: "Rubeus Hagrid",
    vault: "Vault 550",
    date: "17 Oct 1993",
    subject: "Blank Transaction Slip for Creature Feed",
    letterText: "Hullo Gringotts,\n\nI was down in Diagon Alley gettin' fresh ferret meat an' dragon tonic for Buckbeak. The teller stamped me receipt, but when I looked at it later by the fire, the whole 'Amount Paid' line was completely blank!\n\nMe vault balance didn't change at all, but the merchant says their ledger settled. Dumbledore said I oughta tell you right away so the books don't get tangled.\n\nRubeus Hagrid\nKeeper of Keys and Grounds at Hogwarts",
    hint: "Missing value: A transaction record with null or missing amount that still marked status as 'Settled'."
  }
];

export const DUMBLEDORE_RESULT_MESSAGE = {
  speaker: "Albus Dumbledore",
  title: "Headmaster & Supreme Mugwump",
  quote: "You have performed with remarkable discernment under the shadow of the Ninth Bell.",
  body: [
    "What appeared to be careless ledger keeper mistakes is in truth a far more deliberate design.",
    "The duplicate charges, the hollow transactions with missing amounts, and the balance shortfalls are not random flaws. They are channels carved into the bank's bedrock to siphon wealth undetected.",
    "Notice the entity that has emerged from the anomalous records: Morsmordre Holdings.",
    "Someone is quietly marshaling the wizarding world's gold for a darker purpose. You have secured the first crucial clue, but remain vigilant: the bank's true trial begins in Round 2."
  ]
};

export const MORSMORDRE_CLUE = {
  id: "clue-morsmordre-01",
  code: "CLUE-R1-094",
  title: "Morsmordre Holdings Dossier",
  type: "Verified Discovery",
  subtitle: "Clandestine Knockturn Syndicate Shell Entity",
  description: "Cross-referencing the anomalous transactions reveals that diverted funds and unrecorded balance leaks coalesce into accounts associated with 'Morsmordre Holdings'. Registered through anonymous proxy goblins in 1991, this shell entity maintains no physical vault but receives automated shadow transfers.",
  implication: "The ledger corruption was engineered to fund an underground political war chest before the Ninth Bell finalizes all balances."
};

export const SNAPE_SEALED_NOTE = {
  speaker: "Severus Snape",
  title: "Potions Master & Slytherin Head of House",
  status: "Sealed with Black Wax",
  noteText: "You congratulate yourselves on finding a few stray Galleons. How tragically short-sighted.\n\nThe Dark Lord does not seek to break into Gringotts with brute force; he intends to control where the gold flows through legitimate wizarding commerce. In Round 2, the borrowers will arrive with smooth tongues and urgent appeals.\n\nLook beyond the balance sheets. Not all who seek Gringotts' backing serve the light. I suggest you remember that when the loans are placed before you."
};

export const FUTURE_ROUNDS = [
  {
    roundNumber: 2,
    title: "Round 2 — The Silent Run: Faces Without Shadows",
    status: "Locked",
    teaser: "A silent liquidity run threatens Gringotts as rumors leak into Diagon Alley. Manage limited reserves, protect genuine customers, and uncover which high-profile loan applications are fronts for the Death Eater network."
  },
  {
    roundNumber: 3,
    title: "Round 3 — The Descent to Vault Zero: The Ninth Bell",
    status: "Locked",
    teaser: "The final confrontation before the Ninth Bell strikes. Synthesize your evidence, trace the transaction network through the subterranean rail labyrinth to Vault Zero, and make the ultimate intervention to save the wizarding economy."
  }
];
