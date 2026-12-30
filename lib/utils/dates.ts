
export function toLocalDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export type BillingCycleLike = "weekly" | "monthly" | "quarterly" | "yearly" | "custom" | string;
export type CustomIntervalUnitLike = "days" | "weeks" | "months" | "years" | null | undefined;

function addMonthsClampedUtc(year: number, monthIndex0: number, day: number, monthsToAdd: number): string {
  const d = new Date(Date.UTC(year, monthIndex0 + monthsToAdd, 1));
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, lastDay);
  const yStr = String(d.getUTCFullYear()).padStart(4, "0");
  const mStr = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dStr = String(clampedDay).padStart(2, "0");
  return `${yStr}-${mStr}-${dStr}`;
}

export function advanceBillingDate(
  dateStr: string,
  cycle: BillingCycleLike,
  customIntervalValue?: number | null,
  customIntervalUnit?: CustomIntervalUnitLike
): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const parts = dateStr.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return dateStr;
  const [year, month, day] = parts as [number, number, number];

  if (cycle === "weekly") {
    const d = new Date(Date.UTC(year, month - 1, day + 7));
    return d.toISOString().slice(0, 10);
  }
  if (cycle === "monthly") {
    return addMonthsClampedUtc(year, month - 1, day, 1);
  }
  if (cycle === "quarterly") {
    return addMonthsClampedUtc(year, month - 1, day, 3);
  }
  if (cycle === "yearly") {
    return addMonthsClampedUtc(year, month - 1, day, 12);
  }
  if (cycle === "custom") {
    const val = typeof customIntervalValue === "number" && Number.isFinite(customIntervalValue) && customIntervalValue >= 1
      ? Math.floor(customIntervalValue)
      : 1;
    const unit = customIntervalUnit ?? "days";
    if (unit === "days") {
      const d = new Date(Date.UTC(year, month - 1, day + val));
      return d.toISOString().slice(0, 10);
    }
    if (unit === "weeks") {
      const d = new Date(Date.UTC(year, month - 1, day + val * 7));
      return d.toISOString().slice(0, 10);
    }
    if (unit === "months") {
      return addMonthsClampedUtc(year, month - 1, day, val);
    }
    if (unit === "years") {
      return addMonthsClampedUtc(year, month - 1, day, val * 12);
    }
  }
  return dateStr;
}

