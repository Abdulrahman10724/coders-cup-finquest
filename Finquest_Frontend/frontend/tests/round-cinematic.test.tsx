import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RoundVisualStory } from "@/components/cinema/RoundVisualStory";
import { RoundCinematic } from "@/features/rounds/round-cinematic";

const mocks = vi.hoisted(() => ({
  stop: vi.fn(), setScene: vi.fn(), setVolume: vi.fn(), verifyRound: vi.fn(), replace: vi.fn(), refresh: vi.fn(),
  rounds: [] as Array<{ id: string; sequence: number; state: string }>,
}));

vi.mock("next/image", () => ({ default: ({ alt }: { alt: string }) => <span role="img" aria-label={alt} /> }));
vi.mock("motion/react", () => ({ useReducedMotion: () => false }));
vi.mock("@/lib/score", () => ({ startScore: () => mocks }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: mocks.replace, refresh: mocks.refresh }) }));
vi.mock("@/features/competition/competition-provider", () => ({ useCompetition: () => ({ rounds: mocks.rounds }) }));
vi.mock("@/lib/api/client", () => ({ competitionApi: { round: mocks.verifyRound } }));

const ROUND_ONE_DURATIONS = [10, 12, 10, 12, 14, 10, 9, 9];

describe("eight-scene round cinematic", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
  });
  afterEach(() => vi.useRealTimers());

  it("advances exactly one scene for each natural deadline and exits after scene eight", () => {
    const complete = vi.fn();
    render(<RoundVisualStory round={1} onComplete={complete} />);
    expect(screen.getByText(/Scene 1 of 8/)).toBeVisible();

    ROUND_ONE_DURATIONS.forEach((seconds, index) => {
      act(() => vi.advanceTimersByTime(seconds * 1000));
      if (index < 7) expect(screen.getByText(new RegExp(`Scene ${index + 2} of 8`))).toBeVisible();
    });
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it("guards rapid manual navigation and cancels the prior scene deadline", () => {
    render(<RoundVisualStory round={1} onComplete={vi.fn()} />);
    const next = screen.getByRole("button", { name: "Next Scene" });
    fireEvent.click(next);
    fireEvent.click(next);
    expect(screen.getByText(/Scene 2 of 8/)).toBeVisible();

    act(() => vi.advanceTimersByTime(180));
    fireEvent.click(screen.getByRole("button", { name: "Next Scene" }));
    expect(screen.getByText(/Scene 3 of 8/)).toBeVisible();
    act(() => vi.advanceTimersByTime(9_820));
    expect(screen.getByText(/Scene 3 of 8/)).toBeVisible();
  });

  it("supports back, replay, and skip without skipping scenes", () => {
    const complete = vi.fn();
    render(<RoundVisualStory round={2} onComplete={complete} />);
    fireEvent.click(screen.getByRole("button", { name: "Next Scene" }));
    act(() => vi.advanceTimersByTime(180));
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(screen.getByText(/Scene 1 of 8/)).toBeVisible();

    act(() => vi.advanceTimersByTime(180));
    fireEvent.click(screen.getByRole("button", { name: "Next Scene" }));
    act(() => vi.advanceTimersByTime(180));
    fireEvent.click(screen.getByRole("button", { name: "Replay story" }));
    expect(screen.getByText(/Scene 1 of 8/)).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Skip to Workspace" }));
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it("cancels pending callbacks when unmounted", () => {
    const complete = vi.fn();
    const view = render(<RoundVisualStory round={3} onComplete={complete} />);
    view.unmount();
    act(() => vi.runAllTimers());
    expect(complete).not.toHaveBeenCalled();
  });
});

describe("backend-authoritative round cinematic entry", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  it("does not call the detail API for a frontend-known locked round", () => {
    mocks.rounds = [{ id: "round-2", sequence: 2, state: "locked" }];
    render(<RoundCinematic roundId="round-2" />);
    expect(screen.getByRole("heading", { name: "Round access sealed" })).toBeVisible();
    expect(mocks.verifyRound).not.toHaveBeenCalled();
  });

  it("verifies access with the backend before playing and routes skip to the intended workspace", async () => {
    mocks.rounds = [{ id: "round-1", sequence: 1, state: "active" }];
    mocks.verifyRound.mockResolvedValue({ id: "round-1", sequence: 1, state: "active", challenges: [] });
    render(<RoundCinematic roundId="round-1" />);
    await waitFor(() => expect(mocks.verifyRound).toHaveBeenCalledWith("round-1"));
    fireEvent.click(await screen.findByRole("button", { name: "Skip to Workspace" }));
    expect(mocks.replace).toHaveBeenCalledWith("/round-1");
  });
});
