"use client";

import { useState } from "react";
import { Button } from "@ledgerhq/lumen-ui-react";

import type { KnownXrpAccount } from "./useKnownXrpAccounts";
import { XrpKnownAccountsPicker } from "./XrpKnownAccountsPicker";
import { type PaymentValues } from "./xrpPayment";

// 99,999,999,999 XRP: valid (under the 100B XRP cap) but held by no one, so
// the ledger applies it as tecUNFUNDED_PAYMENT.
const FAILED_AMOUNT_DROPS = "99999999999000000";

const INPUT_CLASS =
  "border border-muted rounded-lg bg-canvas px-12 py-8 body-2 text-base w-full font-mono";

interface XrpActionsBlockProps {
  address: string | null;
  isBusy: boolean;
  knownAccounts: KnownXrpAccount[];
  onSign: (values: PaymentValues) => void;
  onSignMessage: (message: string) => void;
  onSignAndSubmit: (values: PaymentValues) => void;
  onSignAndSubmitFailed: (values: PaymentValues) => void;
}

export function XrpActionsBlock({
  address,
  isBusy,
  knownAccounts,
  onSign,
  onSignMessage,
  onSignAndSubmit,
  onSignAndSubmitFailed,
}: XrpActionsBlockProps) {
  const [destination, setDestination] = useState("");
  const [amountDrops, setAmountDrops] = useState("1");
  const [message, setMessage] = useState("Hello from Ledger Button");

  const values: PaymentValues = {
    destination: destination.trim(),
    amountDrops,
  };
  const disabled = !address || isBusy;
  // XRPL rejects a Payment to its own sender with temREDUNDANT.
  const isOwnAddress = values.destination === address;
  const paymentDisabled = disabled || values.destination === "" || isOwnAddress;

  return (
    <>
      <div className="border-muted bg-canvas rounded-lg border p-20">
        <span className="body-2-semi-bold text-muted mb-12 block uppercase">
          Payment
        </span>

        <label className="body-2 text-muted mb-4 block">Destination</label>
        <input
          className={INPUT_CLASS}
          value={destination}
          placeholder="r..."
          onChange={(event) => setDestination(event.target.value)}
        />
        <XrpKnownAccountsPicker
          accounts={knownAccounts}
          selected={destination.trim()}
          onPick={setDestination}
        />
        {isOwnAddress && (
          <p className="body-2 text-error mt-4">
            The destination must differ from your own address: XRPL rejects a
            payment to yourself (temREDUNDANT).
          </p>
        )}

        <label className="body-2 text-muted mt-12 mb-4 block">
          Amount (drops, 1 XRP = 1,000,000)
        </label>
        <input
          className={INPUT_CLASS}
          value={amountDrops}
          inputMode="numeric"
          onChange={(event) => setAmountDrops(event.target.value)}
        />

        <div className="mt-16 flex gap-12">
          <Button
            appearance="accent"
            size="md"
            disabled={paymentDisabled}
            onClick={() => onSign(values)}
          >
            Sign
          </Button>
          <Button
            appearance="accent"
            size="md"
            disabled={paymentDisabled}
            onClick={() => onSignAndSubmit(values)}
          >
            Sign &amp; submit
          </Button>
          <Button
            appearance="red"
            size="md"
            disabled={paymentDisabled}
            onClick={() =>
              onSignAndSubmitFailed({
                destination: values.destination,
                amountDrops: FAILED_AMOUNT_DROPS,
              })
            }
          >
            Sign &amp; submit (failed)
          </Button>
        </div>
        <p className="body-2 text-muted mt-12">
          &quot;Sign &amp; submit (failed)&quot; tests a tecUNFUNDED_PAYMENT
          response by sending 99,999,999,999 XRP - do at your own risk.
        </p>
      </div>

      <div className="border-muted bg-canvas rounded-lg border p-20">
        <span className="body-2-semi-bold text-muted mb-12 block uppercase">
          Sign message
        </span>
        <p className="body-2 text-muted mb-14">
          XRPL has no message signing: the device signs a non-submittable
          AccountSet that carries the message in a Memo.
        </p>
        <input
          className={INPUT_CLASS}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
        />
        <div className="mt-16">
          <Button
            appearance="accent"
            size="md"
            disabled={disabled || message === ""}
            onClick={() => onSignMessage(message)}
          >
            Sign message
          </Button>
        </div>
      </div>
    </>
  );
}
