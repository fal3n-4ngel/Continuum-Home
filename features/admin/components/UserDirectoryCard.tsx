"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Search,
  RefreshCw,
  Copy,
  Check,
  Trash2,
  Star,
  User as UserIcon,
  ShieldCheck,
  X,
} from "lucide-react";
import type { AdminDirectoryUser, AdminUserDiagnostics } from "@/app/api/(ops)/admin/users/route";

interface UserDirectoryCardProps {
  getHeaders: () => Record<string, string>;
  onStatus: (text: string, type: "success" | "error") => void;
}

export const UserDirectoryCard: React.FC<UserDirectoryCardProps> = ({ getHeaders, onStatus }) => {
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<AdminDirectoryUser[]>([]);
  const [totalAuthUsers, setTotalAuthUsers] = useState<number>(0);
  const [loading, setLoading] = useState(false);

  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [diagnostics, setDiagnostics] = useState<AdminUserDiagnostics | null>(null);
  const [diagLoading, setDiagLoading] = useState(false);
  const [clearingCache, setClearingCache] = useState(false);
  const [copiedUid, setCopiedUid] = useState(false);

  const fetchUsers = useCallback(
    async (search = query) => {
      setLoading(true);
      try {
        const qs = search.trim() ? `?q=${encodeURIComponent(search.trim())}` : "";
        const res = await fetch(`/api/admin/users${qs}`, { headers: getHeaders() });
        const data = await res.json();
        if (res.ok) {
          setUsers(data.users || []);
          setTotalAuthUsers(data.totalAuthUsers || 0);
        } else {
          onStatus(data.error || "Failed to load user directory.", "error");
        }
      } catch {
        onStatus("Network error loading user directory.", "error");
      } finally {
        setLoading(false);
      }
    },
    [query, getHeaders, onStatus]
  );

  useEffect(() => {
    void fetchUsers("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const inspectUser = async (uid: string) => {
    setSelectedUid(uid);
    setDiagLoading(true);
    setDiagnostics(null);
    try {
      const res = await fetch(`/api/admin/users?uid=${encodeURIComponent(uid)}`, {
        headers: getHeaders(),
      });
      const data = await res.json();
      if (res.ok && data.user) {
        setDiagnostics(data.user);
      } else {
        onStatus(data.error || "Failed to load user diagnostics.", "error");
      }
    } catch {
      onStatus("Network error loading diagnostics.", "error");
    } finally {
      setDiagLoading(false);
    }
  };

  const handleClearUserCache = async (uid: string) => {
    setClearingCache(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ action: "clear-cache", uid }),
      });
      const data = await res.json();
      if (res.ok) {
        onStatus(data.message || "User cache cleared.", "success");
      } else {
        onStatus(data.error || "Failed to clear user cache.", "error");
      }
    } catch {
      onStatus("Network error clearing user cache.", "error");
    } finally {
      setClearingCache(false);
    }
  };

  const handleCopyUid = (uid: string) => {
    navigator.clipboard.writeText(uid).catch(() => {});
    setCopiedUid(true);
    setTimeout(() => setCopiedUid(false), 1600);
  };

  return (
    <div className="rounded-card border border-border-subtle bg-bg-card p-5 shadow-subtle flex flex-col gap-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <h3 className="font-serif text-base font-semibold tracking-tight text-text-primary">
            User Directory &amp; Diagnostics
          </h3>
          {totalAuthUsers > 0 && (
            <span className="rounded-full bg-bg-secondary px-2 py-0.5 font-mono text-[10px] font-semibold text-text-secondary">
              {totalAuthUsers} total
            </span>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void fetchUsers(query);
          }}
          className="flex flex-wrap items-center gap-2 max-sm:w-full"
        >
          <div className="relative w-60 max-sm:flex-1">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-text-muted" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search email, name, UID..."
              className="w-full rounded-full border border-border-subtle bg-bg-primary/60 pl-8 pr-3 py-1 text-xs text-text-primary placeholder:text-text-muted outline-none transition-colors focus:border-border-hover"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="cursor-pointer rounded-full border border-border-subtle bg-bg-card px-3 py-1 text-[11px] font-medium text-text-primary hover:border-border-hover transition-colors disabled:opacity-50 inline-flex items-center gap-1"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
            <span>Search</span>
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.05fr] items-start gap-4">
        {/* Directory List */}
        <div className="rounded-xl border border-border-subtle bg-bg-primary/30 divide-y divide-border-subtle max-h-[340px] overflow-y-auto">
          {loading && users.length === 0 ? (
            <div className="py-8 text-center text-xs text-text-muted flex items-center justify-center gap-2">
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              <span>Loading directory…</span>
            </div>
          ) : users.length === 0 ? (
            <div className="py-8 text-center text-xs text-text-muted">No matching users found.</div>
          ) : (
            users.map((u) => {
              const isSelected = selectedUid === u.uid;
              return (
                <button
                  key={u.uid}
                  type="button"
                  onClick={() => inspectUser(u.uid)}
                  className={`flex w-full cursor-pointer items-center justify-between gap-2.5 px-3.5 py-2.5 text-left transition-colors ${
                    isSelected ? "bg-bg-secondary/80" : "hover:bg-bg-secondary/40"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-semibold text-text-primary">
                        {u.email || u.displayName || u.uid}
                      </span>
                      {u.isPro && (
                        <Star className="h-3 w-3 shrink-0 text-amber-600 dark:text-amber-400 fill-current" />
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 text-[10.5px] text-text-muted truncate">
                      {u.displayName && <span className="truncate">{u.displayName}</span>}
                      {u.displayName && <span>·</span>}
                      <span className="font-mono">{u.uid.slice(0, 8)}</span>
                      {u.lastSignInTime && (
                        <>
                          <span>·</span>
                          <span>
                            Active {new Date(u.lastSignInTime).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <span className="font-mono text-[10px] text-text-muted shrink-0">Inspect →</span>
                </button>
              );
            })
          )}
        </div>

        {/* Diagnostics Panel */}
        <div className="rounded-xl border border-border-subtle bg-bg-primary/30 p-4 min-h-[200px]">
          {!selectedUid ? (
            <div className="flex h-full min-h-[168px] flex-col items-center justify-center text-center text-xs text-text-muted gap-2">
              <UserIcon className="h-5 w-5 opacity-50" />
              <span>Select a user on the left to inspect account diagnostics.</span>
            </div>
          ) : diagLoading ? (
            <div className="flex h-full min-h-[168px] items-center justify-center gap-2 text-xs text-text-muted">
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              <span>Loading diagnostics…</span>
            </div>
          ) : diagnostics ? (
            <div className="flex flex-col gap-3.5">
              <div className="flex items-start justify-between gap-2 border-b border-border-subtle pb-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="truncate text-sm font-semibold text-text-primary">
                      {diagnostics.displayName || diagnostics.email}
                    </span>
                    {diagnostics.isPro && (
                      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-mono text-[9.5px] font-semibold uppercase text-amber-800 dark:text-amber-300">
                        Pro
                      </span>
                    )}
                    {diagnostics.emailVerified && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-bg-secondary px-2 py-0.5 font-mono text-[9.5px] text-text-secondary">
                        <ShieldCheck className="h-2.5 w-2.5" /> Verified
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-text-secondary">{diagnostics.email}</p>
                  <button
                    type="button"
                    onClick={() => handleCopyUid(diagnostics.uid)}
                    className="mt-1 inline-flex items-center gap-1 font-mono text-[10.5px] text-text-muted hover:text-text-primary cursor-pointer"
                  >
                    <span>{diagnostics.uid}</span>
                    {copiedUid ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedUid(null)}
                  aria-label="Close diagnostics"
                  className="cursor-pointer rounded-full border border-border-subtle bg-bg-card p-1 text-text-muted hover:text-text-primary"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Counts Grid */}
              <div className="grid grid-cols-5 gap-1.5 text-center max-sm:grid-cols-3">
                {[
                  { label: "Expenses", val: diagnostics.counts.expenses },
                  { label: "Subs", val: diagnostics.counts.subscriptions },
                  { label: "Library", val: diagnostics.counts.watchlist },
                  { label: "Assets", val: diagnostics.counts.portfolio },
                  { label: "Friends", val: diagnostics.counts.friends },
                ].map((c) => (
                  <div key={c.label} className="rounded-lg border border-border-subtle bg-bg-card px-2 py-1.5">
                    <div className="text-xs font-bold tabular-nums text-text-primary">{c.val}</div>
                    <div className="font-mono text-[9px] uppercase text-text-muted">{c.label}</div>
                  </div>
                ))}
              </div>

              {/* Metadata & Integrations */}
              <div className="grid grid-cols-2 gap-2 text-[11px] text-text-secondary">
                <div>
                  <span className="font-mono text-[9.5px] uppercase text-text-muted block">Last Active</span>
                  <span>
                    {diagnostics.lastSignInTime
                      ? new Date(diagnostics.lastSignInTime).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })
                      : "Never"}
                  </span>
                </div>
                <div>
                  <span className="font-mono text-[9.5px] uppercase text-text-muted block">Settings</span>
                  <span>
                    {diagnostics.settings.currency || "₹"} · Day {diagnostics.settings.salaryDay || 1}
                    {diagnostics.settings.aiOptOut ? " · AI Off" : ""}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(["anilist", "trakt", "letterboxd", "goodreads"] as const).map((k) => {
                    const active = diagnostics.integrations[k];
                    return (
                      <span
                        key={k}
                        className={`rounded-full border px-2 py-0.5 font-mono text-[9.5px] uppercase ${
                          active
                            ? "border-border-hover bg-bg-card font-semibold text-text-primary"
                            : "border-border-subtle/50 text-text-muted/60"
                        }`}
                      >
                        {k}
                      </span>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={clearingCache}
                  onClick={() => handleClearUserCache(diagnostics.uid)}
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-bg-card px-3 py-1 text-[11px] font-medium text-text-primary hover:border-border-hover transition-colors disabled:opacity-50"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>{clearingCache ? "Clearing…" : "Clear User Cache"}</span>
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
