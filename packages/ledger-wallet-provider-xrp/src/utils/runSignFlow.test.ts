import type {
  SignedResults,
  SignFlowStatus,
} from "@ledgerhq/ledger-wallet-provider-core";
import {
  BroadcastTransactionRejectedError,
  UserRejectedTransactionError,
} from "@ledgerhq/ledger-wallet-provider-core";
import { Subject } from "rxjs";
import { describe, expect, it, vi } from "vitest";

import {
  createMockCoreFacade,
  createMockProviderLogger,
} from "../__mocks__/coreFacadeMock";
import {
  XrpSubmitFailedError,
  XrpTransactionFailedError,
} from "../model/XrpApiError";
import { runSignFlow } from "./runSignFlow";

type NavigationIntent = {
  finish: () => void;
  retry: () => void;
  status$: Subject<SignFlowStatus>;
};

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

  it("shows a node refusal as a rejected transaction with the node's reason", async () => {
    const { promise, intent, status$ } = startFlow();
    const seen: SignFlowStatus[] = [];
    intent.status$.subscribe((status) => seen.push(status));
    const submitError = new XrpTransactionFailedError(
      "ABC",
      "tecNO_DST_INSUF_XRP: Destination does not exist.",
      "tecNO_DST_INSUF_XRP",
      "Destination does not exist.",
    );

    status$.next({
      signType: "transaction",
      status: "error",
      error: submitError,
    });
    intent.finish();

    const shown = seen.at(-1);
    expect(shown?.status === "error" && shown.error).toBeInstanceOf(
      BroadcastTransactionRejectedError,
    );
    expect(shown?.status === "error" && shown.error).toMatchObject({
      context: { reason: "Destination does not exist." },
    });
    await expect(promise).rejects.toBe(submitError);
  });

  it("keeps the generic screen when the node could not be reached", () => {
    const { intent, status$ } = startFlow();
    const seen: SignFlowStatus[] = [];
    intent.status$.subscribe((status) => seen.push(status));
    const requestError = XrpSubmitFailedError.requestFailed(new Error("down"));

    status$.next({
      signType: "transaction",
      status: "error",
      error: requestError,
    });

    const shown = seen.at(-1);
    expect(shown?.status === "error" && shown.error).toBe(requestError);
  });
});
