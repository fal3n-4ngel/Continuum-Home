import { create } from 'zustand';
import { Expense, Subscription, Friend, SharedSplit, FriendRequest } from "@/types";
import { safeLocalStorage } from "@/lib/utils/storage";

interface ExpensesState {
  expenses: Expense[];
  setExpenses: (expenses: Expense[]) => void;
  isFetchingExpenses: boolean;
  setIsFetchingExpenses: (is: boolean) => void;
  expensesLoaded: boolean;
  setExpensesLoaded: (loaded: boolean) => void;
  settingsLoaded: boolean;
  setSettingsLoaded: (loaded: boolean) => void;

  timeFilter: "7" | "30" | "90" | "salary" | "prev_salary" | "all";
  setTimeFilter: (f: "7" | "30" | "90" | "salary" | "prev_salary" | "all") => void;
  salaryDay: number;
  setSalaryDay: (d: number) => void;
  salaryLog: Record<string, { date: string; amount: number }>;
  setSalaryLog: (s: Record<string, { date: string; amount: number }>) => void;

  expenseTitle: string;
  setExpenseTitle: (s: string) => void;
  expenseAmount: string;
  setExpenseAmount: (s: string) => void;
  expenseCategory: string;
  setExpenseCategory: (s: string) => void;
  newCategoryInput: string;
  setNewCategoryInput: (s: string) => void;
  customCategories: string[];
  setCustomCategories: (cats: string[]) => void;
  expenseDate: string;
  setExpenseDate: (s: string) => void;
  expenseNotes: string;
  setExpenseNotes: (s: string) => void;
  expenseType: "expense" | "income";
  setExpenseType: (t: "expense" | "income") => void;
  expenseTags: string;
  setExpenseTags: (s: string) => void;
  isAddingExpense: boolean;
  setIsAddingExpense: (is: boolean) => void;

  expenseSearch: string;
  setExpenseSearch: (s: string) => void;
  ledgerCategoryFilter: string;
  setLedgerCategoryFilter: (s: string) => void;
  ledgerTypeFilter: "all" | "expense" | "income";
  setLedgerTypeFilter: (t: "all" | "expense" | "income") => void;
  ledgerTagFilter: string;
  setLedgerTagFilter: (s: string) => void;
  ledgerMinAmount: string;
  setLedgerMinAmount: (s: string) => void;
  ledgerMaxAmount: string;
  setLedgerMaxAmount: (s: string) => void;
  ledgerStartDate: string;
  setLedgerStartDate: (d: string) => void;
  ledgerEndDate: string;
  setLedgerEndDate: (d: string) => void;
  ledgerSortField: "date" | "amount" | "title" | "category";
  setLedgerSortField: (f: "date" | "amount" | "title" | "category") => void;
  ledgerSortDir: "asc" | "desc";
  setLedgerSortDir: (d: "asc" | "desc") => void;

  subscriptions: Subscription[];
  setSubscriptions: (subs: Subscription[]) => void;

  friends: Friend[];
  setFriends: (friends: Friend[]) => void;
  sharedSplits: SharedSplit[];
  setSharedSplits: (splits: SharedSplit[]) => void;
  friendRequests: FriendRequest[];
  setFriendRequests: (reqs: FriendRequest[]) => void;

  payCycle: any;
  setPayCycle: (p: any) => void;
  catBreakdown: Record<string, number>;
  setCatBreakdown: (c: Record<string, number>) => void;
  cycleHistoryRaw: any[];
  setCycleHistoryRaw: (c: any[]) => void;
}

