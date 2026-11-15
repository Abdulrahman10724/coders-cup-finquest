"use client";

/**
 * Hosts the round3-frontend studio screens inside FinQuest Round 3.
 * Navigation uses Next.js App Router; reserves/targets come from the live desk API when available.
 * Borrower availability and contract amounts come from the team's finalized Round 2 handoff.
 * Borrower conversations use the API-backed negotiation desk (not localStorage episodes).
 */
import { useCallback, useMemo } from "react";
import { usePathname, useRouter } from "next/navigation";
import DashboardRedesignScreen from "./studio/components/DashboardRedesign";
import AuctionHallScreen from "./studio/components/AuctionHallScreen";
import AssetInvestigationRecordScreen from "./studio/components/AssetInvestigationRecordScreen";
import FinalTreasuryStatementScreen from "./studio/components/FinalTreasuryStatementScreen";
import { BorrowerMessagingApp } from "./borrower-messaging";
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

  // Prefer live negotiation inbox count for final unlock when available.
  const requiredBorrowers = useMemo(() => {
    if (desk?.inbox?.borrowers?.length != null) {
      return desk.inbox.borrowers.length;
    }
    return bridge.requiredBorrowers;
  }, [bridge.requiredBorrowers, desk?.inbox?.borrowers?.length]);

  const borrowerScreen =
    pathname === "/round-3/borrowers" || pathname.startsWith("/round-3/borrowers/");

  if (pathname === "/round-3/final" || pathname === "/round-3/review") {
    if (bridge.loading) {
      return (
        <div className="flex min-h-[50vh] items-center justify-center px-6 text-center text-[#EADFC4]">
          <div className="font-serif text-xl text-[#D4AF37]">Loading Round 2 handoff…</div>
        </div>
      );
    }
    if (bridge.error) {
      return (
        <div className="flex min-h-[50vh] items-center justify-center px-6 text-center text-[#EADFC4]">
          <div className="max-w-lg">
            <div className="font-serif text-xl text-[#D4AF37]">Round 2 handoff unavailable</div>
            <p className="mt-2 text-sm" role="alert">{bridge.error}</p>
            <button
              type="button"
              className="mt-4 rounded border border-[#D4AF37] px-4 py-2 text-sm text-[#D4AF37]"
              onClick={() => void bridge.reload()}
            >
              Retry handoff
            </button>
          </div>
        </div>
      );
    }
    return (
      <FinalTreasuryStatementScreen
        navigate={navigate}
        borrowers={bridge.borrowers}
        requiredBorrowers={requiredBorrowers}
        openingReserves={
          deskProps.reserves != null && Number.isFinite(deskProps.reserves)
            ? Number(deskProps.reserves)
            : undefined
        }
      />
    );
  }

  if (borrowerScreen) {
    const slug =
      pathname === "/round-3/borrowers"
        ? null
        : pathname.replace("/round-3/borrowers/", "").split("/")[0] || null;
    return (
      <BorrowerMessagingApp
        onReturnToDashboard={() => navigate("/round-3/dashboard")}
        isLocked={Boolean(deskProps.borrowerLockedIn)}
        initialBorrowerId={slug}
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

  if (bridge.loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center px-6 text-center text-[#EADFC4]">
        <div>
          <div className="font-serif text-xl text-[#D4AF37]">Loading Round 2 handoff…</div>
          <p className="mt-2 text-sm opacity-80">
            Confirming which borrowers your sealed contract funded.
          </p>
        </div>
      </div>
    );
  }

  if (bridge.error) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center px-6 text-center text-[#EADFC4]">
        <div className="max-w-lg">
          <div className="font-serif text-xl text-[#D4AF37]">Round 2 handoff unavailable</div>
          <p className="mt-2 text-sm opacity-90" role="alert">
            {bridge.error}
          </p>
          <p className="mt-2 text-sm opacity-70">
            Borrowers stay locked until a finalized Round 2 contract can be loaded. No local unlock
            cache is used as a substitute.
          </p>
          <button
            type="button"
            className="mt-4 rounded border border-[#D4AF37] px-4 py-2 text-sm text-[#D4AF37]"
            onClick={() => void bridge.reload()}
          >
            Retry handoff
          </button>
        </div>
      </div>
    );
  }

  return (
    <DashboardRedesignScreen
      navigate={navigate}
      {...deskProps}
      borrowers={bridge.borrowers}
      requiredBorrowers={requiredBorrowers}
    />
  );
}
