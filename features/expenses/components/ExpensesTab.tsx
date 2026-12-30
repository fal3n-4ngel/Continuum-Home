import React from "react";
import { createPortal } from "react-dom";
import Papa from "papaparse";
import { AnimatePresence, m } from "framer-motion";
import { ChevronRight, Pencil, Trash2, Users, CheckCircle2, Clock, X, Receipt, Repeat, Split, BarChart2, TrendingUp, SlidersHorizontal, Sparkles } from "lucide-react";
import { CurrencySymbol, Expense, Subscription } from "@/types";
import { convertCurrency } from "@/lib/finance";
import { CurrencySelector } from "@/components/ui/CurrencySelector";
import { advanceBillingDate, downloadCsv, getAuthHeaders, resolvePayCycle, toLocalDateStr } from "@/lib/utils";

import { useExpensesStore } from "@/lib/stores/expenses-store";
import { useFriendsStore } from "@/lib/stores/friends-store";
import { FriendPicker } from "@/features/friends";
import { useUiStore } from "@/lib/stores/ui-store";
import { useAuthStore } from "@/lib/stores/auth-store";
import { useTheme } from "@/lib/theme/use-theme";
import { getThemeCategoryColor } from "@/lib/theme/themes";

import { ExpenseRow } from "./ExpenseRow";
import { ExpenseLedgerControls } from "./ExpenseLedgerControls";
import { EditExpenseModal } from "./EditExpenseModal";
import { filterExpensesBase, filterExpenses, calculateDailyTrend, isRecurringExpense } from "../lib/filtering";
import { ThemedSelect } from "@/components/ui/ThemedSelect";
import { ThemedDatePicker } from "@/components/ui/ThemedDatePicker";

interface ExpensesTabProps {
  className?: string;
  onOpenWrapped?: () => void;
}

const LABEL_MONO = "font-mono text-[10.5px] font-semibold tracking-[0.06em] text-text-secondary uppercase";
const BENTO_CARD = "rounded-card border border-border-subtle bg-bg-card p-5 md:p-6 shadow-subtle";
const BTN_PRIMARY = "cursor-pointer rounded-full border border-text-primary bg-text-primary px-4 py-2 text-[13px] font-semibold text-bg-primary transition-transform duration-100 ease-out hover:opacity-90 active:scale-[0.97] dark:border-zinc-200 dark:bg-zinc-200 dark:text-zinc-950";
const BTN_SECONDARY = "cursor-pointer rounded-md border border-border-subtle bg-transparent text-[13px] font-medium text-text-primary transition-transform duration-100 ease-out hover:bg-bg-primary active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50";
const INPUT_CLASS = "rounded-lg border border-border-subtle bg-bg-card px-3 py-2 text-base md:text-[13px] text-text-primary outline-none transition-all duration-200 focus:border-border-hover focus:shadow-focus";
const LEDGER_TH = "border-b border-border-subtle bg-bg-card px-3 max-md:px-2 py-2.5 font-mono text-[11px] max-md:text-[10px] font-semibold tracking-[0.5px] text-text-muted uppercase whitespace-nowrap";
const LEDGER_TD = "border-b border-border-subtle px-3 py-3 align-middle text-[13px] text-text-primary";

const normalizeCsvDate = (dateStr: string): string => {
  const clean = dateStr.trim();
  if (!clean) return "";

  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;

  const dmy = clean.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    const d = dmy[1].padStart(2, "0");
    const m = dmy[2].padStart(2, "0");
    const y = dmy[3];
    return `${y}-${m}-${d}`;
  }

  const ymd = clean.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
  if (ymd) {
    const y = ymd[1];
    const m = ymd[2].padStart(2, "0");
    const d = ymd[3].padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  try {
    const d = new Date(clean);
    if (!Number.isNaN(d.getTime())) {
      const yStr = d.getFullYear();
      const mStr = String(d.getMonth() + 1).padStart(2, "0");
      const dStr = String(d.getDate()).padStart(2, "0");
      return `${yStr}-${mStr}-${dStr}`;
    }
  } catch {}

  return "";
};

const tabPillClass = (active: boolean) =>
  `cursor-pointer whitespace-nowrap rounded-full px-3.5 max-md:px-2.5 py-1.5 text-xs font-semibold transition-all duration-200 ${
    active
      ? "bg-bg-card text-text-primary shadow-xs border border-border-subtle/70 dark:bg-white/10"
      : "border border-transparent bg-transparent text-text-secondary hover:text-text-primary"
  }`;

const chartPillClass = (active: boolean) =>
  `cursor-pointer whitespace-nowrap rounded-full px-3 py-1 text-[11px] font-semibold transition-all duration-200 ${
    active
      ? "bg-bg-card text-text-primary shadow-xs border border-border-subtle/70 dark:bg-white/10"
      : "border border-transparent bg-transparent text-text-secondary hover:text-text-primary"
  }`;


const isSubscriptionPaidInLedger = (sub: Subscription, expenses: Expense[], fxRates?: Record<string, number>) => {
  if (!sub.nextBillingDate || !expenses) return false;
  const parts = sub.nextBillingDate.split("-").map(Number);
  if (parts.length !== 3) return false;
  const sYear = parts[0];
  const sMonth = parts[1];

  return expenses.some((exp) => {
    if (!exp.date) return false;
    const expParts = exp.date.split("-").map(Number);
    if (expParts.length !== 3) return false;
    const eYear = expParts[0];
    const eMonth = expParts[1];

    const sameMonth = eYear === sYear && eMonth === sMonth;
    const sameYear = eYear === sYear;

    const dateMatch = sub.billingCycle === "monthly" ? sameMonth : sameYear;
    if (!dateMatch) return false;

    const expTitle = exp.title.toLowerCase().trim();
    const subName = sub.name.toLowerCase().trim();
    const nameMatch = expTitle.includes(subName) || subName.includes(expTitle) ||
                      (subName.includes("rent") && expTitle.includes("rent"));

    const expAmtInr = convertCurrency(exp.amount || 0, exp.currency, "₹", fxRates);
    const subCostInr = convertCurrency(sub.cost, sub.currency, "₹", fxRates);
    const amtMatch = Math.abs(expAmtInr - subCostInr) < (subCostInr * 0.1) || expAmtInr === subCostInr;

    return nameMatch && amtMatch;
  });
};

