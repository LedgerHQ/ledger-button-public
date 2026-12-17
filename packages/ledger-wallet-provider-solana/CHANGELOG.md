## 1.0.5 (2026-12-10)

### 🩹 Fixes

- Declare the `@ledgerhq/ledger-wallet-provider-core` peer dependency as a caret range instead of an exact version, so that a core patch release no longer installs a second copy of core

### ❤️ Thank You

- Claude Sonnet 5.5
- Pierre Vautherin

## 1.0.4 (2026-11-16)

### 🩹 Fixes

- Upgrade the Solana signer kit to 1.16.0 and forward the full wire transaction to it, so delayed signing refreshes the blockhash on multi-signer transactions that no one has signed yet, and keeps it on transactions already signed by a co-signer. ([1dd9d400](https://github.com/LedgerHQ/ledger-button/commit/1dd9d400))

### ❤️ Thank You

- Claude Opus 5.5
- Pierre Aoun

## 1.0.3 (2026-11-02)

### 🩹 Fixes

- Upgrade the Solana signer kit to 1.15.0 to support Solana v1 transactions, with the Device Management Kit 1.11.0 and the context module 2.8.0 it requires ([8a92e7d2](https://github.com/LedgerHQ/ledger-button/commit/8a92e7d2))
- Advertise v1 transactions in `supportedTransactionVersions` for `solana:signTransaction` and `solana:signAndSendTransaction`, so Wallet Standard dApps send them to the wallet ([984e5fb8](https://github.com/LedgerHQ/ledger-button/commit/984e5fb8))

### ❤️ Thank You

- Claude Opus 5.5
- Pierre Vautherin

## 1.0.2 (2026-10-28)

### 🩹 Fixes

- Fix the EVM and Solana providers staying "busy" forever after a failed sign request is dismissed: closing the error screen now rejects the pending request with a user rejection instead of leaving it unsettled ([234f9fdb](https://github.com/LedgerHQ/ledger-button/commit/234f9fdb))

### ❤️ Thank You

- pdeville-ledger

## 1.0.1 (2026-10-05)

### 🩹 Fixes

- Add a trial environment that routes Clear Signing and Transaction Check to the connect gateway. ([74ad9f55](https://github.com/LedgerHQ/ledger-button/commit/74ad9f55))

### ❤️ Thank You

- Cursor @cursoragent
- pdeville-ledger

## 1.0.0 (2026-09-30)

### 🚀 Features

- Enable blockchain tracking ([2bad6fab](https://github.com/LedgerHQ/ledger-button/commit/2bad6fab))
- Enable delayed signing for Solana transactions. ([ad350d24](https://github.com/LedgerHQ/ledger-button/commit/ad350d24))
- Handle wallet multi-chain disconnect ([973f45d5](https://github.com/LedgerHQ/ledger-button/commit/973f45d5))
- Move chain-specific signing parameter contracts and guards out of core and into their owning EVM and Solana provider packages. Providers now send chain-neutral broadcast metadata to core for pending-transaction tracking, and core no longer depends on `@ledgerhq/device-signer-kit-ethereum`. ([603848dc](https://github.com/LedgerHQ/ledger-button/commit/603848dc))

  `SignTransactionParams`, `SignRawTransactionParams`, `SignPersonalMessageParams`, `SignTypedMessageParams`, `Transaction` and their guards now come from `@ledgerhq/ledger-wallet-provider-evm`; `SignSolanaTransactionParams`, `SignSolanaMessageParams` and their guards from `@ledgerhq/ledger-wallet-provider-solana`.

- Move the Solana cluster and JSON-RPC contracts from core to `@ledgerhq/ledger-wallet-provider-solana`. Import `SolanaCluster`, `SolanaJSONRPCRequest`, and related contracts from the Solana provider package instead. ([392ea201](https://github.com/LedgerHQ/ledger-button/commit/392ea201))

### 🩹 Fixes

- Bump signer-kit Solana to 1.13.3 & DMK to 1.10.0 ([6ee926de](https://github.com/LedgerHQ/ledger-button/commit/6ee926de))

- Bump signer-kit Solana to 1.13.2 ([6270bfff](https://github.com/LedgerHQ/ledger-button/commit/6270bfff))
- Bump DMK 1.9.1 + SOL signer kit 1.13.1 ([fb7fd0cb](https://github.com/LedgerHQ/ledger-button/commit/fb7fd0cb))
- Surface a device disconnection during discovery or signing with reconnection guidance. A dismissed browser device picker stays silent, and an error emitted while the signing screen is unmounted remains visible when it mounts again. ([3c3a601b](https://github.com/LedgerHQ/ledger-button/commit/3c3a601b))
- Show dedicated firmware outdated error screen ([08ca08c5](https://github.com/LedgerHQ/ledger-button/commit/08ca08c5))
- Reject the Wallet Standard promise with `WalletStandardError(WALLET_STANDARD_ERROR__USER__REQUEST_REJECTED)` when the user closes the sign modal, so dApps can detect a user rejection on `solana:signTransaction`, `solana:signAndSendTransaction` and `solana:signMessage`. ([267f3e9b](https://github.com/LedgerHQ/ledger-button/commit/267f3e9b))
- Apply dApp config minVersion when opening device apps. ([25cdd974](https://github.com/LedgerHQ/ledger-button/commit/25cdd974))
- Upgrade the build tooling to Vite 8 (Rolldown) and Vitest 5. Package bundles are now produced by Rolldown via `build.rolldownOptions`, and the Oxc decorator helpers (`@oxc-project/runtime`) are inlined instead of being left as an external runtime dependency. ([1c13df25](https://github.com/LedgerHQ/ledger-button/commit/1c13df25))
- Bump `@ledgerhq/device-management-kit` to 1.9.0 and `@ledgerhq/device-signer-kit-ethereum` to 1.18.0. ([765a4bca](https://github.com/LedgerHQ/ledger-button/commit/765a4bca))
- Upgrade Nx to 23.2.0 ([496dc210](https://github.com/LedgerHQ/ledger-button/commit/496dc210))
- Upgrade TypeScript to 6.0.3 ([f0ad775a](https://github.com/LedgerHQ/ledger-button/commit/f0ad775a))
- Bump Device Management Kit stack to latest stable releases (DMK 1.8.0, context-module 2.5.0, ethereum signer 1.17.0). ([7de16c54](https://github.com/LedgerHQ/ledger-button/commit/7de16c54))
- Keep runtime dependencies external instead of inlining them, so a dApp loads a single copy of the core, the Device Management Kit and RxJS. `rxjs`, `xstate`, `purify-ts` and `@ledgerhq/device-management-kit` are now peer dependencies of the provider packages; npm 7+, pnpm and Yarn Berry install them automatically. ([0e4e5580](https://github.com/LedgerHQ/ledger-button/commit/0e4e5580))
- Route Solana broadcast through the button backend. ([aa17dfca](https://github.com/LedgerHQ/ledger-button/commit/aa17dfca))
- Move vitest to devDependencies and exclude mock files from the core library build. ([001e40a8](https://github.com/LedgerHQ/ledger-button/commit/001e40a8))
- Pin Device Management Kit stack to develop snapshot 0.0.0-develop-20260819092631. ([02d56c9f](https://github.com/LedgerHQ/ledger-button/commit/02d56c9f))
- Add structured debug/info logging along the Solana sign and broadcast pipeline. `info` marks flow milestones (sign start, broadcast start/success), `debug` traces intermediate steps (message bytes, derivation path, device action, sign flow start/cancel) and `error` covers device-action failures. Sensitive context stays out of default `info` logs: the address is logged at `debug` only, byte lengths replace raw payloads, and broadcast options are logged as a fixed scalar subset. ([a92a9e1d](https://github.com/LedgerHQ/ledger-button/commit/a92a9e1d))
- Omit the `.js` extension on relative and aliased imports. The workspace uses `moduleResolution: bundler`. Real package subpaths such as `lit/decorators.js` are unchanged. ([dfdce6c1](https://github.com/LedgerHQ/ledger-button/commit/dfdce6c1))
- Handle UserRejectedTransactionError for SignSolanaTransactionFlowDeviceAction and sign messages ([b9a61fd0](https://github.com/LedgerHQ/ledger-button/commit/b9a61fd0))
- Log the decoded Solana message, the compiled message, and the full wire transaction as Base64 so a failed signature can be replayed in the Device SDK. ([64e8263c](https://github.com/LedgerHQ/ledger-button/commit/64e8263c))

### ⚠️ Breaking Changes

- Extract EVM and Solana into provider packages with host-wired factories. ([e5a43e11](https://github.com/LedgerHQ/ledger-button/commit/e5a43e11))
- Internalize DAppConfig check into BlockchainProviderFactory ([3e2b40e8](https://github.com/LedgerHQ/ledger-button/commit/3e2b40e8))

### ❤️ Thank You

- Cursor @cursoragent
- pdeville-ledger
- Pierre Vautherin
