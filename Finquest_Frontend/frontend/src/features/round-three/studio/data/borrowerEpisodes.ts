import {
  BORROWERS,
  DEFAULT_BORROWER_QUESTIONS,
  DEFAULT_BORROWER_RESPONSES,
} from '../constants';

export type Mood = 'neutral' | 'pleased' | 'tense';

export type Choice = {
  id: string;
  text: string;
  next: string;
  mood?: Mood;
};

export type Beat = {
  id: string;
  speaker: 'borrower' | 'narrator';
  text: string;
  mood: Mood;
  choices?: Choice[];
  ending?: string;
};

export type Ending = {
  id: string;
  type: 'good' | 'middle' | 'bad';
  immediateCash: number;
  futureCommitted: number;
  closing: string;
  contract: string;
};

export type Question = {
  id: string;
  text: string;
  answer: string;
};

export type Episode = {
  slug: string;
  startBeat: string;
  beats: Record<string, Beat>;
  endings: Record<string, Ending>;
  questions: Question[];
};

const ELARA_VANCE_EPISODE: Episode = {
  slug: 'elara-vance',
  startBeat: 'b1',
  beats: {
    b1: {
      id: 'b1',
      speaker: 'borrower',
      mood: 'neutral',
      text: 'Thank you for receiving me in person, Envoy. For nineteen years Vance Atelier & Archive has never missed a clearing with Gringotts—yet with the continental Ministry freeze, our liquid coin is stretched thin this week.',
      choices: [
        {
          id: 'c1_empathetic',
          text: DEFAULT_BORROWER_RESPONSES[0],
          next: 'b2a',
          mood: 'pleased',
        },
        {
          id: 'c1_info',
          text: DEFAULT_BORROWER_RESPONSES[1],
          next: 'b2b',
          mood: 'neutral',
        },
        {
          id: 'c1_demanding',
          text: DEFAULT_BORROWER_RESPONSES[2],
          next: 'b2c',
          mood: 'tense',
        },
      ],
    },
    b2a: {
      id: 'b2a',
      speaker: 'borrower',
      mood: 'pleased',
      text: 'Your discretion is a rare relief. Truly, our largest restoration commission for the International Confederation is already certified—thirty-two thousand Galleons will clear within three weeks, and we hold eighteen thousand in rare dragon-blood and silver-gall inks in our lower vault today.',
      choices: [
        {
          id: 'c2a_realistic',
          text: 'Let us structure a realistic arrangement: pledge the vault reserves and current specie now, and commit the Confederation tranche as it clears.',
          next: 'b3a',
          mood: 'pleased',
        },
        {
          id: 'c2a_lumpsum',
          text: 'Gringotts cannot wait on continental drafts. Liquidate what you must and hand over a single lump sum today.',
          next: 'b3mid',
          mood: 'tense',
        },
      ],
    },
    b2b: {
      id: 'b2b',
      speaker: 'borrower',
      mood: 'neutral',
      text: 'Of course. We have modest working coin on hand for our archivists and guild rent, some specialty restoration stock in the cellar, and several continental receivables that should arrive before long.',
      choices: [
        {
          id: 'c2b_exact',
          text: 'Give me the exact figures—what sits in your vault today, and what is guaranteed in the next clearing?',
          next: 'b3a',
          mood: 'pleased',
        },
        {
          id: 'c2b_vague',
          text: 'Very well. Remit whatever working coin you can spare today and we will revisit the remainder.',
          next: 'b3mid',
          mood: 'neutral',
        },
      ],
    },
    b2c: {
      id: 'b2c',
      speaker: 'borrower',
      mood: 'tense',
      text: 'Leave the balance open? Vance Atelier has underwritten Ministry charters since before you took your desk. If you seize our working capital by force today, three active restoration contracts will default before sundown.',
      choices: [
        {
          id: 'c2c_soften',
          text: 'No one doubts the Atelier’s standing, Archivist Vance. Help me present a credible partial remittance to the Directorate today.',
          next: 'b3mid',
          mood: 'neutral',
        },
        {
          id: 'c2c_press',
          text: 'Reputation does not fill an empty reserve vault. Sign over whatever cash is in your counting room immediately.',
          next: 'b3bad',
          mood: 'tense',
        },
      ],
    },
    b3a: {
      id: 'b3a',
      speaker: 'borrower',
      mood: 'pleased',
      text: 'If Gringotts releases our ink collateral for immediate house clearing alongside our liquid reserve, I can place forty thousand Galleons on your desk today and bind twenty-two thousand more from the Confederation draft.',
      choices: [
        {
          id: 'c3a_seal_good',
          text: 'Forty thousand in immediate specie and twenty-two thousand by covenant. Draw the settlement parchment.',
          next: 'b3good',
          mood: 'pleased',
        },
        {
          id: 'c3a_cautious_mid',
          text: 'Keep your ink stock untouched; remit twenty thousand now and twenty thousand upon clearing.',
          next: 'b3mid',
          mood: 'neutral',
        },
      ],
    },
    b3good: {
      id: 'b3good',
      speaker: 'borrower',
      mood: 'pleased',
      text: 'You have protected both the Bank’s vaults and nineteen years of scholarship. The forty thousand Galleons in specie and certified ink bullion are yours immediately, with twenty-two thousand bound by countersigned draft.',
      ending: 'good',
    },
    b3mid: {
      id: 'b3mid',
      speaker: 'borrower',
      mood: 'neutral',
      text: 'It will force us to delay two smaller parish commissions, but the Atelier will survive. I will authorize twenty thousand Galleons from our reserve today and commit another twenty thousand from next month’s clearing.',
      ending: 'middle',
    },
    b3bad: {
      id: 'b3bad',
      speaker: 'borrower',
      mood: 'tense',
      text: 'Then take the eighteen thousand Galleons sitting in our strongbox and consider our nineteen-year relationship concluded. Without working capital, our remaining commissions are forfeit—there will be nothing further to collect.',
      ending: 'bad',
    },
  },
  endings: {
    good: {
      id: 'good',
      type: 'good',
      immediateCash: 40000,
      futureCommitted: 22000,
      closing:
        'Elara Vance countersigns the covenant with a steady hand, transferring immediate bullion and pledging the certified Confederation clearing.',
      contract:
        'By mutual covenant between Gringotts Emergency Treasury and Vance Atelier & Archive, the debtor remits 40,000 G in immediate Turn 0 specie and binds 22,000 G upon continental clearing.',
    },
    middle: {
      id: 'middle',
      type: 'middle',
      immediateCash: 20000,
      futureCommitted: 20000,
      closing:
        'Elara Vance signs the compromise schedule with measured formality, preserving her core studio while delivering partial liquidity.',
      contract:
        'Under interim settlement terms, Vance Atelier & Archive remits 20,000 G in immediate specie and commits 20,000 G in scheduled future instalments.',
    },
    bad: {
      id: 'bad',
      type: 'bad',
      immediateCash: 18000,
      futureCommitted: 0,
      closing:
        'With jaws set, Elara Vance surrenders the strongbox key and departs in cold silence, halting all pending studio contracts.',
      contract:
        'Pursuant to immediate distress recall, Gringotts seizes 18,000 G in strongbox cash. Remaining credit facility written off following studio work stoppage.',
    },
  },
  questions: [
    {
      id: 'q1',
      text: DEFAULT_BORROWER_QUESTIONS[0],
      answer:
        'Yes—our primary restoration commission for the International Confederation has already passed inspection. Thirty-two thousand Galleons are scheduled to clear within three weeks.',
    },
    {
      id: 'q2',
      text: DEFAULT_BORROWER_QUESTIONS[1],
      answer:
        'Our quarterly Diagon Alley archive lease and anti-theft warding premium of १४,०००—fourteen thousand Galleons—fall due at the end of this month, alongside wages for our master binders.',
    },
    {
      id: 'q3',
      text: DEFAULT_BORROWER_QUESTIONS[2],
      answer:
        'The delay is purely procedural: following the Autumn Clearing, continental Ministry archival disbursements were temporarily frozen pending rune-audit verification.',
    },
    {
      id: 'q4',
      text: DEFAULT_BORROWER_QUESTIONS[3],
      answer:
        'Beyond our catalogued manuscripts, we hold a sealed reserve of antique silver-gall and dragon-blood illumination inks appraised at roughly eighteen thousand Galleons that can be cleared immediately through the Bank’s bullion desk.',
    },
    {
      id: 'q5',
      text: DEFAULT_BORROWER_QUESTIONS[4],
      answer:
        'If we combine our liquid coin with the illumination ink reserve, we can remit forty thousand Galleons immediately and settle another twenty-two thousand as soon as the Confederation draft arrives.',
    },
  ],
};