export function getNextFutureBillingDate(
  dateStr: string,
  cycle: BillingCycleLike,
  customIntervalValue?: number | null,
  customIntervalUnit?: CustomIntervalUnitLike
): string {
  if (!dateStr) return "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  try {
    const parsed = new Date(`${dateStr}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return dateStr;
    const todayStr = toLocalDateStr(new Date());
    let cursor = dateStr;
    let guard = 0;
    while (cursor < todayStr && guard < 2000) {
      const next = advanceBillingDate(cursor, cycle, customIntervalValue, customIntervalUnit);
      if (next === cursor) break;
      cursor = next;
      guard++;
    }
    return cursor;
  } catch {
    return dateStr;
  }
}

export function getSalaryCycleRange(salaryDay: number, referenceDate: Date = new Date()): { startStr: string; endStr: string } {
  const currentYear = referenceDate.getFullYear();
  const currentMonth = referenceDate.getMonth();
  const currentDate = referenceDate.getDate();

  let startDate: Date;
  let endDate: Date;

  if (currentDate >= salaryDay) {
    startDate = new Date(currentYear, currentMonth, salaryDay);
    endDate = new Date(currentYear, currentMonth + 1, salaryDay - 1);
  } else {
    startDate = new Date(currentYear, currentMonth - 1, salaryDay);
    endDate = new Date(currentYear, currentMonth, salaryDay - 1);
  }

  return {
    startStr: toLocalDateStr(startDate),
    endStr: toLocalDateStr(endDate),
  };
}

export interface SalaryLogEntry {
  date: string;
  amount: number;
}

function snapToLoggedDate(estimatedStr: string, salaryLog: Record<string, SalaryLogEntry> | undefined): SalaryLogEntry | null {
  if (!salaryLog) return null;
  const estTime = new Date(`${estimatedStr}T00:00:00`).getTime();
  let best: SalaryLogEntry | null = null;
  let bestDiff = Infinity;
  for (const entry of Object.values(salaryLog)) {
    if (!entry?.date) continue;
    const diff = Math.abs(new Date(`${entry.date}T00:00:00`).getTime() - estTime);
    if (diff <= 7 * 86400000 && diff < bestDiff) {
      best = entry;
      bestDiff = diff;
    }
  }
  return best;
}

export interface ResolvedPayCycle {
  startStr: string;
  endStr: string;
  loggedAmount: number | null;
  prevStartStr: string;
  prevEndStr: string;
}

export function resolvePayCycle(
  salaryDay: number,
  salaryLog: Record<string, SalaryLogEntry> | undefined,
  referenceDate: Date = new Date()
): ResolvedPayCycle {
  const resolveStart = (refDate: Date) => {
    const estimated = getSalaryCycleRange(salaryDay, refDate);
    const snap = snapToLoggedDate(estimated.startStr, salaryLog);
    return { startStr: snap ? snap.date : estimated.startStr, loggedAmount: snap ? snap.amount : null, estimatedEndStr: estimated.endStr };
  };

  const current = resolveStart(referenceDate);

  const dayAfterEstimatedEnd = new Date(`${current.estimatedEndStr}T00:00:00`);
  dayAfterEstimatedEnd.setDate(dayAfterEstimatedEnd.getDate() + 1);
  const next = resolveStart(dayAfterEstimatedEnd);
  const endDate = new Date(`${next.startStr}T00:00:00`);
  endDate.setDate(endDate.getDate() - 1);

  const prevEndDate = new Date(`${current.startStr}T00:00:00`);
  prevEndDate.setDate(prevEndDate.getDate() - 1);
  const previous = resolveStart(prevEndDate);

  return {
    startStr: current.startStr,
    endStr: toLocalDateStr(endDate),
    loggedAmount: current.loggedAmount,
    prevStartStr: previous.startStr,
    prevEndStr: toLocalDateStr(prevEndDate),
  };
}

export function buildCycleHistory(
  salaryDay: number,
  salaryLog: Record<string, SalaryLogEntry> | undefined,
  count: number,
  referenceDate: Date = new Date()
): ResolvedPayCycle[] {
  const cycles: ResolvedPayCycle[] = [];
  let refDate = referenceDate;
  for (let i = 0; i < count; i++) {
    const c = resolvePayCycle(salaryDay, salaryLog, refDate);
    cycles.push(c);
    refDate = new Date(`${c.prevEndStr}T00:00:00`);
  }
  return cycles;
}

export function snapshotPreviousCyclesSalary(options: {
  salaryDay: number;
  previousSalary: number;
  newSalary: number;
  salaryLog: Record<string, SalaryLogEntry>;
  expenses: Array<{ date?: string | null }>;
  depth?: number;
  referenceDate?: Date;
}): Record<string, SalaryLogEntry> | null {
  const {
    salaryDay,
    previousSalary,
    newSalary,
    salaryLog,
    expenses,
    depth = 12,
    referenceDate = new Date(),
  } = options;

  if (previousSalary <= 0 || previousSalary === newSalary) return null;

  const pastCycles = buildCycleHistory(salaryDay, salaryLog, depth, referenceDate).slice(1);
  let changed = false;
  const nextLog: Record<string, SalaryLogEntry> = { ...salaryLog };

  for (const cycle of pastCycles) {
    if (cycle.loggedAmount !== null) continue;
    const hasExpenses = expenses.some(
      (e) => e.date && e.date >= cycle.startStr && e.date <= cycle.endStr
    );
    if (hasExpenses) {
      nextLog[cycle.startStr] = { date: cycle.startStr, amount: previousSalary };
      changed = true;
    }
  }

  return changed ? nextLog : null;
}

export function getIstDateString(d: Date = new Date()): string {
  const tzDate = new Date(d.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
  const yyyy = tzDate.getFullYear();
  const mm = String(tzDate.getMonth() + 1).padStart(2, "0");
  const dd = String(tzDate.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}
