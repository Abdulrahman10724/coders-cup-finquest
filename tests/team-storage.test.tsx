import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { STORAGE_OWNER_KEY, claimBrowserStorageForTeam } from "@/lib/team-storage";
import { VaultMission } from "@/features/dashboard/vault-mission";
import type { RoundSummary } from "@/types/api";

describe("browser state belongs to one team", () => {
  beforeEach(() => { window.localStorage.clear(); window.sessionStorage.clear(); });

  it("clears another team's progress but keeps login keys", () => {
    claimBrowserStorageForTeam("team-a");
    window.localStorage.setItem("finquest_r1_completed_badge", "true");
    window.localStorage.setItem("r3_auction_state", "{}");
    window.localStorage.setItem("finquest-remembered-team-id", "team-b");
    window.localStorage.setItem("sb-project-auth-token", "token");
    window.sessionStorage.setItem("finquest_r1_cinematic_seen", "true");

    expect(claimBrowserStorageForTeam("team-a")).toBe(false);
    expect(window.localStorage.getItem("finquest_r1_completed_badge")).toBe("true");

    expect(claimBrowserStorageForTeam("team-b")).toBe(true);
    expect(window.localStorage.getItem("finquest_r1_completed_badge")).toBeNull();
    expect(window.localStorage.getItem("r3_auction_state")).toBeNull();
    expect(window.sessionStorage.getItem("finquest_r1_cinematic_seen")).toBeNull();
    expect(window.localStorage.getItem("finquest-remembered-team-id")).toBe("team-b");
    expect(window.localStorage.getItem("sb-project-auth-token")).toBe("token");
    expect(window.localStorage.getItem(STORAGE_OWNER_KEY)).toBe("team-b");
  });

  it("trusts the server's current round over a stale Round 1 badge", () => {
    window.localStorage.setItem("finquest_r1_completed_badge", "true");
    const round1 = { id: "r1", sequence: 1, title: "The Cursed Ledger", state: "active", ends_at: "2000-01-01T00:00:00Z" } as unknown as RoundSummary;
    render(<VaultMission activeRound={round1} rounds={[round1]} currentAllowedRound={1} />);

    expect(screen.getByTestId("vault-medallion-1").closest("a")).not.toBeNull();
    expect(screen.queryByText("ROUND 1 COMPLETED")).toBeNull();
    expect(screen.getByText("ENTER ROUND 1")).toBeInTheDocument();
  });
});
