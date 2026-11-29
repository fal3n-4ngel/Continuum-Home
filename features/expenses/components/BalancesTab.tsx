"use client";

import React, { useEffect, useMemo, useState } from "react";
import { CheckCircle2, ArrowDownLeft, ArrowUpRight, Loader2, RefreshCw, UserPlus } from "lucide-react";
import { useExpensesStore } from "@/lib/stores/expenses-store";
import { useFriendsStore } from "@/lib/stores/friends-store";
import { useUiStore } from "@/lib/stores/ui-store";
import { useAuthStore } from "@/lib/stores/auth-store";
import { getAuthHeaders } from "@/lib/utils";
import type { Expense, ExpenseSplit } from "@/types";

const STAT_CARD = "flex flex-col gap-1 rounded-card border border-border-subtle bg-bg-card p-5 shadow-subtle relative overflow-hidden transition-all duration-200";
const LABEL_MONO = "font-mono text-[10px] font-semibold tracking-[0.06em] text-text-secondary uppercase";
const STAT_VALUE = "text-[28px] font-bold tracking-[-0.02em] text-text-primary";
const BENTO_CARD = "rounded-card border border-border-subtle bg-bg-card p-6 shadow-subtle";
const BTN_PRIMARY = "cursor-pointer rounded-button border border-text-primary bg-text-primary px-4 py-1.5 text-[12px] font-semibold text-bg-primary transition-transform duration-100 ease-out hover:opacity-90 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-200 dark:bg-zinc-200 dark:text-zinc-950";
const BTN_SECONDARY = "cursor-pointer rounded-button border border-border-subtle bg-transparent px-3 py-1.5 text-[12px] font-medium text-text-primary transition-transform duration-100 ease-out hover:bg-bg-primary active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50";
const INPUT_CLASS = "rounded-lg border border-border-subtle bg-bg-card px-3 py-2 text-[13px] text-text-primary outline-none transition-all duration-200 focus:border-border-hover focus:shadow-focus";

interface OwedToYouItem {
  expense: Expense;
  split: ExpenseSplit;
  splitIndex: number;
}

function isMatchingSavedFriend(
  friends: { id: string; name: string; email?: string | null }[],
  split: ExpenseSplit
): boolean {
  if (split.friendId || split.friendEmail) return true;
  const labelLower = split.label.trim().toLowerCase();
  if (!labelLower) return false;
  return friends.some((f) => {
    const nameLower = f.name.trim().toLowerCase();
    return nameLower === labelLower || nameLower.startsWith(`${labelLower} `) || labelLower.startsWith(`${nameLower} `);
  });
}

