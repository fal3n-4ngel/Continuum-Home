import { describe, it, expect } from "vitest";
import { signCalendarToken, verifyCalendarToken, buildCalendarFeedUrls } from "@/lib/auth/calendar-token";
import { buildSubscriptionsIcs } from "@/lib/calendar/ics";

describe("calendar token signing and verification", () => {
  it("verifies valid tokens and rejects tampered or wrong-version tokens", () => {
    const token = signCalendarToken("user-1", 1);
    expect(verifyCalendarToken("user-1", token, 1)).toBe(true);
    expect(verifyCalendarToken("user-1", token, 2)).toBe(false);
    expect(verifyCalendarToken("user-2", token, 1)).toBe(false);
    expect(verifyCalendarToken("user-1", "deadbeef", 1)).toBe(false);
  });

  it("builds https and webcal feed URLs", () => {
    const { httpsUrl, webcalUrl } = buildCalendarFeedUrls("user-1", 1, "https://continuum-home.vercel.app");
    expect(httpsUrl).toContain("https://continuum-home.vercel.app/api/calendar/subscriptions.ics?");
    expect(httpsUrl).toContain("uid=user-1");
    expect(webcalUrl.startsWith("webcal://continuum-home.vercel.app/api/calendar/subscriptions.ics?")).toBe(true);
  });
});

describe("ICS calendar feed builder", () => {
  it("renders recurring VEVENTs for active expense subscriptions and unpaid shared plans", () => {
    const ics = buildSubscriptionsIcs({
      subscriptions: [
        {
          id: "sub-1",
          name: "Netflix",
          icon: "🎬",
          cost: 649,
          billingCycle: "monthly",
          nextBillingDate: "2026-12-05",
          type: "expense",
          createdAt: 1,
        },
        {
          id: "sub-income",
          name: "Salary",
          icon: null,
          cost: 50000,
          billingCycle: "monthly",
          nextBillingDate: "2026-12-01",
          type: "income",
          createdAt: 1,
        },
      ],
      sharedSubscriptions: [
        {
          id: "owner_sub2",
          sourceKey: "owner_sub2",
          subscriptionId: "sub2",
          ownerUid: "owner",
          ownerEmail: "owner@example.com",
          name: "YouTube Family",
          icon: null,
          totalCost: 299,
          memberShare: 99.67,
          totalMembers: 3,
          billingCycle: "monthly",
          nextBillingDate: "2026-12-10",
          updatedAt: 1,
        },
      ],
    });

    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("UID:sub-sub-1@continuum-home");
    expect(ics).toContain("RRULE:FREQ=MONTHLY");
    expect(ics).toContain("DTSTART;VALUE=DATE:20261205");
    expect(ics).toContain("DTEND;VALUE=DATE:20261206");
    expect(ics).toContain("TRIGGER:-P2D");
    expect(ics).not.toContain("Salary");
    expect(ics).toContain("UID:shared-owner_sub2@continuum-home");
    expect(ics).toContain("Share ₹99.67");
    expect(ics).toContain("END:VCALENDAR");

    const customIcs = buildSubscriptionsIcs({
      subscriptions: [
        {
          id: "sub-28d",
          name: "Mobile Plan",
          cost: 299,
          billingCycle: "custom",
          customIntervalValue: 28,
          customIntervalUnit: "days",
          nextBillingDate: "2026-12-01",
          icon: null,
          type: "expense",
          createdAt: 1,
        },
      ],
    });
    expect(customIcs).toContain("RRULE:FREQ=DAILY;INTERVAL=28");
    expect(customIcs).toContain("Billing Cycle: Every 28 days");

    const allCyclesIcs = buildSubscriptionsIcs({
      subscriptions: [
        { id: "w", name: "Weekly", cost: 10, billingCycle: "weekly", nextBillingDate: "2026-12-01", icon: null, type: "expense", createdAt: 1 },
        { id: "q", name: "Quarterly", cost: 100, billingCycle: "quarterly", nextBillingDate: "2026-12-01", icon: null, type: "expense", createdAt: 1 },
        { id: "y", name: "Yearly", cost: 1000, billingCycle: "yearly", nextBillingDate: "2026-12-01", icon: null, type: "expense", createdAt: 1 },
        { id: "cw", name: "Biweekly", cost: 50, billingCycle: "custom", customIntervalValue: 2, customIntervalUnit: "weeks", nextBillingDate: "2026-12-01", icon: null, type: "expense", createdAt: 1 },
        { id: "cm", name: "Bimonthly", cost: 80, billingCycle: "custom", customIntervalValue: 2, customIntervalUnit: "months", nextBillingDate: "2026-12-01", icon: null, type: "expense", createdAt: 1 },
        { id: "cy", name: "Biennial", cost: 500, billingCycle: "custom", customIntervalValue: 2, customIntervalUnit: "years", nextBillingDate: "2026-12-01", icon: null, type: "expense", createdAt: 1 },
      ],
    });
    expect(allCyclesIcs).toContain("RRULE:FREQ=WEEKLY");
    expect(allCyclesIcs).toContain("RRULE:FREQ=MONTHLY;INTERVAL=3");
    expect(allCyclesIcs).toContain("RRULE:FREQ=YEARLY");
    expect(allCyclesIcs).toContain("RRULE:FREQ=WEEKLY;INTERVAL=2");
    expect(allCyclesIcs).toContain("RRULE:FREQ=MONTHLY;INTERVAL=2");
    expect(allCyclesIcs).toContain("RRULE:FREQ=YEARLY;INTERVAL=2");
  });
});
