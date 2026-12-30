import { randomUUID } from "crypto";
import { ApiError } from "@/lib/utils";
import type { DashboardSettings, ExpenseEntry, InvestmentAsset, SubscriptionEntry, SubscriptionRecord, SyncEntry, SyncSource, UserIntegrations, WatchlistItem } from "./firebase";

const MEDIA_TYPES = ["movie", "show", "anime", "book", "manga"] as const;
const MEDIA_STATUSES = ["plan_to_watch", "watching", "completed", "dropped", "paused"] as const;
const BILLING_CYCLES = ["weekly", "monthly", "quarterly", "yearly", "custom"] as const;
const CUSTOM_INTERVAL_UNITS = ["days", "weeks", "months", "years"] as const;
const ENTRY_TYPES = ["expense", "income"] as const;
const ASSET_CATEGORIES = ["equity", "crypto", "mutual_fund", "sip", "gold", "cash", "fixed_deposit", "other"] as const;
const FD_COMPOUNDING_OPTIONS = ["monthly", "quarterly", "half_yearly", "yearly"] as const;
const TIME_FILTERS = ["7", "30", "90", "salary", "prev_salary", "all"] as const;
const CURRENCY_SYMBOLS = ["₹", "$", "€", "£", "¥", "AED", "QAR"] as const;

export const MAX_PORTFOLIO_ASSETS = 500;

export const MAX_EXPENSE_BATCH = 100;
export const MAX_SYNC_ENTRIES = 5000;

function badRequest(message: string): never {
  throw new ApiError(400, message);
}

function asTrimmedString(value: unknown, field: string, maxLen: number, required: boolean): string | undefined {
  if (value === undefined || value === null || value === "") {
    if (required) badRequest(`Field '${field}' is required.`);
    return undefined;
  }
  if (typeof value !== "string") badRequest(`Field '${field}' must be a string.`);
  const trimmed = (value as string).trim();
  if (required && !trimmed) badRequest(`Field '${field}' must not be empty.`);
  if (trimmed.length > maxLen) badRequest(`Field '${field}' must be at most ${maxLen} characters.`);
  return trimmed || undefined;
}

function asNumber(value: unknown, field: string, opts: { min?: number; max?: number; integer?: boolean }): number {
  const num = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (typeof num !== "number" || !Number.isFinite(num)) badRequest(`Field '${field}' must be a number.`);
  const n = num as number;
  if (opts.integer && !Number.isInteger(n)) badRequest(`Field '${field}' must be an integer.`);
  if (opts.min !== undefined && n < opts.min) badRequest(`Field '${field}' must be >= ${opts.min}.`);
  if (opts.max !== undefined && n > opts.max) badRequest(`Field '${field}' must be <= ${opts.max}.`);
  return n;
}

function asDate(value: unknown, field: string): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    badRequest(`Field '${field}' must be a date in YYYY-MM-DD format.`);
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) badRequest(`Field '${field}' is not a valid calendar date.`);
  return value as string;
}

function asEnum<T extends string>(value: unknown, field: string, allowed: readonly T[], required: boolean): T | undefined {
  if (value === undefined || value === null) {
    if (required) badRequest(`Field '${field}' is required. One of: ${allowed.join(", ")}.`);
    return undefined;
  }
  if (typeof value !== "string" || !allowed.includes(value as T)) {
    badRequest(`Field '${field}' must be one of: ${allowed.join(", ")}.`);
  }
  return value as T;
}

function asBoolean(value: unknown, field: string): boolean {
  if (typeof value !== "boolean") badRequest(`Field '${field}' must be a boolean.`);
  return value;
}

function requireObject(body: unknown, what: string): Record<string, unknown> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    badRequest(`${what} must be a JSON object.`);
  }
  return body as Record<string, unknown>;
}

function asTags(value: unknown, field: string): string[] | undefined {
  if (value === undefined || value === null) return undefined;
  if (!Array.isArray(value)) badRequest(`Field '${field}' must be an array.`);
  if (value.length > 20) badRequest(`Field '${field}' must contain at most 20 tags.`);
  const seen = new Set<string>();
  const out: string[] = [];
  for (let i = 0; i < value.length; i++) {
    const tag = asTrimmedString(value[i], `${field}[${i}]`, 40, true)!;
    const key = tag.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(tag);
    }
  }
  return out;
}

