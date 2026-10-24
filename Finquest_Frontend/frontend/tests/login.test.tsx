import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LoginForm } from "@/features/auth/login-form";

const mocks = vi.hoisted(() => ({
  signIn: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: mocks.replace, refresh: mocks.refresh }) }));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ auth: { signInWithPassword: mocks.signIn } }),
}));

describe("participant login", () => {
  beforeEach(() => vi.clearAllMocks());

  it("submits normalized credentials and enters the protected introduction resolver", async () => {
    mocks.signIn.mockResolvedValue({ error: null });
    const user = userEvent.setup();
    render(<LoginForm />);
    await user.type(screen.getByLabelText("Investigator email"), "  ada@example.com  ");
    await user.type(screen.getByLabelText("Access phrase"), "private phrase");
    await user.click(screen.getByRole("button", { name: "Enter investigation" }));
    expect(mocks.signIn).toHaveBeenCalledWith({ email: "ada@example.com", password: "private phrase" });
    expect(mocks.replace).toHaveBeenCalledWith("/story");
    expect(mocks.refresh).toHaveBeenCalled();
  });

  it("keeps the user on the form and shows a controlled auth error", async () => {
    mocks.signIn.mockResolvedValue({ error: { message: "provider detail must stay hidden" } });
    const user = userEvent.setup();
    render(<LoginForm />);
    await user.type(screen.getByLabelText("Investigator email"), "ada@example.com");
    await user.type(screen.getByLabelText("Access phrase"), "incorrect");
    await user.click(screen.getByRole("button", { name: "Enter investigation" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The email or password was not accepted.");
    expect(mocks.replace).not.toHaveBeenCalled();
  });
});
