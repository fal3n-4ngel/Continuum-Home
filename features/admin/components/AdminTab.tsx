"use client";

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { FirebaseUser, ProClaim, ProUserRecord } from "@/types";
import { getAuthHeaders } from "@/lib/utils";
import { buildAnnouncementEmail } from "@/emails/templates/announcement";
import {
  Shield,
  Trash2,
  Bell,
  RefreshCw,
  AlertTriangle,
  TerminalSquare,
  Database,
  Radio,
  Sparkles,
  Bot,
} from "lucide-react";
import { ProClaimsQueue } from "./ProClaimsQueue";
import { CronTriggerSection } from "./CronTriggerSection";
import { ReleaseNotesModal } from "@/components/modals";

interface AdminTabProps {
  user: FirebaseUser;
}

export function AdminTab({ user }: AdminTabProps) {
  const [activeTab, setActiveTab] = useState<"pro-access" | "broadcasts" | "operations">("pro-access");

  const [stats, setStats] = useState<{
    expenses: number;
    subscriptions: number;
    watchlist: number;
    portfolioAssets: number;
    portfolioValue: number;
  } | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);

  const [cronRunning, setCronRunning] = useState<string | null>(null);
  const [flushLoading, setFlushLoading] = useState(false);
  const [pruneLoading, setPruneLoading] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [migrationLoading, setMigrationLoading] = useState(false);
  const [confirmModal, setConfirmModal] = useState<{ id: string; title: string } | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: "success" | "error" | "info" } | null>(null);

  const [proClaims, setProClaims] = useState<ProClaim[]>([]);
  const [proClaimsLoading, setProClaimsLoading] = useState(false);
  const [proClaimsFilter, setProClaimsFilter] = useState<"pending" | "approved" | "denied" | "all">("pending");
  const [proActionLoading, setProActionLoading] = useState<string | null>(null);

  const [proUsers, setProUsers] = useState<ProUserRecord[]>([]);
  const [proUsersLoading, setProUsersLoading] = useState(false);

  const [annSubject, setAnnSubject] = useState("Rebranding Notice: PHub is now Continuum");
  const [annTitle, setAnnTitle] = useState("PHub has officially rebranded to Continuum");
  const [annContent, setAnnContent] = useState(`We are excited to share that PHub has officially rebranded to Continuum.

Our new name represents a smooth, steady flow of life progression. Everything you love about the platform — tracking your expenses, library items, subscription cycles, and financial portfolio — remains completely unchanged and secure under AES-256-GCM encryption.

Key Updates:
• New domain: continuum-home.vercel.app
• Refined warm paper aesthetics and dynamic layouts
• Fully-loaded data guarantees at launch to prevent layout shifts
• Native MCP & OpenAPI AI agent integrations for automated ledger management

Thank you for being part of our journey!`);
  const [annSending, setAnnSending] = useState<"preview" | "send" | null>(null);
  const [annConfirmModal, setAnnConfirmModal] = useState(false);

  const [relVersion, setRelVersion] = useState("v1.3.0");
  const [relTitle, setRelTitle] = useState("Historical Analytics & In-App Release Notes");
  const [relContent, setRelContent] = useState(`### What's New
- **Historical Cycle Analytics**: Deep-dive historical spend evolution, 100% stacked category distribution, and adherence benchmarks.
- **Privacy First Controls**: Deterministic local financial computations with full AI opt-out capability.
- **In-App Release Notes**: Automatically stay informed with release summaries delivered once upon opening the app.`);
  const [relPublishing, setRelPublishing] = useState(false);
  const [relGenerating, setRelGenerating] = useState(false);
  const [showRelPreviewModal, setShowRelPreviewModal] = useState(false);
  const [activeReleaseNote, setActiveReleaseNote] = useState<{
    id: string;
    version: string;
    title: string;
    content?: string;
    publishedAt: number;
    active: boolean;
  } | null>(null);

  const [discordMsg, setDiscordMsg] = useState("");
  const [discordChannel, setDiscordChannel] = useState<"admin" | "alerts">("admin");
  const [discordSending, setDiscordSending] = useState(false);

  const handleDiscordSend = async () => {
    setDiscordSending(true);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/admin/discord", {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ message: discordMsg, channel: discordChannel }),
      });
      const data = await res.json();
      if (res.ok) {
        setStatusMessage({ text: "Discord alert dispatched successfully!", type: "success" });
        setDiscordMsg("");
      } else {
        setStatusMessage({ text: data.error || "Failed to dispatch Discord alert.", type: "error" });
      }
    } catch (err) {
      console.error(err);
      setStatusMessage({ text: "Network error occurred while dispatching Discord alert.", type: "error" });
    } finally {
      setDiscordSending(false);
    }
  };

  const handleQuickDiscordPing = async () => {
    setDiscordSending(true);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/admin/discord", {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          message: "Admin Health Ping: Continuum operational check dispatched from Admin Control Hub.",
          channel: discordChannel,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setStatusMessage({ text: "Discord health alert dispatched successfully!", type: "success" });
      } else {
        setStatusMessage({ text: data.error || "Failed to dispatch Discord ping.", type: "error" });
      }
    } catch (err) {
      console.error(err);
      setStatusMessage({ text: "Network error occurred while pinging Discord.", type: "error" });
    } finally {
      setDiscordSending(false);
    }
  };

  const handlePruneLegacy = async () => {
    setPruneLoading(true);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/admin/cleanup-legacy", {
        method: "POST",
        headers: getHeaders(),
      });
      const data = await res.json();
      if (res.ok) {
        setStatusMessage({
          text: data.message || `Pruned ${data.deletedCount} legacy document(s) successfully.`,
          type: "success",
        });
      } else {
        setStatusMessage({ text: data.error || "Failed to prune legacy collections.", type: "error" });
      }
    } catch (err) {
      console.error(err);
      setStatusMessage({ text: "Network error occurred.", type: "error" });
    } finally {
      setPruneLoading(false);
    }
  };

  const handleMigrateArchitecture = async () => {
    setMigrationLoading(true);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/admin/migrate-schema", {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ dryRun: false }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setStatusMessage({
          text: `Migrated ${data.summary.expensesMigrated} expenses, ${data.summary.subscriptionsMigrated} subs, ${data.summary.portfoliosMigrated} portfolios, ${data.summary.settingsMigrated} settings to path-scoped subcollections.`,
          type: "success",
        });
      } else {
        setStatusMessage({ text: data.error || "Failed to execute schema migration.", type: "error" });
      }
    } catch (err) {
      console.error(err);
      setStatusMessage({ text: "Network error occurred.", type: "error" });
    } finally {
      setMigrationLoading(false);
    }
  };

  const handleAnnouncement = async (action: "preview" | "send") => {
    if (action === "send") {
      setAnnConfirmModal(false);
    }
    setAnnSending(action);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/admin/announcement", {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          action,
          subject: annSubject,
          title: annTitle,
          content: annContent,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setStatusMessage({
          text: action === "preview"
            ? `Preview sent successfully to admin.`
            : `Announcement broadcast sent successfully! Details: Success: ${data.details?.success}, Failed: ${data.details?.failed}`,
          type: "success",
        });
        if (action === "send") {
          setAnnSubject("");
          setAnnTitle("");
          setAnnContent("");
        }
      } else {
        setStatusMessage({ text: data.error || "Failed to process announcement.", type: "error" });
      }
    } catch (err) {
      console.error(err);
      setStatusMessage({ text: "Network error occurred.", type: "error" });
    } finally {
      setAnnSending(null);
    }
  };

  const getHeaders = () => getAuthHeaders(user.idToken);

  const fetchStats = async () => {
    setStatsLoading(true);
    try {
      const headers = getHeaders();
      const [expRes, subRes, watchRes, portRes] = await Promise.all([
        fetch("/api/expenses", { headers }),
        fetch("/api/subscriptions", { headers }),
        fetch("/api/watchlist", { headers }),
        fetch("/api/portfolio", { headers }),
      ]);

      const expenses = expRes.ok ? await expRes.json() : [];
      const subscriptions = subRes.ok ? await subRes.json() : [];
      const watchlist = watchRes.ok ? await watchRes.json() : [];
      const portfolio = portRes.ok ? await portRes.json() : null;

      const portAssets = Array.isArray(portfolio)
        ? portfolio
        : (portfolio && Array.isArray(portfolio.assets) ? portfolio.assets : []);

      const portValue = portAssets.reduce((sum: number, asset: any) => sum + (Number(asset.amount) || 0), 0);

      setStats({
        expenses: Array.isArray(expenses) ? expenses.length : 0,
        subscriptions: Array.isArray(subscriptions) ? subscriptions.length : 0,
        watchlist: Array.isArray(watchlist) ? watchlist.length : (watchlist.items ? watchlist.items.length : 0),
        portfolioAssets: portAssets.length,
        portfolioValue: portValue,
      });
    } catch (err) {
      console.error("Failed to load admin stats:", err);
    } finally {
      setStatsLoading(false);
    }
  };

  const fetchProClaims = async (filter = proClaimsFilter) => {
    setProClaimsLoading(true);
    try {
      const res = await fetch(`/api/admin/pro-requests?status=${filter}`, {
        headers: getHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        setProClaims(data.claims || []);
      }
    } catch (err) {
      console.error("Failed to fetch claims:", err);
    } finally {
      setProClaimsLoading(false);
    }
  };

  const fetchProUsers = async () => {
    setProUsersLoading(true);
    try {
      const res = await fetch("/api/admin/pro-users", { headers: getHeaders() });
      if (res.ok) {
        const data = await res.json();
        setProUsers(data.proUsers || []);
      }
    } catch (err) {
      console.error("Failed to fetch pro users:", err);
    } finally {
      setProUsersLoading(false);
    }
  };

  const handleGrantPro = async (emailOrUid: string) => {
    try {
      const res = await fetch("/api/admin/pro-users", {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ action: "grant", emailOrUid }),
      });
      const data = await res.json();
      if (res.ok) {
        setStatusMessage({ text: data.message || "Pro access granted successfully.", type: "success" });
        await Promise.all([fetchProUsers(), fetchProClaims()]);
        return { success: true };
      } else {
        return { success: false, error: data.error || "Failed to grant Pro access" };
      }
    } catch (err: any) {
      return { success: false, error: err.message || "Network error occurred." };
    }
  };

  const handleRevokePro = async (uid: string) => {
    try {
      const res = await fetch("/api/admin/pro-users", {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ action: "revoke", uid }),
      });
      const data = await res.json();
      if (res.ok) {
        setStatusMessage({ text: data.message || "Pro access revoked successfully.", type: "success" });
        await Promise.all([fetchProUsers(), fetchProClaims()]);
      } else {
        setStatusMessage({ text: data.error || "Failed to revoke Pro access", type: "error" });
      }
    } catch {
      setStatusMessage({ text: "Network error occurred.", type: "error" });
    }
  };

  const fetchActiveRelease = async () => {
    try {
      const res = await fetch("/api/admin/release-notes", { headers: getHeaders() });
      if (res.ok) {
        const data = await res.json();
        if (data.releaseNote) {
          setActiveReleaseNote(data.releaseNote);
          if (data.releaseNote.version) setRelVersion(data.releaseNote.version);
          if (data.releaseNote.title) setRelTitle(data.releaseNote.title);
          if (data.releaseNote.content) setRelContent(data.releaseNote.content);
        }
      }
    } catch {}
  };

  useEffect(() => {
    fetchStats();
    fetchProClaims();
    fetchProUsers();
    fetchActiveRelease();
  }, [user.idToken]);

  const handleGenerateReleaseNotesAI = async () => {
    setRelGenerating(true);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/admin/release-notes/generate", {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ version: relVersion.trim() || undefined }),
      });
      const data = await res.json();
      if (res.ok) {
        if (data.version) setRelVersion(data.version);
        if (data.title) setRelTitle(data.title);
        if (data.content) setRelContent(data.content);
        setStatusMessage({
          text: `Generated release notes for ${data.version} (${data.source || "release"}) using AI!`,
          type: "success",
        });
      } else {
        setStatusMessage({
          text: data.error || "Failed to generate release notes with AI.",
          type: "error",
        });
      }
    } catch {
      setStatusMessage({
        text: "Network error occurred while calling AI release notes generator.",
        type: "error",
      });
    } finally {
      setRelGenerating(false);
    }
  };

  const handlePublishReleaseNotes = async () => {
    if (!relVersion.trim() || !relTitle.trim() || !relContent.trim()) return;
    setRelPublishing(true);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/admin/release-notes", {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          version: relVersion,
          title: relTitle,
          content: relContent,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setStatusMessage({
          text: `Release notes for ${relVersion} published! Users will see them once upon opening the app.`,
          type: "success",
        });
        setActiveReleaseNote(data.releaseNote || null);
      } else {
        setStatusMessage({ text: data.error || "Failed to publish release notes.", type: "error" });
      }
    } catch {
      setStatusMessage({ text: "Network error occurred while publishing release notes.", type: "error" });
    } finally {
      setRelPublishing(false);
    }
  };

  const handleDeactivateReleaseNotes = async () => {
    setStatusMessage(null);
    try {
      const res = await fetch("/api/admin/release-notes", {
        method: "DELETE",
        headers: getHeaders(),
      });
      if (res.ok) {
        setActiveReleaseNote(null);
        setStatusMessage({ text: "In-app release prompt deactivated.", type: "info" });
      }
    } catch {
      setStatusMessage({ text: "Network error occurred.", type: "error" });
    }
  };

  const handleProAction = async (id: string, action: "approve" | "deny") => {
    setProActionLoading(id);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/admin/pro-requests", {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ claimId: id, action }),
      });
      const data = await res.json();
      if (res.ok) {
        setStatusMessage({ text: `Request ${action}d successfully.`, type: "success" });
        await Promise.all([fetchProClaims(), fetchProUsers()]);
      } else {
        setStatusMessage({ text: data.error || "Failed to update request", type: "error" });
      }
    } catch (err) {
      console.error(err);
      setStatusMessage({ text: "Network error occurred.", type: "error" });
    } finally {
      setProActionLoading(null);
    }
  };

  const handleProductionCronClick = (id: string, title: string) => {
    setConfirmModal({ id, title });
  };

  const confirmAndRun = async () => {
    if (!confirmModal) return;
    const { id } = confirmModal;
    setConfirmModal(null);
    setCronRunning(id);
    setStatusMessage(null);

    try {
      const endpoint = "/api/admin/cron";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ triggerType: id, task: id }),
      });
      const data = await res.json();
      if (res.ok) {
        setStatusMessage({ text: `Production task fired successfully. Output: ${data.message || data.response?.message || "OK"}`, type: "success" });
      } else {
        setStatusMessage({ text: data.error || "Failed to fire production task.", type: "error" });
      }
    } catch (err) {
      console.error(err);
      setStatusMessage({ text: "Task trigger failed due to network error.", type: "error" });
    } finally {
      setCronRunning(null);
    }
  };

  const sendPreviewEmail = async (task: string) => {
    setPreviewLoading(true);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/admin/preview-email", {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ type: task }),
      });
      const data = await res.json();
      if (res.ok) {
        setStatusMessage({ text: `Test preview email dispatched to ${user.email}`, type: "success" });
      } else {
        setStatusMessage({ text: data.error || "Failed to dispatch preview email.", type: "error" });
      }
    } catch (err) {
      console.error(err);
      setStatusMessage({ text: "Failed to connect to Resend API.", type: "error" });
    } finally {
      setPreviewLoading(false);
    }
  };

  const viewEmailPreview = async (task: string): Promise<{ subject: string; html: string } | null> => {
    try {
      const res = await fetch(`/api/admin/preview-email?type=${encodeURIComponent(task)}`, {
        headers: getHeaders(),
      });
      const data = await res.json();
      if (res.ok && data.html) {
        return { subject: data.subject, html: data.html };
      }
      setStatusMessage({ text: data.error || "Failed to load email preview.", type: "error" });
      return null;
    } catch (err) {
      console.error(err);
      setStatusMessage({ text: "Failed to load email preview.", type: "error" });
      return null;
    }
  };

  const flushCache = async () => {
    setFlushLoading(true);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/admin/cache-flush", {
        method: "POST",
        headers: getHeaders(),
      });
      const data = await res.json();
      if (res.ok) {
        setStatusMessage({ text: data.message || "Redis cache flushed successfully.", type: "success" });
      } else {
        setStatusMessage({ text: data.error || "Cache flush failed.", type: "error" });
      }
    } catch (err) {
      console.error(err);
      setStatusMessage({ text: "Failed to communicate with database.", type: "error" });
    } finally {
      setFlushLoading(false);
    }
  };

  const runEncryptionMigration = async () => {
    if (!window.confirm("WARNING: This will re-encrypt all user records in the Firestore database. Proceed?")) return;
    setMigrationLoading(true);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/admin/migrate-encryption", {
        method: "POST",
        headers: getHeaders(),
      });
      const data = await res.json();
      if (res.ok) {
        setStatusMessage({ text: `Migration complete. Success: ${data.successCount}, Skipped: ${data.skippedCount}, Failed: ${data.failedCount}`, type: "success" });
      } else {
        setStatusMessage({ text: data.error || "Migration failed.", type: "error" });
      }
    } catch (err) {
      console.error(err);
      setStatusMessage({ text: "Database migration error.", type: "error" });
    } finally {
      setMigrationLoading(false);
    }
  };

  const emailHtmlPreview = buildAnnouncementEmail({
    subject: annSubject || "Announcement",
    title: annTitle || "Announcement Title",
    content: annContent || "Write something...",
    appUrl: typeof window !== "undefined" ? window.location.origin : "https://continuum-home.vercel.app",
  }).html;

  const CARD = "rounded-card border border-border-subtle bg-bg-card p-5 shadow-subtle";
  const INPUT_CLASS = "w-full rounded-lg border border-border-subtle bg-bg-primary px-3 py-2 text-xs text-text-primary outline-none transition-colors focus:border-border-hover";
  const BTN_PRIMARY = "cursor-pointer rounded-button border border-text-primary bg-text-primary px-4 py-2 text-xs font-semibold text-bg-primary transition-opacity hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed dark:border-zinc-200 dark:bg-zinc-200 dark:text-zinc-950";
  const BTN_SECONDARY = "cursor-pointer rounded-button border border-border-subtle bg-bg-card px-3.5 py-2 text-xs font-medium text-text-primary transition-colors hover:border-border-hover hover:bg-bg-surface-subtle disabled:opacity-50 disabled:cursor-not-allowed";

  const pendingCount = proClaims.filter((c) => c.status === "pending").length;

  return (
    <div className="flex flex-col gap-5 w-full max-md:pb-8">
      {/* Header & Tabs */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-border-subtle bg-bg-card text-text-primary shadow-subtle">
              <Shield className="h-4 w-4" />
            </div>
            <div>
              <h1 className="font-serif text-[22px] italic font-medium tracking-tight text-text-primary leading-tight">
                Admin Console
              </h1>
              <p className="text-[11px] text-text-muted">
                Pro access, broadcasts, and system operations
              </p>
            </div>
          </div>

          <span className="font-mono text-[11px] text-text-muted hidden sm:inline">
            {user.email}
          </span>
        </div>

        <div className="flex items-center gap-1 border-b border-border-subtle overflow-x-auto no-scrollbar">
          {[
            { id: "pro-access", label: "Pro Access" },
            { id: "broadcasts", label: "Broadcasts" },
            { id: "operations", label: "Operations" },
          ].map(({ id: tab, label }) => (
            <button
              key={tab}
              type="button"
              onClick={() => {
                setActiveTab(tab as any);
                setStatusMessage(null);
              }}
              className={`cursor-pointer relative px-3.5 pb-2.5 pt-1 text-xs font-semibold tracking-wide transition-colors whitespace-nowrap flex items-center gap-1.5 shrink-0 ${
                activeTab === tab
                  ? "text-text-primary"
                  : "text-text-muted hover:text-text-primary"
              }`}
            >
              <span>{label}</span>
              {tab === "pro-access" && (
                <span className="inline-flex items-center gap-1">
                  {pendingCount > 0 && (
                    <span className="rounded-full bg-amber-500/15 px-1.5 py-0.2 font-mono text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                      {pendingCount}
                    </span>
                  )}
                  <span className="rounded-full bg-bg-surface-subtle px-1.5 py-0.2 font-mono text-[10px] text-text-secondary">
                    {proUsers.length}
                  </span>
                </span>
              )}
              {activeTab === tab && (
                <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-accent-terracotta rounded-full" />
              )}
            </button>
          ))}
        </div>
      </div>

      {statusMessage && (
        <div
          className={`flex items-center justify-between rounded-lg border px-4 py-2.5 text-xs ${
            statusMessage.type === "success"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
              : "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400"
          }`}
        >
          <span>{statusMessage.text}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="ml-3 text-text-muted hover:text-text-primary cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {activeTab === "pro-access" && (
        <div className="animate-[fadeIn_0.2s_ease-out_both]">
          <ProClaimsQueue
            proClaims={proClaims}
            proClaimsLoading={proClaimsLoading}
            proClaimsFilter={proClaimsFilter}
            setProClaimsFilter={setProClaimsFilter}
            fetchProClaims={fetchProClaims}
            proActionLoading={proActionLoading}
            handleProAction={handleProAction}
            proUsers={proUsers}
            proUsersLoading={proUsersLoading}
            fetchProUsers={fetchProUsers}
            handleGrantPro={handleGrantPro}
            handleRevokePro={handleRevokePro}
          />
        </div>
      )}

      {activeTab === "broadcasts" && (
        <div className="flex flex-col gap-5 animate-[fadeIn_0.2s_ease-out_both]">
          {/* System Announcement Dispatcher */}
          <div className={CARD}>
            <h3 className="font-serif text-base font-medium italic text-text-primary flex items-center gap-2 border-b border-border-subtle pb-3 mb-4">
              <Bell className="h-4 w-4 text-accent-terracotta" /> System Announcement Email
            </h3>

            <div className="grid grid-cols-[1.2fr_1fr] gap-5 max-lg:grid-cols-1">
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                  <label className="font-mono text-[10px] font-semibold text-text-secondary uppercase tracking-wider">Subject Line</label>
                  <input
                    type="text"
                    value={annSubject}
                    onChange={(e) => setAnnSubject(e.target.value)}
                    placeholder="e.g. New updates and features on Continuum!"
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-mono text-[10px] font-semibold text-text-secondary uppercase tracking-wider">Header Title</label>
                  <input
                    type="text"
                    value={annTitle}
                    onChange={(e) => setAnnTitle(e.target.value)}
                    placeholder="e.g. Introducing Splits & Friends"
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-mono text-[10px] font-semibold text-text-secondary uppercase tracking-wider">Body (Markdown supported)</label>
                  <textarea
                    value={annContent}
                    onChange={(e) => setAnnContent(e.target.value)}
                    placeholder="Type your announcement here..."
                    rows={8}
                    className={`${INPUT_CLASS} leading-relaxed resize-y`}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 justify-end pt-1">
                  <button
                    type="button"
                    disabled={annSending !== null || !annSubject.trim() || !annTitle.trim() || !annContent.trim()}
                    onClick={() => handleAnnouncement("preview")}
                    className={BTN_SECONDARY}
                  >
                    {annSending === "preview" ? "Sending Test…" : "Send Test to Admin"}
                  </button>
                  <button
                    type="button"
                    disabled={annSending !== null || !annSubject.trim() || !annTitle.trim() || !annContent.trim()}
                    onClick={() => setAnnConfirmModal(true)}
                    className={BTN_PRIMARY}
                  >
                    {annSending === "send" ? "Broadcasting…" : "Broadcast to All Users"}
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-2 rounded-lg border border-border-subtle bg-bg-surface-subtle/50 p-3.5">
                <div className="flex items-center justify-between border-b border-border-subtle pb-2">
                  <span className="font-mono text-[10px] font-semibold text-text-secondary uppercase tracking-wider">Live Email Preview</span>
                  <span className="text-[11px] text-text-muted truncate max-w-[180px]">{annSubject || "No subject"}</span>
                </div>
                <div className="flex-1 rounded-lg border border-border-subtle bg-bg-card overflow-hidden h-[300px]">
                  <iframe
                    title="Announcement Email Preview"
                    srcDoc={emailHtmlPreview}
                    className="w-full h-full border-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* In-App Release Notes */}
          <div className={CARD}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3 mb-4">
              <h3 className="font-serif text-base font-medium italic text-text-primary flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-emerald-700 dark:text-emerald-400" /> In-App Release Notes
              </h3>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={relGenerating}
                  onClick={handleGenerateReleaseNotesAI}
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-button border border-emerald-600/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-500/15 transition-colors disabled:opacity-50"
                >
                  <Bot className={`h-3.5 w-3.5 ${relGenerating ? "animate-spin" : ""}`} />
                  <span>{relGenerating ? "Generating…" : "Generate with AI"}</span>
                </button>
                {activeReleaseNote?.active && (
                  <div className="flex items-center gap-2 border-l border-border-subtle pl-2.5">
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
                      Live: {activeReleaseNote.version}
                    </span>
                    <button
                      type="button"
                      onClick={handleDeactivateReleaseNotes}
                      className="font-mono text-[10px] text-text-muted hover:text-rose-600 underline cursor-pointer"
                    >
                      Deactivate
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-[1.2fr_1fr] gap-5 max-lg:grid-cols-1">
              <div className="flex flex-col gap-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1">
                    <label className="font-mono text-[10px] font-semibold text-text-secondary uppercase tracking-wider">Version</label>
                    <input
                      type="text"
                      value={relVersion}
                      onChange={(e) => setRelVersion(e.target.value)}
                      placeholder="e.g. v1.4.0"
                      className={`${INPUT_CLASS} font-mono`}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="font-mono text-[10px] font-semibold text-text-secondary uppercase tracking-wider">Headline</label>
                    <input
                      type="text"
                      value={relTitle}
                      onChange={(e) => setRelTitle(e.target.value)}
                      placeholder="e.g. Splits & Friends Sync"
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-mono text-[10px] font-semibold text-text-secondary uppercase tracking-wider">Notes (Markdown / Bullets)</label>
                  <textarea
                    value={relContent}
                    onChange={(e) => setRelContent(e.target.value)}
                    placeholder="What's new in this release..."
                    rows={6}
                    className={`${INPUT_CLASS} leading-relaxed resize-y`}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 justify-end pt-1">
                  <button
                    type="button"
                    disabled={!relVersion.trim() || !relTitle.trim() || !relContent.trim()}
                    onClick={() => setShowRelPreviewModal(true)}
                    className={BTN_SECONDARY}
                  >
                    Preview Modal
                  </button>
                  <button
                    type="button"
                    disabled={relPublishing || !relVersion.trim() || !relTitle.trim() || !relContent.trim()}
                    onClick={handlePublishReleaseNotes}
                    className={BTN_PRIMARY}
                  >
                    {relPublishing ? "Publishing…" : "Publish Release Notes"}
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-2.5 rounded-lg border border-border-subtle bg-bg-surface-subtle/50 p-3.5">
                <span className="font-mono text-[10px] font-semibold text-text-secondary uppercase tracking-wider border-b border-border-subtle pb-2">
                  Modal Quick View
                </span>
                <div className="rounded-lg border border-border-subtle bg-bg-card p-4 space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[9px] font-semibold text-text-muted uppercase">What&apos;s New</span>
                    <span className="rounded border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.2 font-mono text-[9px] font-semibold text-emerald-800 dark:text-emerald-300">
                      {relVersion || "v0.0.0"}
                    </span>
                  </div>
                  <h4 className="font-serif text-sm font-semibold text-text-primary">
                    {relTitle || "Release Title"}
                  </h4>
                  <p className="text-[11px] text-text-secondary line-clamp-4 leading-relaxed whitespace-pre-wrap">
                    {relContent || "No release notes specified."}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Discord Dispatcher */}
          <div className={CARD}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3 mb-4">
              <h3 className="font-serif text-base font-medium italic text-text-primary flex items-center gap-2">
                <TerminalSquare className="h-4 w-4 text-text-secondary" /> Discord Bot Dispatcher
              </h3>
              <div className="inline-flex rounded-lg border border-border-subtle p-0.5 bg-bg-surface-subtle/60">
                {(["admin", "alerts"] as const).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setDiscordChannel(ch)}
                    className={`cursor-pointer rounded-md px-2.5 py-1 font-mono text-[10px] font-semibold uppercase transition-colors ${
                      discordChannel === ch
                        ? "bg-bg-card text-text-primary shadow-subtle"
                        : "text-text-muted hover:text-text-primary"
                    }`}
                  >
                    #{ch}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <textarea
                value={discordMsg}
                onChange={(e) => setDiscordMsg(e.target.value)}
                placeholder="Type a message to push to Discord (Markdown supported)..."
                rows={3}
                className={`${INPUT_CLASS} font-mono leading-relaxed resize-y`}
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={discordSending}
                  onClick={handleQuickDiscordPing}
                  className={BTN_SECONDARY}
                >
                  Quick Ping
                </button>
                <button
                  type="button"
                  disabled={discordSending || !discordMsg.trim()}
                  onClick={handleDiscordSend}
                  className={BTN_PRIMARY}
                >
                  {discordSending ? "Sending…" : `Send to #${discordChannel}`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === "operations" && (
        <div className="flex flex-col gap-5 animate-[fadeIn_0.2s_ease-out_both]">
          {/* Compact Maintenance Actions */}
          <div className={CARD}>
            <div className="flex items-center justify-between border-b border-border-subtle pb-3 mb-4">
              <h3 className="font-serif text-base font-medium italic text-text-primary flex items-center gap-2">
                <RefreshCw className="h-4 w-4 text-text-secondary" /> Maintenance &amp; Cache
              </h3>
              <span className="font-mono text-[10px] uppercase tracking-wider text-text-muted">System Actions</span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={flushLoading}
                onClick={flushCache}
                className={`${BTN_SECONDARY} inline-flex items-center gap-1.5`}
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{flushLoading ? "Flushing…" : "Flush Redis Cache"}</span>
              </button>

              <button
                type="button"
                disabled={discordSending}
                onClick={handleQuickDiscordPing}
                className={`${BTN_SECONDARY} inline-flex items-center gap-1.5`}
              >
                <Radio className="h-3.5 w-3.5" />
                <span>{discordSending ? "Pinging…" : "Test Discord Ping"}</span>
              </button>

              <button
                type="button"
                disabled={migrationLoading}
                onClick={runEncryptionMigration}
                className={`${BTN_SECONDARY} inline-flex items-center gap-1.5`}
              >
                <Shield className="h-3.5 w-3.5" />
                <span>{migrationLoading ? "Encrypting…" : "Encrypt All Users' Data"}</span>
              </button>

              <button
                type="button"
                disabled={migrationLoading}
                onClick={handleMigrateArchitecture}
                className={`${BTN_SECONDARY} inline-flex items-center gap-1.5`}
              >
                <Database className="h-3.5 w-3.5" />
                <span>{migrationLoading ? "Migrating…" : "Migrate Schema"}</span>
              </button>

              <button
                type="button"
                disabled={pruneLoading}
                onClick={handlePruneLegacy}
                className="cursor-pointer inline-flex items-center gap-1.5 rounded-button border border-rose-500/30 bg-rose-500/8 px-3.5 py-2 text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-600 hover:text-white transition-colors disabled:opacity-50"
              >
                <Database className="h-3.5 w-3.5" />
                <span>{pruneLoading ? "Pruning…" : "Prune Legacy Collections"}</span>
              </button>
            </div>
          </div>

          <CronTriggerSection
            previewLoading={previewLoading}
            cronRunning={cronRunning}
            sendPreviewEmail={sendPreviewEmail}
            handleProductionCronClick={handleProductionCronClick}
            viewEmailPreview={viewEmailPreview}
          />
        </div>
      )}

      {confirmModal && typeof document !== "undefined" && createPortal(
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-text-primary/40 backdrop-blur-[4px] p-4"
          onClick={() => setConfirmModal(null)}
        >
          <div
            className="relative w-[400px] max-w-[90vw] rounded-card border border-border-subtle bg-bg-card p-6 shadow-2xl flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="shrink-0 rounded-full bg-rose-500/10 p-2 text-rose-600 dark:text-rose-400">
                <AlertTriangle className="h-4 w-4" />
              </div>
              <div>
                <h2 className="font-serif text-lg font-medium italic text-text-primary">Run Production Cron</h2>
                <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                  This will run <strong className="text-text-primary">{confirmModal.title}</strong> for all registered users and dispatch real emails.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 mt-1">
              <button type="button" onClick={() => setConfirmModal(null)} className={BTN_SECONDARY}>
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmAndRun}
                className="cursor-pointer rounded-button border border-rose-600 bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 transition-colors"
              >
                Run Cron
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {annConfirmModal && typeof document !== "undefined" && createPortal(
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-text-primary/40 backdrop-blur-[4px] p-4"
          onClick={() => setAnnConfirmModal(false)}
        >
          <div
            className="relative w-[400px] max-w-[90vw] rounded-card border border-border-subtle bg-bg-card p-6 shadow-2xl flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="shrink-0 rounded-full bg-rose-500/10 p-2 text-rose-600 dark:text-rose-400">
                <AlertTriangle className="h-4 w-4" />
              </div>
              <div>
                <h2 className="font-serif text-lg font-medium italic text-text-primary">Broadcast Announcement</h2>
                <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                  This will send an email to every registered user on Continuum Home.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 mt-1">
              <button type="button" onClick={() => setAnnConfirmModal(false)} className={BTN_SECONDARY}>
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleAnnouncement("send")}
                className="cursor-pointer rounded-button border border-rose-600 bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 transition-colors"
              >
                Send Broadcast
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      <ReleaseNotesModal
        isOpen={showRelPreviewModal}
        onClose={() => setShowRelPreviewModal(false)}
        releaseNote={{
          version: relVersion,
          title: relTitle,
          content: relContent,
        }}
        isPreview={true}
      />
    </div>
  );
}
