import type { SignFlowStatus } from "@ledgerhq/ledger-wallet-provider-core";
import { lastValueFrom, type Observable, of, toArray } from "rxjs";
import { describe, expect, it, vi } from "vitest";

import {
  createMockCoreFacade,
  XRP_TEST_ACCOUNT,
} from "../__mocks__/coreFacadeMock";
import type { XrpTransaction } from "../model/XrpTransaction";
import type { SignXrpTransaction } from "./SignXrpTransaction";
import { XrpTransactionSigner } from "./XrpTransactionSigner";

const PUBLIC_KEY =
  "03430ce12840c76b40f778c7900dc706cedaf6073947a1437179ef8bd402f871af";

const PAYMENT: XrpTransaction = {
  TransactionType: "Payment",
  Destination: "rQruxtzFbPR2JgBp47FEbh4pAyYDStcLJH",
  Amount: "1000000",
};

const signed: SignFlowStatus = {
  signType: "transaction",
  status: "success",
  data: {
    xrpSignature: new Uint8Array([0x30, 0x45, 0x02, 0x21]),
    signingPubKey: PUBLIC_KEY,
  } as never,
};

// Each autofill read answers with the next value of its list: a retry sees a
// moved ledger, a new load and a next Sequence.
function setup(signStatus: SignFlowStatus = signed) {
  const core = createMockCoreFacade();
  const replies: Record<string, object[]> = {
    account_info: [
      { status: "success", account_data: { Sequence: 7 } },
      { status: "success", account_data: { Sequence: 8 } },
    ],
    server_info: [
      {
        status: "success",
        info: { load_factor: 1, validated_ledger: { base_fee_xrp: 0.00001 } },
      },
      {
        status: "success",
        info: { load_factor: 2, validated_ledger: { base_fee_xrp: 0.00001 } },
      },
    ],
    ledger: [
      { status: "success", ledger_index: 100 },
      { status: "success", ledger_index: 130 },
    ],
    submit: [{ status: "success", engine_result: "tesSUCCESS" }],
  };
  vi.mocked(core.broadcastRPC).mockImplementation(async (rpc) => {
    const { method } = rpc as { method: string };
    const list = replies[method];
    return { result: list.length > 1 ? list.shift() : list[0] } as never;
  });
  const signXrp = {
    execute: vi.fn(() => of(signStatus)),
  } as unknown as SignXrpTransaction;
  const useCase = new XrpTransactionSigner(core, signXrp);
  return { core, signXrp, useCase };
}

const run = (attempt: () => Observable<SignFlowStatus>) =>
  lastValueFrom(attempt().pipe(toArray()));

describe("XrpTransactionSigner", () => {
  it("signs the autofilled transaction and ends with the broadcast result", async () => {
    const { useCase, signXrp, core } = setup();

    const statuses = await run(
      useCase.signAndSubmit(PAYMENT, XRP_TEST_ACCOUNT, "0"),
    );

    expect(signXrp.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        Sequence: 7,
        Fee: "10",
        LastLedgerSequence: 120,
      }),
      XRP_TEST_ACCOUNT,
    );
    expect(statuses.at(-1)).toMatchObject({
      status: "success",
      data: { hash: expect.stringMatching(/^[0-9A-F]{64}$/) },
    });
    expect(core.trackTransactionCompleted).toHaveBeenCalledWith(
      expect.objectContaining({
        family: "xrp",
        recipientAddress: PAYMENT.Destination,
      }),
    );
  });

  it("autofills again on retry, with a fresh fee and deadline but the first Sequence", async () => {
    const { useCase, signXrp } = setup();
    const attempt = useCase.signAndSubmit(PAYMENT, XRP_TEST_ACCOUNT, "0");

    await run(attempt);
    await run(attempt);

    expect(signXrp.execute).toHaveBeenLastCalledWith(
      expect.objectContaining({
        Sequence: 7,
        Fee: "20",
        LastLedgerSequence: 150,
      }),
      XRP_TEST_ACCOUNT,
    );
  });

  it("keeps a Sequence set by the dApp", async () => {
    const { useCase, signXrp, core } = setup();

    await run(
      useCase.signAndSubmit(
        { ...PAYMENT, Sequence: 42 },
        XRP_TEST_ACCOUNT,
        "0",
      ),
    );

    expect(signXrp.execute).toHaveBeenCalledWith(
      expect.objectContaining({ Sequence: 42 }),
      XRP_TEST_ACCOUNT,
    );
    expect(core.broadcastRPC).not.toHaveBeenCalledWith(
      expect.objectContaining({ method: "account_info" }),
      expect.anything(),
    );
  });

  it("reports an autofill failure as an error status", async () => {
    const { useCase, core, signXrp } = setup();
    vi.mocked(core.broadcastRPC).mockRejectedValue(new Error("down"));

    const statuses = await run(
      useCase.signAndSubmit(PAYMENT, XRP_TEST_ACCOUNT, "0"),
    );

    expect(statuses).toEqual([
      expect.objectContaining({
        status: "error",
        error: expect.objectContaining({ code: "AUTOFILL_FAILED" }),
      }),
    ]);
    expect(signXrp.execute).not.toHaveBeenCalled();
  });

  it("passes a device error through without submitting", async () => {
    const deviceError: SignFlowStatus = {
      signType: "transaction",
      status: "error",
      error: new Error("rejected on device"),
    };
    const { useCase, core } = setup(deviceError);

    const statuses = await run(
      useCase.signAndSubmit(PAYMENT, XRP_TEST_ACCOUNT, "0"),
    );

    expect(statuses).toEqual([deviceError]);
    expect(core.broadcastRPC).not.toHaveBeenCalledWith(
      expect.objectContaining({ method: "submit" }),
      expect.anything(),
    );
  });

  it("sign() assembles the signed transaction without submitting it", async () => {
    const { useCase, core } = setup();

    const statuses = await run(useCase.sign(PAYMENT, XRP_TEST_ACCOUNT, "0"));

    expect(statuses.at(-1)).toMatchObject({
      status: "success",
      data: {
        assembledXrpTransaction: {
          hash: expect.stringMatching(/^[0-9A-F]{64}$/),
          tx_blob: expect.any(String),
        },
      },
    });
    expect(core.broadcastRPC).not.toHaveBeenCalledWith(
      expect.objectContaining({ method: "submit" }),
      expect.anything(),
    );
    expect(core.trackTransactionCompleted).not.toHaveBeenCalled();
  });
});
