import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import {
  buildRecurringIdempotencyKey,
  advanceRecurringDate,
  collectDueBillingDates,
  buildRecurringExpenseEntry,
  getOwnerSubscriptionCost,
  getMonthlyEquivalentCost,
  getAnnualEquivalentCost,
  formatBillingCycleLabel,
  autoPostDueSubscriptions,
} from "@/lib/finance/recurring";
import {
  normalizeBillingCycle,
  normalizeCustomIntervalUnit,
  normalizeCustomIntervalValue,
  listSubscriptions,
  createSubscription,
  listSharedSubscriptions,
} from "@/lib/firebase/repositories/subscriptions.repo";
import { listSubcollectionDocs } from "@/lib/firebase/client";
import { POST as postOAuthRegister } from "@/app/api/(auth)/oauth/register/route";
import { GET as getAuthServer } from "@/app/.well-known/oauth-authorization-server/route";
import type { Session } from "@/lib/auth";
import type { SubscriptionRecord } from "@/lib/firebase";

const mockSession: Session = {
  uid: "user-1",
  idToken: "tok",
  creds: {} as Session["creds"],
  user: { uid: "user-1", email: "u@example.com", displayName: "User" },
  config: { projectId: "proj-1", apiKey: "k", authDomain: "d" },
};

describe("Recurring Subscriptions & Idempotency", () => {
  it("builds deterministic idempotency keys", () => {
    expect(buildRecurringIdempotencyKey("sub123", "2026-11-25")).toBe("sub_sub123_2026-11-25");
  });

  it("advances monthly and yearly dates with month-end clamping", () => {
    expect(advanceRecurringDate("2026-01-31", "monthly")).toBe("2026-02-28");
    expect(advanceRecurringDate("2024-02-29", "yearly")).toBe("2025-02-28");
    expect(advanceRecurringDate("2026-11-15", "monthly")).toBe("2026-12-15");
  });

  it("collects all due billing dates up to today", () => {
    const res = collectDueBillingDates("2026-09-01", "monthly", "2026-11-25");
    expect(res.dueDates).toEqual(["2026-09-01", "2026-10-01", "2026-11-01"]);
    expect(res.nextDate).toBe("2026-12-01");
  });

  it("builds recurring expense and income entries with idempotency keys", () => {
    const sub: SubscriptionRecord = {
      id: "sal1",
      name: "Monthly Salary",
      cost: 120000,
      billingCycle: "monthly",
      nextBillingDate: "2026-11-01",
      icon: "💼",
      type: "income",
      autoPost: true,
      category: "Salary",
      createdAt: 1000,
    };
    const entry = buildRecurringExpenseEntry(sub, "2026-11-01");
    expect(entry.type).toBe("income");
    expect(entry.category).toBe("Salary");
    expect(entry.idempotencyKey).toBe("sub_sal1_2026-11-01");
  });

  it("advances weekly, quarterly, and custom (e.g. 28-day) billing dates", () => {
    expect(advanceRecurringDate("2026-01-01", "weekly")).toBe("2026-01-08");
    expect(advanceRecurringDate("2026-01-31", "quarterly")).toBe("2026-04-30");
    expect(advanceRecurringDate("2026-02-01", "custom", 28, "days")).toBe("2026-03-01");
    expect(advanceRecurringDate("2026-03-01", "custom", 2, "weeks")).toBe("2026-03-15");
    expect(advanceRecurringDate("2026-01-31", "custom", 2, "months")).toBe("2026-03-31");
    expect(advanceRecurringDate("2024-02-29", "custom", 2, "years")).toBe("2026-02-28");

    const due28 = collectDueBillingDates("2026-01-01", "custom", "2026-03-01", 12, 28, "days");
    expect(due28.dueDates).toEqual(["2026-01-01", "2026-01-29", "2026-02-26"]);
    expect(due28.nextDate).toBe("2026-03-26");
  });

  it("computes monthly/annual equivalents and labels for custom cycles", () => {
    expect(formatBillingCycleLabel("weekly")).toBe("Weekly");
    expect(formatBillingCycleLabel("monthly")).toBe("Monthly");
    expect(formatBillingCycleLabel("yearly")).toBe("Yearly");
    expect(formatBillingCycleLabel("quarterly")).toBe("Quarterly");
    expect(formatBillingCycleLabel("custom", 28, "days")).toBe("Every 28 days");
    expect(formatBillingCycleLabel("custom", 1, "weeks")).toBe("Every 1 week");
    expect(formatBillingCycleLabel("custom", 2, "months")).toBe("Every 2 months");
    expect(formatBillingCycleLabel("custom", 1, "years")).toBe("Every 1 year");

    expect(getAnnualEquivalentCost(100, "weekly")).toBeCloseTo(100 * (365 / 7), 2);
    expect(getAnnualEquivalentCost(100, "monthly")).toBe(1200);
    expect(getAnnualEquivalentCost(100, "quarterly")).toBe(400);
    expect(getAnnualEquivalentCost(100, "yearly")).toBe(100);
    expect(getAnnualEquivalentCost(280, "custom", 28, "days")).toBeCloseTo(3650, 2);
    expect(getAnnualEquivalentCost(140, "custom", 2, "weeks")).toBeCloseTo(140 * (365 / 14), 2);
    expect(getAnnualEquivalentCost(200, "custom", 2, "months")).toBe(1200);
    expect(getAnnualEquivalentCost(1000, "custom", 2, "years")).toBe(500);
    expect(getMonthlyEquivalentCost(300, "quarterly")).toBe(100);
  });

  it("auto-posts due subscriptions and advances custom 28-day dates", async () => {
    vi.restoreAllMocks();
    const prevKey = process.env.ENCRYPTION_KEY;
    process.env.ENCRYPTION_KEY = Buffer.from("0123456789abcdef0123456789abcdef").toString("base64");
    try {
      const fetchSpy = vi.spyOn(global, "fetch")
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              documents: [
                {
                  name: "projects/proj-1/databases/(default)/documents/users/user-auto/subscriptions/sub-28",
                  fields: {
                    name: { stringValue: "Jio 28d" },
                    cost: { integerValue: "299" },
                    billingCycle: { stringValue: "custom" },
                    customIntervalValue: { integerValue: "28" },
                    customIntervalUnit: { stringValue: "days" },
                    nextBillingDate: { stringValue: "2026-01-01" },
                    autoPost: { booleanValue: true },
                    type: { stringValue: "expense" },
                    createdAt: { integerValue: "1000" },
                  },
                },
              ],
            }),
            { status: 200 }
          )
        )
        .mockResolvedValueOnce(new Response(JSON.stringify({ name: "projects/p/databases/(d)/documents/users/u/expenses/exp-1" }), { status: 200 }))
        .mockResolvedValueOnce(new Response(JSON.stringify({ name: "projects/p/databases/(d)/documents/users/u/subscriptions/sub-28" }), { status: 200 }));

      const autoSession: Session = { ...mockSession, uid: "user-auto" };
      const result = await autoPostDueSubscriptions(autoSession, "2026-01-10");
      expect(result.posted + result.skipped).toBe(1);
      expect(result.items[0]?.date).toBe("2026-01-01");
      expect(fetchSpy).toHaveBeenCalled();
    } finally {
      if (prevKey === undefined) delete process.env.ENCRYPTION_KEY;
      else process.env.ENCRYPTION_KEY = prevKey;
    }
  });

  it("normalizes, lists, and creates subscriptions with custom intervals in repo", async () => {
    expect(normalizeBillingCycle("custom")).toBe("custom");
    expect(normalizeBillingCycle("invalid")).toBe("monthly");
    expect(normalizeCustomIntervalUnit("weeks")).toBe("weeks");
    expect(normalizeCustomIntervalUnit("bad")).toBeNull();
    expect(normalizeCustomIntervalValue(28)).toBe(28);
    expect(normalizeCustomIntervalValue(0)).toBeNull();

    vi.restoreAllMocks();
    const repoSession: Session = { ...mockSession, uid: "user-repo" };
    const fetchSpy = vi.spyOn(global, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            documents: [
              {
                name: "projects/proj-1/databases/(default)/documents/users/user-repo/subscriptions/s1",
                fields: {
                  name: { stringValue: "Mobile" },
                  cost: { doubleValue: 299 },
                  billingCycle: { stringValue: "custom" },
                  customIntervalValue: { integerValue: "28" },
                  customIntervalUnit: { stringValue: "days" },
                  nextBillingDate: { stringValue: "2026-05-01" },
                  createdAt: { integerValue: "2000" },
                },
              },
            ],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            name: "projects/proj-1/databases/(default)/documents/users/user-repo/subscriptions/created-id",
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            documents: [
              {
                name: "projects/proj-1/databases/(default)/documents/users/user-repo/shared_subscriptions/sh1",
                fields: {
                  sourceKey: { stringValue: "owner_s1" },
                  subscriptionId: { stringValue: "s1" },
                  ownerUid: { stringValue: "owner" },
                  ownerEmail: { stringValue: "owner@example.com" },
                  name: { stringValue: "Shared 28d" },
                  totalCost: { doubleValue: 500 },
                  memberShare: { doubleValue: 250 },
                  totalMembers: { integerValue: "2" },
                  billingCycle: { stringValue: "custom" },
                  customIntervalValue: { integerValue: "28" },
                  customIntervalUnit: { stringValue: "days" },
                  nextBillingDate: { stringValue: "2026-05-01" },
                  updatedAt: { integerValue: "3000" },
                },
              },
            ],
          }),
          { status: 200 }
        )
      );

    const subs = await listSubscriptions(repoSession);
    expect(subs[0]?.billingCycle).toBe("custom");
    expect(subs[0]?.customIntervalValue).toBe(28);
    expect(subs[0]?.customIntervalUnit).toBe("days");

    const created = await createSubscription(repoSession, {
      name: "Mobile",
      cost: 299,
      billingCycle: "custom",
      customIntervalValue: 28,
      customIntervalUnit: "days",
      nextBillingDate: "2026-05-01",
    });
    expect(created.id).toBe("created-id");

    const shared = await listSharedSubscriptions(repoSession);
    expect(shared[0]?.billingCycle).toBe("custom");
    expect(shared[0]?.customIntervalValue).toBe(28);
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });

  it("logs only the owner's reduced share for family plans (equal split and custom shares)", () => {
    const equalSub: SubscriptionRecord = {
      id: "fam1",
      name: "Spotify Family",
      cost: 179,
      billingCycle: "monthly",
      nextBillingDate: "2026-11-25",
      icon: "🎵",
      type: "expense",
      autoPost: true,
      isFamilyPlan: true,
      familyMembers: [
        { name: "A", email: "a@example.com" },
        { name: "B", email: "b@example.com" },
        { name: "C", email: "c@example.com" },
      ],
      createdAt: 1000,
    };
    expect(getOwnerSubscriptionCost(equalSub)).toBe(44.75);
    const equalEntry = buildRecurringExpenseEntry(equalSub, "2026-11-25");
    expect(equalEntry.amount).toBe(44.75);
    expect(equalEntry.notes).toContain("44.75 of 179.00");

    const customSub: SubscriptionRecord = {
      ...equalSub,
      id: "fam2",
      cost: 121,
      familyMembers: [{ name: "Test", email: "test@example.com", share: 100 }],
    };
    expect(getOwnerSubscriptionCost(customSub)).toBe(21);
    expect(buildRecurringExpenseEntry(customSub, "2026-11-25").amount).toBe(21);
  });
});

