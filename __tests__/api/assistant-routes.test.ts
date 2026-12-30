import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

const mockRequireUser = vi.fn();
const mockGetSettings = vi.fn();
const mockListExpenses = vi.fn();
const mockCreateExpense = vi.fn();
const mockListWatchlist = vi.fn();
const mockAddWatchlistItem = vi.fn();
const mockUpdateWatchlistItem = vi.fn();
const mockGetWatchlistItem = vi.fn();
const mockListSubscriptions = vi.fn();
const mockGetPortfolio = vi.fn();
const mockExecuteGroqChatWithTools = vi.fn();
const mockRedisIncr = vi.fn();
const mockRedisExpire = vi.fn();

vi.mock("@/lib/auth", () => ({
  requireUser: (...args: any[]) => mockRequireUser(...args),
}));

vi.mock("@/lib/utils", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/utils")>();
  return {
    ...actual,
    redis: {
      incr: (...args: any[]) => mockRedisIncr(...args),
      expire: (...args: any[]) => mockRedisExpire(...args),
    },
    env: {
      ...actual.env,
      APP_URL: "https://example.test",
      ADMIN_EMAIL: "admin@example.com",
    },
  };
});

vi.mock("@/lib/integrations", () => ({
  convertHistoryToGroqMessages: vi.fn((_h: any[], msg: string) => [{ role: "user", content: msg }]),
  executeGroqChatWithTools: (...args: any[]) => mockExecuteGroqChatWithTools(...args),
  sanitizeAiErrorMessage: vi.fn((err: any) => err?.message || "AI error"),
  postDiscordEmbed: vi.fn().mockResolvedValue(undefined),
  codeBlock: vi.fn((s: string) => s),
  DISCORD_RED: 0xff0000,
}));

vi.mock("@/lib/firebase", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/firebase")>();
  return {
    ...actual,
    getSettings: (...args: any[]) => mockGetSettings(...args),
    listExpenses: (...args: any[]) => mockListExpenses(...args),
    createExpense: (...args: any[]) => mockCreateExpense(...args),
    archiveExpense: vi.fn(),
    getExpense: vi.fn(),
    listWatchlist: (...args: any[]) => mockListWatchlist(...args),
    addWatchlistItem: (...args: any[]) => mockAddWatchlistItem(...args),
    updateWatchlistItem: (...args: any[]) => mockUpdateWatchlistItem(...args),
    getWatchlistItem: (...args: any[]) => mockGetWatchlistItem(...args),
    listSubscriptions: (...args: any[]) => mockListSubscriptions(...args),
    getPortfolio: (...args: any[]) => mockGetPortfolio(...args),
  };
});

vi.mock("@/lib/domain-events", () => ({
  recordDomainEvent: vi.fn().mockResolvedValue(undefined),
  DOMAIN_EVENTS: {
    EXPENSE_CREATED: "EXPENSE_CREATED",
    WATCHLIST_ADDED: "WATCHLIST_ADDED",
    WATCHLIST_UPDATED: "WATCHLIST_UPDATED",
  },
}));

import { POST as poePost } from "@/app/api/(ai)/assistant/poe/route";
import { POST as chatPost } from "@/app/api/(ai)/assistant/chat/route";
import { GET as userinfoGet, OPTIONS as userinfoOptions } from "@/app/api/(auth)/oauth/userinfo/route";

