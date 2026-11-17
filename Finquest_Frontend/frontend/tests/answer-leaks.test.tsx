import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AUCTION_LOTS } from "@/features/round-three/studio/data/auctionLots";

const publicDir = path.resolve(__dirname, "../public");

function listFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? listFiles(full) : [full];
  });
}

describe("answer leaks in the browser bundle and public files", () => {
  it("ships no sealed Round 3 asset hints", () => {
    for (const lot of AUCTION_LOTS) {
      expect(lot).not.toHaveProperty("confidentialHint");
      expect(lot).not.toHaveProperty("strategicTwist");
    }
    const source = readFileSync(path.resolve(__dirname, "../src/features/round-three/studio/data/auctionLots.ts"), "utf8");
    expect(source).not.toMatch(/structural safety concerns|has not renewed its contract/);
  });

  it("serves no organizer borrower truth from public", () => {
    expect(existsSync(path.join(publicDir, "assets/round-1/round2_borrowers.csv"))).toBe(false);
    for (const file of listFiles(publicDir).filter((name) => /\.(csv|json|txt)$/i.test(name))) {
      expect(readFileSync(file, "utf8"), file).not.toMatch(/Corrupt Borrower|Voldemort Front/i);
    }
  });

  it("does not name the Question 5 answer in the Round 1 questions", () => {
    const audit = readFileSync(path.resolve(__dirname, "../src/features/round-one/round-one-audit.tsx"), "utf8");
    expect(audit).not.toMatch(/morsmordre/i);
  });
});
