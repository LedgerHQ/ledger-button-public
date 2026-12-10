/**
 * @vitest-environment jsdom
 */

import type { PendingTransaction } from "@ledgerhq/ledger-wallet-provider-core";
import { BehaviorSubject, of } from "rxjs";
import { afterEach, describe, expect, it, vi } from "vitest";

// jsdom cannot run the badge animations: finish them at once.
vi.mock("./floating-button-badge-animation", () => ({
  FloatingButtonBadgeAnimation: class {
    growIn = vi.fn(async () => undefined);
    shrinkOut = vi.fn(async () => undefined);
    cancel = vi.fn();
  },
}));

import "./ledger-floating-button";

import type { CoreContext } from "../../../context/core-context";
import type { LedgerFloatingButton } from "./ledger-floating-button";

const account = { freshAddress: "rXrp111", currencyId: "ripple" };

const pendingTx = {
  hash: "H",
  chainId: 0,
  address: account.freshAddress,
  timestamp: "2026-11-26T10:00:00.000Z",
  type: "sent",
  ticker: "XRP",
  currencyName: "XRP",
  ledgerId: account.currencyId,
} as PendingTransaction;

async function settle(el: LedgerFloatingButton): Promise<void> {
  for (let i = 0; i < 10; i++) {
    await el.updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

async function mountWithPending(state: "validated" | "failed") {
  const pending = new BehaviorSubject<PendingTransaction[]>([]);
  const core = {
    observeContext: vi.fn().mockReturnValue(
      new BehaviorSubject({
        activeFamily: "xrp",
        selectedAccounts: new Map([["xrp", account]]),
      }),
    ),
    observePendingTransactions: vi.fn().mockReturnValue(pending),
    getActiveSelectedAccount: vi.fn().mockReturnValue(account),
    observeBroadcastedTransaction: vi
      .fn()
      .mockReturnValue(of({ hash: "H", state })),
  } as unknown as CoreContext;

  const el = document.createElement(
    "ledger-floating-button",
  ) as LedgerFloatingButton;
  el.core = core;
  document.body.appendChild(el);
  await settle(el);

  pending.next([pendingTx]);
  await settle(el);
  pending.next([]);
  await settle(el);
  return el;
}

function badge(el: LedgerFloatingButton) {
  return el.shadowRoot?.querySelector("ledger-floating-button-badge") as
    (HTMLElement & { variant: string }) | null;
}

function tooltip(el: LedgerFloatingButton) {
  return el.shadowRoot?.querySelector("ledger-tooltip") as
    (HTMLElement & { content: string }) | null;
}

describe("ledger-floating-button", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("shows a red cross and a failure message when the transaction failed on chain", async () => {
    const el = await mountWithPending("failed");

    expect(badge(el)?.getAttribute("variant")).toBe("failed");
    expect(tooltip(el)?.content).toBe("1 transaction has failed");
  });

  it("shows a check and a validation message when the transaction succeeded", async () => {
    const el = await mountWithPending("validated");

    expect(badge(el)?.getAttribute("variant")).toBe("validated");
    expect(tooltip(el)?.content).toBe("1 transaction has been validated");
  });
});
