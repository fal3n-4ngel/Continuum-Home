import { describe, it, expect } from "vitest";
import { buildExpensesEmail, expensesPeriodTitle } from "@/emails/templates/expenses";
import { buildSubscriptionsEmail, buildFamilyMemberSubscriptionEmail } from "@/emails/templates/subscriptions";
import { buildAnnouncementEmail } from "@/emails/templates/announcement";
import { buildFriendNotificationEmail, buildSplitCreatedEmail } from "@/emails/templates/friends";
import { samplePortfolio, sampleExpenses, sampleSubscriptions } from "@/emails/samples";
import { buildPortfolioEmail } from "@/emails/templates/portfolio";

const APP = "https://continuum-home.vercel.app";
const UNSUB = "https://continuum-home.vercel.app/api/unsubscribe?uid=u1&category=expenses&token=abc";

describe("expenses email template", () => {
  const data = sampleExpenses("weekly", APP, UNSUB);

  it("titles weekly and monthly distinctly", () => {
    expect(expensesPeriodTitle("weekly")).toBe("Weekly Expense Summary");
    expect(expensesPeriodTitle("monthly")).toBe("Monthly Expense Summary");
    expect(buildExpensesEmail(sampleExpenses("monthly", APP)).subject).toContain("Monthly Expense Summary");
  });

  it("renders the unsubscribe footer only when a URL is supplied", () => {
    expect(buildExpensesEmail(data).html).toContain("Unsubscribe from expense summaries");
    expect(buildExpensesEmail({ ...data, unsubscribeUrl: undefined }).html).not.toContain("Unsubscribe from expense");
  });

  it("renders every category with its bar width", () => {
    const { html } = buildExpensesEmail(data);
    expect(html).toContain("Food &amp; Dining".replace("&amp;", "&"));
    expect(html).toContain("width:34%");
  });

  it("falls back to Uncategorized for a null category", () => {
    const { html } = buildExpensesEmail({
      ...data,
      topExpenses: [{ title: "Mystery", category: null, date: "2026-08-01", amount: 100 }],
    });
    expect(html).toContain("Uncategorized");
    expect(html).not.toContain("null");
  });

  it("emits no unresolved values", () => {
    const { html } = buildExpensesEmail(data);
    for (const bad of ["undefined", "NaN", "[object Object]"]) expect(html).not.toContain(bad);
  });
});

describe("subscriptions email template", () => {
  const data = sampleSubscriptions(APP, UNSUB);

  it("counts renewals in the subject", () => {
    expect(buildSubscriptionsEmail(data).subject).toBe("Alert: 3 Upcoming Subscription Renewals");
  });

  it("renders each renewal with its countdown", () => {
    const { html } = buildSubscriptionsEmail(data);
    expect(html).toContain("GitHub Copilot");
    expect(html).toContain("RENEWING IN 2 DAYS");
    expect(html).toContain("RENEWING IN 3 DAYS");
  });

  it("substitutes a default icon when none is set", () => {
    const { html } = buildSubscriptionsEmail(data);
    expect(html).toContain("💳");
    expect(html).not.toContain("null");
  });

  it("distinguishes yearly from monthly billing", () => {
    const { html } = buildSubscriptionsEmail(data);
    expect(html).toContain("Yearly");
    expect(html).toContain("Monthly");
  });

  it("renders family member reminder with Continuum member perks when registered", () => {
    const { subject, html } = buildFamilyMemberSubscriptionEmail({
      subscription: {
        name: "Spotify Family",
        icon: "🎵",
        cost: 179,
        billingCycle: "monthly",
        nextBillingDate: "2026-12-01",
        daysUntil: 2,
      },
      memberName: "Riya",
      memberShare: 44.75,
      totalMembers: 4,
      ownerEmail: "owner@example.com",
      isContinuumUser: true,
      appUrl: APP,
      unsubscribeUrl: UNSUB,
    });
    expect(subject).toContain("Spotify Family");
    expect(subject).toContain("owner@example.com");
    expect(html).toContain("Visible in Your Continuum App");
    expect(html).toContain("Shared With You");
    expect(html).toContain("View in Subscriptions & Log Payment");
    expect(html).toContain("please pay owner@example.com");
    expect(html).toContain("Unsubscribe from subscription alerts");
    expect(html).toContain("44.75");
  });

  it("renders family member reminder for non-Continuum members with small promotion and guest unsubscribe", () => {
    const { html } = buildFamilyMemberSubscriptionEmail({
      subscription: {
        name: "YouTube Premium",
        icon: "▶️",
        cost: 299,
        billingCycle: "monthly",
        nextBillingDate: "2026-12-02",
        daysUntil: 3,
      },
      memberName: "Alex",
      memberShare: 99.67,
      totalMembers: 3,
      ownerEmail: "owner@example.com",
      isContinuumUser: false,
      appUrl: APP,
      unsubscribeUrl: `${APP}/api/unsubscribe?email=alex%40example.com&category=subscriptions&token=abc`,
    });
    expect(html).toContain("Family Plan");
    expect(html).toContain("Learn About Continuum Home");
    expect(html).toContain("free, encrypted personal finance dashboard");
    expect(html).toContain("Unsubscribe from these reminders");
    expect(html).not.toContain("Visible in Your Continuum App");
  });
});