function asSplits(value: unknown, field: string) {
  if (value === undefined || value === null) return undefined;
  if (!Array.isArray(value)) badRequest(`Field '${field}' must be an array.`);
  if (value.length > 20) badRequest(`Field '${field}' must contain at most 20 splits.`);
  return value.map((raw, i) => {
    const item = requireObject(raw, `${field}[${i}]`);
    const label = asTrimmedString(item.label, `${field}[${i}].label`, 100, true)!;
    const amount = asNumber(item.amount, `${field}[${i}].amount`, { min: 0, max: 1_000_000_000 });
    const category = asTrimmedString(item.category, `${field}[${i}].category`, 100, false);
    const friendId = asTrimmedString(item.friendId, `${field}[${i}].friendId`, 128, false);
    const rawEmail = asTrimmedString(item.friendEmail, `${field}[${i}].friendEmail`, 200, false);
    const friendEmail = rawEmail ? rawEmail.toLowerCase() : undefined;
    const status: "open" | "settled" | undefined =
      item.status === "open" ? "open" : item.status === "settled" ? "settled" : undefined;
    const settledAt = typeof item.settledAt === "number" && Number.isFinite(item.settledAt) ? item.settledAt : undefined;
    const settledBy: "owner" | "friend" | undefined =
      item.settledBy === "owner" ? "owner" : item.settledBy === "friend" ? "friend" : undefined;
    return {
      label,
      amount,
      ...(category ? { category } : {}),
      ...(friendId ? { friendId } : {}),
      ...(friendEmail ? { friendEmail } : {}),
      ...(status ? { status } : {}),
      ...(settledAt !== undefined ? { settledAt } : {}),
      ...(settledBy ? { settledBy } : {}),
    };
  });
}

export function validateExpenseEntry(body: unknown): ExpenseEntry {
  const b = requireObject(body, "Expense entry");
  return {
    title: asTrimmedString(b.title, "title", 200, true)!,
    amount: asNumber(b.amount, "amount", { min: -1_000_000_000, max: 1_000_000_000 }),
    currency: b.currency === null ? null : asEnum(b.currency, "currency", CURRENCY_SYMBOLS, false),
    category: asTrimmedString(b.category, "category", 100, false),
    date: asDate(b.date, "date"),
    notes: asTrimmedString(b.notes, "notes", 1000, false),
    type: asEnum(b.type, "type", ENTRY_TYPES, false),
    tags: asTags(b.tags, "tags"),
    splits: asSplits(b.splits, "splits"),
    idempotencyKey: asTrimmedString(b.idempotencyKey, "idempotencyKey", 128, false),
  };
}

export function validateExpensePatch(body: unknown): Partial<ExpenseEntry> {
  const b = requireObject(body, "Expense patch");
  const patch: Partial<ExpenseEntry> = {};
  if (b.title !== undefined) patch.title = asTrimmedString(b.title, "title", 200, true)!;
  if (b.amount !== undefined) patch.amount = asNumber(b.amount, "amount", { min: -1_000_000_000, max: 1_000_000_000 });
  if (b.currency !== undefined) patch.currency = b.currency === null ? null : asEnum(b.currency, "currency", CURRENCY_SYMBOLS, true)!;
  if (b.category !== undefined) patch.category = asTrimmedString(b.category, "category", 100, false) ?? "";
  if (b.date !== undefined) patch.date = asDate(b.date, "date") ?? "";
  if (b.notes !== undefined) patch.notes = asTrimmedString(b.notes, "notes", 1000, false) ?? "";
  if (b.type !== undefined) patch.type = asEnum(b.type, "type", ENTRY_TYPES, true)!;
  if (b.tags !== undefined) patch.tags = asTags(b.tags, "tags") ?? [];
  if (b.splits !== undefined) patch.splits = asSplits(b.splits, "splits") ?? [];
  if (Object.keys(patch).length === 0) badRequest("Patch body must include at least one of: title, amount, currency, category, date, notes, type, tags, splits.");
  return patch;
}

export function validateExpenseBatch(items: unknown[]): ExpenseEntry[] {
  if (items.length === 0) badRequest("Batch must contain at least one expense entry.");
  if (items.length > MAX_EXPENSE_BATCH) badRequest(`Batch must contain at most ${MAX_EXPENSE_BATCH} entries.`);
  return items.map((item, i) => {
    try {
      return validateExpenseEntry(item);
    } catch (error) {
      if (error instanceof ApiError) throw new ApiError(400, `Entry ${i + 1}: ${error.message}`);
      throw error;
    }
  });
}

