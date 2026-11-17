import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  clock: { state: "locked", remainingSeconds: 7200, deadline: null as string | null, isOver: false, revision: 1 },
  path: "/welcome",
  replace: vi.fn(),
}));
vi.mock("@/features/competition/official-clock", () => ({ useOfficialClock: () => state.clock }));
vi.mock("next/navigation", () => ({ usePathname: () => state.path, useRouter: () => ({ replace: state.replace }) }));
vi.mock("@/features/competition/competition-provider", () => ({
  useOptionalCompetition: () => ({ me: { team: { name: "Team Nimbus" } } }),
}));
vi.mock("@/components/entry/CandleLight", () => ({ CandleLight: () => null }));
vi.mock("@/components/entry/GoldDust", () => ({ GoldDust: () => null }));

const { WaitingRoomGate } = await import("@/features/competition/waiting-room");
const started = { state: "open", remainingSeconds: 7199, deadline: "2026-11-20T12:00:00Z", isOver: false, revision: 2 };

describe("waiting room before the competition clock starts", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    state.replace.mockReset();
    state.path = "/welcome";
    window.sessionStorage.clear();
  });
  afterEach(() => vi.useRealTimers());

  it("shows the waiting room instead of the welcome screen until the clock starts", () => {
    state.clock = { state: "locked", remainingSeconds: 7200, deadline: null, isOver: false, revision: 1 };
    render(<WaitingRoomGate><p>welcome animation</p></WaitingRoomGate>);
    expect(screen.getByText("The competition begins soon")).toBeInTheDocument();
    expect(screen.getByText("Team Nimbus")).toBeInTheDocument();
    expect(screen.getByText("Rules of the Vault")).toBeInTheDocument();
    expect(screen.queryByText("welcome animation")).toBeNull();
  });

  it("opens the welcome animation as soon as the clock starts, without a refresh", () => {
    state.path = "/dashboard";
    state.clock = { state: "locked", remainingSeconds: 7200, deadline: null, isOver: false, revision: 1 };
    window.sessionStorage.setItem("finquest-welcome-deadline", "complete");
    const { rerender } = render(<WaitingRoomGate><p>page</p></WaitingRoomGate>);
    state.clock = started;
    rerender(<WaitingRoomGate><p>page</p></WaitingRoomGate>);
    expect(state.replace).toHaveBeenCalledWith("/welcome");
    expect(window.sessionStorage.getItem("finquest-welcome-deadline")).toBeNull();
  });

  it("never shows the waiting room to a team that logs in after the start", () => {
    state.clock = started;
    render(<WaitingRoomGate><p>welcome animation</p></WaitingRoomGate>);
    expect(screen.getByText("welcome animation")).toBeInTheDocument();
    expect(state.replace).not.toHaveBeenCalled();
  });

  it("a paused or ended clock is not the waiting room", () => {
    state.clock = { state: "locked", remainingSeconds: 600, deadline: "2026-11-20T12:00:00Z", isOver: false, revision: 3 };
    render(<WaitingRoomGate><p>page</p></WaitingRoomGate>);
    expect(screen.getByText("page")).toBeInTheDocument();
  });

  it("does not trap the team if the clock cannot be read", async () => {
    state.clock = { state: "loading", remainingSeconds: null as unknown as number, deadline: null, isOver: false, revision: 0 };
    render(<WaitingRoomGate><p>page</p></WaitingRoomGate>);
    expect(screen.queryByText("page")).toBeNull();
    await act(async () => { vi.advanceTimersByTime(4000); });
    expect(screen.getByText("page")).toBeInTheDocument();
  });
});
