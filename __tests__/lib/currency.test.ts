import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  DEFAULT_FX_RATES,
  convertCurrency,
  fetchLiveFxRates,
  getCurrencyCode,
  normalizeCurrencySymbol,
} from "@/lib/finance/currency";
import { formatMoney, formatCurrencyPrefix } from "@/lib/utils/formatters";
import { GET as getFx } from "@/app/api/(core)/fx/route";

describe("Multi-currency helpers & FX API", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("maps symbols and codes cleanly", () => {
    expect(getCurrencyCode("₹")).toBe("INR");
    expect(getCurrencyCode("$")).toBe("USD");
    expect(getCurrencyCode("€")).toBe("EUR");
    expect(getCurrencyCode("£")).toBe("GBP");
    expect(getCurrencyCode("¥")).toBe("JPY");
    expect(getCurrencyCode("AED")).toBe("AED");
    expect(getCurrencyCode("QAR")).toBe("QAR");
    expect(getCurrencyCode()).toBe("INR");

    expect(normalizeCurrencySymbol("$")).toBe("$");
    expect(normalizeCurrencySymbol("usd")).toBe("$");
    expect(normalizeCurrencySymbol("INR")).toBe("₹");
    expect(normalizeCurrencySymbol("aed")).toBe("AED");
    expect(normalizeCurrencySymbol("QAR")).toBe("QAR");
    expect(normalizeCurrencySymbol("unknown")).toBeNull();
    expect(normalizeCurrencySymbol(123)).toBeNull();
  });

  it("converts between currencies accurately using FX rates", () => {
    const rates = { USD: 1, INR: 85, EUR: 0.9, GBP: 0.8, JPY: 150, AED: 3.6725, QAR: 3.64 };
    expect(convertCurrency(100, "₹", "₹", rates)).toBe(100);
    expect(convertCurrency(85, "₹", "$", rates)).toBeCloseTo(1, 5);
    expect(convertCurrency(10, "$", "AED", rates)).toBeCloseTo(36.725, 4);
    expect(convertCurrency(10, "$", "QAR", rates)).toBeCloseTo(36.4, 4);
    expect(convertCurrency(10, "$", "₹", rates)).toBeCloseTo(850, 5);
    expect(convertCurrency(85, null, "$", rates)).toBeCloseTo(1, 5);
    expect(convertCurrency(10, "$", "EUR", rates)).toBeCloseTo(9, 5);
    expect(convertCurrency(50, "UNKNOWN", "$", rates)).toBe(50);

    expect(formatCurrencyPrefix("AED")).toBe("AED ");
    expect(formatCurrencyPrefix("$")).toBe("$");
    expect(formatMoney(120, "AED")).toMatch(/^AED 120/);
    expect(formatMoney(1500.75, "¥")).toBe("¥1,501");
    expect(formatMoney(49.5, "$")).toBe("$49.5");
  });

  it("fetches live FX rates and falls back gracefully on error", async () => {
    vi.spyOn(global, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ rates: { INR: 86.2, EUR: 0.91, GBP: 0.78, JPY: 154 } }), { status: 200 })
    );
    const res = await getFx();
    const json = await res.json();
    expect(json.base).toBe("USD");
    expect(json.rates.INR).toBe(86.2);
    expect(json.live).toBe(true);

    vi.spyOn(global, "fetch").mockRejectedValueOnce(new Error("network down"));
    const fallback = await fetchLiveFxRates();
    expect(fallback.rates.USD).toBe(DEFAULT_FX_RATES.USD);
  });
});
