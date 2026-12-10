/**
 * @vitest-environment jsdom
 */

import "./ledger-status-card";

import { afterEach, describe, expect, it } from "vitest";

import type { LedgerStatusCard, StatusCardState } from "./ledger-status-card";

async function mount(state: StatusCardState): Promise<LedgerStatusCard> {
  const el = document.createElement("ledger-status-card") as LedgerStatusCard;
  Object.assign(el, { state, title: "Title", description: "Description" });
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
}

function icon(el: LedgerStatusCard) {
  return el.shadowRoot?.querySelector("ledger-icon") as
    (HTMLElement & { type: string }) | null;
}

describe("ledger-status-card", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it.each([
    ["processing", "clock", "text-base"],
    ["validated", "checkMarkCircleFill", "text-success"],
    ["failed", "deleteCircleFill", "text-error"],
  ] as const)(
    "shows the %s state with the %s icon",
    async (state, iconType, colorClass) => {
      const el = await mount(state);

      expect(icon(el)?.type).toBe(iconType);
      expect(icon(el)?.parentElement?.className).toContain(colorClass);
    },
  );

  it("renders its title and description", async () => {
    const el = await mount("failed");

    expect(el.shadowRoot?.textContent).toContain("Title");
    expect(el.shadowRoot?.textContent).toContain("Description");
  });
});
