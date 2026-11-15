"use client";

/**
 * Hosts the round3-frontend studio screens inside FinQuest Round 3.
 * Navigation uses Next.js App Router; reserves/targets come from the live desk API when available.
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

export function RoundThreeStudioHost() {
  const pathname = usePathname() || "/round-3/dashboard";
  const router = useRouter();
  const { desk } = useRound3Desk(true);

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
      borrowerLockedIn: desk.inbox.borrowers.length > 0 && desk.inbox.borrowers.every((b) => b.closed),
      assetLockedIn: Boolean(desk.liquidity.completed),
    };
  }, [desk]);

  if (pathname === "/round-3/final" || pathname === "/round-3/review") {
    return <FinalTreasuryStatementScreen navigate={navigate} />;
  }

  if (pathname === "/round-3/borrowers") {
    return <BorrowersDeskScreen navigate={navigate} />;
  }

  if (pathname.startsWith("/round-3/borrowers/")) {
    const slug = pathname.replace("/round-3/borrowers/", "").split("/")[0] ?? "";
    return <BorrowerEpisodeScreen slug={slug} navigate={navigate} />;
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

  return <DashboardRedesignScreen navigate={navigate} {...deskProps} />;
}
