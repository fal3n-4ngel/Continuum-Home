import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { fetchOMDbPoster } from "@/lib/integrations/omdb";
import { anilistQuery, AniListError } from "@/lib/integrations/anilist";
import { traktRequest, TraktError } from "@/lib/integrations/trakt-client";

const { redisMock, firestoreDocMock, dbMock, listAllUsersMock, reportCronSummaryMock } = vi.hoisted(() => {
  const firestoreDocMock = { get: vi.fn(), set: vi.fn() };
  return {
    redisMock: { get: vi.fn(), set: vi.fn() },
    firestoreDocMock,
    dbMock: {
      collection: vi.fn(() => ({
        doc: vi.fn(() => ({
          collection: vi.fn(() => ({
            doc: vi.fn(() => firestoreDocMock),
          })),
        })),
      })),
    },
    listAllUsersMock: vi.fn(),
    reportCronSummaryMock: vi.fn(),
  };
});

vi.mock("@/lib/utils", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/utils")>();
  return { ...actual, redis: redisMock };
});
vi.mock("@/lib/firebase/firebase-admin", () => ({
  getAdminDb: () => dbMock,
  listAllUsers: listAllUsersMock,
}));
vi.mock("@/lib/cron/cron-alert", () => ({
  reportCronSummary: reportCronSummaryMock,
}));

const { hasCronBeenSentToday, markCronAsSentToday } = await import("@/lib/cron/cron-guard");
const { runUserCron } = await import("@/lib/cron/run-user-cron");

describe("omdb, anilist, trakt-client", () => {
  afterEach(() => vi.restoreAllMocks());

  it("fetchOMDbPoster handles missing id, valid poster, N/A, and errors", async () => {
    expect(await fetchOMDbPoster(null)).toBeNull();

    vi.spyOn(global, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ Poster: "https://img/p.jpg" }), { status: 200 })
    );
    expect(await fetchOMDbPoster("tt123")).toBe("https://img/p.jpg");

    vi.spyOn(global, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ Poster: "N/A" }), { status: 200 })
    );
    expect(await fetchOMDbPoster("tt123")).toBeNull();

    vi.spyOn(global, "fetch").mockRejectedValueOnce(new Error("net"));
    expect(await fetchOMDbPoster("tt123")).toBeNull();
  });

  it("anilistQuery handles data, GraphQL errors, and HTTP errors", async () => {
    vi.spyOn(global, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ data: { Viewer: { id: 1 } } }), { status: 200 })
    );
    expect(await anilistQuery("query{}", {}, "tok")).toEqual({ data: { Viewer: { id: 1 } } });

    vi.spyOn(global, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ errors: [{ message: "Bad query" }] }), { status: 200 })
    );
    await expect(anilistQuery("bad")).rejects.toThrow(AniListError);

    vi.spyOn(global, "fetch").mockResolvedValueOnce(new Response("Err", { status: 500, statusText: "ISE" }));
    await expect(anilistQuery("bad")).rejects.toThrow(AniListError);
  });

  it("traktRequest handles JSON, empty response, invalid JSON, and HTTP errors", async () => {
    vi.spyOn(global, "fetch").mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    expect(await traktRequest("tok", "users/me")).toEqual({ ok: true });

    vi.spyOn(global, "fetch").mockResolvedValueOnce(new Response("", { status: 200 }));
    expect(await traktRequest(undefined, "/sync")).toBeNull();

    vi.spyOn(global, "fetch").mockResolvedValueOnce(new Response("{bad", { status: 200 }));
    await expect(traktRequest("tok", "/sync")).rejects.toThrow(TraktError);

    vi.spyOn(global, "fetch").mockResolvedValueOnce(new Response("Forbidden", { status: 403 }));
    await expect(traktRequest("tok", "/sync")).rejects.toThrow(TraktError);
  });
});

describe("cron-guard & runUserCron", () => {
  beforeEach(() => vi.clearAllMocks());

  it("checks and marks cron locks across Redis and Firestore fallback", async () => {
    redisMock.get.mockResolvedValueOnce("1");
    expect(await hasCronBeenSentToday("expenses", "u1", "2026-12-26")).toBe(true);

    redisMock.get.mockRejectedValueOnce(new Error("redis down"));
    firestoreDocMock.get.mockResolvedValueOnce({ exists: true });
    expect(await hasCronBeenSentToday("expenses", "u1", "2026-12-26")).toBe(true);

    redisMock.get.mockResolvedValueOnce(null);
    firestoreDocMock.get.mockResolvedValueOnce({ exists: false });
    expect(await hasCronBeenSentToday("expenses", "u1", "2026-12-26")).toBe(false);

    redisMock.set.mockResolvedValueOnce("OK");
    firestoreDocMock.set.mockResolvedValueOnce(undefined);
    await markCronAsSentToday("expenses", "u1", "2026-12-26");
    expect(redisMock.set).toHaveBeenCalledOnce();
    expect(firestoreDocMock.set).toHaveBeenCalledOnce();
  });

  it("runs user cron with sent, skipped, and failed outcomes", async () => {
    listAllUsersMock.mockResolvedValueOnce([
      { uid: "u1", email: "a@x.com" },
      { uid: "u2", email: "b@x.com" },
      { uid: "u3", email: "c@x.com" },
    ]);

    const summary = await runUserCron(
      "test-job",
      async (u) => {
        if (u.uid === "u1") return { sent: true };
        if (u.uid === "u2") return { sent: false, reason: "opted-out" };
        throw new Error("boom");
      },
      { concurrency: 2 }
    );

    expect(summary.usersProcessed).toBe(3);
    expect(summary.sentCount).toBe(1);
    expect(summary.skippedCount).toBe(1);
    expect(summary.failedCount).toBe(1);
    expect(reportCronSummaryMock).toHaveBeenCalledOnce();
  });
});
