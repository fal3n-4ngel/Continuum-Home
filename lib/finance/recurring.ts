import { Session } from "@/lib/auth";
import { advanceBillingDate, getIstDateString } from "@/lib/utils";
import {
  createExpense,
  listSubscriptions,
  updateSubscription,
  type ExpenseEntry,
  type SubscriptionRecord,
} from "@/lib/firebase";
import type { BillingCycle, CustomIntervalUnit } from "@/lib/firebase/validators/subscription.schema";

const MAX_CATCHUP_CYCLES = 12;

export function buildRecurringIdempotencyKey(subscriptionId: string, billingDate: string): string {
  const safeId = subscriptionId.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 96);
  const safeDate = billingDate.replace(/[^0-9-]/g, "").slice(0, 10);
  return `sub_${safeId}_${safeDate}`;
}

export function advanceRecurringDate(
  dateStr: string,
  cycle: BillingCycle,
  customIntervalValue?: number | null,
  customIntervalUnit?: CustomIntervalUnit | null
): string {
  return advanceBillingDate(dateStr, cycle, customIntervalValue, customIntervalUnit);
}

export function collectDueBillingDates(
  nextBillingDate: string,
  cycle: BillingCycle,
  todayStr: string,
  maxCycles: number = MAX_CATCHUP_CYCLES,
  customIntervalValue?: number | null,
  customIntervalUnit?: CustomIntervalUnit | null
): { dueDates: string[]; nextDate: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(nextBillingDate)) {
    return { dueDates: [], nextDate: nextBillingDate };
  }

  const dueDates: string[] = [];
  let cursor = nextBillingDate;

  while (cursor <= todayStr && dueDates.length < maxCycles) {
    dueDates.push(cursor);
    const advanced = advanceRecurringDate(cursor, cycle, customIntervalValue, customIntervalUnit);
    if (advanced === cursor) break;
    cursor = advanced;
  }

  return { dueDates, nextDate: cursor };
}

export function getAnnualEquivalentCost(
  cost: number,
  cycle: BillingCycle,
  customIntervalValue?: number | null,
  customIntervalUnit?: CustomIntervalUnit | null
): number {
  const safeCost = Number(cost) || 0;
  switch (cycle) {
    case "weekly":
      return safeCost * (365 / 7);
    case "monthly":
      return safeCost * 12;
    case "quarterly":
      return safeCost * 4;
    case "yearly":
      return safeCost;
    case "custom": {
      const val = typeof customIntervalValue === "number" && customIntervalValue >= 1 ? customIntervalValue : 1;
      const unit = customIntervalUnit ?? "days";
      if (unit === "days") return safeCost * (365 / val);
      if (unit === "weeks") return safeCost * (365 / (val * 7));
      if (unit === "months") return safeCost * (12 / val);
      return safeCost / val;
    }
    default:
      return safeCost * 12;
  }
}

export function getMonthlyEquivalentCost(
  cost: number,
  cycle: BillingCycle,
  customIntervalValue?: number | null,
  customIntervalUnit?: CustomIntervalUnit | null
): number {
  return getAnnualEquivalentCost(cost, cycle, customIntervalValue, customIntervalUnit) / 12;
}

export function formatBillingCycleLabel(
  cycle: BillingCycle,
  customIntervalValue?: number | null,
  customIntervalUnit?: CustomIntervalUnit | null
): string {
  switch (cycle) {
    case "weekly":
      return "Weekly";
    case "monthly":
      return "Monthly";
    case "quarterly":
      return "Quarterly";
    case "yearly":
      return "Yearly";
    case "custom": {
      const val = typeof customIntervalValue === "number" && customIntervalValue >= 1 ? Math.floor(customIntervalValue) : 1;
      const unit = customIntervalUnit ?? "days";
      const singular = unit.slice(0, -1);
      return `Every ${val} ${val === 1 ? singular : unit}`;
    }
    default:
      return "Monthly";
  }
}

export function getOwnerSubscriptionCost(
  sub: Pick<SubscriptionRecord, "cost" | "type" | "isFamilyPlan" | "familyMembers">
): number {
  if (sub.type === "income" || !sub.isFamilyPlan || !sub.familyMembers || sub.familyMembers.length === 0) {
    return sub.cost;
  }
  const totalMembers = sub.familyMembers.length + 1;
  const defaultShare = sub.cost / totalMembers;
  const membersSum = sub.familyMembers.reduce(
    (sum, m) => sum + (typeof m.share === "number" ? m.share : defaultShare),
    0
  );
  return Math.max(0, Number((sub.cost - membersSum).toFixed(2)));
}

export function buildRecurringExpenseEntry(sub: SubscriptionRecord, billingDate: string): ExpenseEntry {
  const isIncome = sub.type === "income";
  const effectiveAmount = getOwnerSubscriptionCost(sub);
  const isReducedFamily = !isIncome && Boolean(sub.isFamilyPlan && sub.familyMembers && sub.familyMembers.length > 0);
  return {
    title: sub.name,
    amount: effectiveAmount,
    ...(sub.currency ? { currency: sub.currency } : {}),
    category: sub.category || (isIncome ? "Salary" : "Subscriptions"),
    date: billingDate,
    notes: isIncome
      ? "Auto-posted recurring income"
      : isReducedFamily
      ? `Auto-posted family plan share (${effectiveAmount.toFixed(2)} of ${sub.cost.toFixed(2)})`
      : "Auto-posted subscription",
    type: isIncome ? "income" : "expense",
    tags: sub.tags && sub.tags.length > 0 ? sub.tags : [isIncome ? "recurring-income" : "subscription"],
    idempotencyKey: buildRecurringIdempotencyKey(sub.id, billingDate),
  };
}

export async function autoPostDueSubscriptions(
  session: Session,
  todayStr: string = getIstDateString()
): Promise<{
  posted: number;
  skipped: number;
  items: { subscriptionId: string; date: string; expenseId: string; created: boolean }[];
}> {
  const subscriptions = await listSubscriptions(session);
  const autoSubs = subscriptions.filter((sub) => sub.autoPost && sub.nextBillingDate && sub.nextBillingDate <= todayStr);

  const items: { subscriptionId: string; date: string; expenseId: string; created: boolean }[] = [];
  let posted = 0;
  let skipped = 0;

  for (const sub of autoSubs) {
    const { dueDates, nextDate } = collectDueBillingDates(
      sub.nextBillingDate,
      sub.billingCycle,
      todayStr,
      undefined,
      sub.customIntervalValue,
      sub.customIntervalUnit
    );
    if (dueDates.length === 0) continue;

    let lastPosted: string | null = sub.lastAutoPostedDate ?? null;

    for (const dueDate of dueDates) {
      const entry = buildRecurringExpenseEntry(sub, dueDate);
      const res = await createExpense(session, entry);
      items.push({
        subscriptionId: sub.id,
        date: dueDate,
        expenseId: res.id,
        created: Boolean(res.created),
      });
      if (res.created) {
        posted++;
      } else {
        skipped++;
      }
      lastPosted = dueDate;
    }

    await updateSubscription(session, sub.id, {
      nextBillingDate: nextDate,
      ...(lastPosted ? { lastAutoPostedDate: lastPosted } : {}),
    });
  }

  return { posted, skipped, items };
}
