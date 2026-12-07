import { describe, expect, it } from "vitest";

import { Config } from "@internal/config/model/config";

import { StubDAppConfigDataSource } from "./StubDAppConfigDataSource.js";

function createDataSource(dAppIdentifier: string) {
  const config = new Config({
    originToken: "token",
    dAppIdentifier,
  });
  return new StubDAppConfigDataSource(config);
}

describe("StubDAppConfigDataSource", () => {
  it("should return the matching stub config for a known dApp identifier", async () => {
    const dataSource = createDataSource("okx");
    const result = await dataSource.getDAppConfig();
    expect(result.liveAppId).toBe("okx");
  });

  it("should fall back to the default Ledger config for an unknown dApp identifier", async () => {
    const dataSource = createDataSource("some-unonboarded-dapp");
    const result = await dataSource.getDAppConfig();
    expect(result.liveAppId).toBe("ledger");
  });

  it("should broadcast eth_getTransactionReceipt on the default EVM config", async () => {
    const dataSource = createDataSource("rango-exchange");
    const result = await dataSource.getDAppConfig();
    const ethereumBlockchain = result.blockchains.find(
      (b) => b.blockchain === "ethereum",
    );

    expect(ethereumBlockchain?.rpcMethods.broadcasted).toContain(
      "eth_getTransactionReceipt",
    );
  });

  it("should include Arc in the default EVM networks", async () => {
    const dataSource = createDataSource("ledger");
    const result = await dataSource.getDAppConfig();
    const ethereumBlockchain = result.blockchains.find(
      (b) => b.blockchain === "ethereum",
    );
    expect(ethereumBlockchain?.networks).toContainEqual(
      expect.objectContaining({
        id: "5042",
        currencyId: "arc",
        currencyTicker: "ARC",
      }),
    );
    expect(ethereumBlockchain?.networks).toContainEqual(
      expect.objectContaining({
        id: "29032",
        currencyId: "alpen",
        currencyTicker: "BTC",
      }),
    );
    expect(ethereumBlockchain?.networks).toContainEqual(
      expect.objectContaining({
        id: "20310",
        currencyId: "alpen_testnet",
        currencyTicker: "BTC",
      }),
    );
  });

  it("should not include XRP, which is gated by a feature flag", async () => {
    const dataSource = createDataSource("ledger");
    const result = await dataSource.getDAppConfig();
    expect(result.blockchains.map((b) => b.blockchain)).not.toContain("xrp");
  });
});
