import type {
  BroadcastedTransactionResult,
  CoreFacade,
  ProviderAccount,
  ProviderLogger,
  SignFlowStatus,
} from "@ledgerhq/ledger-wallet-provider-core";
import { inject, injectable } from "inversify";
import {
  catchError,
  defer,
  from,
  map,
  type Observable,
  of,
  switchMap,
} from "rxjs";

import { xrpProviderModuleTypes } from "../di/xrpProviderModuleTypes";
import { type XrpApiError, XrpSubmitFailedError } from "../model/XrpApiError";
import {
  isSignedXrpTransactionResult,
  type SignedXrpTransactionResult,
} from "../model/XrpSignedResult";
import type { XrpTransaction } from "../model/XrpTransaction";
import { autofillTransaction, type XrplRequest } from "../utils/xrpAutofill";
import { assertSubmitAccepted } from "../utils/xrpSubmitResult";
import {
  assembleSignedTransaction,
  serializeForDevice,
  withSigningFields,
} from "../utils/xrpTransaction";
import { XRP_FAMILY } from "../utils/xrpUtils";
import type { SignXrpTransaction } from "./SignXrpTransaction";

@injectable()
export class SignAndSubmitXrpTransaction {
  private readonly logger: ProviderLogger;

  constructor(
    @inject(xrpProviderModuleTypes.CoreFacade)
    private readonly core: CoreFacade,
    @inject(xrpProviderModuleTypes.SignTransactionUseCase)
    private readonly signXrp: SignXrpTransaction,
  ) {
    this.logger = this.core.getLogger("[SignAndSubmitXrpTransaction]");
  }

  // Returns what the sign flow runs on each attempt (first try and retries).
  // Every attempt autofills again, so a retry gets a fresh Fee and
  // LastLedgerSequence, but keeps the first Sequence: a retry after a lost
  // submit answer is refused instead of paying twice.
  execute(
    tx: XrpTransaction,
    account: ProviderAccount,
    networkId: string,
  ): () => Observable<SignFlowStatus> {
    const request: XrplRequest = (method, params) =>
      this.core.broadcastRPC(
        { method, params: [params] },
        { name: XRP_FAMILY, chainId: networkId },
      );
    let sequence = tx.Sequence;

    return () =>
      defer(async () => {
        const filled = await autofillTransaction(
          { ...tx, Sequence: sequence },
          account.freshAddress,
          request,
        );
        sequence = filled.Sequence;
        return filled;
      }).pipe(
        switchMap((filled) =>
          this.signXrp
            .execute(filled, account)
            .pipe(
              switchMap((status) =>
                status.status === "success" &&
                isSignedXrpTransactionResult(status.data)
                  ? this.submit(filled, account, status.data, request)
                  : of(status),
              ),
            ),
        ),
        catchError((error: unknown) =>
          of<SignFlowStatus>({
            signType: "transaction",
            status: "error",
            error,
          }),
        ),
      );
  }

  private submit(
    filled: XrpTransaction,
    account: ProviderAccount,
    { xrpSignature, signingPubKey }: SignedXrpTransactionResult,
    request: XrplRequest,
  ): Observable<SignFlowStatus> {
    const submitted = async (): Promise<BroadcastedTransactionResult> => {
      const unsigned = withSigningFields(
        filled,
        account.freshAddress,
        signingPubKey,
      );
      const signed = await assembleSignedTransaction(unsigned, xrpSignature);
      const response = await request("submit", {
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
}
