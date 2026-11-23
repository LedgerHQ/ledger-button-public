import type { BroadcastResponse } from "@ledgerhq/ledger-wallet-provider-core";
import { describe, expect, it } from "vitest";

import { XrpApiError } from "../model/XrpApiError";
import { assertSubmitAccepted } from "./xrpSubmitResult";

const HASH = "A".repeat(64);

function submitResponse(result: object): BroadcastResponse {
  return { result } as BroadcastResponse;
}

function rejection(response: BroadcastResponse): XrpApiError {
  try {
    assertSubmitAccepted(response, HASH);
  } catch (error) {
    return error as XrpApiError;
  }
  throw new Error("Expected assertSubmitAccepted to throw");
}

describe("assertSubmitAccepted", () => {
  it.each(["tesSUCCESS", "terQUEUED"])(
    "accepts the preliminary result %s",
    (engine_result) => {
      expect(() =>
        assertSubmitAccepted(
          submitResponse({ status: "success", engine_result }),
          HASH,
        ),
      ).not.toThrow();
    },
  );

  it("accepts a coin-service broadcast response", () => {
    expect(() =>
      assertSubmitAccepted({ transactionIdentifier: "ABC123" }, HASH),
    ).not.toThrow();
  });

  it.each([
    ["temMALFORMED", "Malformed transaction."],
    ["tefPAST_SEQ", "This sequence number has already passed."],
    ["telINSUF_FEE_P", "Fee insufficient."],
    ["terPRE_SEQ", "Missing/inapplicable prior transaction."],
  ])(
    "rejects %s as not applied and keeps the engine result",
    (engine_result, message) => {
      const error = rejection(
        submitResponse({
          status: "success",
          engine_result,
          engine_result_message: message,
        }),
      );

      expect(error).toBeInstanceOf(XrpApiError);
      expect(error.code).toBe("SUBMIT_FAILED");
      expect(error.engineResult).toBe(engine_result);
      expect(error.message).toContain(engine_result);
      expect(error.message).toContain(message);
    },
  );

  it("rejects a tec* result as failed, with the hash and the fee charged", () => {
    const error = rejection(
      submitResponse({
        status: "success",
        engine_result: "tecUNFUNDED_PAYMENT",
        engine_result_message: "Insufficient XRP balance to send.",
      }),
    );

    expect(error).toBeInstanceOf(XrpApiError);
    expect(error).toMatchObject({
      code: "TRANSACTION_FAILED",
      hash: HASH,
      engineResult: "tecUNFUNDED_PAYMENT",
      feeCharged: true,
    });
    expect(error.message).toContain("Insufficient XRP balance to send.");
  });

  it("does not say whether the fee is charged for a non-tec failure", () => {
    const error = rejection(
      submitResponse({ status: "success", engine_result: "tefPAST_SEQ" }),
    );

    expect(error.code).toBe("SUBMIT_FAILED");
    expect(error.feeCharged).toBeUndefined();
  });

  it("rejects a rippled error result", () => {
    const error = rejection(
      submitResponse({
        status: "error",
        error: "invalidParams",
        error_message: "Missing field 'tx_blob'.",
      }),
    );

    expect(error.message).toContain("Missing field 'tx_blob'.");
  });

  it.each([
    ["a result without engine_result", submitResponse({ status: "success" })],
    [
      "a result without status",
      submitResponse({ engine_result: "tesSUCCESS" }),
    ],
    [
      "a JSON-RPC success",
      {
        jsonrpc: "2.0",
        id: 1,
        result: { status: "success", engine_result: "tesSUCCESS" },
      },
    ],
    [
      "a JSON-RPC error",
      {
        jsonrpc: "2.0",
        id: 1,
        error: { code: -32600, message: "Invalid Request" },
      },
    ],
  ])("rejects %s instead of reporting success", (_name, response) => {
    const error = rejection(response);

    expect(error.code).toBe("SUBMIT_FAILED");
    expect(error.engineResult).toBeUndefined();
  });
});
