import type { Session } from "@/lib/auth";
import { getSettings, updateSettings, type DashboardSettings } from "@/lib/firebase";
import { recordDomainEvent, DOMAIN_EVENTS } from "@/lib/domain-events";
import { notifyNewUserRegistration } from "@/lib/alerts";

export async function ensureUserSettings(
  session: Session,
  existingSettings?: DashboardSettings | null
): Promise<DashboardSettings | null> {
  const current = existingSettings !== undefined ? existingSettings : await getSettings(session);
  if (current) return current;

  const initialSettings = {
    timeFilter: "all" as const,
    salaryDay: 1,
    monthlySalary: 0,
    additionalIncome: 0,
    currency: "₹",
    reconciliations: {},
    salaryLog: {},
    aiOptOut: false,
    emailSubscriptions: { expenses: true, portfolio: false, subscriptions: true },
  };

  await updateSettings(session, initialSettings);
  const created = await getSettings(session);

  recordDomainEvent({
    eventType: DOMAIN_EVENTS.USER_CREATED,
    userId: session.uid,
    entityId: session.uid,
    userEmail: session.user.email,
    payload: {
      displayName: session.user.displayName,
      email: session.user.email,
      createdAt: Date.now(),
    },
  });

  notifyNewUserRegistration({
    uid: session.uid,
    email: session.user.email,
    displayName: session.user.displayName,
  });

  return created;
}
