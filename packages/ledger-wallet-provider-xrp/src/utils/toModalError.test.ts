import { BroadcastTransactionRejectedError } from "@ledgerhq/ledger-wallet-provider-core";
import { describe, expect, it } from "vitest";

import {
  XrpSubmitFailedError,
  XrpTransactionFailedError,
} from "../model/XrpApiError";
import { toModalError } from "./toModalError";

describe("toModalError", () => {
  it("turns a node refusal into a rejected transaction with the node's message", () => {
    const error = new XrpTransactionFailedError(
      "ABC",
      "tecUNFUNDED_PAYMENT: Insufficient XRP balance to send.",
      "tecUNFUNDED_PAYMENT",
      "Insufficient XRP balance to send.",
    );

    const shown = toModalError(error);

    expect(shown).toBeInstanceOf(BroadcastTransactionRejectedError);
    expect(shown).toMatchObject({
      context: { reason: "Insufficient XRP balance to send." },
    });
  });

  it("falls back to the result code when the node gave no message", () => {
    const shown = toModalError(
      new XrpSubmitFailedError("tefPAST_SEQ", "tefPAST_SEQ"),
    );

    expect(shown).toMatchObject({ context: { reason: "tefPAST_SEQ" } });
  });

  it("leaves errors without a node result untouched", () => {
    const requestError = XrpSubmitFailedError.requestFailed(new Error("down"));
    const other = new Error("device locked");

    expect(toModalError(requestError)).toBe(requestError);
    expect(toModalError(other)).toBe(other);
  });
});
