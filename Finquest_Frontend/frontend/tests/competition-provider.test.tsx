import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/client";
import { CompetitionProvider } from "@/features/competition/competition-provider";

const mocks = vi.hoisted(() => ({
  me: vi.fn(),
  rounds: vi.fn(),
  story: vi.fn(),
  signOut: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mocks.replace, refresh: mocks.refresh }),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ auth: { signOut: mocks.signOut } }),
}));

vi.mock("@/lib/api/client", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/api/client")>();
  return { ...original, competitionApi: { me: mocks.me, rounds: mocks.rounds, story: mocks.story } };
});

describe("competition authentication recovery", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rounds.mockResolvedValue([]);
    mocks.story.mockResolvedValue([]);
    mocks.signOut.mockResolvedValue({ error: null });
  });

  it("clears an invalid local session before returning to login", async () => {
    mocks.me.mockRejectedValue(new ApiError("Session expired", 401));
    render(<CompetitionProvider><p>Protected content</p></CompetitionProvider>);

    await waitFor(() => expect(mocks.signOut).toHaveBeenCalledWith({ scope: "local" }));
    expect(mocks.replace).toHaveBeenCalledWith("/login");
    expect(mocks.refresh).toHaveBeenCalled();
  });

  it("shows a stable recovery screen for an upstream authentication outage", async () => {
    mocks.me.mockRejectedValue(new ApiError("Authentication service is temporarily unavailable.", 503));
    render(<CompetitionProvider><p>Protected content</p></CompetitionProvider>);

    expect(await screen.findByText("Authentication service is temporarily unavailable.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
    expect(mocks.signOut).not.toHaveBeenCalled();
    expect(mocks.replace).not.toHaveBeenCalled();
  });
});
