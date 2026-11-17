import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { VaultMission } from "@/features/dashboard/vault-mission";
import type { RoundSummary } from "@/types/api";

const round = (sequence: number): RoundSummary =>
  ({ id: `r${sequence}`, sequence, title: `Round ${sequence}`, state: "active", ends_at: null } as unknown as RoundSummary);
const rounds = [round(1), round(2), round(3)];

function vaultLink(sequence: number) {
  return screen.getByTestId(`vault-medallion-${sequence}`).closest("a");
}

describe("vault progression on the dashboard", () => {
  beforeEach(() => window.localStorage.clear());

  it.each([1, 2, 3])("only the current round %i can be entered; every other vault is chained", (current) => {
    render(<VaultMission activeRound={round(current)} rounds={rounds} currentAllowedRound={current} />);

    for (const sequence of [1, 2, 3]) {
      const medallion = screen.getByTestId(`vault-medallion-${sequence}`);
      if (sequence === current) {
        expect(vaultLink(sequence)).not.toBeNull();
        expect(medallion.className).toContain("unlocked");
      } else {
        expect(vaultLink(sequence)).toBeNull();
        expect(medallion.className).toContain("chained-lock");
        expect(medallion.querySelector("img")?.getAttribute("src") ?? "").toContain("vault-medallion-03-ultra");
      }
    }
    for (const sequence of [1, 2, 3].filter((value) => value < current)) {
      expect(screen.getByTestId(`vault-medallion-${sequence}`).parentElement?.textContent).toContain("Completed · Sealed");
    }
  });
});
