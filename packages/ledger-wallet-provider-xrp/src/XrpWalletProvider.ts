import type {
  BlockchainNetwork,
  CoreFacade,
  ProviderAccount,
  ProviderLogger,
} from "@ledgerhq/ledger-wallet-provider-core";
import { isBroadcastedTransactionResult } from "@ledgerhq/ledger-wallet-provider-core";

import { XrpNotConnectedError } from "./model/XrpApiError";
import { isAssembledXrpTransactionResult } from "./model/XrpSignedResult";
import type {
  SignedXrpTransaction,
  XrpTransaction,
} from "./model/XrpTransaction";
import type { XrpTransactionSigner } from "./use-case/XrpTransactionSigner";
import { runSignFlow } from "./utils/runSignFlow";
import { getXrpDestination, getXrpDropsAmount } from "./utils/xrpTransaction";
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
    private readonly signer: XrpTransactionSigner,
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
      const unsigned = structuredClone(tx);
      const account = await this.resolveAccount();
      this.assertSenderIsSelectedAccount(unsigned, account);
      return runSignFlow({
        core: this.core,
        logger: this.logger,
        runUseCase: this.signer.sign(
          unsigned,
          account,
          this.getNetworkId(account),
        ),
        mapResult: (data) =>
          isAssembledXrpTransactionResult(data)
            ? data.assembledXrpTransaction
            : undefined,
      });
    });
  }

  async signAndSubmit(tx: XrpTransaction): Promise<{ hash: string }> {
    return this.reportErrors(async () => {
      const unsigned = structuredClone(tx);
      const account = await this.resolveAccount();
      this.assertSenderIsSelectedAccount(unsigned, account);
      const { hash, rawTransaction } = await runSignFlow({
        core: this.core,
        logger: this.logger,
        trackingValue: getXrpDropsAmount(unsigned),
        runUseCase: this.signer.signAndSubmit(
          unsigned,
          account,
          this.getNetworkId(account),
        ),
        mapResult: (data) =>
          isBroadcastedTransactionResult(data) ? data : undefined,
      });
      this.trackCompletion(hash, rawTransaction, unsigned);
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
