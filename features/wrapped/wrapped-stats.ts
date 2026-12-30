import { Expense, InvestmentAsset, MediaType, Subscription, WatchlistItem } from "@/types";
import { getAnnualEquivalentCost } from "@/lib/finance";

export interface WrappedCustomContent {
  introQuote?: string;
  spendQuote?: string;
  categoryQuote?: string;
  peakQuote?: string;
  screenQuote?: string;
  bookQuote?: string;
  mediaQuote?: string;
  personaTitle?: string;
  personaQuote?: string;
}

export interface WrappedMediaHighlight {
  title: string;
  type: MediaType;
  rating: number | null;
  coverImage: string | null;
  year: number | null;
  progress: number;
}

export interface WrappedStats2026 {
  year: number;
  totalSpent: number;
  totalIncome: number;
  txnCount: number;
  avgMonthlySpend: number;
  monthlyTotals: { month: string; total: number }[];
  peakMonth: { month: string; total: number } | null;
  topCategories: { name: string; total: number; pct: number }[];
  biggestExpense: { title: string; amount: number; date: string; category?: string } | null;
  activeSubCount: number;
  annualSubCost: number;
  investmentsCount: number;
  totalInvested: number;
  media: {
    movies: number;
    shows: number;
    anime: number;
    books: number;
    booksInProgress: number;
    screenInProgress: number;
    totalEpisodesWatched: number;
    totalBookProgress: number;
    avgRating: number | null;
    totalCompleted: number;
    totalLibrary: number;
    topScreen: WrappedMediaHighlight[];
    topBooks: WrappedMediaHighlight[];
    spotlightTitle: string | null;
  };
  totalTrackedMoments: number;
  persona: {
    title: string;
    quote: string;
  };
  hasData: boolean;
}

const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function isWrappedSeasonActive(now: Date = new Date()): boolean {
  const month = now.getMonth(); // 0-indexed: 11 = December
  const day = now.getDate();
  return month === 11 && day >= 24 && day <= 31;
}

function annualizeSubscriptionCost(sub: Subscription): number {
  return getAnnualEquivalentCost(Number(sub.cost) || 0, sub.billingCycle, sub.customIntervalValue, sub.customIntervalUnit);
}

function sortByRatingAndRecency(items: WatchlistItem[]): WatchlistItem[] {
  return [...items].sort((a, b) => {
    const rA = a.rating ?? -1;
    const rB = b.rating ?? -1;
    if (rB !== rA) return rB - rA;
    return (b.updatedAt || 0) - (a.updatedAt || 0);
  });
}

function toHighlight(item: WatchlistItem): WrappedMediaHighlight {
  return {
    title: item.title,
    type: item.type,
    rating: item.rating ?? null,
    coverImage: item.coverImage ?? null,
    year: item.year ?? null,
    progress: item.progress || 0,
  };
}

function derivePersona(
  topCat: string | undefined,
  mediaTotal: number,
  annualSubCost: number,
  investmentsCount: number
): { title: string; quote: string } {
  const cat = (topCat || "").toLowerCase();
  if (investmentsCount >= 4) {
    return {
      title: "The Quiet Compounder",
      quote: "You tracked every rupee with intention and kept building for the long game.",
    };
  }
  if (cat.includes("food") || cat.includes("dining") || cat.includes("grocer")) {
    return {
      title: "The Culinary Explorer",
      quote: "Good meals and shared tables defined your 2026 — every ledger entry tells a story.",
    };
  }
  if (cat.includes("travel") || cat.includes("transport")) {
    return {
      title: "The Restless Navigator",
      quote: "Always in motion — 2026 was measured in miles, commutes, and new horizons.",
    };
  }
  if (mediaTotal >= 15) {
    return {
      title: "The Midnight Curator",
      quote: "Stories on screen and page kept your evenings rich while your finances stayed sharp.",
    };
  }
  if (annualSubCost > 0) {
    return {
      title: "The Systems Architect",
      quote: "Structured, deliberate, and tuned — your personal stack ran like clockwork in 2026.",
    };
  }
  return {
    title: "The Mindful Minimalist",
    quote: "Calm, intentional, and in control — you turned everyday tracking into clarity.",
  };
}

