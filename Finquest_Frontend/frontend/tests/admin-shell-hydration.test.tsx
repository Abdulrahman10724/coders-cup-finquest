import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ auth: { signOut: vi.fn() } }) }));
vi.mock("@/lib/api/admin", () => ({
  adminApi: {
    me: () => new Promise(() => undefined), // verification still in flight
    competitionTimer: () => new Promise(() => undefined),
  },
}));

import { AdminShell } from "@/features/admin/admin-shell";

describe("AdminShell hydration", () => {
  it("hydrates without a mismatch when a cached admin identity exists, then shows the shell", async () => {
    // Server: no sessionStorage → "Verifying…" markup.
    const serverStorage = globalThis.sessionStorage;
    const html = renderToString(<AdminShell><p>child</p></AdminShell>);
    expect(html).toContain("Verifying administrative authority");

    // Browser: the identity is cached from an earlier visit.
    serverStorage.setItem(
      "finquest-admin-identity-v1",
      JSON.stringify({ email: "head@example.test", role: "super_admin" }),
    );
    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.appendChild(container);
    const recoverable = vi.fn();
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await act(async () => {
      hydrateRoot(container, <AdminShell><p>child</p></AdminShell>, { onRecoverableError: recoverable });
    });
    expect(recoverable).not.toHaveBeenCalled();
    expect(consoleError.mock.calls.flat().join(" ")).not.toMatch(/hydrat/i);
    // Right after hydration the cached identity renders the full admin shell.
    expect(container.querySelector(".admin-shell")).not.toBeNull();
    expect(container.textContent).toContain("head@example.test");
    consoleError.mockRestore();
    serverStorage.clear();
  });
});