type NewWatchlistItem = Omit<WatchlistItem, "id" | "updatedAt" | "createdAt">;

function optionalNullableNumber(
  value: unknown,
  field: string,
  opts: { min?: number; max?: number; integer?: boolean }
): number | null {
  if (value === undefined || value === null || value === "") return null;
  return asNumber(value, field, opts);
}

function validateCoverImage(value: unknown): string | null {
  const url = asTrimmedString(value, "coverImage", 500, false);
  if (!url) return null;
  if (!/^https?:\/\//i.test(url)) badRequest("Field 'coverImage' must be an http(s) URL.");
  return url;
}

export function validateNewWatchlistItem(body: unknown): NewWatchlistItem {
  const b = requireObject(body, "Watchlist item");
  return {
    title: asTrimmedString(b.title, "title", 300, true)!,
    type: asEnum(b.type, "type", MEDIA_TYPES, true)!,
    status: asEnum(b.status, "status", MEDIA_STATUSES, true)!,
    progress: b.progress !== undefined && b.progress !== null ? asNumber(b.progress, "progress", { min: 0, max: 100000, integer: true }) : 0,
    totalEpisodes: optionalNullableNumber(b.totalEpisodes, "totalEpisodes", { min: 0, max: 100000, integer: true }),
    rating: optionalNullableNumber(b.rating, "rating", { min: 0, max: 10 }),
    coverImage: validateCoverImage(b.coverImage),
    year: optionalNullableNumber(b.year, "year", { min: 1800, max: 2200, integer: true }),
    completedAt: optionalNullableNumber(b.completedAt, "completedAt", { min: 0, integer: true }),
    anilistId: optionalNullableNumber(b.anilistId, "anilistId", { min: 1, integer: true }),
    traktId: optionalNullableNumber(b.traktId, "traktId", { min: 1, integer: true }),
  };
}

export function validateWatchlistPatch(body: unknown): Partial<NewWatchlistItem> {
  const b = requireObject(body, "Watchlist patch");
  const patch: Partial<NewWatchlistItem> = {};
  if (b.title !== undefined) patch.title = asTrimmedString(b.title, "title", 300, true)!;
  if (b.type !== undefined) patch.type = asEnum(b.type, "type", MEDIA_TYPES, true)!;
  if (b.status !== undefined) patch.status = asEnum(b.status, "status", MEDIA_STATUSES, true)!;
  if (b.progress !== undefined) patch.progress = asNumber(b.progress, "progress", { min: 0, max: 100000, integer: true });
  if (b.totalEpisodes !== undefined) patch.totalEpisodes = optionalNullableNumber(b.totalEpisodes, "totalEpisodes", { min: 0, max: 100000, integer: true });
  if (b.rating !== undefined) patch.rating = optionalNullableNumber(b.rating, "rating", { min: 0, max: 10 });
  if (b.coverImage !== undefined) patch.coverImage = validateCoverImage(b.coverImage);
  if (b.year !== undefined) patch.year = optionalNullableNumber(b.year, "year", { min: 1800, max: 2200, integer: true });
  if (b.completedAt !== undefined) patch.completedAt = optionalNullableNumber(b.completedAt, "completedAt", { min: 0, integer: true });
  if (Object.keys(patch).length === 0) {
    badRequest("Patch body must include at least one of: title, type, status, progress, totalEpisodes, rating, coverImage, year, completedAt.");
  }
  return patch;
}

export function validateSyncPayload(body: unknown): { source: SyncSource; entries: SyncEntry[] } {
  const b = requireObject(body, "Sync payload");
  const source = b.source ? String(b.source).toLowerCase().trim() : "manual";

  const rawList = Array.isArray(b.entries) ? b.entries : Array.isArray(b.items) ? b.items : null;
  if (!rawList) badRequest("Field 'entries' (or 'items') must be an array.");

  if (rawList.length > MAX_SYNC_ENTRIES) badRequest(`Field 'entries' or 'items' must contain at most ${MAX_SYNC_ENTRIES} items.`);

  const entries = rawList.map((raw, i) => {
    try {
      const item = validateNewWatchlistItem(raw);
      return {
        title: item.title,
        type: item.type,
        status: item.status,
        progress: item.progress,
        totalEpisodes: item.totalEpisodes,
        rating: item.rating,
        coverImage: item.coverImage,
        year: item.year,
        completedAt: item.completedAt ?? null,
        anilistId: item.anilistId ?? null,
        traktId: item.traktId ?? null,
      } as SyncEntry;
    } catch (error) {
      if (error instanceof ApiError) throw new ApiError(400, `Entry ${i + 1}: ${error.message}`);
      throw error;
    }
  });

  return { source, entries };
}

const MAX_FAMILY_MEMBERS = 10;

export function isValidEmail(email: string): boolean {
  if (!email || email.length > 160 || /\s/.test(email)) return false;
  const at = email.indexOf("@");
  if (at <= 0 || at !== email.lastIndexOf("@")) return false;
  const domain = email.slice(at + 1);
  const dot = domain.lastIndexOf(".");
  return dot > 0 && dot < domain.length - 1;
}

function validateFamilyMembers(value: unknown): Array<{ name: string; email: string; share?: number | null; paidForCycle?: string | null }> | undefined {
  if (value === undefined || value === null) return undefined;
  if (!Array.isArray(value)) badRequest("Field 'familyMembers' must be an array.");
  if (value.length > MAX_FAMILY_MEMBERS) {
    badRequest(`Field 'familyMembers' must contain at most ${MAX_FAMILY_MEMBERS} members.`);
  }
  const seenEmails = new Set<string>();
  return value.map((item, idx) => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      badRequest(`Family member ${idx + 1} must be an object.`);
    }
    const m = item as Record<string, unknown>;
    const name = asTrimmedString(m.name, `familyMembers[${idx}].name`, 80, true)!;
    const rawEmail = asTrimmedString(m.email, `familyMembers[${idx}].email`, 160, true)!.toLowerCase();
    if (!isValidEmail(rawEmail)) {
      badRequest(`Family member ${idx + 1} has an invalid email address.`);
    }
    if (seenEmails.has(rawEmail)) {
      badRequest(`Duplicate family member email: ${rawEmail}`);
    }
    seenEmails.add(rawEmail);
    const share =
      m.share !== undefined && m.share !== null && m.share !== ""
        ? asNumber(m.share, `familyMembers[${idx}].share`, { min: 0, max: 1_000_000 })
        : null;
    const paidForCycle = asDate(m.paidForCycle, `familyMembers[${idx}].paidForCycle`);
    return {
      name,
      email: rawEmail,
      ...(share !== null ? { share } : {}),
      ...(paidForCycle ? { paidForCycle } : {}),
    };
  });
}

