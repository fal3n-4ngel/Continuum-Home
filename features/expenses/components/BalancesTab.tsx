"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Users, Plus, Trash2, CheckCircle2, ArrowDownLeft, ArrowUpRight, Loader2, Sparkles } from "lucide-react";
import { useExpensesStore } from "@/lib/stores/expenses-store";
import { useUiStore } from "@/lib/stores/ui-store";
import { useAuthStore } from "@/lib/stores/auth-store";
import { getAuthHeaders } from "@/lib/utils";
import type { Expense, ExpenseSplit } from "@/types";

const STAT_CARD = "flex flex-col gap-1 rounded-card border border-border-subtle bg-bg-card p-5 shadow-subtle relative overflow-hidden transition-all duration-200";
const LABEL_MONO = "font-mono text-[10px] font-semibold tracking-[0.06em] text-text-secondary uppercase";
const STAT_VALUE = "text-[28px] font-bold tracking-[-0.02em] text-text-primary";
const BENTO_CARD = "rounded-card border border-border-subtle bg-bg-card p-6 shadow-subtle";
const BTN_PRIMARY = "cursor-pointer rounded-full border border-text-primary bg-text-primary px-4 py-2 text-[13px] font-semibold text-bg-primary transition-transform duration-100 ease-out hover:opacity-90 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-200 dark:bg-zinc-200 dark:text-zinc-950";
const BTN_SECONDARY = "cursor-pointer rounded-md border border-border-subtle bg-transparent px-3 py-1.5 text-[12px] font-medium text-text-primary transition-transform duration-100 ease-out hover:bg-bg-primary active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50";
const INPUT_CLASS = "rounded-lg border border-border-subtle bg-bg-card px-3 py-2 text-[13px] text-text-primary outline-none transition-all duration-200 focus:border-border-hover focus:shadow-focus";

interface OwedToYouItem {
  expense: Expense;
  split: ExpenseSplit;
  splitIndex: number;
}

