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
  Radio,
  Bot,
} from "lucide-react";
import { ProClaimsQueue } from "./ProClaimsQueue";
import { CronTriggerSection } from "./CronTriggerSection";
import { UserDirectoryCard } from "./UserDirectoryCard";
import { ReleaseNotesModal } from "@/components/modals";

interface AdminTabProps {
  user: FirebaseUser;
}

export function AdminTab({ user }: AdminTabProps) {
  const [activeTab, setActiveTab] = useState<"comms-ops" | "claims-pro">("comms-ops");
  const [commsMode, setCommsMode] = useState<"release" | "announcement" | "discord">("release");

  const [cronRunning, setCronRunning] = useState<string | null>(null);
  const [flushLoading, setFlushLoading] = useState(false);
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

  const fetchProUsers = async (forceRefresh = false) => {
    setProUsersLoading(true);
    try {
      const url = forceRefresh ? "/api/admin/pro-users?refresh=true" : "/api/admin/pro-users";
      const res = await fetch(url, { headers: getHeaders() });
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
    void fetchProClaims();
    void fetchProUsers();
    void fetchActiveRelease();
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

  const CARD = "rounded-card border border-border-subtle bg-bg-card p-4 sm:p-5 shadow-subtle";
  const INPUT_CLASS = "w-full rounded-lg border border-border-subtle bg-bg-primary/60 px-3 py-2 text-base md:text-xs text-text-primary outline-none transition-colors focus:border-border-hover";
  const BTN_PRIMARY = "cursor-pointer rounded-full border border-text-primary bg-text-primary px-4 py-2 text-xs font-semibold text-bg-primary transition-opacity hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98]";
  const BTN_SECONDARY = "cursor-pointer rounded-full border border-border-subtle bg-bg-card px-3.5 py-2 text-xs font-medium text-text-primary transition-colors hover:border-border-hover hover:bg-bg-secondary/60 disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98]";

  const pendingCount = proClaims.filter((c) => c.status === "pending").length;
  const [showEmailPreviewModal, setShowEmailPreviewModal] = useState(false);

  return (
    <div className="flex flex-col gap-4 w-full max-md:pb-8">
      {/* Executive Header + KPI Strip + 2 Clean Top-Level Tabs */}
      <div className="flex flex-col gap-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-border-subtle bg-bg-card text-text-primary shadow-2xs">
              <Shield className="h-4 w-4" />
            </div>
            <div>
              <h1 className="font-serif text-xl sm:text-2xl font-semibold tracking-tight text-text-primary leading-tight">
                Admin Console
              </h1>
              <p className="text-[11px] text-text-secondary">
                Comms, operations, claims, and Pro access
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-full border border-border-subtle bg-bg-card px-3.5 py-1.5 text-[11px] shadow-2xs">
            <span className="text-text-muted">Pro <strong className="font-mono text-text-primary">{proUsers.length}</strong></span>
            <span className="h-3 w-px bg-border-subtle" />
            <span className="text-text-muted">Pending <strong className="font-mono text-text-primary">{pendingCount}</strong></span>
            <span className="h-3 w-px bg-border-subtle" />
            <span className="text-text-muted">Release <strong className="font-mono text-text-primary">{activeReleaseNote?.active ? activeReleaseNote.version : "None"}</strong></span>
          </div>
        </div>

        <div className="flex w-fit max-w-full items-center gap-1 rounded-full border border-border-subtle bg-bg-secondary/75 p-1 max-md:w-full">
          {[
            { id: "comms-ops", label: "Comms & Ops", badge: null },
            { id: "claims-pro", label: "Claims & Pro", badge: pendingCount > 0 ? pendingCount : null },
          ].map(({ id: tab, label, badge }) => {
            const isActive = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setActiveTab(tab as any);
                  setStatusMessage(null);
                }}
                className={`cursor-pointer rounded-full px-4 py-1.5 text-xs font-semibold transition-all whitespace-nowrap flex items-center justify-center gap-1.5 max-md:flex-1 ${
                  isActive
                    ? "bg-bg-card text-text-primary shadow-2xs"
                    : "text-text-secondary hover:text-text-primary"
                }`}
              >
                <span>{label}</span>
                {badge !== null && (
                  <span className="rounded-full bg-amber-500/15 px-1.5 py-0.2 font-mono text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {statusMessage && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs ${
            statusMessage.type === "success"
              ? "border-border-subtle bg-bg-card text-text-primary shadow-2xs"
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

      {/* Tab 1 (Main): Comms & Ops */}
      {activeTab === "comms-ops" && (
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_1fr] items-start gap-4 animate-[fadeIn_0.2s_ease-out_both]">
          {/* Left Column: Unified Communications Composer */}
          <div className={CARD}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3.5 mb-4">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-text-secondary" />
                <h3 className="font-serif text-base font-semibold tracking-tight text-text-primary">
                  Communications
                </h3>
              </div>

              <div className="inline-flex rounded-full border border-border-subtle bg-bg-secondary/75 p-0.5">
                {[
                  { id: "release", label: "Release Notes" },
                  { id: "announcement", label: "Email Broadcast" },
                  { id: "discord", label: "Discord" },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setCommsMode(m.id as any)}
                    className={`cursor-pointer rounded-full px-3 py-1 text-[11px] font-semibold transition-all ${
                      commsMode === m.id
                        ? "bg-bg-card text-text-primary shadow-2xs"
                        : "text-text-muted hover:text-text-primary"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {commsMode === "release" && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={relGenerating}
                    onClick={handleGenerateReleaseNotesAI}
                    className="cursor-pointer inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-bg-secondary px-3 py-1 text-[11px] font-semibold text-text-primary hover:border-border-hover transition-colors disabled:opacity-50"
                  >
                    <Bot className={`h-3.5 w-3.5 ${relGenerating ? "animate-spin" : ""}`} />
                    <span>{relGenerating ? "Generating…" : "Draft with AI"}</span>
                  </button>

                  {activeReleaseNote?.active && (
                    <div className="flex items-center gap-2">
                      <span className="rounded-full border border-border-subtle bg-bg-secondary px-2.5 py-0.5 font-mono text-[10px] font-semibold text-text-primary">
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

                <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] gap-2.5">
                  <div className="flex flex-col gap-1">
                    <label htmlFor="admin-rel-version" className="font-mono text-[10px] font-semibold text-text-secondary uppercase tracking-wider">Version</label>
                    <input
                      id="admin-rel-version"
                      type="text"
                      value={relVersion}
                      onChange={(e) => setRelVersion(e.target.value)}
                      placeholder="v1.4.1"
                      className={`${INPUT_CLASS} font-mono`}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="admin-rel-headline" className="font-mono text-[10px] font-semibold text-text-secondary uppercase tracking-wider">Headline</label>
                    <input
                      id="admin-rel-headline"
                      type="text"
                      value={relTitle}
                      onChange={(e) => setRelTitle(e.target.value)}
                      placeholder="Release headline..."
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="admin-rel-notes" className="font-mono text-[10px] font-semibold text-text-secondary uppercase tracking-wider">Notes (Markdown)</label>
                  <textarea
                    id="admin-rel-notes"
                    value={relContent}
                    onChange={(e) => setRelContent(e.target.value)}
                    placeholder="What's new in this release..."
                    rows={10}
                    className={`${INPUT_CLASS} leading-relaxed resize-y`}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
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
                    {relPublishing ? "Publishing…" : "Publish Release"}
                  </button>
                </div>
              </div>
            )}

            {commsMode === "announcement" && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="admin-ann-subject" className="font-mono text-[10px] font-semibold text-text-secondary uppercase tracking-wider">Subject Line</label>
                  <input
                    id="admin-ann-subject"
                    type="text"
                    value={annSubject}
                    onChange={(e) => setAnnSubject(e.target.value)}
                    placeholder="Email subject..."
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="admin-ann-title" className="font-mono text-[10px] font-semibold text-text-secondary uppercase tracking-wider">Header Title</label>
                  <input
                    id="admin-ann-title"
                    type="text"
                    value={annTitle}
                    onChange={(e) => setAnnTitle(e.target.value)}
                    placeholder="Email headline..."
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="admin-ann-body" className="font-mono text-[10px] font-semibold text-text-secondary uppercase tracking-wider">Body (Markdown)</label>
                  <textarea
                    id="admin-ann-body"
                    value={annContent}
                    onChange={(e) => setAnnContent(e.target.value)}
                    placeholder="Type your announcement here..."
                    rows={10}
                    className={`${INPUT_CLASS} leading-relaxed resize-y`}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowEmailPreviewModal(true)}
                    className={BTN_SECONDARY}
                  >
                    Preview Email
                  </button>
                  <button
                    type="button"
                    disabled={annSending !== null || !annSubject.trim() || !annTitle.trim() || !annContent.trim()}
                    onClick={() => handleAnnouncement("preview")}
                    className={BTN_SECONDARY}
                  >
                    {annSending === "preview" ? "Sending…" : "Send Test"}
                  </button>
                  <button
                    type="button"
                    disabled={annSending !== null || !annSubject.trim() || !annTitle.trim() || !annContent.trim()}
                    onClick={() => setAnnConfirmModal(true)}
                    className={BTN_PRIMARY}
                  >
                    {annSending === "send" ? "Broadcasting…" : "Broadcast All"}
                  </button>
                </div>
              </div>
            )}

            {commsMode === "discord" && (
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-semibold text-text-secondary uppercase tracking-wider">Target Channel</span>
                  <div className="inline-flex rounded-full border border-border-subtle p-0.5 bg-bg-secondary/75">
                    {(["admin", "alerts"] as const).map((ch) => (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => setDiscordChannel(ch)}
                        className={`cursor-pointer rounded-full px-3 py-1 font-mono text-[10px] font-semibold uppercase transition-colors ${
                          discordChannel === ch
                            ? "bg-bg-card text-text-primary shadow-2xs"
                            : "text-text-muted hover:text-text-primary"
                        }`}
                      >
                        #{ch}
                      </button>
                    ))}
                  </div>
                </div>

                <textarea
                  value={discordMsg}
                  onChange={(e) => setDiscordMsg(e.target.value)}
                  placeholder="Type a message to push to Discord (Markdown supported)..."
                  rows={6}
                  className={`${INPUT_CLASS} font-mono leading-relaxed resize-y`}
                />

                <div className="flex justify-end gap-2 pt-1">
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
            )}
          </div>

          {/* Right Column: Maintenance + Automated Crons */}
          <div className="flex flex-col gap-5">
            <div className={CARD}>
              <div className="flex items-center justify-between border-b border-border-subtle pb-3 mb-3.5">
                <h3 className="font-serif text-base font-semibold tracking-tight text-text-primary flex items-center gap-2">
                  <RefreshCw className="h-4 w-4 text-text-secondary" /> System Actions
                </h3>
                <span className="font-mono text-[10px] uppercase tracking-wider text-text-muted">Maintenance</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={flushLoading}
                  onClick={flushCache}
                  className={`${BTN_SECONDARY} inline-flex items-center gap-1.5`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{flushLoading ? "Flushing…" : "Flush Cache"}</span>
                </button>

                <button
                  type="button"
                  disabled={discordSending}
                  onClick={handleQuickDiscordPing}
                  className={`${BTN_SECONDARY} inline-flex items-center gap-1.5`}
                >
                  <Radio className="h-3.5 w-3.5" />
                  <span>{discordSending ? "Pinging…" : "Discord Ping"}</span>
                </button>

                <button
                  type="button"
                  disabled={migrationLoading}
                  onClick={runEncryptionMigration}
                  className={`${BTN_SECONDARY} inline-flex items-center gap-1.5`}
                >
                  <Shield className="h-3.5 w-3.5" />
                  <span>{migrationLoading ? "Encrypting…" : "Re-Encrypt Data"}</span>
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
        </div>
      )}

      {/* Tab 2: Claims Queue First, Compact Pro Grid & User Directory Below */}
      {activeTab === "claims-pro" && (
        <div className="flex flex-col gap-4 animate-[fadeIn_0.2s_ease-out_both]">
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
          <UserDirectoryCard
            getHeaders={getHeaders}
            onStatus={(text, type) => setStatusMessage({ text, type })}
          />
        </div>
      )}

      {showEmailPreviewModal && typeof document !== "undefined" && createPortal(
        <div
          role="presentation"
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
          onClick={() => setShowEmailPreviewModal(false)}
        >
          <div
            role="presentation"
            className="flex h-[82vh] w-full max-w-3xl flex-col overflow-hidden rounded-[20px] border border-border-subtle bg-bg-card shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-border-subtle px-5 py-3.5">
              <div className="min-w-0">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-text-muted">Announcement Preview</span>
                <p className="truncate text-xs font-semibold text-text-primary">{annSubject || "Announcement"}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowEmailPreviewModal(false)}
                className="cursor-pointer rounded-full border border-border-subtle bg-bg-secondary px-3 py-1 text-xs font-medium text-text-secondary hover:text-text-primary"
              >
                Close
              </button>
            </div>
            <iframe
              title="Announcement Email Preview"
              srcDoc={emailHtmlPreview}
              className="h-full w-full flex-1 border-none bg-white"
            />
          </div>
        </div>,
        document.body
      )}

      {confirmModal && typeof document !== "undefined" && createPortal(
        <div
          role="presentation"
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-text-primary/40 backdrop-blur-[4px] p-4"
          onClick={() => setConfirmModal(null)}
        >
          <div
            role="presentation"
            className="relative w-[400px] max-w-[90vw] rounded-[20px] border border-border-subtle bg-bg-card p-6 shadow-2xl flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="shrink-0 rounded-full bg-rose-500/10 p-2 text-rose-600 dark:text-rose-400">
                <AlertTriangle className="h-4 w-4" />
              </div>
              <div>
                <h2 className="font-serif text-lg font-semibold text-text-primary">Run Production Cron</h2>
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
          role="presentation"
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-text-primary/40 backdrop-blur-[4px] p-4"
          onClick={() => setAnnConfirmModal(false)}
        >
          <div
            role="presentation"
            className="relative w-[400px] max-w-[90vw] rounded-[20px] border border-border-subtle bg-bg-card p-6 shadow-2xl flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="shrink-0 rounded-full bg-rose-500/10 p-2 text-rose-600 dark:text-rose-400">
                <AlertTriangle className="h-4 w-4" />
              </div>
              <div>
                <h2 className="font-serif text-lg font-semibold text-text-primary">Broadcast Announcement</h2>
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
