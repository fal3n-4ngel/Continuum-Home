import { createInitialDemoState, type DemoState } from "./demo-data";
import { toLocalDateStr } from "@/lib/utils";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function parseJsonBody(init?: RequestInit): Promise<Record<string, any>> {
  if (!init?.body || typeof init.body !== "string") return {};
  try {
    return JSON.parse(init.body) as Record<string, any>;
  } catch {
    return {};
  }
}

export interface DemoFetchController {
  fetch: typeof window.fetch;
  reset: () => void;
  getState: () => DemoState;
}

export function createDemoFetchController(
  fallbackFetch: typeof window.fetch
): DemoFetchController {
  let state: DemoState = createInitialDemoState();
  let seq = 100;
  const nextId = (prefix: string) => `${prefix}-demo-${++seq}`;

  const reset = () => {
    state = createInitialDemoState();
  };

  const getState = () => state;

  const demoFetch: typeof window.fetch = async (input, init) => {
    const rawUrl =
      typeof input === "string"
        ? input
        : input instanceof URL
        ? input.toString()
        : input.url;

    const url = new URL(rawUrl, window.location.origin);
    const pathname = url.pathname;
    const method = (init?.method || (input instanceof Request ? input.method : "GET")).toUpperCase();

    if (!pathname.startsWith("/api/")) {
      return fallbackFetch(input, init);
    }

    // Bootstrap
    if (pathname === "/api/bootstrap" && method === "GET") {
      return jsonResponse({
        expenses: state.expenses,
        watchlist: state.watchlist,
        subscriptions: state.subscriptions,
        portfolio: { assets: state.investments },
        settings: state.settings,
        friends: state.friends,
        sharedSplits: state.sharedSplits,
        friendRequests: state.friendRequests,
      });
    }

    // Flags & Release Notes
    if (pathname === "/api/flags" && method === "GET") {
      return jsonResponse({ showInvestmentsTab: true });
    }
    if (pathname === "/api/release-notes/latest" && method === "GET") {
      return jsonResponse({ releaseNote: null });
    }

    // Settings
    if (pathname === "/api/settings") {
      if (method === "GET") return jsonResponse(state.settings);
      if (method === "PATCH") {
        const patch = await parseJsonBody(init);
        state.settings = { ...state.settings, ...patch };
        return jsonResponse(state.settings);
      }
      if (method === "DELETE") {
        return jsonResponse({ ok: true });
      }
    }

    // Expenses
    if (pathname === "/api/expenses") {
      if (method === "GET") return jsonResponse(state.expenses);
      if (method === "POST") {
        const body = await parseJsonBody(init);
        const created = {
          id: nextId("exp"),
          title: String(body.title || "Untitled Expense"),
          amount: Number(body.amount ?? 0),
          category: body.category ?? "Other",
          date: body.date ?? toLocalDateStr(new Date()),
          notes: body.notes ?? null,
          type: body.type ?? "expense",
          tags: Array.isArray(body.tags) ? body.tags : [],
          splits: Array.isArray(body.splits) ? body.splits : undefined,
          createdAt: Date.now(),
        };
        state.expenses = [created, ...state.expenses];
        return jsonResponse(created, 201);
      }
    }
    if (pathname.startsWith("/api/expenses/")) {
      const id = pathname.split("/").pop() || "";
      if (method === "PATCH") {
        const patch = await parseJsonBody(init);
        state.expenses = state.expenses.map((e) => (e.id === id ? { ...e, ...patch } : e));
        const updated = state.expenses.find((e) => e.id === id);
        return jsonResponse(updated || { id, ...patch });
      }
      if (method === "DELETE") {
        state.expenses = state.expenses.filter((e) => e.id !== id);
        return jsonResponse({ ok: true });
      }
    }

    // Subscriptions
    if (pathname === "/api/subscriptions") {
      if (method === "GET") return jsonResponse(state.subscriptions);
      if (method === "POST") {
        const body = await parseJsonBody(init);
        const created = {
          id: nextId("sub"),
          name: String(body.name || "Subscription"),
          cost: Number(body.cost ?? 0),
          billingCycle: body.billingCycle || "monthly",
          nextBillingDate: body.nextBillingDate || toLocalDateStr(new Date()),
          icon: body.icon ?? "📦",
          type: body.type || "expense",
          autoPost: Boolean(body.autoPost),
          category: body.category ?? "Subscriptions",
          isFamilyPlan: Boolean(body.isFamilyPlan),
          sendMemberEmails: Boolean(body.sendMemberEmails),
          familyMembers: Array.isArray(body.familyMembers) ? body.familyMembers : [],
          createdAt: Date.now(),
        };
        state.subscriptions = [created, ...state.subscriptions];
        return jsonResponse(created, 201);
      }
    }
    if (pathname === "/api/subscriptions/shared") {
      return jsonResponse(state.sharedSubscriptions);
    }
    if (pathname === "/api/subscriptions/sync" && method === "POST") {
      return jsonResponse({ posted: 0, subscriptions: state.subscriptions });
    }
    if (pathname.startsWith("/api/subscriptions/")) {
      const id = pathname.split("/").pop() || "";
      if (method === "PATCH") {
        const patch = await parseJsonBody(init);
        state.subscriptions = state.subscriptions.map((s) => (s.id === id ? { ...s, ...patch } : s));
        return jsonResponse(state.subscriptions.find((s) => s.id === id) || { id, ...patch });
      }
      if (method === "DELETE") {
        state.subscriptions = state.subscriptions.filter((s) => s.id !== id);
        return jsonResponse({ ok: true });
      }
    }

    // Portfolio / Investments
    if (pathname === "/api/portfolio") {
      if (method === "GET") return jsonResponse({ assets: state.investments });
      if (method === "POST") {
        const body = await parseJsonBody(init);
        const created = {
          id: nextId("inv"),
          name: String(body.name || "New Asset"),
          category: body.category || "equity",
          amount: Number(body.amount ?? 0),
          investedAmount: Number(body.investedAmount ?? body.amount ?? 0),
          quantity: body.quantity !== undefined ? Number(body.quantity) : undefined,
          buyPrice: body.buyPrice !== undefined ? Number(body.buyPrice) : undefined,
          currentPrice: body.buyPrice !== undefined ? Number(body.buyPrice) : undefined,
          notes: body.notes,
          interestRate: body.interestRate !== undefined ? Number(body.interestRate) : undefined,
          startDate: body.startDate,
          maturityDate: body.maturityDate,
          compounding: body.compounding,
          sipDay: body.sipDay,
          createdAt: Date.now(),
        };
        state.investments = [created, ...state.investments];
        return jsonResponse(created, 201);
      }
    }
    if (pathname === "/api/portfolio/search") {
      return jsonResponse([]);
    }
    if (pathname === "/api/portfolio/refresh" && method === "POST") {
      return jsonResponse({ assets: state.investments });
    }
    if (pathname.startsWith("/api/portfolio/")) {
      const id = pathname.split("/").pop() || "";
      if (method === "PATCH") {
        const patch = await parseJsonBody(init);
        state.investments = state.investments.map((a) => (a.id === id ? { ...a, ...patch } : a));
        return jsonResponse(state.investments.find((a) => a.id === id) || { id, ...patch });
      }
      if (method === "DELETE") {
        state.investments = state.investments.filter((a) => a.id !== id);
        return jsonResponse({ ok: true });
      }
    }

    // Watchlist / Media
    if (pathname === "/api/watchlist") {
      if (method === "GET") return jsonResponse(state.watchlist);
      if (method === "POST") {
        const body = await parseJsonBody(init);
        const created = {
          id: nextId("media"),
          title: String(body.title || "Untitled"),
          type: body.type || "movie",
          status: body.status || "plan_to_watch",
          progress: Number(body.progress ?? 0),
          totalEpisodes: body.totalEpisodes ?? null,
          rating: body.rating ?? null,
          coverImage: body.coverImage ?? null,
          year: body.year ?? null,
          updatedAt: Date.now(),
          createdAt: Date.now(),
        };
        state.watchlist = [created, ...state.watchlist];
        return jsonResponse(created, 201);
      }
    }
    if (pathname.startsWith("/api/watchlist/")) {
      const id = pathname.split("/").pop() || "";
      if (method === "PATCH") {
        const patch = await parseJsonBody(init);
        state.watchlist = state.watchlist.map((w) =>
          w.id === id ? { ...w, ...patch, updatedAt: Date.now() } : w
        );
        return jsonResponse(state.watchlist.find((w) => w.id === id) || { id, ...patch });
      }
      if (method === "DELETE") {
        state.watchlist = state.watchlist.filter((w) => w.id !== id);
        return jsonResponse({ ok: true });
      }
    }

    // Friends & Splits
    if (pathname === "/api/friends") {
      if (method === "GET") return jsonResponse(state.friends);
      if (method === "POST") {
        const body = await parseJsonBody(init);
        const created = {
          id: nextId("friend"),
          name: String(body.name || "Friend"),
          email: body.email || null,
          isContinuumUser: false,
          connectionStatus: "local" as const,
          photoURL: null,
          createdAt: Date.now(),
        };
        state.friends = [created, ...state.friends];
        return jsonResponse(created, 201);
      }
    }
    if (pathname.startsWith("/api/friends/")) {
      const id = pathname.split("/").pop() || "";
      if (method === "PATCH") {
        const patch = await parseJsonBody(init);
        state.friends = state.friends.map((f) => (f.id === id ? { ...f, ...patch } : f));
        return jsonResponse(state.friends.find((f) => f.id === id) || { id, ...patch });
      }
      if (method === "DELETE") {
        state.friends = state.friends.filter((f) => f.id !== id);
        return jsonResponse({ ok: true });
      }
    }
    if (pathname === "/api/splits") {
      return jsonResponse(state.sharedSplits);
    }
    if (pathname.startsWith("/api/splits/")) {
      const id = pathname.split("/").pop() || "";
      if (method === "PATCH") {
        const patch = await parseJsonBody(init);
        state.sharedSplits = state.sharedSplits.map((s) =>
          s.id === id ? { ...s, ...patch, updatedAt: Date.now() } : s
        );
        return jsonResponse(state.sharedSplits.find((s) => s.id === id) || { id, ...patch });
      }
    }

    // Fallback for any other API route in demo mode
    return jsonResponse({ ok: true, demo: true });
  };

  return { fetch: demoFetch, reset, getState };
}
