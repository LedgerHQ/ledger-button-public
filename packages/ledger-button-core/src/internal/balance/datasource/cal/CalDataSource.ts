import { Either } from "purify-ts";

import { type CurrencyInformation, type TokenInformation } from "./calTypes";

export interface CalDataSource {
  getTokenInformation(
    tokenAddress: string,
    currencyId: string,
    assetType?: string,
  ): Promise<Either<Error, TokenInformation>>;

  getCurrencyInformation(
    currencyId: string,
  ): Promise<Either<Error, CurrencyInformation>>;
}