describe("listSubcollectionDocs Pagination", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("follows nextPageToken beyond 300 documents", async () => {
    const fetchSpy = vi.spyOn(global, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            documents: [{ name: "projects/p/databases/(default)/documents/users/u/expenses/e1", fields: {} }],
            nextPageToken: "page-2-token",
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            documents: [{ name: "projects/p/databases/(default)/documents/users/u/expenses/e2", fields: {} }],
          }),
          { status: 200 }
        )
      );

    const docs = await listSubcollectionDocs(mockSession, "expenses");
    expect(docs).toHaveLength(2);
    expect(docs.map((d) => d.id)).toEqual(["e1", "e2"]);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(String(fetchSpy.mock.calls[1]?.[0])).toContain("pageToken=page-2-token");
  });
});

describe("OAuth Dynamic Client Registration (RFC 7591)", () => {
  it("advertises registration_endpoint in oauth-authorization-server metadata", async () => {
    const req = new Request("https://uat-continuum-home.vercel.app/.well-known/oauth-authorization-server", {
      headers: { "x-forwarded-host": "uat-continuum-home.vercel.app", "x-forwarded-proto": "https" },
    });
    const res = await getAuthServer(req);
    const json = await res.json();
    expect(json.registration_endpoint).toBe("https://uat-continuum-home.vercel.app/api/oauth/register");
  });

  it("registers a ChatGPT MCP client dynamically", async () => {
    const req = new NextRequest("https://uat-continuum-home.vercel.app/api/oauth/register", {
      method: "POST",
      body: JSON.stringify({
        client_name: "ChatGPT",
        redirect_uris: ["https://chatgpt.com/connector_platform_oauth_redirect"],
      }),
    });
    const res = await postOAuthRegister(req);
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.client_id).toMatch(/^dcr_/);
    expect(json.token_endpoint_auth_method).toBe("none");
  });

  it("rejects untrusted redirect_uris during DCR", async () => {
    const req = new NextRequest("https://uat-continuum-home.vercel.app/api/oauth/register", {
      method: "POST",
      body: JSON.stringify({
        redirect_uris: ["https://evil.example.com/callback"],
      }),
    });
    const res = await postOAuthRegister(req);
    expect(res.status).toBe(400);
  });
});
