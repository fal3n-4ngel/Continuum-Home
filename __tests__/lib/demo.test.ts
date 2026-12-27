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
    expect(state.expenses.length).toBeGreaterThan(5);
    expect(state.subscriptions.length).toBeGreaterThan(2);
    expect(state.investments.length).toBeGreaterThan(2);
    expect(state.watchlist.length).toBeGreaterThan(3);
    expect(state.friends.length).toBeGreaterThan(1);
    expect(state.settings.isPro).toBe(true);
  });

  it("serves /api/bootstrap and /api/flags from in-memory demo state", async () => {
    const fallback = vi.fn();
    const controller = createDemoFetchController(fallback);

    const bootRes = await controller.fetch("http://localhost:3000/api/bootstrap");
    expect(bootRes.status).toBe(200);
    const bootData = await bootRes.json();
    expect(Array.isArray(bootData.expenses)).toBe(true);
    expect(Array.isArray(bootData.portfolio.assets)).toBe(true);
    expect(bootData.settings.monthlySalary).toBe(5800);

    const flagsRes = await controller.fetch("http://localhost:3000/api/flags");
    const flagsData = await flagsRes.json();
    expect(flagsData.showInvestmentsTab).toBe(true);
    expect(fallback).not.toHaveBeenCalled();
  });

  it("supports creating, updating, deleting, and resetting demo expenses", async () => {
    const fallback = vi.fn();
    const controller = createDemoFetchController(fallback);
    const initialCount = controller.getState().expenses.length;

    const createRes = await controller.fetch("http://localhost:3000/api/expenses", {
      method: "POST",
      body: JSON.stringify({ title: "Demo Espresso", amount: 4.5, category: "Dining" }),
    });
    expect(createRes.status).toBe(201);
    const created = await createRes.json();
    expect(created.title).toBe("Demo Espresso");
    expect(controller.getState().expenses.length).toBe(initialCount + 1);

    const patchRes = await controller.fetch(`http://localhost:3000/api/expenses/${created.id}`, {
      method: "PATCH",
      body: JSON.stringify({ amount: 5.25 }),
    });
    const patched = await patchRes.json();
    expect(patched.amount).toBe(5.25);

    const delRes = await controller.fetch(`http://localhost:3000/api/expenses/${created.id}`, {
      method: "DELETE",
    });
    expect(delRes.status).toBe(200);
    expect(controller.getState().expenses.length).toBe(initialCount);

    await controller.fetch("http://localhost:3000/api/expenses", {
      method: "POST",
      body: JSON.stringify({ title: "Temp", amount: 10 }),
    });
    expect(controller.getState().expenses.length).toBe(initialCount + 1);

    controller.reset();
    expect(controller.getState().expenses.length).toBe(initialCount);
  });

  it("passes non-/api/ requests through to fallback fetch", async () => {
    const fallback = vi.fn().mockResolvedValue(new Response("ok", { status: 200 }));
    const controller = createDemoFetchController(fallback);

    await controller.fetch("http://localhost:3000/some-static-asset.json");
    expect(fallback).toHaveBeenCalledTimes(1);
  });
});
