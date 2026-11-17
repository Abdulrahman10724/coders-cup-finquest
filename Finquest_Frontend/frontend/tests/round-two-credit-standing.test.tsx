import { describe, expect, it } from "vitest";
import scenarioContent from "../../../competition-content/round-2/scenarios/credit-council-v2.json";
import type { BorrowerScenario } from "@/features/round-two/replacement/data/contracts";
import { fieldsWithCreditStanding } from "@/features/round-two/replacement/lib/creditStanding";

const borrowers = (scenarioContent as unknown as { public: { borrowers: Array<{ context: BorrowerScenario }> } })
  .public.borrowers.map((item) => item.context);

describe("Credit score on every Financial Statement", () => {
  it("shows each borrower's published credit score exactly once, in a visible line", () => {
    const expected: Record<string, number> = { elara: 725, rowan: 680, mira: 740, cassian: 760, lyra: 790, dorian: 585 };
    for (const borrower of borrowers) {
      const statement = borrower.documents.find((doc) => doc.tab === "Financial Statement")!;
      const fields = fieldsWithCreditStanding(statement, borrower);
      const visible = fields.filter((field) => /credit score/i.test(field.value));
      expect(visible, borrower.id).toHaveLength(1);
      expect(visible[0].value).toContain(String(expected[borrower.id]));
      expect(borrower.declaredPetition.creditScore).toBe(expected[borrower.id]);
    }
  });

  it("leaves every other document untouched", () => {
    for (const borrower of borrowers) {
      for (const doc of borrower.documents.filter((item) => item.tab !== "Financial Statement")) {
        expect(fieldsWithCreditStanding(doc, borrower)).toBe(doc.fields);
      }
    }
  });
});
