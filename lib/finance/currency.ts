/**
 * Copyright 2026 Adithya Krishnan (fal3n-4ngel) — Continuum Home
 * Licensed under the Apache License, Version 2.0 (see LICENSE and NOTICE).
 */
import { cacheGet, cacheSet } from "@/lib/utils";

export const SUPPORTED_CURRENCIES = ["₹", "$", "€", "£", "¥", "AED", "QAR"] as const;
export type CurrencySymbol = (typeof SUPPORTED_CURRENCIES)[number];

export const CURRENCY_OPTIONS: ReadonlyArray<{ value: CurrencySymbol; label: string; code: string }> = [
  { value: "₹", label: "₹ INR", code: "INR" },
  { value: "$", label: "$ USD", code: "USD" },
  { value: "€", label: "€ EUR", code: "EUR" },
  { value: "£", label: "£ GBP", code: "GBP" },
  { value: "¥", label: "¥ JPY", code: "JPY" },
  { value: "AED", label: "د.إ AED", code: "AED" },
  { value: "QAR", label: "ر.ق QAR", code: "QAR" },
];

export const DEFAULT_FX_RATES: Record<string, number> = {
  USD: 1,
  INR: 85.5,
  EUR: 0.92,
  GBP: 0.79,
  JPY: 155,
  AED: 3.6725,
  QAR: 3.64,
};

const SYMBOL_TO_CODE: Record<string, string> = {
  "₹": "INR",
  $: "USD",
  "€": "EUR",
  "£": "GBP",
  "¥": "JPY",
  AED: "AED",
  "د.إ": "AED",
  QAR: "QAR",
  "ر.ق": "QAR",
};

const FX_CACHE_KEY = "fx:rates:USD:v1";
const FX_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

export function getCurrencyCode(symbolOrCode?: string | null): string {
  if (!symbolOrCode) return "INR";
  const trimmed = symbolOrCode.trim();
  if (SYMBOL_TO_CODE[trimmed]) return SYMBOL_TO_CODE[trimmed]!;
  return trimmed.toUpperCase();
}

export function normalizeCurrencySymbol(raw: unknown): CurrencySymbol | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if ((SUPPORTED_CURRENCIES as readonly string[]).includes(trimmed)) {
    return trimmed as CurrencySymbol;
  }
  const upper = trimmed.toUpperCase();
  const match = CURRENCY_OPTIONS.find((o) => o.code === upper);
  return match ? match.value : null;
}

export function convertCurrency(
  amount: number,
  fromCurrency: string | null | undefined,
  toCurrency: string,
  rates: Record<string, number> = DEFAULT_FX_RATES,
  fallbackFromCurrency: string = "₹"
): number {
  const safeAmount = Number(amount) || 0;
  const fromCode = getCurrencyCode(fromCurrency || fallbackFromCurrency);
  const toCode = getCurrencyCode(toCurrency);
  if (fromCode === toCode) return safeAmount;

  const fromRate = rates[fromCode] ?? DEFAULT_FX_RATES[fromCode];
  const toRate = rates[toCode] ?? DEFAULT_FX_RATES[toCode];
  if (!fromRate || !toRate || fromRate <= 0 || toRate <= 0) {
    return safeAmount;
  }
  return (safeAmount / fromRate) * toRate;
}

export interface FxRatesResponse {
  base: "USD";
  rates: Record<string, number>;
  updatedAt: number;
  live: boolean;
}

export async function fetchLiveFxRates(): Promise<FxRatesResponse> {
  const cached = await cacheGet<FxRatesResponse>(FX_CACHE_KEY);
  if (cached) return cached;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch("https://open.er-api.com/v6/latest/USD", {
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));

    if (res.ok) {
      const data = (await res.json()) as { rates?: Record<string, number> };
      if (data?.rates && typeof data.rates.INR === "number") {
        const rates: Record<string, number> = {
          USD: 1,
          INR: data.rates.INR,
          EUR: typeof data.rates.EUR === "number" ? data.rates.EUR : DEFAULT_FX_RATES.EUR!,
          GBP: typeof data.rates.GBP === "number" ? data.rates.GBP : DEFAULT_FX_RATES.GBP!,
          JPY: typeof data.rates.JPY === "number" ? data.rates.JPY : DEFAULT_FX_RATES.JPY!,
          AED: typeof data.rates.AED === "number" ? data.rates.AED : DEFAULT_FX_RATES.AED!,
          QAR: typeof data.rates.QAR === "number" ? data.rates.QAR : DEFAULT_FX_RATES.QAR!,
        };
        const payload: FxRatesResponse = {
          base: "USD",
          rates,
          updatedAt: Date.now(),
          live: true,
        };
        await cacheSet(FX_CACHE_KEY, payload, FX_CACHE_TTL_MS);
        return payload;
      }
    }
  } catch {
    // Fallback to static rates when offline or rate-limited
  }

  return {
    base: "USD",
    rates: { ...DEFAULT_FX_RATES },
    updatedAt: Date.now(),
    live: false,
  };
}