export const BalancesTab: React.FC = () => {
  const { user } = useAuthStore();
  const { currency } = useUiStore();
  const {
    expenses,
    setExpenses,
    sharedSplits,
    setSharedSplits,
  } = useExpensesStore();
  const { friends, addFriendLocal } = useFriendsStore();

  const [showSettled, setShowSettled] = useState(false);
  const [logOnPay, setLogOnPay] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const getHeaders = () => getAuthHeaders(user?.idToken);

  const refreshSplits = async () => {
    if (!user) return;
    setIsRefreshing(true);
    try {
      const splitsRes = await fetch("/api/splits", { headers: getAuthHeaders(user?.idToken) });
      if (splitsRes.ok) {
        const d = await splitsRes.json();
        if (Array.isArray(d.sharedSplits)) setSharedSplits(d.sharedSplits);
      }
    } catch {} finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    refreshSplits();
  }, [user]);

  const { owedItems, openOwedTotal, openYouOweTotal } = useMemo(() => {
    const items: OwedToYouItem[] = [];
    let owedSum = 0;

    for (const exp of expenses) {
      if (!Array.isArray(exp.splits) || exp.splits.length === 0) continue;
      exp.splits.forEach((split, idx) => {
        const isFriendSplit = isMatchingSavedFriend(friends, split);
        if (!isFriendSplit) return;
        const isOpen = (split.status || "open") === "open";
        if (isOpen) {
          owedSum += split.amount;
        }
        if (showSettled || isOpen) {
          items.push({ expense: exp, split, splitIndex: idx });
        }
      });
    }

    const youOweSum = sharedSplits
      .filter((s) => s.status === "open")
      .reduce((sum, s) => sum + s.friendShare, 0);

    return {
      owedItems: items,
      openOwedTotal: owedSum,
      openYouOweTotal: youOweSum,
    };
  }, [expenses, sharedSplits, showSettled, friends]);

  const visibleSharedSplits = useMemo(
    () => (showSettled ? sharedSplits : sharedSplits.filter((s) => s.status === "open")),
    [sharedSplits, showSettled]
  );

  const netBalance = openOwedTotal - openYouOweTotal;

  const handleOwnerSettle = async (item: OwedToYouItem) => {
    const key = `owner_${item.expense.id}_${item.splitIndex}`;
    setBusyKey(key);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/splits/settle", {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          mode: "owner",
          expenseId: item.expense.id,
          friendEmail: item.split.friendEmail || null,
          friendLabel: item.split.label,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to settle split.");

      setExpenses(
        expenses.map((exp) =>
          exp.id === item.expense.id
            ? { ...exp, amount: data.updatedAmount, splits: data.splits }
            : exp
        )
      );
      setStatusMessage(
        `Marked ${item.split.label}'s share (${currency}${item.split.amount.toFixed(2)}) as settled and updated "${item.expense.title}".`
      );
    } catch (err: any) {
      setStatusMessage(err?.message || "Failed to settle split.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleFriendPayAndLog = async (split: (typeof sharedSplits)[number]) => {
    const key = `friend_${split.id}`;
    setBusyKey(key);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/splits/settle", {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          mode: "friend",
          ownerUid: split.ownerUid,
          ownerEmail: split.ownerEmail,
          expenseId: split.expenseId,
          logExpenseForFriend: logOnPay,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to settle split.");

      setSharedSplits(
        sharedSplits.map((s) =>
          s.id === split.id
            ? { ...s, status: "settled", settledAt: Date.now(), settledBy: "friend" }
            : s
        )
      );

      if (logOnPay) {
        const expRes = await fetch("/api/expenses", { headers: getHeaders() });
        if (expRes.ok) {
          const freshExpenses = await expRes.json();
          if (Array.isArray(freshExpenses)) setExpenses(freshExpenses);
        }
      }

      setStatusMessage(
        logOnPay
          ? `Paid ${currency}${split.friendShare.toFixed(2)}, logged to your ledger, and updated ${split.ownerName || split.ownerEmail}'s log.`
          : `Marked ${currency}${split.friendShare.toFixed(2)} as paid and updated ${split.ownerName || split.ownerEmail}'s log.`
      );
    } catch (err: any) {
      setStatusMessage(err?.message || "Failed to settle split.");
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className={`${STAT_CARD} border-t-2 border-t-accent-green`}>
          <span className={LABEL_MONO}>Owed to You</span>
          <span className={`${STAT_VALUE} text-emerald-600 dark:text-emerald-400`}>
            {currency}{openOwedTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className="text-[11px] text-text-muted">Open shares from your split logs</span>
        </div>

        <div className={`${STAT_CARD} border-t-2 border-t-accent-yellow`}>
          <span className={LABEL_MONO}>You Owe</span>
          <span className={`${STAT_VALUE} text-amber-600 dark:text-amber-400`}>
            {currency}{openYouOweTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className="text-[11px] text-text-muted">Shared with you by Continuum friends</span>
        </div>

        <div className={`${STAT_CARD} border-t-2 border-t-accent-blue`}>
          <span className={LABEL_MONO}>Net Balance</span>
          <span className={`${STAT_VALUE} ${netBalance >= 0 ? "text-text-primary" : "text-amber-600 dark:text-amber-400"}`}>
            {netBalance < 0 ? "-" : ""}{currency}{Math.abs(netBalance).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className="text-[11px] text-text-muted">
            {netBalance > 0 ? "Overall receivable" : netBalance < 0 ? "Overall payable" : "All settled up"}
          </span>
        </div>
      </div>

      {statusMessage && (
        <div className="flex items-center justify-between rounded-lg border border-border-subtle bg-bg-secondary px-4 py-2.5 text-xs text-text-primary">
          <span>{statusMessage}</span>
          <button onClick={() => setStatusMessage(null)} className="ml-3 text-text-muted hover:text-text-primary cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-text-secondary">
          Showing {showSettled ? "all open & settled" : "open"} splits
        </span>
        <div className="flex items-center gap-2">
          <button
            onClick={refreshSplits}
            disabled={isRefreshing}
            className={`${BTN_SECONDARY} inline-flex items-center gap-1.5`}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            onClick={() => setShowSettled((prev) => !prev)}
            className={BTN_SECONDARY}
          >
            {showSettled ? "Hide Settled" : "Show Settled"}
          </button>
        </div>
      </div>

      {/* Main Split Sections */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Owed to You */}
        <div className={BENTO_CARD}>
          <div className="mb-4 flex items-center justify-between">
            <span className={LABEL_MONO}>Owed to You</span>
            <span className="font-mono text-[10px] text-text-muted">{owedItems.length} item{owedItems.length === 1 ? "" : "s"}</span>
          </div>

          {owedItems.length === 0 ? (
            <p className="py-6 text-center text-xs text-text-muted">
              No open split balances owed to you. Split an expense from your Ledger to track it here.
            </p>
          ) : (
            <div className="flex flex-col gap-2.5">
              {owedItems.map((item) => {
                const isSettled = item.split.status === "settled";
                const key = `owner_${item.expense.id}_${item.splitIndex}`;
                return (
                  <div
                    key={key}
                    className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between rounded-lg border border-border-subtle bg-bg-primary/40 px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium text-text-primary">{item.split.label}</span>
                        {isSettled && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-500">
                            <CheckCircle2 className="h-3 w-3" /> Settled
                          </span>
                        )}
                      </div>
                      <p className="truncate text-xs text-text-secondary">
                        {item.expense.title} • {item.expense.date || "No date"}
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-sm font-semibold text-text-primary">
                        {currency}{item.split.amount.toFixed(2)}
                      </span>
                      {!isSettled && (
                        <button
                          onClick={() => handleOwnerSettle(item)}
                          disabled={busyKey === key}
                          className={BTN_SECONDARY}
                        >
                          {busyKey === key ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Mark Settled"}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* You Owe */}
        <div className={BENTO_CARD}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <span className={LABEL_MONO}>You Owe</span>
            <label className="flex items-center gap-1.5 text-[11px] text-text-secondary cursor-pointer">
              <input
                type="checkbox"
                checked={logOnPay}
                onChange={(e) => setLogOnPay(e.target.checked)}
                className="accent-text-primary"
              />
              Log to my ledger when paying
            </label>
          </div>

          {visibleSharedSplits.length === 0 ? (
            <p className="py-6 text-center text-xs text-text-muted">
              Nothing owed right now. When a Continuum friend splits a log with your email, it appears here.
            </p>
          ) : (
            <div className="flex flex-col gap-2.5">
              {visibleSharedSplits.map((split) => {
                const isSettled = split.status === "settled";
                const key = `friend_${split.id}`;
                return (
                  <div
                    key={split.id}
                    className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between rounded-lg border border-border-subtle bg-bg-primary/40 px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium text-text-primary">{split.title}</span>
                        {isSettled && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-500">
                            <CheckCircle2 className="h-3 w-3" /> Paid
                          </span>
                        )}
                      </div>
                      <p className="truncate text-xs text-text-secondary">
                        To {split.ownerName || split.ownerEmail} • {split.date || "No date"}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-sm font-semibold text-text-primary mr-1">
                        {currency}{split.friendShare.toFixed(2)}
                      </span>
                      {!isSettled && !friends.some((f) => f.email?.toLowerCase() === split.ownerEmail.toLowerCase()) && (
                        <button
                          onClick={async () => {
                            const addKey = `add_${split.id}`;
                            setBusyKey(addKey);
                            try {
                              const res = await fetch("/api/friends", {
                                method: "POST",
                                headers: getHeaders(),
                                body: JSON.stringify({
                                  name: split.ownerName || split.ownerEmail.split("@")[0] || "Friend",
                                  email: split.ownerEmail,
                                }),
                              });
                              if (res.ok) addFriendLocal(await res.json());
                            } catch {} finally {
                              setBusyKey(null);
                            }
                          }}
                          disabled={busyKey === `add_${split.id}`}
                          className={`${BTN_SECONDARY} inline-flex items-center gap-1`}
                          title="Add sender to your Friends list"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {!isSettled && (
                        <button
                          onClick={() => handleFriendPayAndLog(split)}
                          disabled={busyKey === key}
                          className={BTN_PRIMARY}
                        >
                          {busyKey === key ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : logOnPay ? (
                            "Pay & Log"
                          ) : (
                            "Mark Paid"
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