export const useExpensesStore = create<ExpensesState>((set) => ({
  expenses: [],
  setExpenses: (expenses) => set({ expenses }),
  isFetchingExpenses: false,
  setIsFetchingExpenses: (is) => set({ isFetchingExpenses: is }),
  expensesLoaded: false,
  setExpensesLoaded: (loaded) => set({ expensesLoaded: loaded }),
  settingsLoaded: false,
  setSettingsLoaded: (loaded) => set({ settingsLoaded: loaded }),

  timeFilter: (safeLocalStorage.getItem("phub_time_filter") as any) || "all",
  setTimeFilter: (timeFilter) => {
    safeLocalStorage.setItem("phub_time_filter", timeFilter);
    set({ timeFilter });
  },
  salaryDay: (() => {
    const saved = parseInt(safeLocalStorage.getItem("phub_salary_day") || "", 10);
    return Number.isFinite(saved) && saved >= 1 && saved <= 28 ? saved : 1;
  })(),
  setSalaryDay: (salaryDay) => {
    safeLocalStorage.setItem("phub_salary_day", String(salaryDay));
    set({ salaryDay });
  },
  salaryLog: (() => {
    try {
      const saved = safeLocalStorage.getItem("phub_salary_log");
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  })(),
  setSalaryLog: (salaryLog) => {
    try {
      safeLocalStorage.setItem("phub_salary_log", JSON.stringify(salaryLog));
    } catch {}
    set({ salaryLog });
  },

  expenseTitle: "",
  setExpenseTitle: (expenseTitle) => set({ expenseTitle }),
  expenseAmount: "",
  setExpenseAmount: (expenseAmount) => set({ expenseAmount }),
  expenseCategory: "",
  setExpenseCategory: (expenseCategory) => set({ expenseCategory }),
  newCategoryInput: "",
  setNewCategoryInput: (newCategoryInput) => set({ newCategoryInput }),
  customCategories: [],
  setCustomCategories: (customCategories) => set({ customCategories }),
  expenseDate: "",
  setExpenseDate: (expenseDate) => set({ expenseDate }),
  expenseNotes: "",
  setExpenseNotes: (expenseNotes) => set({ expenseNotes }),
  expenseType: "expense",
  setExpenseType: (expenseType) => set({ expenseType }),
  expenseTags: "",
  setExpenseTags: (expenseTags) => set({ expenseTags }),
  isAddingExpense: false,
  setIsAddingExpense: (isAddingExpense) => set({ isAddingExpense }),

  expenseSearch: "",
  setExpenseSearch: (expenseSearch) => set({ expenseSearch }),
  ledgerCategoryFilter: "",
  setLedgerCategoryFilter: (ledgerCategoryFilter) => set({ ledgerCategoryFilter }),
  ledgerTypeFilter: "all",
  setLedgerTypeFilter: (ledgerTypeFilter) => set({ ledgerTypeFilter }),
  ledgerTagFilter: "",
  setLedgerTagFilter: (ledgerTagFilter) => set({ ledgerTagFilter }),
  ledgerMinAmount: "",
  setLedgerMinAmount: (ledgerMinAmount) => set({ ledgerMinAmount }),
  ledgerMaxAmount: "",
  setLedgerMaxAmount: (ledgerMaxAmount) => set({ ledgerMaxAmount }),
  ledgerStartDate: "",
  setLedgerStartDate: (ledgerStartDate) => set({ ledgerStartDate }),
  ledgerEndDate: "",
  setLedgerEndDate: (ledgerEndDate) => set({ ledgerEndDate }),
  ledgerSortField: "date",
  setLedgerSortField: (ledgerSortField) => set({ ledgerSortField }),
  ledgerSortDir: "desc",
  setLedgerSortDir: (ledgerSortDir) => set({ ledgerSortDir }),

  subscriptions: [],
  setSubscriptions: (subscriptions) => set({ subscriptions }),

  friends: [],
  setFriends: (friends) => set({ friends }),
  sharedSplits: [],
  setSharedSplits: (sharedSplits) => set({ sharedSplits }),
  friendRequests: [],
  setFriendRequests: (friendRequests) => set({ friendRequests }),

  payCycle: { startStr: "", endStr: "", subMonthlyCost: 0 },
  setPayCycle: (payCycle) => set({ payCycle }),
  catBreakdown: {},
  setCatBreakdown: (catBreakdown) => set({ catBreakdown }),
  cycleHistoryRaw: [],
  setCycleHistoryRaw: (cycleHistoryRaw) => set({ cycleHistoryRaw }),
}));