export const ExpensesTab: React.FC<ExpensesTabProps> = ({ onOpenWrapped }) => {
  "use no memo";
  const {
    currency, setCurrency, fxRates, expenseTab, setExpenseTab, activeChart, setActiveChart, triggerConfirm
  } = useUiStore();
  const [expenseCurrency, setExpenseCurrency] = React.useState<CurrencySymbol | null>(null);
  const {
    timeFilter, setTimeFilter, salaryDay, setSalaryDay, salaryLog,
    expenseTitle, setExpenseTitle, expenseAmount, setExpenseAmount,
    expenseCategory, setExpenseCategory, newCategoryInput, setNewCategoryInput,
    customCategories, setCustomCategories, expenseDate, setExpenseDate,
    expenseNotes, setExpenseNotes, expenseType, setExpenseType, expenseTags, setExpenseTags,
    isAddingExpense, expenseSearch, setExpenseSearch,
    ledgerCategoryFilter, setLedgerCategoryFilter, ledgerTypeFilter, ledgerTagFilter, ledgerMinAmount, setLedgerMinAmount,
    ledgerMaxAmount, setLedgerMaxAmount, ledgerStartDate, setLedgerStartDate, ledgerEndDate, setLedgerEndDate,
    ledgerSortField, setLedgerSortField,
    ledgerSortDir, setLedgerSortDir, isFetchingExpenses, setIsFetchingExpenses, setExpensesLoaded, settingsLoaded,
    subscriptions, expenses, setExpenses, setIsAddingExpense, setSubscriptions, sharedSplits
  } = useExpensesStore();
  const { friends } = useFriendsStore();
  const openYouOweCount = sharedSplits.filter((s) => s.status === "open").length;
  const [selectedFriendIds, setSelectedFriendIds] = React.useState<string[]>([]);
  const [splitMode, setSplitMode] = React.useState<"equal" | "full">("equal");
  const { user } = useAuthStore();
  const { themeId } = useTheme();
  const isWaitingForPayCycle = !settingsLoaded && (timeFilter === "salary" || timeFilter === "prev_salary");
  const isLedgerLoading = (isFetchingExpenses && expenses.length === 0) || isWaitingForPayCycle;

  const getHeaders = React.useCallback(() => getAuthHeaders(user?.idToken), [user]);

  const fetchExpenses = React.useCallback(async () => {
    setIsFetchingExpenses(true);
    try {
      const res = await fetch("/api/expenses", { headers: getHeaders() });
      if (res.ok) setExpenses(await res.json());
    } catch (err) {
      console.error(err);
    } finally {
      setIsFetchingExpenses(false);
      setExpensesLoaded(true);
    }
  }, [getHeaders, setIsFetchingExpenses, setExpenses, setExpensesLoaded]);

  const handleTimeFilterChange = (val: "7" | "30" | "90" | "salary" | "prev_salary" | "all") => {
    setTimeFilter(val);
    if (user) {
      fetch("/api/settings", {
        method: "PATCH",
        headers: getHeaders(),
        body: JSON.stringify({ timeFilter: val }),
      }).catch((err) => console.error(err));
    }
  };

  const handleSalaryDayChange = (day: number) => {
    setSalaryDay(day);
    if (user) {
      fetch("/api/settings", {
        method: "PATCH",
        headers: getHeaders(),
        body: JSON.stringify({ salaryDay: day }),
      }).catch((err) => console.error(err));
    }
  };

  const [currentPage, setCurrentPage] = React.useState(1);
  const pageSize = 15;

  const [editingExpense, setEditingExpense] = React.useState<Expense | null>(null);
  const [expandedMobileExpenseId, setExpandedMobileExpenseId] = React.useState<string | null>(null);
  const [hoveredCategory, setHoveredCategory] = React.useState<string | null>(null);

  const [showMoreFields, setShowMoreFields] = React.useState(false);
  const [showMobileFilters, setShowMobileFilters] = React.useState(false);
  const [undoState, setUndoState] = React.useState<{
    id: string;
    title: string;
    snapshot: Expense[];
    timer: ReturnType<typeof setTimeout>;
  } | null>(null);

  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => {
    setMounted(true);
  }, []);

  const [showLogModal, setShowLogModal] = React.useState(false);
  const [pendingSubToPay, setPendingSubToPay] = React.useState<Subscription | null>(null);

  const [showImportResultModal, setShowImportResultModal] = React.useState(false);
  const [importResultText, setImportResultText] = React.useState("");
  const [isImporting, setIsImporting] = React.useState(false);

  const getLocalDateStr = () => {
    const d = new Date();
    const yStr = d.getFullYear();
    const mStr = String(d.getMonth() + 1).padStart(2, "0");
    const dStr = String(d.getDate()).padStart(2, "0");
    return `${yStr}-${mStr}-${dStr}`;
  };

  const handleExportCsv = () => {
    const headers = ["Description", "Category", "Date", "Amount", "Notes"];
    const rows = filteredExpenses.map((exp) => [
      exp.title,
      exp.category || "",
      exp.date || "",
      exp.amount,
      exp.notes || "",
    ]);

    const today = new Date();
    const stamp = `${today.getFullYear()}${(today.getMonth() + 1).toString().padStart(2, "0")}${today.getDate().toString().padStart(2, "0")}`;
    downloadCsv(`ledger_export_${stamp}.csv`, headers, rows);
  };

  const handleImportCsv = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const inputEl = e.target;
    setIsImporting(true);

    Papa.parse<Record<string, any>>(file, {
      header: true,
      skipEmptyLines: "greedy",
      transformHeader: (header) => header.trim(),
      complete: async (results) => {
        try {
          if (!results.data || results.data.length === 0) {
            throw new Error("CSV file is empty or contains no data rows");
          }

          const fields = results.meta.fields || (results.data[0] ? Object.keys(results.data[0]) : []);
          if (fields.length === 0) {
            throw new Error("CSV file must contain a header row and at least one data row");
          }

          let titleField = fields.find((f) => {
            const l = f.toLowerCase();
            return l.includes("title") || l.includes("description") || l.includes("desc") || l.includes("name") || l.includes("item");
          });
          let amountField = fields.find((f) => {
            const l = f.toLowerCase();
            return l.includes("amount") || l.includes("cost") || l.includes("price") || l.includes("value") || l.includes("amt");
          });
          let categoryField = fields.find((f) => {
            const l = f.toLowerCase();
            return l.includes("category") || l.includes("type") || l.includes("cat");
          });
          let dateField = fields.find((f) => {
            const l = f.toLowerCase();
            return l.includes("date") || l.includes("time") || l.includes("created");
          });
          let notesField = fields.find((f) => {
            const l = f.toLowerCase();
            return l.includes("notes") || l.includes("note") || l.includes("memo");
          });

          if (!titleField) titleField = fields[0];
          if (!amountField) amountField = fields.length > 1 ? fields[1] : fields[0];
          if (!categoryField) categoryField = fields.length > 2 ? fields[2] : undefined;
          if (!dateField) dateField = fields.length > 3 ? fields[3] : undefined;
          if (!notesField) notesField = fields.length > 4 ? fields[4] : undefined;

          const entries: any[] = [];

          for (const row of results.data) {
            const title = titleField ? String(row[titleField] ?? "").trim() : "";
            const rawAmount = amountField ? String(row[amountField] ?? "") : "0";
            const amtStr = rawAmount.replace(/[^\d\.]/g, "") || "0";
            const amount = Number.parseFloat(amtStr);

            if (!title || Number.isNaN(amount) || amount <= 0) continue;

            const category = categoryField && row[categoryField] ? String(row[categoryField]).trim() : "Other";

            let date = dateField && row[dateField] ? String(row[dateField]).trim() : "";
            date = normalizeCsvDate(date) || getLocalDateStr();

            const notes = notesField && row[notesField] ? String(row[notesField]).trim() : "";

            entries.push({
              title,
              amount,
              category: category || "Other",
              date,
              notes: notes || null,
            });
          }

          if (entries.length === 0) {
            throw new Error("No valid transactions found in the CSV. Make sure a description and a positive amount are provided.");
          }

          const added = await importExpensesBatch(entries);
          setImportResultText(`Successfully imported ${added} transactions into your ledger!`);
          setShowImportResultModal(true);
        } catch (err: any) {
          console.error(err);
          setImportResultText(`Import Failed: ${err.message || "An unexpected error occurred during CSV parsing."}`);
          setShowImportResultModal(true);
        } finally {
          setIsImporting(false);
          inputEl.value = "";
        }
      },
      error: (err) => {
        console.error(err);
        setImportResultText(`Import Failed: ${err.message || "An unexpected error occurred during CSV parsing."}`);
        setShowImportResultModal(true);
        setIsImporting(false);
        inputEl.value = "";
      },
    });
  };

  const upcomingSubscriptions = React.useMemo(() => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const sevenDaysFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    sevenDaysFromNow.setHours(23, 59, 59, 999);

    const parseDateOnly = (dateStr: string) => {
      const parts = dateStr.split("-");
      if (parts.length !== 3) return new Date();
      return new Date(Number.parseInt(parts[0]), Number.parseInt(parts[1]) - 1, Number.parseInt(parts[2]));
    };

    return (subscriptions || []).filter((sub) => {
      if (!sub.nextBillingDate) return false;
      const dueDate = parseDateOnly(sub.nextBillingDate);

      if (isSubscriptionPaidInLedger(sub, expenses)) {
        return false;
      }

      return dueDate >= now && dueDate <= sevenDaysFromNow;
    }).sort((a, b) => {
      const aDate = a.nextBillingDate ? parseDateOnly(a.nextBillingDate).getTime() : 0;
      const bDate = b.nextBillingDate ? parseDateOnly(b.nextBillingDate).getTime() : 0;
      return aDate - bDate;
    });
  }, [subscriptions, expenses]);

  const updateSubscription = async (id: string, updates: Partial<Subscription>) => {
    setSubscriptions(subscriptions.map((s) => (s.id === id ? { ...s, ...updates } : s)));
    try {
      await fetch(`/api/subscriptions/${id}`, { method: "PATCH", headers: getHeaders(), body: JSON.stringify(updates) });
    } catch (err) {
      console.error(err);
    }
  };

  React.useEffect(() => {
    if (!subscriptions || !expenses || !updateSubscription) return;

    const d = new Date();
    const yStr = d.getFullYear();
    const mStr = String(d.getMonth() + 1).padStart(2, "0");
    const dStr = String(d.getDate()).padStart(2, "0");
    const todayStr = `${yStr}-${mStr}-${dStr}`;

    subscriptions.forEach((sub) => {
      if (!sub.nextBillingDate) return;

      if (sub.nextBillingDate <= todayStr) {
        if (isSubscriptionPaidInLedger(sub, expenses, fxRates)) {
          const nextDate = advanceBillingDate(sub.nextBillingDate, sub.billingCycle, sub.customIntervalValue, sub.customIntervalUnit);
          void updateSubscription(sub.id, { nextBillingDate: nextDate });
        }
      }
    });
  }, [subscriptions, expenses]);

  const currentPayCycle = React.useMemo(() => {
    return resolvePayCycle(salaryDay, salaryLog);
  }, [salaryDay, salaryLog]);

  React.useEffect(() => {
    setCurrentPage(1);
  }, [timeFilter, salaryDay, currentPayCycle, expenseSearch, ledgerCategoryFilter, ledgerMinAmount, ledgerMaxAmount, ledgerStartDate, ledgerEndDate, ledgerSortField, ledgerSortDir]);

  const allCategories = React.useMemo(() => {
    const s = new Set<string>();
    expenses.forEach((e) => {
      if (e.category) s.add(e.category);
    });
    customCategories.forEach((c) => s.add(c));
    return Array.from(s).sort((a, b) => a.localeCompare(b));
  }, [expenses, customCategories]);

  const filteredExpensesBase = React.useMemo(() => {
    return filterExpensesBase(expenses, {
      timeFilter,
      currentPayCycle,
      search: expenseSearch,
      minAmount: ledgerMinAmount,
      maxAmount: ledgerMaxAmount,
      startDate: ledgerStartDate,
      endDate: ledgerEndDate,
    });
  }, [expenses, timeFilter, currentPayCycle, expenseSearch, ledgerMinAmount, ledgerMaxAmount, ledgerStartDate, ledgerEndDate]);

  const filteredExpenses = React.useMemo(() => {
    return filterExpenses(expenses, {
      timeFilter,
      currentPayCycle,
      search: expenseSearch,
      minAmount: ledgerMinAmount,
      maxAmount: ledgerMaxAmount,
      category: ledgerCategoryFilter,
      tag: ledgerTagFilter,
      entryType: ledgerTypeFilter,
      startDate: ledgerStartDate,
      endDate: ledgerEndDate,
      sortField: ledgerSortField,
      sortDir: ledgerSortDir,
    });
  }, [expenses, timeFilter, currentPayCycle, expenseSearch, ledgerMinAmount, ledgerMaxAmount, ledgerCategoryFilter, ledgerTagFilter, ledgerTypeFilter, ledgerStartDate, ledgerEndDate, ledgerSortField, ledgerSortDir]);

  const totalSpent = React.useMemo(
    () =>
      filteredExpensesBase
        .filter((e) => e.type !== "income")
        .reduce((sum, e) => sum + convertCurrency(e.amount || 0, e.currency, currency, fxRates), 0),
    [filteredExpensesBase, currency, fxRates]
  );

  const totalIncome = React.useMemo(
    () =>
      filteredExpensesBase
        .filter((e) => e.type === "income")
        .reduce((sum, e) => sum + convertCurrency(e.amount || 0, e.currency, currency, fxRates), 0),
    [filteredExpensesBase, currency, fxRates]
  );

  const catBreakdown = React.useMemo(() => {
    const breakdown: Record<string, number> = {};
    filteredExpenses.forEach((e) => {
      if (e.type === "income") return;
      const cat = e.category || "Uncategorized";
      breakdown[cat] = (breakdown[cat] || 0) + convertCurrency(e.amount || 0, e.currency, currency, fxRates);
    });
    return Object.fromEntries(Object.entries(breakdown).sort(([, a], [, b]) => b - a));
  }, [filteredExpenses, currency, fxRates]);

  const chartCatBreakdown = React.useMemo(() => {
    const breakdown: Record<string, number> = {};
    filteredExpensesBase.forEach((e) => {
      if (e.type === "income") return;
      const cat = e.category || "Uncategorized";
      breakdown[cat] = (breakdown[cat] || 0) + convertCurrency(e.amount || 0, e.currency, currency, fxRates);
    });
    return Object.fromEntries(Object.entries(breakdown).sort(([, a], [, b]) => b - a));
  }, [filteredExpensesBase, currency, fxRates]);

  const dailyTrendExpenses = React.useMemo(() => {
    return filteredExpenses
      .filter((e) => !isRecurringExpense(e, subscriptions))
      .map((e) => ({
        ...e,
        amount: convertCurrency(e.amount || 0, e.currency, currency, fxRates),
      }));
  }, [filteredExpenses, subscriptions, currency, fxRates]);

  const dailyTrend = React.useMemo(() => {
    return calculateDailyTrend(dailyTrendExpenses, {
      timeFilter,
      currentPayCycle,
      startDate: ledgerStartDate,
      endDate: ledgerEndDate,
    });
  }, [dailyTrendExpenses, timeFilter, currentPayCycle, ledgerStartDate, ledgerEndDate]);

  const maxDailyAmt = React.useMemo(() => {
    return Math.max(...dailyTrend.map(([, total]) => total), 1);
  }, [dailyTrend]);

  const largestItem = React.useMemo(() => {
    const onlyExpenses = filteredExpensesBase.filter((e) => e.type !== "income");
    if (onlyExpenses.length === 0) return null;
    return onlyExpenses.reduce(
      (max, e) =>
        convertCurrency(e.amount || 0, e.currency, currency, fxRates) >
        convertCurrency(max.amount || 0, max.currency, currency, fxRates)
          ? e
          : max,
      onlyExpenses[0]
    );
  }, [filteredExpensesBase, currency, fxRates]);
  const largestCharge = largestItem
    ? convertCurrency(largestItem.amount || 0, largestItem.currency, currency, fxRates)
    : 0;

  const addExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expenseTitle.trim() || !expenseAmount) return;
    setIsAddingExpense(true);
    try {
      const parsedTags = expenseTags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 20);
      const parsedAmount = Number.parseFloat(expenseAmount);
      const selectedFriends = friends.filter((f) => selectedFriendIds.includes(f.id));
      const friendSplits =
        expenseType === "expense" && selectedFriends.length > 0 && Number.isFinite(parsedAmount) && parsedAmount > 0
          ? selectedFriends.map((f) => {
              const divisor = splitMode === "equal" ? selectedFriends.length + 1 : selectedFriends.length;
              return {
                label: f.name,
                amount: Number((parsedAmount / divisor).toFixed(2)),
                friendId: f.id,
                friendEmail: f.email || null,
                status: "open" as const,
              };
            })
          : [];

      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          title: expenseTitle.trim(),
          amount: parsedAmount,
          currency: expenseCurrency ?? (currency as CurrencySymbol),
          category: expenseCategory || null,
          date: expenseDate || toLocalDateStr(new Date()),
          notes: expenseNotes.trim() || null,
          type: expenseType,
          ...(parsedTags.length > 0 ? { tags: parsedTags } : {}),
          ...(friendSplits.length > 0 ? { splits: friendSplits } : {}),
        }),
      });
      if (res.ok) {
        setExpenseTitle("");
        setExpenseAmount("");
        setExpenseCurrency(null);
        setExpenseCategory("");
        setExpenseNotes("");
        setExpenseTags("");
        setSelectedFriendIds([]);
        void fetchExpenses();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsAddingExpense(false);
    }
  };

  const deleteExpense = (id: string) => {
    const target = expenses.find((e) => e.id === id);
    if (!target) return;
    if (undoState) {
      clearTimeout(undoState.timer);
      fetch(`/api/expenses/${undoState.id}`, { method: "DELETE", headers: getHeaders() }).catch(() => {});
    }
    const snapshot = [...expenses];
    setExpenses(snapshot.filter((e) => e.id !== id));
    const timer = setTimeout(async () => {
      setUndoState(null);
      try {
        const res = await fetch(`/api/expenses/${id}`, { method: "DELETE", headers: getHeaders() });
        if (!res.ok) throw new Error("Failed to archive");
      } catch (err) {
        console.error(err);
        setExpenses(snapshot);
      }
    }, 4500);
    setUndoState({ id, title: target.title, snapshot, timer });
  };

  const handleUndoDelete = () => {
    if (!undoState) return;
    clearTimeout(undoState.timer);
    setExpenses(undoState.snapshot);
    setUndoState(null);
  };

  const updateExpense = async (id: string, updates: Partial<Expense>) => {
    const previousList = [...expenses];
    setExpenses(previousList.map((e) => (e.id === id ? { ...e, ...updates } : e)));
    try {
      const res = await fetch(`/api/expenses/${id}`, {
        method: "PATCH",
        headers: getHeaders(),
        body: JSON.stringify(updates),
      });
      if (!res.ok) throw new Error("Failed to update");
    } catch (err) {
      console.error(err);
      setExpenses(previousList);
      throw err;
    }
  };

  const logSubscriptionExpense = async (sub: Subscription) => {
    try {
      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          title: `${sub.name} Payment`,
          amount: sub.cost,
          category: sub.name.toLowerCase().includes("rent") ? "Rent" : "Subscriptions",
          date: toLocalDateStr(new Date()),
          notes: `Logged automatically from subscription: ${sub.name}`,
        }),
      });
      if (res.ok) void fetchExpenses();
    } catch (err) {
      console.error(err);
    }
  };

  const importExpensesBatch = async (items: any[]) => {
    const chunks = [];
    for (let i = 0; i < items.length; i += 100) chunks.push(items.slice(i, i + 100));
    let totalAdded = 0;
    for (const chunk of chunks) {
      const res = await fetch("/api/expenses", { method: "POST", headers: getHeaders(), body: JSON.stringify(chunk) });
      if (!res.ok) throw new Error("Failed to import batch chunk");
      const data = await res.json();
      totalAdded += data.added || 0;
    }
    void fetchExpenses();
    return totalAdded;
  };

  const totalItems = filteredExpenses.length;
  const totalPages = Math.ceil(totalItems / pageSize) || 1;
  const paginatedExpenses = React.useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredExpenses.slice(start, start + pageSize);
  }, [filteredExpenses, currentPage, pageSize]);

  const firstName = React.useMemo(() => {
    const raw = (user?.displayName || user?.email?.split("@")[0] || "").trim();
    if (!raw) return "there";
    return raw.split(/\s+/)[0];
  }, [user]);

  const greetingMeta = React.useMemo(() => {
    const now = new Date();
    const hour = now.getHours();
    const greetingText = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
    const dateLabel = now
      .toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "short" })
      .toUpperCase();
    return { greetingText, dateLabel };
  }, []);

  const mobileTabSwitcher = (
    <div className="md:hidden flex w-full gap-1 rounded-full border border-border-subtle bg-bg-secondary/75 p-1">
      <button
        type="button"
        onClick={() => setExpenseTab("ledger")}
        className={`${tabPillClass(expenseTab === "ledger")} flex-1 inline-flex items-center justify-center gap-1.5`}
      >
        <Receipt size={13} />
        <span>Ledger</span>
      </button>
      <button
        type="button"
        onClick={() => setExpenseTab("subscriptions")}
        className={`${tabPillClass(expenseTab === "subscriptions")} flex-1 inline-flex items-center justify-center gap-1.5`}
      >
        <Repeat size={13} />
        <span>Subs</span>
      </button>
      <button
        type="button"
        onClick={() => setExpenseTab("splits")}
        className={`${tabPillClass(expenseTab === "splits")} flex-1 inline-flex items-center justify-center gap-1.5`}
      >
        <Split size={13} />
        <span>Splits</span>
        {openYouOweCount > 0 && (
          <span className="rounded-full bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-400">
            {openYouOweCount}
          </span>
        )}
      </button>
    </div>
  );

  return (
    <>
      {/* Mobile Greeting Header (clean app-first entry, filters tucked behind icon) */}
      <div className="md:hidden flex flex-col gap-2.5 mb-1.5">
        <div className="flex flex-col gap-1 px-0.5 pt-1">
          <div className="flex items-center justify-between gap-2">
            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-text-muted">
              {greetingMeta.dateLabel}
            </p>
            <div className="flex items-center gap-1.5 shrink-0">
              {onOpenWrapped && (
                <button
                  type="button"
                  onClick={onOpenWrapped}
                  aria-label="Open 2026 Wrapped"
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-border-subtle bg-bg-card px-2.5 text-[11px] font-semibold text-text-primary shadow-2xs transition-transform active:scale-95"
                >
                  <Sparkles size={12} className="text-accent-yellow" />
                  <span>Wrapped</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowMobileFilters((prev) => !prev)}
                aria-label="Filter currency and pay period"
                aria-expanded={showMobileFilters}
                className={`relative flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border transition-colors active:scale-95 ${
                  showMobileFilters
                    ? "border-text-primary bg-text-primary text-bg-primary"
                    : "border-border-subtle bg-bg-card text-text-secondary hover:text-text-primary"
                }`}
              >
                <SlidersHorizontal size={14} />
              </button>
            </div>
          </div>

          <h1 className="font-serif text-[23px] font-semibold tracking-tight text-text-primary leading-[1.18]">
            {greetingMeta.greetingText}, {firstName}.
          </h1>
          <p className="font-sans text-xs text-text-secondary">
            Here&apos;s your {timeFilter === "salary" || timeFilter === "prev_salary" ? "pay-cycle" : "spending"} summary.
          </p>
        </div>

        {showMobileFilters && (
          <div className="flex items-center gap-1.5 w-full animate-[fadeIn_0.15s_ease]">
            <CurrencySelector value={currency} onChange={setCurrency} />

            {expenseTab === "ledger" && timeFilter === "salary" && (
              <ThemedSelect
                value={String(salaryDay)}
                onChange={(val) => handleSalaryDayChange(Number.parseInt(val, 10))}
                ariaLabel="Payday"
                className="h-8 rounded-full px-2.5 py-0.5 text-xs font-medium bg-bg-card shrink-0"
                options={Array.from({ length: 28 }, (_, i) => i + 1).map((day) => ({
                  value: String(day),
                  label: `Day ${day}`,
                }))}
              />
            )}

            {expenseTab === "ledger" && (
              <ThemedSelect
                value={timeFilter}
                onChange={(val) => handleTimeFilterChange(val as any)}
                ariaLabel="Period"
                className="h-8 rounded-full px-3 py-0.5 text-xs font-medium bg-bg-card flex-1 min-w-0"
                options={[
                  { value: "7", label: "Last 7 days" },
                  { value: "30", label: "Last 30 days" },
                  { value: "90", label: "Last 90 days" },
                  { value: "salary", label: "Pay Period" },
                  { value: "prev_salary", label: "Prev Period" },
                  { value: "all", label: "All time" },
                ]}
              />
            )}
          </div>
        )}
      </div>

      <div className="md:hidden mb-1">
        {mobileTabSwitcher}
      </div>

      {/* Desktop Top Toolbar */}
      <div className="hidden md:flex mb-3 flex-wrap items-center justify-between gap-2">
        <div className="flex max-w-full overflow-x-auto gap-0.5 rounded-full border border-border-subtle bg-bg-secondary/75 p-1 hide-scrollbar">
          <button
            type="button"
            onClick={() => setExpenseTab("ledger")}
            aria-label="Ledger"
            title="Ledger"
            className={`${tabPillClass(expenseTab === "ledger")} inline-flex items-center justify-center gap-1.5`}
          >
            <span>Ledger</span>
          </button>
          <button
            type="button"
            onClick={() => setExpenseTab("subscriptions")}
            aria-label="Subscriptions"
            title="Subscriptions"
            className={`${tabPillClass(expenseTab === "subscriptions")} inline-flex items-center justify-center gap-1.5`}
          >
            <span>Subscriptions</span>
          </button>
          <button
            type="button"
            onClick={() => setExpenseTab("splits")}
            aria-label="Splits"
            title="Splits"
            className={`${tabPillClass(expenseTab === "splits")} inline-flex items-center justify-center gap-1.5`}
          >
            <span>Splits</span>
            {openYouOweCount > 0 && (
              <span className="rounded-full bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-400">
                {openYouOweCount}
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <CurrencySelector value={currency} onChange={setCurrency} />

          {expenseTab === "ledger" && timeFilter === "salary" && (
            <ThemedSelect
              value={String(salaryDay)}
              onChange={(val) => handleSalaryDayChange(Number.parseInt(val, 10))}
              ariaLabel="Payday"
              className="h-8 rounded-full px-2.5 py-0.5 text-xs font-medium bg-bg-card shrink-0"
              options={Array.from({ length: 28 }, (_, i) => i + 1).map((day) => ({
                value: String(day),
                label: `Day ${day}`,
              }))}
            />
          )}

          {expenseTab === "ledger" && (
            <ThemedSelect
              value={timeFilter}
              onChange={(val) => handleTimeFilterChange(val as any)}
              ariaLabel="Period"
              className="h-8 rounded-full px-3 py-0.5 text-xs font-medium bg-bg-card max-md:flex-1 min-w-0"
              options={[
                { value: "7", label: "Last 7 days" },
                { value: "30", label: "Last 30 days" },
                { value: "90", label: "Last 90 days" },
                { value: "salary", label: "Pay Period" },
                { value: "prev_salary", label: "Prev Period" },
                { value: "all", label: "All time" },
              ]}
            />
          )}
        </div>
      </div>

      <div className={`flex flex-col gap-5 md:gap-6 animate-[fadeIn_0.4s_cubic-bezier(0.16,1,0.3,1)_forwards] ${expenseTab !== "ledger" ? "md:hidden" : ""}`}>
          <div className={BENTO_CARD}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[15px] font-semibold">Analytics</h3>
                <span className="rounded-full border border-border-subtle bg-bg-primary/70 px-2 py-0.5 font-mono text-[10px] tabular-nums text-text-secondary">
                  {isWaitingForPayCycle
                    ? "Loading..."
                    : timeFilter === "all"
                    ? "All time"
                    : timeFilter === "salary"
                    ? `${currentPayCycle.startStr.slice(5)} → ${currentPayCycle.endStr.slice(5)}`
                    : timeFilter === "prev_salary"
                    ? `${currentPayCycle.prevStartStr.slice(5)} → ${currentPayCycle.prevEndStr.slice(5)}`
                    : `Last ${timeFilter}d`}
                </span>
                {activeChart === "category" && ledgerCategoryFilter && (
                  <button
                    type="button"
                    onClick={() => setLedgerCategoryFilter("")}
                    className="cursor-pointer rounded-full border border-border-subtle bg-bg-secondary px-2.5 py-0.5 text-[11px] font-semibold text-text-primary hover:border-border-hover transition-colors"
                    title="Clear category filter"
                  >
                    {ledgerCategoryFilter} ✕
                  </button>
                )}
                {activeChart === "trend" && ledgerStartDate && ledgerStartDate === ledgerEndDate && (
                  <button
                    type="button"
                    onClick={() => {
                      setLedgerStartDate("");
                      setLedgerEndDate("");
                    }}
                    className="cursor-pointer rounded-full border border-border-subtle bg-bg-secondary px-2.5 py-0.5 text-[11px] font-semibold text-text-primary hover:border-border-hover transition-colors"
                    title="Clear date filter"
                  >
                    {ledgerStartDate} ✕
                  </button>
                )}
              </div>
              <div className="flex max-w-full gap-1 overflow-x-auto rounded-full border border-border-subtle bg-bg-secondary/75 p-1 hide-scrollbar">
                <button
                  type="button"
                  onClick={() => setActiveChart("category")}
                  aria-label="Category Distribution"
                  title="Category Distribution"
                  className={`${chartPillClass(activeChart === "category")} inline-flex items-center justify-center gap-1.5`}
                >
                  <BarChart2 size={14} className="md:hidden" />
                  <span className="hidden md:inline">Category Distribution</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveChart("trend")}
                  aria-label="Daily Trend"
                  title="Daily Trend"
                  className={`${chartPillClass(activeChart === "trend")} inline-flex items-center justify-center gap-1.5`}
                >
                  <TrendingUp size={14} className="md:hidden" />
                  <span className="hidden md:inline">Daily Trend</span>
                </button>
              </div>
            </div>

            {/* Unified Stat Strip (stays anchored across chart switches) */}
            <div className="mb-4 flex items-center justify-between gap-4 border-b border-border-subtle/60 pb-4">
              <div className="flex flex-wrap items-start gap-x-6 gap-y-2.5 md:gap-x-0 min-w-0">
                <div className="min-w-0 md:pr-7">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-text-secondary">
                      Total Spent
                    </span>
                    <span className="rounded-full border border-border-subtle bg-bg-secondary/80 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold tabular-nums text-text-secondary">
                      {isLedgerLoading ? "—" : `${filteredExpenses.length} txns`}
                    </span>
                  </div>
                  <p className="mt-1.5 text-2xl sm:text-[28px] font-bold tracking-[-0.02em] tabular-nums text-text-primary leading-none">
                    {isLedgerLoading ? (
                      <span className="skeleton-shimmer inline-block h-7 w-28 rounded-lg align-middle" />
                    ) : (
                      `${currency}${totalSpent.toLocaleString(undefined, { maximumFractionDigits: 2 })}`
                    )}
                  </p>
                </div>

                <div className="min-w-0 md:border-l md:border-border-subtle/60 md:px-7">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-text-secondary block">
                    Daily Avg
                  </span>
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <p className="text-2xl sm:text-[28px] font-bold tracking-[-0.02em] tabular-nums text-text-primary leading-none">
                      {isLedgerLoading ? (
                        <span className="skeleton-shimmer inline-block h-7 w-20 rounded-lg align-middle" />
                      ) : (
                        `${currency}${Math.round(dailyTrend.length > 0 ? dailyTrend.reduce((s, [, v]) => s + v, 0) / dailyTrend.length : 0).toLocaleString()}`
                      )}
                    </p>
                    {!isLedgerLoading && dailyTrend.length > 0 && (
                      <span className="hidden lg:inline font-mono text-[10px] text-text-muted">
                        Peak {currency}{Math.round(maxDailyAmt).toLocaleString()}
                      </span>
                    )}
                  </div>
                </div>

                {!isLedgerLoading && largestCharge > 0 && (
                  <div className="hidden md:block min-w-0 border-l border-border-subtle/60 pl-7">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-text-secondary block">
                      Largest
                    </span>
                    <div className="mt-1.5 flex items-baseline gap-2">
                      <p className="text-[28px] font-bold tracking-[-0.02em] tabular-nums text-text-primary leading-none">
                        {currency}{largestCharge.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                      </p>
                      {largestItem?.title && (
                        <span className="max-w-[140px] truncate text-xs text-text-muted">
                          {largestItem.title}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {(() => {
                const previewCat = hoveredCategory || ledgerCategoryFilter || null;
                const topCatEntry = previewCat && chartCatBreakdown[previewCat] !== undefined
                  ? ([previewCat, chartCatBreakdown[previewCat]] as [string, number])
                  : Object.entries(chartCatBreakdown)[0];
                const topSharePct = totalSpent > 0 && topCatEntry ? Math.min(100, Math.round((topCatEntry[1] / totalSpent) * 100)) : 0;
                const ringRadius = 22;
                const ringCirc = 2 * Math.PI * ringRadius;
                const ringOffset = ringCirc * (1 - topSharePct / 100);
                return (
                  <div
                    className="flex shrink-0 flex-col items-center gap-0.5"
                    title={topCatEntry ? `${topCatEntry[0]}: ${topSharePct}% of total spend` : "No category share yet"}
                  >
                    <div className="relative flex h-[56px] w-[56px] items-center justify-center">
                      <svg className="h-full w-full -rotate-90" viewBox="0 0 56 56">
                        <circle
                          cx="28"
                          cy="28"
                          r={ringRadius}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="4.5"
                          className="text-border-subtle/70"
                        />
                        <circle
                          cx="28"
                          cy="28"
                          r={ringRadius}
                          fill="none"
                          stroke="var(--accent-terracotta)"
                          strokeWidth="4.5"
                          strokeLinecap="round"
                          strokeDasharray={ringCirc}
                          strokeDashoffset={isLedgerLoading ? ringCirc : ringOffset}
                          className="transition-all duration-500 ease-out"
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                        <span className="text-[13px] font-bold leading-none tabular-nums text-text-primary">
                          {isLedgerLoading ? "—" : `${topSharePct}%`}
                        </span>
                      </div>
                    </div>
                    <span className="max-w-[68px] truncate font-mono text-[9.5px] font-medium text-text-secondary">
                      {isLedgerLoading ? "…" : topCatEntry ? topCatEntry[0] : "Share"}
                    </span>
                  </div>
                );
              })()}
            </div>

            <div className="h-[276px] flex flex-col justify-between rounded-xl bg-bg-primary/70 dark:bg-white/[0.03] p-4">

            {activeChart === "category" ? (() => {
              const catEntries = Object.entries(chartCatBreakdown);
              const maxAmt = Math.max(...Object.values(chartCatBreakdown), 1);
              const unitSteps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 25000, 50000, 100000];
              const unitAmt = unitSteps.find((s) => Math.ceil(maxAmt / s) <= 9) || Math.ceil(maxAmt / 8);
              const unitLabel = unitAmt >= 1000 ? `${currency}${unitAmt / 1000}k` : `${currency}${unitAmt}`;
              const activeHighlight = hoveredCategory || ledgerCategoryFilter;

              return (
                <div className="flex flex-col">
                  <div
                    className="flex h-[220px] items-end justify-start gap-4 sm:gap-7 lg:gap-10 overflow-x-auto overflow-y-hidden hide-scrollbar pt-2 pb-1"
                  >
                    {catEntries.map(([cat, total], idx) => {
                      const fullBlocks = Math.floor(total / unitAmt);
                      const rem = total - fullBlocks * unitAmt;
                      const capHeightPx = rem > 0 ? Math.max(6, Math.round((rem / unitAmt) * 14)) : 0;
                      const isSelected = ledgerCategoryFilter === cat;
                      const isHighlighted = activeHighlight === cat;
                      const isInactive = Boolean(activeHighlight) && !isHighlighted;
                      const barColor = getThemeCategoryColor(themeId, cat, idx);
                      const pct = totalSpent > 0 ? Math.round((total / totalSpent) * 100) : 0;

                      return (
                        <button
                          type="button"
                          key={cat}
                          onClick={() => setLedgerCategoryFilter(isSelected ? "" : cat)}
                          onMouseEnter={() => setHoveredCategory(cat)}
                          onMouseLeave={() => setHoveredCategory(null)}
                          className="flex w-[76px] sm:w-[82px] xl:w-[88px] shrink-0 cursor-pointer flex-col items-center gap-1.5 border-none bg-transparent p-0"
                          title={isSelected ? "Click to clear filter" : `${cat}: ${currency}${total.toLocaleString(undefined, { maximumFractionDigits: 2 })} (${pct}%)`}
                        >
                          <span className={`text-[10px] font-semibold tabular-nums transition-colors duration-200 ${isInactive ? "text-text-muted/60" : "text-text-secondary"}`}>
                            {total >= 1000
                              ? `${currency}${(total / 1000).toFixed(1)}k`
                              : `${currency}${total.toLocaleString(undefined, { maximumFractionDigits: total >= 100 ? 0 : 2 })}`}
                          </span>
                          <div className="flex h-[168px] w-full max-w-[46px] xl:max-w-[66px] items-end justify-center">
                            <div
                              className={`flex w-full flex-col-reverse gap-[4px] transition-opacity duration-200 ${
                                isSelected ? "ring-2 ring-text-primary ring-offset-2 ring-offset-bg-primary rounded-[7px] p-[1px]" : ""
                              }`}
                              style={{ opacity: isInactive ? 0.3 : 1 }}
                            >
                              {Array.from({ length: fullBlocks }).map((_, bIdx) => (
                                <div
                                  key={bIdx}
                                  className="h-[14px] w-full rounded-[5px] transition-transform duration-150"
                                  style={{ backgroundColor: barColor }}
                                />
                              ))}
                              {(capHeightPx > 0 || (total > 0 && fullBlocks === 0)) && (
                                <div
                                  className="w-full rounded-[5px] opacity-80"
                                  style={{
                                    height: `${Math.max(capHeightPx, 7)}px`,
                                    backgroundColor: barColor,
                                  }}
                                />
                              )}
                            </div>
                          </div>
                          <span
                            className={`w-full overflow-hidden text-ellipsis whitespace-nowrap text-center font-mono text-[9.5px] transition-colors duration-200 ${
                              isHighlighted ? "font-bold text-text-primary" : "text-text-secondary"
                            }`}
                            title={cat}
                          >
                            {cat}
                          </span>
                        </button>
                      );
                    })}
                    {catEntries.length === 0 && <p className="self-center text-[13px] text-text-muted">No transactions to plot.</p>}
                  </div>
                  {catEntries.length > 0 && (
                    <div className="mt-1.5 flex items-center gap-1.5 font-mono text-[9.5px] text-text-muted">
                      <span className="inline-block h-2.5 w-4 rounded-[3px] bg-text-secondary/50" />
                      <span>1 block = {unitLabel}</span>
                    </div>
                  )}
                </div>
              );
            })() : (
              <div className="flex h-full items-end justify-start gap-2.5 overflow-x-auto overflow-y-hidden pt-2 pb-1">
                {dailyTrend.map(([date, total]) => {
                  const barHeightPx = total > 0 ? Math.max(Math.round((total / maxDailyAmt) * 172), 14) : 0;
                  const dateParts = date.split("-");
                  const dateLabel = dateParts.length === 3 ? dateParts[2] : date;
                  const isDaySelected = ledgerStartDate === date && ledgerEndDate === date;
                  const isDayInactive = Boolean(ledgerStartDate && ledgerStartDate === ledgerEndDate && !isDaySelected);

                  const dayExpenses = dailyTrendExpenses.filter((e) => e.date === date && e.type !== "income");
                  const segTotals = dayExpenses.slice(0, 3).map((e) => e.amount || 0);
                  const segSum = segTotals.reduce((a, b) => a + b, 0) || total || 1;
                  const segColors = ["var(--accent-terracotta)", "var(--accent-yellow)", "var(--accent-blue)"];

                  return (
                    <button
                      type="button"
                      key={date}
                      onClick={() => {
                        setLedgerStartDate(isDaySelected ? "" : date);
                        setLedgerEndDate(isDaySelected ? "" : date);
                      }}
                      className="group flex min-w-[34px] max-w-[44px] flex-1 shrink-0 cursor-pointer flex-col items-center gap-1.5 border-none bg-transparent p-0"
                      title={isDaySelected ? "Click to clear date filter" : `${date}: ${currency}${total.toLocaleString(undefined, { maximumFractionDigits: 2 })} (click to filter)`}
                    >
                      <div className="flex h-[165px] w-full max-w-[34px] flex-col justify-end">
                        {total > 0 && (segTotals.length > 1 ? (
                          <div
                            className={`flex w-full flex-col-reverse gap-[3px] transition-opacity duration-300 ${
                              isDaySelected ? "ring-2 ring-text-primary ring-offset-2 ring-offset-bg-primary rounded-[10px]" : ""
                            }`}
                            style={{ height: `${barHeightPx}px`, opacity: isDayInactive ? 0.35 : 1 }}
                          >
                            {segTotals.map((amt, sIdx) => (
                              <div
                                key={sIdx}
                                className="w-full rounded-[7px]"
                                style={{
                                  height: `${Math.max(Math.round((amt / segSum) * (barHeightPx - (segTotals.length - 1) * 3)), 6)}px`,
                                  backgroundColor: segColors[sIdx % segColors.length],
                                }}
                              />
                            ))}
                          </div>
                        ) : (
                          <div
                            className={`w-full rounded-[10px] transition-all duration-300 ${
                              isDaySelected ? "ring-2 ring-text-primary ring-offset-2 ring-offset-bg-primary" : ""
                            }`}
                            style={{
                              height: `${barHeightPx}px`,
                              backgroundColor: "var(--accent-blue)",
                              opacity: isDayInactive ? 0.35 : 1,
                            }}
                          />
                        ))}
                      </div>
                      <span className={`w-full text-center font-mono text-[10px] tabular-nums transition-colors ${isDaySelected ? "font-bold text-text-primary" : "text-text-muted group-hover:text-text-primary"}`}>
                        {dateLabel}
                      </span>
                    </button>
                  );
                })}
                {dailyTrend.length === 0 && <p className="self-center text-[13px] text-text-muted">No transaction history to plot.</p>}
              </div>
            )}
            </div>
            {!isLedgerLoading && (largestCharge > 0 || totalIncome > 0) && (
              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
                {largestCharge > 0 && (
                  <span className="flex md:hidden items-center gap-1.5 text-text-secondary">
                    <span className="h-1.5 w-1.5 rounded-full bg-accent-terracotta" />
                    <span className="font-mono text-[10px] uppercase tracking-wider text-text-muted">Largest</span>
                    <span className="font-semibold tabular-nums text-text-primary">{currency}{largestCharge.toLocaleString()}</span>
                    {largestItem?.title ? <span className="truncate max-w-[140px] text-text-secondary">· {largestItem.title}</span> : null}
                  </span>
                )}
                {totalIncome > 0 && (
                  <span className="font-semibold tabular-nums text-emerald-600">
                    +{currency}{totalIncome.toLocaleString()} <span className="font-mono text-[10px] uppercase tracking-wider text-text-muted">Income</span>
                  </span>
                )}
              </div>
            )}
          </div>

          {expenseTab === "ledger" && (
            <>
              {upcomingSubscriptions.length > 0 && (
            <div className={BENTO_CARD}>
              <h3 className="text-sm font-semibold tracking-[-0.3px] text-text-primary mb-3 flex items-center gap-1.5">
                <span>📅</span> Upcoming Bills (Next 7 Days)
              </h3>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-3">
                {upcomingSubscriptions.map((sub) => {
                  const parts = sub.nextBillingDate ? sub.nextBillingDate.split("-") : [];
                  const dueStr = parts.length === 3 ? new Date(Number.parseInt(parts[0]), Number.parseInt(parts[1]) - 1, Number.parseInt(parts[2])).toLocaleDateString("en-IN", { month: "short", day: "numeric" }) : sub.nextBillingDate;
                  return (
                    <div key={sub.id} className="flex items-center justify-between rounded-lg border border-border-subtle bg-bg-primary/20 p-3.5 hover:border-border-hover transition-all duration-200">
                      <div className="flex items-center gap-3">
                        <span className="text-xl">{sub.icon || "💳"}</span>
                        <div>
                          <div className="text-[13px] font-semibold text-text-primary">{sub.name}</div>
                          <div className="text-[11px] text-accent-terracotta font-medium mt-0.5">Due {dueStr}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <div className="text-[14px] font-bold text-text-primary">
                            {currency}{sub.cost.toFixed(2)}
                          </div>
                          <div className="text-[10px] text-text-muted capitalize">{sub.billingCycle}</div>
                        </div>
                        <div className="flex items-center gap-1.5 border-l border-border-subtle/50 pl-3">
                          <button
                            onClick={() => {
                              setPendingSubToPay(sub);
                              setShowLogModal(true);
                            }}
                            className="flex h-7 w-7 items-center justify-center rounded-md border-none bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 cursor-pointer hover:bg-emerald-500/25 transition-all font-semibold active:scale-95"
                            title="Mark as Paid"
                          >
                            ✓
                          </button>
                          <button
                            onClick={() => {
                              triggerConfirm(
                                "Skip Billing Cycle",
                                `Skip this billing cycle for ${sub.name}?`,
                                () => {
                                  const nextDate = advanceBillingDate(sub.nextBillingDate, sub.billingCycle, sub.customIntervalValue, sub.customIntervalUnit);
                                  void updateSubscription(sub.id, { nextBillingDate: nextDate });
                                },
                                false,
                                "Skip Cycle"
                              );
                            }}
                            className="flex h-7 w-7 items-center justify-center rounded-md border-none bg-rose-500/15 text-rose-600 dark:text-rose-400 cursor-pointer hover:bg-rose-500/25 transition-all font-semibold active:scale-95"
                            title="Decline / Skip Cycle"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-[300px_1fr] items-start gap-6">
            <div className="hidden md:flex flex-col gap-5">
              <div className={BENTO_CARD}>
                <span className={`${LABEL_MONO} mb-3.5 block`}>Log Transaction</span>
                <form onSubmit={addExpense} className="flex flex-col gap-[9px]">
                  <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-bg-secondary p-1">
                    <button
                      type="button"
                      onClick={() => setExpenseType("expense")}
                      className={tabPillClass(expenseType === "expense")}
                    >
                      Expense
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpenseType("income")}
                      className={tabPillClass(expenseType === "income")}
                    >
                      Income
                    </button>
                  </div>
                  <input id="transaction-desc-input" type="text" value={expenseTitle} onChange={(e) => setExpenseTitle(e.target.value)} placeholder="Description" required className={INPUT_CLASS} />
                  <div className="flex items-center gap-1.5">
                    <CurrencySelector
                      value={expenseCurrency ?? currency}
                      onChange={(c) => setExpenseCurrency(c as CurrencySymbol)}
                      compact
                      ariaLabel="Transaction Currency"
                      className="h-[38px] rounded-xl px-2"
                    />
                    <input type="number" value={expenseAmount} onChange={(e) => setExpenseAmount(e.target.value)} placeholder={`Amount (${expenseCurrency ?? currency})`} required className={`${INPUT_CLASS} w-full min-w-0`} />
                  </div>

                  <ThemedSelect
                    value={expenseCategory}
                    onChange={(val) => {
                      if (val === "__custom__") {
                        setShowMoreFields(true);
                      } else {
                        setExpenseCategory(val);
                      }
                    }}
                    placeholder="Select Category"
                    ariaLabel="Select Category"
                    className="w-full h-[38px] text-[13px] bg-bg-card"
                    options={[
                      { value: "", label: "Select Category" },
                      { value: "__custom__", label: "+ Custom category..." },
                      ...allCategories.map((cat) => ({ value: cat, label: cat })),
                    ]}
                  />

                  <div className="flex flex-wrap gap-1 my-0.5">
                    {["Food", "Groceries", "Rent", "Utilities", "Shopping", "Transport"].map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setExpenseCategory(c)}
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold transition-all active:scale-[0.95] cursor-pointer ${
                          expenseCategory === c
                            ? "border-accent-terracotta bg-accent-terracotta text-[#FAF8F5] shadow-xs"
                            : "border-border-subtle bg-bg-secondary/60 text-text-secondary hover:border-border-hover hover:bg-bg-secondary"
                        }`}
                      >
                        + {c}
                      </button>
                    ))}
                  </div>

                  <ThemedDatePicker
                    value={expenseDate || toLocalDateStr(new Date())}
                    onChange={setExpenseDate}
                    ariaLabel="Transaction date"
                    className="w-full h-[38px] text-[13px] bg-bg-card"
                  />

                  <button
                    type="button"
                    onClick={() => setShowMoreFields((prev) => !prev)}
                    className="self-start cursor-pointer border-none bg-transparent p-0 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-text-muted hover:text-text-primary transition-colors"
                  >
                    {showMoreFields ? "− Less Details" : "+ More (Tags, Notes)"}
                  </button>

                  {showMoreFields && (
                    <div className="flex flex-col gap-[9px]">
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={newCategoryInput}
                          onChange={(e) => setNewCategoryInput(e.target.value)}
                          placeholder="New category..."
                          className={`${INPUT_CLASS} flex-1 px-2 py-1.5 text-[11px]`}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const trimmed = newCategoryInput.trim();
                            if (trimmed && !customCategories.includes(trimmed)) {
                              setCustomCategories([...customCategories, trimmed]);
                              setExpenseCategory(trimmed);
                              setNewCategoryInput("");
                            }
                          }}
                          className="cursor-pointer rounded-md border border-border-subtle bg-bg-secondary px-3 py-1.5 text-[11px] font-semibold text-text-primary active:scale-[0.97]"
                        >
                          + Add
                        </button>
                      </div>
                      <input type="text" value={expenseTags} onChange={(e) => setExpenseTags(e.target.value)} placeholder="Tags (comma-separated, optional)" className={INPUT_CLASS} />
                      <input type="text" value={expenseNotes} onChange={(e) => setExpenseNotes(e.target.value)} placeholder="Notes" className={INPUT_CLASS} />
                    </div>
                  )}

                  {expenseType === "expense" && friends.length > 0 && (
                    <div className="rounded-lg border border-border-subtle bg-bg-primary/40 p-2.5">
                      <FriendPicker
                        label="Split with Friends"
                        isSelected={(f) => selectedFriendIds.includes(f.id)}
                        onToggle={(f) =>
                          setSelectedFriendIds((prev) =>
                            prev.includes(f.id) ? prev.filter((id) => id !== f.id) : [...prev, f.id]
                          )
                        }
                        headerAction={
                          selectedFriendIds.length > 0 ? (
                            <button
                              type="button"
                              onClick={() => setSplitMode((m) => (m === "equal" ? "full" : "equal"))}
                              className="cursor-pointer text-[10px] font-medium text-indigo-400 hover:underline"
                            >
                              {splitMode === "equal" ? "Split Equally (incl. you)" : "Paid 100% for them"}
                            </button>
                          ) : null
                        }
                      />
                    </div>
                  )}
                  <button type="submit" disabled={isAddingExpense} className={`${BTN_PRIMARY} mt-1`}>{isAddingExpense ? "Logging..." : "Log Item"}</button>
                </form>
              </div>

              <div className={BENTO_CARD}>
                <span className={`${LABEL_MONO} mb-3.5 block`}>Categories</span>
                <div className="flex flex-col gap-2.5">
                  {Object.entries(catBreakdown).map(([cat, total]) => {
                    const pct = totalSpent > 0 ? Math.round((total / totalSpent) * 100) : 0;
                    return (
                      <div key={cat} className="flex flex-col gap-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-medium">{cat}</span>
                          <span className="text-[11px] text-text-muted">{pct}%</span>
                        </div>
                        <div className="h-1 w-full overflow-hidden rounded-sm bg-bg-secondary">
                          <div className="h-full bg-text-primary transition-all duration-500 ease-in-out" style={{ width: `${pct}%` }}></div>
                        </div>
                      </div>
                    );
                  })}
                  {Object.keys(catBreakdown).length === 0 && <p className="text-xs text-text-muted">No expenses logged yet.</p>}
                </div>
              </div>
            </div>

            <div className={`${BENTO_CARD} flex min-w-0 flex-col`}>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className={LABEL_MONO}>Ledger Sheet</span>
                  <div className="flex gap-1">
                    <button
                      onClick={handleExportCsv}
                      title="Export current filtered ledger list to CSV"
                      className="cursor-pointer rounded-md border border-border-subtle bg-bg-secondary px-2.5 py-1 text-[11px] font-semibold text-text-primary hover:bg-bg-primary hover:border-border-hover transition-all flex items-center gap-1 active:scale-95"
                    >
                      📤 Export
                    </button>
                    <label
                      title="Import expenses from CSV"
                      className="cursor-pointer rounded-md border border-border-subtle bg-bg-secondary px-2.5 py-1 text-[11px] font-semibold text-text-primary hover:bg-bg-primary hover:border-border-hover transition-all flex items-center gap-1 active:scale-95"
                    >
                      {isImporting ? "⏳ Importing..." : "📥 Import"}
                      <input
                        type="file"
                        accept=".csv"
                        disabled={isImporting}
                        onChange={handleImportCsv}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
                <ExpenseLedgerControls
                  currency={currency}
                  expenseSearch={expenseSearch}
                  setExpenseSearch={setExpenseSearch}
                  ledgerCategoryFilter={ledgerCategoryFilter}
                  setLedgerCategoryFilter={setLedgerCategoryFilter}
                  allCategories={allCategories}
                  ledgerMinAmount={ledgerMinAmount}
                  setLedgerMinAmount={setLedgerMinAmount}
                  ledgerMaxAmount={ledgerMaxAmount}
                  setLedgerMaxAmount={setLedgerMaxAmount}
                  ledgerStartDate={ledgerStartDate}
                  setLedgerStartDate={setLedgerStartDate}
                  ledgerEndDate={ledgerEndDate}
                  setLedgerEndDate={setLedgerEndDate}
                  ledgerSortField={ledgerSortField}
                  setLedgerSortField={setLedgerSortField}
                  ledgerSortDir={ledgerSortDir}
                  setLedgerSortDir={setLedgerSortDir}
                />
              </div>

              {/* Mobile Apple-style Transaction List */}
              <div className="md:hidden divide-y divide-border-subtle/70">
                {isLedgerLoading ? (
                  Array.from({ length: 5 }).map((_, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-3 py-3.5">
                      <div className="flex flex-col gap-1.5">
                        <div className="skeleton-shimmer h-4 w-36 rounded-md" />
                        <div className="skeleton-shimmer h-3 w-24 rounded-md" />
                      </div>
                      <div className="skeleton-shimmer h-4 w-16 rounded-md" />
                    </div>
                  ))
                ) : totalItems === 0 ? (
                  <div className="px-4 py-10 text-center">
                    <p className="text-sm font-medium text-text-primary">No transactions match your filter</p>
                    <p className="mt-1 text-xs text-text-muted">Try widening your date range or clearing active filters.</p>
                    {(expenseSearch || ledgerCategoryFilter !== "all" || timeFilter !== "all") && (
                      <button
                        type="button"
                        onClick={() => {
                          setExpenseSearch("");
                          setLedgerCategoryFilter("all");
                          handleTimeFilterChange("all");
                        }}
                        className="mt-3 inline-flex cursor-pointer items-center rounded-full border border-border-subtle bg-bg-secondary px-3.5 py-1.5 text-xs font-medium text-text-primary transition-colors hover:border-border-hover"
                      >
                        Reset Filters
                      </button>
                    )}
                  </div>
                ) : (
                  paginatedExpenses.map((exp) => {
                    const isIncome = exp.type === "income";
                    const isSettledSplitLog = Boolean(exp.tags?.includes("split-settled"));
                    const displayTitle = isSettledSplitLog
                      ? (() => {
                          const m = /\(settled with [^)]+\)$/i.exec(exp.title);
                          return m ? exp.title.slice(0, m.index).trimEnd() : exp.title;
                        })()
                      : exp.title;
                    const splits = exp.splits || [];
                    const openTotal = splits
                      .filter((s) => (s.status || "open") === "open")
                      .reduce((sum, s) => sum + s.amount, 0);
                    const netShare = exp.amount !== null && openTotal > 0 ? Math.max(0, exp.amount - openTotal) : null;

                    return (
                      <div key={exp.id} className="py-0.5">
                        <m.button
                          type="button"
                          whileTap={{ scale: 0.985 }}
                          onClick={() => setExpandedMobileExpenseId(exp.id)}
                          className="flex w-full cursor-pointer items-center justify-between gap-3 py-2.5 text-left transition-colors active:bg-bg-secondary/60"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-[14px] font-medium text-text-primary">{displayTitle}</span>
                              {isIncome && (
                                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-emerald-700 dark:text-emerald-400">
                                  Income
                                </span>
                              )}
                              {openTotal > 0 && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-amber-600/30 bg-amber-500/12 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-amber-800 dark:text-amber-300">
                                  <Users size={9} /> Owed {currency}{openTotal.toLocaleString()}
                                </span>
                              )}
                              {isSettledSplitLog && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-600/30 bg-emerald-500/12 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-emerald-800 dark:text-emerald-300">
                                  <CheckCircle2 size={9} /> Split Paid
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[11px] tabular-nums text-text-muted">
                              {exp.category && <span className="uppercase">{exp.category}</span>}
                              {exp.category && exp.date && <span>·</span>}
                              {exp.date && <span>{exp.date}</span>}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            <div className="text-right tabular-nums">
                              <div className={`text-[14px] font-semibold ${isIncome ? "text-emerald-600" : "text-text-primary"}`}>
                                {isIncome ? "+" : ""}{currency}{(exp.amount || 0).toLocaleString()}
                              </div>
                              {netShare !== null && (
                                <div className="font-mono text-[10px] text-text-muted">
                                  Share {currency}{netShare.toLocaleString()}
                                </div>
                              )}
                            </div>
                            <ChevronRight size={15} className="text-text-muted/70" />
                          </div>
                        </m.button>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr>
                      <th className={LEDGER_TH}>Description</th>
                      <th className={LEDGER_TH}>Category</th>
                      <th className={LEDGER_TH}>Date</th>
                      <th className={`${LEDGER_TH} text-right`}>Amount</th>
                      <th className={`${LEDGER_TH} text-right`}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {isLedgerLoading ? (
                      Array.from({ length: 5 }).map((_, idx) => (
                        <tr key={idx} className="animate-pulse">
                          <td className={LEDGER_TD}><div className="h-4 w-36 rounded bg-bg-secondary" /></td>
                          <td className={LEDGER_TD}><div className="h-4 w-20 rounded bg-bg-secondary" /></td>
                          <td className={LEDGER_TD}><div className="h-4 w-24 rounded bg-bg-secondary" /></td>
                          <td className={LEDGER_TD}><div className="ml-auto h-4 w-16 rounded bg-bg-secondary" /></td>
                          <td className={LEDGER_TD}><div className="ml-auto h-4 w-8 rounded bg-bg-secondary" /></td>
                        </tr>
                      ))
                    ) : (
                      paginatedExpenses.map((exp) => (
                        <ExpenseRow
                          key={exp.id}
                          exp={exp}
                          currency={currency}
                          deleteExpense={deleteExpense}
                          onEditExpense={(expItem) => setEditingExpense(expItem)}
                        />
                      ))
                    )}
                    {!isLedgerLoading && totalItems === 0 && (
                      <tr>
                        <td colSpan={5} className="border-b border-border-subtle px-6 py-10 text-center">
                          <p className="text-sm font-medium text-text-primary">No transactions match your filter</p>
                          <p className="mt-1 text-xs text-text-muted">Try widening your date range or clearing active filters.</p>
                          {(expenseSearch || ledgerCategoryFilter !== "all" || timeFilter !== "all") && (
                            <button
                              type="button"
                              onClick={() => {
                                setExpenseSearch("");
                                setLedgerCategoryFilter("all");
                                handleTimeFilterChange("all");
                              }}
                              className="mt-3 inline-flex cursor-pointer items-center rounded-full border border-border-subtle bg-bg-secondary px-3.5 py-1.5 text-xs font-medium text-text-primary transition-colors hover:border-border-hover"
                            >
                              Reset Filters
                            </button>
                          )}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {totalPages > 1 && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-border-subtle pt-3.5">
                  <span className="text-xs tabular-nums text-text-muted whitespace-nowrap">
                    {Math.min(totalItems, (currentPage - 1) * pageSize + 1)}–{Math.min(totalItems, currentPage * pageSize)} of {totalItems}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      disabled={currentPage === 1}
                      onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                      className={`${BTN_SECONDARY} px-2.5 py-1 text-[11px] whitespace-nowrap`}
                    >
                      Prev
                    </button>
                    <span className="mx-1 self-center text-[11px] font-semibold tabular-nums text-text-secondary whitespace-nowrap">
                      {currentPage} / {totalPages}
                    </span>
                    <button
                      disabled={currentPage === totalPages}
                      onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                      className={`${BTN_SECONDARY} px-2.5 py-1 text-[11px] whitespace-nowrap`}
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
            </>
          )}
        </div>

      {mounted && showLogModal && pendingSubToPay && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-xs transition-opacity">
          <div className="w-full max-w-md rounded-sm border border-border-subtle bg-bg-card p-6 shadow-2xl animate-[fadeIn_0.2s_ease-out]">
            <h3 className="text-sm font-bold text-text-primary mb-2 flex items-center gap-2">
              <span>💳</span> Confirm Subscription Payment
            </h3>
            <p className="text-xs text-text-secondary leading-relaxed mb-5">
              You are marking <strong className="text-text-primary">{pendingSubToPay.name}</strong> ({currency}{pendingSubToPay.cost.toFixed(2)}) as paid.
              Would you like to automatically log this as an expense in your ledger?
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={async () => {
                  await logSubscriptionExpense(pendingSubToPay);
                  const nextDate = advanceBillingDate(pendingSubToPay.nextBillingDate, pendingSubToPay.billingCycle, pendingSubToPay.customIntervalValue, pendingSubToPay.customIntervalUnit);
                  void updateSubscription(pendingSubToPay.id, { nextBillingDate: nextDate });
                  setShowLogModal(false);
                  setPendingSubToPay(null);
                }}
                className={`${BTN_PRIMARY} w-full py-2.5 text-xs font-semibold`}
              >
                Yes, Log Expense & Mark Paid
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextDate = advanceBillingDate(pendingSubToPay.nextBillingDate, pendingSubToPay.billingCycle, pendingSubToPay.customIntervalValue, pendingSubToPay.customIntervalUnit);
                  void updateSubscription(pendingSubToPay.id, { nextBillingDate: nextDate });
                  setShowLogModal(false);
                  setPendingSubToPay(null);
                }}
                className={`${BTN_SECONDARY} w-full py-2.5 text-xs font-semibold`}
              >
                No, Just Advance Cycle
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowLogModal(false);
                  setPendingSubToPay(null);
                }}
                className="w-full py-2.5 text-xs text-text-muted hover:text-text-primary bg-transparent border-none cursor-pointer transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {mounted && showImportResultModal && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-xs transition-opacity">
          <div className="w-full max-w-sm rounded-sm border border-border-subtle bg-bg-card p-6 shadow-2xl animate-[fadeIn_0.2s_ease-out]">
            <h3 className="text-sm font-bold text-text-primary mb-2 flex items-center gap-2">
              <span>📥</span> Import CSV Results
            </h3>
            <p className="text-xs text-text-secondary leading-relaxed mb-5">
              {importResultText}
            </p>
            <button
              type="button"
              onClick={() => {
                setShowImportResultModal(false);
                setImportResultText("");
              }}
              className={`${BTN_PRIMARY} w-full py-2.5 text-xs font-semibold`}
            >
              OK
            </button>
          </div>
        </div>,
        document.body
      )}

      {mounted && editingExpense && (
        <EditExpenseModal
          isOpen={!!editingExpense}
          expense={editingExpense}
          currency={currency}
          allCategories={allCategories}
          onClose={() => setEditingExpense(null)}
          onSave={async (id, updates) => {
            if (updateExpense) {
              await updateExpense(id, updates);
            }
            setEditingExpense(null);
          }}
        />
      )}

      {mounted && (() => {
        const selectedMobileExp = expandedMobileExpenseId
          ? filteredExpenses.find((e) => e.id === expandedMobileExpenseId) || null
          : null;
        if (!selectedMobileExp) return null;
        const isIncome = selectedMobileExp.type === "income";
        const isSettledSplitLog = Boolean(selectedMobileExp.tags?.includes("split-settled"));
        const displayTitle = isSettledSplitLog
          ? (() => {
              const m = /\(settled with [^)]+\)$/i.exec(selectedMobileExp.title);
              return m ? selectedMobileExp.title.slice(0, m.index).trimEnd() : selectedMobileExp.title;
            })()
          : selectedMobileExp.title;
        const displayNotes =
          isSettledSplitLog && selectedMobileExp.notes
            ? selectedMobileExp.notes.replace(/^Settled shared split with\s+/i, "Split with ")
            : selectedMobileExp.notes;
        const visibleTags = (selectedMobileExp.tags || []).filter((t) => t !== "split-settled");
        const splits = selectedMobileExp.splits || [];

        return createPortal(
          <AnimatePresence>
            <m.div
              key="mobile-tx-sheet-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16, ease: "easeOut" }}
              className="fixed inset-0 z-[99998] flex items-end justify-center bg-black/45 backdrop-blur-sm md:hidden"
              onClick={() => setExpandedMobileExpenseId(null)}
            >
              <m.div
                key="mobile-tx-sheet-panel"
                initial={{ y: "100%" }}
                animate={{ y: 0 }}
                exit={{ y: "100%" }}
                transition={{ type: "spring", stiffness: 380, damping: 36 }}
                className="flex max-h-[82vh] w-full flex-col gap-3.5 overflow-y-auto rounded-t-2xl border-t border-border-subtle bg-bg-card px-4 pt-3 pb-[calc(20px+env(safe-area-inset-bottom))] shadow-subtle"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="mx-auto h-1 w-10 rounded-full bg-border-hover/70" />

                <div className="flex items-start justify-between gap-3 border-b border-border-subtle pb-3">
                  <div className="min-w-0 flex-1">
                    <h4 className="text-base font-semibold text-text-primary leading-snug">{displayTitle}</h4>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[11px] tabular-nums text-text-muted">
                      {selectedMobileExp.category && (
                        <span className="rounded-full border border-border-subtle bg-bg-secondary px-2 py-0.5 uppercase text-text-secondary">
                          {selectedMobileExp.category}
                        </span>
                      )}
                      {selectedMobileExp.date && <span>{selectedMobileExp.date}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`text-xl font-bold tabular-nums ${isIncome ? "text-emerald-600" : "text-text-primary"}`}>
                      {isIncome ? "+" : ""}{currency}{(selectedMobileExp.amount || 0).toLocaleString()}
                    </span>
                    <button
                      type="button"
                      onClick={() => setExpandedMobileExpenseId(null)}
                      aria-label="Close details"
                      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-text-muted hover:bg-bg-secondary hover:text-text-primary"
                    >
                      <X size={16} />
                    </button>
                  </div>
                </div>

                {displayNotes && (
                  <p className="rounded-xl bg-bg-primary/60 px-3 py-2.5 text-xs leading-relaxed text-text-secondary">
                    {displayNotes}
                  </p>
                )}

                {visibleTags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {visibleTags.map((tag) => (
                      <span key={tag} className="rounded-full border border-border-subtle bg-bg-secondary px-2.5 py-0.5 font-mono text-[10px] text-text-muted">
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}

                {splits.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-text-muted">Splits</span>
                    <div className="flex flex-wrap gap-1.5">
                      {splits.map((s, idx) => (
                        <span
                          key={`${s.label}-${idx}`}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                            s.status === "settled"
                              ? "border-emerald-600/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 line-through opacity-80"
                              : "border-border-subtle bg-bg-secondary text-text-primary"
                          }`}
                        >
                          {s.status === "settled" ? (
                            <CheckCircle2 size={11} className="text-emerald-600" />
                          ) : (
                            <Clock size={11} className="text-amber-600" />
                          )}
                          <span>{s.label}</span>
                          <span className="font-mono tabular-nums text-text-secondary">{currency}{s.amount.toLocaleString()}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedMobileExp;
                      setExpandedMobileExpenseId(null);
                      setEditingExpense(target);
                    }}
                    className="flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-border-subtle bg-bg-primary text-xs font-semibold text-text-primary active:scale-[0.98]"
                  >
                    <Pencil size={14} />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = selectedMobileExp.id;
                      setExpandedMobileExpenseId(null);
                      deleteExpense(targetId);
                    }}
                    className="flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-rose-500/25 bg-rose-500/10 text-xs font-semibold text-rose-600 dark:text-rose-400 active:scale-[0.98]"
                  >
                    <Trash2 size={14} />
                    Archive
                  </button>
                </div>
              </m.div>
            </m.div>
          </AnimatePresence>,
          document.body
        );
      })()}

      {mounted && undoState && createPortal(
        <div className="fixed bottom-24 left-4 right-4 z-[99998] flex items-center justify-between gap-3 rounded-lg border border-border-subtle bg-bg-card px-4 py-2.5 text-xs text-text-primary shadow-subtle sm:left-auto sm:right-6 sm:justify-start md:bottom-6">
          <span>Archived &ldquo;{undoState.title}&rdquo;</span>
          <button
            type="button"
            onClick={handleUndoDelete}
            className="cursor-pointer rounded-md bg-text-primary px-2.5 py-1 font-mono text-[11px] font-semibold text-bg-primary transition-transform duration-100 active:scale-[0.96]"
          >
            Undo
          </button>
        </div>,
        document.body
      )}
    </>
  );
};
