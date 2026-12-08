---
name: add-evm-network
description: Add an EVM network (chain) that Ledger Wallet already supports to the Ledger Button SDK (chain tables, tests, version plan) and test it in dev mode. Use whenever the user asks to add, enable or test a new EVM chain/network (mainnet or testnet) in the Button. Not for a new blockchain family (use new-blockchain-provider).
alwaysApply: false
---

# Add an EVM network

The end-to-end process (setup, backend, dApp config, QA, owners) is in [ADR 050: Networks - How to add an EVM network](https://ledgerhq.atlassian.net/wiki/spaces/BI/pages/7791378456/ADR+050+Networks+-+How+to+add+an+EVM+network). This skill covers the Ledger Button SDK change.

**All steps are required.** Each repo keeps its own list of networks, and a network missing from one fails silently:

| Repo                         | Change                                                                  |
| ---------------------------- | ----------------------------------------------------------------------- |
| `ledger-button` (this skill) | provider and core tables                                                |
| `backend-ledger-button`      | one `Network(...)` entry in `Network.scala` (broadcast and RPC routing) |
| `ledger-button-config`       | the dApps' network lists (`dapps/_defaults.json` or per-dApp)           |

## Inputs

Take them from the epic and check them against Ledger Wallet (`ledger-live`); never guess:

- chain id, mainnet and testnet (`ethereum-lists/chains`)
- Ledger Wallet currency id (`domain/entity/currency-crypto/src/currencies/<id>.ts`; testnet `<id>_testnet`)
- display name and ticker; native decimals are 18 on EVM, even when the ticker is BTC
- whether coin-service serves the chain (`CoinServiceNetworks` in coin-modules `apps/coin-service/src/schemas/service/network.ts`)

## Change

Add each network to these tables, with a test case for each:

| File                                                                                         | Table                              | Role                                                                           |
| -------------------------------------------------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------ |
| `packages/ledger-wallet-provider-evm/src/utils/supportedChains.ts`                           | `SUPPORTED_CHAIN_IDS`              | chain ids the provider accepts (`wallet_switchEthereumChain`)                  |
| `packages/ledger-wallet-provider-evm/src/utils/chainUtils.ts`                                | `EVM_MAPPING_TABLE`                | currency id → chain id (`eth_chainId`); a missing entry falls back to chain 1  |
| `packages/ledger-button-core/src/internal/balance/constants/networkConstants.ts`             | `COIN_SERVICE_CHAIN_ID_TO_NETWORK` | coin-service network for fee estimation, only if coin-service serves the chain |
| `packages/ledger-button-core/src/internal/dAppConfig/datasource/StubDAppConfigDataSource.ts` | stub EVM networks                  | stub mode (dev and tests)                                                      |

- Write the tests with `it.each`: copied test blocks fail the SonarCloud duplication gate.
- Add a version plan in `.nx/version-plans/`: minor for `@ledgerhq/ledger-wallet-provider-core` and `@ledgerhq/ledger-wallet-provider-evm`.
- Run `pnpm nx run-many -t test lint typecheck -p @ledgerhq/ledger-wallet-provider-evm @ledgerhq/ledger-wallet-provider-core`.

## Test in dev mode

- Ledger Button → Settings → Developer → Add network: `id`, `currencyId`, `currencyName`, `currencyTicker`. The `currencyId` must equal the Ledger Sync currency id exactly; the form does not trim.
- Overrides only display the account: they do not reach the EVM provider. Before this change ships, expect `eth_chainId` to return `0x1` and `wallet_switchEthereumChain` to be rejected.
- After the change, on the test dApp: `eth_chainId` returns the network chain id, and `eth_blockNumber` / `eth_call` reach the network node (they go through the backend, so they need its `Network.scala` entry deployed).
