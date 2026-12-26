import { describe, it, expect } from "vitest";
import { computeWrapped2026, isWrappedSeasonActive } from "@/features/wrapped/wrapped-stats";

describe("isWrappedSeasonActive", () => {
  it("is active only Dec 24–31", () => {
    expect(isWrappedSeasonActive(new Date(2026, 11, 24))).toBe(true);
    expect(isWrappedSeasonActive(new Date(2026, 11, 31))).toBe(true);
    expect(isWrappedSeasonActive(new Date(2026, 11, 23))).toBe(false);
    expect(isWrappedSeasonActive(new Date(2026, 10, 25))).toBe(false);
  });
});

describe("computeWrapped2026", () => {
  it("computes full wrapped stats across expenses, subs, investments, and media", () => {
    const stats = computeWrapped2026({
      expenses: [
        { id: "1", title: "Dinner", amount: 1200, category: "Food", date: "2026-03-10", notes: null, createdAt: 1 },
        { id: "2", title: "Flight", amount: 5000, category: "Travel", date: "2026-03-15", notes: null, createdAt: 2 },
        { id: "3", title: "Salary", amount: 50000, category: "Income", type: "income", date: "2026-03-01", notes: null, createdAt: 3 },
        { id: "4", title: "Settled", amount: 300, category: "Food", tags: ["split-settled"], date: "2026-03-16", notes: null, createdAt: 4 },
      ],
      subscriptions: [
        { id: "s1", name: "Cloud", cost: 100, billingCycle: "monthly", nextBillingDate: "2026-04-01", icon: null, createdAt: 1 },
        { id: "s2", name: "Prime", cost: 1499, billingCycle: "yearly", nextBillingDate: "2026-06-01", icon: null, createdAt: 2 },
      ],
      investments: [
        { id: "i1", name: "A", category: "equity", amount: 1000, investedAmount: 900, createdAt: 1 },
        { id: "i2", name: "B", category: "equity", amount: 2000, investedAmount: 1800, createdAt: 2 },
        { id: "i3", name: "C", category: "equity", amount: 3000, investedAmount: 2700, createdAt: 3 },
        { id: "i4", name: "D", category: "equity", amount: 4000, investedAmount: 3600, createdAt: 4 },
      ],
      watchlist: [
        { id: "w1", title: "Dune", type: "movie", status: "completed", rating: 9, year: 2024, progress: 1, totalEpisodes: null, coverImage: "https://x/1.jpg", updatedAt: 10, createdAt: 1 },
        { id: "w2", title: "Severance", type: "show", status: "watching", rating: 8, year: 2022, progress: 9, totalEpisodes: null, coverImage: null, updatedAt: 20, createdAt: 2 },
        { id: "w3", title: "Frieren", type: "anime", status: "completed", rating: 10, year: 2023, progress: 28, totalEpisodes: null, coverImage: null, updatedAt: 30, createdAt: 3 },
        { id: "w4", title: "Project Hail Mary", type: "book", status: "completed", rating: 9, year: 2021, progress: 496, totalEpisodes: null, coverImage: null, updatedAt: 40, createdAt: 4 },
        { id: "w5", title: "Reading Now", type: "book", status: "watching", progress: 50, totalEpisodes: null, rating: null, coverImage: null, year: null, updatedAt: 5, createdAt: 5 },
      ],
    });

    expect(stats.hasData).toBe(true);
    expect(stats.totalSpent).toBe(6200);
    expect(stats.totalIncome).toBe(50000);
    expect(stats.biggestExpense?.title).toBe("Flight");
    expect(stats.peakMonth).toEqual({ month: "Mar", total: 6200 });
    expect(stats.annualSubCost).toBe(2699);
    expect(stats.totalInvested).toBe(10000);
    expect(stats.persona.title).toBe("The Quiet Compounder");
    expect(stats.media.movies).toBe(1);
    expect(stats.media.anime).toBe(1);
    expect(stats.media.books).toBe(1);
    expect(stats.media.booksInProgress).toBe(1);
    expect(stats.media.screenInProgress).toBe(1);
    expect(stats.media.totalEpisodesWatched).toBe(37);
    expect(stats.media.totalBookProgress).toBe(546);
    expect(stats.media.avgRating).toBe(9);
    expect(stats.media.spotlightTitle).toBe("Dune");
  });

  it("derives each persona branch and handles empty data", () => {
    const empty = computeWrapped2026({ expenses: [], subscriptions: [], investments: [], watchlist: [] });
    expect(empty.hasData).toBe(false);
    expect(empty.persona.title).toBe("The Mindful Minimalist");

    const foodie = computeWrapped2026({
      expenses: [{ id: "1", title: "Lunch", amount: 500, category: "Food & Dining", date: "2025-12-01", notes: null, createdAt: 1 }],
      subscriptions: [],
      investments: [],
      watchlist: [],
    });
    expect(foodie.persona.title).toBe("The Culinary Explorer");

    const traveler = computeWrapped2026({
      expenses: [{ id: "1", title: "Cab", amount: 500, category: "Travel", date: "2026-01-01", notes: null, createdAt: 1 }],
      subscriptions: [],
      investments: [],
      watchlist: [],
    });
    expect(traveler.persona.title).toBe("The Restless Navigator");

    const curator = computeWrapped2026({
      expenses: [],
      subscriptions: [],
      investments: [],
      watchlist: Array.from({ length: 15 }, (_, i) => ({
        id: `m${i}`,
        title: `Movie ${i}`,
        type: "movie" as const,
        status: "completed" as const,
        progress: 1,
        totalEpisodes: null,
        rating: null,
        coverImage: null,
        year: null,
        updatedAt: 1,
        createdAt: 1,
      })),
    });
    expect(curator.persona.title).toBe("The Midnight Curator");

    const architect = computeWrapped2026({
      expenses: [],
      subscriptions: [{ id: "s", name: "Sub", cost: 50, billingCycle: "monthly", nextBillingDate: "2026-01-01", icon: null, createdAt: 1 }],
      investments: [],
      watchlist: [],
    });
    expect(architect.persona.title).toBe("The Systems Architect");
  });
});
