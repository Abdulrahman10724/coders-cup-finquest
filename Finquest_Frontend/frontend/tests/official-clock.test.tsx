import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ officialTimers: vi.fn() }));
vi.mock("@/lib/api/client", () => ({ competitionApi: api }));

const clockModule = await import("@/features/competition/official-clock");
const { useOfficialClock, formatClock, resetOfficialClockForTests } = clockModule;

const T0 = new Date("2026-11-20T10:00:00Z").getTime();
const response = (state: string, deadlineOffsetS: number | null, remaining: number, revision = 1) => ({
  server_time: new Date(Date.now()).toISOString(),
  rounds: [],
  clock: {
    state,
    deadline: deadlineOffsetS === null ? null : new Date(Date.now() + deadlineOffsetS * 1000).toISOString(),
    remaining_seconds: remaining,
    revision,
  },
});

function Probe({ label }: { label: string }) {
  const clock = useOfficialClock();
  return <p data-testid={label}>{`${clock.state}|${formatClock(clock.remainingSeconds)}|${clock.isOver}`}</p>;
}

async function flush() {
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });
}

describe("one competition clock for every round", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(T0);
    resetOfficialClockForTests();
    api.officialTimers.mockReset();
  });
  afterEach(() => vi.useRealTimers());

  it("counts down locally and every screen shows the same time from one poll", async () => {
    api.officialTimers.mockResolvedValue(response("open", 90, 90));
    render(<><Probe label="round-1" /><Probe label="round-3" /></>);
    await flush();
    expect(screen.getByTestId("round-1").textContent).toBe("open|01:30|false");
    expect(screen.getByTestId("round-3").textContent).toBe("open|01:30|false");
    expect(api.officialTimers).toHaveBeenCalledTimes(1);
    await act(async () => { vi.advanceTimersByTime(3000); });
    expect(screen.getByTestId("round-1").textContent).toBe("open|01:27|false");
  });

  it("picks up an admin extension on the next poll, without a refresh", async () => {
    api.officialTimers.mockResolvedValueOnce(response("open", 60, 60)).mockResolvedValue(response("open", 655, 655, 2));
    render(<Probe label="clock" />);
    await flush();
    expect(screen.getByTestId("clock").textContent).toBe("open|01:00|false");
    await act(async () => { vi.advanceTimersByTime(5000); });
    await flush();
    expect(screen.getByTestId("clock").textContent).toBe("open|10:55|false");
  });

  it("freezes while paused and reports time-up at zero", async () => {
    api.officialTimers.mockResolvedValueOnce(response("paused", 600, 120)).mockResolvedValue(response("open", 2, 2, 2));
    render(<Probe label="clock" />);
    await flush();
    await act(async () => { vi.advanceTimersByTime(3000); });
    expect(screen.getByTestId("clock").textContent).toBe("paused|02:00|false");
    await act(async () => { vi.advanceTimersByTime(2000); });
    await flush();
    await act(async () => { vi.advanceTimersByTime(3000); });
    expect(screen.getByTestId("clock").textContent).toBe("closed|00:00|true");
  });

  it("an admin close is time-up immediately", async () => {
    api.officialTimers.mockResolvedValue(response("closed", null, 0));
    render(<Probe label="clock" />);
    await flush();
    expect(screen.getByTestId("clock").textContent).toBe("closed|00:00|true");
  });
});
