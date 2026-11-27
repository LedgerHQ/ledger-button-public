import type {
  BroadcastedTransactionResult,
  CoreFacade,
  ProviderAccount,
  ProviderLogger,
  SignFlowStatus,
} from "@ledgerhq/ledger-wallet-provider-core";
import { inject, injectable } from "inversify";
import { catchError, from, type Observable, of, switchMap } from "rxjs";

import { xrpProviderModuleTypes } from "../di/xrpProviderModuleTypes";
import { type XrpApiError, XrpSubmitFailedError } from "../model/XrpApiError";
import {
  isSignedXrpTransactionResult,
  type SignedXrpTransactionResult,
} from "../model/XrpSignedResult";
import type { XrpTransaction } from "../model/XrpTransaction";
import { assertSubmitAccepted } from "../utils/xrpSubmitResult";
import { getXrpDestination, serializeForDevice } from "../utils/xrpTransaction";
import { XRP_FAMILY } from "../utils/xrpUtils";
import type { AutofillAndSignXrpTransaction } from "./AutofillAndSignXrpTransaction";

@injectable()
export class SignAndSubmitXrpTransaction {
  private readonly logger: ProviderLogger;

  constructor(
    @inject(xrpProviderModuleTypes.CoreFacade)
    private readonly core: CoreFacade,
    @inject(xrpProviderModuleTypes.AutofillAndSignTransactionUseCase)
    private readonly autofillAndSign: AutofillAndSignXrpTransaction,
  ) {
    this.logger = this.core.getLogger("[SignAndSubmitXrpTransaction]");
  }

  execute(
    tx: XrpTransaction,
    account: ProviderAccount,
    networkId: string,
  ): () => Observable<SignFlowStatus> {
    const sign = this.autofillAndSign.execute(tx, account, networkId);

    return () =>
      sign().pipe(
        switchMap((status) =>
          status.status === "success" &&
          isSignedXrpTransactionResult(status.data)
            ? this.submitSigned(status.data, networkId)
            : of(status),
        ),
      );
  }

  private submitSigned(
    signed: SignedXrpTransactionResult,
    networkId: string,
  ): Observable<SignFlowStatus> {
    const submitAndTrack = async (): Promise<SignFlowStatus> => {
      const data = await this.submit(signed, networkId);
      this.trackCompletion(data, signed.unsignedXrpTransaction);
      return { signType: "transaction", status: "success", data };
    };
    return from(submitAndTrack()).pipe(
      catchError((error: unknown) =>
        of<SignFlowStatus>({ signType: "transaction", status: "error", error }),
      ),
    );
  }

  private async submit(
    {
      signedXrpTransaction: signed,
      unsignedXrpTransaction: unsigned,
    }: SignedXrpTransactionResult,
    networkId: string,
  ): Promise<BroadcastedTransactionResult> {
    const response = await this.core
      .broadcastRPC(
        { method: "submit", params: [{ tx_blob: signed.tx_blob }] },
        { name: XRP_FAMILY, chainId: networkId },
      )
      .catch((error: unknown) => {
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
    return {
      hash: signed.hash,
      rawTransaction: serializeForDevice(unsigned),
      signedRawTransaction: signed.tx_blob,
    };
  }

  private trackCompletion(
    { hash, rawTransaction }: BroadcastedTransactionResult,
    unsigned: XrpTransaction,
  ): void {
    try {
      this.core.trackTransactionCompleted({
        family: XRP_FAMILY,
        transactionHash: hash,
        unsignedTransaction: rawTransaction,
        recipientAddress: getXrpDestination(unsigned),
      });
    } catch (error) {
      this.logger.warn("Could not track the XRP transaction submission", {
        error,
      });
    }
  }
}
