"use client";

import { memo, useRef, type KeyboardEvent } from "react";
import type { RoundTwoBorrower } from "@/types/api";
import type { DraftStore } from "./draft-store";
import { useDraftField } from "./draft-store";
import { formatAmount } from "./money";
import type { StationProgress } from "./use-station-progress";

export const stationTabId = (key: string) => `r2-station-tab-${key}`;
export const STATION_PANEL_ID = "r2-station-panel";

function Meter({ progress }: { progress?: StationProgress }) {
  const parts = [
    progress?.auditTotal ? `Audit ${progress.auditDone}/${progress.auditTotal}` : null,
    progress?.cluesTotal ? `Clues ${progress.cluesRead}/${progress.cluesTotal}` : null,
  ].filter(Boolean);
  const total = (progress?.auditTotal ?? 0) + (progress?.cluesTotal ?? 0);
  const done = (progress?.auditDone ?? 0) + (progress?.cluesRead ?? 0);
  if (!total) return <small className="r2-meter is-empty">No records released at this station</small>;
  return <small className="r2-meter">
    <span className="r2-meter-bar" aria-hidden="true"><i style={{ transform: `scaleX(${done / total})` }}/></span>
    <span>{parts.join(" · ")}</span>
  </small>;
}

function SavedAllocation({ store, borrowerKey, saved, unit }: { store: DraftStore; borrowerKey: string; saved: string; unit: string }) {
  const local = useDraftField(store, (s) => s.allocations[borrowerKey]);
  const edited = local !== undefined && local !== saved;
  return <span className="r2-station-saved">
    Saved {formatAmount(saved)} {unit}{edited ? <em> · edited</em> : null}
  </span>;
}

export const TrackMap = memo(function TrackMap({ borrowers, activeKey, savedAllocations, unit, progress, store, onSelect }: {
  borrowers: RoundTwoBorrower[]; activeKey: string; savedAllocations: Record<string, string>; unit: string;
  progress: Record<string, StationProgress>; store: DraftStore; onSelect: (key: string) => void;
}) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const index = Math.max(0, borrowers.findIndex((b) => b.key === activeKey));

  function onKeyDown(event: KeyboardEvent) {
    const last = borrowers.length - 1;
    const next = event.key === "ArrowRight" ? Math.min(last, index + 1)
      : event.key === "ArrowLeft" ? Math.max(0, index - 1)
      : event.key === "Home" ? 0 : event.key === "End" ? last : -1;
    if (next < 0 || next === index) return;
    event.preventDefault();
    const key = borrowers[next].key;
    onSelect(key);
    refs.current[key]?.focus();
  }

  return <nav className="r2-track" aria-label="Borrower stations">
    <div className="r2-track-line" aria-hidden="true">
      <i style={{ width: `${100 / Math.max(1, borrowers.length)}%`, transform: `translateX(${index * 100}%)` }}/>
    </div>
    <div className="r2-track-stations" role="tablist" aria-label="Borrower stations" onKeyDown={onKeyDown} style={{ gridTemplateColumns: `repeat(${borrowers.length}, minmax(0, 1fr))` }}>
      {borrowers.map((borrower, i) => {
        const active = borrower.key === activeKey;
        return <button
          key={borrower.key} ref={(node) => { refs.current[borrower.key] = node; }}
          id={stationTabId(borrower.key)} role="tab" aria-selected={active} aria-controls={STATION_PANEL_ID}
          tabIndex={active ? 0 : -1} className={active ? "r2-station is-active" : "r2-station"}
          onClick={() => onSelect(borrower.key)}
        >
          <span className="r2-station-stop" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
          <span className="r2-station-copy">
            <strong>{borrower.name}</strong>
            <span>Requested {formatAmount(borrower.requested_amount)} {unit}</span>
            <SavedAllocation store={store} borrowerKey={borrower.key} saved={savedAllocations[borrower.key] ?? "0"} unit={unit}/>
            <Meter progress={progress[borrower.key]}/>
          </span>
        </button>;
      })}
    </div>
  </nav>;
});
