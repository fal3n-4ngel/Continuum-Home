import React from "react";
import { InvestmentAsset, InvestmentCategory } from "@/types";
import { convertCurrency, daysUntil } from "@/lib/finance";
import { useUiStore } from "@/lib/stores/ui-store";
import { Trash2, Tag } from "lucide-react";

interface AssetRowProps {
  asset: InvestmentAsset;
  currency: string;
  categoryColors: Record<InvestmentCategory, string>;
  handleSellClick: (id: string, defaultPrice: number, name: string) => void;
  deleteInvestment: (id: string) => void;
}

const LEDGER_TD = "border-b border-border-subtle px-3.5 py-4 align-middle text-[13px] text-text-primary";

function ordinal(n: number): string {
  const suffixes = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${suffixes[(v - 20) % 10] || suffixes[v] || suffixes[0]}`;
}

export const AssetRow: React.FC<AssetRowProps> = ({
  asset,
  currency,
  categoryColors,
  handleSellClick,
  deleteInvestment,
}) => {
  const fxRates = useUiStore((s) => s.fxRates);
  const convInr = (val: number) => convertCurrency(val, "₹", currency, fxRates);
  const currentVal = asset.amount || 0;
  const investedVal = convInr(asset.investedAmount || 0) || currentVal;
  const assetProfit = currentVal - investedVal;
  const assetProfitPct = investedVal > 0 ? (assetProfit / investedVal) * 100 : 0;
  const isSip = asset.category === "sip";
  const avgBuy = !isSip && asset.quantity && asset.quantity > 0 ? investedVal / asset.quantity : convInr(asset.buyPrice || 0);
  const hasDayChange = !isSip && !!asset.quantity && asset.currentPrice != null && asset.previousClose != null;
  const dayChange = hasDayChange ? convInr(asset.quantity! * (asset.currentPrice! - asset.previousClose!)) : null;
  const convertedCurrentPrice = asset.currentPrice != null ? convInr(asset.currentPrice) : null;
  const dayChangePct = hasDayChange && asset.previousClose! > 0 ? ((asset.currentPrice! - asset.previousClose!) / asset.previousClose!) * 100 : null;
  const sipStartedLabel =
    asset.category === "sip" && asset.startDate
      ? new Date(`${asset.startDate}T00:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })
      : null;
  const sipDayLabel = asset.category === "sip" && asset.sipDay ? `Pays on the ${ordinal(asset.sipDay)}` : null;

  return (
    <tr className="hover:bg-bg-secondary/40 transition-colors">
      <td className={`${LEDGER_TD} font-bold`}>
        {asset.name}
        {sipStartedLabel && <p className="mt-1 text-[10px] text-text-muted font-normal">Started {sipStartedLabel}</p>}
        {asset.notes && <p className="mt-1 text-[10px] text-text-muted font-normal">{asset.notes}</p>}
      </td>
      <td className={LEDGER_TD}>
        <span
          className="rounded-full px-2.5 py-0.5 font-mono text-[9px] font-bold text-white uppercase shadow-2xs"
          style={{ backgroundColor: categoryColors[asset.category] || "#6b7280" }}
        >
          {asset.category === "sip" ? "SIP" : asset.category === "mutual_fund" ? "MF" : asset.category}
        </span>
      </td>
      <td className={`${LEDGER_TD} text-right font-mono font-medium`}>
        {asset.category === "fixed_deposit" && asset.interestRate
          ? `${asset.interestRate}% p.a.`
          : isSip && asset.quantity
            ? `${currency}${asset.quantity.toLocaleString(undefined, { maximumFractionDigits: 2 })}/mo`
            : asset.quantity
              ? asset.quantity.toLocaleString(undefined, { maximumFractionDigits: 4 })
              : "—"}
      </td>
      <td className={`${LEDGER_TD} text-right font-mono`}>
        <div>{currency}{investedVal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
        {asset.quantity && avgBuy > 0 && (
          <div className="text-[10px] text-text-muted mt-0.5">@{currency}{avgBuy.toLocaleString(undefined, { maximumFractionDigits: 2 })}</div>
        )}
      </td>
      <td className={`${LEDGER_TD} text-right font-mono font-semibold`}>
        <div>{currency}{currentVal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
        {asset.currentPrice && convertedCurrentPrice !== null && (
          <div className="text-[10px] text-text-muted mt-0.5">@{currency}{convertedCurrentPrice.toLocaleString(undefined, { maximumFractionDigits: 2 })}</div>
        )}
      </td>
      <td className={`${LEDGER_TD} text-right font-semibold font-mono`} style={{ color: assetProfit >= 0 ? "#2e7d32" : "#b3666b" }}>
        <div>{assetProfit >= 0 ? "+" : ""}{currency}{assetProfit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
        <div className="text-[10px] font-bold">{assetProfitPct >= 0 ? "+" : ""}{assetProfitPct.toFixed(2)}%</div>
      </td>
      <td
        className={`${LEDGER_TD} text-right font-mono ${dayChange !== null ? "font-semibold" : ""}`}
        style={dayChange !== null ? { color: dayChange >= 0 ? "#2e7d32" : "#b3666b" } : undefined}
      >
        {asset.category === "fixed_deposit" && asset.maturityDate ? (
          (() => {
            const daysLeft = daysUntil(asset.maturityDate!);
            return daysLeft <= 0 ? (
              <span className="text-[10px] font-semibold text-[#2e7d32]">Matured</span>
            ) : (
              <span className="text-[10px] font-semibold text-text-secondary">Matures in {daysLeft}d</span>
            );
          })()
        ) : dayChange !== null ? (
          <>
            <div>{dayChange >= 0 ? "+" : ""}{currency}{dayChange.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
            {dayChangePct !== null && <div className="text-[10px] font-bold">{dayChangePct >= 0 ? "+" : ""}{dayChangePct.toFixed(2)}%</div>}
          </>
        ) : sipDayLabel ? (
          <span className="text-[10px] font-semibold text-text-secondary">{sipDayLabel}</span>
        ) : (
          <span className="text-text-muted">—</span>
        )}
      </td>
      <td className={LEDGER_TD}>
        <div className="flex items-center gap-1 justify-end">
          <button
            onClick={() => handleSellClick(asset.id, currentVal, asset.name)}
            className="border-none bg-transparent hover:bg-[#E6F4EA] p-1.5 rounded-full cursor-pointer text-text-secondary hover:text-[#2e7d32] transition-all"
            title="Mark as Sold Today"
          >
            <Tag className="h-4 w-4" />
          </button>
          <button
            onClick={() => deleteInvestment(asset.id)}
            className="border-none bg-transparent hover:bg-[#FDF6F0] p-1.5 rounded-full cursor-pointer text-text-muted hover:text-[#b3666b] transition-all"
            title="Delete holding"
          >
            <Trash2 className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>
      </td>
    </tr>
  );
};