function roundRecoveryCash(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (value >= 1000) return Math.round(value / 1000) * 1000;
  if (value >= 10) return Math.round(value);
  return Math.round(value * 100) / 100;
}

export function createPlaceholderEpisode(
  slug: string,
  name: string,
  company: string,
  tone: string,
  outstandingGalleons: number
): Episode {
  const goodImmediate = roundRecoveryCash(outstandingGalleons * 0.5);
  const goodFuture = roundRecoveryCash(outstandingGalleons * 0.28);
  const midImmediate = roundRecoveryCash(outstandingGalleons * 0.25);
  const midFuture = roundRecoveryCash(outstandingGalleons * 0.25);
  const badImmediate = roundRecoveryCash(outstandingGalleons * 0.22);

  return {
    slug,
    startBeat: 'b1',
    beats: {
      b1: {
        id: 'b1',
        speaker: 'borrower',
        mood: 'neutral',
        text: `[PLACEHOLDER DIALOGUE — ${name} (${company}) · Tone: ${tone}] You have my letter regarding the ${outstandingGalleons.toLocaleString()} G facility. How does Gringotts intend to proceed?`,
        choices: [
          {
            id: 'c1_empathetic',
            text: DEFAULT_BORROWER_RESPONSES[0],
            next: 'b2a',
            mood: 'pleased',
          },
          {
            id: 'c1_info',
            text: DEFAULT_BORROWER_RESPONSES[1],
            next: 'b2b',
            mood: 'neutral',
          },
          {
            id: 'c1_demanding',
            text: DEFAULT_BORROWER_RESPONSES[2],
            next: 'b2c',
            mood: 'tense',
          },
        ],
      },
      b2a: {
        id: 'b2a',
        speaker: 'borrower',
        mood: 'pleased',
        text: `[PLACEHOLDER DIALOGUE — Tone: ${tone} · Pleased reaction] Since you are willing to work constructively with ${company}, I can disclose our incoming trade clearing and unencumbered reserve stock.`,
        choices: [
          {
            id: 'c2a_realistic',
            text: 'Structure a realistic arrangement combining immediate specie with committed clearing.',
            next: 'b3a',
            mood: 'pleased',
          },
          {
            id: 'c2a_lumpsum',
            text: 'Demand a single lump-sum remittance before leaving the chamber.',
            next: 'b3mid',
            mood: 'tense',
          },
        ],
      },
      b2b: {
        id: 'b2b',
        speaker: 'borrower',
        mood: 'neutral',
        text: `[PLACEHOLDER DIALOGUE — Tone: ${tone} · Neutral reaction] ${company} holds partial liquid coin on hand and expects further commercial settlements over the coming weeks, though exact dates remain fluid.`,
        choices: [
          {
            id: 'c2b_exact',
            text: 'Ask for exact figures on both immediate vault specie and contracted receivables.',
            next: 'b3a',
            mood: 'pleased',
          },
          {
            id: 'c2b_vague',
            text: 'Accept the general estimate and lock in a standard split schedule.',
            next: 'b3mid',
            mood: 'neutral',
          },
        ],
      },
      b2c: {
        id: 'b2c',
        speaker: 'borrower',
        mood: 'tense',
        text: `[PLACEHOLDER DIALOGUE — Tone: ${tone} · Tense reaction] An ultimatum threatens the operational survival of ${company}. Forcing immediate liquidation will destroy our pending contracts.`,
        choices: [
          {
            id: 'c2c_soften',
            text: 'Measure your tone and propose a practical interim remittance.',
            next: 'b3mid',
            mood: 'neutral',
          },
          {
            id: 'c2c_press',
            text: 'Continue pressing for immediate seizure of available cash.',
            next: 'b3bad',
            mood: 'tense',
          },
        ],
      },
      b3a: {
        id: 'b3a',
        speaker: 'borrower',
        mood: 'pleased',
        text: `[PLACEHOLDER DIALOGUE — Tone: ${tone} · Concrete proposal] We can transfer ${goodImmediate.toLocaleString()} G immediately and bind ${goodFuture.toLocaleString()} G upon contract settlement.`,
        choices: [
          {
            id: 'c3a_seal_good',
            text: `Accept the ${goodImmediate.toLocaleString()} G immediate remittance and ${goodFuture.toLocaleString()} G covenant.`,
            next: 'b3good',
            mood: 'pleased',
          },
          {
            id: 'c3a_cautious_mid',
            text: `Settle for a conservative ${midImmediate.toLocaleString()} G now and ${midFuture.toLocaleString()} G later.`,
            next: 'b3mid',
            mood: 'neutral',
          },
        ],
      },
      b3good: {
        id: 'b3good',
        speaker: 'borrower',
        mood: 'pleased',
        text: `[PLACEHOLDER DIALOGUE — Tone: ${tone} · Good Ending] Agreed. ${company} will remit ${goodImmediate.toLocaleString()} G immediately and honor ${goodFuture.toLocaleString()} G in scheduled instalments.`,
        ending: 'good',
      },
      b3mid: {
        id: 'b3mid',
        speaker: 'borrower',
        mood: 'neutral',
        text: `[PLACEHOLDER DIALOGUE — Tone: ${tone} · Middle Ending] We have a workable compromise: ${midImmediate.toLocaleString()} G today and ${midFuture.toLocaleString()} G committed for future clearing.`,
        ending: 'middle',
      },
      b3bad: {
        id: 'b3bad',
        speaker: 'borrower',
        mood: 'tense',
        text: `[PLACEHOLDER DIALOGUE — Tone: ${tone} · Bad Ending] Take the ${badImmediate.toLocaleString()} G on hand. Under these terms, ${company} cannot commit a single Galleon more.`,
        ending: 'bad',
      },
    },
    endings: {
      good: {
        id: 'good',
        type: 'good',
        immediateCash: goodImmediate,
        futureCommitted: goodFuture,
        closing: `[PLACEHOLDER CLOSING — ${name} (${tone}) signs the cooperative recovery covenant.]`,
        contract: `By covenant between Gringotts Emergency Treasury and ${company}, the debtor remits ${goodImmediate.toLocaleString()} G in immediate specie and commits ${goodFuture.toLocaleString()} G in verified instalments.`,
      },
      middle: {
        id: 'middle',
        type: 'middle',
        immediateCash: midImmediate,
        futureCommitted: midFuture,
        closing: `[PLACEHOLDER CLOSING — ${name} (${tone}) executes the standard interim settlement.]`,
        contract: `Under interim settlement terms, ${company} remits ${midImmediate.toLocaleString()} G in immediate specie and commits ${midFuture.toLocaleString()} G in future instalments.`,
      },
      bad: {
        id: 'bad',
        type: 'bad',
        immediateCash: badImmediate,
        futureCommitted: 0,
        closing: `[PLACEHOLDER CLOSING — ${name} (${tone}) surrenders only immediate strongbox cash under protest.]`,
        contract: `Pursuant to distress recall, Gringotts collects ${badImmediate.toLocaleString()} G in immediate cash from ${company}. Remaining balance unrecovered.`,
      },
    },
    questions: DEFAULT_BORROWER_QUESTIONS.map((qText, idx) => ({
      id: `q${idx + 1}`,
      text: qText,
      answer: `[PLACEHOLDER ANSWER ${idx + 1} — ${name} (${tone}): In-character hint regarding incoming revenue, obligations, or collateral for ${company}.]`,
    })),
  };
}

export const BORROWER_EPISODES: Record<string, Episode> = (() => {
  const map: Record<string, Episode> = {
    'elara-vance': ELARA_VANCE_EPISODE,
  };

  for (const borrower of BORROWERS) {
    if (borrower.slug === 'elara-vance') continue;
    const numericAmount = Number(borrower.amount.replace(/[^0-9]/g, '')) || 64000;
    map[borrower.slug] = createPlaceholderEpisode(
      borrower.slug,
      borrower.name,
      borrower.company,
      borrower.tone,
      numericAmount
    );
  }

  return map;
})();
