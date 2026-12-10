/**
 * @vitest-environment jsdom
 */

import type {
  BroadcastTracking,
  SignFlowStatus,
  SignNavigationIntent,
} from "@ledgerhq/ledger-wallet-provider-core";
import {
  BlindSigningDisabledError,
  BroadcastTransactionError,
  BroadcastTransactionRejectedError,
  DeviceDisconnectedError,
  DeviceFirmwareOutdatedError,
  DeviceOutOfMemoryError,
  IncorrectSeedError,
  UserRejectedTransactionError,
} from "@ledgerhq/ledger-wallet-provider-core";
import type { ReactiveControllerHost } from "lit";
import { Subject } from "rxjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../components/index", () => ({}));
vi.mock("../onboarding/ledger-sync/ledger-sync", () => ({}));

import type { CoreContext } from "../../context/core-context";
import type { LanguageContext } from "../../context/language-context";
import type { Navigation } from "../../shared/navigation";
import { RootNavigationComponent } from "../../shared/root-navigation";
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

describe("SignTransactionController screens and actions", () => {
  let signFlow: Subject<SignFlowStatus>;
  let intent: SignNavigationIntent;
  let core: CoreContext;
  let host: ReactiveControllerHost;
  let closeModal: ReturnType<typeof vi.fn>;
  let controller: SignTransactionController;

  const translation = {
    common: {
      button: { close: "Close" },
      device: { model: { fallback: "Ledger" } },
    },
    signTransaction: {
      success: { title: "Sent", description: "Done", viewTransaction: "View" },
    },
    error: {
      connection: {
        DeviceDisconnected: {
          title: "Disconnected",
          description: "Plug",
          cta1: "Reconnect",
        },
      },
      device: {
        IncorrectSeed: {
          title: "Wrong seed",
          description: "{device} does not hold {account}",
          cta1: "Disconnect",
          cta2: "Cancel",
        },
        BlindSigningDisabled: {
          title: "Blind",
          description: "Enable",
          cta1: "Retry",
          cta2: "Close",
        },
        ActionRejected: {
          title: "Rejected",
          description: "Refused",
          cta1: "Retry",
        },
        DeviceOutOfStorage: {
          title: "No room for {AppName}",
          description: "Free space on {deviceName}",
          cta1: "Open My Ledger",
        },
      },
      network: {
        BroadcastTransactionError: {
          title: "Failed",
          description: "Not executed",
          cta1: "Retry",
        },
      },
      generic: {
        sign: {
          title: "An error occurred",
          description: "Unexpected",
          cta1: "Try again",
          cta2: "Close",
        },
      },
    },
  };

  function errorState() {
    if (controller.state.screen !== "error") {
      throw new Error("Expected error state");
    }
    return controller.state.status;
  }

  function emitError(error: unknown) {
    controller.startSigning(intent);
    signFlow.next({ signType: "transaction", status: "error", error });
    return errorState();
  }

  beforeEach(() => {
    signFlow = new Subject<SignFlowStatus>();
    intent = {
      name: "signTransaction",
      params: { family: "xrp", type: "transaction", broadcast: false },
      status$: signFlow.asObservable(),
      finish: vi.fn(),
      retry: vi.fn(),
    };
    host = {
      addController: vi.fn(),
      removeController: vi.fn(),
      requestUpdate: vi.fn(),
      updateComplete: Promise.resolve(true),
    };
    core = {
      observeBroadcastedTransaction: vi.fn().mockReturnValue(new Subject()),
      getActiveSelectedAccount: vi
        .fn()
        .mockReturnValue({ name: "Main", freshAddress: "rAddress" }),
      getConnectedDevice: vi.fn().mockReturnValue(undefined),
      disconnectFromDevice: vi.fn().mockResolvedValue(undefined),
      trackViewTransactionDetailsClicked: vi.fn(),
    } as unknown as CoreContext;
    closeModal = vi.fn();
    const rootNavigation = Object.assign(
      Object.create(RootNavigationComponent.prototype),
      { closeModal },
    );
    const navigation = { host: rootNavigation } as unknown as Navigation;
    const lang = {
      currentTranslation: translation,
    } as unknown as LanguageContext;
    controller = new SignTransactionController(host, core, navigation, lang);
  });

  it("requests an update when connected and stops listening when disconnected", () => {
    controller.hostConnected();
    expect(host.requestUpdate).toHaveBeenCalled();

    controller.startSigning(intent);
    controller.hostDisconnected();
    signFlow.next({
      signType: "transaction",
      status: "error",
      error: new Error("late"),
    });

    expect(controller.state.screen).toBe("signing");
  });

  it("stops listening to the previous flow when a new one starts", () => {
    const previous = signFlow;
    controller.startSigning(intent);
    signFlow = new Subject<SignFlowStatus>();
    controller.startSigning({ ...intent, status$: signFlow.asObservable() });

    previous.next({
      signType: "transaction",
      status: "error",
      error: new Error("old"),
    });

    expect(controller.state.screen).toBe("signing");
  });

  it.each([
    ["unlock-device", "pin"],
    ["confirm-open-app", "continueOnLedger"],
    ["allow-secure-connection", "continueOnLedger"],
    ["sign-transaction", "signTransaction"],
  ] as const)(
    "shows the %s step as the %s animation",
    (interaction, animation) => {
      controller.startSigning(intent);
      signFlow.next({
        signType: "transaction",
        status: "user-interaction-needed",
        interaction,
      });

      expect(controller.state).toEqual({
        screen: "signing",
        deviceAnimation: animation,
      });
    },
  );

  it("shows the generic error when the flow itself errors", () => {
    controller.startSigning(intent);
    signFlow.error(new Error("stream broke"));

    expect(errorState().title).toBe("An error occurred");
  });

  it("ignores broadcast updates once the screen is no longer a success", () => {
    const broadcast = new Subject<BroadcastTracking>();
    vi.mocked(core.observeBroadcastedTransaction).mockReturnValue(broadcast);
    controller.startSigning(intent);
    signFlow.next({
      signType: "transaction",
      status: "success",
      data: {
        hash: "H",
        rawTransaction: new Uint8Array(),
        signedRawTransaction: "S",
      },
    });
    signFlow.next({
      signType: "transaction",
      status: "error",
      error: new Error("x"),
    });

    broadcast.next({
      hash: "H",
      state: "validated",
      explorerUrl: "https://e/H",
    });

    expect(controller.state.screen).toBe("error");
  });

  it("closes from the success screen, or opens the explorer once its link is known", async () => {
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);
    const broadcast = new Subject<BroadcastTracking>();
    vi.mocked(core.observeBroadcastedTransaction).mockReturnValue(broadcast);
    controller.startSigning(intent);
    signFlow.next({
      signType: "transaction",
      status: "success",
      data: {
        hash: "H",
        rawTransaction: new Uint8Array(),
        signedRawTransaction: "S",
      },
    });
    broadcast.next({
      hash: "H",
      state: "processing",
      explorerUrl: "https://e/H",
    });

    if (controller.state.screen !== "success") {
      throw new Error("Expected success state");
    }
    controller.state.status.cta2?.action();
    expect(openSpy).toHaveBeenCalledWith(
      "https://e/H",
      "_blank",
      "noopener,noreferrer",
    );

    await controller.state.status.cta1.action();
    expect(closeModal).toHaveBeenCalledTimes(2);
    openSpy.mockRestore();
  });

  it("opens the explorer, tracks the click and closes the modal", () => {
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);
    controller.startSigning(intent);

    controller.viewTransactionDetails("https://explorer/tx/H", "H");

    expect(core.trackViewTransactionDetailsClicked).toHaveBeenCalledWith(
      "H",
      "xrp",
    );
    expect(openSpy).toHaveBeenCalledWith(
      "https://explorer/tx/H",
      "_blank",
      "noopener,noreferrer",
    );
    expect(closeModal).toHaveBeenCalledOnce();
    openSpy.mockRestore();
  });

  it("names the device and account when the seed does not match, and disconnects on demand", async () => {
    const status = emitError(new IncorrectSeedError("wrong seed"));

    expect(status.title).toBe("Wrong seed");
    expect(status.message).toBe("Ledger does not hold Main");

    await status.cta1.action();
    expect(core.disconnectFromDevice).toHaveBeenCalledOnce();

    status.cta2?.action();
    expect(intent.finish).toHaveBeenCalledOnce();
    expect(closeModal).toHaveBeenCalledOnce();
  });

  it.each([
    [
      "blind signing is disabled",
      new BlindSigningDisabledError("blind"),
      "Blind",
      "signTransaction",
    ],
    [
      "the broadcast fails",
      new BroadcastTransactionError("down", { error: new Error("x") }),
      "Failed",
      "signTransaction",
    ],
    [
      "the user rejects on the device",
      new UserRejectedTransactionError("no"),
      "Rejected",
      "continueOnLedger",
    ],
    [
      "anything else fails",
      new Error("boom"),
      "An error occurred",
      "signTransaction",
    ],
  ] as const)("retries when %s", (_case, error, title, animation) => {
    const status = emitError(error);

    expect(status.title).toBe(title);
    status.cta1.action();

    expect(intent.retry).toHaveBeenCalledOnce();
    expect(controller.state).toEqual({
      screen: "signing",
      deviceAnimation: animation,
    });
  });

  it.each([
    ["blind signing is disabled", new BlindSigningDisabledError("blind")],
    ["the device is disconnected", new DeviceDisconnectedError("unplugged")],
    ["anything else fails", new Error("boom")],
  ] as const)(
    "finishes and closes from the second button when %s",
    (_case, error) => {
      emitError(error).cta2?.action();

      expect(intent.finish).toHaveBeenCalledOnce();
      expect(closeModal).toHaveBeenCalledOnce();
    },
  );

  it("sends the user to My Ledger when the device is out of storage", () => {
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);
    const status = emitError(
      new DeviceOutOfMemoryError("full", { appName: "XRP" }),
    );

    expect(status.title).toBe("No room for XRP");
    expect(status.message).toBe("Free space on Ledger");

    status.cta1.action();
    expect(openSpy).toHaveBeenCalledWith("ledgerlive://myledger");
    expect(closeModal).toHaveBeenCalledOnce();
    openSpy.mockRestore();
  });

  it("shows a transaction that failed on chain as failed", () => {
    const broadcast = new Subject<BroadcastTracking>();
    vi.mocked(core.observeBroadcastedTransaction).mockReturnValue(broadcast);
    controller.startSigning(intent);
    signFlow.next({
      signType: "transaction",
      status: "success",
      data: {
        hash: "H",
        rawTransaction: new Uint8Array(),
        signedRawTransaction: "S",
      },
    });

    broadcast.next({ hash: "H", state: "failed", explorerUrl: "https://e/H" });

    if (controller.state.screen !== "success") {
      throw new Error("Expected success state");
    }
    expect(controller.state.broadcast?.state).toBe("failed");
    expect(controller.state.status.cta2?.label).toBe("View");
  });
});
