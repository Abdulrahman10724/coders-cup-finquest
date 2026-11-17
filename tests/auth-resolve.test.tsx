import { render, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ResolveAccountPage from "@/app/auth/resolve/page";

const mocks = vi.hoisted(() => ({
  resolve: vi.fn(),
  replace: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: mocks.replace }) }));
vi.mock("@/lib/api/client", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/api/client")>();
  return { ...original, authorityApi: { resolve: mocks.resolve } };
});

describe("account authority resolution fallback", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it.each([
    ["admin", "/admin"],
    ["participant", "/welcome"],
  ] as const)("fast-forwards a verified %s to its authorized area", async (accountType, destination) => {
    mocks.resolve.mockResolvedValue({ account_type: accountType, destination, admin_role: null });
    render(<ResolveAccountPage />);
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith(destination));
  });

  it("safely falls back to /welcome if resolution fails", async () => {
    mocks.resolve.mockRejectedValue(new Error("Network error"));
    render(<ResolveAccountPage />);
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith("/welcome"));
  });
});
