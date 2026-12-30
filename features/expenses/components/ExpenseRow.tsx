import React from "react";
import { Pencil, Trash2, Users, CheckCircle2, Clock } from "lucide-react";
import { Expense } from "@/types";
import { convertCurrency } from "@/lib/finance";
import { useFriendsStore } from "@/lib/stores/friends-store";
import { useUiStore } from "@/lib/stores/ui-store";

interface ExpenseRowProps {
  exp: Expense;
  currency: string;
  deleteExpense: (id: string) => void;
  onEditExpense?: (exp: Expense) => void;
}

const LEDGER_TD = "border-b border-border-subtle px-3 max-md:px-2 py-3 align-middle text-[13px] text-text-primary";

export const ExpenseRow: React.FC<ExpenseRowProps> = ({ exp, currency, deleteExpense, onEditExpense }) => {
  const { friends } = useFriendsStore();
  const fxRates = useUiStore((s) => s.fxRates);
  const nativeCurrency = exp.currency || "₹";
  const isForeign = nativeCurrency !== currency;
  const displayAmount = convertCurrency(exp.amount || 0, nativeCurrency, currency, fxRates);
  const isIncome = exp.type === "income";
  const isSettledSplitLog = Boolean(exp.tags?.includes("split-settled"));
  const displayTitle = isSettledSplitLog
    ? (() => {
        const m = /\(settled with [^)]+\)$/i.exec(exp.title);
        return m ? exp.title.slice(0, m.index).trimEnd() : exp.title;
      })()
    : exp.title;
  const displayNotes =
    isSettledSplitLog && exp.notes
      ? exp.notes.replace(/^Settled shared split with\s+/i, "Split with ")
      : exp.notes;
  const visibleTags = (exp.tags || []).filter((t) => t !== "split-settled");
  const splits = exp.splits || [];
  const isFriendSplitItem = (s: NonNullable<Expense["splits"]>[number]) => {
    if (s.friendId || s.friendEmail) return true;
    const labelLower = s.label.trim().toLowerCase();
    return Boolean(
      labelLower &&
        friends.some((f) => {
          const nameLower = f.name.trim().toLowerCase();
          return nameLower === labelLower || nameLower.startsWith(`${labelLower} `) || labelLower.startsWith(`${nameLower} `);
        })
    );
  };
  const friendSplits = splits.filter(isFriendSplitItem);
  const openFriendTotal = friendSplits
    .filter((s) => (s.status || "open") === "open")
    .reduce((sum, s) => sum + s.amount, 0);
  const allFriendSplitsSettled = friendSplits.length > 0 && openFriendTotal === 0;
  const netShare = exp.amount !== null && openFriendTotal > 0 ? Math.max(0, displayAmount - convertCurrency(openFriendTotal, nativeCurrency, currency, fxRates)) : null;

  return (
    <tr className="group transition-colors hover:bg-bg-secondary/60">
      <td className={`${LEDGER_TD} font-medium`}>
        <div className="flex flex-wrap items-center gap-1.5">
          <span>{displayTitle}</span>
          {isIncome && (
            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-emerald-700 dark:text-emerald-400">
              Income
            </span>
          )}
          {openFriendTotal > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-600/30 bg-amber-500/12 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase text-amber-800 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-300">
              <Users size={10} /> Owed {currency}{openFriendTotal.toLocaleString()}
            </span>
          )}
          {allFriendSplitsSettled && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-600/30 bg-emerald-500/12 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-500/10 dark:text-emerald-300">
              <CheckCircle2 size={10} /> Settled
            </span>
          )}
          {isSettledSplitLog && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-600/30 bg-emerald-500/12 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-500/10 dark:text-emerald-300">
              <CheckCircle2 size={10} /> Split Paid
            </span>
          )}
          {visibleTags.map((tag) => (
            <span key={tag} className="rounded-full border border-border-subtle bg-bg-secondary px-1.5 py-0.5 font-mono text-[9px] text-text-muted">
              #{tag}
            </span>
          ))}
        </div>
        {displayNotes && <p className="mt-0.5 text-[10px] text-text-muted">{displayNotes}</p>}
        {splits.length > 0 && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {splits.map((s, idx) => {
              const isFriend = isFriendSplitItem(s);
              const isSettled = s.status === "settled";
              return (
                <span
                  key={`${s.label}-${idx}`}
                  className={`inline-flex max-w-full items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-medium whitespace-nowrap ${
                    isFriend && isSettled
                      ? "border-emerald-600/25 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/25 dark:text-emerald-300 line-through opacity-80"
                      : "border-border-subtle bg-bg-secondary text-text-primary"
                  }`}
                >
                  {isFriend &&
                    (isSettled ? (
                      <CheckCircle2 size={10} className="shrink-0 text-emerald-700 dark:text-emerald-400" />
                    ) : (
                      <Clock size={10} className="shrink-0 text-amber-700 dark:text-amber-400" />
                    ))}
                  <span className="truncate max-w-[140px]">{s.label}</span>
                  <span className="font-mono text-text-secondary shrink-0">{currency}{s.amount.toLocaleString()}</span>
                </span>
              );
            })}
          </div>
        )}
      </td>
      <td className={`${LEDGER_TD} whitespace-nowrap`}>
        {exp.category ? (
          <span className="rounded bg-bg-secondary px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-text-secondary border border-border-subtle">
            {exp.category}
          </span>
        ) : "—"}
      </td>
      <td className={`${LEDGER_TD} whitespace-nowrap font-mono text-[11px] tabular-nums text-text-secondary`}>{exp.date || "—"}</td>
      <td className={`${LEDGER_TD} whitespace-nowrap text-right font-semibold tabular-nums ${isIncome ? "text-emerald-600" : ""}`}>
        <div>{isIncome ? "+" : ""}{currency}{displayAmount.toLocaleString(undefined, { maximumFractionDigits: 2 })}</div>
        {isForeign && (
          <div className="mt-0.5 font-mono text-[9.5px] font-normal tabular-nums text-text-muted">
            {nativeCurrency}{(exp.amount || 0).toLocaleString()}
          </div>
        )}
        {netShare !== null && (
          <div className="mt-0.5 font-mono text-[10px] font-normal tabular-nums text-text-muted">
            Your share: {currency}{netShare.toLocaleString(undefined, { maximumFractionDigits: 2 })}
          </div>
        )}
      </td>
      <td className={`${LEDGER_TD} whitespace-nowrap text-right`}>
        <div className="flex items-center justify-end gap-1">
          {onEditExpense && (
            <button
              type="button"
              onClick={() => onEditExpense(exp)}
              title="Edit expense"
              className="cursor-pointer rounded-md p-1.5 text-text-muted hover:bg-bg-card hover:text-text-primary hover:shadow-xs transition-all active:scale-95"
            >
              <Pencil size={14} />
            </button>
          )}
          <button
            type="button"
            onClick={() => deleteExpense(exp.id)}
            title="Delete expense"
            className="cursor-pointer rounded-md p-1.5 text-text-muted hover:bg-red-500/10 hover:text-red-600 transition-all active:scale-95"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </td>
    </tr>
  );
};
