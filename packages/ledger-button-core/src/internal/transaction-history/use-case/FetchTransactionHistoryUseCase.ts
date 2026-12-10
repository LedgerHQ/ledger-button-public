import type { Factory } from "inversify";
import { inject, injectable } from "inversify";
import { Either, Left, Right } from "purify-ts";

import type { CalDataSource } from "@internal/balance/datasource/cal/CalDataSource";
import type { TokenInformation } from "@internal/balance/datasource/cal/calTypes";
import { balanceModuleTypes } from "@internal/balance/di/balanceModuleTypes";
import { blockchainProviderModuleTypes } from "@internal/blockchain-provider/di/blockchainProviderModuleTypes";
import type { BlockchainProviderManager } from "@internal/blockchain-provider/service/BlockchainProviderManager";
import { UNRESOLVED_DECIMALS } from "@internal/currency/utils/currencyUtils";
import { loggerModuleTypes } from "@internal/logger/di/loggerModuleTypes";
import type { LoggerPublisher } from "@internal/logger/service/LoggerPublisher";

import type { TransactionHistoryDataSource } from "../datasource/coinService/TransactionHistoryDataSource";
import { transactionHistoryModuleTypes } from "../di/transactionHistoryModuleTypes";
import { TransactionHistoryError } from "../model/TransactionHistoryError";
import {
  TransactionHistoryEntry,
  TransactionHistoryOptions,
  TransactionHistoryPage,
  TransactionHistoryResult,
} from "../model/transactionHistoryTypes";
import {
  AssetInfo,
  buildTransactionHistoryItem,
} from "./buildTransactionHistoryItem";

@injectable()
export class FetchTransactionHistoryUseCase {
  private readonly logger: LoggerPublisher;

  constructor(
    @inject(loggerModuleTypes.LoggerPublisher)
    loggerFactory: Factory<LoggerPublisher>,
    @inject(transactionHistoryModuleTypes.TransactionHistoryDataSource)
    private readonly dataSource: TransactionHistoryDataSource,
    @inject(balanceModuleTypes.CalDataSource)
    private readonly calDataSource: CalDataSource,
    @inject(blockchainProviderModuleTypes.BlockchainProviderManager)
    private readonly blockchainProviderManager: BlockchainProviderManager,
  ) {
    this.logger = loggerFactory("FetchTransactionHistoryUseCase");
  }

  async execute(
    address: string,
    currencyId: string,
    options?: TransactionHistoryOptions,
  ): Promise<Either<TransactionHistoryError, TransactionHistoryResult>> {
    this.logger.debug("Fetching transaction history", {
      address,
      currencyId,
      options,
    });

    const [transactionResult, currencyInfoResult] = await Promise.all([
      this.dataSource.getTransactions(address, currencyId, options),
      this.calDataSource.getCurrencyInformation(currencyId),
    ]);

    return await transactionResult.caseOf({
      Left: async (error) => {
        this.logger.error("Failed to fetch transaction history", { error });
        return Left(error);
      },
      Right: async (page) => {
        const nativeAssetInfo = currencyInfoResult.caseOf({
          Left: () => ({
            ledgerId: currencyId,
            name: currencyId,
            ticker: currencyId.toUpperCase(),
            decimals: this.resolveDecimals(currencyId),
          }),
          Right: (info) => ({
            ledgerId: info.id,
            name: info.name,
            ticker: info.ticker,
            decimals: info.decimals,
          }),
        });
        const transactionExplorerUrlTemplate = currencyInfoResult
          .toMaybe()
          .extract()?.transactionExplorerUrlTemplate;

        const transformedResult = await this.transformPage(
          page,
          address.toLowerCase(),
          currencyId,
          nativeAssetInfo,
          transactionExplorerUrlTemplate,
        );

        this.logger.debug("Transaction history fetched successfully", {
          rawEntryCount: page.items.length,
          transactionCount: transformedResult.transactions.length,
          hasNextPage: !!transformedResult.nextPageToken,
        });

        return Right(transformedResult);
      },
    });
  }

  private async transformPage(
    page: TransactionHistoryPage,
    normalizedAddress: string,
    currencyId: string,
    nativeAssetInfo: AssetInfo,
    transactionExplorerUrlTemplate: string | undefined,
  ): Promise<TransactionHistoryResult> {
    const transactions = await Promise.all(
      page.items.map(async (entry) => {
        const assetInfo = await this.resolveAssetInfo(
          entry,
          currencyId,
          nativeAssetInfo,
        );
        return buildTransactionHistoryItem({
          entry,
          normalizedAddress,
          assetInfo,
          nativeAssetInfo,
        });
      }),
    );

    return {
      transactions,
      transactionExplorerUrlTemplate,
      nextPageToken: page.nextPageToken,
    };
  }

  private async resolveAssetInfo(
    entry: TransactionHistoryEntry,
    currencyId: string,
    nativeAssetInfo: AssetInfo,
  ): Promise<AssetInfo> {
    if (entry.asset.isNative) {
      return nativeAssetInfo;
    }
    return this.resolveTokenAssetInfo(
      entry.asset.contractAddress,
      currencyId,
      entry.asset.assetType,
    );
  }

  private async resolveTokenAssetInfo(
    contractAddress: string,
    currencyId: string,
    assetType: string,
  ): Promise<AssetInfo> {
    const tokenInfoResult = await this.calDataSource.getTokenInformation(
      contractAddress,
      currencyId,
      assetType,
    );

    return tokenInfoResult.caseOf({
      Left: (): AssetInfo => {
        this.logger.warn("Failed to fetch token info, using defaults", {
          contractAddress,
          currencyId,
        });
        return {
          ledgerId: `${currencyId}/erc20/unknown`,
          name: undefined,
          ticker: "???",
          decimals: this.resolveDecimals(currencyId),
        };
      },
      Right: (info: TokenInformation) => ({
        ledgerId: info.id,
        name: info.name,
        ticker: info.ticker,
        decimals: info.decimals,
      }),
    });
  }

  /**
   * CAL metadata has already been consulted by the callers of this helper, so
   * the remaining fallback is the native decimals of the owning provider.
   */
  private resolveDecimals(currencyId: string): number {
    return this.blockchainProviderManager
      .describeCurrency(currencyId)
      .map((currency) => currency.nativeDecimals)
      .orDefaultLazy(() => {
        this.logger.warn("Unresolved decimals, reporting raw amounts", {
          currencyId,
        });
        return UNRESOLVED_DECIMALS;
      });
  }
}
