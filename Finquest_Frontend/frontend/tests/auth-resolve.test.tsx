import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ResolveAccountPage from "@/app/auth/resolve/page";
import { ApiError } from "@/lib/api/client";

const mocks = vi.hoisted(() => ({
  resolve: vi.fn(),
  replace: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: mocks.replace }) }));
vi.mock("@/lib/api/client", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/api/client")>();
  return { ...original, authorityApi: { resolve: mocks.resolve } };
});
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ auth: { signOut: mocks.signOut } }),
}));

describe("account authority resolution", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it.each([
    ["admin", "/admin"],
    ["participant", "/welcome"],
  ] as const)("routes a verified %s to its authorized area", async (accountType, destination) => {
    mocks.resolve.mockResolvedValue({ account_type: accountType, destination, admin_role: null });
    render(<ResolveAccountPage />);
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith(destination));
  });

  it("does not destroy a valid session during a temporary backend outage", async () => {
    mocks.resolve.mockRejectedValue(new ApiError("Authority service is temporarily unavailable.", 503));
    render(<ResolveAccountPage />);
    expect(await screen.findByText("Authority service is temporarily unavailable.")).toBeInTheDocument();
    expect(mocks.signOut).not.toHaveBeenCalled();
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it("clears an invalid session before returning to login", async () => {
    mocks.resolve.mockRejectedValue(new ApiError("Session expired.", 401));
    mocks.signOut.mockResolvedValue({ error: null });
    render(<ResolveAccountPage />);
    await waitFor(() => expect(mocks.signOut).toHaveBeenCalledWith({ scope: "local" }));
    expect(mocks.replace).toHaveBeenCalledWith("/login");
  });
});