describe("friends and split email templates", () => {
  it("renders friend notification email using Continuum layout and escapes HTML", () => {
    const { subject, html } = buildFriendNotificationEmail({
      subject: "Akshay sent you a friend request",
      badgeLabel: "Friend Request",
      heading: "New Friend Request",
      subtitle: "Akshay wants to connect with you.",
      cardLabel: "From",
      cardTitle: "Akshay <script>",
      cardSubtitle: "akshay@example.com",
      ctaLabel: "View Friend Request",
      note: "Sent via Continuum Home",
      appUrl: APP,
      unsubscribeUrl: UNSUB,
    });
    expect(subject).toBe("Akshay sent you a friend request");
    expect(html).toContain("Continuum");
    expect(html).toContain("bento-card");
    expect(html).toContain("Akshay &lt;script&gt;");
    expect(html).not.toContain("<script>");
    expect(html).toContain("Unsubscribe from expense & split alerts");
  });

  it("renders split created email for Continuum and non-Continuum friends", () => {
    const continuumEmail = buildSplitCreatedEmail({
      expenseTitle: "Momos",
      totalAmount: 330,
      friendShare: 165,
      category: "Food",
      date: "2026-11-28",
      ownerName: "Adi",
      ownerEmail: "adi@example.com",
      friendName: "Akshay",
      isContinuumUser: true,
      appUrl: APP,
      unsubscribeUrl: UNSUB,
    });
    expect(continuumEmail.subject).toContain("Momos");
    expect(continuumEmail.html).toContain("New Split");
    expect(continuumEmail.html).toContain("Visible in Your Continuum App");
    expect(continuumEmail.html).toContain("View in Splits & Settle");

    const guestEmail = buildSplitCreatedEmail({
      expenseTitle: "Momos",
      totalAmount: 330,
      friendShare: 165,
      ownerName: "Adi",
      ownerEmail: "adi@example.com",
      friendName: "Akshay",
      isContinuumUser: false,
      appUrl: APP,
      unsubscribeUrl: UNSUB,
    });
    expect(guestEmail.html).toContain("Shared Expense");
    expect(guestEmail.html).toContain("Learn About Continuum Home");
    expect(guestEmail.html).not.toContain("Visible in Your Continuum App");
  });
});

describe("announcement email template", () => {
  const base = { subject: "Scheduled maintenance", title: "Planned downtime", content: "Line one\nLine two", appUrl: APP };

  it("tags preview subjects and banners them", () => {
    const preview = buildAnnouncementEmail({ ...base, isPreview: true });
    expect(preview.subject).toBe("[ANNOUNCEMENT PREVIEW] Scheduled maintenance");
    expect(preview.html).toContain("ANNOUNCEMENT PREVIEW");
  });

  it("leaves a real broadcast subject untouched", () => {
    const real = buildAnnouncementEmail(base);
    expect(real.subject).toBe("Scheduled maintenance");
    expect(real.html).not.toContain("ANNOUNCEMENT PREVIEW");
  });

  it("preserves newlines in author content", () => {
    expect(buildAnnouncementEmail(base).html).toContain("Line one\nLine two");
    expect(buildAnnouncementEmail(base).html).toContain("white-space: pre-wrap");
  });
});

describe("preview/production parity", () => {
  it("renders the unsubscribe footer in previews too", () => {
    expect(buildPortfolioEmail(samplePortfolio(APP, UNSUB)).html).toContain("Unsubscribe from portfolio updates");
    expect(buildExpensesEmail(sampleExpenses("weekly", APP, UNSUB)).html).toContain("Unsubscribe from expense summaries");
    expect(buildSubscriptionsEmail(sampleSubscriptions(APP, UNSUB)).html).toContain("Unsubscribe from renewal alerts");
  });

  it("marks every sample as preview so real data is never implied", () => {
    for (const html of [
      buildPortfolioEmail(samplePortfolio(APP)).html,
      buildExpensesEmail(sampleExpenses("weekly", APP)).html,
      buildSubscriptionsEmail(sampleSubscriptions(APP)).html,
    ]) {
      expect(html).toContain("EMAIL PREVIEW");
    }
  });

  it("shares one stylesheet across every template", () => {
    const htmls = [
      buildPortfolioEmail(samplePortfolio(APP)).html,
      buildExpensesEmail(sampleExpenses("weekly", APP)).html,
      buildSubscriptionsEmail(sampleSubscriptions(APP)).html,
    ];
    for (const html of htmls) expect(html).toContain(".bento-card");
  });
});
