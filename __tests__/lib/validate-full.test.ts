import { describe, it, expect } from "vitest";
import {
  validateExpenseEntry,
  validateExpensePatch,
  validateExpenseBatch,
  validateNewWatchlistItem,
  validateWatchlistPatch,
  validateSyncPayload,
  isValidEmail,
  validateSubscriptionEntry,
  validateSubscriptionPatch,
  validateSettingsPatch,
  validatePortfolioAssets,
  validatePortfolioAssetPatch,
} from "@/lib/firebase/validate";

describe("lib/firebase/validate comprehensive coverage", () => {
  it("validates expense create, patch, and batch", () => {
    const created = validateExpenseEntry({
      title: "Groceries",
      amount: 450,
      category: "Food",
      date: "2026-04-01",
      type: "expense",
      tags: ["weekly"],
      splits: [{ label: "Bob", friendId: "f1", friendEmail: "bob@example.com", amount: 225, status: "open" }],
    });
    expect(created.title).toBe("Groceries");
    expect(() => validateExpenseEntry(null)).toThrow();
    expect(() => validateExpenseEntry({ title: "", amount: 10 })).toThrow();
    expect(() => validateExpenseEntry({ title: "X", amount: "not-a-number" })).toThrow();
    expect(() => validateExpenseEntry({ title: "X", amount: 10, date: "bad" })).toThrow();

    const patched = validateExpensePatch({ title: "Updated", amount: 500, notes: null });
    expect(patched.title).toBe("Updated");
    expect(() => validateExpensePatch({})).toThrow();

    const batch = validateExpenseBatch([{ title: "A", amount: 10 }]);
    expect(batch).toHaveLength(1);
    expect(() => validateExpenseBatch([])).toThrow();
  });

  it("validates watchlist create, patch, and sync payloads", () => {
    const item = validateNewWatchlistItem({
      title: "Inception",
      type: "movie",
      status: "completed",
      rating: 9,
      year: 2010,
      progress: 1,
    });
    expect(item.title).toBe("Inception");
    expect(() => validateNewWatchlistItem({ title: "X", type: "invalid_type" })).toThrow();

    const patch = validateWatchlistPatch({ status: "watching", progress: 3 });
    expect(patch.status).toBe("watching");
    expect(() => validateWatchlistPatch({})).toThrow();

    const sync = validateSyncPayload({
      source: "letterboxd",
      entries: [{ title: "Dune", type: "movie", status: "completed", rating: 8, year: 2021 }],
    });
    expect(sync.entries).toHaveLength(1);
    expect(() => validateSyncPayload({ source: "bad", entries: "not-array" })).toThrow();
  });

  it("validates email, subscriptions, settings, and portfolio assets", () => {
    expect(isValidEmail("user@example.com")).toBe(true);
    expect(isValidEmail("not-an-email")).toBe(false);

    const sub = validateSubscriptionEntry({
      name: "Spotify",
      cost: 119,
      billingCycle: "monthly",
      nextBillingDate: "2026-05-01",
      autoPost: true,
      isFamilyPlan: true,
      familyMembers: [{ name: "Sam", email: "sam@example.com", share: 60 }],
    });
    expect(sub.name).toBe("Spotify");
    expect(() => validateSubscriptionEntry({ name: "S", cost: -1, billingCycle: "monthly", nextBillingDate: "2026-05-01" })).toThrow();

    const subPatch = validateSubscriptionPatch({ cost: 149, billingCycle: "yearly" });
    expect(subPatch.cost).toBe(149);
    expect(() => validateSubscriptionPatch({})).toThrow();

    const customSub = validateSubscriptionEntry({
      name: "Jio Prepaid",
      cost: 299,
      billingCycle: "custom",
      customIntervalValue: 28,
      customIntervalUnit: "days",
      nextBillingDate: "2026-05-01",
    });
    expect(customSub.billingCycle).toBe("custom");
    expect(customSub.customIntervalValue).toBe(28);
    expect(customSub.customIntervalUnit).toBe("days");
    expect(() =>
      validateSubscriptionEntry({
        name: "Bad Custom",
        cost: 100,
        billingCycle: "custom",
        nextBillingDate: "2026-05-01",
      })
    ).toThrow();
    expect(() => validateSubscriptionPatch({ billingCycle: "custom" })).toThrow();
    const switchToMonthly = validateSubscriptionPatch({
      billingCycle: "monthly",
      customIntervalValue: null,
      customIntervalUnit: null,
    });
    expect(switchToMonthly.billingCycle).toBe("monthly");
    expect(switchToMonthly.customIntervalValue).toBeNull();
    expect(switchToMonthly.customIntervalUnit).toBeNull();

    const settings = validateSettingsPatch({
      currency: "$",
      salaryDay: 15,
      monthlySalary: 100000,
      additionalIncome: 5000,
      targetSavingsGoal: 25000,
      aiOptOut: false,
      theme: "dark",
      font: "inter",
      cardRadius: "md",
      cardShadow: "soft",
      emailSubscriptions: { expenses: true, portfolio: false, subscriptions: true },
    });
    expect(settings.currency).toBe("$");
    expect(() => validateSettingsPatch({ salaryDay: 99 })).toThrow();
    expect(() => validateSettingsPatch({})).toThrow();

    const assets = validatePortfolioAssets({
      assets: [{ id: "a1", name: "TCS", category: "equity", amount: 5000, investedAmount: 4000, createdAt: 1 }],
    });
    expect(assets).toHaveLength(1);
    expect(() => validatePortfolioAssets({ assets: "bad" })).toThrow();

    const assetPatch = validatePortfolioAssetPatch({ amount: 6000, isSold: true, soldPrice: 6000 });
    expect(assetPatch.amount).toBe(6000);
    expect(() => validatePortfolioAssetPatch({})).toThrow();
  });
});
