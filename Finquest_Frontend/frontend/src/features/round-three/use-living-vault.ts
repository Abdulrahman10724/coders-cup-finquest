"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, livingVaultApi } from "@/lib/api/client";
import type { CrisisAction, CrisisHistoryEntry, CrisisPreviewResponse, CrisisState, RoundThreeScenario, RoundThreeStationId, StationContract } from "@/types/api";

const message = (reason: unknown, fallback: string) => reason instanceof Error ? reason.message : fallback;

export function useLivingVault() {
  const [scenario, setScenario] = useState<RoundThreeScenario>();
  const [state, setState] = useState<CrisisState>();
  const [station, setStation] = useState<StationContract>();
  const [history, setHistory] = useState<CrisisHistoryEntry[]>([]);
  const [plan, setPlan] = useState<CrisisAction[]>([]);
  const [preview, setPreview] = useState<CrisisPreviewResponse>();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<"preview" | "commit" | "turn" | "chapter" | "">("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const commitKey = useRef("");

  const loadHistory = useCallback(async (scenarioId: string, signal?: AbortSignal) => {
    setHistory(await livingVaultApi.history(scenarioId, signal));
  }, []);

  const reload = useCallback(async (signal?: AbortSignal) => {
    setLoading(true); setError("");
    try {
      const released = await livingVaultApi.scenario(signal);
      setScenario(released);
      let current: CrisisState;
      try { current = await livingVaultApi.state(released.id, signal); }
      catch (reason) {
        if (!(reason instanceof ApiError) || reason.status !== 404) throw reason;
        current = await livingVaultApi.initialize(released.id, signal);
      }
      setState(current);
      await loadHistory(released.id, signal);
    } catch (reason) {
      if (signal?.aborted) return;
      setError(message(reason, "The living vault could not be opened."));
    } finally { if (!signal?.aborted) setLoading(false); }
  }, [loadHistory]);

  useEffect(() => { const controller = new AbortController(); queueMicrotask(() => { if (!controller.signal.aborted) void reload(controller.signal); }); return () => controller.abort(); }, [reload]);

  const openStation = useCallback(async (stationId: RoundThreeStationId) => {
    if (!state) return;
    setStation(undefined); setError("");
    try { setStation(await livingVaultApi.station(state.scenario_id, stationId)); }
    catch (reason) { setError(message(reason, "That station is unavailable.")); }
  }, [state]);

  const addAction = useCallback((action: CrisisAction) => {
    setPlan((current) => [...current, { ...action, action_id: action.action_id ?? crypto.randomUUID(), depends_on: action.depends_on ?? [] }]);
    setPreview(undefined); setNotice("Action added to the plan. Preview it before committing any financial change."); commitKey.current = "";
  }, []);
  const removeAction = useCallback((actionId: string) => { setPlan((current) => current.filter((item) => item.action_id !== actionId)); setPreview(undefined); commitKey.current = ""; }, []);
  const clearPlan = useCallback(() => { setPlan([]); setPreview(undefined); commitKey.current = ""; }, []);

  const previewPlan = useCallback(async () => {
    if (!state || !plan.length) return;
    setBusy("preview"); setError(""); setNotice("");
    try { setPreview(await livingVaultApi.preview({ scenario_id: state.scenario_id, expected_revision: state.state_revision, actions: plan })); setNotice("Preview calculated. No official state has changed."); }
    catch (reason) {
      if (reason instanceof ApiError && reason.status === 409) { await reload(); setError(`${reason.message} The authoritative state was refreshed; your plan was preserved.`); }
      else setError(message(reason, "The plan could not be previewed."));
    } finally { setBusy(""); }
  }, [plan, reload, state]);

  const commitPlan = useCallback(async () => {
    if (!state || !plan.length || !preview) return;
    if (!commitKey.current) commitKey.current = crypto.randomUUID();
    setBusy("commit"); setError(""); setNotice("");
    try {
      const receipt = await livingVaultApi.commit({ scenario_id: state.scenario_id, expected_revision: state.state_revision, actions: plan, idempotency_key: commitKey.current });
      setState(receipt.state); setStation(undefined); setPlan([]); setPreview(undefined); commitKey.current = "";
      await loadHistory(receipt.state.scenario_id);
      setNotice(receipt.idempotent_replay ? "Prior commit receipt recovered safely." : `Plan committed at revision ${receipt.state.state_revision}.`);
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 409) { await reload(); setError(`${reason.message} The latest state is shown and your plan is still available for review.`); }
      else setError(`${message(reason, "The commit result is uncertain.")} Retry uses the same safety key until this plan changes.`);
    } finally { setBusy(""); }
  }, [loadHistory, plan, preview, reload, state]);

  const transition = useCallback(async (kind: "turn" | "chapter") => {
    if (!state) return;
    setBusy(kind); setError(""); setNotice("");
    const key = crypto.randomUUID();
    try {
      const receipt = kind === "turn"
        ? await livingVaultApi.advanceTurn({ scenario_id: state.scenario_id, expected_revision: state.state_revision, idempotency_key: key })
        : await livingVaultApi.closeChapter({ scenario_id: state.scenario_id, expected_revision: state.state_revision, idempotency_key: key });
      setState(receipt.state); setStation(undefined); clearPlan(); await loadHistory(receipt.state.scenario_id);
      setNotice(kind === "turn" ? `Turn ${receipt.state.current_turn} is now active.` : receipt.state.turn_status === "finalized" ? "The final lockdown is sealed." : `Chapter opened: ${receipt.state.public_scenario.current_chapter?.title ?? receipt.state.current_chapter_key}.`);
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 409) await reload();
      setError(message(reason, `The ${kind} transition could not be completed.`));
    } finally { setBusy(""); }
  }, [clearPlan, loadHistory, reload, state]);

  return { scenario, state, station, history, plan, preview, loading, busy, error, notice, reload, openStation, closeStation: () => setStation(undefined), addAction, removeAction, clearPlan, previewPlan, commitPlan, advanceTurn: () => transition("turn"), closeChapter: () => transition("chapter") };
}