export function computeWrapped2026(params: {
  expenses: Expense[];
  subscriptions: Subscription[];
  investments: InvestmentAsset[];
  watchlist: WatchlistItem[];
}): WrappedStats2026 {
  const year = 2026;
  const yearPrefix = `${year}-`;

  const yearExpenses = (params.expenses || []).filter(
    (e) => typeof e.date === "string" && e.date.startsWith(yearPrefix)
  );
  const sourceExpenses = yearExpenses.length > 0 ? yearExpenses : (params.expenses || []);

  const spendRows = sourceExpenses.filter(
    (e) => e.type !== "income" && !e.tags?.includes("split-settled")
  );
  const incomeRows = sourceExpenses.filter((e) => e.type === "income");

  const totalSpent = spendRows.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const totalIncome = incomeRows.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

  const monthlyBuckets = new Array<number>(12).fill(0);
  const catMap: Record<string, number> = {};
  let biggestExpense: WrappedStats2026["biggestExpense"] = null;

  for (const exp of spendRows) {
    const amt = Number(exp.amount) || 0;
    const parts = (exp.date || "").split("-");
    const monthIdx = parts.length >= 2 ? Number.parseInt(parts[1], 10) - 1 : -1;
    if (monthIdx >= 0 && monthIdx < 12) {
      monthlyBuckets[monthIdx] += amt;
    }

    const cat = (exp.category || "Other").trim() || "Other";
    catMap[cat] = (catMap[cat] || 0) + amt;

    if (!biggestExpense || amt > biggestExpense.amount) {
      biggestExpense = {
        title: exp.title || "Untitled",
        amount: amt,
        date: exp.date || "",
        category: exp.category || undefined,
      };
    }
  }

  const monthlyTotals = MONTH_LABELS.map((month, idx) => ({
    month,
    total: monthlyBuckets[idx],
  }));

  const activeMonths = monthlyBuckets.filter((v) => v > 0).length || 1;
  const avgMonthlySpend = Math.round(totalSpent / activeMonths);

  const peakMonth = monthlyTotals.reduce<{ month: string; total: number } | null>(
    (best, cur) => (cur.total > (best?.total || 0) ? cur : best),
    null
  );

  const topCategories = Object.entries(catMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name, total]) => ({
      name,
      total,
      pct: totalSpent > 0 ? Math.round((total / totalSpent) * 100) : 0,
    }));

  const activeSubs = params.subscriptions || [];
  const annualSubCost = Math.round(
    activeSubs.reduce((sum, s) => sum + annualizeSubscriptionCost(s), 0)
  );

  const activeInv = params.investments || [];
  const totalInvested = Math.round(
    activeInv.reduce((sum, inv) => sum + (Number(inv.amount) || 0), 0)
  );

  const allWatchlist = params.watchlist || [];
  const completed = allWatchlist.filter((w) => w.status === "completed");
  const movies = completed.filter((w) => w.type === "movie").length;
  const shows = completed.filter((w) => w.type === "show").length;
  const anime = completed.filter((w) => w.type === "anime").length;
  const books = completed.filter((w) => w.type === "book").length;

  const booksInProgress = allWatchlist.filter((w) => w.type === "book" && w.status === "watching").length;
  const screenInProgress = allWatchlist.filter((w) => w.type !== "book" && w.status === "watching").length;

  const totalEpisodesWatched = allWatchlist
    .filter((w) => w.type === "show" || w.type === "anime")
    .reduce((sum, w) => sum + (Number(w.progress) || 0), 0);

  const totalBookProgress = allWatchlist
    .filter((w) => w.type === "book")
    .reduce((sum, w) => sum + (Number(w.progress) || 0), 0);

  const ratedItems = allWatchlist.filter((w) => typeof w.rating === "number" && w.rating > 0);
  const avgRating =
    ratedItems.length > 0
      ? Number((ratedItems.reduce((sum, w) => sum + (w.rating || 0), 0) / ratedItems.length).toFixed(1))
      : null;

  const screenCompleted = sortByRatingAndRecency(completed.filter((w) => w.type !== "book"));
  const screenFallback = sortByRatingAndRecency(allWatchlist.filter((w) => w.type !== "book"));
  const topScreen = (screenCompleted.length > 0 ? screenCompleted : screenFallback).slice(0, 3).map(toHighlight);

  const booksCompleted = sortByRatingAndRecency(completed.filter((w) => w.type === "book"));
  const booksFallback = sortByRatingAndRecency(allWatchlist.filter((w) => w.type === "book"));
  const topBooks = (booksCompleted.length > 0 ? booksCompleted : booksFallback).slice(0, 3).map(toHighlight);

  const spotlightItem =
    completed.find((w) => typeof w.rating === "number" && w.rating >= 8) ||
    completed[0] ||
    allWatchlist[0] ||
    null;

  const totalTrackedMoments =
    spendRows.length + incomeRows.length + allWatchlist.length + activeInv.length + activeSubs.length;

  const persona = derivePersona(
    topCategories[0]?.name,
    completed.length,
    annualSubCost,
    activeInv.length
  );

  return {
    year,
    totalSpent: Math.round(totalSpent),
    totalIncome: Math.round(totalIncome),
    txnCount: spendRows.length,
    avgMonthlySpend,
    monthlyTotals,
    peakMonth,
    topCategories,
    biggestExpense,
    activeSubCount: activeSubs.length,
    annualSubCost,
    investmentsCount: activeInv.length,
    totalInvested,
    media: {
      movies,
      shows,
      anime,
      books,
      booksInProgress,
      screenInProgress,
      totalEpisodesWatched,
      totalBookProgress,
      avgRating,
      totalCompleted: completed.length,
      totalLibrary: allWatchlist.length,
      topScreen,
      topBooks,
      spotlightTitle: spotlightItem?.title || null,
    },
    totalTrackedMoments,
    persona,
    hasData: totalTrackedMoments > 0,
  };
}
