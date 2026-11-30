import React, { useState, useMemo } from "react";
import { ProClaim, ProUserRecord } from "@/types";
import {
  Star,
  UserPlus,
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  Copy,
  Check,
  AlertTriangle,
  Sparkles,
  RefreshCw,
  UserMinus,
} from "lucide-react";

interface ProClaimsQueueProps {
  proClaims: ProClaim[];
  proClaimsLoading: boolean;
  proClaimsFilter: "pending" | "approved" | "denied" | "all";
  setProClaimsFilter: (f: "pending" | "approved" | "denied" | "all") => void;
  fetchProClaims: (filter?: "pending" | "approved" | "denied" | "all") => void;
  proActionLoading: string | null;
  handleProAction: (id: string, action: "approve" | "deny") => void;
  proUsers: ProUserRecord[];
  proUsersLoading: boolean;
  fetchProUsers: (forceRefresh?: boolean) => void;
  handleGrantPro: (emailOrUid: string) => Promise<{ success: boolean; error?: string }>;
  handleRevokePro: (uid: string) => Promise<void>;
}

const BTN_PRIMARY =
  "cursor-pointer rounded-button border border-text-primary bg-text-primary px-3.5 py-1.5 text-xs font-semibold text-bg-primary transition-all hover:opacity-90 disabled:opacity-50 dark:border-zinc-200 dark:bg-zinc-200 dark:text-zinc-950";
const BTN_SECONDARY =
  "cursor-pointer rounded-button border border-border-subtle bg-bg-card px-3 py-1.5 text-xs font-medium text-text-primary transition-colors hover:border-border-hover hover:bg-bg-surface-subtle disabled:opacity-50";

