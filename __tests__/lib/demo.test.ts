import { describe, it, expect, vi, beforeEach } from "vitest";
import { createInitialDemoState, DEMO_USER } from "@/lib/demo/demo-data";
import { createDemoFetchController } from "@/lib/demo/demo-fetch";

describe("Demo Mode Data & Fetch Controller", () => {
  beforeEach(() => {
    if (typeof window === "undefined") {
      (globalThis as any).window = { location: { origin: "http://localhost:3000" } };
    }
  });

  it("provides a populated initial demo state with valid user and collections", () => {
    const state = createInitialDemoState();
    expect(DEMO_USER.uid).toBe("demo-user");
    expect(DEMO_USER.displayName).toBe("John Doe");
    expect(state.expenses.length).toBeGreaterThan(5);
    expect(state.subscriptions.length).toBeGreaterThan(2);
    expect(state.investments.length).toBeGreaterThan(2);
    expect(state.watchlist.length).toBeGreaterThan(3);
    expect(state.friends.length).toBeGreaterThan(1);
    expect(state.settings.isPro).toBe(true);
  });

  it("handles bootstrap, flags, release notes, settings, and input variants", async () => {
    const fallback = vi.fn().mockResolvedValue(new Response("ok", { status: 200 }));
    const controller = createDemoFetchController(fallback);

    const bootRes = await controller.fetch(new URL("http://localhost:3000/api/bootstrap"));
    const bootData = await bootRes.json();
    expect(Array.isArray(bootData.expenses)).toBe(true);
    expect(Array.isArray(bootData.portfolio.assets)).toBe(true);

    const flagsRes = await controller.fetch(new Request("http://localhost:3000/api/flags"));
    expect((await flagsRes.json()).showInvestmentsTab).toBe(true);

    const relRes = await controller.fetch("http://localhost:3000/api/release-notes/latest");
    expect((await relRes.json()).releaseNote).toBeNull();

    const getSettings = await controller.fetch("http://localhost:3000/api/settings");
    expect((await getSettings.json()).monthlySalary).toBe(5800);

    const patchSettings = await controller.fetch("http://localhost:3000/api/settings", {
      method: "PATCH",
      body: JSON.stringify({ currency: "€" }),
    });
    expect((await patchSettings.json()).currency).toBe("€");

    const invalidPatch = await controller.fetch("http://localhost:3000/api/settings", {
      method: "PATCH",
      body: "{bad-json",
    });
    expect(invalidPatch.status).toBe(200);

    const delSettings = await controller.fetch("http://localhost:3000/api/settings", {
      method: "DELETE",
    });
    expect((await delSettings.json()).ok).toBe(true);

    const fallbackUnknown = await controller.fetch("http://localhost:3000/api/unknown-endpoint");
    expect((await fallbackUnknown.json()).demo).toBe(true);

    await controller.fetch("http://localhost:3000/some-static-asset.json");
    expect(fallback).toHaveBeenCalledTimes(1);
  });

  it("supports full CRUD for expenses and reset", async () => {
    const controller = createDemoFetchController(vi.fn());
    const initialCount = controller.getState().expenses.length;

    const listRes = await controller.fetch("http://localhost:3000/api/expenses");
    expect((await listRes.json()).length).toBe(initialCount);

    const createFull = await controller.fetch("http://localhost:3000/api/expenses", {
      method: "POST",
      body: JSON.stringify({
        title: "Demo Espresso",
        amount: 4.5,
        category: "Dining",
        date: "2026-12-01",
        notes: "Morning coffee",
        type: "expense",
        tags: ["coffee"],
        splits: [{ label: "Maya", amount: 2.25 }],
      }),
    });
    expect(createFull.status).toBe(201);
    const created = await createFull.json();

    const createDefault = await controller.fetch("http://localhost:3000/api/expenses", {
      method: "POST",
      body: JSON.stringify({}),
    });
    expect((await createDefault.json()).title).toBe("Untitled Expense");

    const patchRes = await controller.fetch(`http://localhost:3000/api/expenses/${created.id}`, {
      method: "PATCH",
      body: JSON.stringify({ amount: 5.25 }),
    });
    expect((await patchRes.json()).amount).toBe(5.25);

    const patchMissing = await controller.fetch("http://localhost:3000/api/expenses/nonexistent", {
      method: "PATCH",
      body: JSON.stringify({ amount: 1 }),
    });
    expect((await patchMissing.json()).id).toBe("nonexistent");

    await controller.fetch(`http://localhost:3000/api/expenses/${created.id}`, { method: "DELETE" });
    controller.reset();
    expect(controller.getState().expenses.length).toBe(initialCount);
  });

  it("supports full CRUD for subscriptions, shared subscriptions, and sync", async () => {
    const controller = createDemoFetchController(vi.fn());
    const initialCount = controller.getState().subscriptions.length;

    const getRes = await controller.fetch("http://localhost:3000/api/subscriptions");
    expect((await getRes.json()).length).toBe(initialCount);

    const postFull = await controller.fetch("http://localhost:3000/api/subscriptions", {
      method: "POST",
      body: JSON.stringify({
        name: "Linear",
        cost: 16,
        billingCycle: "monthly",
        nextBillingDate: "2027-01-01",
        icon: "⚡",
        type: "expense",
        autoPost: true,
        category: "Software",
        isFamilyPlan: true,
        sendMemberEmails: true,
        familyMembers: [{ name: "Maya", email: "maya@example.com" }],
      }),
    });
    expect(postFull.status).toBe(201);
    const created = await postFull.json();

    const postDefault = await controller.fetch("http://localhost:3000/api/subscriptions", {
      method: "POST",
    });
    expect((await postDefault.json()).name).toBe("Subscription");

    await controller.fetch(`http://localhost:3000/api/subscriptions/${created.id}`, {
      method: "PATCH",
      body: JSON.stringify({ cost: 20 }),
    });
    await controller.fetch("http://localhost:3000/api/subscriptions/missing", {
      method: "PATCH",
      body: JSON.stringify({ cost: 1 }),
    });
    await controller.fetch(`http://localhost:3000/api/subscriptions/${created.id}`, {
      method: "DELETE",
    });

    const sharedRes = await controller.fetch("http://localhost:3000/api/subscriptions/shared");
    expect(Array.isArray(await sharedRes.json())).toBe(true);

    const syncRes = await controller.fetch("http://localhost:3000/api/subscriptions/sync", {
      method: "POST",
    });
    expect((await syncRes.json()).posted).toBe(0);
  });

  it("supports full CRUD for portfolio, search, and refresh", async () => {
    const controller = createDemoFetchController(vi.fn());

    const getRes = await controller.fetch("http://localhost:3000/api/portfolio");
    expect(Array.isArray((await getRes.json()).assets)).toBe(true);

    const postFull = await controller.fetch("http://localhost:3000/api/portfolio", {
      method: "POST",
      body: JSON.stringify({
        name: "MSFT",
        category: "equity",
        amount: 4200,
        investedAmount: 4000,
        quantity: 10,
        buyPrice: 400,
        interestRate: 0,
      }),
    });
    expect(postFull.status).toBe(201);
    const created = await postFull.json();

    const postDefault = await controller.fetch("http://localhost:3000/api/portfolio", {
      method: "POST",
      body: JSON.stringify({}),
    });
    expect((await postDefault.json()).name).toBe("New Asset");

    const searchRes = await controller.fetch("http://localhost:3000/api/portfolio/search?q=AAPL");
    expect(await searchRes.json()).toEqual([]);

    const refreshRes = await controller.fetch("http://localhost:3000/api/portfolio/refresh", {
      method: "POST",
    });
    expect(Array.isArray((await refreshRes.json()).assets)).toBe(true);

    await controller.fetch(`http://localhost:3000/api/portfolio/${created.id}`, {
      method: "PATCH",
      body: JSON.stringify({ amount: 4500 }),
    });
    await controller.fetch("http://localhost:3000/api/portfolio/missing", {
      method: "PATCH",
      body: JSON.stringify({ amount: 1 }),
    });
    await controller.fetch(`http://localhost:3000/api/portfolio/${created.id}`, {
      method: "DELETE",
    });
  });

  it("supports full CRUD for watchlist, friends, and splits", async () => {
    const controller = createDemoFetchController(vi.fn());

    const wlGet = await controller.fetch("http://localhost:3000/api/watchlist");
    expect(Array.isArray(await wlGet.json())).toBe(true);

    const wlPost = await controller.fetch("http://localhost:3000/api/watchlist", {
      method: "POST",
      body: JSON.stringify({ title: "Andor", type: "show", status: "watching", progress: 4 }),
    });
    expect(wlPost.status).toBe(201);
    const wlCreated = await wlPost.json();

    const wlDefault = await controller.fetch("http://localhost:3000/api/watchlist", {
      method: "POST",
      body: JSON.stringify({}),
    });
    expect((await wlDefault.json()).title).toBe("Untitled");

    await controller.fetch(`http://localhost:3000/api/watchlist/${wlCreated.id}`, {
      method: "PATCH",
      body: JSON.stringify({ progress: 5 }),
    });
    await controller.fetch("http://localhost:3000/api/watchlist/missing", {
      method: "PATCH",
      body: JSON.stringify({ progress: 1 }),
    });
    await controller.fetch(`http://localhost:3000/api/watchlist/${wlCreated.id}`, {
      method: "DELETE",
    });

    const frGet = await controller.fetch("http://localhost:3000/api/friends");
    expect(Array.isArray(await frGet.json())).toBe(true);

    const frPost = await controller.fetch("http://localhost:3000/api/friends", {
      method: "POST",
      body: JSON.stringify({ name: "Elena", email: "elena@example.com" }),
    });
    expect(frPost.status).toBe(201);
    const frCreated = await frPost.json();

    const frDefault = await controller.fetch("http://localhost:3000/api/friends", {
      method: "POST",
      body: JSON.stringify({}),
    });
    expect((await frDefault.json()).name).toBe("Friend");

    await controller.fetch(`http://localhost:3000/api/friends/${frCreated.id}`, {
      method: "PATCH",
      body: JSON.stringify({ name: "Elena R." }),
    });
    await controller.fetch("http://localhost:3000/api/friends/missing", {
      method: "PATCH",
      body: JSON.stringify({ name: "X" }),
    });
    await controller.fetch(`http://localhost:3000/api/friends/${frCreated.id}`, {
      method: "DELETE",
    });

    const splitsGet = await controller.fetch("http://localhost:3000/api/splits");
    const splits = await splitsGet.json();
    expect(splits.length).toBeGreaterThan(0);

    const splitPatch = await controller.fetch(`http://localhost:3000/api/splits/${splits[0].id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "settled" }),
    });
    expect((await splitPatch.json()).status).toBe("settled");

    const splitMissing = await controller.fetch("http://localhost:3000/api/splits/missing", {
      method: "PATCH",
      body: JSON.stringify({ status: "settled" }),
    });
    expect((await splitMissing.json()).id).toBe("missing");
  });
});
