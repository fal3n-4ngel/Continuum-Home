import { describe, it, expect, vi, afterEach } from "vitest";
import type React from "react";
import { handleKeyboardActivation } from "@/lib/utils/a11y";
import { formatINR, formatCompactINR, formatPercentage } from "@/lib/utils/formatters";
import { getNextFutureBillingDate } from "@/lib/utils/dates";
import { validateExpenseEntry } from "@/lib/firebase/validate";

const { fetchAssetPrice } = await vi.importActual<typeof import("@/lib/finance")>("@/lib/finance");

describe("handleKeyboardActivation", () => {
  it("invokes callback and prevents default on Enter or Space", () => {
    for (const key of ["Enter", " "]) {
      const preventDefault = vi.fn();
      const cb = vi.fn();
      handleKeyboardActivation({ key, preventDefault } as unknown as React.KeyboardEvent, cb);
      expect(preventDefault).toHaveBeenCalledOnce();
      expect(cb).toHaveBeenCalledOnce();
    }
  });

  it("ignores other keys", () => {
    const preventDefault = vi.fn();
    const cb = vi.fn();
    handleKeyboardActivation({ key: "Escape", preventDefault } as unknown as React.KeyboardEvent, cb);
    expect(preventDefault).not.toHaveBeenCalled();
    expect(cb).not.toHaveBeenCalled();
  });
});

describe("formatters", () => {
  it("handles NaN and valid numbers safely", () => {
    expect(formatINR(Number.NaN)).toBe("₹0");
    expect(formatINR(1250)).toContain("1,250");
    expect(formatCompactINR(Number.NaN)).toBe("₹0");
    expect(formatCompactINR(1500)).toContain("₹");
    expect(formatPercentage(Number.NaN)).toBe("0%");
    expect(formatPercentage(12.5, 1, true)).toBe("+12.5%");
  });
});

describe("getNextFutureBillingDate", () => {
  it("returns original string when date is invalid", () => {
    expect(getNextFutureBillingDate("not-a-date", "monthly")).toBe("not-a-date");
  });
});

describe("validateExpenseEntry", () => {
  it("rejects invalid calendar dates like 2026-99-99", () => {
    expect(() =>
      validateExpenseEntry({ title: "Coffee", amount: 100, date: "2026-99-99" })
    ).toThrow(/valid calendar date/);
  });
});

describe("fetchAssetPrice MF & crypto parsing", () => {
  afterEach(() => vi.restoreAllMocks());

  it("parses mutual fund NAV and previous NAV from mfapi", async () => {
    vi.spyOn(global, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ data: [{ nav: "45.50" }, { nav: "44.00" }] }), { status: 200 })
    );
    const quote = await fetchAssetPrice("mutual_fund", "Test Fund", 80, "118989");
    expect(quote).toEqual({
      priceInr: 45.5,
      priceUsd: 45.5 / 80,
      previousCloseInr: 44,
      previousCloseUsd: 44 / 80,
    });
  });

  it("parses crypto price and previous close from Binance", async () => {
    vi.spyOn(global, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ lastPrice: "50000", prevClosePrice: "49000" }), { status: 200 })
    );
    const quote = await fetchAssetPrice("crypto", "bitcoin", 80);
    expect(quote).toEqual({
      priceInr: 50000 * 80,
      priceUsd: 50000,
      previousCloseInr: 49000 * 80,
      previousCloseUsd: 49000,
    });
  });
});
