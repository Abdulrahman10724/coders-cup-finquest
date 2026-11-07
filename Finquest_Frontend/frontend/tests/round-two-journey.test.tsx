import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RoundTwoJourney } from "@/features/round-two/cinematic/round-two-journey";
import { JOURNEY_SCENES } from "@/features/round-two/cinematic/config/scenes";
import { initialJourneyState, journeyReducer } from "@/features/round-two/cinematic/state/journey-machine";

const competition = vi.hoisted(() => ({ state: "open" }));
vi.mock("@/features/competition/competition-provider", () => ({ useCompetition: () => ({ rounds: [{ id: "r2", sequence: 2, state: competition.state }] }) }));

describe("Round 2 cinematic journey state machine", () => {
  it("walks the complete configured route without passing the treasury", () => {
    let state = initialJourneyState;
    for (let index = 1; index < JOURNEY_SCENES.length; index += 1) state = journeyReducer(state, { type: "next" });
    expect(JOURNEY_SCENES[state.index].id).toBe("treasury-vault");
    expect(journeyReducer(state, { type: "next" })).toEqual(state);
  });

  it("ignores invalid restored scene identifiers", () => {
    expect(journeyReducer({ index: 3, furthest: 3 }, { type: "restore", sceneId: "not-a-scene" })).toEqual({ index: 3, furthest: 3 });
  });
});

describe("Round 2 cinematic journey", () => {
  beforeEach(() => { competition.state = "open"; window.sessionStorage.clear(); });

  it("implements the first Train A to Train B vertical slice", () => {
    render(<RoundTwoJourney/>);
    expect(screen.getByRole("heading", { name: "Board Train A · The Walnut Limited" })).toBeVisible();
    const next = screen.getByRole("button", { name: /^Continue/ });
    ["The investigation begins in motion", "The Borrower Archives", "The First Petition", "Board Train B · The Copper Line"].forEach((title) => {
      fireEvent.click(next);
      expect(screen.getByRole("heading", { name: title })).toBeVisible();
    });
    expect(window.sessionStorage.getItem("finquest:r2-cinematic:v1")).toBe("train-b");
  });

  it("restores a valid visual scene after a refresh without changing competition state", async () => {
    window.sessionStorage.setItem("finquest:r2-cinematic:v1", "station-1");
    render(<RoundTwoJourney/>);
    expect(await screen.findByRole("heading", { name: "The First Petition" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Workspace" })).toHaveAttribute("href", "/round-2");
  });

  it("blocks locked-round access and exposes no journey controls", () => {
    competition.state = "locked";
    render(<RoundTwoJourney/>);
    expect(screen.getByRole("heading", { name: "Round II remains sealed" })).toBeVisible();
    expect(screen.queryByRole("button", { name: /^Continue/ })).not.toBeInTheDocument();
  });
});
