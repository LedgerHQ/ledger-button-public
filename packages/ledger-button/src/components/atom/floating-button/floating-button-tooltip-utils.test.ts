import { describe, expect, it } from "vitest";

import {
  resolveTooltipContent,
  type TooltipState,
} from "./floating-button-tooltip-utils";

const i18n = {
  pendingHoverOne: "1 pending",
  pendingHoverOther: "{count} pending",
  newTransactionPendingText: "New pending",
  validatedOne: "1 validated",
  validatedOther: "{count} validated",
  failedOne: "1 failed",
  failedOther: "{count} failed",
};

const celebration: TooltipState = {
  dismissingContent: null,
  celebrationOpen: true,
  validatedCount: 1,
  failedCount: 0,
  postCloseTooltipOpen: false,
  pendingCount: 0,
  delayTooltipOpen: false,
};

describe("resolveTooltipContent", () => {
  it.each([
    [1, 0, "1 validated"],
    [3, 0, "3 validated"],
    [1, 1, "1 failed"],
    [3, 2, "2 failed"],
  ])(
    "with %i settled and %i failed, says %s",
    (validatedCount, failedCount, expected) => {
      const { content } = resolveTooltipContent(
        { ...celebration, validatedCount, failedCount },
        i18n,
      );

      expect(content).toBe(expected);
    },
  );

  it.each([
    [1, "1 pending"],
    [4, "4 pending"],
  ])("with %i pending, says %s", (pendingCount, expected) => {
    const { content } = resolveTooltipContent(
      { ...celebration, celebrationOpen: false, pendingCount },
      i18n,
    );

    expect(content).toBe(expected);
  });
});