export function validateSubscriptionEntry(body: unknown): SubscriptionEntry {
  const b = requireObject(body, "Subscription entry");
  const isFamilyPlan = b.isFamilyPlan !== undefined ? asBoolean(b.isFamilyPlan, "isFamilyPlan") : false;
  const sendMemberEmails = b.sendMemberEmails !== undefined ? asBoolean(b.sendMemberEmails, "sendMemberEmails") : true;
  const familyMembers = validateFamilyMembers(b.familyMembers);
  const billingCycle = asEnum(b.billingCycle, "billingCycle", BILLING_CYCLES, true)!;
  let customIntervalValue: number | null = null;
  let customIntervalUnit: (typeof CUSTOM_INTERVAL_UNITS)[number] | null = null;
  if (billingCycle === "custom") {
    customIntervalValue = asNumber(b.customIntervalValue, "customIntervalValue", { min: 1, max: 3650, integer: true });
    customIntervalUnit = asEnum(b.customIntervalUnit, "customIntervalUnit", CUSTOM_INTERVAL_UNITS, false) ?? "days";
  }
  return {
    name: asTrimmedString(b.name, "name", 200, true)!,
    cost: asNumber(b.cost, "cost", { min: 0, max: 1_000_000 }),
    currency: b.currency === null ? null : asEnum(b.currency, "currency", CURRENCY_SYMBOLS, false) ?? null,
    billingCycle,
    customIntervalValue,
    customIntervalUnit,
    nextBillingDate: asDate(b.nextBillingDate, "nextBillingDate") ?? badRequest("Field 'nextBillingDate' is required."),
    icon: asTrimmedString(b.icon, "icon", 10, false) ?? null,
    type: asEnum(b.type, "type", ENTRY_TYPES, false) ?? "expense",
    autoPost: b.autoPost !== undefined ? asBoolean(b.autoPost, "autoPost") : false,
    category: asTrimmedString(b.category, "category", 100, false) ?? null,
    tags: asTags(b.tags, "tags"),
    isFamilyPlan,
    sendMemberEmails,
    ...(familyMembers ? { familyMembers } : {}),
  };
}

