import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import scenarioContent from "../../../competition-content/round-2/scenarios/credit-council-v2.json";
import { CouncilTableScreen } from "@/features/round-two/replacement/components/CouncilTableScreen";
import { createInitialGameState } from "@/features/round-two/replacement/types/gameState";
import type { BorrowerScenario } from "@/features/round-two/replacement/data/contracts";
import {
  LABEL_CLEARANCE,
  computeBorrowerEdgesGeometry,
  getNodeBoundingBox,
  validateAllBorrowerMapsGeometry,
} from "@/features/round-two/replacement/lib/mapGeometry";

const scenarios = scenarioContent.public.borrowers.map((item) => item.context) as BorrowerScenario[];

describe("Relationship map geometry (all six borrowers)", () => {
  it("connects every track to its nodes with no label touching a node, another label or the edge", () => {
    expect(validateAllBorrowerMapsGeometry(scenarios)).toEqual([]);
  });

  it("keeps every relationship and its evidence (graph data unchanged)", () => {
    for (const borrower of scenarios) {
      const geometry = computeBorrowerEdgesGeometry(borrower);
      expect(Object.keys(geometry).sort()).toEqual(borrower.mapEdges.map((edge) => edge.id).sort());
    }
  });

  it("places Rowan's 'Appears in' label clear of Welsh Slate Cartage and reaches Aethelgard Arcane Research", () => {
    const rowan = scenarios.find((item) => item.id === "rowan")!;
    const nodes = Object.fromEntries(rowan.mapNodes.map((node) => [node.name, node]));
    const geometry = computeBorrowerEdgesGeometry(rowan);
    const toWelsh = rowan.mapEdges.find((edge) => edge.toNodeId === nodes["Welsh Slate Cartage"].id)!;
    const label = geometry[toWelsh.id].pillAndSealBox;
    const welsh = getNodeBoundingBox(nodes["Welsh Slate Cartage"]);
    const separated =
      label.xMax + LABEL_CLEARANCE <= welsh.xMin || label.yMax + LABEL_CLEARANCE <= welsh.yMin;
    expect(separated).toBe(true);
    const toAethelgard = rowan.mapEdges.find((edge) => edge.toNodeId === nodes["Aethelgard Arcane Research"].id)!;
    const end = geometry[toAethelgard.id].points.at(-1)!;
    expect(end.x).toBe(getNodeBoundingBox(nodes["Aethelgard Arcane Research"]).xMin);
  });
});

describe("Council Table", () => {
  it("shows only the desk view, a complete treasury label, and routes folders to their borrower", () => {
    const onSelectBorrower = vi.fn();
    render(
      <CouncilTableScreen gameState={createInitialGameState(scenarios)} borrowers={scenarios}
        treasuryTotal={400} onSelectBorrower={onSelectBorrower} onOpenTreasury={() => undefined} />,
    );
    expect(screen.queryByText(/List View/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Desk View/i)).not.toBeInTheDocument();
    expect(screen.getByText("CHAMBER TREASURY", { selector: "textPath" })).toBeInTheDocument();
    expect(screen.getByText("400 G")).toBeInTheDocument();
    for (const borrower of scenarios) {
      expect(screen.getByRole("button", { name: new RegExp(`${borrower.fullName}, requested`) })).toBeInTheDocument();
    }
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole("button", { name: /Rowan Thorne, requested/ }));
    vi.advanceTimersByTime(3000);
    vi.useRealTimers();
    expect(onSelectBorrower).toHaveBeenCalledWith("rowan");
  });
});
