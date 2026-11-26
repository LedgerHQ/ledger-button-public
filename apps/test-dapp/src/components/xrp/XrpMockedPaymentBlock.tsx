"use client";

import { useState } from "react";
import { Button } from "@ledgerhq/lumen-ui-react";

import type { KnownXrpAccount } from "./useKnownXrpAccounts";
import { XrpKnownAccountsPicker } from "./XrpKnownAccountsPicker";
import { type PaymentValues } from "./xrpPayment";

const INPUT_CLASS =
  "border border-muted rounded-lg bg-canvas px-12 py-8 body-2 text-base w-full font-mono";

const SUCCESS_AMOUNT_DROPS = "1";
// 99,999,999,999 XRP: valid (under the 100B XRP cap) but held by no one,
// so the ledger applies it as tecUNFUNDED_PAYMENT.
const FAILED_AMOUNT_DROPS = "99999999999000000";

interface XrpMockedPaymentBlockProps {
  address: string | null;
  isBusy: boolean;
  knownAccounts: KnownXrpAccount[];
  onRefreshAccounts: () => void;
  onSignAndSubmitQueued: (values: PaymentValues) => void;
}

export function XrpMockedPaymentBlock({
  address,
  isBusy,
  knownAccounts,
  onRefreshAccounts,
  onSignAndSubmitQueued,
}: XrpMockedPaymentBlockProps) {
  const [destination, setDestination] = useState("");
  const trimmed = destination.trim();
  const isOwnAddress = trimmed === address;
  const disabled = !address || isBusy || trimmed === "" || isOwnAddress;

  return (
    <div className="border-muted bg-canvas rounded-lg border p-20">
      <span className="body-2-semi-bold text-muted mb-12 block uppercase">
        Mocked payment
      </span>
      <p className="body-2 text-muted mb-14">
        The payment is broadcast for real, but the node&apos;s submit answer is
        rewritten to terQUEUED so the transaction looks queued. Ledger Button
        then tracks it as pending and checks the account history every 10 s
        until it shows the real outcome.
      </p>
      <ul className="body-2 text-muted mb-14 list-disc pl-20">
        <li>Queued + success: sends 1 drop, to an activated account.</li>
        <li>
          Queued + failed: sends 99,999,999,999 XRP, which no one holds
          (tecUNFUNDED_PAYMENT, fee charged).
        </li>
      </ul>

      <label className="body-2 text-muted mb-4 block">Destination</label>
      <input
        className={INPUT_CLASS}
        value={destination}
        placeholder="r..."
        onChange={(event) => setDestination(event.target.value)}
      />
      <XrpKnownAccountsPicker
        accounts={knownAccounts}
        selected={trimmed}
        onPick={setDestination}
        onRefresh={onRefreshAccounts}
      />
      {isOwnAddress && (
        <p className="body-2 text-error mt-4">
          The destination must differ from your own address: XRPL rejects a
          payment to yourself (temREDUNDANT).
        </p>
      )}

      <div className="mt-16 flex gap-12">
        <Button
          appearance="gray"
          size="md"
          disabled={disabled}
          onClick={() =>
            onSignAndSubmitQueued({
              destination: trimmed,
              amountDrops: SUCCESS_AMOUNT_DROPS,
            })
          }
        >
          Sign &amp; submit (queued + success)
        </Button>
        <Button
          appearance="gray"
          size="md"
          disabled={disabled}
          onClick={() =>
            onSignAndSubmitQueued({
              destination: trimmed,
              amountDrops: FAILED_AMOUNT_DROPS,
            })
          }
        >
          Sign &amp; submit (queued + failed)
        </Button>
      </div>
    </div>
  );
}
