import type {
  CoreFacade,
  ProviderAccount,
  SignFlowStatus,
} from "@ledgerhq/ledger-wallet-provider-core";
import { inject, injectable } from "inversify";
import { catchError, defer, from, type Observable, of, switchMap } from "rxjs";

import { xrpProviderModuleTypes } from "../di/xrpProviderModuleTypes";
import {
  isXrpSignatureResult,
  type SignedXrpTransactionResult,
  type XrpSignatureResult,
} from "../model/XrpSignedResult";
import type { XrpTransaction } from "../model/XrpTransaction";
import { autofillTransaction, type XrplRequest } from "../utils/xrpAutofill";
import {
  attachXrpSignature,
  serializeForDevice,
  withSigningFields,
} from "../utils/xrpTransaction";
import { XRP_FAMILY } from "../utils/xrpUtils";
import type { SignXrpTransaction } from "./SignXrpTransaction";

@injectable()
export class AutofillAndSignXrpTransaction {
  constructor(
    @inject(xrpProviderModuleTypes.CoreFacade)
    private readonly core: CoreFacade,
    @inject(xrpProviderModuleTypes.SignTransactionUseCase)
    private readonly signXrp: SignXrpTransaction,
  ) {}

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
                status.status === "success" && isXrpSignatureResult(status.data)
                  ? this.attachSignature(filled, account, status.data)
                  : of(status),
              ),
            ),
        ),
        catchError((error: unknown) => of(errorStatus(error))),
      );
  }

  private attachSignature(
    filled: XrpTransaction,
    account: ProviderAccount,
    { xrpSignature, signingPubKey }: XrpSignatureResult,
  ): Observable<SignFlowStatus> {
    const attach = async (): Promise<SignFlowStatus> => {
      const unsigned = withSigningFields(
        filled,
        account.freshAddress,
        signingPubKey,
      );
      const data: SignedXrpTransactionResult = {
        signedXrpTransaction: await attachXrpSignature(unsigned, xrpSignature),
        rawTransaction: serializeForDevice(unsigned),
      };
      return { signType: "transaction", status: "success", data };
    };
    return from(attach()).pipe(
      catchError((error: unknown) => of(errorStatus(error))),
    );
  }
}

function errorStatus(error: unknown): SignFlowStatus {
  return { signType: "transaction", status: "error", error };
}
