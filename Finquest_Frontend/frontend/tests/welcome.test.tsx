import { render, screen, act, fireEvent } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { WelcomeTransition } from "@/features/auth/welcome-transition";

const mocks = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => mocks }));
vi.mock("@/features/competition/competition-provider", () => ({
  useCompetition: () => ({ me: { team: { name: "Vault Analysts" } } }),
}));
vi.mock("motion/react", () => ({
  domAnimation: {},
  useReducedMotion: () => false,
  LazyMotion: ({ children }: { children: ReactNode }) => children,
  m: {
    section: ({ children, className }: { children: ReactNode; className?: string }) => <section className={className}>{children}</section>,
    div: ({ children, className }: { children: ReactNode; className?: string }) => <div className={className}>{children}</div>,
  },
}));

describe("welcome transition", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    sessionStorage.clear();
  });
  afterEach(() => vi.useRealTimers());

  it("automatically enters the dashboard once", () => {
    render(<WelcomeTransition />);
    expect(screen.getByRole("heading", { name: "Welcome to Gringotts Bank" })).toBeVisible();
    act(() => vi.advanceTimersByTime(4_600));
    expect(mocks.replace).toHaveBeenCalledTimes(1);
    expect(mocks.replace).toHaveBeenCalledWith("/dashboard");
  });

  it("skips with Enter anywhere, only once", () => {
    render(<WelcomeTransition />);
    fireEvent.keyDown(window, { key: "Enter" });
    fireEvent.keyDown(window, { key: " " });
    expect(mocks.replace).toHaveBeenCalledTimes(1);
    expect(mocks.replace).toHaveBeenCalledWith("/dashboard");
  });

  it("allows the sequence to be skipped", () => {
    render(<WelcomeTransition />);
    fireEvent.click(screen.getByRole("button", { name: "Skip introduction" }));
    expect(mocks.replace).toHaveBeenCalledTimes(1);
    expect(mocks.replace).toHaveBeenCalledWith("/dashboard");
  });
});
