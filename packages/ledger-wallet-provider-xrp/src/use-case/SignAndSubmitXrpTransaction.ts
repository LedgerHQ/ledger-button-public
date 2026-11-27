import type {
  BroadcastedTransactionResult,
  CoreFacade,
  ProviderAccount,
  ProviderLogger,
  SignFlowStatus,
} from "@ledgerhq/ledger-wallet-provider-core";
import { inject, injectable } from "inversify";
import { catchError, from, map, type Observable, of, switchMap } from "rxjs";

import { xrpProviderModuleTypes } from "../di/xrpProviderModuleTypes";
import { type XrpApiError, XrpSubmitFailedError } from "../model/XrpApiError";
import {
  isSignedXrpTransactionResult,
  type SignedXrpTransactionResult,
} from "../model/XrpSignedResult";
import type { XrpTransaction } from "../model/XrpTransaction";
import { assertSubmitAccepted } from "../utils/xrpSubmitResult";
import { getXrpDestination } from "../utils/xrpTransaction";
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
            ? from(this.submit(status.data, tx, networkId)).pipe(
                map((data): SignFlowStatus => ({
                  signType: "transaction",
                  status: "success",
                  data,
                })),
                catchError((error: unknown) =>
                  of<SignFlowStatus>({
                    signType: "transaction",
                    status: "error",
                    error,
                  }),
                ),
              )
            : of(status),
        ),
      );
  }

  private async submit(
    {
      signedXrpTransaction: signed,
      rawTransaction,
    }: SignedXrpTransactionResult,
    tx: XrpTransaction,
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
    this.core.trackTransactionCompleted({
      family: XRP_FAMILY,
      transactionHash: signed.hash,
      unsignedTransaction: rawTransaction,
      recipientAddress: getXrpDestination(tx),
    });
    return {
      hash: signed.hash,
      rawTransaction,
      signedRawTransaction: signed.tx_blob,
    };
  }
}
