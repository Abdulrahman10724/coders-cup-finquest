import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LoginForm } from "@/features/auth/login-form";

const mocks = vi.hoisted(() => ({
  signIn: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: mocks.replace, refresh: mocks.refresh }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ auth: { signInWithPassword: mocks.signIn } }),
}));
describe("participant login", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("submits normalized credentials and enters the protected welcome transition", async () => {
    mocks.signIn.mockResolvedValue({ error: null });
    const user = userEvent.setup();
    render(<LoginForm />);
    await user.type(screen.getByLabelText("Team Login ID or admin email"), "  ada@example.com  ");
    await user.type(screen.getByLabelText("Access phrase"), "private phrase");
    await user.click(screen.getByRole("button", { name: "Enter investigation" }));
    expect(mocks.signIn).toHaveBeenCalledWith({ email: "ada@example.com", password: "private phrase" });
    expect(mocks.replace).toHaveBeenCalledWith("/admin");
    expect(mocks.refresh).toHaveBeenCalled();
  });

  it("keeps the user on the form and shows a controlled auth error", async () => {
    mocks.signIn.mockResolvedValue({ error: { status: 400, message: "provider detail must stay hidden" } });
    const user = userEvent.setup();
    render(<LoginForm />);
    await user.type(screen.getByLabelText("Team Login ID or admin email"), "ada@example.com");
    await user.type(screen.getByLabelText("Access phrase"), "incorrect");
    await user.click(screen.getByRole("button", { name: "Enter investigation" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The goblins do not recognise this signature. Check your Team ID and access phrase.",
    );
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it("does not misreport an authentication outage as an incorrect password", async () => {
    mocks.signIn.mockResolvedValue({ error: { status: 503, message: "provider detail must stay hidden" } });
    const user = userEvent.setup();
    render(<LoginForm />);
    await user.type(screen.getByLabelText("Team Login ID or admin email"), "ada@example.com");
    await user.type(screen.getByLabelText("Access phrase"), "private phrase");
    await user.click(screen.getByRole("button", { name: "Enter investigation" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("temporarily unavailable");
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

  it("separates successful authentication from backend authority resolution", async () => {
    mocks.signIn.mockResolvedValue({ error: null });
    const user = userEvent.setup();
    render(<LoginForm />);
    await user.type(screen.getByLabelText("Team Login ID or admin email"), "admin@example.com");
    await user.type(screen.getByLabelText("Access phrase"), "private phrase");
    await user.click(screen.getByRole("button", { name: "Enter investigation" }));
    expect(mocks.replace).toHaveBeenCalledWith("/admin");
  });
});
