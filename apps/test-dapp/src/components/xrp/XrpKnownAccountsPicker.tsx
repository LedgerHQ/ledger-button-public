"use client";

import { Button } from "@ledgerhq/lumen-ui-react";

import type { KnownXrpAccount } from "./useKnownXrpAccounts";

interface XrpKnownAccountsPickerProps {
  accounts: KnownXrpAccount[];
  selected: string;
  onPick: (address: string) => void;
  onRefresh: () => void;
}

function shorten(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function XrpKnownAccountsPicker({
  accounts,
  selected,
  onPick,
  onRefresh,
}: XrpKnownAccountsPickerProps) {
  if (accounts.length === 0) {
    return (
      <p className="body-2 text-muted mt-4">
        Switch accounts in Ledger Button to list them here as destinations.
      </p>
    );
  }

  return (
    <div className="mt-8 flex flex-wrap items-center gap-8">
      {accounts.map(({ address, balance }) => (
        <Button
          key={address}
          appearance={address === selected ? "accent" : "gray"}
          size="sm"
          onClick={() => onPick(address)}
        >
          {shorten(address)} · {balance ?? "…"}
        </Button>
      ))}
      <button
        type="button"
        className="body-2 text-muted underline"
        onClick={onRefresh}
      >
        refresh
      </button>
    </div>
  );
}
