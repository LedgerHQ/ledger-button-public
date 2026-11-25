"use client";

import { useState } from "react";
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTrigger,
  TextInput,
} from "@ledgerhq/lumen-ui-react";
import { Settings } from "@ledgerhq/lumen-ui-react/symbols";

const DEFAULT_AMOUNT_DROPS = "1";

const DROPS_PER_XRP = 1_000_000n;
const XRP_AMOUNT = /^(\d+)(?:\.(\d{1,6}))?$/;

function xrpToDrops(xrp: string): string | undefined {
  const match = XRP_AMOUNT.exec(xrp.trim());
  if (!match) return undefined;
  const [, whole, fraction = ""] = match;
  const drops = BigInt(whole) * DROPS_PER_XRP + BigInt(fraction.padEnd(6, "0"));
  return drops > 0n ? drops.toString() : undefined;
}

function dropsToXrp(drops: string): string {
  const value = BigInt(drops);
  const whole = value / DROPS_PER_XRP;
  const fraction = (value % DROPS_PER_XRP)
    .toString()
    .padStart(6, "0")
    .replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole.toString();
}

export type PaymentSettings = {
  amountDrops: string;
  feeDrops: string;
};

export const DEFAULT_PAYMENT_SETTINGS: PaymentSettings = {
  amountDrops: DEFAULT_AMOUNT_DROPS,
  feeDrops: "",
};

const DROPS = /^\d+$/;

interface XrpAmountDialogProps {
  settings: PaymentSettings;
  disabled?: boolean;
  onChange: (settings: PaymentSettings) => void;
}

export function XrpAmountDialog({
  settings,
  disabled,
  onChange,
}: XrpAmountDialogProps) {
  const [open, setOpen] = useState(false);
  const [xrp, setXrp] = useState(() => dropsToXrp(settings.amountDrops));
  const [fee, setFee] = useState(settings.feeDrops);
  const drops = xrpToDrops(xrp);
  const feeDrops = fee.trim();
  const feeValid =
    feeDrops === "" || (DROPS.test(feeDrops) && BigInt(feeDrops) > 0n);

  const handleOpenChange = (next: boolean) => {
    if (next) {
      setXrp(dropsToXrp(settings.amountDrops));
      setFee(settings.feeDrops);
    }
    setOpen(next);
  };

  const apply = (next: PaymentSettings) => {
    onChange(next);
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          appearance="no-background"
          size="md"
          disabled={disabled}
          aria-label="Payment settings"
        >
          <Settings size={20} />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader
          title="Payment settings"
          description="Used by Sign and Sign & submit"
        />
        <DialogBody className="space-y-8">
          <TextInput
            label="Amount (XRP)"
            type="text"
            inputMode="decimal"
            value={xrp}
            onChange={(event) => setXrp(event.target.value)}
          />
          <p className={`body-2 ${drops ? "text-muted" : "text-error"}`}>
            {drops
              ? `= ${drops} drops`
              : "Enter a positive amount with at most 6 decimals"}
          </p>
          <TextInput
            label="Fee (drops)"
            type="text"
            inputMode="numeric"
            placeholder="Auto"
            value={fee}
            onChange={(event) => setFee(event.target.value)}
          />
          <p className={`body-2 ${feeValid ? "text-muted" : "text-error"}`}>
            {!feeValid
              ? "Enter a positive whole number of drops, or leave empty"
              : feeDrops === ""
                ? "Empty: autofilled from the network"
                : "Below 10: refused (tel*). Below the open ledger cost: queued (terQUEUED)."}
          </p>
        </DialogBody>
        <DialogFooter>
          <Button
            appearance="gray"
            size="md"
            onClick={() => apply(DEFAULT_PAYMENT_SETTINGS)}
          >
            Reset
          </Button>
          <Button
            appearance="accent"
            size="md"
            disabled={!drops || !feeValid}
            onClick={() => drops && apply({ amountDrops: drops, feeDrops })}
          >
            Set
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
