"use client";

import { useState } from "react";
import { Button } from "@ledgerhq/lumen-ui-react";

import { DEFAULT_AMOUNT_DROPS, XrpAmountDialog } from "./XrpAmountDialog";
import { type PaymentValues } from "./xrpPayment";

const INPUT_CLASS =
  "border border-muted rounded-lg bg-canvas px-12 py-8 body-2 text-base w-full font-mono";

interface XrpActionsBlockProps {
  address: string | null;
  isBusy: boolean;
  onSign: (values: PaymentValues) => void;
  onSignMessage: (message: string) => void;
  onSignAndSubmit: (values: PaymentValues) => void;
}

export function XrpActionsBlock({
  address,
  isBusy,
  onSign,
  onSignMessage,
  onSignAndSubmit,
}: XrpActionsBlockProps) {
  const [destination, setDestination] = useState("");
  const [amountDrops, setAmountDrops] = useState(DEFAULT_AMOUNT_DROPS);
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
            amountDrops={amountDrops}
            disabled={isBusy}
            onChange={setAmountDrops}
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
