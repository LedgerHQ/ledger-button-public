export const xrpProviderModuleTypes = {
  CoreFacade: Symbol.for("XrpCoreFacade"),
  BlockchainConfig: Symbol.for("XrpBlockchainConfig"),
  SignTransactionUseCase: Symbol.for("XrpSignTransactionUseCase"),
  BuildContextModuleUseCase: Symbol.for("XrpBuildContextModuleUseCase"),
  AutofillAndSignTransactionUseCase: Symbol.for(
    "XrpAutofillAndSignTransactionUseCase",
  ),
  SignAndSubmitTransactionUseCase: Symbol.for(
    "XrpSignAndSubmitTransactionUseCase",
  ),
} as const;