export function validateSubscriptionPatch(body: unknown): Partial<Omit<SubscriptionRecord, "id" | "createdAt">> {
  const b = requireObject(body, "Subscription patch");
  const patch: Partial<Omit<SubscriptionRecord, "id" | "createdAt">> = {};
  if (b.name !== undefined) patch.name = asTrimmedString(b.name, "name", 200, true)!;
  if (b.cost !== undefined) patch.cost = asNumber(b.cost, "cost", { min: 0, max: 1_000_000 });
  if (b.currency !== undefined) patch.currency = b.currency === null ? null : asEnum(b.currency, "currency", CURRENCY_SYMBOLS, true)!;
  if (b.billingCycle !== undefined) patch.billingCycle = asEnum(b.billingCycle, "billingCycle", BILLING_CYCLES, true)!;
  if (b.customIntervalValue !== undefined) {
    patch.customIntervalValue =
      b.customIntervalValue === null
        ? null
        : asNumber(b.customIntervalValue, "customIntervalValue", { min: 1, max: 3650, integer: true });
  }
  if (b.customIntervalUnit !== undefined) {
    patch.customIntervalUnit =
      b.customIntervalUnit === null
        ? null
        : asEnum(b.customIntervalUnit, "customIntervalUnit", CUSTOM_INTERVAL_UNITS, true)!;
  }
  if (patch.billingCycle === "custom") {
    if (patch.customIntervalValue === undefined || patch.customIntervalValue === null) {
      badRequest("Field 'customIntervalValue' is required when billingCycle is 'custom'.");
    }
    if (patch.customIntervalUnit === undefined || patch.customIntervalUnit === null) {
      patch.customIntervalUnit = "days";
    }
  } else if (patch.billingCycle !== undefined) {
    patch.customIntervalValue = null;
    patch.customIntervalUnit = null;
  }
  if (b.nextBillingDate !== undefined) patch.nextBillingDate = asDate(b.nextBillingDate, "nextBillingDate") ?? badRequest("Field 'nextBillingDate' must be a valid date.");
  if (b.icon !== undefined) patch.icon = asTrimmedString(b.icon, "icon", 10, false) ?? null;
  if (b.type !== undefined) patch.type = asEnum(b.type, "type", ENTRY_TYPES, true)!;
  if (b.autoPost !== undefined) patch.autoPost = asBoolean(b.autoPost, "autoPost");
  if (b.category !== undefined) patch.category = asTrimmedString(b.category, "category", 100, false) ?? null;
  if (b.tags !== undefined) patch.tags = asTags(b.tags, "tags") ?? [];
  if (b.isFamilyPlan !== undefined) patch.isFamilyPlan = asBoolean(b.isFamilyPlan, "isFamilyPlan");
  if (b.sendMemberEmails !== undefined) patch.sendMemberEmails = asBoolean(b.sendMemberEmails, "sendMemberEmails");
  if (b.familyMembers !== undefined) patch.familyMembers = validateFamilyMembers(b.familyMembers) ?? [];
  if (Object.keys(patch).length === 0) {
    badRequest("Patch body must include at least one of: name, cost, billingCycle, customIntervalValue, customIntervalUnit, nextBillingDate, icon, type, autoPost, category, tags, isFamilyPlan, sendMemberEmails, familyMembers.");
  }
  return patch;
}

const MAX_RECONCILIATION_ENTRIES = 366;

function normalizeDateKey(key: string): string {
  const ddmmyyyy = key.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (ddmmyyyy) {
    const [, dd, mm, yyyy] = ddmmyyyy;
    return `${yyyy}-${mm}-${dd}`;
  }
  return key;
}

