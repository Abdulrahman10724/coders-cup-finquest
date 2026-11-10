import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import RoundTwoReplacement from "@/features/round-two/replacement/round-two-replacement";

const storageKey = "gringotts_credit_council_r2_restructured_v1";

describe("Round 2 replacement frontend", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("moves from briefing through the council and borrower workspace", async () => {
    render(<RoundTwoReplacement />);

    expect(await screen.findByRole("heading", { name: "THE CREDIT COUNCIL" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /ENTER THE COUNCIL/i }));

    const borrowerFolder = await screen.findByRole("button", {
      name: /Elara Vance, requested 110 Galleons/i,
    });
    fireEvent.click(borrowerFolder);

    expect(await screen.findByRole("navigation", { name: "Borrower investigation views" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Map" }));
    expect(screen.getByRole("button", { name: "Accessible List View" })).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Decision Slip" }));
    expect(screen.getByRole("heading", { name: /Elara Vance/i })).toBeVisible();
    expect(screen.getByLabelText("Annual Interest Rate Dial (5% to 20%)")).toBeVisible();

    await waitFor(() => expect(window.localStorage.getItem(storageKey)).not.toBeNull());
  });

  it("opens the treasury ledger without requiring backend data", async () => {
    render(<RoundTwoReplacement />);
    await screen.findByRole("heading", { name: "THE CREDIT COUNCIL" });

    fireEvent.click(screen.getByRole("button", { name: "Treasury" }));
    expect(await screen.findByRole("heading", { name: /Chamber Reserve & Portfolio Ledger/i })).toBeVisible();
    expect(screen.getByLabelText("Six Borrower Petitions Ledger")).toBeVisible();
  });
});
