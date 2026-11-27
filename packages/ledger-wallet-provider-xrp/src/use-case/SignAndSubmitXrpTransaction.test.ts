import type { SignFlowStatus } from "@ledgerhq/ledger-wallet-provider-core";
import { lastValueFrom, type Observable, of, toArray } from "rxjs";
import { describe, expect, it, vi } from "vitest";

import {
  createMockCoreFacade,
  XRP_TEST_ACCOUNT,
} from "../__mocks__/coreFacadeMock";
import type { XrpTransaction } from "../model/XrpTransaction";
import type { AutofillAndSignXrpTransaction } from "./AutofillAndSignXrpTransaction";
import { SignAndSubmitXrpTransaction } from "./SignAndSubmitXrpTransaction";

const PAYMENT: XrpTransaction = {
  TransactionType: "Payment",
  Destination: "rQruxtzFbPR2JgBp47FEbh4pAyYDStcLJH",
  Amount: "1000000",
};

const RAW = new Uint8Array([0x12, 0x00, 0x00]);

const SIGNED = { tx_blob: "BLOB", hash: "HASH", signature: "SIG" };

const signed: SignFlowStatus = {
  signType: "transaction",
  status: "success",
  data: {
    signedXrpTransaction: SIGNED,
    rawTransaction: RAW,
  } as never,
};

function setup(
  signStatus: SignFlowStatus = signed,
  engineResult = "tesSUCCESS",
) {
  const core = createMockCoreFacade();
  vi.mocked(core.broadcastRPC).mockResolvedValue({
    result: { status: "success", engine_result: engineResult },
  } as never);
  const autofillAndSign = {
    execute: vi.fn(() => () => of(signStatus)),
  } as unknown as AutofillAndSignXrpTransaction;
  const useCase = new SignAndSubmitXrpTransaction(core, autofillAndSign);
  return { core, autofillAndSign, useCase };
}

const run = (execute: () => Observable<SignFlowStatus>) =>
  lastValueFrom(execute().pipe(toArray()));

describe("SignAndSubmitXrpTransaction", () => {
  it("submits the signed transaction, ends with the broadcast result and tracks it", async () => {
    const { useCase, core } = setup();

    const statuses = await run(useCase.execute(PAYMENT, XRP_TEST_ACCOUNT, "0"));

    expect(core.broadcastRPC).toHaveBeenCalledWith(
      { method: "submit", params: [{ tx_blob: "BLOB" }] },
      { name: "xrp", chainId: "0" },
    );
    expect(statuses.at(-1)).toMatchObject({
      status: "success",
      data: {
        hash: "HASH",
        signedRawTransaction: "BLOB",
        rawTransaction: RAW,
      },
    });
    expect(core.trackTransactionCompleted).toHaveBeenCalledWith(
      expect.objectContaining({
        family: "xrp",
        transactionHash: "HASH",
        unsignedTransaction: RAW,
        recipientAddress: PAYMENT.Destination,
      }),
    );
  });

  it("signs through the same attempt on retry, so the first Sequence is kept", async () => {
    const { useCase, autofillAndSign } = setup();
    const execute = useCase.execute(PAYMENT, XRP_TEST_ACCOUNT, "0");

    await run(execute);
    await run(execute);

    expect(autofillAndSign.execute).toHaveBeenCalledOnce();
  });

  it("reports a rejected submit as an error status, without tracking it", async () => {
    const { useCase, core } = setup(signed, "tecUNFUNDED_PAYMENT");

    const statuses = await run(useCase.execute(PAYMENT, XRP_TEST_ACCOUNT, "0"));

    expect(statuses.at(-1)).toMatchObject({
      status: "error",
      error: expect.objectContaining({
        code: "TRANSACTION_FAILED",
        hash: "HASH",
      }),
    });
    expect(core.trackTransactionCompleted).not.toHaveBeenCalled();
  });

  it("passes a signing error through without submitting", async () => {
    const deviceError: SignFlowStatus = {
      signType: "transaction",
      status: "error",
      error: new Error("rejected on device"),
    };
    const { useCase, core } = setup(deviceError);

    const statuses = await run(useCase.execute(PAYMENT, XRP_TEST_ACCOUNT, "0"));

    expect(statuses).toEqual([deviceError]);
    expect(core.broadcastRPC).not.toHaveBeenCalled();
  });
});