describe("Assistant & OAuth Userinfo Routes", () => {
  const mockSession = {
    uid: "user-1",
    user: { email: "admin@example.com", displayName: "Admin", emailVerified: false },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireUser.mockResolvedValue(mockSession);
    mockGetSettings.mockResolvedValue({ isPro: true, aiOptOut: false });
    mockRedisIncr.mockResolvedValue(1);
    mockRedisExpire.mockResolvedValue(1);
    vi.stubEnv("GROQ_API_KEY", "test-groq-key");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  describe("GET/OPTIONS /api/oauth/userinfo", () => {
    it("handles OPTIONS preflight and authenticated GET with email_verified", async () => {
      const optRes = await userinfoOptions();
      expect(optRes.status).toBe(204);

      const getRes = await userinfoGet(new NextRequest("http://localhost:3000/api/oauth/userinfo"));
      expect(getRes.status).toBe(200);
      const data = await getRes.json();
      expect(data).toEqual({
        sub: "user-1",
        email: "admin@example.com",
        email_verified: false,
        name: "Admin",
      });
    });
  });

  describe("POST /api/assistant/poe", () => {
    it("streams error when key is missing, auth fails, payload is invalid, or query is empty", async () => {
      const noKeyRes = await poePost(new NextRequest("http://localhost:3000/api/assistant/poe", { method: "POST" }));
      expect(await noKeyRes.text()).toContain("Missing API key");

      mockRequireUser.mockRejectedValueOnce(new Error("bad token"));
      const badAuthRes = await poePost(
        new NextRequest("http://localhost:3000/api/assistant/poe?key=bad", { method: "POST", body: "{}" })
      );
      expect(await badAuthRes.text()).toContain("Authentication failed");

      const badJsonRes = await poePost(
        new NextRequest("http://localhost:3000/api/assistant/poe?key=k1", { method: "POST", body: "not-json" })
      );
      expect(await badJsonRes.text()).toContain("Invalid request payload");

      const emptyQueryRes = await poePost(
        new NextRequest("http://localhost:3000/api/assistant/poe?key=k1", {
          method: "POST",
          body: JSON.stringify({ query: [] }),
        })
      );
      expect(await emptyQueryRes.text()).toContain("No input query found");
    });

    it("forwards chat request to APP_URL and streams reply or error", async () => {
      vi.spyOn(global, "fetch").mockResolvedValueOnce(
        new Response(JSON.stringify({ reply: "Hello from Kiroku" }), { status: 200 })
      );
      const okRes = await poePost(
        new NextRequest("http://localhost:3000/api/assistant/poe?key=k1", {
          method: "POST",
          body: JSON.stringify({
            query: [
              { role: "user", content: "hi" },
              { role: "assistant", content: "hello" },
              { role: "user", content: "status?" },
            ],
          }),
        })
      );
      const okText = await okRes.text();
      expect(okText).toContain("Hello from Kiroku");
      expect(global.fetch).toHaveBeenCalledWith(
        "https://example.test/api/assistant/chat",
        expect.objectContaining({ method: "POST" })
      );

      vi.spyOn(global, "fetch").mockResolvedValueOnce(
        new Response(JSON.stringify({ error: "Upstream fail" }), { status: 500 })
      );
      const errRes = await poePost(
        new NextRequest("http://localhost:3000/api/assistant/poe?key=k1", {
          method: "POST",
          body: JSON.stringify({ query: [{ role: "user", content: "hi" }] }),
        })
      );
      expect(await errRes.text()).toContain("Upstream fail");
    });
  });

  describe("POST /api/assistant/chat", () => {
    it("enforces aiOptOut, Pro access, GROQ_API_KEY, rate limits, and missing message", async () => {
      mockGetSettings.mockResolvedValueOnce({ isPro: true, aiOptOut: true });
      const optOutRes = await chatPost(
        new NextRequest("http://localhost:3000/api/assistant/chat", {
          method: "POST",
          body: JSON.stringify({ message: "hi" }),
        })
      );
      expect(optOutRes.status).toBe(403);

      mockRequireUser.mockResolvedValueOnce({ uid: "u2", user: { email: "free@example.com" } });
      mockGetSettings.mockResolvedValueOnce({ isPro: false, aiOptOut: false });
      const freeRes = await chatPost(
        new NextRequest("http://localhost:3000/api/assistant/chat", {
          method: "POST",
          body: JSON.stringify({ message: "hi" }),
        })
      );
      expect(freeRes.status).toBe(403);

      vi.stubEnv("GROQ_API_KEY", "");
      const noKeyRes = await chatPost(
        new NextRequest("http://localhost:3000/api/assistant/chat", {
          method: "POST",
          body: JSON.stringify({ message: "hi" }),
        })
      );
      expect(noKeyRes.status).toBe(500);
      vi.stubEnv("GROQ_API_KEY", "test-groq-key");

      mockRedisIncr.mockResolvedValueOnce(26);
      const globalLimitRes = await chatPost(
        new NextRequest("http://localhost:3000/api/assistant/chat", {
          method: "POST",
          body: JSON.stringify({ message: "hi" }),
        })
      );
      expect(globalLimitRes.status).toBe(429);

      mockRedisIncr.mockResolvedValueOnce(1).mockResolvedValueOnce(9);
      const userLimitRes = await chatPost(
        new NextRequest("http://localhost:3000/api/assistant/chat", {
          method: "POST",
          body: JSON.stringify({ message: "hi" }),
        })
      );
      expect(userLimitRes.status).toBe(429);

      const noMsgRes = await chatPost(
        new NextRequest("http://localhost:3000/api/assistant/chat", {
          method: "POST",
          body: JSON.stringify({}),
        })
      );
      expect(noMsgRes.status).toBe(400);
    });

    it("executes tools and handles groq errors", async () => {
      mockListExpenses.mockResolvedValueOnce([{ id: "e1", amount: 100, category: "Food", date: "2026-01-01" }]);
      mockCreateExpense.mockResolvedValueOnce({ id: "e2", amount: 50, category: "Food" });
      mockListWatchlist.mockResolvedValueOnce([{ id: "w1", title: "Dune", type: "movie", status: "completed" }]);
      mockAddWatchlistItem.mockResolvedValueOnce({ id: "w2", title: "Arcane", type: "anime" });
      mockGetWatchlistItem.mockResolvedValueOnce({ id: "w1", title: "Dune", type: "movie", status: "watching" });
      mockUpdateWatchlistItem.mockResolvedValueOnce({ id: "w1", status: "completed" });
      mockListSubscriptions.mockResolvedValueOnce([{ id: "s1", name: "Spotify", cost: 119, billingCycle: "monthly" }]);
      mockGetPortfolio.mockResolvedValueOnce([{ id: "a1", name: "Nifty", symbol: "NIFTY", type: "etf", quantity: 2, currentPrice: 100 }]);

      mockExecuteGroqChatWithTools.mockImplementationOnce(async ({ executeTool }: any) => {
        await executeTool("listExpenses", {});
        await executeTool("createExpense", { amount: 50, category: "Food", date: "2026-01-02", description: "Tea" });
        await executeTool("listWatchlist", {});
        await executeTool("addWatchlistItem", { title: "Arcane", type: "anime", status: "watching" });
        await executeTool("updateWatchlistItem", { id: "w1", status: "completed" });
        await executeTool("listSubscriptions", {});
        await executeTool("getPortfolio", {});
        const unknown = await executeTool("unknownTool", {});
        expect(unknown.error).toContain("Unknown tool");
        return "All done";
      });

      const okRes = await chatPost(
        new NextRequest("http://localhost:3000/api/assistant/chat", {
          method: "POST",
          body: JSON.stringify({ message: "summarize", history: [] }),
        })
      );
      expect(okRes.status).toBe(200);
      const okJson = await okRes.json();
      expect(okJson.reply).toBe("All done");
      expect(okJson.history).toHaveLength(2);

      mockExecuteGroqChatWithTools.mockRejectedValueOnce(new Error("Groq down"));
      const errRes = await chatPost(
        new NextRequest("http://localhost:3000/api/assistant/chat", {
          method: "POST",
          body: JSON.stringify({ message: "hi" }),
        })
      );
      expect(errRes.status).toBe(503);
    });
  });
});
