import { describe, expect, it } from "vitest";

import { I18nTooltip, type TooltipState } from "./floating-button-i18n-tooltip";

const resolver = new I18nTooltip({
  pendingTransactionsHoverOne: "1 pending",
  pendingTransactionsHover: "{count} pending",
  newTransactionPending: "New pending",
  transactionsValidatedOne: "1 validated",
  transactionsValidatedOther: "{count} validated",
  transactionsFailedOne: "1 failed",
  transactionsFailedOther: "{count} failed",
});

const celebration: TooltipState = {
  dismissingContent: null,
  celebrationOpen: true,
  validatedCount: 1,
  failedCount: 0,
  postCloseTooltipOpen: false,
  pendingCount: 0,
};

describe("I18nTooltip", () => {
  it.each([
    [1, 0, "1 validated"],
    [3, 0, "3 validated"],
    [1, 1, "1 failed"],
    [3, 2, "2 failed"],
  ])(
    "with %i settled and %i failed, says %s",
    (validatedCount, failedCount, expected) => {
      const { content } = resolver.resolve(
        { ...celebration, validatedCount, failedCount },
        { delayTooltipOpen: false },
      );

      expect(content).toBe(expected);
    },
  );

  it.each([
    [1, "1 pending"],
    [4, "4 pending"],
  ])("with %i pending, says %s", (pendingCount, expected) => {
    const { content } = resolver.resolve(
      { ...celebration, celebrationOpen: false, pendingCount },
      { delayTooltipOpen: false },
    );

    expect(content).toBe(expected);
  });

  it("falls back to English when there is no translation", () => {
    const fallback = new I18nTooltip();
    const idle = { ...celebration, celebrationOpen: false };

    expect(
      fallback.resolve(
        { ...idle, pendingCount: 1 },
        { delayTooltipOpen: false },
      ).content,
    ).toBe("You have 1 pending transaction");
    expect(
      fallback.resolve(
        { ...idle, pendingCount: 2 },
        { delayTooltipOpen: false },
      ).content,
    ).toBe("You have 2 pending transactions");
    expect(fallback.newTransactionPending).toBe("New transaction pending");
  });
});
