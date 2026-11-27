"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { XrpAccountInfo } from "@ledgerhq/ledger-wallet-provider-xrp";

import { useProviders } from "../../hooks/useProviders";

const STORAGE_KEY = "test-dapp:xrp-known-accounts";
const DROPS_PER_XRP = 1_000_000;

// Drops, or why there is no balance.
export type XrpBalance = number | "not activated" | "unavailable";

export type KnownXrpAccount = {
  address: string;
  balance?: XrpBalance;
};

export function formatXrpBalance(
  balance: XrpBalance | undefined,
  decimals: number,
): string {
  if (balance === undefined) return "…";
  if (typeof balance === "string") return balance;
  return `${(balance / DROPS_PER_XRP).toFixed(decimals)} XRP`;
}

type StoredAccount = { address: string; network: string };

function readStored(): StoredAccount[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
  } catch {
    return [];
  }
}

function writeStored(accounts: StoredAccount[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(accounts));
  } catch {
    // Private mode or blocked storage: the list just won't persist.
  }
}

// Same backend as the SDK (see Config.getBackendUrl in ledger-button-core).
function backendUrl(environment: string): string {
  return environment === "staging"
    ? "https://ledgerb.api.ledger-test.com"
    : "https://ledgerb.api.ledger.com";
}

async function fetchBalance(
  url: string,
  apiKey: string,
  network: string,
  address: string,
): Promise<XrpBalance> {
  const response = await fetch(`${url}/broadcast`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Ledger-client-origin": apiKey,
      "X-Ledger-Domain": "ledger-button-domain",
    },
    body: JSON.stringify({
      blockchain: { name: "xrp", chainId: network },
      rpc: {
        method: "account_info",
        params: [{ account: address, ledger_index: "current" }],
      },
    }),
  });
  if (!response.ok) return "unavailable";
  const { result } = await response.json();
  if (result?.error === "actNotFound") return "not activated";
  const drops = Number(result?.account_data?.Balance);
  return Number.isFinite(drops) ? drops : "unavailable";
}

// Accounts selected in Ledger Button at least once, on the current network.
export function useKnownXrpAccounts(account: XrpAccountInfo | null) {
  const { config } = useProviders();
  const [stored, setStored] = useState<StoredAccount[]>([]);
  const [balances, setBalances] = useState<Record<string, XrpBalance>>({});

  useEffect(() => {
    const known = readStored();
    const isNew =
      account &&
      !known.some(
        (entry) =>
          entry.address === account.address &&
          entry.network === account.network,
      );
    const next = isNew
      ? [...known, { address: account.address, network: account.network }]
      : known;
    if (isNew) writeStored(next);
    setStored(next);
  }, [account]);

  const others = useMemo(
    () =>
      stored.filter(
        (entry) =>
          account !== null &&
          entry.network === account.network &&
          entry.address !== account.address,
      ),
    [stored, account],
  );

  const refresh = useCallback(async (): Promise<Record<string, XrpBalance>> => {
    if (!account) return {};
    const url = backendUrl(config.environment);
    const addresses = [account.address, ...others.map((o) => o.address)];
    const entries = await Promise.all(
      addresses.map(async (address) => {
        try {
          return [
            address,
            await fetchBalance(url, config.apiKey, account.network, address),
          ] as const;
        } catch {
          return [address, "unavailable" as const] as const;
        }
      }),
    );
    return Object.fromEntries(entries);
  }, [others, account, config.environment, config.apiKey]);

  // A slower refresh from a previous account or network must not win.
  useEffect(() => {
    let current = true;
    setBalances({});
    void refresh().then((next) => current && setBalances(next));
    return () => {
      current = false;
    };
  }, [refresh]);

  const accounts: KnownXrpAccount[] = others.map(({ address }) => ({
    address,
    balance: balances[address],
  }));

  return {
    accounts,
    ownBalance: account ? balances[account.address] : undefined,
  };
}
