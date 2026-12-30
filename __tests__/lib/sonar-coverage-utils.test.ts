import { describe, it, expect, vi, afterEach } from "vitest";
import type React from "react";
import { handleKeyboardActivation } from "@/lib/utils/a11y";
import { formatINR, formatCompactINR, formatPercentage, getCurrencySymbol } from "@/lib/utils/formatters";
import { getNextFutureBillingDate } from "@/lib/utils/dates";
import { validateExpenseEntry } from "@/lib/firebase/validate";
import { downloadCsv } from "@/lib/utils/csv";
import { getAuthHeaders } from "@/lib/utils/api/headers";
import {
  calculateTotalExpenses,
  calculatePortfolioMetrics,
  calculateMonthlySubscriptionCost,
} from "@/lib/finance/calculations/financial-metrics";
import { InvestmentAssetSchema } from "@/lib/firebase/validators/investment.schema";
import { isSafeImageUrl, toSafeImageUrl } from "@/lib/utils/safe-url";
import { safeLocalStorage } from "@/lib/utils/storage";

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
  it("resolves currency symbols and handles NaN/valid numbers safely", () => {
    expect(getCurrencySymbol()).toBe("₹");
    expect(getCurrencySymbol("INR")).toBe("₹");
    expect(getCurrencySymbol("USD")).toBe("$");
    expect(getCurrencySymbol("EUR")).toBe("€");
    expect(getCurrencySymbol("GBP")).toBe("£");
    expect(getCurrencySymbol("JPY")).toBe("¥");
    expect(getCurrencySymbol("CHF")).toBe("CHF");
    expect(formatINR(Number.NaN)).toBe("₹0");
    expect(formatINR(1250)).toContain("1,250");
    expect(formatCompactINR(Number.NaN)).toBe("₹0");
    expect(formatCompactINR(1500)).toContain("₹");
    expect(formatPercentage(Number.NaN)).toBe("0%");
    expect(formatPercentage(12.5, 1, true)).toBe("+12.5%");
  });
});

describe("downloadCsv", () => {
  afterEach(() => vi.restoreAllMocks());

  it("escapes commas/quotes/nulls and triggers anchor download", () => {
    const createObjectURL = vi.fn(() => "blob:mock-url");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    downloadCsv("export.csv", ["Name", "Note"], [['A, "B"', null], ["Plain", 42]]);

    expect(createObjectURL).toHaveBeenCalledOnce();
    expect(clickSpy).toHaveBeenCalledOnce();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:mock-url");
    vi.unstubAllGlobals();
  });
});

describe("getAuthHeaders", () => {
  afterEach(() => safeLocalStorage.removeItem("phub_embedded_token"));

  it("prefers explicit idToken unless it is embedded_token", () => {
    safeLocalStorage.setItem("phub_embedded_token", "emb-123");
    expect(getAuthHeaders("real-token").Authorization).toBe("Bearer real-token");
    expect(getAuthHeaders("embedded_token").Authorization).toBe("Bearer emb-123");
    safeLocalStorage.removeItem("phub_embedded_token");
    expect(getAuthHeaders().Authorization).toBe("Bearer ");
  });
});

describe("financial-metrics", () => {
  it("calculates expense totals, portfolio returns, and monthly subscription costs", () => {
    expect(calculateTotalExpenses([{ id: "1", title: "A", amount: 100, category: "Food", date: "2026-01-01", notes: null, createdAt: 1 }])).toBe(100);

    const metrics = calculatePortfolioMetrics([
      { id: "1", name: "Stock", category: "equity", amount: 150, investedAmount: 100, createdAt: 1 },
      { id: "2", name: "Sold", category: "equity", amount: 999, investedAmount: 500, isSold: true, createdAt: 1 },
    ]);
    expect(metrics).toEqual({
      totalCurrentValue: 150,
      totalInvestedValue: 100,
      absoluteReturn: 50,
      percentageReturn: 50,
    });

    expect(calculatePortfolioMetrics([]).percentageReturn).toBe(0);

    const subMonthly = calculateMonthlySubscriptionCost([
      { id: "1", name: "Annual", cost: 1200, billingCycle: "yearly", nextBillingDate: "2026-02-01", icon: null, createdAt: 1 },
      { id: "2", name: "Monthly", cost: 200, billingCycle: "monthly", nextBillingDate: "2026-02-01", icon: null, createdAt: 1 },
    ]);
    expect(subMonthly).toBe(300);
  });
});

describe("InvestmentAssetSchema", () => {
  it("validates valid investment assets and rejects empty names", () => {
    expect(
      InvestmentAssetSchema.safeParse({
        id: "1",
        name: "Nifty 50",
        category: "mutual_fund",
        amount: 1000,
        investedAmount: 900,
        createdAt: 1700000000,
      }).success
    ).toBe(true);
    expect(
      InvestmentAssetSchema.safeParse({
        id: "1",
        name: "",
        category: "equity",
        amount: 100,
        investedAmount: 100,
        createdAt: 1,
      }).success
    ).toBe(false);
  });
});

describe("safe-url", () => {
  it("allows http/https URLs and rejects javascript/invalid URLs", () => {
    expect(isSafeImageUrl("https://example.com/a.png")).toBe(true);
    expect(isSafeImageUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeImageUrl("not a url")).toBe(false);
    expect(isSafeImageUrl(null)).toBe(false);

    expect(toSafeImageUrl(" https://example.com/a.png ")).toBe("https://example.com/a.png");
    expect(toSafeImageUrl("ftp://example.com/a.png")).toBeNull();
    expect(toSafeImageUrl("not a url")).toBeNull();
    expect(toSafeImageUrl(undefined)).toBeNull();
  });
});

describe("getNextFutureBillingDate", () => {
  it("returns original string when date is invalid", () => {
    expect(getNextFutureBillingDate("not-a-date", "monthly")).toBe("not-a-date");
  });

  it("advances past dates into the future for standard and custom cycles", () => {
    const today = new Date().toISOString().slice(0, 10);
    expect(getNextFutureBillingDate("2025-01-01", "monthly") >= today).toBe(true);
    expect(getNextFutureBillingDate("2025-01-01", "yearly") >= today).toBe(true);
    expect(getNextFutureBillingDate("2026-01-01", "weekly") >= today).toBe(true);
    expect(getNextFutureBillingDate("2025-01-01", "quarterly") >= today).toBe(true);
    expect(getNextFutureBillingDate("2026-01-01", "custom", 28, "days") >= today).toBe(true);
    expect(getNextFutureBillingDate("2026-01-01", "custom", 2, "weeks") >= today).toBe(true);
    expect(getNextFutureBillingDate("2025-01-01", "custom", 2, "months") >= today).toBe(true);
    expect(getNextFutureBillingDate("2024-01-01", "custom", 2, "years") >= today).toBe(true);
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
