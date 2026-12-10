/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  Account,
  type CoreFacade,
  type SignFlowStatus,
} from "@ledgerhq/ledger-wallet-provider-core";
import { firstValueFrom, type Observable, of } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CommonEIP1193ErrorCode } from "./model/EIPTypes";
import {
  LedgerEIP1193Provider,
  type LedgerEIP1193ProviderDeps,
} from "./LedgerEIP1193Provider";

const EVM_ADDRESS = "0x1234567890123456789012345678901234567890";

const createAccount = (overrides: Partial<Account> = {}): Account =>
  ({
    id: "evm:1",
    currencyId: "ethereum",
    freshAddress: EVM_ADDRESS,
    seedIdentifier: "seed",
    derivationMode: "",
    index: 0,
    name: "Ethereum 1",
    ticker: "ETH",
    balance: undefined,
    tokens: [],
    ...overrides,
  }) as Account;

const createMockHost = (): {
  [K in keyof CoreFacade]: ReturnType<typeof vi.fn>;
} => ({
  broadcastRPC: vi.fn(),
  requestAccount: vi.fn(),
  requestSwitchChain: vi.fn(),
  disconnect: vi.fn().mockResolvedValue(undefined),
  getLogger: vi.fn(() => ({
    error: vi.fn(),
    warn: vi.fn(),
    info: vi.fn(),
    debug: vi.fn(),
    fatal: vi.fn(),
  })),
  getDeviceSession: vi.fn(() => ({
    dmk: {},
    sessionId: undefined,
    isConnected: false,
  })),
  getSdkConfig: vi.fn(() => ({
    originToken: "test-origin-token",
    dAppIdentifier: "test-dapp",
  })),
  isModalOpen: vi.fn(() => false),
  trackTransactionStarted: vi.fn(),
  trackTransactionCompleted: vi.fn(),
  trackTypedMessageStarted: vi.fn(),
  trackTypedMessageCompleted: vi.fn(),
  estimateGasFromCoinService: vi.fn().mockResolvedValue(undefined),
  emitNavigationIntent: vi.fn(),
  trackBroadcastedTransaction: vi.fn(),
});

const createMockDeps = (): LedgerEIP1193ProviderDeps =>
  ({
    signTransaction: { execute: vi.fn() },
    signRawTransaction: { execute: vi.fn() },
    signTypedData: { execute: vi.fn() },
    signPersonalMessage: { execute: vi.fn() },
  }) as unknown as LedgerEIP1193ProviderDeps;

