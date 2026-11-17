"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, executionApi } from "@/lib/api/client";
import type { ExecutionRecord, ExecutionResult, ExecutionStatus } from "@/types/api";

const TERMINAL = new Set<ExecutionStatus>([
  "succeeded", "failed", "timed_out", "cancelled", "infrastructure_error",
]);
const MAX_SOURCE_BYTES = 65_536;

function delay(milliseconds: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(resolve, milliseconds);
    signal.addEventListener("abort", () => {
      window.clearTimeout(timer);
      reject(new DOMException("Polling stopped", "AbortError"));
    }, { once: true });
  });
}

function message(reason: unknown) {
  if (reason instanceof ApiError) return reason.message;
  if (reason instanceof Error) return reason.message;
  return "The execution service could not be reached.";
}

export function useExecutionSession(challengeId: string) {
  const [record, setRecord] = useState<ExecutionRecord>();
  const [result, setResult] = useState<ExecutionResult>();
  const [history, setHistory] = useState<ExecutionRecord[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [error, setError] = useState("");
  const [loadingHistory, setLoadingHistory] = useState(true);
  const generation = useRef(0);
  const polling = useRef<AbortController | undefined>(undefined);
  const submitting = useRef(false);
  const activeExecution = useRef<string | null>(null);
  const lastSubmissionAt = useRef(0);

  const refreshHistory = useCallback(async (signal?: AbortSignal) => {
    const page = await executionApi.history(challengeId, 20, 0, signal);
    setHistory(page.items);
    setHistoryTotal(page.total);
    return page.items;
  }, [challengeId]);

  const retrieveResult = useCallback(async (job: ExecutionRecord, token: number, signal?: AbortSignal) => {
    const completed = await executionApi.result(job.execution_id, signal);
    if (generation.current !== token) return;
    if (activeExecution.current === job.execution_id) activeExecution.current = null;
    setRecord(job);
    setResult(completed);
    await refreshHistory(signal);
  }, [refreshHistory]);

  const poll = useCallback(async (executionId: string, token: number, controller: AbortController) => {
    let transientFailures = 0;
    let pollStep = 0;
    try {
      while (!controller.signal.aborted && generation.current === token) {
        try {
          const current = await executionApi.status(executionId, controller.signal);
          transientFailures = 0;
          if (generation.current !== token) return;
          setRecord(current);
          if (TERMINAL.has(current.status)) {
            await retrieveResult(current, token, controller.signal);
            return;
          }
          pollStep += 1;
          const baseWait = current.status === "queued" ? 400 : 250;
          const waitMs = Math.min(1_500, Math.round(baseWait * Math.pow(1.35, Math.min(pollStep, 6))));
          await delay(waitMs, controller.signal);
        } catch (reason) {
          if (controller.signal.aborted || generation.current !== token) return;
          if (reason instanceof ApiError && reason.status === 401) throw reason;
          transientFailures += 1;
          if (transientFailures > 5) throw reason;
          await delay(Math.min(3_000, 500 * 2 ** transientFailures), controller.signal);
        }
      }
    } catch (reason) {
      if (controller.signal.aborted || generation.current !== token) return;
      setError(message(reason));
    }
  }, [retrieveResult]);

  useEffect(() => {
    const controller = new AbortController();
    const token = ++generation.current;
    polling.current?.abort();
    polling.current = controller;
    async function load() {
      try {
        const page = await executionApi.history(challengeId, 20, 0, controller.signal);
        if (controller.signal.aborted || generation.current !== token) return;
        setHistory(page.items);
        setHistoryTotal(page.total);
        const latestActive = page.items.find((item) => {
          if (TERMINAL.has(item.status)) return false;
          if (item.created_at) {
            const ageMs = Date.now() - new Date(item.created_at).getTime();
            if (ageMs > 5 * 60 * 1000) return false;
          }
          return true;
        });
        if (latestActive) {
          activeExecution.current = latestActive.execution_id;
          setRecord(latestActive);
          void poll(latestActive.execution_id, token, controller);
        }
      } catch (reason) {
        if (!controller.signal.aborted) setError(message(reason));
      } finally {
        if (!controller.signal.aborted) setLoadingHistory(false);
      }
    }
    void load();
    return () => {
      controller.abort();
      generation.current += 1;
    };
  }, [challengeId, poll]);

  const run = useCallback(async (sourceCode: string, datasetIds: string[]) => {
    const now = Date.now();
    if (now - lastSubmissionAt.current < 750 || submitting.current || activeExecution.current || (record && !TERMINAL.has(record.status))) return;
    const bytes = new TextEncoder().encode(sourceCode).byteLength;
    if (!sourceCode.trim()) { setError("Enter Python source before running the investigation."); return; }
    if (bytes > MAX_SOURCE_BYTES) { setError("Python source exceeds the 64 KB execution limit."); return; }

    submitting.current = true;
    lastSubmissionAt.current = now;
    polling.current?.abort();
    const controller = new AbortController();
    polling.current = controller;
    const token = ++generation.current;
    setError("");
    setResult(undefined);
    try {
      const created = await executionApi.create({
        challenge_id: challengeId, language: "python", source_code: sourceCode, dataset_ids: datasetIds,
      }, controller.signal);
      if (generation.current !== token) return;
      activeExecution.current = created.execution_id;
      setRecord(created);
      setHistory((items) => [created, ...items.filter((item) => item.execution_id !== created.execution_id)]);
      void poll(created.execution_id, token, controller);
    } catch (reason) {
      if (!controller.signal.aborted) setError(message(reason));
    } finally {
      submitting.current = false;
    }
  }, [challengeId, poll, record]);

  const cancel = useCallback(async () => {
    if (!record || TERMINAL.has(record.status) || record.cancel_requested) return;
    setError("");
    try {
      const authoritative = await executionApi.cancel(record.execution_id);
      setRecord(authoritative);
      if (TERMINAL.has(authoritative.status)) {
        polling.current?.abort();
        const controller = new AbortController();
        polling.current = controller;
        const token = ++generation.current;
        await retrieveResult(authoritative, token, controller.signal);
      }
    } catch (reason) {
      setError(message(reason));
    }
  }, [record, retrieveResult]);

  const openResult = useCallback(async (item: ExecutionRecord) => {
    polling.current?.abort();
    const controller = new AbortController();
    polling.current = controller;
    const token = ++generation.current;
    setRecord(item);
    setResult(undefined);
    setError("");
    if (TERMINAL.has(item.status)) {
      activeExecution.current = null;
      try { await retrieveResult(item, token, controller.signal); }
      catch (reason) { if (!controller.signal.aborted) setError(message(reason)); }
    } else {
      activeExecution.current = item.execution_id;
      void poll(item.execution_id, token, controller);
    }
  }, [poll, retrieveResult]);

  return {
    record, result, history, historyTotal, error, loadingHistory,
    isActive: Boolean(record && !TERMINAL.has(record.status)),
    run, cancel, openResult, clearError: () => setError(""),
  };
}

export { MAX_SOURCE_BYTES, TERMINAL };
