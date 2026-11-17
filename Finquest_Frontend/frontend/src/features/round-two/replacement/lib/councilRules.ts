/**
 * Participant-facing Round 2 rules. Deliberately contains no private
 * organizer data: no benchmark amounts and no prohibited-borrower answers.
 */

/** Drop the PDF at public/downloads/finquest-round2-formula-sheet.pdf (served from this path). */
export const FORMULA_SHEET_PATH = "/downloads/finquest-round2-formula-sheet.pdf";
export const FORMULA_SHEET_FILENAME = "FinQuest-Round2-Formula-Sheet.pdf";

export interface CouncilRuleGroup {
  title: string;
  rules: string[];
}

export const COUNCIL_RULE_GROUPS: CouncilRuleGroup[] = [
  {
    title: "Your tools at a glance",
    rules: [
      "Council Table — all six borrowers in one place; open a borrower's folder to start.",
      "Dossier — the borrower's documents: Loan Petition (what they ask for), Financial Statement (income, expenses, debts, credit score), Bank Statement and Monthly Records (how money really moves), Collateral Register (what backs the loan), Supplier Contract and Historical Transaction Extract (who they deal with).",
      "Examination Lens — switch it on to inspect a line closely; click a line to pin it as evidence.",
      "Compare Two Documents — view two documents side by side to spot figures that do not match.",
      "Evidence Tray — everything you pinned for the borrower; cite these pieces in the Decision Slip.",
      "Marauder's Map — traces where a borrower's money really flows, between people and companies.",
      "Decision Slip — amount, interest rate, duration, compliance stamp and your justification. Use 'Recheck later' to flag a field, then seal it with the wax seal.",
      "Formula Sheet — the underwriting formulas as a PDF, from the top bar.",
    ],
  },
  {
    title: "Points system (out of 100)",
    rules: [
      "Benchmark accuracy — 40 points: each borrower is worth 6.67 points; the closer your loan amount is to the Council's recommended amount, the more you earn. Every Galleon away costs points.",
      "Expected net profit — 40 points: your whole portfolio's expected interest, minus expected credit losses and costs. Risky or oversized loans can make this negative.",
      "Compliance classification — 20 points: 3.33 points for each borrower you classify correctly (Eligible or Restricted).",
      "Final score is kept between 0 and 100.",
    ],
  },
  {
    title: "Penalties",
    rules: [
      "−10 points for every policy-restricted borrower you fund (any amount above 0 G), whatever classification you gave them.",
      "A loan that should not have been made does not come back: in Round 3, a funded borrower on a restricted route, or one who cannot afford any loan, defaults and repays 0 G.",
      "Rejecting a loan does not decide compliance: classify every borrower yourself (Eligible or Restricted), including rejected ones.",
    ],
  },
  {
    title: "Allocation rules",
    rules: [
      "Total lending across all six borrowers cannot exceed 400 G.",
      "A loan cannot exceed the amount the borrower requested.",
      "Approved loans need an annual rate of 5–20% (whole numbers) and a duration of 3, 6 or 9 months.",
      "To reject a loan, first clear its allocated amount; a rejected loan is always 0 G.",
      "A payment burden above 40% of free cash flow is allowed, but it raises the borrower's default risk and lowers expected profit.",
    ],
  },
  {
    title: "Sealing",
    rules: [
      "Every Decision Slip needs a written justification (at least 20 characters) explaining, with evidence, why you chose that amount or rejected the loan.",
      "Seal every borrower's Decision Slip, then seal the Treasury portfolio. Sealing is final.",
      "Only borrowers you fund move on to Round 3.",
    ],
  },
];

/**
 * Downloads the formula sheet if it has been published; otherwise reports that
 * it is not available yet (never downloads an error page as a "PDF").
 */
export async function downloadFormulaSheet(): Promise<"downloaded" | "unavailable"> {
  try {
    const response = await fetch(FORMULA_SHEET_PATH, { method: "HEAD", cache: "no-store" });
    const type = response.headers.get("content-type") ?? "";
    if (!response.ok || !type.includes("pdf")) return "unavailable";
  } catch {
    return "unavailable";
  }
  const link = document.createElement("a");
  link.href = FORMULA_SHEET_PATH;
  link.download = FORMULA_SHEET_FILENAME;
  document.body.appendChild(link);
  link.click();
  link.remove();
  return "downloaded";
}
