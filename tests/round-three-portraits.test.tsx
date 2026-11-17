import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { BORROWERS } from "@/features/round-three/studio/constants";

describe("Round 3 borrower portraits", () => {
  it("every borrower has a portrait whose file name matches exactly (servers are case-sensitive)", () => {
    const files = new Set(readdirSync(path.resolve(__dirname, "../public/images/round3/portraits")));
    for (const borrower of BORROWERS) {
      expect(files.has(`${borrower.slug}.webp`), `${borrower.slug}.webp`).toBe(true);
    }
  });
});
