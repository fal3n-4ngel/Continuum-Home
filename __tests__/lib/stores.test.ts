import { describe, it, expect, beforeEach, vi } from "vitest";
import { useAuthStore } from "@/lib/stores/auth-store";
import { useFriendsStore } from "@/lib/stores/friends-store";
import { useUiStore } from "@/lib/stores/ui-store";
import { useExpensesStore } from "@/lib/stores/expenses-store";

describe("Zustand stores", () => {
  beforeEach(() => {
    useFriendsStore.setState({ friends: [], friendRequests: [] });
  });

  it("manages useAuthStore state", () => {
    const s = useAuthStore.getState();
    s.setUser({ uid: "u1", email: "a@b.com", displayName: "A", photoURL: null, idToken: "t" });
    s.setAuthLoading(false);
    s.setFirebaseAuth({ ok: true });
    s.setIsProUser(true);

    const next = useAuthStore.getState();
    expect(next.user?.uid).toBe("u1");
    expect(next.authLoading).toBe(false);
    expect(next.firebaseAuth).toEqual({ ok: true });
    expect(next.isProUser).toBe(true);
  });

  it("manages useFriendsStore CRUD and alphabetical sorting", () => {
    const s = useFriendsStore.getState();
    s.setFriends([{ id: "f2", name: "Zara", email: "z@x.com", isContinuumUser: true, createdAt: 1 }]);
    s.addFriendLocal({ id: "f1", name: "Alice", email: "a@x.com", isContinuumUser: true, createdAt: 1 });
    s.addFriendLocal({ id: "f1", name: "Duplicate", email: "a@x.com", isContinuumUser: true, createdAt: 1 });
    expect(useFriendsStore.getState().friends.map((f) => f.name)).toEqual(["Alice", "Zara"]);

    s.updateFriendLocal("f2", { name: "Aaron" });
    expect(useFriendsStore.getState().friends.map((f) => f.name)).toEqual(["Aaron", "Alice"]);

    s.removeFriendLocal("f1");
    expect(useFriendsStore.getState().friends.map((f) => f.id)).toEqual(["f2"]);

    s.setFriendRequests([{ id: "r1", fromUid: "u2", fromEmail: "u2@x.com", fromName: "U2", createdAt: 1 }]);
    expect(useFriendsStore.getState().friendRequests).toHaveLength(1);
  });

  it("manages useUiStore tabs, currency, and confirm dialog", async () => {
    const s = useUiStore.getState();
    const persisted: string[] = [];
    s.registerCurrencyPersister((sym) => persisted.push(sym));
    s.setCurrency("AED");
    expect(useUiStore.getState().currency).toBe("AED");
    expect(persisted).toEqual(["AED"]);
    s.syncCurrencyFromServer("USD");
    expect(useUiStore.getState().currency).toBe("$");
    expect(persisted).toEqual(["AED"]);
    s.registerCurrencyPersister(null);

    vi.spyOn(global, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ rates: { USD: 1, INR: 86, AED: 3.6725 }, live: true }), { status: 200 })
    );
    await s.fetchFxRates();
    expect(useUiStore.getState().fxRates.INR).toBe(86);
    expect(useUiStore.getState().fxLive).toBe(true);
    vi.restoreAllMocks();
    s.setExpenseTab("splits");
    s.setActiveChart("trend");
    s.setActiveTab("investments");
    s.setConfirmDlg((prev) => ({ ...prev, title: "Updated" }));
    expect(useUiStore.getState().confirmDlg.title).toBe("Updated");

    let confirmed = false;
    s.triggerConfirm("Delete?", "Sure?", () => {
      confirmed = true;
    });
    expect(useUiStore.getState().confirmDlg.isOpen).toBe(true);
    useUiStore.getState().confirmDlg.onConfirm();
    expect(confirmed).toBe(true);
    expect(useUiStore.getState().confirmDlg.isOpen).toBe(false);
  });

  it("manages useExpensesStore setters", () => {
    const s = useExpensesStore.getState();
    s.setExpenses([]);
    s.setIsFetchingExpenses(true);
    s.setExpensesLoaded(true);
    s.setSettingsLoaded(true);
    s.setTimeFilter("30");
    s.setSalaryDay(15);
    s.setSalaryLog({ "2026-01-15": { date: "2026-01-15", amount: 50000 } });
    s.setExpenseTitle("Coffee");
    s.setExpenseAmount("250");
    s.setExpenseCategory("Food");
    s.setNewCategoryInput("Snacks");
    s.setCustomCategories(["Snacks"]);
    s.setExpenseDate("2026-01-20");
    s.setExpenseNotes("Note");
    s.setExpenseType("income");
    s.setExpenseTags("tag1");
    s.setIsAddingExpense(true);
    s.setExpenseSearch("cof");
    s.setLedgerCategoryFilter("Food");
    s.setLedgerTypeFilter("expense");
    s.setLedgerTagFilter("tag1");
    s.setLedgerMinAmount("10");
    s.setLedgerMaxAmount("500");
    s.setLedgerStartDate("2026-01-01");
    s.setLedgerEndDate("2026-01-31");
    s.setLedgerSortField("amount");
    s.setLedgerSortDir("asc");
    s.setSubscriptions([]);
    s.setSharedSplits([]);
    s.setPayCycle({ startStr: "2026-01-15" });
    s.setCatBreakdown({ Food: 250 });
    s.setCycleHistoryRaw([]);

    const next = useExpensesStore.getState();
    expect(next.salaryDay).toBe(15);
    expect(next.expenseTitle).toBe("Coffee");
    expect(next.ledgerSortField).toBe("amount");
    expect(next.catBreakdown).toEqual({ Food: 250 });
  });
});
