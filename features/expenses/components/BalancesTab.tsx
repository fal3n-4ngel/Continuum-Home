"use client";

import React, { useEffect, useMemo, useState } from "react";
import { CheckCircle2, ArrowDownLeft, ArrowUpRight, Loader2, RefreshCw, UserPlus, Scale } from "lucide-react";
import { useExpensesStore } from "@/lib/stores/expenses-store";
import { useFriendsStore } from "@/lib/stores/friends-store";
import { useUiStore } from "@/lib/stores/ui-store";
import { convertCurrency } from "@/lib/finance";
import { useAuthStore } from "@/lib/stores/auth-store";
import { getAuthHeaders } from "@/lib/utils";
import type { Expense, ExpenseSplit, Friend } from "@/types";

const STAT_CARD = "flex flex-col gap-1 rounded-card border border-border-subtle bg-bg-card p-5 shadow-subtle relative overflow-hidden transition-all duration-200 hover:shadow-hover";
const LABEL_MONO = "font-mono text-[10px] font-semibold tracking-[0.06em] text-text-secondary uppercase";
const STAT_VALUE = "text-[28px] font-bold tracking-[-0.02em]";
const BENTO_CARD = "rounded-card border border-border-subtle bg-bg-card p-5 md:p-6 shadow-subtle";
const BTN_PRIMARY = "cursor-pointer rounded-button border border-text-primary bg-text-primary px-3.5 py-1.5 text-[12px] font-semibold text-bg-primary transition-all duration-150 ease-out hover:opacity-90 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-200 dark:bg-zinc-200 dark:text-zinc-950";
const BTN_SECONDARY = "cursor-pointer rounded-button border border-border-subtle bg-bg-card px-3 py-1.5 text-[12px] font-medium text-text-primary transition-all duration-150 ease-out hover:border-border-hover hover:bg-bg-surface-subtle active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50";

interface OwedToYouItem {
  expense: Expense;
  split: ExpenseSplit;
  splitIndex: number;
}

function getCategoryPillClass(category?: string | null): string {
  const c = (category || "").trim().toLowerCase();
  if (c.includes("food") || c.includes("drink") || c.includes("grocer")) {
    return "border-accent-terracotta/25 bg-accent-terracotta/8 text-accent-terracotta dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-200";
  }
  if (c.includes("entertain") || c.includes("movie") || c.includes("sub")) {
    return "border-accent-blue/30 bg-accent-blue/12 text-slate-700 dark:border-sky-400/25 dark:bg-sky-400/10 dark:text-sky-200";
  }
  if (c.includes("transport") || c.includes("travel") || c.includes("fuel")) {
    return "border-accent-yellow/30 bg-accent-yellow/10 text-amber-800 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-200";
  }
  return "border-border-subtle bg-bg-card text-text-secondary";
}

function findMatchingSavedFriend(
  friends: Friend[],
  split: ExpenseSplit
): Friend | undefined {
  if (split.friendId) {
    const byId = friends.find((f) => f.id === split.friendId);
    if (byId) return byId;
  }
  if (split.friendEmail) {
    const emailLower = split.friendEmail.trim().toLowerCase();
    const byEmail = friends.find((f) => f.email?.toLowerCase() === emailLower);
    if (byEmail) return byEmail;
  }
  const labelLower = split.label.trim().toLowerCase();
  if (!labelLower) return undefined;
  return friends.find((f) => {
    const nameLower = f.name.trim().toLowerCase();
    return nameLower === labelLower || nameLower.startsWith(`${labelLower} `) || labelLower.startsWith(`${nameLower} `);
  });
}

function isMatchingSavedFriend(
  friends: Friend[],
  split: ExpenseSplit
): boolean {
  if (split.friendId || split.friendEmail) return true;
  return Boolean(findMatchingSavedFriend(friends, split));
}

