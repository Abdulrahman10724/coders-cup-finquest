import { render, screen, fireEvent, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { StoryPlayer } from "@/features/story/story-player";
import { SCENE_DURATION_MS } from "@/features/story/scenes";

const preferences = vi.hoisted(() => ({ reduced: false }));
// Test navigation/timer behavior without depending on animation-frame scheduling.
vi.mock("motion/react", () => ({
  useReducedMotion: () => preferences.reduced,
  LazyMotion: ({ children }: { children: ReactNode }) => children,
  AnimatePresence: ({ children }: { children: ReactNode }) => children,
  domAnimation: {},
  m: { div: ({ children, className }: { children: ReactNode; className?: string }) => <div className={className}>{children}</div> },
}));

beforeEach(() => { preferences.reduced = false; });
afterEach(() => { vi.useRealTimers(); });

describe("opening brief", () => {
  it("allows all six scenes to be read and ends without pretending to unlock a round", async () => {
    const user = userEvent.setup();
    render(<StoryPlayer />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Some doors protect more than gold.");
    for (let i = 0; i < 5; i++) await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("The next entry is yours.");
    await user.click(screen.getByRole("button", { name: "Begin investigation" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("No competition progress has been recorded.");
    expect(screen.getByRole("link", { name: "Return to entrance" })).toHaveAttribute("href", "/");
  });

  it("supports skip, Escape focus restoration, and replay", async () => {
    const user = userEvent.setup();
    render(<StoryPlayer />);
    const skip = screen.getByRole("button", { name: "Skip intro" });
    await user.click(skip);
    expect(screen.getByRole("dialog")).toBeVisible();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(skip).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Chapter 4: The summons" }));
    await user.click(skip);
    await user.click(screen.getByRole("button", { name: "Replay introduction" }));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Some doors protect more than gold.");
  });

  it("supports chapter navigation and bounded arrow-key navigation", () => {
    render(<StoryPlayer />);
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("The ledgers have begun to lie.");
    fireEvent.click(screen.getByRole("button", { name: "Chapter 6: Your investigation" }));
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByRole("button", { name: "Begin investigation" })).toBeVisible();
  });

  it("autoplay is opt-in, can pause, and never advances through the final handoff", () => {
    vi.useFakeTimers();
    render(<StoryPlayer />);
    act(() => vi.advanceTimersByTime(SCENE_DURATION_MS * 2));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Some doors protect more than gold.");
    fireEvent.click(screen.getByRole("button", { name: "Play story" }));
    act(() => vi.advanceTimersByTime(SCENE_DURATION_MS));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("The ledgers have begun to lie.");
    fireEvent.click(screen.getByRole("button", { name: "Pause story" }));
    act(() => vi.advanceTimersByTime(SCENE_DURATION_MS));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("The ledgers have begun to lie.");
    fireEvent.click(screen.getByRole("button", { name: "Play story" }));
    for (let i = 0; i < 5; i++) act(() => vi.advanceTimersByTime(SCENE_DURATION_MS));
    expect(screen.getByRole("button", { name: "Begin investigation" })).toBeVisible();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("uses static manual playback with reduced motion", () => {
    preferences.reduced = true;
    render(<StoryPlayer />);
    expect(screen.getByText("Reduced motion · manual playback")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Play story" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("The ledgers have begun to lie.");
  });
});
