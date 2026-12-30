import { useMemo } from "react";
import { Expense, Subscription } from "@/types";
import { resolvePayCycle, buildCycleHistory, toLocalDateStr } from "@/lib/utils";
import { convertCurrency, getMonthlyEquivalentCost } from "@/lib/finance";
import { useUiStore } from "@/lib/stores/ui-store";
import { isFixedRecurringExpense, calculateCycleSpendProjection } from "../lib/financial-math";

export interface PayCycleCalculation {
  startStr: string;
  endStr: string;
  totalDays: number;
  elapsedDays: number;
  remainingDays: number;
  spentSoFar: number;
  subMonthlyCost: number;
  projectedTotalSpend: number;
  committedSpend: number;
  projectedRemaining: number;
  paceConfidence: number;
  totalIncome: number;
  isSalaryLogged: boolean;
  expectedCashOnHand: number;
  expectedSavings: number;
  savingsRate: number;
  prevCycleSpend: number;
  prevCycleSpendToSameDay: number;
  paceDeltaPct: number | null;
  cycleCatBreakdown: Record<string, number>;
}

export interface CycleHistoryItem {
  startStr: string;
  endStr: string;
  income: number;
  spend: number;
  savings: number;
  isSalaryLogged: boolean;
  hasData: boolean;
}

export interface CycleAverages {
  avgIncome: number;
  avgSpend: number;
  avgSavings: number;
  avgSavingsRate: number;
  cycleCount: number;
}

interface UsePayCycleDataOptions {
  expenses: Expense[];
  subscriptions: Subscription[];
  salaryDay: number;
  salaryLog: Record<string, { date: string; amount: number }>;
  monthlySalary: number;
  additionalIncome: number;
}

const CYCLE_HISTORY_DEPTH = 7;
const BLACKOUT_DAYS = 2;
const WARMUP_DAYS = 7;
const HISTORY_CYCLES_FOR_BASELINE = 3;

