export function getCurrencySymbol(currencySymbolOrCode?: string | null): string {
  if (!currencySymbolOrCode) return "₹";
  const trimmed = currencySymbolOrCode.trim();
  if (trimmed === "INR") return "₹";
  if (trimmed === "USD") return "$";
  if (trimmed === "EUR") return "€";
  if (trimmed === "GBP") return "£";
  if (trimmed === "JPY") return "¥";
  return trimmed;
}

export function formatCurrencyPrefix(currency: string): string {
  return currency.length > 1 ? `${currency} ` : currency;
}

export function formatMoney(
  amount: number,
  currency: string,
  opts?: { minimumFractionDigits?: number; maximumFractionDigits?: number }
): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const isZeroDecimal = currency === "¥";
  const maxFrac = opts?.maximumFractionDigits ?? (isZeroDecimal ? 0 : 2);
  const minFrac = opts?.minimumFractionDigits ?? (isZeroDecimal ? 0 : 0);
  const prefix = formatCurrencyPrefix(currency);
  return `${prefix}${safe.toLocaleString(undefined, {
    minimumFractionDigits: Math.min(minFrac, maxFrac),
    maximumFractionDigits: maxFrac,
  })}`;
}

export function formatINR(amount: number, maxFractions: number = 2, minFractions: number = 0): string {
  if (Number.isNaN(amount) || amount === null || amount === undefined) {
    return "₹0";
  }
  return `₹${amount.toLocaleString("en-IN", {
    maximumFractionDigits: maxFractions,
    minimumFractionDigits: minFractions,
  })}`;
}

export function formatCompactINR(amount: number): string {
  if (Number.isNaN(amount) || amount === null || amount === undefined) {
    return "₹0";
  }
  return `₹${new Intl.NumberFormat("en-IN", {
    notation: "compact",
    compactDisplay: "short",
  }).format(amount)}`;
}

export function formatPercentage(value: number, maxFractions: number = 2, includeSign: boolean = false): string {
  if (Number.isNaN(value) || value === null || value === undefined) {
    return "0%";
  }
  const sign = includeSign && value > 0 ? "+" : "";
  return `${sign}${value.toLocaleString("en-IN", {
    maximumFractionDigits: maxFractions,
    minimumFractionDigits: maxFractions,
  })}%`;
}
