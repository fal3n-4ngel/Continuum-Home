import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { SubscriptionSchema } from "@/lib/firebase/validators/subscription.schema";
import { FirebaseUserSchema } from "@/lib/firebase/validators/user.schema";
import { WatchlistItemSchema } from "@/lib/firebase/validators/watchlist.schema";
import { safeLocalStorage } from "@/lib/utils/storage";

const anilistQueryMock = vi.fn();
const traktRequestMock = vi.fn();

vi.mock("@/lib/integrations", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/integrations")>();
  return {
    ...actual,
    anilistQuery: anilistQueryMock,
    traktRequest: traktRequestMock,
  };
});

const { pushWatchlistUpdate } = await import("@/lib/firebase/sync-push");

describe("Zod validator schemas", () => {
  it("validates SubscriptionSchema, FirebaseUserSchema, and WatchlistItemSchema", () => {
    expect(
      SubscriptionSchema.safeParse({
        id: "s1",
        name: "Spotify",
        cost: 119,
        billingCycle: "monthly",
        nextBillingDate: "2026-05-01",
        icon: null,
        createdAt: 1,
      }).success
    ).toBe(true);

    expect(
      FirebaseUserSchema.safeParse({
        uid: "u1",
        email: "u@example.com",
        displayName: "User",
        photoURL: null,
        idToken: "tok",
      }).success
    ).toBe(true);

    expect(
      WatchlistItemSchema.safeParse({
        id: "w1",
        title: "Frieren",
        type: "anime",
        status: "completed",
        progress: 28,
        totalEpisodes: 28,
        rating: 10,
        coverImage: null,
        year: 2023,
        updatedAt: 1,
        createdAt: 1,
      }).success
    ).toBe(true);
  });
});

describe("pushWatchlistUpdate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    safeLocalStorage.setItem("anilist_token", "ani-tok");
    safeLocalStorage.setItem("trakt_access_token", "trakt-tok");
  });

  afterEach(() => {
    safeLocalStorage.removeItem("anilist_token");
    safeLocalStorage.removeItem("trakt_access_token");
  });

  it("pushes anime updates to AniList and Trakt (completed + watchlist remove)", async () => {
    anilistQueryMock.mockResolvedValueOnce({ data: {} });
    traktRequestMock
      .mockResolvedValueOnce([{ number: 1, episodes: [{ number: 1 }] }]) // seasons
      .mockResolvedValueOnce({}) // sync/history
      .mockResolvedValueOnce({}); // sync/watchlist/remove

    await pushWatchlistUpdate(
      "id-tok",
      {
        id: "w1",
        title: "Frieren",
        type: "anime",
        status: "plan_to_watch",
        progress: 0,
        totalEpisodes: 28,
        rating: 9,
        coverImage: null,
        year: 2023,
        anilistId: 154587,
        traktId: 999,
        updatedAt: 1,
        createdAt: 1,
      },
      { status: "completed", progress: 28 }
    );

    expect(anilistQueryMock).toHaveBeenCalledOnce();
    expect(traktRequestMock).toHaveBeenCalledTimes(3);
  });

  it("pushes movie completed and plan_to_watch additions to Trakt and handles errors", async () => {
    traktRequestMock.mockResolvedValue({});

    await pushWatchlistUpdate(
      "id-tok",
      {
        id: "m1",
        title: "Dune",
        type: "movie",
        status: "watching",
        progress: 0,
        totalEpisodes: null,
        rating: null,
        coverImage: null,
        year: 2021,
        traktId: 123,
        updatedAt: 1,
        createdAt: 1,
      },
      { status: "completed" }
    );

    await pushWatchlistUpdate(
      "id-tok",
      {
        id: "m2",
        title: "Dune 2",
        type: "movie",
        status: "watching",
        progress: 0,
        totalEpisodes: null,
        rating: null,
        coverImage: null,
        year: 2024,
        traktId: 456,
        updatedAt: 1,
        createdAt: 1,
      },
      { status: "plan_to_watch" }
    );

    traktRequestMock.mockRejectedValueOnce(new Error("trakt down"));
    await expect(
      pushWatchlistUpdate(
        "id-tok",
        {
          id: "m3",
          title: "Err",
          type: "movie",
          status: "watching",
          progress: 0,
          totalEpisodes: null,
          rating: null,
          coverImage: null,
          year: 2024,
          traktId: 789,
          updatedAt: 1,
          createdAt: 1,
        },
        { status: "completed" }
      )
    ).resolves.toBeUndefined();
  });
});
