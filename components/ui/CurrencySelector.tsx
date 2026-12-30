"use client";

import React from "react";
import { CURRENCY_OPTIONS } from "@/lib/finance/currency";
import { useUiStore } from "@/lib/stores/ui-store";
import { ThemedSelect } from "./ThemedSelect";

interface CurrencySelectorProps {
  value?: string;
  onChange?: (currency: string) => void;
  compact?: boolean;
  ariaLabel?: string;
  className?: string;
}

export const CurrencySelector: React.FC<CurrencySelectorProps> = ({
  value,
  onChange,
  compact = false,
  ariaLabel = "Currency",
  className = "",
}) => {
  const storeCurrency = useUiStore((s) => s.currency);
  const storeSetCurrency = useUiStore((s) => s.setCurrency);

  return (
    <ThemedSelect
      value={value ?? storeCurrency}
      onChange={onChange ?? storeSetCurrency}
      ariaLabel={ariaLabel}
      className={`h-8 rounded-full px-2.5 py-0.5 text-xs font-medium bg-bg-card shrink-0 ${className}`}
      options={CURRENCY_OPTIONS.map((opt) => ({
        value: opt.value,
        label: compact ? opt.value : opt.label,
      }))}
    />
  );
};
