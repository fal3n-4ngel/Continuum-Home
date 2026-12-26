import React from "react";
import { Mail, Bell, BarChart2, Sparkles, Users, Eye, X, Play } from "lucide-react";

interface CronTriggerSectionProps {
  previewLoading: boolean;
  cronRunning: string | null;
  sendPreviewEmail: (id: string) => void;
  handleProductionCronClick: (id: string, title: string) => void;
  viewEmailPreview?: (id: string) => Promise<{ subject: string; html: string } | null>;
}

const CRON_TASKS = [
  {
    id: "subscriptions",
    previewId: "subscriptions",
    title: "Subscription Warnings",
    desc: "Alerts users of subscriptions renewing in 2–3 days.",
    icon: <Bell className="h-3.5 w-3.5 text-amber-700 dark:text-amber-400" />,
    hasPreview: true,
    hasCron: true,
  },
  {
    id: "subscriptions_family",
    previewId: "subscriptions_family",
    title: "Family Plan Reminder (User)",
    desc: "Payment reminder sent to Continuum family members.",
    icon: <Users className="h-3.5 w-3.5 text-text-secondary" />,
    hasPreview: true,
    hasCron: false,
  },
  {
    id: "subscriptions_family_guest",
    previewId: "subscriptions_family_guest",
    title: "Family Plan Reminder (Guest)",
    desc: "Payment reminder sent to non-Continuum family members.",
    icon: <Users className="h-3.5 w-3.5 text-text-secondary" />,
    hasPreview: true,
    hasCron: false,
  },
  {
    id: "expenses_weekly",
    previewId: "expenses_weekly",
    title: "Weekly Expense Summary",
    desc: "7-day category summary and burn rate digest.",
    icon: <BarChart2 className="h-3.5 w-3.5 text-accent-terracotta" />,
    hasPreview: true,
    hasCron: true,
  },
  {
    id: "expenses_monthly",
    previewId: "expenses_monthly",
    title: "Monthly Expense Summary",
    desc: "30-day top outflows and category breakdown.",
    icon: <BarChart2 className="h-3.5 w-3.5 text-accent-terracotta" />,
    hasPreview: true,
    hasCron: true,
  },
  {
    id: "portfolio",
    previewId: "portfolio",
    title: "Daily Portfolio Wrap",
    desc: "Stock valuations and daily close Net P&L email.",
    icon: <Mail className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />,
    hasPreview: true,
    hasCron: true,
  },
  {
    id: "recommendations",
    previewId: null,
    title: "Daily AI Recommendations",
    desc: "Refreshes watchlist suggestions for active users.",
    icon: <Sparkles className="h-3.5 w-3.5 text-text-secondary" />,
    hasPreview: false,
    hasCron: true,
  },
];

export const CronTriggerSection: React.FC<CronTriggerSectionProps> = ({
  previewLoading,
  cronRunning,
  sendPreviewEmail,
  handleProductionCronClick,
  viewEmailPreview,
}) => {
  const [modalPreview, setModalPreview] = React.useState<{ subject: string; html: string } | null>(null);
  const [viewingId, setViewingId] = React.useState<string | null>(null);

  const handleView = async (id: string) => {
    if (!viewEmailPreview) return;
    setViewingId(id);
    const data = await viewEmailPreview(id);
    setViewingId(null);
    if (data) setModalPreview(data);
  };

  return (
    <div className="rounded-card border border-border-subtle bg-bg-card shadow-subtle overflow-hidden">
      <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4">
        <div className="flex items-center gap-2">
          <Mail className="h-4 w-4 text-text-secondary" />
          <h3 className="font-serif text-base font-semibold tracking-tight text-text-primary">Automated Crons &amp; Email Previews</h3>
        </div>
        <span className="font-mono text-[10px] uppercase tracking-wider text-text-muted">Manual Dispatch</span>
      </div>

      <div className="divide-y divide-border-subtle">
        {CRON_TASKS.map((task) => (
          <div
            key={task.id}
            className="flex flex-wrap items-center justify-between gap-2.5 px-5 py-2.5 hover:bg-bg-surface-subtle/50 transition-colors"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                {task.icon}
                <h4 className="truncate text-[12.5px] font-semibold text-text-primary">{task.title}</h4>
              </div>
              <p className="truncate text-[11px] text-text-muted mt-0.5">{task.desc}</p>
            </div>

            <div className="shrink-0 flex items-center gap-1.5">
              {task.hasPreview && viewEmailPreview && (
                <button
                  type="button"
                  disabled={viewingId !== null}
                  onClick={() => handleView(task.previewId!)}
                  className="cursor-pointer inline-flex items-center gap-1 rounded-full border border-border-subtle bg-bg-card px-3 py-1 text-[11px] font-medium text-text-primary hover:border-border-hover hover:bg-bg-secondary/60 transition-colors disabled:opacity-50"
                >
                  <Eye className="h-3 w-3" />
                  <span>{viewingId === task.previewId ? "…" : "Preview"}</span>
                </button>
              )}
              {task.hasPreview && (
                <button
                  type="button"
                  disabled={previewLoading || cronRunning !== null}
                  onClick={() => sendPreviewEmail(task.previewId!)}
                  className="cursor-pointer rounded-full border border-border-subtle bg-bg-card px-3 py-1 text-[11px] font-medium text-text-primary hover:border-border-hover hover:bg-bg-secondary/60 transition-colors disabled:opacity-50"
                >
                  {previewLoading ? "…" : "Send Test"}
                </button>
              )}
              {task.hasCron && (
                <button
                  type="button"
                  disabled={cronRunning !== null}
                  onClick={() => handleProductionCronClick(task.id, task.title)}
                  className="cursor-pointer inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/8 px-3 py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-600 hover:text-white transition-colors disabled:opacity-50"
                >
                  <Play className="h-2.5 w-2.5" />
                  <span>{cronRunning === task.id ? "Running…" : "Run"}</span>
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {modalPreview && (
        <div
          role="presentation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => setModalPreview(null)}
        >
          <div
            role="presentation"
            className="flex h-[85vh] w-full max-w-3xl flex-col rounded-[20px] border border-border-subtle bg-bg-card shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-border-subtle px-5 py-3.5">
              <div className="min-w-0">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-text-muted">Email Preview</span>
                <p className="truncate text-xs font-semibold text-text-primary">{modalPreview.subject}</p>
              </div>
              <button
                type="button"
                onClick={() => setModalPreview(null)}
                className="cursor-pointer rounded-full border border-border-subtle bg-bg-secondary p-1.5 text-text-secondary hover:text-text-primary"
                aria-label="Close email preview"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <iframe
              title="Email Preview"
              srcDoc={modalPreview.html}
              sandbox=""
              className="h-full w-full flex-1 bg-white"
            />
          </div>
        </div>
      )}
    </div>
  );
};
