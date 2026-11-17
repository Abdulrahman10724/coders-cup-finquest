import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  clock: { state: "open", remainingSeconds: 60, deadline: null, isOver: false, revision: 1 },
  path: "/round-2",
  replace: vi.fn(),
  refresh: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/features/competition/official-clock", () => ({ useOfficialClock: () => state.clock }));
vi.mock("next/navigation", () => ({ usePathname: () => state.path, useRouter: () => ({ replace: state.replace }) }));
vi.mock("@/features/competition/competition-provider", () => ({
  useOptionalCompetition: () => ({ refreshRoundAccess: state.refresh }),
}));

const { TimeUpGuard, ROUND_SEALED_EVENT } = await import("@/features/competition/time-up-guard");
const over = { state: "closed", remainingSeconds: 0, deadline: null, isOver: true, revision: 2 };

describe("time-up lock on every team screen", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    state.replace.mockReset();
    state.clock = { state: "open", remainingSeconds: 60, deadline: null, isOver: false, revision: 1 };
  });
  afterEach(() => vi.useRealTimers());

  it("does nothing while the clock runs", () => {
    state.path = "/round-2";
    render(<TimeUpGuard />);
    expect(screen.queryByTestId("time-up-overlay")).toBeNull();
  });

  it("locks a round when the admin ends the window, then goes to the dashboard", async () => {
    state.path = "/round-2";
    const { rerender } = render(<TimeUpGuard />);
    state.clock = over;
    rerender(<TimeUpGuard />);
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByTestId("time-up-overlay").textContent).toContain("Editing is closed");

    const typed = new KeyboardEvent("keydown", { key: "a", bubbles: true, cancelable: true });
    window.dispatchEvent(typed);
    expect(typed.defaultPrevented).toBe(true);

    await act(async () => { vi.advanceTimersByTime(2500); });
    expect(screen.getByTestId("time-up-overlay").textContent).toContain("All submissions are complete");
    await act(async () => { vi.advanceTimersByTime(2500); });
    expect(state.replace).toHaveBeenCalledWith("/dashboard");
  });

  it("waits for Round 1 to send its on-device answers before leaving", async () => {
    state.path = "/round-1";
    state.clock = over;
    render(<TimeUpGuard />);
    await act(async () => { vi.advanceTimersByTime(5000); });
    expect(state.replace).not.toHaveBeenCalled();
    await act(async () => { window.dispatchEvent(new Event(ROUND_SEALED_EVENT)); });
    expect(screen.getByTestId("time-up-overlay").textContent).toContain("All submissions are complete");
    await act(async () => { vi.advanceTimersByTime(2500); });
    expect(state.replace).toHaveBeenCalledWith("/dashboard");
  });

  it("shows a banner on the dashboard instead of locking it", () => {
    state.path = "/dashboard";
    state.clock = over;
    render(<TimeUpGuard />);
    expect(screen.queryByTestId("time-up-overlay")).toBeNull();
    expect(screen.getByTestId("time-up-banner").textContent).toContain("Time is up");
  });

  it("lifts the lock when the admin extends the time again", async () => {
    state.path = "/round-3";
    state.clock = over;
    const { rerender } = render(<TimeUpGuard />);
    expect(screen.getByTestId("time-up-overlay")).toBeTruthy();
    state.clock = { state: "open", remainingSeconds: 300, deadline: null, isOver: false, revision: 3 };
    rerender(<TimeUpGuard />);
    expect(screen.queryByTestId("time-up-overlay")).toBeNull();
    await act(async () => { vi.advanceTimersByTime(30_000); });
    expect(state.replace).not.toHaveBeenCalled();
  });
});
