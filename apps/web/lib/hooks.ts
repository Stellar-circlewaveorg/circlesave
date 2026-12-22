"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CircleError, FeeTooHighError, formatAmount, NetworkError, type Circle, type RoundRecord, type Stage, type TxResult } from "@circlesave/sdk";
import { circleClient } from "./config";
import { useI18n, type MessageKey } from "./i18n";

export type Load<T> =
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "ready"; data: T; updatedAt: number };

/** Load data, refresh every `refreshMs` while the tab is visible, and on demand. */
export function usePolling<T>(fetcher: () => Promise<T>, refreshMs: number | null, deps: unknown[]) {
  const [load, setLoad] = useState<Load<T>>({ state: "loading" });
  const { t } = useI18n();
  const fetchRef = useRef(fetcher);
  useEffect(() => {
    fetchRef.current = fetcher;
  });

  const refresh = useCallback(async () => {
    try {
      const data = await fetchRef.current();
      setLoad({ state: "ready", data, updatedAt: Date.now() });
    } catch {
      setLoad((prev) => (prev.state === "ready" ? prev : { state: "error", message: t("common.networkError") }));
    }
  }, [t]);

  useEffect(() => {
    // Initial load when the inputs change.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoad({ state: "loading" });
    void refresh();
    if (!refreshMs) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, refreshMs);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { load, refresh };
}

export interface CircleData {
  circle: Circle | null;
  history: RoundRecord[];
}

export function useCircle(id: bigint | null) {
  return usePolling<CircleData>(
    async () => {
      if (id === null) return { circle: null, history: [] };
      const c = circleClient();
      const [circle, history] = await Promise.all([c.getCircle(id), c.getHistory(id)]);
      return { circle, history };
    },
    15_000,
    [id?.toString()],
  );
}

export type TxState =
  | { state: "idle" }
  | { state: "running"; stage: Stage }
  | { state: "done"; hash: string }
  | { state: "error"; message: string };

/** Run one transaction with progress stages and a translated error. */
export function useTx() {
  const { t } = useI18n();
  const [tx, setTx] = useState<TxState>({ state: "idle" });

  const run = useCallback(
    async <T,>(fn: (onStage: (s: Stage) => void) => Promise<TxResult<T>>): Promise<TxResult<T> | null> => {
      setTx({ state: "running", stage: "preparing" });
      try {
        const r = await fn((stage) => setTx({ state: "running", stage }));
        setTx({ state: "done", hash: r.hash });
        return r;
      } catch (e) {
        setTx({ state: "error", message: errorMessage(e, t) });
        return null;
      }
    },
    [t],
  );
  const reset = useCallback(() => setTx({ state: "idle" }), []);
  return { tx, run, reset };
}

export function errorMessage(e: unknown, t: (k: MessageKey, vars?: Record<string, string | number>) => string): string {
  if (e instanceof FeeTooHighError) return t("common.feeTooHigh", { fee: formatAmount(e.fee, 2) });
  if (e instanceof CircleError) return t(`errors.${e.errorName}` as MessageKey);
  if (e instanceof NetworkError) return `${t("common.networkError")} (${e.message})`;
  const msg = e instanceof Error ? e.message : String(e);
  if (/reject|cancel|denied|declined|closed/i.test(msg)) return t("wallet.cancelled");
  return t("common.unknownError");
}

/** Current unix time, ticking every second, for countdowns. */
export function useNow(): number {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}
