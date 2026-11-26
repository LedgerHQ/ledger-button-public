export const xrpProviderModuleTypes = {
  CoreFacade: Symbol.for("XrpCoreFacade"),
  BlockchainConfig: Symbol.for("XrpBlockchainConfig"),
  SignTransactionUseCase: Symbol.for("XrpSignTransactionUseCase"),
  BuildContextModuleUseCase: Symbol.for("XrpBuildContextModuleUseCase"),
  TransactionSigner: Symbol.for("XrpTransactionSigner"),
} as const;