export const ProClaimsQueue: React.FC<ProClaimsQueueProps> = ({
  proClaims,
  proClaimsLoading,
  proClaimsFilter,
  setProClaimsFilter,
  fetchProClaims,
  proActionLoading,
  handleProAction,
  proUsers,
  proUsersLoading,
  fetchProUsers,
  handleGrantPro,
  handleRevokePro,
}) => {
  const [view, setView] = useState<"pro-users" | "claims">("pro-users");
  const [searchQuery, setSearchQuery] = useState("");
  const [showGrantModal, setShowGrantModal] = useState(false);
  const [grantInput, setGrantInput] = useState("");
  const [grantLoading, setGrantLoading] = useState(false);
  const [grantError, setGrantError] = useState<string | null>(null);
  const [copiedUid, setCopiedUid] = useState<string | null>(null);
  const [revokingUser, setRevokingUser] = useState<ProUserRecord | null>(null);
  const [revokeLoading, setRevokeLoading] = useState(false);

  const filteredProUsers = useMemo(() => {
    if (!searchQuery.trim()) return proUsers;
    const q = searchQuery.toLowerCase().trim();
    return proUsers.filter(
      (u) =>
        u.email.toLowerCase().includes(q) ||
        (u.displayName && u.displayName.toLowerCase().includes(q)) ||
        u.uid.toLowerCase().includes(q) ||
        (u.claimSource?.handle && u.claimSource.handle.toLowerCase().includes(q))
    );
  }, [proUsers, searchQuery]);

  const pendingCount = useMemo(
    () => proClaims.filter((c) => c.status === "pending").length,
    [proClaims]
  );

  const handleCopyUid = (uid: string) => {
    navigator.clipboard.writeText(uid);
    setCopiedUid(uid);
    setTimeout(() => setCopiedUid(null), 1800);
  };

  const submitGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grantInput.trim()) return;
    setGrantLoading(true);
    setGrantError(null);
    const res = await handleGrantPro(grantInput.trim());
    setGrantLoading(false);
    if (res.success) {
      setGrantInput("");
      setShowGrantModal(false);
    } else {
      setGrantError(res.error || "Failed to grant Pro access");
    }
  };

  const confirmRevoke = async () => {
    if (!revokingUser) return;
    setRevokeLoading(true);
    await handleRevokePro(revokingUser.uid);
    setRevokeLoading(false);
    setRevokingUser(null);
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Compact Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-lg border border-border-subtle bg-bg-surface-subtle/60 p-0.5">
            <button
              type="button"
              onClick={() => setView("pro-users")}
              className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-colors flex items-center gap-1.5 ${
                view === "pro-users"
                  ? "bg-bg-card text-text-primary shadow-subtle"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              <span>Active Pro</span>
              <span className="font-mono text-[10px] text-text-muted">{proUsers.length}</span>
            </button>
            <button
              type="button"
              onClick={() => setView("claims")}
              className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-colors flex items-center gap-1.5 ${
                view === "claims"
                  ? "bg-bg-card text-text-primary shadow-subtle"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              <span>Claims Queue</span>
              {pendingCount > 0 ? (
                <span className="rounded-full bg-amber-500/15 px-1.5 py-0.2 font-mono text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                  {pendingCount}
                </span>
              ) : (
                <span className="font-mono text-[10px] text-text-muted">0</span>
              )}
            </button>
          </div>

          {view === "pro-users" && (
            <div className="relative w-64 max-sm:w-full">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-text-muted" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search email, handle, UID..."
                className="w-full rounded-lg border border-border-subtle bg-bg-card pl-8 pr-3 py-1.5 text-xs text-text-primary placeholder:text-text-muted outline-none transition-colors focus:border-border-hover"
              />
            </div>
          )}

          {view === "claims" && (
            <div className="inline-flex rounded-lg border border-border-subtle bg-bg-card p-0.5">
              {(["pending", "approved", "denied", "all"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => {
                    setProClaimsFilter(f);
                    fetchProClaims(f);
                  }}
                  className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-medium capitalize transition-colors ${
                    proClaimsFilter === f
                      ? "bg-bg-surface-subtle text-text-primary"
                      : "text-text-muted hover:text-text-primary"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              fetchProUsers(true);
              fetchProClaims(proClaimsFilter);
            }}
            disabled={proUsersLoading || proClaimsLoading}
            title="Refresh"
            className={`${BTN_SECONDARY} inline-flex items-center gap-1.5`}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${proUsersLoading || proClaimsLoading ? "animate-spin" : ""}`} />
            <span className="max-sm:hidden">Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setGrantError(null);
              setGrantInput("");
              setShowGrantModal(true);
            }}
            className={`${BTN_PRIMARY} inline-flex items-center gap-1.5`}
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Grant Pro</span>
          </button>
        </div>
      </div>

      {/* View 1: Active Pro Users (Compact List Card) */}
      {view === "pro-users" && (
        <div className="rounded-card border border-border-subtle bg-bg-card shadow-subtle overflow-hidden">
          {proUsersLoading ? (
            <div className="py-10 text-center text-xs text-text-muted flex items-center justify-center gap-2">
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              <span>Loading Pro users…</span>
            </div>
          ) : filteredProUsers.length === 0 ? (
            <div className="py-10 px-4 text-center">
              <p className="text-sm font-medium text-text-primary">
                {searchQuery ? "No matching Pro users" : "No active Pro users"}
              </p>
              <p className="text-xs text-text-muted mt-1">
                {searchQuery ? "Try a different email, handle, or UID." : "Use Grant Pro above to activate an account."}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border-subtle">
              {filteredProUsers.map((proUser) => (
                <div
                  key={proUser.uid}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 hover:bg-bg-surface-subtle/50 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-8 w-8 shrink-0 rounded-full border border-accent-yellow/30 bg-accent-yellow/10 flex items-center justify-center text-amber-800 dark:text-amber-300 font-mono text-xs font-semibold">
                      {proUser.displayName?.[0]?.toUpperCase() || proUser.email?.[0]?.toUpperCase() || "P"}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[13px] font-semibold text-text-primary truncate">
                          {proUser.email}
                        </span>
                        {proUser.displayName && (
                          <span className="text-xs text-text-muted truncate">
                            {proUser.displayName}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 rounded-full border border-accent-yellow/30 bg-accent-yellow/10 px-2 py-0.2 font-mono text-[9px] font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                          <Star className="h-2.5 w-2.5 fill-current" /> Pro
                        </span>
                      </div>

                      <div className="flex items-center gap-3 mt-0.5 text-[11px] text-text-muted flex-wrap">
                        <button
                          type="button"
                          onClick={() => handleCopyUid(proUser.uid)}
                          className="inline-flex items-center gap-1 font-mono hover:text-text-primary transition-colors cursor-pointer"
                          title="Copy UID"
                        >
                          <span>{proUser.uid.slice(0, 10)}…</span>
                          {copiedUid === proUser.uid ? (
                            <Check className="h-3 w-3 text-emerald-600" />
                          ) : (
                            <Copy className="h-3 w-3 opacity-60" />
                          )}
                        </button>
                        <span>•</span>
                        <span>
                          {proUser.claimSource
                            ? `${proUser.claimSource.platform === "github" ? "GitHub" : "BMAC"} @${proUser.claimSource.handle}`
                            : "Direct Grant"}
                        </span>
                        {proUser.proSince && (
                          <>
                            <span>•</span>
                            <span>
                              Since {new Date(proUser.proSince).toLocaleDateString("en-IN", { dateStyle: "medium" })}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setRevokingUser(proUser)}
                    className="self-end sm:self-center shrink-0 cursor-pointer rounded-button border border-border-subtle bg-bg-card px-2.5 py-1 text-[11px] font-medium text-rose-700 dark:text-rose-400 hover:border-rose-500/40 hover:bg-rose-500/8 transition-colors inline-flex items-center gap-1"
                  >
                    <UserMinus className="h-3 w-3" />
                    <span>Revoke</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* View 2: Verification Queue */}
      {view === "claims" && (
        <div className="rounded-card border border-border-subtle bg-bg-card shadow-subtle overflow-hidden">
          {proClaimsLoading ? (
            <div className="py-10 text-center text-xs text-text-muted flex items-center justify-center gap-2">
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              <span>Loading claims…</span>
            </div>
          ) : proClaims.length === 0 ? (
            <div className="py-10 px-4 text-center">
              <Clock className="h-6 w-6 text-text-muted mx-auto mb-2 opacity-50" />
              <p className="text-sm font-medium text-text-primary">No {proClaimsFilter} claims</p>
              <p className="text-xs text-text-muted mt-1">Supporter verification requests will appear here.</p>
            </div>
          ) : (
            <div className="divide-y divide-border-subtle">
              {proClaims.map((claim) => (
                <div
                  key={claim.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 hover:bg-bg-surface-subtle/50 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wide border ${
                          claim.status === "pending"
                            ? "bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/25"
                            : claim.status === "approved"
                            ? "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-500/25"
                            : "bg-rose-500/10 text-rose-800 dark:text-rose-300 border-rose-500/25"
                        }`}
                      >
                        {claim.status === "approved" && <CheckCircle2 className="h-2.5 w-2.5" />}
                        {claim.status === "denied" && <XCircle className="h-2.5 w-2.5" />}
                        {claim.status === "pending" && <Clock className="h-2.5 w-2.5" />}
                        {claim.status}
                      </span>
                      <span className="text-[13px] font-semibold text-text-primary truncate">
                        {claim.email || claim.displayName || claim.uid}
                      </span>
                      <span className="font-mono text-[11px] text-text-secondary">
                        @{claim.handle} ({claim.platform === "github" ? "GitHub" : "BMAC"})
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mt-0.5 text-[11px] text-text-muted">
                      <span>{new Date(claim.submittedAt).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })}</span>
                      {claim.note && <span className="italic truncate">• &ldquo;{claim.note}&rdquo;</span>}
                    </div>
                  </div>

                  {claim.status === "pending" && (
                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        disabled={proActionLoading === claim.id}
                        onClick={() => handleProAction(claim.id, "approve")}
                        className="cursor-pointer rounded-button border border-emerald-600/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-600 hover:text-white transition-colors disabled:opacity-50"
                      >
                        {proActionLoading === claim.id ? "…" : "Approve"}
                      </button>
                      <button
                        type="button"
                        disabled={proActionLoading === claim.id}
                        onClick={() => handleProAction(claim.id, "deny")}
                        className="cursor-pointer rounded-button border border-border-subtle bg-bg-card px-2.5 py-1 text-xs font-medium text-rose-700 dark:text-rose-400 hover:border-rose-500/40 hover:bg-rose-500/8 transition-colors disabled:opacity-50"
                      >
                        Deny
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Grant Pro Modal */}
      {showGrantModal && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-text-primary/40 backdrop-blur-[4px] p-4"
          onClick={() => setShowGrantModal(false)}
        >
          <div
            className="relative w-full max-w-[420px] rounded-card border border-border-subtle bg-bg-card p-6 shadow-2xl flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 border-b border-border-subtle pb-3">
              <Sparkles className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              <h3 className="font-serif text-lg font-medium italic text-text-primary">
                Grant Pro Access
              </h3>
            </div>

            <p className="text-xs text-text-secondary leading-relaxed">
              Activate Pro tier in Firestore for a user by email or Firebase UID and invalidate their cache immediately.
            </p>

            <form onSubmit={submitGrant} className="flex flex-col gap-3">
              <input
                type="text"
                required
                value={grantInput}
                onChange={(e) => setGrantInput(e.target.value)}
                placeholder="user@gmail.com or Firebase UID"
                className="w-full rounded-lg border border-border-subtle bg-bg-primary px-3 py-2 text-xs text-text-primary outline-none transition-colors focus:border-border-hover font-mono"
              />

              {grantError && (
                <div className="rounded-lg bg-rose-500/10 border border-rose-500/25 p-2.5 text-xs text-rose-700 dark:text-rose-400 font-mono">
                  {grantError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 mt-1">
                <button type="button" onClick={() => setShowGrantModal(false)} className={BTN_SECONDARY}>
                  Cancel
                </button>
                <button type="submit" disabled={grantLoading || !grantInput.trim()} className={BTN_PRIMARY}>
                  {grantLoading ? "Activating…" : "Grant Pro"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Revoke Pro Modal */}
      {revokingUser && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-text-primary/40 backdrop-blur-[4px] p-4"
          onClick={() => setRevokingUser(null)}
        >
          <div
            className="relative w-full max-w-[400px] rounded-card border border-border-subtle bg-bg-card p-6 shadow-2xl flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="shrink-0 rounded-full p-2 bg-rose-500/10 text-rose-600 dark:text-rose-400">
                <AlertTriangle className="h-4 w-4" />
              </div>
              <div>
                <h3 className="font-serif text-lg font-medium italic text-text-primary">Revoke Pro Access</h3>
                <p className="text-xs text-text-secondary mt-1">
                  Remove Pro tier for <strong className="text-text-primary">{revokingUser.email}</strong>?
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button type="button" onClick={() => setRevokingUser(null)} className={BTN_SECONDARY}>
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmRevoke}
                disabled={revokeLoading}
                className="cursor-pointer rounded-button border border-rose-600 bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 transition-colors disabled:opacity-50"
              >
                {revokeLoading ? "Revoking…" : "Revoke Pro"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
