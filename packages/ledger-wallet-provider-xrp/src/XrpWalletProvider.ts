import type {
  BlockchainNetwork,
  BroadcastedTransactionResult,
  BroadcastResponse,
  CoreFacade,
  ProviderAccount,
  ProviderLogger,
  SignFlowStatus,
} from "@ledgerhq/ledger-wallet-provider-core";
import { isBroadcastedTransactionResult } from "@ledgerhq/ledger-wallet-provider-core";
import { catchError, from, map, type Observable, of, switchMap } from "rxjs";

import {
  type XrpApiError,
  XrpNotConnectedError,
  XrpSubmitFailedError,
} from "./model/XrpApiError";
import {
  isSignedXrpTransactionResult,
  type SignedXrpTransactionResult,
} from "./model/XrpSignedResult";
import type {
  SignedXrpTransaction,
  XrpTransaction,
} from "./model/XrpTransaction";
import type { SignXrpTransaction } from "./use-case/SignXrpTransaction";
import { runSignFlow } from "./utils/runSignFlow";
import { autofillTransaction } from "./utils/xrpAutofill";
import { assertSubmitAccepted } from "./utils/xrpSubmitResult";
import {
  assembleSignedTransaction,
  getXrpDestination,
  getXrpDropsAmount,
  serializeForDevice,
  withSigningFields,
} from "./utils/xrpTransaction";
import { findXrpNetworkByCurrencyId, XRP_FAMILY } from "./utils/xrpUtils";
import type {
  LedgerXrpApi,
  XrpAccountInfo,
  XrpApiEvent,
  XrpApiListener,
  XrpConnectOptions,
} from "./LedgerXrpApi";

export class XrpWalletProvider implements LedgerXrpApi {
  readonly family = XRP_FAMILY;
  private account?: ProviderAccount;
  private readonly listeners = new Map<XrpApiEvent, Set<XrpApiListener>>();
  private readonly logger: ProviderLogger;

  constructor(
    private readonly core: CoreFacade,
    private readonly signXrp: SignXrpTransaction,
    private readonly networks: readonly BlockchainNetwork[],
  ) {
    this.logger = this.core.getLogger("[XrpWalletProvider]");
  }

  setSelectedAccount(account: ProviderAccount | undefined): void {
    const previous = this.selectedAccountInfo();
    this.account =
      account && findXrpNetworkByCurrencyId(this.networks, account.currencyId)
        ? account
        : undefined;

    const next = this.selectedAccountInfo();
    if (
      next?.address !== previous?.address ||
      next?.network !== previous?.network
    ) {
      this.emit("accountChanged", next);
    }
  }

  async connect(options?: XrpConnectOptions): Promise<XrpAccountInfo> {
    return this.reportErrors(async () => {
      if (options?.silent && !this.account) {
        throw new XrpNotConnectedError();
      }

      const info = this.toAccountInfo(await this.resolveAccount());
      this.emit("connect", info);
      return info;
    });
  }

  async disconnect(): Promise<void> {
    this.account = undefined;
    await this.core.disconnect(XRP_FAMILY);
    this.emit("disconnect", undefined);
  }

  async getAccount(): Promise<XrpAccountInfo | null> {
    return this.selectedAccountInfo();
  }

  async fetchAccount(): Promise<XrpAccountInfo | null> {
    return this.getAccount();
  }

  async sign(tx: XrpTransaction): Promise<SignedXrpTransaction> {
    return this.reportErrors(async () => {
      const { account, filled } = await this.prepare(structuredClone(tx));
      const result = await runSignFlow({
        core: this.core,
        logger: this.logger,
        runUseCase: () => this.signXrp.execute(filled, account),
        mapResult: (data) =>
          isSignedXrpTransactionResult(data) ? data : undefined,
      });
      return this.assemble(filled, account, result);
    });
  }

  async signAndSubmit(tx: XrpTransaction): Promise<{ hash: string }> {
    return this.reportErrors(async () => {
      const { account, filled } = await this.prepare(structuredClone(tx));
      const { hash, rawTransaction } = await runSignFlow({
        core: this.core,
        logger: this.logger,
        trackingValue: getXrpDropsAmount(filled),
        runUseCase: () =>
          this.signXrp
            .execute(filled, account)
            .pipe(
              switchMap((status) =>
                status.status === "success" &&
                isSignedXrpTransactionResult(status.data)
                  ? this.assembleAndSubmit(filled, account, status.data)
                  : of(status),
              ),
            ),
        mapResult: (data) =>
          isBroadcastedTransactionResult(data) ? data : undefined,
      });
      this.trackCompletion(hash, rawTransaction, filled);
      return { hash };
    });
  }

  on(event: XrpApiEvent, listener: XrpApiListener): void {
    const forEvent = this.listeners.get(event) ?? new Set<XrpApiListener>();
    forEvent.add(listener);
    this.listeners.set(event, forEvent);
  }