describe("LedgerEIP1193Provider", () => {
  let provider: LedgerEIP1193Provider;
  let host: ReturnType<typeof createMockHost>;
  let deps: LedgerEIP1193ProviderDeps;

  beforeEach(() => {
    vi.clearAllMocks();
    host = createMockHost();
    deps = createMockDeps();
    provider = new LedgerEIP1193Provider(host as unknown as CoreFacade, deps);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe("constructor", () => {
    it("should initialize with correct properties", () => {
      expect(provider.isLedgerButton).toBe(true);
      expect(provider.isConnected()).toBe(false);
    });
  });

  describe("on / removeListener", () => {
    it("should add and invoke a listener for custom events", () => {
      const listener = vi.fn();
      provider.on("connect", listener);
      provider.dispatchEvent(
        new CustomEvent("connect", { detail: { chainId: "0x1" } }),
      );
      expect(listener).toHaveBeenCalledWith({ chainId: "0x1" });
    });

    it("should remove a listener", () => {
      const listener = vi.fn();
      provider.on("connect", listener);
      expect(provider["_listeners"].has(listener as any)).toBe(true);
      provider.removeListener("connect", listener);
      expect(provider["_listeners"].has(listener as any)).toBe(false);
    });

    it("should return the provider instance for chaining", () => {
      const listener = vi.fn();
      expect(provider.on("connect", listener)).toBe(provider);
      expect(provider.removeListener("connect", listener)).toBe(provider);
    });
  });

  describe("connect", () => {
    it("should set connected status and dispatch a connect event", async () => {
      const listener = vi.fn();
      provider.on("connect", listener);

      await provider.connect();

      expect(provider.isConnected()).toBe(true);
      expect(listener).toHaveBeenCalledWith({ chainId: "0x1" });
    });

    it("should not connect multiple times", async () => {
      const listener = vi.fn();
      provider.on("connect", listener);

      await provider.connect();
      await provider.connect();

      expect(listener).toHaveBeenCalledTimes(1);
    });
  });

  describe("request", () => {
    it("should reject a blocking request while another is in flight", async () => {
      // Hold the first blocking request open via a never-resolving host call.
      host.requestAccount.mockReturnValue(new Promise(() => undefined));
      void provider.request({ method: "eth_requestAccounts", params: [] });

      await expect(
        provider.request({ method: "eth_requestAccounts", params: [] }),
      ).rejects.toHaveProperty("code", CommonEIP1193ErrorCode.InternalError);
    });

    it("should reject an unsupported method", async () => {
      await expect(
        provider.request({ method: "unsupported_method" as any, params: [] }),
      ).rejects.toHaveProperty(
        "code",
        CommonEIP1193ErrorCode.UnsupportedMethod,
      );
    });

    it("should route non-blocking methods to host.broadcastRPC and resolve with the bare result", async () => {
      host.broadcastRPC.mockResolvedValue({
        jsonrpc: "2.0",
        id: 0,
        result: "0x123",
      });

      const result = await provider.request({
        method: "eth_call",
        params: [],
      });

      expect(result).toBe("0x123");
      expect(host.broadcastRPC).toHaveBeenCalledWith(
        expect.objectContaining({ method: "eth_call" }),
        expect.objectContaining({ chainId: expect.any(String) }),
      );
    });

    it("should reject with the node error when the JSON-RPC response is an error", async () => {
      host.broadcastRPC.mockResolvedValue({
        jsonrpc: "2.0",
        id: 0,
        error: { code: 3, message: "execution reverted" },
      });

      await expect(
        provider.request({ method: "eth_call", params: [] }),
      ).rejects.toMatchObject({ code: 3, message: "execution reverted" });
    });

    it("should keep the node error data (revert reason) when rejecting", async () => {
      const revertData =
        "0x08c379a00000000000000000000000000000000000000000000000000000000000000020";
      host.broadcastRPC.mockResolvedValue({
        jsonrpc: "2.0",
        id: 0,
        error: { code: 3, message: "execution reverted", data: revertData },
      });

      await expect(
        provider.request({ method: "eth_call", params: [] }),
      ).rejects.toMatchObject({
        code: 3,
        message: "execution reverted",
        data: revertData,
      });
    });

    it("should reject with an internal error on an unexpected broadcast response", async () => {
      host.broadcastRPC.mockResolvedValue({ transactionIdentifier: "abc" });

      await expect(
        provider.request({ method: "eth_call", params: [] }),
      ).rejects.toMatchObject({
        code: CommonEIP1193ErrorCode.InternalError,
      });
    });

    it("should allow non-blocking methods even when disconnected", async () => {
      host.broadcastRPC.mockResolvedValue({
        jsonrpc: "2.0",
        id: 0,
        result: "0x0",
      });

      await provider.request({ method: "eth_getBalance", params: [] });

      expect(host.broadcastRPC).toHaveBeenCalled();
    });

    it("should reject handler methods when disconnected", async () => {
      await expect(
        provider.request({ method: "eth_accounts", params: [] }),
      ).rejects.toHaveProperty("code", CommonEIP1193ErrorCode.Unauthorized);
    });

    it("should return the selected account for eth_accounts", async () => {
      provider.setSelectedAccount(createAccount());

      const result = await provider.request({
        method: "eth_accounts",
        params: [],
      });

      expect(result).toEqual([EVM_ADDRESS]);
    });

    it("should request an account via the host for eth_requestAccounts", async () => {
      host.requestAccount.mockResolvedValue(createAccount());

      const result = await provider.request({
        method: "eth_requestAccounts",
        params: [],
      });

      expect(host.requestAccount).toHaveBeenCalledWith("ethereum");
      expect(result).toEqual([EVM_ADDRESS]);
    });

    it("replays an error status when the signing UI subscribes after a remount", async () => {
      const errorStatus: SignFlowStatus = {
        signType: "personal-sign",
        status: "error",
        error: new Error("device disconnected"),
      };
      provider.setSelectedAccount(createAccount());
      vi.mocked(deps.signPersonalMessage.execute).mockReturnValue(
        of(errorStatus),
      );

      const pending = provider.request({
        method: "personal_sign",
        params: ["0x6869", EVM_ADDRESS],
      });
      await new Promise((resolve) => setTimeout(resolve, 0));

      const intent = host.emitNavigationIntent.mock.calls[0][0] as {
        status$: Observable<SignFlowStatus>;
      };
      await expect(firstValueFrom(intent.status$)).resolves.toBe(errorStatus);

      globalThis.dispatchEvent(new Event("ledger-provider-close"));
      await expect(pending).rejects.toHaveProperty(
        "code",
        CommonEIP1193ErrorCode.UserRejectedRequest,
      );
    });

    it("rejects the pending request when the UI finishes the intent after an error", async () => {
      provider.setSelectedAccount(createAccount());
      vi.mocked(deps.signPersonalMessage.execute).mockReturnValue(
        of({
          signType: "personal-sign",
          status: "error",
          error: new Error("device disconnected"),
        } as SignFlowStatus),
      );

      const pending = provider.request({
        method: "personal_sign",
        params: ["0x6869", EVM_ADDRESS],
      });
      await new Promise((resolve) => setTimeout(resolve, 0));

      const intent = host.emitNavigationIntent.mock.calls[0][0] as {
        finish: () => void;
      };
      intent.finish();

      await expect(pending).rejects.toHaveProperty(
        "code",
        CommonEIP1193ErrorCode.UserRejectedRequest,
      );
    });
  });

  describe("config-driven routing", () => {
    it("broadcasts a method the dApp config marks as broadcasted (not a static node method)", async () => {
      const loadRpcMethods = vi.fn().mockResolvedValue({
        local: [],
        broadcasted: ["eth_transactionCount"],
      });
      const configuredProvider = new LedgerEIP1193Provider(
        host as unknown as CoreFacade,
        deps,
        loadRpcMethods,
      );
      host.broadcastRPC.mockResolvedValue({ jsonrpc: "2.0", id: 0, result: 5 });

      await configuredProvider.request({
        method: "eth_transactionCount" as any,
        params: [],
      });

      expect(host.broadcastRPC).toHaveBeenCalledWith(
        expect.objectContaining({ method: "eth_transactionCount" }),
        expect.objectContaining({ chainId: expect.any(String) }),
      );
    });

    it("forces a default-local method to broadcast when config says so", async () => {
      const loadRpcMethods = vi.fn().mockResolvedValue({
        local: [],
        broadcasted: ["eth_chainId"],
      });
      const configuredProvider = new LedgerEIP1193Provider(
        host as unknown as CoreFacade,
        deps,
        loadRpcMethods,
      );
      host.broadcastRPC.mockResolvedValue({
        jsonrpc: "2.0",
        id: 0,
        result: "0x1",
      });

      await configuredProvider.request({ method: "eth_chainId", params: [] });

      expect(host.broadcastRPC).toHaveBeenCalledWith(
        expect.objectContaining({ method: "eth_chainId" }),
        expect.objectContaining({ chainId: expect.any(String) }),
      );
    });

    it("loads the dApp config only once across requests", async () => {
      const loadRpcMethods = vi
        .fn()
        .mockResolvedValue({ local: [], broadcasted: [] });
      const configuredProvider = new LedgerEIP1193Provider(
        host as unknown as CoreFacade,
        deps,
        loadRpcMethods,
      );
      host.broadcastRPC.mockResolvedValue({ jsonrpc: "2.0", id: 0, result: 0 });

      await configuredProvider.request({ method: "eth_call", params: [] });
      await configuredProvider.request({
        method: "eth_getBalance",
        params: [],
      });

      expect(loadRpcMethods).toHaveBeenCalledTimes(1);
    });

    it("falls back to static routing when the config loader rejects", async () => {
      const loadRpcMethods = vi.fn().mockRejectedValue(new Error("boom"));
      const configuredProvider = new LedgerEIP1193Provider(
        host as unknown as CoreFacade,
        deps,
        loadRpcMethods,
      );
      host.broadcastRPC.mockResolvedValue({ jsonrpc: "2.0", id: 0, result: 0 });

      await configuredProvider.request({ method: "eth_call", params: [] });

      expect(host.broadcastRPC).toHaveBeenCalledWith(
        expect.objectContaining({ method: "eth_call" }),
        expect.objectContaining({ chainId: expect.any(String) }),
      );
    });
  });

  describe("setSelectedAccount / setNetwork", () => {
    it("should connect and emit accountsChanged when an account is pushed", () => {
      const listener = vi.fn();
      provider.on("accountsChanged", listener);

      provider.setSelectedAccount(createAccount());

      expect(provider.isConnected()).toBe(true);
      expect(listener).toHaveBeenCalledWith([EVM_ADDRESS]);
    });

    it("should notify the dApp without calling host.disconnect when undefined is pushed", () => {
      const listener = vi.fn();
      provider.on("disconnect", listener);
      provider.setSelectedAccount(createAccount());

      provider.setSelectedAccount(undefined);

      expect(provider.isConnected()).toBe(false);
      expect(listener).toHaveBeenCalledOnce();
      expect(host.disconnect).not.toHaveBeenCalled();
    });

    it("should emit chainChanged when the network changes", () => {
      const listener = vi.fn();
      provider.on("chainChanged", listener);

      provider.setNetwork(137);

      expect(listener).toHaveBeenCalledWith("0x89");
    });
  });

  describe("disconnect", () => {
    it("should not call host.disconnect when already disconnected", async () => {
      await provider.disconnect();
      expect(host.disconnect).not.toHaveBeenCalled();
    });

    it("should call host.disconnect and dispatch a disconnect event when connected", async () => {
      await provider.connect();
      const listener = vi.fn();
      provider.on("disconnect", listener);

      await provider.disconnect();

      expect(host.disconnect).toHaveBeenCalledWith("ethereum");
      expect(provider.isConnected()).toBe(false);
      expect(listener.mock.calls[0][0]).toHaveProperty("code", 1000);
      expect(listener.mock.calls[0][0]).toHaveProperty(
        "message",
        "Provider disconnected",
      );
    });

    it("should use a custom disconnect code and message", async () => {
      await provider.connect();
      const listener = vi.fn();
      provider.on("disconnect", listener);

      await provider.disconnect(4001, "Custom disconnect message");

      expect(listener.mock.calls[0][0]).toHaveProperty("code", 4001);
      expect(listener.mock.calls[0][0]).toHaveProperty(
        "message",
        "Custom disconnect message",
      );
    });
  });
});
