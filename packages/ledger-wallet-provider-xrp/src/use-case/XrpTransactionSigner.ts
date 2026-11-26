import type {
  BroadcastedTransactionResult,
  CoreFacade,
  ProviderAccount,
  ProviderLogger,
  SignFlowStatus,
} from "@ledgerhq/ledger-wallet-provider-core";
import { inject, injectable } from "inversify";
import { catchError, defer, from, type Observable, of, switchMap } from "rxjs";

import { xrpProviderModuleTypes } from "../di/xrpProviderModuleTypes";
import { type XrpApiError, XrpSubmitFailedError } from "../model/XrpApiError";
import {
  isSignedXrpTransactionResult,
  type SignedXrpTransactionResult,
} from "../model/XrpSignedResult";
import type {
  SignedXrpTransaction,
  XrpTransaction,
} from "../model/XrpTransaction";
import { autofillTransaction, type XrplRequest } from "../utils/xrpAutofill";
import { assertSubmitAccepted } from "../utils/xrpSubmitResult";
import {
  assembleSignedTransaction,
  getXrpDestination,
  serializeForDevice,
  withSigningFields,
} from "../utils/xrpTransaction";
import { XRP_FAMILY } from "../utils/xrpUtils";
import type { SignXrpTransaction } from "./SignXrpTransaction";

type Attempt = () => Observable<SignFlowStatus>;

type AfterSigning = (
  signed: SignedXrpTransaction,
  unsigned: XrpTransaction,
  request: XrplRequest,
) => Promise<SignFlowStatus>;

@injectable()
export class XrpTransactionSigner {
  private readonly logger: ProviderLogger;

  constructor(
    @inject(xrpProviderModuleTypes.CoreFacade)
    private readonly core: CoreFacade,
    @inject(xrpProviderModuleTypes.SignTransactionUseCase)
    private readonly signXrp: SignXrpTransaction,
  ) {
    this.logger = this.core.getLogger("[XrpTransactionSigner]");
  }

  // Each returns what the sign flow runs on each attempt (first try and
  // retries): autofill, device signing, then assembling the signed blob.
  sign(
    tx: XrpTransaction,
    account: ProviderAccount,
    networkId: string,
  ): Attempt {
    return this.attempts(tx, account, networkId, async (signed) => ({
      signType: "transaction",
      status: "success",
      data: { assembledXrpTransaction: signed },
    }));
  }

  signAndSubmit(
    tx: XrpTransaction,
    account: ProviderAccount,
    networkId: string,
  ): Attempt {
    return this.attempts(
      tx,
      account,
      networkId,
      async (signed, unsigned, request) => {
        const data = await this.submit(signed, unsigned, request);
        this.trackCompletion(data, unsigned);
        return { signType: "transaction", status: "success", data };
      },
    );
  }

  // Every attempt autofills again, so a retry gets a fresh Fee and
  // LastLedgerSequence, but keeps the first Sequence: a retry after a lost
  // submit answer is refused instead of paying twice.
  private attempts(
    tx: XrpTransaction,
    account: ProviderAccount,
    networkId: string,
    afterSigning: AfterSigning,
  ): Attempt {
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
                  ? this.assembleThen(
                      filled,
                      account,
                      status.data,
                      request,
                      afterSigning,
                    )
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

  private assembleThen(
    filled: XrpTransaction,
    account: ProviderAccount,
    { xrpSignature, signingPubKey }: SignedXrpTransactionResult,
    request: XrplRequest,
    afterSigning: AfterSigning,
  ): Observable<SignFlowStatus> {
    const done = async () => {
      const unsigned = withSigningFields(
        filled,
        account.freshAddress,
        signingPubKey,
      );
      const signed = await assembleSignedTransaction(unsigned, xrpSignature);
      return afterSigning(signed, unsigned, request);
    };
    return from(done()).pipe(
      catchError((error: unknown) =>
        of<SignFlowStatus>({
          signType: "transaction",
          status: "error",
          error,
        }),
      ),
    );
  }

  private async submit(
    signed: SignedXrpTransaction,
    unsigned: XrpTransaction,
    request: XrplRequest,
  ): Promise<BroadcastedTransactionResult> {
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
  }

  // Completion and invoicing event. Never throws: the transaction is sent.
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
