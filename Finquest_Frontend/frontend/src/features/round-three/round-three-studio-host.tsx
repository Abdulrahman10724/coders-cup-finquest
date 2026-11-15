"use client";

/**
 * Hosts the round3-frontend studio screens inside FinQuest Round 3.
 * Navigation uses Next.js App Router; reserves/targets come from the live desk API when available.
 * Borrower availability and contract amounts come from the team's finalized Round 2 handoff.
 */
import { useCallback, useMemo } from "react";
import { usePathname, useRouter } from "next/navigation";
import DashboardRedesignScreen from "./studio/components/DashboardRedesign";
import BorrowersDeskScreen from "./studio/components/BorrowersDeskScreen";
import BorrowerEpisodeScreen from "./studio/components/BorrowerEpisodeScreen";
import AuctionHallScreen from "./studio/components/AuctionHallScreen";
import AssetInvestigationRecordScreen from "./studio/components/AssetInvestigationRecordScreen";
import FinalTreasuryStatementScreen from "./studio/components/FinalTreasuryStatementScreen";
import { getAssetRecordBySlug } from "./studio/data/auctionLots";
import { useRound3Desk } from "./use-round3-desk";
import { useRound2Bridge } from "./use-round2-bridge";

export function RoundThreeStudioHost() {
  const pathname = usePathname() || "/round-3/dashboard";
  const router = useRouter();
  const { desk } = useRound3Desk(true);
  const bridge = useRound2Bridge(true);

  const navigate = useCallback(
    (to: string) => {
      if (to !== pathname) router.push(to, { scroll: false });
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
      }
    },
    [pathname, router],
  );

  const deskProps = useMemo(() => {
    if (!desk) return {};
    const reserves = Number(desk.liquidity.current_liquidity ?? 0);
    const required =
      desk.liquidity.liquidity_target != null
        ? Number(desk.liquidity.liquidity_target)
        : undefined;
    const agreements = desk.inbox.borrowers.filter((b) => b.closed).length;
    const sales = desk.liquidity.assets_sold ?? 0;
    return {
      reserves,
      required,
      agreements,
      sales,
      borrowerLockedIn:
        desk.inbox.borrowers.length > 0 && desk.inbox.borrowers.every((b) => b.closed),
      assetLockedIn: Boolean(desk.liquidity.completed),
    };
  }, [desk]);

  const unlockedSet = useMemo(
    () => (bridge.unlockedSlugs ? new Set(bridge.unlockedSlugs) : null),
    [bridge.unlockedSlugs],
  );

  if (pathname === "/round-3/final" || pathname === "/round-3/review") {
    return (
      <FinalTreasuryStatementScreen
        navigate={navigate}
        borrowers={bridge.borrowers}
        requiredBorrowers={bridge.requiredBorrowers}
        openingReserves={
          deskProps.reserves != null && Number.isFinite(deskProps.reserves)
            ? Number(deskProps.reserves)
            : undefined
        }
      />
    );
  }

  if (pathname === "/round-3/borrowers") {
    return (
      <BorrowersDeskScreen
        navigate={navigate}
        borrowers={bridge.borrowers}
        contracts={bridge.contracts}
      />
    );
  }

  if (pathname.startsWith("/round-3/borrowers/")) {
    const slug = pathname.replace("/round-3/borrowers/", "").split("/")[0] ?? "";
    // Block direct URL access to borrowers that received zero Round 2 funding.
    if (unlockedSet && slug && !unlockedSet.has(slug)) {
      return (
        <BorrowersDeskScreen
          navigate={navigate}
          borrowers={bridge.borrowers}
          contracts={bridge.contracts}
        />
      );
    }
    const contract = bridge.contracts.find((c) => c.slug === slug) ?? null;
    return (
      <BorrowerEpisodeScreen
        slug={slug}
        navigate={navigate}
        borrowers={bridge.borrowers}
        contract={contract}
      />
    );
  }

  if (pathname === "/round-3/assets" || pathname === "/round-3/assets/briefing") {
    return <AuctionHallScreen navigate={navigate} />;
  }

  if (pathname.startsWith("/round-3/assets/")) {
    const remainder = pathname.replace("/round-3/assets/", "");
    const parts = remainder.split("/").filter(Boolean);
    const slug = parts[0] ?? "";
    if (!slug) return <AuctionHallScreen navigate={navigate} />;
    return (
      <AssetInvestigationRecordScreen
        asset={getAssetRecordBySlug(slug)}
        navigate={navigate}
      />
    );
  }

  return (
    <DashboardRedesignScreen
      navigate={navigate}
      {...deskProps}
      borrowers={bridge.borrowers}
      requiredBorrowers={bridge.requiredBorrowers}
    />
  );
}
