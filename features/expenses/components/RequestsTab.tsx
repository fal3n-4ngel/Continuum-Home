"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Inbox, UserPlus, CheckCircle2, X, RefreshCw, Loader2, ArrowUpRight } from "lucide-react";
import { useExpensesStore } from "@/lib/stores/expenses-store";
import { useFriendsStore } from "@/lib/stores/friends-store";
import { useUiStore } from "@/lib/stores/ui-store";
import { convertCurrency } from "@/lib/finance";
import { useAuthStore } from "@/lib/stores/auth-store";
import { getAuthHeaders } from "@/lib/utils";
import type { FriendRequest, SharedSplit } from "@/types";

const BENTO_CARD = "rounded-card border border-border-subtle bg-bg-card p-6 shadow-subtle";
const LABEL_MONO = "font-mono text-[10px] font-semibold tracking-[0.06em] text-text-secondary uppercase";
const BTN_PRIMARY = "cursor-pointer rounded-full border border-text-primary bg-text-primary px-4 py-1.5 text-[12px] font-semibold text-bg-primary transition-transform duration-100 ease-out hover:opacity-90 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-200 dark:bg-zinc-200 dark:text-zinc-950";
const BTN_SECONDARY = "cursor-pointer rounded-md border border-border-subtle bg-transparent px-3 py-1.5 text-[12px] font-medium text-text-primary transition-transform duration-100 ease-out hover:bg-bg-primary active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50";