function asReconciliationsMap(value: unknown, field: string): Record<string, number> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    badRequest(`Field '${field}' must be an object.`);
  }
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length > MAX_RECONCILIATION_ENTRIES) {
    badRequest(`Field '${field}' must contain at most ${MAX_RECONCILIATION_ENTRIES} entries.`);
  }
  const result: Record<string, number> = {};
  for (const [rawKey, val] of entries) {
    const key = normalizeDateKey(rawKey);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) badRequest(`Field '${field}' has an invalid date key: '${rawKey}'.`);
    result[key] = asNumber(val, `${field}.${key}`, { min: 0, max: 1_000_000_000 });
  }
  return result;
}

function asSalaryLogMap(value: unknown, field: string): Record<string, { date: string; amount: number }> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    badRequest(`Field '${field}' must be an object.`);
  }
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length > MAX_RECONCILIATION_ENTRIES) {
    badRequest(`Field '${field}' must contain at most ${MAX_RECONCILIATION_ENTRIES} entries.`);
  }
  const result: Record<string, { date: string; amount: number }> = {};
  for (const [rawKey, val] of entries) {
    const key = normalizeDateKey(rawKey);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) badRequest(`Field '${field}' has an invalid date key: '${rawKey}'.`);
    const entry = requireObject(val, `${field}.${key}`);
    const rawDate = typeof entry.date === "string" ? normalizeDateKey(entry.date) : entry.date;
    const date = asDate(rawDate, `${field}.${key}.date`) ?? badRequest(`Field '${field}.${key}.date' is required.`);
    const amount = asNumber(entry.amount, `${field}.${key}.amount`, { min: 0, max: 1_000_000_000 });
    result[key] = { date, amount };
  }
  return result;
}

export function validateSettingsPatch(body: unknown): Partial<Omit<DashboardSettings, "updatedAt">> {
  const b = requireObject(body, "Settings patch");
  const patch: Partial<Omit<DashboardSettings, "updatedAt">> = {};
  if (b.timeFilter !== undefined) patch.timeFilter = asEnum(b.timeFilter, "timeFilter", TIME_FILTERS, true)!;
  if (b.salaryDay !== undefined) patch.salaryDay = asNumber(b.salaryDay, "salaryDay", { min: 1, max: 31, integer: true });
  if (b.monthlySalary !== undefined) patch.monthlySalary = asNumber(b.monthlySalary, "monthlySalary", { min: 0 });
  if (b.additionalIncome !== undefined) patch.additionalIncome = asNumber(b.additionalIncome, "additionalIncome", { min: 0 });
  if (b.targetSavingsGoal !== undefined) patch.targetSavingsGoal = asNumber(b.targetSavingsGoal, "targetSavingsGoal", { min: 0 });
  if (b.currency !== undefined) patch.currency = asEnum(b.currency, "currency", CURRENCY_SYMBOLS, true)!;
  if (b.reconciliations !== undefined) patch.reconciliations = asReconciliationsMap(b.reconciliations, "reconciliations");
  if (b.salaryLog !== undefined) patch.salaryLog = asSalaryLogMap(b.salaryLog, "salaryLog");
  if (b.aiOptOut !== undefined) patch.aiOptOut = asBoolean(b.aiOptOut, "aiOptOut");
  if (b.lastSeenRelease !== undefined) {
    patch.lastSeenRelease = asTrimmedString(b.lastSeenRelease, "lastSeenRelease", 100, false) || undefined;
  }
  if (b.emailSubscriptions !== undefined) {
    const es = requireObject(b.emailSubscriptions, "emailSubscriptions");
    patch.emailSubscriptions = {
      expenses: asBoolean(es.expenses, "emailSubscriptions.expenses"),
      portfolio: asBoolean(es.portfolio, "emailSubscriptions.portfolio"),
      subscriptions: asBoolean(es.subscriptions, "emailSubscriptions.subscriptions"),
    };
  }
  if (b.integrations !== undefined) {
    if (b.integrations === null) {
      patch.integrations = {};
    } else {
      const ints = requireObject(b.integrations, "integrations");
      const validatedInts: UserIntegrations = {};

      if (ints.anilist !== undefined) {
        if (ints.anilist === null) {
          validatedInts.anilist = null;
        } else {
          const ani = requireObject(ints.anilist, "integrations.anilist");
          validatedInts.anilist = {
            token: asTrimmedString(ani.token, "integrations.anilist.token", 2048, false),
          };
        }
      }

      if (ints.trakt !== undefined) {
        if (ints.trakt === null) {
          validatedInts.trakt = null;
        } else {
          const tr = requireObject(ints.trakt, "integrations.trakt");
          validatedInts.trakt = {
            accessToken: asTrimmedString(tr.accessToken, "integrations.trakt.accessToken", 2048, false),
            refreshToken: asTrimmedString(tr.refreshToken, "integrations.trakt.refreshToken", 2048, false),
          };
        }
      }

      if (ints.letterboxd !== undefined) {
        if (ints.letterboxd === null) {
          validatedInts.letterboxd = null;
        } else {
          const lb = requireObject(ints.letterboxd, "integrations.letterboxd");
          validatedInts.letterboxd = {
            username: asTrimmedString(lb.username, "integrations.letterboxd.username", 200, false),
          };
        }
      }

      if (ints.goodreads !== undefined) {
        if (ints.goodreads === null) {
          validatedInts.goodreads = null;
        } else {
          const gr = requireObject(ints.goodreads, "integrations.goodreads");
          validatedInts.goodreads = {
            userId: asTrimmedString(gr.userId, "integrations.goodreads.userId", 200, false),
          };
        }
      }

      patch.integrations = validatedInts;
    }
  }
  if (Object.keys(patch).length === 0) {
    badRequest("Patch body must include at least one valid settings field.");
  }
  return patch;
}

