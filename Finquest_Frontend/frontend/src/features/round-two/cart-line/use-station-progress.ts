"use client";

import { useCallback, useEffect, useState } from "react";
import { treasuryApi } from "@/lib/api/client";
import type { TreasuryToolSummary } from "@/types/api";

export type StationProgress = { auditDone: number; auditTotal: number; cluesRead: number; cluesTotal: number };

type AuditItem = { id: string; subject_key: string };
type AuditRow = { checklist_item_key: string; response: string };
type Clue = { borrower_key: string; read_at: string | null };
const list = <T,>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);

/**
 * Activity the backend already records, per borrower: audit items answered and sealed clues opened.
 * This is a visit log, never a score. (Tool-open receipts have no read endpoint, so they are not shown.)
 */
export function useStationProgress(tools: TreasuryToolSummary[] | undefined) {
  const [progress, setProgress] = useState<Record<string, StationProgress>>({});
  const auditOpen = tools?.some((tool) => tool.key === "ministry-audit" && tool.status === "available") ?? false;
  const cluesOpen = tools?.some((tool) => tool.key === "snape-clues" && tool.status === "available") ?? false;

  const refresh = useCallback(async (signal?: AbortSignal) => {
    const [audits, clues] = await Promise.all([
      auditOpen ? treasuryApi.audits(signal).catch(() => undefined) : undefined,
      cluesOpen ? treasuryApi.clues(signal).catch(() => undefined) : undefined,
    ]);
    if (signal?.aborted) return;
    const next: Record<string, StationProgress> = {};
    const entry = (key: string) => (next[key] ??= { auditDone: 0, auditTotal: 0, cluesRead: 0, cluesTotal: 0 });
    const answered = new Set(list<AuditRow>(audits?.data.progress).filter((row) => row.response !== "unreviewed").map((row) => row.checklist_item_key));
    for (const item of list<AuditItem>(audits?.data.items)) { const e = entry(item.subject_key); e.auditTotal++; if (answered.has(item.id)) e.auditDone++; }
    for (const clue of list<Clue>(clues?.data.clues)) { const e = entry(clue.borrower_key); e.cluesTotal++; if (clue.read_at) e.cluesRead++; }
    setProgress(next);
  }, [auditOpen, cluesOpen]);

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => { if (!controller.signal.aborted) void refresh(controller.signal); });
    return () => controller.abort();
  }, [refresh]);

  return { progress, refresh: () => refresh() };
}