export const RequestsTab: React.FC = () => {
  const { user } = useAuthStore();
  const { currency, fxRates } = useUiStore();
  const {
    sharedSplits,
    setSharedSplits,
    setExpenses,
  } = useExpensesStore();
  const {
    friends,
    addFriendLocal,
    friendRequests,
    setFriendRequests,
  } = useFriendsStore();

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [logOnPay, setLogOnPay] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const getHeaders = useCallback(() => getAuthHeaders(user?.idToken), [user]);

  const refreshRequests = useCallback(async () => {
    if (!user) return;
    setIsRefreshing(true);
    try {
      const res = await fetch("/api/splits", { headers: getHeaders() });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.sharedSplits)) setSharedSplits(data.sharedSplits);
        if (Array.isArray(data.friendRequests)) setFriendRequests(data.friendRequests);
      }
    } catch {} finally {
      setIsRefreshing(false);
    }
  }, [user, getHeaders, setSharedSplits, setFriendRequests]);

  useEffect(() => {
    void refreshRequests();
  }, [refreshRequests]);

  const openSplitRequests = sharedSplits.filter((s) => s.status === "open");

  const handleFriendRequestAction = async (reqItem: FriendRequest, action: "accept" | "dismiss") => {
    const key = `freq_${reqItem.id}`;
    setBusyKey(key);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/friends/requests", {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          requestId: reqItem.id,
          action,
          fromEmail: reqItem.fromEmail,
          fromName: reqItem.fromName || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to process friend request.");

      setFriendRequests(friendRequests.filter((r) => r.id !== reqItem.id));
      if (action === "accept" && data.friend) {
        addFriendLocal(data.friend);
        setStatusMessage(`Added ${data.friend.name} to your friends.`);
      }
    } catch (err: any) {
      setStatusMessage(err?.message || "Failed to process request.");
    } finally {
      setBusyKey(null);
    }
  };

  const handlePayAndLog = async (split: SharedSplit) => {
    const key = `split_${split.id}`;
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

      const displayShare = convertCurrency(split.friendShare, "₹", currency, fxRates).toFixed(2);
      setStatusMessage(
        logOnPay
          ? `Paid ${currency}${displayShare}, logged to your ledger, and updated ${split.ownerName || split.ownerEmail}'s log.`
          : `Marked ${currency}${displayShare} as paid and updated ${split.ownerName || split.ownerEmail}'s log.`
      );
    } catch (err: any) {
      setStatusMessage(err?.message || "Failed to settle split.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleQuickAddSender = async (split: SharedSplit) => {
    const key = `add_${split.id}`;
    setBusyKey(key);
    try {
      const res = await fetch("/api/friends", {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          name: split.ownerName || split.ownerEmail.split("@")[0] || "Friend",
          email: split.ownerEmail,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        addFriendLocal(data);
        setStatusMessage(`Added ${data.name} to your friends.`);
      }
    } catch {} finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Inbox className="h-4 w-4 text-text-secondary" />
          <span className="text-sm font-semibold text-text-primary">Incoming Requests</span>
        </div>
        <button
          onClick={refreshRequests}
          disabled={isRefreshing}
          className={`${BTN_SECONDARY} inline-flex items-center gap-1.5`}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {statusMessage && (
        <div className="flex items-center justify-between rounded-lg border border-border-subtle bg-bg-secondary px-4 py-2.5 text-xs text-text-primary">
          <span>{statusMessage}</span>
          <button onClick={() => setStatusMessage(null)} className="ml-3 text-text-muted hover:text-text-primary cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {/* Split Requests */}
      <div className={BENTO_CARD}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ArrowUpRight className="h-4 w-4 text-amber-500" />
            <h3 className="text-sm font-semibold text-text-primary">Split Requests</h3>
            <span className={LABEL_MONO}>({openSplitRequests.length})</span>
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

        {openSplitRequests.length === 0 ? (
          <p className="py-6 text-center text-xs text-text-muted">
            No pending split requests. When someone on Continuum splits a log with your email, it appears here automatically.
          </p>
        ) : (
          <div className="flex flex-col gap-2.5">
            {openSplitRequests.map((split) => {
              const key = `split_${split.id}`;
              const senderInFriends = friends.some(
                (f) => f.email?.toLowerCase() === split.ownerEmail.toLowerCase()
              );
              return (
                <div
                  key={split.id}
                  className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-lg border border-border-subtle bg-bg-primary/40 px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-text-primary">{split.title}</span>
                      {split.category && (
                        <span className="rounded border border-border-subtle bg-bg-secondary px-1.5 py-0.5 font-mono text-[9px] uppercase text-text-secondary">
                          {split.category}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-text-secondary">
                      From {split.ownerName || split.ownerEmail} • {split.date || "No date"} • Total {currency}{convertCurrency(split.totalAmount, "₹", currency, fxRates).toFixed(2)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-sm font-semibold text-amber-400 mr-1">
                      {currency}{convertCurrency(split.friendShare, "₹", currency, fxRates).toFixed(2)}
                    </span>
                    {!senderInFriends && (
                      <button
                        onClick={() => handleQuickAddSender(split)}
                        disabled={busyKey === `add_${split.id}`}
                        className={`${BTN_SECONDARY} inline-flex items-center gap-1`}
                        title="Add sender to your Friends list"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        Add Friend
                      </button>
                    )}
                    <button
                      onClick={() => handlePayAndLog(split)}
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
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Friend Requests */}
      <div className={BENTO_CARD}>
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-indigo-400" />
            <h3 className="text-sm font-semibold text-text-primary">Friend Requests</h3>
            <span className={LABEL_MONO}>({friendRequests.length})</span>
          </div>
        </div>

        {friendRequests.length === 0 ? (
          <p className="py-6 text-center text-xs text-text-muted">
            No pending friend requests.
          </p>
        ) : (
          <div className="flex flex-col gap-2.5">
            {friendRequests.map((reqItem) => {
              const key = `freq_${reqItem.id}`;
              return (
                <div
                  key={reqItem.id}
                  className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between rounded-lg border border-border-subtle bg-bg-primary/40 px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-text-primary">
                      {reqItem.fromName || reqItem.fromEmail}
                    </p>
                    <p className="truncate text-xs text-text-muted">{reqItem.fromEmail}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => handleFriendRequestAction(reqItem, "accept")}
                      disabled={busyKey === key}
                      className={`${BTN_PRIMARY} inline-flex items-center gap-1`}
                    >
                      {busyKey === key ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                      Add Back
                    </button>
                    <button
                      onClick={() => handleFriendRequestAction(reqItem, "dismiss")}
                      disabled={busyKey === key}
                      className={BTN_SECONDARY}
                      title="Dismiss"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
