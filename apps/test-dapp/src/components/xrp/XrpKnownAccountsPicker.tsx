"use client";

import { Button } from "@ledgerhq/lumen-ui-react";

import { formatXrpBalance, type KnownXrpAccount } from "./useKnownXrpAccounts";

interface XrpKnownAccountsPickerProps {
  accounts: KnownXrpAccount[];
  selected: string;
  onPick: (address: string) => void;
}

function shorten(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function XrpKnownAccountsPicker({
  accounts,
  selected,
  onPick,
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
          appearance={address === selected ? "gray" : "transparent"}
          size="sm"
          onClick={() => onPick(address)}
        >
          {shorten(address)} · {formatXrpBalance(balance, 1)}
        </Button>
      ))}
    </div>
  );
}
