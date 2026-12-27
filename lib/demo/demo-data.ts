import type {
  ExpenseRecord,
  FirebaseUser,
  FriendRecord,
  InvestmentAsset,
  SharedSplit,
  SharedSubscription,
  Subscription,
  WatchlistItem,
} from "@/types";
import { toLocalDateStr } from "@/lib/utils";

export const DEMO_USER: FirebaseUser = {
  uid: "demo-user",
  email: "alex.rivera@continuum.demo",
  displayName: "Alex Rivera",
  photoURL: null,
  idToken: "demo-token",
};

export interface DemoSettings {
  currency: string;
  timeFilter: "7" | "30" | "90" | "salary" | "prev_salary" | "all";
  salaryDay: number;
  monthlySalary: number;
  additionalIncome: number;
  targetSavingsGoal: number;
  isPro: boolean;
  aiOptOut: boolean;
  lastSeenRelease: string;
  emailSubscriptions: {
    expenses: boolean;
    portfolio: boolean;
    subscriptions: boolean;
  };
  reconciliations: Record<string, number>;
  salaryLog: Record<string, { date: string; amount: number }>;
  integrations: {
    anilist: null;
    trakt: null;
    letterboxd: null;
    goodreads: null;
  };
}

export interface DemoState {
  expenses: ExpenseRecord[];
  subscriptions: Subscription[];
  sharedSubscriptions: SharedSubscription[];
  investments: InvestmentAsset[];
  watchlist: WatchlistItem[];
  friends: FriendRecord[];
  sharedSplits: SharedSplit[];
  friendRequests: never[];
  settings: DemoSettings;
}

function daysAgoDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return toLocalDateStr(d);
}

function daysAgoTs(days: number): number {
  return Date.now() - days * 86_400_000;
}

function daysFromNowDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return toLocalDateStr(d);
}

function monthKey(monthsAgo: number, salaryDay = 1): string {
  const d = new Date();
  d.setMonth(d.getMonth() - monthsAgo);
  d.setDate(salaryDay);
  return toLocalDateStr(d);
}

