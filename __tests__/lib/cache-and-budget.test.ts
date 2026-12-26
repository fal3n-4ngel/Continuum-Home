import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const redisMock = {
  get: vi.fn(),
  set: vi.fn(),
  del: vi.fn(),
  incr: vi.fn(),
  expire: vi.fn(),
};

vi.mock("@/lib/utils/redis", () => ({ redis: redisMock }));
vi.mock("@/lib/utils", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/utils")>();
  return { ...actual, redis: redisMock };
});

const { cacheGet, cacheSet, cacheInvalidate } = await import("@/lib/utils/cache");
const { reserveAiCall, acquireGenerationLock, isAiQuotaError } = await import("@/lib/integrations/gemini-budget");

describe("cacheGet / cacheSet / cacheInvalidate", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.useRealTimers());

  it("uses Redis when available and falls back to localStore on Redis error", async () => {
    redisMock.get.mockResolvedValueOnce({ ok: 1 });
    expect(await cacheGet("k1")).toEqual({ ok: 1 });

    redisMock.get.mockResolvedValueOnce(null);
    expect(await cacheGet("k2")).toBeUndefined();

    redisMock.set.mockResolvedValueOnce("OK");
    await cacheSet("k1", { ok: 2 }, 5000);
    expect(redisMock.set).toHaveBeenCalledWith("k1", { ok: 2 }, { px: 5000 });

    redisMock.del.mockResolvedValueOnce(1);
    await cacheInvalidate("k1");
    expect(redisMock.del).toHaveBeenCalledWith("k1");

    // Fallback to localStore when Redis throws
    redisMock.set.mockRejectedValueOnce(new Error("redis down"));
    await cacheSet("local-k", "v1", 5000);

    redisMock.get.mockRejectedValueOnce(new Error("redis down"));
    expect(await cacheGet("local-k")).toBe("v1");

    // Expiry in localStore
    vi.useFakeTimers();
    vi.advanceTimersByTime(6000);
    redisMock.get.mockRejectedValueOnce(new Error("redis down"));
    expect(await cacheGet("local-k")).toBeUndefined();

    redisMock.del.mockRejectedValueOnce(new Error("redis down"));
    await expect(cacheInvalidate("local-k")).resolves.toBeUndefined();
  });
});

describe("gemini-budget", () => {
  beforeEach(() => vi.clearAllMocks());

  it("reserves AI calls and handles Redis errors permissively", async () => {
    redisMock.incr.mockResolvedValueOnce(1);
    redisMock.expire.mockResolvedValueOnce(1);
    expect(await reserveAiCall()).toBe(true);
    expect(redisMock.expire).toHaveBeenCalledOnce();

    redisMock.incr.mockResolvedValueOnce(999999);
    expect(await reserveAiCall()).toBe(false);

    redisMock.incr.mockRejectedValueOnce(new Error("fail"));
    expect(await reserveAiCall()).toBe(true);
  });

  it("acquires generation lock and detects quota errors", async () => {
    redisMock.set.mockResolvedValueOnce("OK");
    expect(await acquireGenerationLock("u1", "movies", "2026-12-26")).toBe(true);

    redisMock.set.mockResolvedValueOnce(null);
    expect(await acquireGenerationLock("u1", "movies", "2026-12-26")).toBe(false);

    redisMock.set.mockRejectedValueOnce(new Error("fail"));
    expect(await acquireGenerationLock("u1", "movies", "2026-12-26")).toBe(true);

    expect(isAiQuotaError(new Error("429 Too Many Requests"))).toBe(true);
    expect(isAiQuotaError("RESOURCE_EXHAUSTED")).toBe(true);
    expect(isAiQuotaError(new Error("other"))).toBe(false);
  });
});
