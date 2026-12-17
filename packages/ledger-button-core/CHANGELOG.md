## 2.0.4 (2026-12-09)

### 🩹 Fixes

- Use the public Cloud Sync host `cloud-sync.api.live.ledger.com` in production, as the direct AWS host no longer accepts connections from outside the Ledger network and made the connection fail before account selection, and use `cloud-sync-backend.api.ledger-test.com` in staging ([c12f0632](https://github.com/LedgerHQ/ledger-button/commit/c12f0632), [8daffb8a](https://github.com/LedgerHQ/ledger-button/commit/8daffb8a))

### ❤️ Thank You

- Claude Sonnet 5.5
- Pierre Vautherin

## 2.0.3 (2026-11-02)

### 🩹 Fixes

- Upgrade the Solana signer kit to 1.15.0 to support Solana v1 transactions, with the Device Management Kit 1.11.0 and the context module 2.8.0 it requires ([8a92e7d2](https://github.com/LedgerHQ/ledger-button/commit/8a92e7d2))

### ❤️ Thank You

- Claude Opus 5.5
- Pierre Vautherin

## 2.0.2 (2026-10-14)

This was a version bump only for @ledgerhq/ledger-wallet-provider-core to align it with other projects, there were no code changes.

## 2.0.1 (2026-10-05)

### 🩹 Fixes

- Add a trial environment that routes Clear Signing and Transaction Check to the connect gateway. ([74ad9f55](https://github.com/LedgerHQ/ledger-button/commit/74ad9f55))

### ❤️ Thank You

- Cursor @cursoragent
- pdeville-ledger

# 2.0.0 (2026-09-30)

### 🚀 Features

- Enable blockchain tracking ([2bad6fab](https://github.com/LedgerHQ/ledger-button/commit/2bad6fab))
- Fetch dApp config from the API. ([bd598731](https://github.com/LedgerHQ/ledger-button/commit/bd598731))
- Update CAL call for SPL tokens ([6d419c6d](https://github.com/LedgerHQ/ledger-button/commit/6d419c6d))
- Handle wallet multi-chain disconnect ([973f45d5](https://github.com/LedgerHQ/ledger-button/commit/973f45d5))
- Add dApp config override in settings ([7995fb65](https://github.com/LedgerHQ/ledger-button/commit/7995fb65))
- Route Solana broadcast through the button backend. ([aa17dfca](https://github.com/LedgerHQ/ledger-button/commit/aa17dfca))
- Fix account selection not working after disconnection ([7dbfed71](https://github.com/LedgerHQ/ledger-button/commit/7dbfed71))
- Add configurable DMK log level. ([0ec1bc05](https://github.com/LedgerHQ/ledger-button/commit/0ec1bc05))
- Enhance Network selection screen ([f53a6e95](https://github.com/LedgerHQ/ledger-button/commit/f53a6e95))
- Port currency capability onto blockchain providers. The public `formatBalance` helper now takes `(rawBalance, decimals, ticker, options?)` — `decimals` is required and the `currencyId` argument is gone, since callers resolve decimals through CAL and the provider that owns the currency. The public `BlockchainProvider` interface now exposes a single `describeCurrency(currencyId)` / `describeNetwork(networkId)` pair returning a `CurrencyDescriptor` (`currencyId`, `family`, `networkId`, `nativeDecimals`), replacing `isSupportedCurrency`, `getNativeDecimals`, `resolveNetwork` and `resolveCurrencyId`. ([629526c7](https://github.com/LedgerHQ/ledger-button/commit/629526c7))
- Move sign-flow derivations from the UI into core. `WalletNavigationIntent` is now discriminated on `name` and its `signTransaction` variant carries an explicit `SignIntentParams` descriptor (`family`, `type`, `broadcast`) instead of an `unknown` payload. Core also exposes `observeBroadcastedTransaction(hash)`, which owns the `processing` -> `validated` lifecycle and resolves the explorer link, so the UI no longer re-derives either. ([1f10a55d](https://github.com/LedgerHQ/ledger-button/commit/1f10a55d))

  BREAKING: `WalletNavigationIntent.params` is no longer `unknown`. Consumers narrowing it to the sign-params types must read the descriptor instead.

- Implement the Wallet Standard `solana:signAndSendTransaction` feature: sign the transaction on the device, broadcast it inside the sign flow so failures surface in the modal and successes are tracked as pending transactions, and return the transaction signature. Solana broadcasts temporarily go through Ledger's public Solana node proxy while the button backend does not support them. Pending transactions, their confirmation polling, the account refresh and the explorer link are now scoped to the family the transaction was signed for instead of the active one. A pending transaction whose amount cannot be read from the signed payload no longer displays a misleading `0` amount. ([07338b4c](https://github.com/LedgerHQ/ledger-button/commit/07338b4c))
- Propagate Solana account switch to the dApp via a Wallet Standard `change` event ([b8a4d4d2](https://github.com/LedgerHQ/ledger-button/commit/b8a4d4d2))
- Add Solana transaction signing: a composite `SignSolanaTransactionFlowDeviceAction` (open app, get address, verify base58 address, sign) wired through a new `SignSolanaTransaction` use-case and a per-provider Inversify container, exposed via `LedgerSolanaWallet`'s `solana:signTransaction` Wallet Standard method. ([2b08735f](https://github.com/LedgerHQ/ledger-button/commit/2b08735f))

### 🩹 Fixes

- Surface a device disconnection during discovery or signing with reconnection guidance. A dismissed browser device picker stays silent, and an error emitted while the signing screen is unmounted remains visible when it mounts again. ([3c3a601b](https://github.com/LedgerHQ/ledger-button/commit/3c3a601b))
- Keep one DI container for the lifetime of the SDK so a reconnect still reaches the live device session. ([0ab05988](https://github.com/LedgerHQ/ledger-button/commit/0ab05988))
- Clear the cached DMK session whenever a device disconnects and before reconnecting. A failed release no longer blocks the next connection, a dead cached session is dropped as soon as DMK disowns it, and waiting for a device session times out instead of polling forever. ([4ba99218](https://github.com/LedgerHQ/ledger-button/commit/4ba99218))
- Show dedicated firmware outdated error screen ([08ca08c5](https://github.com/LedgerHQ/ledger-button/commit/08ca08c5))
- Apply dApp config minVersion when opening device apps. ([25cdd974](https://github.com/LedgerHQ/ledger-button/commit/25cdd974))
- Upgrade the build tooling to Vite 8 (Rolldown) and Vitest 5. Package bundles are now produced by Rolldown via `build.rolldownOptions`, and the Oxc decorator helpers (`@oxc-project/runtime`) are inlined instead of being left as an external runtime dependency. ([1c13df25](https://github.com/LedgerHQ/ledger-button/commit/1c13df25))
- Bump Zod catalog to 4.5.4 and drop the 4.4+ override. ([f9337d7e](https://github.com/LedgerHQ/ledger-button/commit/f9337d7e))
- Bump catalog patches: ethers 6.17, lit 3.3.3, @floating-ui/dom 1.8, and related lint/test tooling. Leave fake-indexeddb on 6.0.x (6.2 hangs IndexedDB tests). ([54c8599c](https://github.com/LedgerHQ/ledger-button/commit/54c8599c))
- Bump `@ledgerhq/device-management-kit` to 1.9.0 and `@ledgerhq/device-signer-kit-ethereum` to 1.18.0. ([765a4bca](https://github.com/LedgerHQ/ledger-button/commit/765a4bca))
- Upgrade TypeScript to 6.0.3 ([f0ad775a](https://github.com/LedgerHQ/ledger-button/commit/f0ad775a))
- Bump Lumen design packages and Tailwind CSS to 4.3.3. ([2c21b785](https://github.com/LedgerHQ/ledger-button/commit/2c21b785))
- Remove the eth_getBalance RPC fallback when CoinService native-balance fetch fails. ([27746883](https://github.com/LedgerHQ/ledger-button/commit/27746883))
- Bump Device Management Kit stack to latest stable releases (DMK 1.8.0, context-module 2.5.0, ethereum signer 1.17.0). ([7de16c54](https://github.com/LedgerHQ/ledger-button/commit/7de16c54))
- Keep runtime dependencies external instead of inlining them, so a dApp loads a single copy of the core, the Device Management Kit and RxJS. `rxjs`, `xstate`, `purify-ts` and `@ledgerhq/device-management-kit` are now peer dependencies of the provider packages; npm 7+, pnpm and Yarn Berry install them automatically. ([0e4e5580](https://github.com/LedgerHQ/ledger-button/commit/0e4e5580))
- Move vitest to devDependencies and exclude mock files from the core library build. ([001e40a8](https://github.com/LedgerHQ/ledger-button/commit/001e40a8))
- Pin Device Management Kit stack to develop snapshot 0.0.0-develop-20260819092631. ([02d56c9f](https://github.com/LedgerHQ/ledger-button/commit/02d56c9f))
- Omit the `.js` extension on relative and aliased imports. The workspace uses `moduleResolution: bundler`. Real package subpaths such as `lit/decorators.js` are unchanged. ([dfdce6c1](https://github.com/LedgerHQ/ledger-button/commit/dfdce6c1))
- Replace deep relative imports with the `@api/*`, `@internal/*` and `@schemas/*` path aliases. The public API is unchanged: the build rewrites the aliases back to relative paths, and only the ordering of statements inside the bundle and the declarations shifts, as it follows import order. ([b58050a8](https://github.com/LedgerHQ/ledger-button/commit/b58050a8))
- Move Account and TransactionHistory types into api/model ([bd1bce50](https://github.com/LedgerHQ/ledger-button/commit/bd1bce50))
- Align feature folders with Wallet Experience conventions: rename `usecase`/`usecases` to `use-case`, flatten nested `MigrateDbUseCase`, and move consent into `service/` + `di/`. ([a0b9fdcb](https://github.com/LedgerHQ/ledger-button/commit/a0b9fdcb))
- Move remaining Inversify `*Module` / `*ModuleTypes` files into per-feature `di/` folders to align with Wallet Experience project structure conventions. ([0ebc1029](https://github.com/LedgerHQ/ledger-button/commit/0ebc1029))
- Flatten `ledger-solana-wallet` into `solana-provider` and move Inversify wiring into `di/` to align with Wallet Experience project structure conventions. ([a778ebbd](https://github.com/LedgerHQ/ledger-button/commit/a778ebbd))
- Flatten `ledger-eip1193` into `evm-provider` and move Inversify wiring into `di/` to align with Wallet Experience project structure conventions. ([b321306f](https://github.com/LedgerHQ/ledger-button/commit/b321306f))
- Allow a per-dependency `minVersion` in `BlockchainConfig`: `BlockchainAppDependencies.dependencies` is now `BlockchainAppDependency[]` (`{ name, minVersion? }`) instead of `string[]` with a single top-level `minVersion` shared across all dependencies. ([b10cb20a](https://github.com/LedgerHQ/ledger-button/commit/b10cb20a))
- Move account list derivation into the core: new `observeAccountGroups()` stream emits accounts already grouped by address, sorted and filtered by search, with their total fiat value and display tokens computed, and new `observeNetworksForSelectedAddress()` / `selectAccountForNetwork()` expose the network breakdown consumers used to rebuild themselves. ([109091c4](https://github.com/LedgerHQ/ledger-button/commit/109091c4))
- Remove internal ticket references and obsolete scope comments from source files. ([4906cba0](https://github.com/LedgerHQ/ledger-button/commit/4906cba0))
- Remove dApp config v1, migrate consumers to v2 ([b0eed397](https://github.com/LedgerHQ/ledger-button/commit/b0eed397))
- Bump DMK 1.9.1 + SOL signer kit 1.13.1 ([fb7fd0cb](https://github.com/LedgerHQ/ledger-button/commit/fb7fd0cb))
- Bump signer-kit Solana to 1.13.3 & DMK to 1.10.0 ([6ee926de](https://github.com/LedgerHQ/ledger-button/commit/6ee926de))
- Throw a `NoBlockchainProviderError` at the start of `initializeLedgerProvider` when no blockchain factory is passed. ([044f636f](https://github.com/LedgerHQ/ledger-button/commit/044f636f))

### ⚠️ Breaking Changes

- Extract EVM and Solana into provider packages with host-wired factories. ([e5a43e11](https://github.com/LedgerHQ/ledger-button/commit/e5a43e11))
- Move the EVM get-address model and the EIP-1193 / EIP-6963 contracts from core to the EVM provider package, and stop re-exporting the EIP contracts from `@ledgerhq/ledger-wallet-provider`. Import them from `@ledgerhq/ledger-wallet-provider-evm` instead. ([7bdfea4a](https://github.com/LedgerHQ/ledger-button/commit/7bdfea4a))

  The `method` field of `SignTransactionParams` and `SignRawTransactionParams` is now typed as `string` in core, since the `RpcMethods` union it used to reference is owned by the EVM provider.

- Move the Solana cluster and JSON-RPC contracts from core to `@ledgerhq/ledger-wallet-provider-solana`. Import `SolanaCluster`, `SolanaJSONRPCRequest`, and related contracts from the Solana provider package instead. ([392ea201](https://github.com/LedgerHQ/ledger-button/commit/392ea201))
- Move chain-specific signing parameter contracts and guards out of core and into their owning EVM and Solana provider packages. Providers now send chain-neutral broadcast metadata to core for pending-transaction tracking, and core no longer depends on `@ledgerhq/device-signer-kit-ethereum`. ([603848dc](https://github.com/LedgerHQ/ledger-button/commit/603848dc))

  `SignTransactionParams`, `SignRawTransactionParams`, `SignPersonalMessageParams`, `SignTypedMessageParams`, `Transaction` and their guards now come from `@ledgerhq/ledger-wallet-provider-evm`; `SignSolanaTransactionParams`, `SignSolanaMessageParams` and their guards from `@ledgerhq/ledger-wallet-provider-solana`.

- Internalize DAppConfig check into BlockchainProviderFactory ([3e2b40e8](https://github.com/LedgerHQ/ledger-button/commit/3e2b40e8))

### ❤️ Thank You

- Claude Sonnet 5
- Cursor @cursoragent
- Mathieu Bertin
- pdeville-ledger
- Pierre Vautherin

## 1.4.3 (2026-09-16)

### 🩹 Fixes

- Add support for the Arc network (chain ID 5042), including CoinService gas-fee estimation. ([fd3ae549](https://github.com/LedgerHQ/ledger-button/commit/fd3ae549))
- Fall back to the default Ledger config in the dApp Config v2 stub when the current dApp isn't onboarded yet, instead of failing initialization entirely. ([fd3ae549](https://github.com/LedgerHQ/ledger-button/commit/fd3ae549))

### ❤️ Thank You

- Mathieu Bertin

## 1.4.2 (2026-08-18)

### 🩹 Fixes

- Update Rango dApp identifier ([d9a2924d](https://github.com/LedgerHQ/ledger-button/commit/d9a2924d))

### ❤️ Thank You

- Pierre Vautherin

## 1.4.1 (2026-08-18)

### 🩹 Fixes

- Add dApp Rango in stub config ([9a08f339](https://github.com/LedgerHQ/ledger-button-public/commit/9a08f339))

### ❤️ Thank You

- Pierre Vautherin

## 1.4.0 (2026-07-28)

### 🚀 Features

- Use browser language as preferred language for onboarding ([7b8ef86d](https://github.com/LedgerHQ/ledger-button/commit/7b8ef86d))
- Introduce developer mode with Feature Flags selection ([fe0ab709](https://github.com/LedgerHQ/ledger-button/commit/fe0ab709))
- Add a blockchain-family switcher to the home screen. When more than one family is connected, a tab bar lets the user switch the active family; the selected account is loaded lazily per family, cached for instant switch-back, and refreshed silently in the background. ([8ba1c05e](https://github.com/LedgerHQ/ledger-button/commit/8ba1c05e))

  Also fix connecting a second family: a family-specific connection request (e.g. an EVM `eth_requestAccounts` while only Solana is connected) now reaches the account picker instead of being short-circuited to the home of the already-connected family. Navigation intents carry the requested `family`, and the root navigation checks that specific family rather than any active selection.

- Introduce an active-family seam in the core context: add family-agnostic selected-account accessors (`getActiveSelectedAccount`, `getActiveFamily`, `getConnectedFamilies`, `setActiveFamily`) and an `activeFamily` field driven by a new `active_family_changed` context event. Removes the unused public `observeSelectedAccountChanges` API (breaking). ([6c9c925d](https://github.com/LedgerHQ/ledger-button/commit/6c9c925d))
- Filter the onboarding account selection by the requesting blockchain family: EVM (`eth_requestAccounts`) and Solana (Wallet Standard `connect`) requests now only list accounts compatible with the requesting dApp, while manual selection still shows every account. ([2a48b78f](https://github.com/LedgerHQ/ledger-button/commit/2a48b78f))
- Internalize EVM sign flow in EvmBlockchainProvider ([aa1b079c](https://github.com/LedgerHQ/ledger-button/commit/aa1b079c))
- Implement BlockchainProvider and WalletProvider for EVM and Solana ([c673dd05](https://github.com/LedgerHQ/ledger-button/commit/c673dd05))
- Extract WalletProviderHostService from LedgerButtonCore ([1f53c0b6](https://github.com/LedgerHQ/ledger-button/commit/1f53c0b6))
- Add Wallet Providers ([494064ca](https://github.com/LedgerHQ/ledger-button/commit/494064ca))
- Refactor Account handling ([36fac279](https://github.com/LedgerHQ/ledger-button/commit/36fac279))
- Handle OutOfMemory Error from DMK or unability to install app. ([50a7ee4e](https://github.com/LedgerHQ/ledger-button/commit/50a7ee4e))
- Add Solana off-chain message signing (solana:signMessage): sign messages through the Solana off-chain message spec envelope (V0) via @ledgerhq/device-signer-kit-solana, wired into the Wallet Standard Ledger Solana wallet and the shared signing modal pipeline ([7fa0e293](https://github.com/LedgerHQ/ledger-button/commit/7fa0e293))
- Add Solana Wallet Standard connection (connection-only): register a Ledger Solana wallet (standard:connect/disconnect/events + solana:\* chains) that is discoverable and connectable by Solana dApps via the Wallet Standard ([f14d1878](https://github.com/LedgerHQ/ledger-button/commit/f14d1878))
- Add V2 dApp config use case for multi-blockchain support ([e0044442](https://github.com/LedgerHQ/ledger-button/commit/e0044442))
- Add normalizeAddressForCurrency seam so Solana base58 addresses are preserved while EVM addresses are still lowercased ([de018c90](https://github.com/LedgerHQ/ledger-button/commit/de018c90))
- Resolve native decimals per-currency via CAL with per-chain fallback (EVM = 18, Solana = 9) ([1410b994](https://github.com/LedgerHQ/ledger-button/commit/1410b994))
- Make resolveNetworkSlug chain-agnostic (EVM + Solana) ([ffc82421](https://github.com/LedgerHQ/ledger-button/commit/ffc82421))
- Add a "View all transactions" link at the bottom of the Home transaction history tab that deep-links to the selected account in Ledger Wallet (`ledgerwallet://account`), with `view_all_transactions_clicked` product analytics. ([dfce23a1](https://github.com/LedgerHQ/ledger-button/commit/dfce23a1))

### 🩹 Fixes

- Fix CoinServiceBroadcastResponse not handled in broadcast flow ([f64d2599](https://github.com/LedgerHQ/ledger-button/commit/f64d2599))
- Decouple signed-result types per blockchain family via an inversion-of-control registry (DIP + Open/Closed): `api` owns an empty `SignedResultRegistry` seam and derives the shared `SignedResults` transport union from it, while each family owns its result union in its own folder and augments the registry there (EVM's `EvmSignedResult` now lives in `internal/evm-provider`). `api` no longer references any family code, and adding a family (Solana, BTC, XRP, ...) touches only that family's folder. A compile-time guard fails the build if the registry is empty (guards against `SignedResults` silently collapsing to `never`). Type-level only, no runtime change. ([5881da62](https://github.com/LedgerHQ/ledger-button/commit/5881da62))
- Extract the shared waitForDeviceSession device-session polling helper into internal/blockchain-provider/utils, removing the duplicated EVM copy and the Solana-to-EVM cross-family import. ([5f231a6b](https://github.com/LedgerHQ/ledger-button/commit/5f231a6b))
- Migrate internal and UI consumers to resolve the selected account through the active family. Pending-transaction tracking, transaction notifiers, navigation and the sign flow now rely on `getActiveSelectedAccount`/`getActiveFamily` instead of a hard-coded family, with no behavior change for single-family setups. ([7a2f0a38](https://github.com/LedgerHQ/ledger-button/commit/7a2f0a38))
- Add the `@ledgerhq/device-signer-kit-solana` dependency and bump the Device Management Kit stack (`device-management-kit`, `context-module`, `device-transport-kit-web-hid`) to compatible versions. ([b004fba7](https://github.com/LedgerHQ/ledger-button/commit/b004fba7))
- Add DeviceOutOfMemoryError tracking ([e190e94b](https://github.com/LedgerHQ/ledger-button/commit/e190e94b))
- Extract ContextModule and EthSigner construction into dedicated use cases ([17da6275](https://github.com/LedgerHQ/ledger-button/commit/17da6275))
- Make initializeLedgerProvider chain-agnostic: EVM (EIP-6963) and Solana (Wallet Standard) now register through a single, extensible per-chain seam, and the cleanup function fully unregisters every provider — including the Solana wallet, which previously stayed registered after cleanup. ([e5c16b49](https://github.com/LedgerHQ/ledger-button/commit/e5c16b49))
- Align the Solana cluster moniker (mainnet-beta -> mainnet) with @solana/kit conventions ([9ee862fc](https://github.com/LedgerHQ/ledger-button/commit/9ee862fc))
- Split derivation path utils per currency family and resolve Solana derivation path from the account derivation mode (solanaMain/solanaBip44Change/solanaSub) ([ad4fdd53](https://github.com/LedgerHQ/ledger-button/commit/ad4fdd53))
- Remove hard-coded decimal fallbacks and centralise fallback logic inside formatBalance ([7cc750bd](https://github.com/LedgerHQ/ledger-button/commit/7cc750bd))
- Hydrate token fiat values when native balance is zero ([46825342](https://github.com/LedgerHQ/ledger-button/commit/46825342))
- Handle user rejection during open app phase to show dedicated error screen instead of generic error ([72e96943](https://github.com/LedgerHQ/ledger-button/commit/72e96943))
- Detect un-onboarded device on connect ([59409cf9](https://github.com/LedgerHQ/ledger-button/commit/59409cf9))

### ❤️ Thank You

- Cursor @cursoragent
- Mathieu Bertin
- pdeville-ledger
- Pierre Vautherin

## 1.3.2 (2026-07-21)

### 🧹 Chores

- Version bump only for @ledgerhq/ledger-wallet-provider-core; no code changes.

### 🩹 Fixes

- Move Storybook packages to devDependencies and bump to 9.1.19 to clear HIGH security advisories (GHSA-mjf5-7g4m-gx5w, GHSA-8452-54wp-rmv6) for SDK consumers ([30f0bee8](https://github.com/LedgerHQ/ledger-button/commit/30f0bee8))

### ❤️ Thank You

- Pierre Vautherin

## 1.3.0 (2026-06-01)

### 🚀 Features

- Introduce grouped accounts ([66375e8e](https://github.com/LedgerHQ/ledger-button/commit/66375e8e))
- Use Fiat detailed endpoint ([9e8dc617](https://github.com/LedgerHQ/ledger-button/commit/9e8dc617))
- Track language and currency change ([be1d4b0b](https://github.com/LedgerHQ/ledger-button/commit/be1d4b0b))
- Track "View transaction details" clicks on the success screen and on transaction history rows ([e81fcde6](https://github.com/LedgerHQ/ledger-button/commit/e81fcde6))
- Add refresh and add-account buttons in the select account modal, and a `forceRefresh` option on `getAccounts` to re-fetch accounts from cloud sync ([fddc1193](https://github.com/LedgerHQ/ledger-button/commit/fddc1193))
- Handle PreferredCurrency selection and storage. Update fiat balances. Enhance fiat balance formatting. ([afd06c5a](https://github.com/LedgerHQ/ledger-button/commit/afd06c5a))
- Move LedgerEIP1193Provider into ledger-button-core and expose it (along with EvmProviderUI and isBlockingRequestMethod) from the public API ([08903e06](https://github.com/LedgerHQ/ledger-button/commit/08903e06))
- Rework transaction history datasource around Coin Service account operations and surface richer transaction items (status, kind, direction, fees) in the UI with dedicated Failed and Fees rendering. ([4403f7fe](https://github.com/LedgerHQ/ledger-button/commit/4403f7fe))

  `TransactionHistoryDataSource` now exposes only neutral `TransactionHistoryEntry` / `TransactionHistoryPage` types, while all Coin Service-shaped DTOs and the `currencyId` -> network-slug resolution are confined to `datasource/coinService/`. `FetchTransactionHistoryUseCase` and `ConfirmPendingTransactionsUseCase` consume the normalized types directly and accept `currencyId`, no longer leaking Coin Service concepts (such as the `network` parameter) up through the call graph.

  Move presentation out of the use case: `TransactionHistoryItem` now carries raw values and a structured `asset` (and optional `fee.asset`) instead of pre-formatted strings; the per-currency explorer URL template lives on `TransactionHistoryResult`/`DetailedAccount.transactionExplorerUrlTemplate` so the UI presenter (`ledger-home-controller`'s `mapHistoryItemToListItem`) does its own balance formatting and explorer-URL substitution. The boundary type `TransactionHistoryEntry` no longer carries Coin Service-flavored vocabulary: `direction` is now a `TransactionDirection` and `isFees` was renamed to `isFeeOnlyOperation`.

  Follow-up (not in this change): apply the same view-model extraction to `PendingTransaction`, which still carries `formattedValue`, `ticker`, `currencyName`, and `explorerUrl` directly on the domain type.

- Handle PreferredLanguage storage ([ac818f50](https://github.com/LedgerHQ/ledger-button/commit/ac818f50))
- Add minimal Solana provider module scaffold (DI, cluster utils, RPC datasource stub) ([488ebf73](https://github.com/LedgerHQ/ledger-button/commit/488ebf73))
- Add transaction confirmation notifications ([5ebea04d](https://github.com/LedgerHQ/ledger-button/commit/5ebea04d))

### 🩹 Fixes

- Limit transaction history to 20 items ([a0d8f0b8](https://github.com/LedgerHQ/ledger-button/commit/a0d8f0b8))
- Sync account names index ([01a378e0](https://github.com/LedgerHQ/ledger-button/commit/01a378e0))
- Update DMK to latest versions for blind signing tracking ([dabf084c](https://github.com/LedgerHQ/ledger-button/commit/dabf084c))
- Add initial value to Array.reduce calls in date range helpers ([ee236e5c](https://github.com/LedgerHQ/ledger-button/commit/ee236e5c))
- Rename Alpaca to CoinService ([0e9c2a4c](https://github.com/LedgerHQ/ledger-button/commit/0e9c2a4c))
- Align event schemas with trackEvent.ts and enforce strict validation ([f3abcf47](https://github.com/LedgerHQ/ledger-button/commit/f3abcf47))
- Reorganize EVM-specific code under internal/evm-provider/ (chainUtils, JSON-RPC datasources, TransactionHelper, sign/broadcast use-cases, gas-fee estimation, DI module). Pure internal refactor; public API is byte-identical (no consumer change required). ([df9ec7de](https://github.com/LedgerHQ/ledger-button/commit/df9ec7de))
- Remove SessionAuthentication event and rename MobileRedirectLedgerWallet ([28996bd2](https://github.com/LedgerHQ/ledger-button/commit/28996bd2))
- Update unknown token translation ([e52d52b6](https://github.com/LedgerHQ/ledger-button/commit/e52d52b6))
- Sort account groups by total fiat balance (desc.) ([f37b9d95](https://github.com/LedgerHQ/ledger-button/commit/f37b9d95))
- Bump @ledgerhq/context-module to 2.1.0, @ledgerhq/device-management-kit to 1.5.1, and @ledgerhq/device-signer-kit-ethereum to 1.16.0 ([28cc3414](https://github.com/LedgerHQ/ledger-button/commit/28cc3414))

### ❤️ Thank You

- Cursor @cursoragent
- Gustavo Porto @portothree
- Mathieu Bertin
- pdeville-ledger
- Pierre Vautherin

## 1.2.0 (2026-04-10)

### 🚀 Features

- Add mobile redirect Ledger Wallet tracking event ([d5369968](https://github.com/LedgerHQ/ledger-button/commit/d5369968))
- remove redundant logger brackets ([54acfa30](https://github.com/LedgerHQ/ledger-button/commit/54acfa30))

### 🩹 Fixes

- Keep selected account on device disconnect ([45beb26b](https://github.com/LedgerHQ/ledger-button/commit/45beb26b))
- Refresh account data after pending transaction confirmation ([885f0a37](https://github.com/LedgerHQ/ledger-button/commit/885f0a37))
- Fix disconnect button sticky positioning on home screen ([55bb3135](https://github.com/LedgerHQ/ledger-button/commit/55bb3135))

### ❤️ Thank You

- Mathieu Bertin
- pdeville-ledger