export function createInitialDemoState(): DemoState {
  const now = Date.now();

  const friends: FriendRecord[] = [
    {
      id: "friend-maya",
      name: "Maya Lin",
      email: "maya.lin@continuum.demo",
      isContinuumUser: true,
      connectionStatus: "connected",
      photoURL: null,
      createdAt: daysAgoTs(90),
    },
    {
      id: "friend-jordan",
      name: "Jordan Patel",
      email: "jordan.patel@continuum.demo",
      isContinuumUser: true,
      connectionStatus: "connected",
      photoURL: null,
      createdAt: daysAgoTs(75),
    },
    {
      id: "friend-sam",
      name: "Samira Okafor",
      email: "samira@example.com",
      isContinuumUser: false,
      connectionStatus: "local",
      photoURL: null,
      createdAt: daysAgoTs(45),
    },
  ];

  const expenses: ExpenseRecord[] = [
    {
      id: "exp-1",
      title: "Whole Foods Market",
      amount: 94.6,
      category: "Groceries",
      date: daysAgoDate(0),
      notes: "Weekly produce, coffee beans & pantry staples",
      type: "expense",
      tags: ["food", "weekly"],
      createdAt: daysAgoTs(0),
    },
    {
      id: "exp-2",
      title: "Ramen & Izakaya Night",
      amount: 76.0,
      category: "Dining",
      date: daysAgoDate(1),
      notes: "Split dinner with Maya",
      type: "expense",
      tags: ["social", "dinner"],
      splits: [
        {
          label: "Maya Lin",
          amount: 38.0,
          friendId: "friend-maya",
          friendEmail: "maya.lin@continuum.demo",
          status: "open",
        },
      ],
      createdAt: daysAgoTs(1),
    },
    {
      id: "exp-3",
      title: "Metro Transit Monthly Pass",
      amount: 64.0,
      category: "Transport",
      date: daysAgoDate(2),
      notes: "Unlimited city rail & bus",
      type: "expense",
      tags: ["commute"],
      createdAt: daysAgoTs(2),
    },
    {
      id: "exp-4",
      title: "Blue Bottle Coffee",
      amount: 11.5,
      category: "Dining",
      date: daysAgoDate(3),
      notes: "Oat latte & croissant",
      type: "expense",
      tags: ["coffee"],
      createdAt: daysAgoTs(3),
    },
    {
      id: "exp-5",
      title: "ConEdison Electric & Gas",
      amount: 118.4,
      category: "Utilities",
      date: daysAgoDate(5),
      notes: "Monthly apartment utility bill",
      type: "expense",
      tags: ["home", "bills"],
      createdAt: daysAgoTs(5),
    },
    {
      id: "exp-6",
      title: "Freelance UI Architecture Review",
      amount: 650.0,
      category: "Income",
      date: daysAgoDate(6),
      notes: "Design systems consultation",
      type: "income",
      tags: ["freelance"],
      createdAt: daysAgoTs(6),
    },
    {
      id: "exp-7",
      title: "Apartment Rent",
      amount: 1850.0,
      category: "Housing",
      date: daysAgoDate(8),
      notes: "Monthly lease payment",
      type: "expense",
      tags: ["home", "fixed"],
      createdAt: daysAgoTs(8),
    },
    {
      id: "exp-8",
      title: "Weekend Cabin Groceries",
      amount: 132.0,
      category: "Groceries",
      date: daysAgoDate(11),
      notes: "Shared trip supplies with Jordan & Samira",
      type: "expense",
      tags: ["trip", "split"],
      splits: [
        {
          label: "Jordan Patel",
          amount: 44.0,
          friendId: "friend-jordan",
          friendEmail: "jordan.patel@continuum.demo",
          status: "open",
        },
        {
          label: "Samira Okafor",
          amount: 44.0,
          friendId: "friend-sam",
          status: "settled",
          settledAt: daysAgoTs(9),
          settledBy: "owner",
        },
      ],
      createdAt: daysAgoTs(11),
    },
    {
      id: "exp-9",
      title: "Uniqlo Merino Sweater",
      amount: 59.9,
      category: "Shopping",
      date: daysAgoDate(14),
      notes: "Winter layering",
      type: "expense",
      tags: ["apparel"],
      createdAt: daysAgoTs(14),
    },
    {
      id: "exp-10",
      title: "Trader Joe's",
      amount: 82.35,
      category: "Groceries",
      date: daysAgoDate(17),
      notes: "Snacks & frozen meals",
      type: "expense",
      tags: ["food"],
      createdAt: daysAgoTs(17),
    },
    {
      id: "exp-11",
      title: "Bouldering Gym Day Pass",
      amount: 32.0,
      category: "Health & Fitness",
      date: daysAgoDate(20),
      notes: "Climbing session with friends",
      type: "expense",
      tags: ["fitness"],
      createdAt: daysAgoTs(20),
    },
    {
      id: "exp-12",
      title: "Apartment Rent (Prev Cycle)",
      amount: 1850.0,
      category: "Housing",
      date: daysAgoDate(38),
      notes: "Monthly lease payment",
      type: "expense",
      tags: ["home", "fixed"],
      createdAt: daysAgoTs(38),
    },
    {
      id: "exp-13",
      title: "Whole Foods & Farmers Market",
      amount: 215.8,
      category: "Groceries",
      date: daysAgoDate(41),
      notes: "Bi-weekly groceries",
      type: "expense",
      tags: ["food"],
      createdAt: daysAgoTs(41),
    },
    {
      id: "exp-14",
      title: "Amtrak Weekend Ticket",
      amount: 98.0,
      category: "Travel",
      date: daysAgoDate(46),
      notes: "Round-trip regional rail",
      type: "expense",
      tags: ["travel"],
      createdAt: daysAgoTs(46),
    },
    {
      id: "exp-15",
      title: "Dental Checkup",
      amount: 110.0,
      category: "Health & Fitness",
      date: daysAgoDate(52),
      notes: "Routine cleaning copay",
      type: "expense",
      tags: ["health"],
      createdAt: daysAgoTs(52),
    },
    {
      id: "exp-16",
      title: "Apartment Rent (2 Months Ago)",
      amount: 1850.0,
      category: "Housing",
      date: daysAgoDate(68),
      notes: "Monthly lease payment",
      type: "expense",
      tags: ["home", "fixed"],
      createdAt: daysAgoTs(68),
    },
    {
      id: "exp-17",
      title: "Mechanical Keyboard Keycaps",
      amount: 89.0,
      category: "Shopping",
      date: daysAgoDate(72),
      notes: "PBT dye-sub set",
      type: "expense",
      tags: ["desk"],
      createdAt: daysAgoTs(72),
    },
  ];

  const subscriptions: Subscription[] = [
    {
      id: "sub-1",
      name: "Spotify Family",
      cost: 19.99,
      billingCycle: "monthly",
      nextBillingDate: daysFromNowDate(6),
      icon: "🎵",
      type: "expense",
      autoPost: true,
      category: "Subscriptions",
      isFamilyPlan: true,
      sendMemberEmails: false,
      familyMembers: [
        { name: "Maya Lin", email: "maya.lin@continuum.demo", share: 5.0, paidForCycle: daysFromNowDate(6).slice(0, 7) },
        { name: "Jordan Patel", email: "jordan.patel@continuum.demo", share: 5.0, paidForCycle: null },
      ],
      createdAt: daysAgoTs(120),
    },
    {
      id: "sub-2",
      name: "iCloud+ 2TB",
      cost: 9.99,
      billingCycle: "monthly",
      nextBillingDate: daysFromNowDate(12),
      icon: "☁️",
      type: "expense",
      autoPost: true,
      category: "Subscriptions",
      createdAt: daysAgoTs(180),
    },
    {
      id: "sub-3",
      name: "MUBI Cinema",
      cost: 14.99,
      billingCycle: "monthly",
      nextBillingDate: daysFromNowDate(18),
      icon: "🎬",
      type: "expense",
      autoPost: false,
      category: "Entertainment",
      createdAt: daysAgoTs(60),
    },
    {
      id: "sub-4",
      name: "Vercel Pro",
      cost: 20.0,
      billingCycle: "monthly",
      nextBillingDate: daysFromNowDate(4),
      icon: "▲",
      type: "expense",
      autoPost: true,
      category: "Software",
      createdAt: daysAgoTs(90),
    },
    {
      id: "sub-5",
      name: "1Password",
      cost: 35.88,
      billingCycle: "yearly",
      nextBillingDate: daysFromNowDate(64),
      icon: "🔐",
      type: "expense",
      autoPost: true,
      category: "Software",
      createdAt: daysAgoTs(300),
    },
  ];

  const sharedSubscriptions: SharedSubscription[] = [
    {
      id: "shared-sub-1",
      sourceKey: "maya-nyt",
      subscriptionId: "ext-nyt-1",
      ownerUid: "friend-maya",
      ownerEmail: "maya.lin@continuum.demo",
      name: "NYT All Access",
      icon: "📰",
      totalCost: 20.0,
      memberShare: 10.0,
      totalMembers: 2,
      billingCycle: "monthly",
      nextBillingDate: daysFromNowDate(9),
      paidForCycle: null,
      category: "Subscriptions",
      updatedAt: daysAgoTs(3),
    },
  ];

  const sharedSplits: SharedSplit[] = [
    {
      id: "split-1",
      ownerUid: "friend-maya",
      ownerEmail: "maya.lin@continuum.demo",
      ownerName: "Maya Lin",
      expenseId: "ext-exp-1",
      title: "Concert Tickets (2x)",
      totalAmount: 140.0,
      friendShare: 70.0,
      category: "Entertainment",
      date: daysAgoDate(4),
      status: "open",
      createdAt: daysAgoTs(4),
      updatedAt: daysAgoTs(4),
    },
  ];

  const investments: InvestmentAsset[] = [
    {
      id: "inv-1",
      name: "VOO (Vanguard S&P 500 ETF)",
      category: "equity",
      amount: 14820,
      investedAmount: 12200,
      quantity: 28.5,
      buyPrice: 428.07,
      currentPrice: 520.0,
      previousClose: 516.4,
      notes: "Core long-term index position",
      createdAt: daysAgoTs(240),
    },
    {
      id: "inv-2",
      name: "AAPL (Apple Inc.)",
      category: "equity",
      amount: 6720,
      investedAmount: 5400,
      quantity: 30,
      buyPrice: 180.0,
      currentPrice: 224.0,
      previousClose: 221.8,
      notes: "Tech equity holding",
      createdAt: daysAgoTs(190),
    },
    {
      id: "inv-3",
      name: "BTC (Bitcoin)",
      category: "crypto",
      amount: 4650,
      investedAmount: 3500,
      quantity: 0.05,
      buyPrice: 70000,
      currentPrice: 93000,
      previousClose: 91800,
      notes: "Cold storage allocation",
      createdAt: daysAgoTs(150),
    },
    {
      id: "inv-4",
      name: "High-Yield Treasury FD",
      category: "fixed_deposit",
      amount: 10420,
      investedAmount: 10000,
      interestRate: 4.85,
      startDate: daysAgoDate(280),
      maturityDate: daysFromNowDate(85),
      compounding: "quarterly",
      notes: "Emergency reserve ladder",
      createdAt: daysAgoTs(280),
    },
    {
      id: "inv-5",
      name: "GLD (SPDR Gold Shares)",
      category: "gold",
      amount: 2640,
      investedAmount: 2250,
      quantity: 11,
      buyPrice: 204.55,
      currentPrice: 240.0,
      previousClose: 238.9,
      notes: "Inflation hedge",
      createdAt: daysAgoTs(110),
    },
  ];

  const watchlist: WatchlistItem[] = [
    {
      id: "media-1",
      title: "Severance",
      type: "show",
      status: "watching",
      progress: 7,
      totalEpisodes: 10,
      rating: 9.5,
      coverImage: null,
      year: 2022,
      updatedAt: daysAgoTs(1),
      createdAt: daysAgoTs(20),
    },
    {
      id: "media-2",
      title: "Dune: Part Two",
      type: "movie",
      status: "completed",
      progress: 1,
      totalEpisodes: 1,
      rating: 9,
      coverImage: null,
      year: 2024,
      updatedAt: daysAgoTs(8),
      createdAt: daysAgoTs(30),
      completedAt: daysAgoTs(8),
    },
    {
      id: "media-3",
      title: "Frieren: Beyond Journey's End",
      type: "anime",
      status: "completed",
      progress: 28,
      totalEpisodes: 28,
      rating: 10,
      coverImage: null,
      year: 2023,
      updatedAt: daysAgoTs(15),
      createdAt: daysAgoTs(60),
      completedAt: daysAgoTs(15),
    },
    {
      id: "media-4",
      title: "Past Lives",
      type: "movie",
      status: "plan_to_watch",
      progress: 0,
      totalEpisodes: 1,
      rating: null,
      coverImage: null,
      year: 2023,
      updatedAt: daysAgoTs(5),
      createdAt: daysAgoTs(5),
    },
    {
      id: "media-5",
      title: "Designing Data-Intensive Applications",
      type: "book",
      status: "watching",
      progress: 340,
      totalEpisodes: 616,
      rating: 9.5,
      coverImage: null,
      year: 2017,
      updatedAt: daysAgoTs(2),
      createdAt: daysAgoTs(40),
    },
    {
      id: "media-6",
      title: "Project Hail Mary",
      type: "book",
      status: "completed",
      progress: 496,
      totalEpisodes: 496,
      rating: 9,
      coverImage: null,
      year: 2021,
      updatedAt: daysAgoTs(22),
      createdAt: daysAgoTs(50),
      completedAt: daysAgoTs(22),
    },
    {
      id: "media-7",
      title: "The Creative Act",
      type: "book",
      status: "plan_to_watch",
      progress: 0,
      totalEpisodes: 432,
      rating: null,
      coverImage: null,
      year: 2023,
      updatedAt: daysAgoTs(10),
      createdAt: daysAgoTs(10),
    },
  ];

  const salaryLog: Record<string, { date: string; amount: number }> = {
    [monthKey(0, 1)]: { date: monthKey(0, 1), amount: 5800 },
    [monthKey(1, 1)]: { date: monthKey(1, 1), amount: 5800 },
    [monthKey(2, 1)]: { date: monthKey(2, 1), amount: 5600 },
  };

  const settings: DemoSettings = {
    currency: "$",
    timeFilter: "all",
    salaryDay: 1,
    monthlySalary: 5800,
    additionalIncome: 450,
    targetSavingsGoal: 1800,
    isPro: true,
    aiOptOut: false,
    lastSeenRelease: "v2.0.0",
    emailSubscriptions: {
      expenses: true,
      portfolio: true,
      subscriptions: true,
    },
    reconciliations: {},
    salaryLog,
    integrations: {
      anilist: null,
      trakt: null,
      letterboxd: null,
      goodreads: null,
    },
  };

  void now;

  return {
    expenses,
    subscriptions,
    sharedSubscriptions,
    investments,
    watchlist,
    friends,
    sharedSplits,
    friendRequests: [],
    settings,
  };
}
