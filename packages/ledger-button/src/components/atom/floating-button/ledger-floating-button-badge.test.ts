/**
 * @vitest-environment jsdom
 */

import "./ledger-floating-button-badge";

import { afterEach, describe, expect, it } from "vitest";

import type {
  FloatingButtonBadgeVariant,
  LedgerFloatingButtonBadge,
} from "./ledger-floating-button-badge";

async function mount(
  variant: FloatingButtonBadgeVariant,
  count = 2,
): Promise<LedgerFloatingButtonBadge> {
  const el = document.createElement(
    "ledger-floating-button-badge",
  ) as LedgerFloatingButtonBadge;
  Object.assign(el, { variant, count });
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
}

function surface(el: LedgerFloatingButtonBadge) {
  return el.shadowRoot?.querySelector("span");
}

function icon(el: LedgerFloatingButtonBadge) {
  return el.shadowRoot?.querySelector("ledger-icon") as
    (HTMLElement & { type: string }) | null;
}

describe("ledger-floating-button-badge", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("shows the pending count", async () => {
    const el = await mount("pending", 3);

    expect(surface(el)?.textContent?.trim()).toBe("3");
    expect(icon(el)).toBeNull();
  });

  it.each([
    ["validated", "check", "bg-success-strong"],
    ["failed", "close", "bg-error-strong"],
  ] as const)(
    "shows the %s variant as a %s icon",
    async (variant, iconType, background) => {
      const el = await mount(variant);

      expect(icon(el)?.type).toBe(iconType);
      expect(surface(el)?.className).toContain(background);
      expect(surface(el)?.getAttribute("aria-hidden")).toBe("true");
    },
  );
});
