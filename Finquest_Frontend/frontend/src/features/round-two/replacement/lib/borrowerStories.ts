/**
 * Participant-facing background stories (from Section A of the Round 2 master
 * document), each tied to one of the six Round 1 organizations. Story text only:
 * figures match the published dossier, and no organizer answers are included.
 */
export interface BorrowerStory {
  organization: string;
  story: string;
}

export const BORROWER_STORIES: Record<string, BorrowerStory> = {
  elara: {
    organization: "Weasleys' Wizard Wheezes",
    story:
      "Elara Vance runs Silverleaf Enchanted Looms, the textile workshop of Weasleys' Wizard Wheezes, weaving the enchanted fabric for the shop's robes and trick cloaks. She asks for 110 G to buy enchanted silk, upgrade two looms and meet a new supply agreement. Her cash flow has been steady, but rising production costs and existing debt leave less room for a new repayment. She insists the full 110 G is needed.",
  },
  rowan: {
    organization: "Aethelgard Arcane Research",
    story:
      "Rowan Thorne runs Thorne Deep-Delve Mining, which extracts rare magical minerals for Aethelgard Arcane Research, a research facility whose name surfaced in the Round 1 investigation. He asks for 140 G to expand a dig site, repair equipment and fund the next mining cycle. Revenue is large but swings with delays, mineral prices and heavy maintenance. The Council must follow where the money actually goes, and whether that link is still active.",
  },
  mira: {
    organization: "Hagrid's Creature Sanctuary",
    story:
      "Mira Selwyn runs Selwyn Apothecary & Botanicals, which brews the remedies and botanical feed used at Hagrid's Creature Sanctuary and supplies several healing institutions. She asks for 95 G for seasonal botanical stock and more storage. Her records look stable and her credit history is strong. Some older papers mention a relative and a merchant linked to suspicious activity from Round 1; the Council must decide whether that is a real financial link or only a name on paper.",
  },
  cassian: {
    organization: "Hogwarts Defense Fund",
    story:
      "Cassian Vane runs Vane Astrolabe & Chrono-Glass, the instrument workshop of the Hogwarts Defense Fund, building astrolabes and chronometric devices that monitor the school's protective wards. He asks for 120 G for precision components and more workshop capacity. His credit history is strong and his assets are valuable, but most of his income comes from a few large clients, so one delayed contract can hit a month's cash flow hard.",
  },
  lyra: {
    organization: "St. Mungo's Ward Expansion",
    story:
      "Lyra Pendelton runs Pendelton Precision Horology, which builds the enchanted dosing clocks and timing mechanisms for St. Mungo's Ward Expansion. She asks for 85 G for specialist components, new machinery and an upcoming production order. Her credit score is excellent and her finances look comfortable. Her supplier records, however, mention an intermediary tied to an organization from Round 1; the Council must check whether money is really moving along that route today.",
  },
  dorian: {
    organization: "Borgin & Burkes Antiquities",
    story:
      "Dorian Blackwood runs Blackwood Alchemical Freight, the carrier that moves potions, alchemical ingredients and rare artefacts for Borgin & Burkes Antiquities. He asks for 100 G to keep operations running, pay suppliers and add transport capacity. His declared revenue looks strong at first glance, but operating costs and existing debt leave far less spare cash than it suggests, and some of his financial records do not reconcile.",
  },
};

export function getBorrowerStory(borrowerId: string): BorrowerStory | undefined {
  return BORROWER_STORIES[borrowerId.toLowerCase()];
}
