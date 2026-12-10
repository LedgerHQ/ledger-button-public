import {
  DeviceActionStatus,
  UserInteractionRequired,
} from "@ledgerhq/device-management-kit";
import {
  type SignFlowStatus,
  UserRejectedTransactionError,
} from "@ledgerhq/ledger-wallet-provider-core";
import { lastValueFrom, type Observable, of, toArray } from "rxjs";
import { beforeEach, describe, expect, it, type Mock, vi } from "vitest";

import {
  createMockCoreFacade,
  XRP_TEST_ACCOUNT,
  XRP_TEST_BLOCKCHAIN_CONFIG,
} from "../__mocks__/coreFacadeMock";
import { SignXrpTransactionFlowDeviceAction } from "../device-action/SignXrpTransactionFlowDeviceAction";
import { SignXrpTransactionFlowDAStep } from "../device-action/SignXrpTransactionFlowDeviceActionTypes";
import type { XrpTransaction } from "../model/XrpTransaction";
import type { BuildXrpContextModule } from "./BuildXrpContextModule";
import { SignXrpTransaction } from "./SignXrpTransaction";

vi.mock("../device-action/SignXrpTransactionFlowDeviceAction", () => ({
  SignXrpTransactionFlowDeviceAction: vi.fn(function (args: unknown) {
    return { args };
  }),
}));

const PUBLIC_KEY =
  "03430ce12840c76b40f778c7900dc706cedaf6073947a1437179ef8bd402f871af";
const DER_SIGNATURE = new Uint8Array([0x30, 0x45, 0x02, 0x21]);
const CONTEXT_MODULE = { id: "xrp-context-module" };

const PAYMENT: XrpTransaction = {
  TransactionType: "Payment",
  Destination: "rQruxtzFbPR2JgBp47FEbh4pAyYDStcLJH",
  Amount: "1000000",
};

const SIGN_PENDING_STATE = {
  status: DeviceActionStatus.Pending,
  intermediateValue: {
    requiredUserInteraction: UserInteractionRequired.SignTransaction,
    step: SignXrpTransactionFlowDAStep.SIGN,
    signFlowStatus: {
      signType: "transaction",
      status: "user-interaction-needed",
      interaction: UserInteractionRequired.SignTransaction,
    },
  },
};

const COMPLETED_STATE = {
  status: DeviceActionStatus.Completed,
  output: { signature: DER_SIGNATURE, signingPubKey: PUBLIC_KEY },
};

// Each autofill read answers with the next value of its list: a retry sees a
// moved ledger, a new load and a next Sequence.
function setup(states: unknown[] = [COMPLETED_STATE]) {
  const dmk = {
    executeDeviceAction: vi.fn(() => ({
      observable: of(...states),
      cancel: vi.fn(),
    })),
  };
  const core = createMockCoreFacade({
    getDeviceSession: vi.fn(() => ({
      dmk: dmk as never,
      sessionId: "session-id",
      isConnected: true,
    })),
  });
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
  };
  vi.mocked(core.broadcastRPC).mockImplementation(async (rpc) => {
    const { method } = rpc as { method: string };
    const list = replies[method];
    return { result: list.length > 1 ? list.shift() : list[0] } as never;
  });
  const useCase = new SignXrpTransaction(core, XRP_TEST_BLOCKCHAIN_CONFIG, {
    execute: vi.fn(() => CONTEXT_MODULE),
  } as unknown as BuildXrpContextModule);
  return { core, dmk, useCase };
}

const run = (execute: () => Observable<SignFlowStatus>) =>
  lastValueFrom(execute().pipe(toArray()));

const deviceTransaction = () =>
  (SignXrpTransactionFlowDeviceAction as Mock).mock.lastCall?.[0].input
    .transaction;

describe("SignXrpTransaction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("runs the flow device action on the autofilled transaction", async () => {
    const { useCase, dmk, core } = setup();

    await run(useCase.execute(PAYMENT, XRP_TEST_ACCOUNT, "0"));

    expect(SignXrpTransactionFlowDeviceAction as Mock).toHaveBeenCalledWith({
      input: expect.objectContaining({
        derivationPath: "44'/144'/0'/0/0",
        transaction: {
          ...PAYMENT,
          Sequence: 7,
          Fee: "10",
          LastLedgerSequence: 120,
        },
        expectedAddress: XRP_TEST_ACCOUNT.freshAddress,
        contextModule: CONTEXT_MODULE,
      }),
      inspect: false,
    });
    expect(dmk.executeDeviceAction).toHaveBeenCalledWith(
      expect.objectContaining({ sessionId: "session-id" }),
    );
    expect(core.trackTransactionStarted).toHaveBeenCalledWith("xrp");
  });

  it("forwards pending statuses and ends with the signed transaction, without submitting it", async () => {
    const { useCase, core } = setup([SIGN_PENDING_STATE, COMPLETED_STATE]);

    const statuses = await run(useCase.execute(PAYMENT, XRP_TEST_ACCOUNT, "0"));

    expect(statuses).toEqual([
      SIGN_PENDING_STATE.intermediateValue.signFlowStatus,
      {
        signType: "transaction",
        status: "success",
        data: {
          signedXrpTransaction: {
            tx_blob: expect.any(String),
            hash: expect.stringMatching(/^[0-9A-F]{64}$/),
            signature: expect.any(String),
          },
          unsignedRawTransaction: expect.any(Uint8Array),
        },
      },
    ]);
    expect(core.broadcastRPC).not.toHaveBeenCalledWith(
      expect.objectContaining({ method: "submit" }),
      expect.anything(),
    );
  });

  it("autofills again on retry, with a fresh fee and deadline but the first Sequence", async () => {
    const { useCase } = setup();
    const execute = useCase.execute(PAYMENT, XRP_TEST_ACCOUNT, "0");

    await run(execute);
    await run(execute);

    expect(deviceTransaction()).toEqual({
      ...PAYMENT,
      Sequence: 7,
      Fee: "20",
      LastLedgerSequence: 150,
    });
  });

  it("keeps a Sequence set by the dApp", async () => {
    const { useCase, core } = setup();

    await run(
      useCase.execute({ ...PAYMENT, Sequence: 42 }, XRP_TEST_ACCOUNT, "0"),
    );

    expect(deviceTransaction()).toMatchObject({ Sequence: 42 });
    expect(core.broadcastRPC).not.toHaveBeenCalledWith(
      expect.objectContaining({ method: "account_info" }),
      expect.anything(),
    );
  });

  it("reports an autofill failure as an error status, without signing", async () => {
    const { useCase, core, dmk } = setup();
    vi.mocked(core.broadcastRPC).mockRejectedValue(new Error("down"));

    const statuses = await run(useCase.execute(PAYMENT, XRP_TEST_ACCOUNT, "0"));

    expect(statuses).toEqual([
      expect.objectContaining({
        status: "error",
        error: expect.objectContaining({ code: "AUTOFILL_FAILED" }),
      }),
    ]);
    expect(dmk.executeDeviceAction).not.toHaveBeenCalled();
  });

  it("maps a rejection on the device to UserRejectedTransactionError", async () => {
    const { useCase } = setup([
      { status: DeviceActionStatus.Error, error: { errorCode: "6985" } },
    ]);

    const statuses = await run(useCase.execute(PAYMENT, XRP_TEST_ACCOUNT, "0"));

    expect(statuses).toEqual([
      expect.objectContaining({
        status: "error",
        error: expect.any(UserRejectedTransactionError),
      }),
    ]);
  });
});
