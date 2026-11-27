import { ContainerModule } from "inversify";

import { AutofillAndSignXrpTransaction } from "../use-case/AutofillAndSignXrpTransaction";
import { BuildXrpContextModule } from "../use-case/BuildXrpContextModule";
import { SignAndSubmitXrpTransaction } from "../use-case/SignAndSubmitXrpTransaction";
import { SignXrpTransaction } from "../use-case/SignXrpTransaction";
import { xrpProviderModuleTypes } from "./xrpProviderModuleTypes";

/**
 * Local Inversify module for the XRP provider. Loaded into the per-provider
 * container owned by {@link XrpBlockchainProvider}, on top of the
 * {@link xrpProviderModuleTypes.CoreFacade} and
 * {@link xrpProviderModuleTypes.BlockchainConfig} constants bound there.
 */
export function xrpProviderModule() {
  return new ContainerModule(({ bind }) => {
    bind(xrpProviderModuleTypes.SignTransactionUseCase).to(SignXrpTransaction);
    bind(xrpProviderModuleTypes.BuildContextModuleUseCase).to(
      BuildXrpContextModule,
    );
    bind(xrpProviderModuleTypes.AutofillAndSignTransactionUseCase).to(
      AutofillAndSignXrpTransaction,
    );
    bind(xrpProviderModuleTypes.SignAndSubmitTransactionUseCase).to(
      SignAndSubmitXrpTransaction,
    );
  });
}
