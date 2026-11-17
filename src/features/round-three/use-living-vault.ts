"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, livingVaultApi } from "@/lib/api/client";
import type { CrisisAction, CrisisHistoryEntry, CrisisPreviewResponse, CrisisState, RoundThreeScenario, RoundThreeStationId, StationContract } from "@/types/api";
import { MOCK_SCENARIO, MOCK_STATE, MOCK_STATIONS } from "./mock-vault";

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
  const [isSandbox, setIsSandbox] = useState(false);
  const commitKey = useRef("");

  const loadHistory = useCallback(async (scenarioId: string, signal?: AbortSignal) => {
    try {
      setHistory(await livingVaultApi.history(scenarioId, signal));
    } catch {
      setHistory([]);
    }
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
      setIsSandbox(false);
      await loadHistory(released.id, signal);
    } catch (reason) {
      if (signal?.aborted) return;
      // The sandbox keeps the screens reviewable, but it is never presented as a real
      // competition session: no treasury session exists, so borrower settlements cannot
      // be credited until the organizers release the Round 3 crisis scenario.
      setIsSandbox(true);
      setScenario(MOCK_SCENARIO);
      setState(MOCK_STATE);
      const unreleased = reason instanceof ApiError && reason.status === 403;
      if (unreleased) {
        // Show the server's own reason (e.g. scenario not released, round not open,
        // previous round not completed) instead of guessing.
        const why = reason.message ? `${reason.message.replace(/\.?$/, ".")} ` : "";
        setNotice(
          `Round 3 is not available yet. ${why}You are viewing a sandbox: nothing here is saved, ` +
            "scored or credited, and borrower settlements will be refused until the organizers release Round 3.",
        );
      } else {
        setError(message(reason, "The Round 3 treasury could not be loaded."));
        setNotice(
          "The Round 3 treasury could not be loaded, so a sandbox is shown. Nothing here is saved, scored or credited. Reload to try again.",
        );
      }
    } finally { if (!signal?.aborted) setLoading(false); }
  }, [loadHistory]);

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => { if (!controller.signal.aborted) void reload(controller.signal); });
    return () => controller.abort();
  }, [reload]);

  const openStation = useCallback(async (stationId: RoundThreeStationId) => {
    if (!state) return;
    setStation(undefined); setError("");
    if (isSandbox || state.scenario_id === MOCK_SCENARIO.id) {
      setStation(MOCK_STATIONS[stationId] ?? MOCK_STATIONS["debt-recovery"]);
      return;
    }
    try { setStation(await livingVaultApi.station(state.scenario_id, stationId)); }
    catch (reason) {
      // Fallback to sandbox station contract if backend endpoint is unavailable
      if (MOCK_STATIONS[stationId]) {
        setStation(MOCK_STATIONS[stationId]);
      } else {
        setError(message(reason, "That station is unavailable."));
      }
    }
  }, [isSandbox, state]);

  const addAction = useCallback((action: CrisisAction) => {
    setPlan((current) => [...current, { ...action, action_id: action.action_id ?? crypto.randomUUID(), depends_on: action.depends_on ?? [] }]);
    setPreview(undefined); setNotice("Action added to the plan. Preview it before committing any financial change."); commitKey.current = "";
  }, []);
  const removeAction = useCallback((actionId: string) => { setPlan((current) => current.filter((item) => item.action_id !== actionId)); setPreview(undefined); commitKey.current = ""; }, []);
  const clearPlan = useCallback(() => { setPlan([]); setPreview(undefined); commitKey.current = ""; }, []);

  const previewPlan = useCallback(async () => {
    if (!state || !plan.length) return;
    setBusy("preview"); setError(""); setNotice("");
    if (isSandbox || state.scenario_id === MOCK_SCENARIO.id) {
      // Sandbox preview calculation
      let delta = 0;
      for (const act of plan) {
        if (act.kind === "recover_debt") delta += 180;
        else if (act.kind === "sell_asset") delta += 220;
        else if (act.kind === "draw_financing") delta += parseFloat(act.amount || "150");
        else if (act.kind === "pay_obligation") delta -= parseFloat(act.amount || "80");
      }
      const currentLiq = parseFloat(state.available_liquidity);
      const newLiq = Math.max(0, currentLiq + delta).toFixed(4);
      setPreview({
        state: { ...state, available_liquidity: newLiq },
        ledger_preview: plan.map((p) => ({ entry: p.kind, amount: p.amount ?? "calculated" })),
      });
      setNotice("Preview calculated. No official state has changed.");
      setBusy("");
      return;
    }
    try {
      setPreview(await livingVaultApi.preview({ scenario_id: state.scenario_id, expected_revision: state.state_revision, actions: plan }));
      setNotice("Preview calculated. No official state has changed.");
    }
    catch (reason) {
      if (reason instanceof ApiError && reason.status === 409) {
        await reload();
        setError(`${reason.message} The authoritative state was refreshed; your plan was preserved.`);
      }
      else setError(message(reason, "The plan could not be previewed."));
    } finally { setBusy(""); }
  }, [isSandbox, plan, reload, state]);

  const commitPlan = useCallback(async () => {
    if (!state || !plan.length || !preview) return;
    if (!commitKey.current) commitKey.current = crypto.randomUUID();
    setBusy("commit"); setError(""); setNotice("");
    if (isSandbox || state.scenario_id === MOCK_SCENARIO.id) {
      const nextRev = state.state_revision + 1;
      const updatedState: CrisisState = {
        ...preview.state,
        state_revision: nextRev,
      };
      const receipt: CrisisHistoryEntry = {
        id: crypto.randomUUID(),
        expected_revision: state.state_revision,
        resulting_revision: nextRev,
        action_plan: plan.map((p) => ({ kind: p.kind, borrower_id: p.borrower_id, asset_key: p.asset_key, amount: p.amount })),
        before_state: state.state,
        after_state: updatedState.state,
        actor_user_id: "demo-officer",
        committed_at: new Date().toISOString(),
        ledger: plan.map((p) => ({ type: p.kind, status: "sealed" })),
      };
      setState(updatedState);
      setStation(undefined);
      setPlan([]);
      setPreview(undefined);
      commitKey.current = "";
      setHistory((prev) => [...prev, receipt]);
      setNotice(`Plan committed at revision ${nextRev}. Liquidity updated to ${updatedState.available_liquidity} G.`);
      setBusy("");
      return;
    }
    try {
      const receipt = await livingVaultApi.commit({ scenario_id: state.scenario_id, expected_revision: state.state_revision, actions: plan, idempotency_key: commitKey.current });
      setState(receipt.state); setStation(undefined); setPlan([]); setPreview(undefined); commitKey.current = "";
      await loadHistory(receipt.state.scenario_id);
      setNotice(receipt.idempotent_replay ? "Prior commit receipt recovered safely." : `Plan committed at revision ${receipt.state.state_revision}.`);
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 409) { await reload(); setError(`${reason.message} The latest state is shown and your plan is still available for review.`); }
      else setError(`${message(reason, "The commit result is uncertain.")} Retry uses the same safety key until this plan changes.`);
    } finally { setBusy(""); }
  }, [isSandbox, loadHistory, plan, preview, reload, state]);

  const transition = useCallback(async (kind: "turn" | "chapter") => {
    if (!state) return;
    setBusy(kind); setError(""); setNotice("");
    if (isSandbox || state.scenario_id === MOCK_SCENARIO.id) {
      if (kind === "turn") {
        setState((curr) => curr ? { ...curr, current_turn: curr.current_turn + 1, state_revision: curr.state_revision + 1 } : curr);
        setNotice(`Turn ${state.current_turn + 1} is now active.`);
      } else {
        setState((curr) => curr ? { ...curr, turn_status: "finalized", state_revision: curr.state_revision + 1 } : curr);
        setNotice("The final lockdown is sealed. Gringotts Emergency Treasury verdict is ready.");
      }
      setStation(undefined);
      clearPlan();
      setBusy("");
      return;
    }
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
  }, [clearPlan, isSandbox, loadHistory, reload, state]);

  return {
    scenario, state, station, history, plan, preview, loading, busy, error, notice, isSandbox,
    reload, openStation, closeStation: () => setStation(undefined),
    addAction, removeAction, clearPlan, previewPlan, commitPlan,
    advanceTurn: () => transition("turn"), closeChapter: () => transition("chapter"),
  };
}
