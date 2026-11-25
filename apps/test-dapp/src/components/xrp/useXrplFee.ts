"use client";

import { useCallback, useEffect, useState } from "react";

import { useProviders } from "../../hooks/useProviders";

const REFRESH_SECONDS = 15;
const DROPS_PER_XRP = 1_000_000;

export type XrplFee = {
  openLedgerFee: number;
  baseFee: number;
  loadFactor: number;
  updatedAt: Date;
};

type FeeState = {
  fee?: XrplFee;
  error?: string;
  loading: boolean;
};

// Same backend as the SDK (see Config.getBackendUrl in ledger-button-core).
function backendUrl(environment: string): string {
  return environment === "staging"
    ? "https://ledgerb.api.ledger-test.com"
    : "https://ledgerb.api.ledger.com";
}

async function fetchFee(
  url: string,
  apiKey: string,
  network: string,
): Promise<XrplFee> {
  const response = await fetch(`${url}/broadcast`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Ledger-client-origin": apiKey,
      "X-Ledger-Domain": "ledger-button-domain",
    },
    body: JSON.stringify({
      blockchain: { name: "xrp", chainId: network },
      rpc: { method: "server_info", params: [{ ledger_index: "current" }] },
    }),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const { result } = await response.json();
  if (result?.status !== "success") {
    throw new Error(
      result?.error_message ?? result?.error ?? "server_info failed",
    );
  }
  const baseFee = Math.round(
    result.info.validated_ledger.base_fee_xrp * DROPS_PER_XRP,
  );
  const loadFactor = Number(result.info.load_factor ?? 1);
  return {
    openLedgerFee: Math.ceil(baseFee * loadFactor),
    baseFee,
    loadFactor,
    updatedAt: new Date(),
  };
}

export function useXrplFee(network: string | null, enabled: boolean) {
  const { config } = useProviders();
  const url = backendUrl(config.environment);
  const [state, setState] = useState<FeeState>({ loading: false });
  const [secondsLeft, setSecondsLeft] = useState(REFRESH_SECONDS);
  const active = enabled && network !== null;

  const refresh = useCallback(async () => {
    if (network === null) return;
    setState((previous) => ({ ...previous, loading: true }));
    try {
      setState({
        fee: await fetchFee(url, config.apiKey, network),
        loading: false,
      });
    } catch (error) {
      setState((previous) => ({
        ...previous,
        loading: false,
        error: error instanceof Error ? error.message : String(error),
      }));
    }
  }, [url, config.apiKey, network]);

  const refreshNow = useCallback(() => {
    setSecondsLeft(REFRESH_SECONDS);
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!active) return;
    refreshNow();
    const timer = setInterval(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearInterval(timer);
  }, [active, refreshNow]);

  useEffect(() => {
    if (active && secondsLeft <= 0) refreshNow();
  }, [active, secondsLeft, refreshNow]);

  return {
    ...state,
    available: network !== null,
    secondsLeft,
    refresh: refreshNow,
  };
}