function validateFdDates(startDate: string | undefined, maturityDate: string | undefined) {
  if (startDate && maturityDate && maturityDate < startDate) {
    badRequest("Field 'maturityDate' must not be before 'startDate'.");
  }
}

function asSchemeCode(value: unknown): string | undefined {
  const code = asTrimmedString(value, "mfSchemeCode", 10, false);
  if (code === undefined) return undefined;
  if (!/^\d+$/.test(code)) badRequest("Field 'mfSchemeCode' must be a numeric AMFI scheme code.");
  return code;
}

function validateInvestmentAsset(raw: unknown, index: number): InvestmentAsset {
  const b = requireObject(raw, "Asset");
  try {
    const startDate = asDate(b.startDate, "startDate");
    const maturityDate = asDate(b.maturityDate, "maturityDate");
    validateFdDates(startDate, maturityDate);
    return {
      id: asTrimmedString(b.id, "id", 128, false) || randomUUID(),
      name: asTrimmedString(b.name, "name", 200, true)!,
      category: asEnum(b.category, "category", ASSET_CATEGORIES, true)!,
      amount: asNumber(b.amount, "amount", { min: 0, max: 1_000_000_000 }),
      investedAmount: asNumber(b.investedAmount, "investedAmount", { min: 0, max: 1_000_000_000 }),
      quantity: b.quantity !== undefined && b.quantity !== null && b.quantity !== "" ? asNumber(b.quantity, "quantity", { min: 0 }) : undefined,
      buyPrice: b.buyPrice !== undefined && b.buyPrice !== null && b.buyPrice !== "" ? asNumber(b.buyPrice, "buyPrice", { min: 0 }) : undefined,
      currentPrice: b.currentPrice !== undefined && b.currentPrice !== null && b.currentPrice !== "" ? asNumber(b.currentPrice, "currentPrice", { min: 0 }) : undefined,
      previousClose: b.previousClose !== undefined && b.previousClose !== null && b.previousClose !== "" ? asNumber(b.previousClose, "previousClose", { min: 0 }) : null,
      notes: asTrimmedString(b.notes, "notes", 1000, false),
      createdAt: typeof b.createdAt === "number" ? b.createdAt : Date.now(),
      isSold: b.isSold !== undefined && b.isSold !== null ? Boolean(b.isSold) : undefined,
      soldAt: b.soldAt !== undefined && b.soldAt !== null ? asNumber(b.soldAt, "soldAt", { min: 0 }) : undefined,
      soldPrice: b.soldPrice !== undefined && b.soldPrice !== null ? asNumber(b.soldPrice, "soldPrice", { min: 0 }) : undefined,
      mfSchemeCode: asSchemeCode(b.mfSchemeCode),
      interestRate: b.interestRate !== undefined && b.interestRate !== null && b.interestRate !== "" ? asNumber(b.interestRate, "interestRate", { min: 0, max: 100 }) : undefined,
      startDate,
      maturityDate,
      compounding: asEnum(b.compounding, "compounding", FD_COMPOUNDING_OPTIONS, false),
      sipDay: b.sipDay !== undefined && b.sipDay !== null && b.sipDay !== "" ? asNumber(b.sipDay, "sipDay", { min: 1, max: 31, integer: true }) : undefined,
    };
  } catch (error) {
    if (error instanceof ApiError) throw new ApiError(400, `Asset ${index + 1}: ${error.message}`);
    throw error;
  }
}

