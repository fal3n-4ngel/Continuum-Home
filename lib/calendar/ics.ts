import type { SubscriptionRecord } from "@/lib/firebase";
import type { BillingCycle, CustomIntervalUnit, SharedSubscription } from "@/lib/firebase/validators/subscription.schema";
import { formatBillingCycleLabel, getOwnerSubscriptionCost } from "@/lib/finance";

function buildRrule(
  cycle: BillingCycle,
  customIntervalValue?: number | null,
  customIntervalUnit?: CustomIntervalUnit | null
): string {
  switch (cycle) {
    case "weekly":
      return "RRULE:FREQ=WEEKLY";
    case "monthly":
      return "RRULE:FREQ=MONTHLY";
    case "quarterly":
      return "RRULE:FREQ=MONTHLY;INTERVAL=3";
    case "yearly":
      return "RRULE:FREQ=YEARLY";
    case "custom": {
      const val = typeof customIntervalValue === "number" && customIntervalValue >= 1 ? Math.floor(customIntervalValue) : 1;
      const unit = customIntervalUnit ?? "days";
      const freqMap = { days: "DAILY", weeks: "WEEKLY", months: "MONTHLY", years: "YEARLY" } as const;
      return `RRULE:FREQ=${freqMap[unit]};INTERVAL=${val}`;
    }
    default:
      return "RRULE:FREQ=MONTHLY";
  }
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

function toIcsDate(dateStr: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  return dateStr.replace(/-/g, "");
}

function nextDayIcsDate(dateStr: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10).replace(/-/g, "");
}

function formatUtcStamp(ms: number = Date.now()): string {
  return new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

export interface BuildSubscriptionsIcsOptions {
  subscriptions: SubscriptionRecord[];
  sharedSubscriptions?: SharedSubscription[];
  currencySymbol?: string;
}

export function buildSubscriptionsIcs(opts: BuildSubscriptionsIcsOptions): string {
  const currency = opts.currencySymbol || "₹";
  const dtStamp = formatUtcStamp();
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Continuum Home//Subscriptions Calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Continuum Subscriptions & Bills",
    "X-WR-TIMEZONE:Asia/Kolkata",
  ];

  for (const sub of opts.subscriptions) {
    if (sub.type === "income" || !sub.nextBillingDate) continue;
    const dtStart = toIcsDate(sub.nextBillingDate);
    const dtEnd = nextDayIcsDate(sub.nextBillingDate);
    if (!dtStart || !dtEnd) continue;

    const ownerCost = getOwnerSubscriptionCost(sub);
    const rrule = buildRrule(sub.billingCycle, sub.customIntervalValue, sub.customIntervalUnit);
    const cycleLabel = formatBillingCycleLabel(sub.billingCycle, sub.customIntervalValue, sub.customIntervalUnit);
    const summaryPrefix = sub.icon ? `${sub.icon} ` : "";
    const summary = `${summaryPrefix}${sub.name} — ${currency}${ownerCost.toFixed(2)}`;

    const descParts = [
      `Billing Cycle: ${cycleLabel}`,
      `Your Share: ${currency}${ownerCost.toFixed(2)}`,
    ];
    if (sub.isFamilyPlan && ownerCost !== sub.cost) {
      descParts.push(`Total Plan Cost: ${currency}${sub.cost.toFixed(2)}`);
    }
    if (sub.category) {
      descParts.push(`Category: ${sub.category}`);
    }

    lines.push(
      "BEGIN:VEVENT",
      `UID:sub-${sub.id}@continuum-home`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;VALUE=DATE:${dtStart}`,
      `DTEND;VALUE=DATE:${dtEnd}`,
      rrule,
      `SUMMARY:${escapeIcsText(summary)}`,
      `DESCRIPTION:${escapeIcsText(descParts.join("\n"))}`,
      "BEGIN:VALARM",
      "TRIGGER:-P2D",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeIcsText(`${sub.name} renews in 2 days`)}`,
      "END:VALARM",
      "END:VEVENT"
    );
  }

  for (const shared of opts.sharedSubscriptions || []) {
    if (!shared.nextBillingDate) continue;
    if (shared.paidForCycle === shared.nextBillingDate) continue;
    const dtStart = toIcsDate(shared.nextBillingDate);
    const dtEnd = nextDayIcsDate(shared.nextBillingDate);
    if (!dtStart || !dtEnd) continue;

    const summaryPrefix = shared.icon ? `${shared.icon} ` : "";
    const summary = `${summaryPrefix}${shared.name} (Share ${currency}${shared.memberShare.toFixed(2)})`;
    const desc = [
      `Shared Family Plan by ${shared.ownerEmail}`,
      `Your Share: ${currency}${shared.memberShare.toFixed(2)} of ${currency}${shared.totalCost.toFixed(2)}`,
      `Billing Cycle: ${formatBillingCycleLabel(shared.billingCycle, shared.customIntervalValue, shared.customIntervalUnit)}`,
    ].join("\n");

    lines.push(
      "BEGIN:VEVENT",
      `UID:shared-${shared.id}@continuum-home`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;VALUE=DATE:${dtStart}`,
      `DTEND;VALUE=DATE:${dtEnd}`,
      `SUMMARY:${escapeIcsText(summary)}`,
      `DESCRIPTION:${escapeIcsText(desc)}`,
      "BEGIN:VALARM",
      "TRIGGER:-P2D",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeIcsText(`${shared.name} share due in 2 days`)}`,
      "END:VALARM",
      "END:VEVENT"
    );
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}