export const BalancesTab: React.FC = () => {
  const { user } = useAuthStore();
  const { currency, triggerConfirm } = useUiStore();
  const {
    expenses,
    setExpenses,
    friends,
    setFriends,
    sharedSplits,
    setSharedSplits,
  } = useExpensesStore();

  const [friendName, setFriendName] = useState("");
  const [friendEmail, setFriendEmail] = useState("");
  const [isAddingFriend, setIsAddingFriend] = useState(false);
  const [friendError, setFriendError] = useState("");
  const [showSettled, setShowSettled] = useState(false);
  const [logOnPay, setLogOnPay] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const getHeaders = () => getAuthHeaders(user?.idToken);

  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const [splitsRes, friendsRes] = await Promise.all([
          fetch("/api/splits", { headers: getAuthHeaders(user?.idToken) }),
          fetch("/api/friends", { headers: getAuthHeaders(user?.idToken) }),
        ]);
        if (splitsRes.ok) {
          const d = await splitsRes.json();
          if (Array.isArray(d.sharedSplits)) setSharedSplits(d.sharedSplits);
        }
        if (friendsRes.ok) {
          const f = await friendsRes.json();
          if (Array.isArray(f)) setFriends(f);
        }
      } catch {}
    })();
  }, [user, setSharedSplits, setFriends]);

  const { owedItems, openOwedTotal, openYouOweTotal } = useMemo(() => {
    const items: OwedToYouItem[] = [];
    let owedSum = 0;

    for (const exp of expenses) {
      if (!Array.isArray(exp.splits) || exp.splits.length === 0) continue;
      exp.splits.forEach((split, idx) => {
        const isFriendSplit = Boolean(split.friendId || split.friendEmail);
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
  }, [expenses, sharedSplits, showSettled]);

  const visibleSharedSplits = useMemo(
    () => (showSettled ? sharedSplits : sharedSplits.filter((s) => s.status === "open")),
    [sharedSplits, showSettled]
  );

  const netBalance = openOwedTotal - openYouOweTotal;

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!friendName.trim()) {
      setFriendError("Please enter a friend's name.");
      return;
    }
    setIsAddingFriend(true);
    setFriendError("");
    try {
      const res = await fetch("/api/friends", {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          name: friendName.trim(),
          email: friendEmail.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to add friend.");
      }
      setFriends([...friends, data].sort((a, b) => a.name.localeCompare(b.name)));
      setFriendName("");
      setFriendEmail("");
    } catch (err: any) {
      setFriendError(err?.message || "Failed to add friend.");
    } finally {
      setIsAddingFriend(false);
    }
  };

  const handleDeleteFriend = (id: string, name: string) => {
    triggerConfirm(
      "Remove Friend",
      `Remove ${name} from your friends list? Existing split logs will remain in your ledger.`,
      async () => {
        const prev = friends;
        setFriends(friends.filter((f) => f.id !== id));
        try {
          const res = await fetch(`/api/friends/${id}`, {
            method: "DELETE",
            headers: getHeaders(),
          });
          if (!res.ok) throw new Error();
        } catch {
          setFriends(prev);
        }
      },
      true,
      "Remove"
    );
  };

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
          <span className={LABEL_MONO}>Owed to You</span>
          <span className={`${STAT_VALUE} text-emerald-500`}>
            {currency}{openOwedTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className="text-[11px] text-text-muted">Open shares from your split logs</span>
        </div>

        <div className={STAT_CARD}>
          <span className={LABEL_MONO}>You Owe</span>
          <span className={`${STAT_VALUE} text-amber-500`}>
            {currency}{openYouOweTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className="text-[11px] text-text-muted">Shared with you by Continuum friends</span>
        </div>

        <div className={STAT_CARD}>
          <span className={LABEL_MONO}>Net Balance</span>
          <span className={`${STAT_VALUE} ${netBalance >= 0 ? "text-text-primary" : "text-amber-500"}`}>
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
      <div className="flex items-center justify-between">
        <span className="text-xs text-text-secondary">
          Showing {showSettled ? "all open & settled" : "open"} balances
        </span>
        <button
          onClick={() => setShowSettled((prev) => !prev)}
          className={BTN_SECONDARY}
        >
          {showSettled ? "Hide Settled" : "Show Settled"}
        </button>
      </div>

      {/* Main Split Sections */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Owed to You */}
        <div className={BENTO_CARD}>
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ArrowDownLeft className="h-4 w-4 text-emerald-500" />
              <h3 className="text-sm font-semibold text-text-primary">Owed to You</h3>
            </div>
            <span className={LABEL_MONO}>{owedItems.length} item{owedItems.length === 1 ? "" : "s"}</span>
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
            <div className="flex items-center gap-2">
              <ArrowUpRight className="h-4 w-4 text-amber-500" />
              <h3 className="text-sm font-semibold text-text-primary">You Owe</h3>
            </div>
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

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-sm font-semibold text-text-primary">
                        {currency}{split.friendShare.toFixed(2)}
                      </span>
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

      {/* Friends Directory */}
      <div className={BENTO_CARD}>
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-text-secondary" />
            <h3 className="text-sm font-semibold text-text-primary">Friends</h3>
          </div>
          <span className={LABEL_MONO}>{friends.length} saved</span>
        </div>

        <form onSubmit={handleAddFriend} className="mb-4 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            placeholder="Friend's name"
            value={friendName}
            onChange={(e) => setFriendName(e.target.value)}
            className={`${INPUT_CLASS} flex-1`}
            required
          />
          <input
            type="email"
            placeholder="Email (optional, for Continuum sync)"
            value={friendEmail}
            onChange={(e) => setFriendEmail(e.target.value)}
            className={`${INPUT_CLASS} flex-1`}
          />
          <button type="submit" disabled={isAddingFriend} className={`${BTN_PRIMARY} inline-flex items-center justify-center gap-1.5`}>
            {isAddingFriend ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            Add Friend
          </button>
        </form>

        {friendError && <p className="mb-3 text-xs text-red-500">{friendError}</p>}

        {friends.length === 0 ? (
          <p className="py-4 text-center text-xs text-text-muted">
            Add friends above to quickly split logs with them.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {friends.map((friend) => (
              <div
                key={friend.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-border-subtle bg-bg-primary/40 px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-medium text-text-primary">{friend.name}</span>
                    {friend.isContinuumUser && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-indigo-500/10 px-1.5 py-0.5 text-[10px] font-medium text-indigo-400">
                        <Sparkles className="h-2.5 w-2.5" /> Continuum
                      </span>
                    )}
                  </div>
                  {friend.email && (
                    <p className="truncate text-[11px] text-text-muted">{friend.email}</p>
                  )}
                </div>
                <button
                  onClick={() => handleDeleteFriend(friend.id, friend.name)}
                  className="rounded p-1 text-text-muted transition-colors hover:bg-bg-secondary hover:text-red-500 cursor-pointer"
                  title="Remove friend"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
