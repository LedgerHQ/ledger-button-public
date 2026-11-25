/**
 * @vitest-environment jsdom
 */

import type {
  BroadcastTracking,
  SignFlowStatus,
  SignNavigationIntent,
} from "@ledgerhq/ledger-wallet-provider-core";
import {
  BroadcastTransactionRejectedError,
  DeviceDisconnectedError,
  DeviceFirmwareOutdatedError,
} from "@ledgerhq/ledger-wallet-provider-core";
import type { ReactiveControllerHost } from "lit";
import { Subject } from "rxjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../components/index", () => ({}));
vi.mock("../onboarding/ledger-sync/ledger-sync", () => ({}));

import type { CoreContext } from "../../context/core-context";
import type { LanguageContext } from "../../context/language-context";
import type { Navigation } from "../../shared/navigation";
import { SignTransactionController } from "./sign-transaction-controller";

describe("SignTransactionController broadcast lifecycle", () => {
  let controller: SignTransactionController;
  let host: ReactiveControllerHost;
  let core: CoreContext;
  let navigation: Navigation;
  let lang: LanguageContext;
  let signFlowSubject: Subject<SignFlowStatus>;
  let broadcastSubject: Subject<BroadcastTracking>;
  let mockIntent: SignNavigationIntent;

  const broadcastSuccessResult: SignFlowStatus = {
    signType: "transaction",
    status: "success",
    data: {
      hash: "0xabc",
      rawTransaction: new Uint8Array(),
      signedRawTransaction: "0x",
    },
  };

  beforeEach(() => {
    host = {
      addController: vi.fn(),
      removeController: vi.fn(),
      requestUpdate: vi.fn(),
      updateComplete: Promise.resolve(true),
    };

    signFlowSubject = new Subject<SignFlowStatus>();
    broadcastSubject = new Subject<BroadcastTracking>();

    mockIntent = {
      name: "signTransaction",
      params: { family: "ethereum", type: "transaction", broadcast: true },
      status$: signFlowSubject.asObservable(),
      finish: vi.fn(),
      retry: vi.fn(),
    };

    core = {
      observeBroadcastedTransaction: vi
        .fn()
        .mockReturnValue(broadcastSubject.asObservable()),
      getActiveSelectedAccount: vi.fn().mockReturnValue(undefined),
      getConnectedDevice: vi.fn().mockReturnValue(undefined),
      trackViewTransactionDetailsClicked: vi.fn(),
    } as unknown as CoreContext;

    navigation = {
      navigateTo: vi.fn(),
      navigateBack: vi.fn(),
      host: {},
    } as unknown as Navigation;

    lang = {
      currentTranslation: {
        common: {
          button: { close: "Close" },
          device: { model: { fallback: "Ledger" } },
        },
        signMessage: {
          success: {
            title: "Message signed",
            description: "Message signature successful",
          },
        },
        signTransaction: {
          success: {
            title: "Transaction sent",
            description: "Transaction was broadcast successfully",
            viewTransaction: "View transaction",
          },
        },
        error: {
          connection: {
            DeviceDisconnected: {
              title: "Your Ledger device is disconnected",
              description: "Plug in and unlock your Ledger device",
              cta1: "Reconnect Ledger device",
            },
          },
          device: {
            DeviceFirmwareOutdated: {
              title: "Ledger OS update required",
              description:
                "You need the latest Ledger OS to sign this transaction.",
              cta1: "Update Ledger OS",
            },
          },
          network: {
            BroadcastTransactionRejected: {
              title: "Transaction rejected",
              description: "The network rejected your transaction: {cause}",
              cta1: "Close",
            },
          },
          generic: {
            sign: {
              title: "An error occurred",
              description: "An unexpected error occurred",
              cta1: "Try again",
              cta2: "Close",
            },
          },
        },
      },
    } as unknown as LanguageContext;

    controller = new SignTransactionController(host, core, navigation, lang);
  });

  it("shows processing until core reports the transaction as validated", () => {
    controller.startSigning(mockIntent);
    signFlowSubject.next(broadcastSuccessResult);

    expect(controller.state.screen).toBe("success");
    if (controller.state.screen !== "success") {
      throw new Error("Expected success state");
    }
    expect(controller.state.broadcast?.state).toBe("processing");
    expect(core.observeBroadcastedTransaction).toHaveBeenCalledWith("0xabc");

    broadcastSubject.next({ hash: "0xabc", state: "processing" });

    if (controller.state.screen !== "success") {
      throw new Error("Expected success state");
    }
    expect(controller.state.broadcast?.state).toBe("processing");

    broadcastSubject.next({ hash: "0xabc", state: "validated" });

    if (controller.state.screen !== "success") {
      throw new Error("Expected success state");
    }
    expect(controller.state.broadcast?.state).toBe("validated");
  });

  it("exposes the explorer CTA only once core has resolved the link", () => {
    controller.startSigning(mockIntent);
    signFlowSubject.next(broadcastSuccessResult);

    if (controller.state.screen !== "success") {
      throw new Error("Expected success state");
    }
    expect(controller.state.status.cta2).toBeUndefined();

    broadcastSubject.next({
      hash: "0xabc",
      state: "processing",
      explorerUrl: "https://etherscan.io/tx/0xabc",
    });

    if (controller.state.screen !== "success") {
      throw new Error("Expected success state");
    }
    expect(controller.state.status.cta2?.label).toBe("View transaction");
  });

  it("uses the message copy when the intent describes a message", () => {
    controller.startSigning({
      ...mockIntent,
      params: { family: "ethereum", type: "message", broadcast: false },
    });
    signFlowSubject.next({
      signType: "personal-sign",
      status: "success",
      data: { signature: "0xsig" },
    });

    if (controller.state.screen !== "success") {
      throw new Error("Expected success state");
    }
    expect(controller.state.status.title).toBe("Message signed");
    expect(controller.state.broadcast).toBeUndefined();
    expect(core.observeBroadcastedTransaction).not.toHaveBeenCalled();
  });

  it("shows reconnection guidance when the device is unplugged mid-signing", () => {
    controller.startSigning(mockIntent);
    signFlowSubject.next({
      signType: "transaction",
      status: "error",
      error: new DeviceDisconnectedError("Device disconnected during signing"),
    });

    if (controller.state.screen !== "error") {
      throw new Error("Expected error state");
    }
    expect(controller.state.status.title).toBe(
      "Your Ledger device is disconnected",
    );

    controller.state.status.cta1.action();

    expect(mockIntent.retry).toHaveBeenCalledOnce();
  });

  it("shows the network's reason and only a Close button when the network rejects the transaction", () => {
    controller.startSigning(mockIntent);
    signFlowSubject.next({
      signType: "transaction",
      status: "error",
      error: new BroadcastTransactionRejectedError("rejected", {
        reason: "Destination does not exist.",
      }),
    });

    if (controller.state.screen !== "error") {
      throw new Error("Expected error state");
    }
    expect(controller.state.status.title).toBe("Transaction rejected");
    expect(controller.state.status.message).toBe(
      "The network rejected your transaction: Destination does not exist.",
    );
    expect(controller.state.status.cta1.label).toBe("Close");
    expect(controller.state.status.cta2).toBeUndefined();

    controller.state.status.cta1.action();

    expect(mockIntent.finish).toHaveBeenCalledOnce();
    expect(mockIntent.retry).not.toHaveBeenCalled();
  });

  it("falls back to the generic copy for an unrelated signing failure", () => {
    controller.startSigning(mockIntent);
    signFlowSubject.next({
      signType: "transaction",
      status: "error",
      error: new Error("boom"),
    });

    if (controller.state.screen !== "error") {
      throw new Error("Expected error state");
    }
    expect(controller.state.status.title).toBe("An error occurred");
  });

  it("maps DeviceFirmwareOutdatedError to a My Ledger update screen", () => {
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);

    controller.startSigning(mockIntent);
    signFlowSubject.next({
      signType: "solana-message",
      status: "error",
      error: new DeviceFirmwareOutdatedError(
        "Device firmware is too old to install or update the required application",
      ),
    });

    expect(controller.state.screen).toBe("error");
    if (controller.state.screen !== "error") {
      throw new Error("Expected error state");
    }
    expect(controller.state.status.title).toBe("Ledger OS update required");
    expect(controller.state.status.message).toBe(
      "You need the latest Ledger OS to sign this transaction.",
    );
    expect(controller.state.status.cta1.label).toBe("Update Ledger OS");

    controller.state.status.cta1.action();
    expect(openSpy).toHaveBeenCalledWith("ledgerwallet://myledger");

    openSpy.mockRestore();
  });
});
