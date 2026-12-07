---
name: add-evm-network
description: Add an EVM network (chain) that Ledger Wallet already supports to Ledger Button, across ledger-button, backend-ledger-button and ledger-button-config, and test it in dev mode. Use whenever the user asks to add, enable or test a new EVM chain/network (mainnet or testnet) in the Button. Not for a new blockchain family (use new-blockchain-provider).
alwaysApply: false
---

# Add an EVM network

A network needs three changes (one PR each) and one dependency outside the team:

| Repo                                     | Change                         | Ticket pattern                                      |
| ---------------------------------------- | ------------------------------ | --------------------------------------------------- |
| `ledger-button`                          | provider + core tables         | `[<Chain>] Add chain to provider`                   |
| `backend-ledger-button`                  | `Network.scala` registry entry | `[<Chain>] Node RPC link`                           |
| `ledger-button-config`                   | dApp network lists             | `[<Chain>] Modify dapp config`                      |
| `LedgerHQ/mappings` (Ledger Wallet team) | countervalue mapping           | follow-up, usually already tracked on the LIVE side |

Generic task templates exist in `LedgerHQ/blockchain-integration-ai`: `templates/tasks/ws-11-connectivity/T-LB-01-add-evm-chain-to-ledger-button.md` and `T-LB-02-register-broadcast-network-in-backend.md`. This skill adds what they leave open.

## Step 1 — Collect the network facts

Never guess a value: each one comes from a source.

| Value                            | Source                                                                                                                                                                                                 |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| chain id (mainnet, testnet)      | `ethereum-lists/chains` `_data/chains/eip155-<id>.json`; check the node with `eth_chainId`                                                                                                             |
| Ledger Wallet currency id        | ledger-live `domain/entity/currency-crypto/src/currencies/<id>.ts` (testnet: `<id>_testnet`, `isTestnetFor`)                                                                                           |
| ticker, decimals                 | same file (`units`, magnitude). Native decimals are 18 on EVM, even when the ticker is BTC                                                                                                             |
| Ledger node, explorer, fee rules | ledger-live EVM config `config_currency_<id>` (asserted in `libs/ledger-live-common/src/families/evm/config.test.ts`): `chainId`, `node.uri`, `explorer.uri`, `forceLegacyTransactions`, `minGasPrice` |
| node coin-service discovers      | `curl -s https://coin-service.api.ledger.com/v1/<currencyId>/rpc`                                                                                                                                      |
| feature flags                    | ledger-live `shared/feature-flags/src/flags/**/currency<Name>*.ts`                                                                                                                                     |

Check every endpoint before using it:

```bash
curl -s -X POST <node> -H 'content-type: application/json' -d '{"jsonrpc":"2.0","id":1,"method":"eth_chainId","params":[]}'
curl -s https://coin-service.api.ledger.com/v1/<currencyId>/account/<address>/balance
curl -s "https://countervalues.live.ledger.com/v3/historical/daily/simple?from=<currencyId>&to=USD&start=<YYYY-MM-DD>&end=<YYYY-MM-DD>"
```

A 503 node, a 500 balance or a 422 `UNSUPPORTED_CURRENCY` countervalue is a dependency to report, not a Button bug.

## Step 2 — ledger-button

Follow T-LB-01. The tables, each with a test case:

1. `SUPPORTED_CHAIN_IDS` in `packages/ledger-wallet-provider-evm/src/utils/supportedChains.ts`
2. `EVM_MAPPING_TABLE` in `packages/ledger-wallet-provider-evm/src/utils/chainUtils.ts` (currency id → chain id)
3. `COIN_SERVICE_CHAIN_ID_TO_NETWORK` in `packages/ledger-button-core/src/internal/balance/constants/networkConstants.ts`, only if coin-service serves the chain
4. the stub dApp config networks in `packages/ledger-button-core/src/internal/dAppConfig/`

Missing from `EVM_MAPPING_TABLE`, `getChainIdFromCurrencyId` falls back to chain 1: the dApp sees Ethereum's chain id.

## Step 3 — backend-ledger-button

Follow T-LB-02: one `Network(...)` entry in `modules/service/src/main/scala/co/ledger/button/model/Network.scala` and a case in `BroadcastUrlsTest`.

- Mainnet: Ledger node as default, an independent public RPC as backup (or none).
- Testnet: the public node as default, like `solana_testnet` and `xrp-testnet`.
- Primary URL priority is `RPC_ENDPOINT_<envKey>` > coin-service `/v1/<calId>/rpc` > registry default. Discovery is on in production, so when coin-service returns a broken node, pin the working one in `argocd/{stg,prd}/values.yaml` and open a follow-up to remove the pin once fixed.
- RPC methods are allowed per family (`NetworkFamilyRpc.scala`): a chain needs no list of its own.

## Step 4 — ledger-button-config

EVM networks come from `default_ethereum` in `dapps/_defaults.json`, used by most partner dApps (`v2/*.json` is generated). Adding a network there ships it to every partner using the template. Ask which dApps get it; testnets usually only go to `ledger` and `ledger-sandbox`. Run `npm run validate`.

## Step 5 — Test in dev mode

Ledger Wallet:

1. Settings → About: click the version 5 times to unlock Developer settings.
2. Settings → Developer → Feature flags: enable the currency flags.
3. Settings → Experimental features → Developer mode, needed for testnets (`isTestnetFor` currencies are hidden without it).
4. Add account → search the chain name, not the ticker (a ticker can match another chain's token).

Ledger Button (before the PRs ship):

- Settings → Developer → Add network: `id` (chain id), `currencyId`, `currencyName`, `currencyTicker`.
- `currencyId` must equal the Ledger Sync currency id exactly: the form does not trim, and a trailing space hides the account.
- Overrides do not reach the EVM provider: check `eth_chainId` after connecting, and expect `wallet_switchEthereumChain` to be rejected, until Step 2 ships.

Test funds: the chain's faucet or its team (see the chain's docs). Without funds, check balance and history display with a DevTools response override on the coin-service `balance` and `operations` calls, using a funded address from the explorer.
