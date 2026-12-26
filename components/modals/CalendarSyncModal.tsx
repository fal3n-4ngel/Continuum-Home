"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Calendar, Copy, Check, RefreshCw, ExternalLink, X } from "lucide-react";
import { useAuthStore } from "@/lib/stores/auth-store";
import { getAuthHeaders } from "@/lib/utils";
import { useModalA11y } from "@/hooks/useModalA11y";

interface CalendarSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CalendarSyncModal: React.FC<CalendarSyncModalProps> = ({ isOpen, onClose }) => {
  const modalRef = useModalA11y(isOpen, onClose);
  const { user } = useAuthStore();
  const [calUrls, setCalUrls] = useState<{ url: string; webcalUrl: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen || calUrls || !user?.idToken) return;
    setLoading(true);
    fetch("/api/calendar/token", {
      headers: getAuthHeaders(user.idToken),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.url && data?.webcalUrl) {
          setCalUrls({ url: data.url, webcalUrl: data.webcalUrl });
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [isOpen, calUrls, user?.idToken]);

  const regenerateCalendarLink = async () => {
    if (!user?.idToken) return;
    setRegenerating(true);
    try {
      const res = await fetch("/api/calendar/token", {
        method: "POST",
        headers: getAuthHeaders(user.idToken),
      });
      if (res.ok) {
        const data = await res.json();
        setCalUrls({ url: data.url, webcalUrl: data.webcalUrl });
      }
    } catch {} finally {
      setRegenerating(false);
    }
  };

  const copyCalendarUrl = () => {
    if (!calUrls?.url) return;
    navigator.clipboard.writeText(calUrls.url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  if (!isOpen || typeof document === "undefined") return null;

  return createPortal(
    <div
      role="presentation"
      className="fixed inset-0 z-[9999] flex items-end md:items-center justify-center bg-black/45 backdrop-blur-sm md:p-4"
      onClick={onClose}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="calendar-sync-modal-title"
        tabIndex={-1}
        className="relative w-full md:max-w-[460px] rounded-t-2xl md:rounded-2xl border border-border-subtle bg-bg-card px-5 pt-3 pb-[calc(20px+env(safe-area-inset-bottom))] md:p-6 shadow-2xl flex flex-col gap-4 max-h-[88vh] overflow-y-auto focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto h-1 w-10 rounded-full bg-border-hover/70 md:hidden shrink-0" />
        <div className="flex items-center justify-between border-b border-border-subtle pb-3">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-accent-terracotta" aria-hidden="true" />
            <h3 id="calendar-sync-modal-title" className="font-serif text-lg font-medium italic text-text-primary">
              Subscribe to Renewals Calendar
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-button p-1 text-text-muted hover:text-text-primary"
            aria-label="Close calendar modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-xs text-text-secondary leading-relaxed">
          Add this private read-only <code className="font-mono text-text-primary">.ics</code> feed to Google Calendar or Apple Calendar to see subscription renewals and shared bills with a 2-day reminder.
        </p>

        {loading ? (
          <div className="py-6 text-center text-xs text-text-muted font-mono">
            Generating signed feed URL…
          </div>
        ) : calUrls ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2 rounded-lg border border-border-subtle bg-bg-surface-subtle/60 px-3 py-2">
              <input
                type="text"
                readOnly
                value={calUrls.url}
                className="w-full bg-transparent font-mono text-[11px] text-text-primary outline-none select-all"
              />
              <button
                type="button"
                onClick={copyCalendarUrl}
                className="cursor-pointer shrink-0 inline-flex items-center gap-1 rounded-button border border-border-subtle bg-bg-card px-2.5 py-1 text-[11px] font-medium text-text-primary hover:border-border-hover"
              >
                {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                <span>{copied ? "Copied" : "Copy"}</span>
              </button>
            </div>

            <div className="text-[11px] text-text-muted space-y-1 bg-bg-surface-subtle/30 rounded-lg border border-border-subtle p-3">
              <p><strong className="text-text-primary">Google Calendar:</strong> Other calendars (+) → From URL → paste link.</p>
              <p><strong className="text-text-primary">Apple Calendar:</strong> File → New Calendar Subscription → paste link.</p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                disabled={regenerating}
                onClick={regenerateCalendarLink}
                className="cursor-pointer inline-flex items-center gap-1.5 rounded-button border border-border-subtle bg-bg-card px-3 py-1.5 text-xs font-medium text-text-secondary hover:text-text-primary hover:border-border-hover disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${regenerating ? "animate-spin" : ""}`} />
                <span>{regenerating ? "Regenerating…" : "Regenerate Link"}</span>
              </button>

              <a
                href={calUrls.webcalUrl}
                className="inline-flex items-center gap-1.5 rounded-button border border-text-primary bg-text-primary px-3.5 py-1.5 text-xs font-semibold text-bg-primary hover:opacity-90 dark:border-zinc-200 dark:bg-zinc-200 dark:text-zinc-950"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Open in Calendar</span>
              </a>
            </div>
          </div>
        ) : (
          <p className="text-xs text-rose-600 dark:text-rose-400">
            Could not load calendar feed URL. Please try again.
          </p>
        )}
      </div>
    </div>,
    document.body
  );
};
