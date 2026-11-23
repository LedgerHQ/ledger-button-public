import type {
  SignedResults,
  SignFlowStatus,
} from "@ledgerhq/ledger-wallet-provider-core";
import { UserRejectedTransactionError } from "@ledgerhq/ledger-wallet-provider-core";
import { Subject } from "rxjs";
import { describe, expect, it, vi } from "vitest";

import {
  createMockCoreFacade,
  createMockProviderLogger,
} from "../__mocks__/coreFacadeMock";
import { XrpTransactionFailedError } from "../model/XrpApiError";
import { runSignFlow } from "./runSignFlow";

type NavigationIntent = { finish: () => void; retry: () => void };

function startFlow(trackingValue?: string) {
  const core = createMockCoreFacade();
  const status$ = new Subject<SignFlowStatus>();
  const promise = runSignFlow({
    core,
    logger: createMockProviderLogger(),
    runUseCase: () => status$,
    mapResult: (data: SignedResults) => data,
    trackingValue,
  });
  const intent = vi.mocked(core.emitNavigationIntent).mock
    .calls[0]?.[0] as unknown as NavigationIntent;
  return { promise, intent, status$, core };
}

describe("runSignFlow", () => {
  it("rejects when the modal finishes the flow after an error", async () => {
    const { promise, intent, status$ } = startFlow();

    status$.next({
      signType: "transaction",
      status: "error",
      error: new Error("device locked"),
    });
    intent.finish();

    await expect(promise).rejects.toBeInstanceOf(UserRejectedTransactionError);
  });

  it("keeps the result when the modal finishes the flow after a success", async () => {
    const { promise, intent, status$ } = startFlow();
    const data = { xrpSignature: new Uint8Array([1]) } as never;

    status$.next({ signType: "transaction", status: "success", data });
    intent.finish();

    await expect(promise).resolves.toBe(data);
  });

  it("rejects with the submit error when the modal finishes the flow after it", async () => {
    const { promise, intent, status$ } = startFlow();
    const submitError = new XrpTransactionFailedError(
      "ABC",
      "tecNO_DST_INSUF_XRP",
      "tecNO_DST_INSUF_XRP",
    );

    status$.next({
      signType: "transaction",
      status: "error",
      error: submitError,
    });
    intent.finish();

    await expect(promise).rejects.toBe(submitError);
  });

  it("tracks a broadcast success with the amount", () => {
    const { status$, core } = startFlow("1000000");
    const success: SignFlowStatus = {
      signType: "transaction",
      status: "success",
      data: { hash: "ABC" } as never,
    };

    status$.next(success);

    expect(core.trackBroadcastedTransaction).toHaveBeenCalledWith(success, {
      family: "xrp",
      value: "1000000",
    });
  });
});
