import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/components/cinema/RoundVisualStory", () => ({
  RoundVisualStory: ({ round, onComplete }: { round: number; onComplete: () => void }) => (
    <button type="button" onClick={onComplete}>Round {round} visuals</button>
  ),
}));

const { RoundEntryCinematic, roundCinematicSeenKey } = await import("@/features/rounds/round-entry-cinematic");

describe("round entry visuals", () => {
  beforeEach(() => window.localStorage.clear());

  it.each([2, 3] as const)("plays the Round %i visuals once, then opens the workspace", (round) => {
    const { unmount } = render(<RoundEntryCinematic round={round}><p>workspace</p></RoundEntryCinematic>);
    expect(screen.queryByText("workspace")).toBeNull();

    act(() => screen.getByRole("button", { name: `Round ${round} visuals` }).click());
    expect(screen.getByText("workspace")).toBeInTheDocument();
    expect(window.localStorage.getItem(roundCinematicSeenKey(round))).toBe("true");
    unmount();

    render(<RoundEntryCinematic round={round}><p>workspace</p></RoundEntryCinematic>);
    expect(screen.getByText("workspace")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: `Round ${round} visuals` })).toBeNull();
  });
});
