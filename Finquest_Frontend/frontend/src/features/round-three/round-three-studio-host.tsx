"use client";

/**
 * Hosts the round3-frontend studio screens inside FinQuest Round 3.
 * Navigation uses Next.js App Router; reserves/targets come from the live desk API when available.
 * Borrower availability and contract amounts come from the team's finalized Round 2 handoff.
 * Borrower desk keeps sealed envelopes; opening one mounts the studio episode / DM frontend
 * (BorrowerEpisodeScreen) for funded Round 2 borrowers only.
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import DashboardRedesignScreen from "./studio/components/DashboardRedesign";
import AuctionHallScreen from "./studio/components/AuctionHallScreen";
import AssetInvestigationRecordScreen from "./studio/components/AssetInvestigationRecordScreen";
import FinalTreasuryStatementScreen from "./studio/components/FinalTreasuryStatementScreen";
import BorrowersDeskScreen from "./studio/components/BorrowersDeskScreen";
import BorrowerEpisodeScreen from "./studio/components/BorrowerEpisodeScreen";
import { getAssetRecordBySlug } from "./studio/data/auctionLots";
import { useRound3Desk } from "./use-round3-desk";
import { useRound2Bridge } from "./use-round2-bridge";
import { syncBorrowerResultsFromEpisodes } from "./studio/state/borrowerResults";
import { episodeApi } from "@/lib/api/client";

type EpisodeCard = { borrower_id: string; state: string; recovered_amount: string | null };

function HandoffGate({
  loading,
  error,
  onRetry,
  children,
}: {
  loading: boolean;
  error: string;
  onRetry: () => void;
  children: ReactNode;
}) {
  if (loading) {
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
  if (error) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center px-6 text-center text-[#EADFC4]">
        <div className="max-w-lg">
          <div className="font-serif text-xl text-[#D4AF37]">Round 2 handoff unavailable</div>
          <p className="mt-2 text-sm opacity-90" role="alert">
            {error}
          </p>
          <p className="mt-2 text-sm opacity-70">
            Borrowers stay locked until a finalized Round 2 contract can be loaded. No local unlock
            cache is used as a substitute.
          </p>
          <button
            type="button"
            className="mt-4 rounded border border-[#D4AF37] px-4 py-2 text-sm text-[#D4AF37]"
            onClick={onRetry}
          >
            Retry handoff
          </button>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}

export function RoundThreeStudioHost() {
  const pathname = usePathname() || "/round-3/dashboard";
  const router = useRouter();
  const { desk } = useRound3Desk(true);
  const bridge = useRound2Bridge(true);

  const navigate = useCallback(
    (to: string) => {
      if (to !== pathname) {
        if (to.startsWith("/round-3/assets/")) {
          window.location.assign(to);
        } else {
          router.push(to, { scroll: false });
        }
      }
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
      }
    },
    [pathname, router],
  );

  // The episode engine is the authoritative Round 3 negotiation. Re-read it whenever
  // the participant moves between screens so settled files count immediately.
  const [episodes, setEpisodes] = useState<EpisodeCard[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    episodeApi
      .list()
      .then((result) => {
        if (cancelled) return;
        setEpisodes(result.borrowers);
        syncBorrowerResultsFromEpisodes(result.borrowers);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  const deskProps = useMemo(() => {
    const props: {
      reserves?: number;
      required?: number;
      sales?: number;
      agreements?: number;
      borrowerLockedIn?: boolean;
    } = {};
    if (desk) {
      props.reserves = Number(desk.liquidity.current_liquidity ?? 0);
      if (desk.liquidity.liquidity_target != null) props.required = Number(desk.liquidity.liquidity_target);
      props.sales = desk.liquidity.assets_sold ?? 0;
    }
    if (episodes) {
      const settled = episodes.filter((card) => card.state === "SETTLED").length;
      props.agreements = settled;
      props.borrowerLockedIn = settled === episodes.length;
    }
    return props;
  }, [desk, episodes]);

  // Required recovery files = positively funded Round 2 borrowers (bridge),
  // falling back to live inbox length once assignments are loaded.
  const requiredBorrowers = useMemo(() => {
    if (episodes) return episodes.length;
    return bridge.requiredBorrowers;
  }, [bridge.requiredBorrowers, episodes]);

  const borrowerScreen =
    pathname === "/round-3/borrowers" || pathname.startsWith("/round-3/borrowers/");

  if (pathname === "/round-3/final" || pathname === "/round-3/review") {
    return (
      <HandoffGate
        loading={bridge.loading}
        error={bridge.error}
        onRetry={() => void bridge.reload()}
      >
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
      </HandoffGate>
    );
  }

  if (borrowerScreen) {
    const slug =
      pathname === "/round-3/borrowers"
        ? null
        : pathname.replace("/round-3/borrowers/", "").split("/")[0] || null;

    return (
      <HandoffGate
        loading={bridge.loading}
        error={bridge.error}
        onRetry={() => void bridge.reload()}
      >
        {slug ? (
          <BorrowerEpisodeScreen
            slug={slug}
            navigate={navigate}
            borrowers={bridge.borrowers}
            contract={bridge.contracts.find((c) => c.slug === slug) ?? null}
          />
        ) : (
          <BorrowersDeskScreen
            navigate={navigate}
            borrowers={bridge.borrowers}
            contracts={bridge.contracts}
          />
        )}
      </HandoffGate>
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
    <HandoffGate
      loading={bridge.loading}
      error={bridge.error}
      onRetry={() => void bridge.reload()}
    >
      <DashboardRedesignScreen
        navigate={navigate}
        {...deskProps}
        borrowers={bridge.borrowers}
        requiredBorrowers={requiredBorrowers}
      />
    </HandoffGate>
  );
}
