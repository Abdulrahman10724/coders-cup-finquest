import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LoginForm } from "@/features/auth/login-form";
import { ApiError } from "@/lib/api/client";

const mocks = vi.hoisted(() => ({
  signIn: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
  adminMe: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: mocks.replace, refresh: mocks.refresh }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ auth: { signInWithPassword: mocks.signIn } }),
}));
vi.mock("@/lib/api/admin", () => ({ adminApi: { me: mocks.adminMe } }));

describe("participant login", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.adminMe.mockRejectedValue(new ApiError("Not an administrator", 403)); });

  it("submits normalized credentials and enters the protected welcome transition", async () => {
    mocks.signIn.mockResolvedValue({ error: null });
    const user = userEvent.setup();
    render(<LoginForm />);
    await user.type(screen.getByLabelText("Team Login ID or admin email"), "  ada@example.com  ");
    await user.type(screen.getByLabelText("Access phrase"), "private phrase");
    await user.click(screen.getByRole("button", { name: "Enter investigation" }));
    expect(mocks.signIn).toHaveBeenCalledWith({ email: "ada@example.com", password: "private phrase" });
    expect(mocks.replace).toHaveBeenCalledWith("/welcome");
    expect(mocks.refresh).toHaveBeenCalled();
  });

  it("keeps the user on the form and shows a controlled auth error", async () => {
    mocks.signIn.mockResolvedValue({ error: { message: "provider detail must stay hidden" } });
    const user = userEvent.setup();
    render(<LoginForm />);
    await user.type(screen.getByLabelText("Team Login ID or admin email"), "ada@example.com");
    await user.type(screen.getByLabelText("Access phrase"), "incorrect");
    await user.click(screen.getByRole("button", { name: "Enter investigation" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The email or password was not accepted.");
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it("maps an issued team login ID to the backend-managed Supabase identity", async () => {
    mocks.signIn.mockResolvedValue({ error: null });
    const user = userEvent.setup();
    render(<LoginForm />);
    await user.type(screen.getByLabelText("Team Login ID or admin email"), "team-phoenix");
    await user.type(screen.getByLabelText("Access phrase"), "temporary secret");
    await user.click(screen.getByRole("button", { name: "Enter investigation" }));
    expect(mocks.signIn).toHaveBeenCalledWith({
      email: "team-phoenix@teams.finquest.invalid", password: "temporary secret",
    });
  });

  it("routes an authenticated administrator from the backend role to admin", async () => {
    mocks.signIn.mockResolvedValue({ error: null });
    mocks.adminMe.mockResolvedValue({ user_id: "admin", email: "admin@example.com", role: "super_admin" });
    const user = userEvent.setup();
    render(<LoginForm />);
    await user.type(screen.getByLabelText("Team Login ID or admin email"), "admin@example.com");
    await user.type(screen.getByLabelText("Access phrase"), "private phrase");
    await user.click(screen.getByRole("button", { name: "Enter investigation" }));
    expect(mocks.replace).toHaveBeenCalledWith("/admin");
  });
});
