import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DashboardOverview } from "@/features/dashboard/dashboard-overview";
import { CompetitionShell } from "@/components/layout/competition-shell";

const mocks = vi.hoisted(() => ({
  pathname: "/dashboard",
  replace: vi.fn(), refresh: vi.fn(), storyRead: vi.fn(), refreshMessages: vi.fn(), signOut: vi.fn(),
  submissions: vi.fn(), round: vi.fn(),
}));

const rounds = [
  { id: "round-1", slug: "round-1", title: "The Cursed Ledger", sequence: 1, state: "active", starts_at: "2026-10-01T00:00:00Z", ends_at: "2027-10-30T00:00:00Z", story_summary: "Ledger anomalies", objective: "Find the corrupted transactions.", challenge_count: 1, submitted_count: 0 },
  { id: "round-2", slug: "round-2", title: "Secret future round", sequence: 2, state: "locked", starts_at: null, ends_at: null, story_summary: "Hidden", objective: "Hidden objective", challenge_count: 0, submitted_count: 0 },
  { id: "round-3", slug: "round-3", title: "Another secret round", sequence: 3, state: "upcoming", starts_at: null, ends_at: null, story_summary: "Hidden", objective: "Hidden objective", challenge_count: 0, submitted_count: 0 },
] as const;

const latest = { id: "event-2", round_id: "round-1", event_type: "announcement", title: "Unexplained Transfers Raise Questions", content: "Twelve irregular transfers were recorded in the western vault ledger.", speaker: "Hermione", visibility: "published", published_at: "2026-10-25T08:00:00Z", read_at: null };
const older = { ...latest, id: "event-1", title: "Old dispatch", published_at: "2026-10-24T08:00:00Z", read_at: "2026-10-24T09:00:00Z" };
const competition = {
  me: { profile: { user_id: "user", email: "ada@example.com", display_name: "Ada", intro_completed_at: null }, team: { id: "team", name: "Vault Analysts", status: "active", role: "captain", members: [] }, server_time: "2026-10-25T08:00:00Z" },
  rounds,
  activeRound: rounds[0],
  messages: [latest, older],
  refreshMessages: mocks.refreshMessages,
  refreshRounds: vi.fn(),
};

vi.mock("next/navigation", () => ({ usePathname: () => mocks.pathname, useRouter: () => ({ replace: mocks.replace, refresh: mocks.refresh }) }));
vi.mock("@/features/competition/competition-provider", () => ({ useCompetition: () => competition }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ auth: { signOut: mocks.signOut } }) }));
vi.mock("@/lib/api/client", () => ({
  apiRequest: mocks.storyRead,
  competitionApi: { submissions: mocks.submissions, round: mocks.round },
}));

describe("authoritative dashboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.pathname = "/dashboard";
    mocks.refreshMessages.mockResolvedValue(undefined);
    mocks.storyRead.mockResolvedValue({ read_at: "2026-10-25T08:01:00Z" });
    mocks.submissions.mockResolvedValue({ drafts: [{ id: "draft", challenge_id: "challenge-1", challenge_title: "Ledger Integrity", structured_answer: {}, code: "", revision: 3, updated_at: "2026-10-25T07:30:00Z", files: [] }], submissions: [] });
    mocks.round.mockResolvedValue({ ...rounds[0], challenges: [{ id: "challenge-1", slug: "ledger", round_id: "round-1", title: "Ledger Integrity", description: "", provider: "Gringotts", briefing: "", deliverables: [], evaluation_criteria: [], configuration: {}, dataset_id: null, deadline: null, submission_status: "draft" }] });
  });

  it("shows real identity, active mission, sealed future vaults, and current draft", async () => {
    render(<DashboardOverview />);
    expect(screen.getByText("Vault Analysts")).toBeVisible();
    expect(screen.getByRole("heading", { name: "The Cursed Ledger" })).toBeVisible();
    expect(screen.queryByText("Secret future round")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Enter Round 1/ })).toHaveAttribute("href", "/rounds/round-1/cinematic");
    expect(screen.getAllByText("Sealed")).toHaveLength(2);
    expect(await screen.findByText("Draft · Revision 3")).toBeVisible();
    expect(screen.queryByText("Old dispatch")).not.toBeInTheDocument();
  });

  it("opens the latest dispatch and records its read receipt", async () => {
    const user = userEvent.setup();
    render(<DashboardOverview />);
    await user.click(screen.getByRole("button", { name: /Hermione/ }));
    expect(await screen.findByRole("dialog")).toHaveTextContent("Twelve irregular transfers");
    await waitFor(() => expect(mocks.storyRead).toHaveBeenCalledWith("/story-events/event-2/read", { method: "POST" }));
    expect(mocks.refreshMessages).toHaveBeenCalled();
  });
});

describe("round workspace navigation", () => {
  it("contains exactly the three required primary panels", () => {
    mocks.pathname = "/round-1";
    render(<CompetitionShell><p>Workspace</p></CompetitionShell>);
    const navigation = screen.getByRole("navigation", { name: "Competition navigation" });
    const links = within(navigation).getAllByRole("link");
    expect(links).toHaveLength(3);
    expect(links.map((link) => link.textContent)).toEqual(["Round 1", "Dataset Explorer", "Submissions"]);
    expect(screen.getByRole("link", { name: "Return to dashboard" })).toHaveAttribute("href", "/dashboard");
  });
});
