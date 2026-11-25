"use client";

import { useState } from "react";
import { Button } from "@ledgerhq/lumen-ui-react";

import { useXrplFee } from "./useXrplFee";
import { DEFAULT_PAYMENT_SETTINGS, XrpAmountDialog } from "./XrpAmountDialog";
import { type PaymentValues } from "./xrpPayment";

const INPUT_CLASS =
  "border border-muted rounded-lg bg-canvas px-12 py-8 body-2 text-base w-full font-mono";

interface XrpActionsBlockProps {
  address: string | null;
  network: string | null;
  isBusy: boolean;
  onSign: (values: PaymentValues) => void;
  onSignMessage: (message: string) => void;
  onSignAndSubmit: (values: PaymentValues) => void;
}

export function XrpActionsBlock({
  address,
  network,
  isBusy,
  onSign,
  onSignMessage,
  onSignAndSubmit,
}: XrpActionsBlockProps) {
  const [destination, setDestination] = useState("");
  const [settings, setSettings] = useState(DEFAULT_PAYMENT_SETTINGS);
  const { amountDrops, feeDrops } = settings;
  const nodeFee = useXrplFee(network, feeDrops !== "");
  const [message, setMessage] = useState("Hello from Ledger Button");

  const values: PaymentValues = {
    destination: destination.trim(),
    amountDrops,
    feeDrops: feeDrops || undefined,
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
        {isOwnAddress && (
          <p className="body-2 text-error mt-4">
            The destination must differ from your own address: XRPL rejects a
            payment to yourself (temREDUNDANT).
          </p>
        )}

        <p className="body-2 text-muted mt-12">
          Amount:{" "}
          <span className="text-base">
            {amountDrops} {amountDrops === "1" ? "drop" : "drops"}
          </span>
          {" · "}Fee:{" "}
          <span className="text-base">
            {feeDrops ? `${feeDrops} drops` : "auto"}
          </span>
          {feeDrops && nodeFee.available && (
            <>
              {" · "}Node fee:{" "}
              <span className="text-base">
                {nodeFee.fee ? `${nodeFee.fee.openLedgerFee} drops` : "…"}
              </span>
              {!nodeFee.loading && (
                <span className="text-muted">
                  {" "}
                  · refreshing in {nodeFee.secondsLeft}s
                </span>
              )}{" "}
              (
              <button
                type="button"
                className="text-muted underline"
                disabled={nodeFee.loading}
                onClick={() => void nodeFee.refresh()}
              >
                {nodeFee.loading ? "refreshing…" : "refresh now"}
              </button>
              )
              {nodeFee.error && (
                <span className="text-error"> ({nodeFee.error})</span>
              )}
            </>
          )}
        </p>

        <div className="mt-16 flex items-center gap-12">
          <Button
            appearance="accent"
            size="md"
            disabled={paymentDisabled}
            onClick={() => onSign(values)}
          >
            Sign
          </Button>
          <Button
            appearance="red"
            size="md"
            disabled={paymentDisabled}
            onClick={() => onSignAndSubmit(values)}
          >
            Sign &amp; submit
          </Button>
          <XrpAmountDialog
            settings={settings}
            disabled={isBusy}
            onChange={setSettings}
          />
        </div>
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
