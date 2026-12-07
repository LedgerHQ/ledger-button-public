import { inject, injectable } from "inversify";

import { BlockchainRpcMethods } from "@api/model/dappConfig/BlockchainConfig";
import { configModuleTypes } from "@internal/config/di/configModuleTypes";
import { Config } from "@internal/config/model/config";

import { DAppConfig } from "../model/dAppConfigTypes";
import { DAppConfigDataSource } from "./DAppConfigDataSource";

const EVM_DEFAULT_NETWORKS = [
  {
    id: "1",
    currencyId: "ethereum",
    currencyName: "Ethereum",
    currencyTicker: "ETH",
  },
  {
    id: "42161",
    currencyId: "arbitrum",
    currencyName: "Arbitrum",
    currencyTicker: "ETH",
  },
  {
    id: "43114",
    currencyId: "avalanche_c_chain",
    currencyName: "Avalanche C-Chain",
    currencyTicker: "AVAX",
  },
  {
    id: "8453",
    currencyId: "base",
    currencyName: "Base",
    currencyTicker: "ETH",
  },
  {
    id: "56",
    currencyId: "bsc",
    currencyName: "Binance Smart Chain",
    currencyTicker: "BNB",
  },
  {
    id: "59144",
    currencyId: "linea",
    currencyName: "Linea",
    currencyTicker: "ETH",
  },
  {
    id: "10",
    currencyId: "optimism",
    currencyName: "Optimism",
    currencyTicker: "ETH",
  },
  {
    id: "137",
    currencyId: "polygon",
    currencyName: "Polygon",
    currencyTicker: "POL",
  },
  {
    id: "146",
    currencyId: "sonic",
    currencyName: "Sonic",
    currencyTicker: "SONIC",
  },
  {
    id: "324",
    currencyId: "zksync",
    currencyName: "ZKsync",
    currencyTicker: "ETH",
  },
  {
    id: "5042",
    currencyId: "arc",
    currencyName: "Arc",
    currencyTicker: "ARC",
  },
  {
    id: "29032",
    currencyId: "alpen",
    currencyName: "Alpen",
    currencyTicker: "BTC",
  },
  {
    id: "20310",
    currencyId: "alpen_testnet",
    currencyName: "Alpen Testnet",
    currencyTicker: "BTC",
  },
] as const;

const SOLANA_MAINNET_NETWORK = {
  id: "mainnet-beta",
  currencyId: "solana",
  currencyName: "Solana",
  currencyTicker: "SOL",
} as const;

const EVM_DEFAULT_RPC_METHODS: BlockchainRpcMethods = {
  local: [
    // Account and chain queries
    "eth_accounts",
    "eth_requestAccounts",
    "eth_chainId",
    // Signing and transaction operations
    "eth_sign",
    "personal_sign",
    "eth_signTypedData",
    "eth_signTypedData_v4",
    "eth_sendTransaction",
    "eth_signTransaction",
    "eth_signRawTransaction",
    "eth_sendRawTransaction",
    // EIP-specific methods
    "wallet_switchEthereumChain",
  ],
  broadcasted: [
    "eth_blockNumber",
    "eth_getBalance",
    "eth_getCode",
    "eth_estimateGas",
    "eth_call",
    "eth_getTransactionReceipt",
  ],
};