  off(event: XrpApiEvent, listener: XrpApiListener): void {
    this.listeners.get(event)?.delete(listener);
  }

  private async prepare(
    tx: XrpTransaction,
  ): Promise<{ account: ProviderAccount; filled: XrpTransaction }> {
    const account = await this.resolveAccount();
    this.assertSenderIsSelectedAccount(tx, account);
    const filled = await autofillTransaction(
      tx,
      account.freshAddress,
      (method, params) => this.requestXrpl(account, method, params),
    );
    return { account, filled };
  }

  private assemble(
    filled: XrpTransaction,
    account: ProviderAccount,
    { xrpSignature, signingPubKey }: SignedXrpTransactionResult,
  ): Promise<SignedXrpTransaction> {
    const unsigned = withSigningFields(
      filled,
      account.freshAddress,
      signingPubKey,
    );
    return assembleSignedTransaction(unsigned, xrpSignature);
  }

  private assembleAndSubmit(
    filled: XrpTransaction,
    account: ProviderAccount,
    result: SignedXrpTransactionResult,
  ): Observable<SignFlowStatus> {
    const submitted = async (): Promise<BroadcastedTransactionResult> => {
      const unsigned = withSigningFields(
        filled,
        account.freshAddress,
        result.signingPubKey,
      );
      const signed = await assembleSignedTransaction(
        unsigned,
        result.xrpSignature,
      );
      await this.submit(account, signed);
      return {
        hash: signed.hash,
        rawTransaction: serializeForDevice(unsigned),
        signedRawTransaction: signed.tx_blob,
      };
    };
    return from(submitted()).pipe(
      map((data): SignFlowStatus => ({
        signType: "transaction",
        status: "success",
        data,
      })),
      catchError((error: unknown) =>
        of<SignFlowStatus>({ signType: "transaction", status: "error", error }),
      ),
    );
  }

  /** Rejects unless the node accepted or queued the transaction. */
  private async submit(
    account: ProviderAccount,
    signed: SignedXrpTransaction,
  ): Promise<void> {
    const response = await this.requestXrpl(account, "submit", {
      tx_blob: signed.tx_blob,
    }).catch((error: unknown) => {
      throw XrpSubmitFailedError.requestFailed(error);
    });
    try {
      assertSubmitAccepted(response, signed.hash);
    } catch (error) {
      this.logger.warn("XRPL submit rejected", {
        hash: signed.hash,
        engineResult: (error as XrpApiError).engineResult,
        error,
      });
      throw error;
    }
  }

  private requestXrpl(
    account: ProviderAccount,
    method: string,
    params: Record<string, unknown>,
  ): Promise<BroadcastResponse> {
    return this.core.broadcastRPC(
      { method, params: [params] },
      {
        name: XRP_FAMILY,
        chainId: this.getNetworkId(account),
      },
    );
  }

  /**
   * Sends the completion and invoicing event; the sign flow already registered
   * the pending transaction. Never throws: the transaction is already submitted.
   */
  private trackCompletion(
    hash: string,
    unsignedTransaction: Uint8Array,
    tx: XrpTransaction,
  ): void {
    try {
      this.core.trackTransactionCompleted({
        family: XRP_FAMILY,
        transactionHash: hash,
        unsignedTransaction,
        recipientAddress: getXrpDestination(tx),
      });
    } catch (error) {
      this.logger.warn("Could not track the XRP transaction submission", {
        error,
      });
    }
  }

  private async resolveAccount(): Promise<ProviderAccount> {
    if (this.account) {
      return this.account;
    }
    this.account = await this.core.requestAccount(XRP_FAMILY);
    return this.account;
  }

  private assertSenderIsSelectedAccount(
    tx: XrpTransaction,
    account: ProviderAccount,
  ): void {
    if (tx.Account !== undefined && tx.Account !== account.freshAddress) {
      throw new Error("Transaction Account is not the selected account");
    }
  }

  private selectedAccountInfo(): XrpAccountInfo | null {
    return this.account ? this.toAccountInfo(this.account) : null;
  }

  private toAccountInfo(account: ProviderAccount): XrpAccountInfo {
    return {
      address: account.freshAddress,
      network: this.getNetworkId(account),
    };
  }

  /** XRPL `network_id` of the account, from the dApp config networks. */
  private getNetworkId(account: ProviderAccount): string {
    const network = findXrpNetworkByCurrencyId(
      this.networks,
      account.currencyId,
    );
    if (!network) {
      throw new Error(
        `XRP currency ${account.currencyId} is not in the dApp config`,
      );
    }
    return network.id;
  }

  private async reportErrors<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error) {
      this.emit("error", error);
      throw error;
    }
  }

  private emit(event: XrpApiEvent, data: unknown): void {
    this.listeners.get(event)?.forEach((listener) => {
      try {
        listener(data);
      } catch (error) {
        this.logger.error("XrpAPI listener threw", { event, error });
      }
    });
  }
}