export function usePayCycleData({
  expenses,
  subscriptions,
  salaryDay,
  salaryLog,
  monthlySalary,
  additionalIncome,
}: UsePayCycleDataOptions) {
  const displayCurrency = useUiStore((s) => s.currency);
  const fxRates = useUiStore((s) => s.fxRates);

  const cycleHistoryRaw = useMemo(
    () => buildCycleHistory(salaryDay, salaryLog, CYCLE_HISTORY_DEPTH),
    [salaryDay, salaryLog]
  );

  const payCycle = useMemo<PayCycleCalculation>(() => {
    const { startStr, endStr, loggedAmount, prevStartStr, prevEndStr } = resolvePayCycle(salaryDay, salaryLog);
    const todayStr = toLocalDateStr(new Date());
    const start = new Date(`${startStr}T00:00:00`);
    const end = new Date(`${endStr}T00:00:00`);
    const today = new Date(`${todayStr}T00:00:00`);

    const totalDays = Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
    const elapsedDays = Math.min(totalDays, Math.max(1, Math.round((today.getTime() - start.getTime()) / 86400000) + 1));
    const remainingDays = Math.max(0, totalDays - elapsedDays);

    const convExp = (e: { amount: number | null; currency?: string | null }) =>
      convertCurrency(e.amount || 0, e.currency, displayCurrency, fxRates);

    const cycleExpensesSoFar = expenses.filter(
      (e) => e.type !== "income" && e.date && e.date >= startStr && e.date <= todayStr
    );
    const spentSoFar = cycleExpensesSoFar.reduce((acc, e) => acc + convExp(e), 0);
    const fixedSpentSoFar = cycleExpensesSoFar
      .filter(isFixedRecurringExpense)
      .reduce((acc, e) => acc + convExp(e), 0);
    const variableSpentSoFar = Math.max(0, spentSoFar - fixedSpentSoFar);

    const subMonthlyCost = subscriptions
      .filter((sub) => sub.type !== "income")
      .reduce(
        (acc, sub) =>
          acc +
          getMonthlyEquivalentCost(
            convertCurrency(sub.cost || 0, sub.currency, displayCurrency, fxRates),
            sub.billingCycle,
            sub.customIntervalValue,
            sub.customIntervalUnit
          ),
        0
      );

    const prevCycleExpenses = expenses.filter(
      (e) => e.type !== "income" && e.date && e.date >= prevStartStr && e.date <= prevEndStr
    );
    const prevSameDayEnd = new Date(`${prevStartStr}T00:00:00`);
    prevSameDayEnd.setDate(prevSameDayEnd.getDate() + elapsedDays - 1);
    const prevSameDayEndStr = toLocalDateStr(prevSameDayEnd);
    const prevCycleSpendToSameDay = prevCycleExpenses
      .filter((e) => e.date! <= prevSameDayEndStr)
      .reduce((acc, e) => acc + convExp(e), 0);
    const prevCycleTransactional = prevCycleExpenses.reduce((acc, e) => acc + convExp(e), 0);
    const prevCycleFixed = prevCycleExpenses
      .filter(isFixedRecurringExpense)
      .reduce((acc, e) => acc + convExp(e), 0);
    const prevCycleVariable = Math.max(0, prevCycleTransactional - prevCycleFixed);
    const prevCycleSpend = prevCycleTransactional + Math.max(0, subMonthlyCost - prevCycleFixed);

    const paceConfidence = Math.max(0, Math.min(1, (elapsedDays - BLACKOUT_DAYS) / WARMUP_DAYS));

    const pastCyclesVariableSpend = cycleHistoryRaw
      .slice(1, 1 + HISTORY_CYCLES_FOR_BASELINE)
      .map((c) =>
        expenses
          .filter(
            (e) =>
              e.type !== "income" &&
              e.date &&
              e.date >= c.startStr &&
              e.date <= c.endStr &&
              !isFixedRecurringExpense(e)
          )
          .reduce((acc, e) => acc + convExp(e), 0)
      )
      .filter((v) => v > 0);
    const historicalVariableBaseline =
      pastCyclesVariableSpend.length > 0
        ? pastCyclesVariableSpend.reduce((a, b) => a + b, 0) / pastCyclesVariableSpend.length
        : prevCycleVariable;

    const { projectedTotalSpend } = calculateCycleSpendProjection({
      fixedSpentSoFar,
      variableSpentSoFar,
      subMonthlyCost,
      elapsedDays,
      totalDays,
      paceConfidence,
      historicalVariableBaseline,
    });

    const salaryThisCycle = convertCurrency(loggedAmount ?? monthlySalary, "₹", displayCurrency, fxRates);
    const convertedAdditional = convertCurrency(additionalIncome, "₹", displayCurrency, fxRates);
    const totalIncome = salaryThisCycle + convertedAdditional;
    const expectedCashOnHand = totalIncome - spentSoFar;
    const expectedSavings = totalIncome - projectedTotalSpend;
    const savingsRate = totalIncome > 0 ? (expectedSavings / totalIncome) * 100 : 0;

    const paceDeltaPct = prevCycleSpend > 0 ? ((projectedTotalSpend - prevCycleSpend) / prevCycleSpend) * 100 : null;

    const cycleCatBreakdown: Record<string, number> = {};
    cycleExpensesSoFar.forEach((e) => {
      const cat = e.category || "Uncategorized";
      cycleCatBreakdown[cat] = (cycleCatBreakdown[cat] || 0) + convExp(e);
    });

    return {
      startStr,
      endStr,
      totalDays,
      elapsedDays,
      remainingDays,
      spentSoFar,
      subMonthlyCost,
      projectedTotalSpend,
      committedSpend: subMonthlyCost,
      projectedRemaining: Math.max(0, projectedTotalSpend - spentSoFar),
      paceConfidence,
      totalIncome,
      isSalaryLogged: loggedAmount !== null,
      expectedCashOnHand,
      expectedSavings,
      savingsRate,
      prevCycleSpend,
      prevCycleSpendToSameDay,
      paceDeltaPct,
      cycleCatBreakdown: Object.fromEntries(Object.entries(cycleCatBreakdown).sort(([, a], [, b]) => b - a)) as Record<string, number>,
    };
  }, [expenses, subscriptions, salaryDay, salaryLog, monthlySalary, additionalIncome, cycleHistoryRaw, displayCurrency, fxRates]);

  const cycleHistory = useMemo<CycleHistoryItem[]>(() => {
    const convExp = (e: { amount: number | null; currency?: string | null }) =>
      convertCurrency(e.amount || 0, e.currency, displayCurrency, fxRates);
    return cycleHistoryRaw
      .slice(1)
      .map((c) => {
        const cycleExpenses = expenses.filter(
          (e) => e.type !== "income" && e.date && e.date >= c.startStr && e.date <= c.endStr
        );
        const transactional = cycleExpenses.reduce((acc, e) => acc + convExp(e), 0);
        const fixedInCycle = cycleExpenses
          .filter(isFixedRecurringExpense)
          .reduce((acc, e) => acc + convExp(e), 0);
        const spend = transactional + Math.max(0, payCycle.subMonthlyCost - fixedInCycle);
        const income = convertCurrency((c.loggedAmount ?? monthlySalary) + additionalIncome, "₹", displayCurrency, fxRates);
        return {
          startStr: c.startStr,
          endStr: c.endStr,
          income,
          spend,
          savings: income - spend,
          isSalaryLogged: c.loggedAmount !== null,
          hasData: cycleExpenses.length > 0 || c.loggedAmount !== null,
        };
      })
      .filter((c) => c.hasData);
  }, [cycleHistoryRaw, expenses, monthlySalary, additionalIncome, payCycle.subMonthlyCost, displayCurrency, fxRates]);

  const cycleAverages = useMemo<CycleAverages | null>(() => {
    if (cycleHistory.length === 0) return null;
    const avgIncome = cycleHistory.reduce((a, c) => a + c.income, 0) / cycleHistory.length;
    const avgSpend = cycleHistory.reduce((a, c) => a + c.spend, 0) / cycleHistory.length;
    const avgSavings = avgIncome - avgSpend;
    return {
      avgIncome,
      avgSpend,
      avgSavings,
      avgSavingsRate: avgIncome > 0 ? (avgSavings / avgIncome) * 100 : 0,
      cycleCount: cycleHistory.length,
    };
  }, [cycleHistory]);

  return { payCycle, cycleHistory, cycleAverages };
}
