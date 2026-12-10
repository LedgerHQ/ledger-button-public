import {
  type DeviceActionState,
  DeviceActionStatus,
} from "@ledgerhq/device-management-kit";
import type {
  BlockchainConfig,
  CoreFacade,
  ProviderAccount,
  ProviderLogger,
  SignFlowStatus,
} from "@ledgerhq/ledger-wallet-provider-core";
import {
  createOpenAppConfig,
  waitForDeviceSession,
} from "@ledgerhq/ledger-wallet-provider-core";
import { inject, injectable } from "inversify";
import { catchError, defer, from, map, Observable, of, switchMap } from "rxjs";

import { SignXrpTransactionFlowDeviceAction } from "../device-action/SignXrpTransactionFlowDeviceAction";
import type {
  SignXrpTransactionFlowDAError,
  SignXrpTransactionFlowDAIntermediateValue,
  SignXrpTransactionFlowDAOutput,
} from "../device-action/SignXrpTransactionFlowDeviceActionTypes";
import { xrpProviderModuleTypes } from "../di/xrpProviderModuleTypes";
import {
  isXrpTransactionSignature,
  type SignedXrpTransactionResult,
  type XrpTransactionSignature,
} from "../model/XrpSignedResult";
import type { XrpTransaction } from "../model/XrpTransaction";
import { normalizeXrpDeviceError } from "../utils/normalizeXrpDeviceError";
import { autofillTransaction } from "../utils/xrpAutofill";
import {
  attachXrpSignature,
  serializeForDevice,
  withSigningFields,
} from "../utils/xrpTransaction";
import { getXrpDerivationPath, XRP_FAMILY } from "../utils/xrpUtils";
import { BuildXrpContextModule } from "./BuildXrpContextModule";

type SignXrpTransactionFlowDAState = DeviceActionState<
  SignXrpTransactionFlowDAOutput,
  SignXrpTransactionFlowDAError,
  SignXrpTransactionFlowDAIntermediateValue
>;

@injectable()
export class SignXrpTransaction {
  private readonly logger: ProviderLogger;

  constructor(
    @inject(xrpProviderModuleTypes.CoreFacade)
    private readonly core: CoreFacade,
    @inject(xrpProviderModuleTypes.BlockchainConfig)
    private readonly blockchainConfig: BlockchainConfig,
    @inject(xrpProviderModuleTypes.BuildContextModuleUseCase)
    private readonly buildContextModule: BuildXrpContextModule,
  ) {
    this.logger = this.core.getLogger("[SignXrpTransaction]");
  }

  // Every attempt autofills again, so a retry gets a fresh Fee and
  // LastLedgerSequence, but keeps the first Sequence: a retry after a lost
  // submit answer is refused instead of paying twice.
  execute(
    tx: XrpTransaction,
    account: ProviderAccount,
    networkId: string,
  ): () => Observable<SignFlowStatus> {
    let sequence = tx.Sequence;

    return () =>
      defer(async () => {
        // TODO: LBD-977 – inject XrpAutofillService instead of calling autofillTransaction
        const filled = await autofillTransaction(
          { ...tx, Sequence: sequence },
          account.freshAddress,
          (method, params) =>
            this.core.broadcastRPC(
              { method, params: [params] },
              { name: XRP_FAMILY, chainId: networkId },
            ),
        );
        sequence = filled.Sequence;
        return filled;
      }).pipe(
        switchMap((filled) =>
          this.signOnDevice(filled, account).pipe(
            switchMap((status) =>
              status.status === "success" && isXrpTransactionSignature(status.data)
                ? from(this.attachSignature(filled, account, status.data))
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

  private signOnDevice(
    tx: XrpTransaction,
    account: ProviderAccount,
  ): Observable<SignFlowStatus> {
    return waitForDeviceSession(this.core).pipe(
      switchMap(({ dmk, sessionId }) => {
        this.core.trackTransactionStarted(XRP_FAMILY);
        const contextModule = this.buildContextModule.execute();

        const deviceAction = new SignXrpTransactionFlowDeviceAction({
          input: {
            derivationPath: getXrpDerivationPath(account),
            transaction: tx,
            expectedAddress: account.freshAddress,
            openAppInput: createOpenAppConfig(this.blockchainConfig),
            contextModule,
          },
          inspect: false,
        });

        return dmk
          .executeDeviceAction({ sessionId, deviceAction })
          .observable.pipe(map((state) => this.toSignFlowStatus(state)));
      }),
      catchError((error) => of(this.toDeviceErrorStatus(error))),
    );
  }

  private async attachSignature(
    filled: XrpTransaction,
    account: ProviderAccount,
    { xrpSignature, signingPubKey }: XrpTransactionSignature,
  ): Promise<SignFlowStatus> {
    const unsigned = withSigningFields(
      filled,
      account.freshAddress,
      signingPubKey,
    );
    const data: SignedXrpTransactionResult = {
      signedXrpTransaction: await attachXrpSignature(unsigned, xrpSignature),
      unsignedRawTransaction: serializeForDevice(unsigned),
    };
    return { signType: "transaction", status: "success", data };
  }

  private toSignFlowStatus(
    state: SignXrpTransactionFlowDAState,
  ): SignFlowStatus {
    switch (state.status) {
      case DeviceActionStatus.Pending:
        return state.intermediateValue.signFlowStatus;

      case DeviceActionStatus.Completed:
        return {
          signType: "transaction",
          status: "success",
          data: {
            xrpSignature: state.output.signature,
            signingPubKey: state.output.signingPubKey,
          },
        };

      case DeviceActionStatus.Error:
        return this.toDeviceErrorStatus(state.error);

      default:
        return {
          signType: "transaction",
          status: "debugging",
          message: `Status: ${state.status}`,
        };
    }
  }

  private toDeviceErrorStatus(error: unknown): SignFlowStatus {
    this.logger.error("Failed to sign XRP transaction", { error });
    return {
      signType: "transaction",
      status: "error",
      error: normalizeXrpDeviceError(error, this.blockchainConfig.appName),
    };
  }
}