export function validatePortfolioAssets(body: unknown): InvestmentAsset[] {
  const b = requireObject(body, "Portfolio payload");
  if (!Array.isArray(b.assets)) badRequest("Field 'assets' must be an array.");
  const assets = b.assets as unknown[];
  if (assets.length > MAX_PORTFOLIO_ASSETS) badRequest(`Field 'assets' must contain at most ${MAX_PORTFOLIO_ASSETS} items.`);
  return assets.map((a, i) => validateInvestmentAsset(a, i));
}

export function validatePortfolioAssetPatch(body: unknown): Partial<InvestmentAsset> {
  const b = requireObject(body, "Portfolio asset patch");
  const patch: Partial<InvestmentAsset> = {};
  if (b.name !== undefined) patch.name = asTrimmedString(b.name, "name", 200, true)!;
  if (b.category !== undefined) patch.category = asEnum(b.category, "category", ASSET_CATEGORIES, true)!;
  if (b.amount !== undefined) patch.amount = asNumber(b.amount, "amount", { min: 0, max: 1_000_000_000 });
  if (b.investedAmount !== undefined) patch.investedAmount = asNumber(b.investedAmount, "investedAmount", { min: 0, max: 1_000_000_000 });
  if (b.quantity !== undefined) patch.quantity = b.quantity !== null && b.quantity !== "" ? asNumber(b.quantity, "quantity", { min: 0 }) : undefined;
  if (b.buyPrice !== undefined) patch.buyPrice = b.buyPrice !== null && b.buyPrice !== "" ? asNumber(b.buyPrice, "buyPrice", { min: 0 }) : undefined;
  if (b.currentPrice !== undefined) patch.currentPrice = b.currentPrice !== null && b.currentPrice !== "" ? asNumber(b.currentPrice, "currentPrice", { min: 0 }) : undefined;
  if (b.previousClose !== undefined) patch.previousClose = b.previousClose !== null && b.previousClose !== "" ? asNumber(b.previousClose, "previousClose", { min: 0 }) : null;
  if (b.notes !== undefined) patch.notes = asTrimmedString(b.notes, "notes", 1000, false);
  if (b.isSold !== undefined) patch.isSold = b.isSold !== null ? Boolean(b.isSold) : undefined;
  if (b.soldAt !== undefined) patch.soldAt = b.soldAt !== null ? asNumber(b.soldAt, "soldAt", { min: 0 }) : undefined;
  if (b.soldPrice !== undefined) patch.soldPrice = b.soldPrice !== null ? asNumber(b.soldPrice, "soldPrice", { min: 0 }) : undefined;
  if (b.mfSchemeCode !== undefined) patch.mfSchemeCode = asSchemeCode(b.mfSchemeCode);
  if (b.interestRate !== undefined) patch.interestRate = b.interestRate !== null && b.interestRate !== "" ? asNumber(b.interestRate, "interestRate", { min: 0, max: 100 }) : undefined;
  if (b.startDate !== undefined) patch.startDate = asDate(b.startDate, "startDate");
  if (b.maturityDate !== undefined) patch.maturityDate = asDate(b.maturityDate, "maturityDate");
  if (patch.startDate !== undefined || patch.maturityDate !== undefined) validateFdDates(patch.startDate, patch.maturityDate);
  if (b.compounding !== undefined) patch.compounding = asEnum(b.compounding, "compounding", FD_COMPOUNDING_OPTIONS, false);
  if (b.sipDay !== undefined) patch.sipDay = b.sipDay !== null && b.sipDay !== "" ? asNumber(b.sipDay, "sipDay", { min: 1, max: 31, integer: true }) : undefined;

  if (Object.keys(patch).length === 0) {
    badRequest("Patch body must include at least one asset property to update.");
  }
  return patch;
}