const STUB_DAPP_CONFIGS: Record<string, DAppConfig> = {
  ledger: {
    name: "Ledger",
    liveAppId: "ledger",
    domainUrl: "https://ledger.com",
    referralUrl: "https://shop.ledger.com/pages/hardware-wallets-comparison",
    blockchains: [
      {
        blockchain: "ethereum",
        appName: "Ethereum",
        networks: [...EVM_DEFAULT_NETWORKS],
        appDependencies: {
          appName: "Ethereum",
          dependencies: [{ name: "Ethereum" }],
        },
        rpcMethods: EVM_DEFAULT_RPC_METHODS,
      },
      {
        blockchain: "solana",
        appName: "Solana",
        networks: [SOLANA_MAINNET_NETWORK],
        appDependencies: {
          appName: "Solana",
          dependencies: [{ name: "Solana" }],
        },
        rpcMethods: {
          local: [
            "eth_sendTransaction",
            "eth_sign",
            "eth_signTransaction",
            "eth_signTypedData",
            "eth_signTypedData_v4",
          ],
          broadcasted: ["eth_transactionCount", "eth_call"],
        },
      },
    ],
    featureFlags: {},
  },
  "1inch": {
    name: "1inch",
    liveAppId: "1inch",
    domainUrl: "https://1inch.com",
    referralUrl:
      "https://shop.ledger.com/pages/hardware-wallets-comparison?utm_source=1inch&utm_medium=partner&utm_campaign=25-10-Ledger_Button-ALL-Traffic-Partnership&utm_content=msg_buy_ledger_button_1inch",
    blockchains: [
      {
        blockchain: "ethereum",
        appName: "1inch",
        networks: [...EVM_DEFAULT_NETWORKS],
        rpcMethods: EVM_DEFAULT_RPC_METHODS,
        appDependencies: {
          appName: "1inch",
          dependencies: [
            { name: "1inch", minVersion: ">=1.0.0" },
            { name: "Ethereum" },
          ],
        },
      },
      {
        blockchain: "solana",
        appName: "1inch",
        networks: [SOLANA_MAINNET_NETWORK],
        appDependencies: {
          appName: "1inch",
          dependencies: [
            { name: "1inch", minVersion: ">=1.0.0" },
            { name: "Solana" },
          ],
        },
        rpcMethods: {
          local: [
            "eth_sendTransaction",
            "eth_sign",
            "eth_signTransaction",
            "eth_signTypedData",
            "eth_signTypedData_v4",
          ],
          broadcasted: ["eth_transactionCount", "eth_call"],
        },
      },
    ],
    featureFlags: {},
  },
  okx: {
    name: "OKX",
    liveAppId: "okx",
    domainUrl: "https://okx.com",
    referralUrl:
      "https://shop.ledger.com/pages/hardware-wallets-comparison?utm_source=okx&utm_medium=partner&utm_campaign=25-10-Ledger_Button-ALL-Traffic-Partnership&utm_content=msg_buy_ledger_button_okx",
    blockchains: [
      {
        blockchain: "ethereum",
        appName: "Ethereum",
        networks: [...EVM_DEFAULT_NETWORKS],
        appDependencies: {
          appName: "Ethereum",
          dependencies: [{ name: "Ethereum" }],
        },
        rpcMethods: EVM_DEFAULT_RPC_METHODS,
      },
    ],
    featureFlags: {},
  },
  velora: {
    name: "Velora",
    liveAppId: "velora",
    domainUrl: "https://velora.xyz",
    referralUrl:
      "https://shop.ledger.com/pages/hardware-wallets-comparison?utm_source=velora&utm_medium=partner&utm_campaign=26-02-Ledger_Button-ALL-Traffic-Partnership&utm_content=msg_buy_ledger_button_velora",
    blockchains: [
      {
        blockchain: "ethereum",
        appName: "Ethereum",
        networks: [...EVM_DEFAULT_NETWORKS],
        appDependencies: {
          appName: "Ethereum",
          dependencies: [{ name: "Ethereum" }],
        },
        rpcMethods: EVM_DEFAULT_RPC_METHODS,
      },
    ],
    featureFlags: {},
  },
  "rango-exchange": {
    name: "Rango Exchange",
    liveAppId: "rango-exchange",
    domainUrl: "https://rango.exchange",
    referralUrl:
      "https://shop.ledger.com/pages/hardware-wallets-comparison?utm_source=rango-exchange&utm_medium=partner&utm_campaign=26-02-Ledger_Button-ALL-Traffic-Partnership&utm_content=msg_buy_ledger_button_rango-exchange",
    blockchains: [
      {
        blockchain: "ethereum",
        appName: "Ethereum",
        networks: [...EVM_DEFAULT_NETWORKS],
        appDependencies: {
          appName: "Ethereum",
          dependencies: [{ name: "Ethereum" }],
        },
        rpcMethods: EVM_DEFAULT_RPC_METHODS,
      },
    ],
    featureFlags: {},
  },
};

@injectable()
export class StubDAppConfigDataSource implements DAppConfigDataSource {
  constructor(
    @inject(configModuleTypes.Config)
    private readonly config: Config,
  ) {}

  async getDAppConfig(): Promise<DAppConfig> {
    const dAppIdentifier = this.config.dAppIdentifier;
    // Fall back to the default Ledger config for dApps not yet onboarded onto
    // the stub, instead of failing initialization entirely.
    return STUB_DAPP_CONFIGS[dAppIdentifier] ?? STUB_DAPP_CONFIGS.ledger;
  }
}
