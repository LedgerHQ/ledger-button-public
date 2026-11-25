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

export const DEFAULT_AMOUNT_DROPS = "1";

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

interface XrpAmountDialogProps {
  amountDrops: string;
  disabled?: boolean;
  onChange: (amountDrops: string) => void;
}

export function XrpAmountDialog({
  amountDrops,
  disabled,
  onChange,
}: XrpAmountDialogProps) {
  const [open, setOpen] = useState(false);
  const [xrp, setXrp] = useState(() => dropsToXrp(amountDrops));
  const drops = xrpToDrops(xrp);

  const handleOpenChange = (next: boolean) => {
    if (next) setXrp(dropsToXrp(amountDrops));
    setOpen(next);
  };

  const apply = (nextDrops: string) => {
    onChange(nextDrops);
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          appearance="no-background"
          size="md"
          disabled={disabled}
          aria-label="Payment amount settings"
        >
          <Settings size={20} />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader
          title="Payment amount"
          description="Amount sent by Sign and Sign & submit"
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
        </DialogBody>
        <DialogFooter>
          <Button
            appearance="gray"
            size="md"
            onClick={() => apply(DEFAULT_AMOUNT_DROPS)}
          >
            Reset
          </Button>
          <Button
            appearance="accent"
            size="md"
            disabled={!drops}
            onClick={() => drops && apply(drops)}
          >
            Set
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