export const BalancesTab: React.FC = () => {
  const { user } = useAuthStore();
  const { currency, fxRates } = useUiStore();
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
    void refreshSplits();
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
          owedSum += convertCurrency(split.amount, exp.currency, currency, fxRates);
        }
        if (showSettled || isOpen) {
          items.push({ expense: exp, split, splitIndex: idx });
        }
      });
    }

    const youOweSum = sharedSplits
      .filter((s) => s.status === "open")
      .reduce((sum, s) => sum + convertCurrency(s.friendShare, "₹", currency, fxRates), 0);

    return {
      owedItems: items,
      openOwedTotal: owedSum,
      openYouOweTotal: youOweSum,
    };
  }, [expenses, sharedSplits, showSettled, friends, currency, fxRates]);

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
        <div className={STAT_CARD}>
          <div className="flex items-center justify-between">
            <span className={LABEL_MONO}>Owed to You</span>
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
              <ArrowDownLeft className="h-3.5 w-3.5" />
            </span>
          </div>
          <span className={`${STAT_VALUE} text-emerald-700 dark:text-emerald-400`}>
            {currency}{openOwedTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className="text-[11px] text-text-muted">Open shares from your split logs</span>
        </div>

        <div className={STAT_CARD}>
          <div className="flex items-center justify-between">
            <span className={LABEL_MONO}>You Owe</span>
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-400">
              <ArrowUpRight className="h-3.5 w-3.5" />
            </span>
          </div>
          <span className={`${STAT_VALUE} text-amber-700 dark:text-amber-400`}>
            {currency}{openYouOweTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className="text-[11px] text-text-muted">Shared with you by Continuum friends</span>
        </div>

        <div className={STAT_CARD}>
          <div className="flex items-center justify-between">
            <span className={LABEL_MONO}>Net Balance</span>
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-bg-surface-subtle text-text-secondary">
              <Scale className="h-3.5 w-3.5" />
            </span>
          </div>
          <span className={`${STAT_VALUE} ${netBalance >= 0 ? "text-text-primary" : "text-amber-700 dark:text-amber-400"}`}>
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
          <div className="mb-4 flex items-center justify-between border-b border-border-subtle pb-3">
            <div className="flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-400">
                <ArrowDownLeft className="h-3 w-3" />
              </span>
              <span className={LABEL_MONO}>Owed to You</span>
            </div>
            <span className="rounded border border-emerald-600/20 bg-emerald-500/8 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-800 dark:border-emerald-400/25 dark:text-emerald-300">
              {owedItems.length} item{owedItems.length === 1 ? "" : "s"}
            </span>
          </div>

          {owedItems.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border-subtle bg-bg-surface-subtle/30 px-4 py-8 text-center">
              <p className="text-xs text-text-muted">
                No open split balances owed to you. Split an expense from your Ledger to track it here.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {owedItems.map((item) => {
                const isSettled = item.split.status === "settled";
                const key = `owner_${item.expense.id}_${item.splitIndex}`;
                const matchedFriend = findMatchingSavedFriend(friends, item.split);
                const displayName = matchedFriend?.name || item.split.label;
                const initial = (displayName.trim()[0] || "F").toUpperCase();
                const categoryLabel = item.split.category || item.expense.category;
                return (
                  <div
                    key={key}
                    className={`flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-lg border border-border-subtle border-l-2 px-3.5 py-3 transition-colors ${
                      isSettled
                        ? "border-l-border-subtle bg-bg-surface-subtle/30 opacity-75"
                        : "border-l-emerald-600/50 bg-bg-surface-subtle/50 hover:border-border-hover hover:border-l-emerald-600 hover:bg-bg-surface-subtle dark:border-l-emerald-400/45 dark:hover:border-l-emerald-400"
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      {matchedFriend?.photoURL ? (
                        <img
                          src={matchedFriend.photoURL}
                          alt={displayName}
                          referrerPolicy="no-referrer"
                          className="h-8 w-8 shrink-0 rounded-full border border-border-subtle object-cover" decoding="async" loading="lazy" />
                      ) : (
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-emerald-600/20 bg-emerald-500/8 font-mono text-[11px] font-semibold text-emerald-800 dark:border-emerald-400/20 dark:text-emerald-300">
                          {initial}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-[13px] font-semibold text-text-primary">{displayName}</span>
                          {categoryLabel && (
                            <span className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider ${getCategoryPillClass(categoryLabel)}`}>
                              {categoryLabel}
                            </span>
                          )}
                          {isSettled && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" /> Settled
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-text-secondary">
                          {item.expense.title} • {item.expense.date || "No date"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pl-11 sm:pl-0">
                      <div className="text-left sm:text-right">
                        <div className={`font-mono text-sm font-bold ${isSettled ? "text-text-muted line-through" : "text-emerald-800 dark:text-emerald-300"}`}>
                          {currency}{convertCurrency(item.split.amount, item.expense.currency, currency, fxRates).toFixed(2)}
                        </div>
                        {typeof item.expense.amount === "number" && item.expense.amount > item.split.amount && (
                          <div className="font-mono text-[10px] text-text-muted">
                            of {currency}{convertCurrency(item.expense.amount, item.expense.currency, currency, fxRates).toFixed(0)}
                          </div>
                        )}
                      </div>
                      {!isSettled && (
                        <button
                          onClick={() => handleOwnerSettle(item)}
                          disabled={busyKey === key}
                          className={`${BTN_SECONDARY} inline-flex items-center gap-1.5 hover:border-emerald-600/45 hover:bg-emerald-500/8 hover:text-emerald-800 dark:hover:border-emerald-400/45 dark:hover:text-emerald-300`}
                        >
                          {busyKey === key ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700/80 dark:text-emerald-400/80" />
                          )}
                          Mark Settled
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
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
            <div className="flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-amber-500/12 text-amber-700 dark:text-amber-400">
                <ArrowUpRight className="h-3 w-3" />
              </span>
              <span className={LABEL_MONO}>You Owe</span>
            </div>
            <label className="flex items-center gap-1.5 text-[11px] text-text-secondary cursor-pointer select-none">
              <input
                type="checkbox"
                checked={logOnPay}
                onChange={(e) => setLogOnPay(e.target.checked)}
                className="accent-accent-terracotta"
              />
              Log to my ledger when paying
            </label>
          </div>

          {visibleSharedSplits.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border-subtle bg-bg-surface-subtle/30 px-4 py-8 text-center">
              <p className="text-xs text-text-muted">
                Nothing owed right now. When a Continuum friend splits a log with your email, it appears here.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {visibleSharedSplits.map((split) => {
                const isSettled = split.status === "settled";
                const key = `friend_${split.id}`;
                const senderName = split.ownerName || split.ownerEmail;
                const initial = (senderName.trim()[0] || "F").toUpperCase();
                return (
                  <div
                    key={split.id}
                    className={`flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-lg border border-border-subtle border-l-2 px-3.5 py-3 transition-colors ${
                      isSettled
                        ? "border-l-border-subtle bg-bg-surface-subtle/30 opacity-75"
                        : "border-l-accent-yellow/70 bg-bg-surface-subtle/50 hover:border-border-hover hover:border-l-accent-yellow hover:bg-bg-surface-subtle"
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-accent-yellow/25 bg-accent-yellow/10 font-mono text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                        {initial}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-[13px] font-semibold text-text-primary">{split.title}</span>
                          {split.category && (
                            <span className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider ${getCategoryPillClass(split.category)}`}>
                              {split.category}
                            </span>
                          )}
                          {isSettled && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" /> Paid
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-text-secondary">
                          To {senderName} • {split.date || "No date"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 pl-11 sm:pl-0">
                      <div className="text-left sm:text-right mr-1">
                        <div className={`font-mono text-sm font-bold ${isSettled ? "text-text-muted line-through" : "text-amber-800 dark:text-amber-300"}`}>
                          {currency}{convertCurrency(split.friendShare, "₹", currency, fxRates).toFixed(2)}
                        </div>
                        {typeof split.totalAmount === "number" && split.totalAmount > split.friendShare && (
                          <div className="font-mono text-[10px] text-text-muted">
                            of {currency}{convertCurrency(split.totalAmount, "₹", currency, fxRates).toFixed(0)}
                          </div>
                        )}
                      </div>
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
                          className={`${BTN_PRIMARY} inline-flex items-center gap-1.5`}
                        >
                          {busyKey === key ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          )}
                          {logOnPay ? "Pay & Log" : "Mark Paid"}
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
