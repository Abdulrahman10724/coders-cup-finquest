import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LoginForm, REMEMBER_TEAM_ID_ENABLED } from "@/features/auth/login-form";
import { LOGIN_PHASE_EVENT } from "@/features/auth/login-phase";

const mocks = vi.hoisted(() => ({ signIn: vi.fn(), replace: vi.fn(), refresh: vi.fn(), resolve: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: mocks.replace, refresh: mocks.refresh }) }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ auth: { signInWithPassword: mocks.signIn } }) }));
vi.mock("@/lib/api/client", () => ({ authorityApi: { resolve: mocks.resolve } }));

async function attempt(identifier: string, password: string) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Team Login ID or admin email"), identifier);
  await user.type(screen.getByLabelText("Access phrase"), password);
  await user.click(screen.getByRole("button", { name: "Enter investigation" }));
  return user;
}

describe("login presentation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    mocks.resolve.mockResolvedValue({ destination: "/welcome" });
  });

  it("autofocuses the Team ID and inks it onto the signature line", async () => {
    const { container } = render(<LoginForm />);
    const field = screen.getByLabelText("Team Login ID or admin email");
    expect(field).toHaveFocus();
    await userEvent.setup().type(field, "team-phoenix");
    expect(container.querySelector(".login-signature-ink")).toHaveTextContent("team-phoenix");
  });

  it("shows the cosmetic organizer badge only for an email identifier", async () => {
    render(<LoginForm />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Team Login ID or admin email"), "team-phoenix");
    expect(screen.queryByText("Organizer access")).not.toBeInTheDocument();
    await user.type(screen.getByLabelText("Team Login ID or admin email"), "@example.com");
    expect(screen.getByText("Organizer access")).toBeInTheDocument();
  });

  it("warns when Caps Lock is on", () => {
    render(<LoginForm />);
    const password = screen.getByLabelText("Access phrase");
    const event = new KeyboardEvent("keydown", { key: "A", bubbles: true });
    Object.defineProperty(event, "getModifierState", { value: (key: string) => key === "CapsLock" });
    act(() => { password.dispatchEvent(event); });
    expect(screen.getByText("Caps Lock is on")).toBeInTheDocument();
  });

  it("on failure: goblin message, red-seal phase, cleared and focused access phrase, immediate retry", async () => {
    const phases: string[] = [];
    const listener = (event: Event) => phases.push((event as CustomEvent<string>).detail);
    window.addEventListener(LOGIN_PHASE_EVENT, listener);
    mocks.signIn.mockResolvedValueOnce({ error: { status: 400 } });
    render(<LoginForm />);
    const user = await attempt("team-phoenix", "wrong");
    expect(await screen.findByRole("alert")).toHaveTextContent("The goblins do not recognise this signature.");
    const password = screen.getByLabelText("Access phrase");
    await waitFor(() => expect(password).toHaveFocus());
    expect(password).toHaveValue("");
    expect(phases).toEqual(["submitting", "failure"]);
    // Retry right away with the corrected phrase.
    mocks.signIn.mockResolvedValueOnce({ error: null });
    await user.type(password, "right");
    await user.click(screen.getByRole("button", { name: "Enter investigation" }));
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith("/welcome"));
    window.removeEventListener(LOGIN_PHASE_EVENT, listener);
  });

  it("gives rate limiting (HTTP 429) its own message", async () => {
    mocks.signIn.mockResolvedValue({ error: { status: 429 } });
    render(<LoginForm />);
    await attempt("team-phoenix", "phrase");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Many units are signing in right now. Wait a few seconds and try again.",
    );
  });

  it("shows real verification steps and keeps routing decided by the backend", async () => {
    let resolveAuthority: (value: unknown) => void = () => undefined;
    mocks.resolve.mockReturnValue(new Promise((resolve) => { resolveAuthority = resolve; }));
    mocks.signIn.mockResolvedValue({ error: null });
    render(<LoginForm />);
    await attempt("team-phoenix", "phrase");
    expect(await screen.findByText("Confirming your investigation unit…")).toBeInTheDocument();
    expect(screen.getByText("Checking your signature in the ledger…").closest("li")).toHaveAttribute("data-done", "true");
    await act(async () => { resolveAuthority({ destination: "/admin" }); });
    expect(screen.getByText("Opening your desk…")).toBeInTheDocument();
    expect(mocks.replace).toHaveBeenCalledWith("/admin");
  });

  it("remembers only the Team ID when asked, never the access phrase", async () => {
    expect(REMEMBER_TEAM_ID_ENABLED).toBe(true);
    mocks.signIn.mockResolvedValue({ error: null });
    render(<LoginForm />);
    fireEvent.click(screen.getByLabelText("Remember Team ID on this computer"));
    await attempt("team-phoenix", "secret phrase");
    await waitFor(() => expect(window.localStorage.getItem("finquest-remembered-team-id")).toBe("team-phoenix"));
    expect(JSON.stringify({ ...window.localStorage })).not.toContain("secret phrase");
  });
});
