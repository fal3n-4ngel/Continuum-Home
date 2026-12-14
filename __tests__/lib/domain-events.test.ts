// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  recordDomainEvent,
  flushPendingDomainEvents,
  getPendingDomainEventsCount,
  resetDomainEventStateForTesting,
} from "@/lib/domain-events/client";
import { DOMAIN_EVENTS } from "@/lib/domain-events/types";
import { decrypt } from "@/lib/utils/encryption";
import * as errorNotifier from "@/lib/utils/error-notifier";

vi.mock("next/server", () => ({
  after: (fn: () => Promise<void>) => fn(),
}));

vi.mock("@/lib/utils/error-notifier", () => ({
  notifyError: vi.fn(),
}));

describe("Domain Events Client Resilience & Retry Queue", () => {
  const originalFetch = globalThis.fetch;
  const originalEnvKey = process.env.MONOLITH_API_KEY;

  beforeEach(() => {
    resetDomainEventStateForTesting();
    process.env.MONOLITH_API_KEY = "test-api-key";
    vi.clearAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (originalEnvKey !== undefined) {
      process.env.MONOLITH_API_KEY = originalEnvKey;
    } else {
      delete process.env.MONOLITH_API_KEY;
    }
  });

  it("emits cold-start warn on first failure, retries, and escalates to critical alert if retry fails", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
      statusText: "Service Unavailable",
    } as Response);

    recordDomainEvent({
      eventType: DOMAIN_EVENTS.EXPENSE_UPDATED,
      userId: "user-123",
      entityId: "exp-1",
      payload: { amount: 50 },
    });

    await new Promise((r) => setTimeout(r, 50));

    expect(getPendingDomainEventsCount()).toBe(1);
    expect(errorNotifier.notifyError).toHaveBeenCalledTimes(2);
    expect(errorNotifier.notifyError).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        context: "Monolith Domain Event Postback (Cold Start)",
        status: 503,
        isCritical: false,
        userId: "user-123",
      })
    );
    expect(errorNotifier.notifyError).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        context: "Monolith Domain Event Postback",
        status: 503,
        isCritical: true,
        userId: "user-123",
      })
    );
  });

  it("only emits cold-start warning when retry succeeds after initial timeout", async () => {
    globalThis.fetch = vi
      .fn()
      .mockRejectedValueOnce(new Error("The operation was aborted due to timeout"))
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        statusText: "OK",
      } as Response);

    recordDomainEvent({
      eventType: DOMAIN_EVENTS.EXPENSE_CREATED,
      userId: "user-cold",
      entityId: "exp-cold-1",
    });

    await new Promise((r) => setTimeout(r, 50));

    expect(getPendingDomainEventsCount()).toBe(0);
    expect(errorNotifier.notifyError).toHaveBeenCalledTimes(1);
    expect(errorNotifier.notifyError).toHaveBeenCalledWith(
      expect.objectContaining({
        context: "Monolith Domain Event Postback (Cold Start)",
        status: 503,
        isCritical: false,
        userId: "user-cold",
      })
    );
  });

  it("throttles Discord error alert so duplicate events within 15 minutes do not spam alerts", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
      statusText: "Service Unavailable",
    } as Response);

    recordDomainEvent({
      eventType: DOMAIN_EVENTS.EXPENSE_CREATED,
      userId: "user-123",
      entityId: "exp-10",
    });
    await new Promise((r) => setTimeout(r, 50));

    recordDomainEvent({
      eventType: DOMAIN_EVENTS.EXPENSE_UPDATED,
      userId: "user-123",
      entityId: "exp-11",
    });
    await new Promise((r) => setTimeout(r, 50));

    expect(getPendingDomainEventsCount()).toBe(2);
    expect(errorNotifier.notifyError).toHaveBeenCalledTimes(2);
  });

  it("flushes pending events successfully when postback service recovers", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
      statusText: "Service Unavailable",
    } as Response);

    recordDomainEvent({
      eventType: DOMAIN_EVENTS.EXPENSE_UPDATED,
      userId: "user-123",
      entityId: "exp-20",
    });
    await new Promise((r) => setTimeout(r, 50));

    expect(getPendingDomainEventsCount()).toBe(1);

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      statusText: "OK",
    } as Response);

    const result = await flushPendingDomainEvents();
    expect(result.flushed).toBe(1);
    expect(result.remaining).toBe(0);
    expect(getPendingDomainEventsCount()).toBe(0);
  });

  it("encrypts audit payload and userEmail with v2: AES-256-GCM before publishing to BigQuery postback", async () => {
    const prevEncKey = process.env.ENCRYPTION_KEY;
    process.env.ENCRYPTION_KEY = "test-audit-encryption-key-minimum-32-chars-9182";

    try {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        statusText: "OK",
      } as Response);
      globalThis.fetch = fetchMock;

      recordDomainEvent({
        eventType: DOMAIN_EVENTS.EXPENSE_CREATED,
        userId: "user-enc-1",
        userEmail: "alice@example.com",
        entityId: "exp-enc-1",
        payload: { title: "Flight Ticket", amount: 12500 },
      });

      await new Promise((r) => setTimeout(r, 50));

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const sentBody = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);
      expect(sentBody.eventType).toBe(DOMAIN_EVENTS.EXPENSE_CREATED);
      expect(sentBody.userId).toBe("user-enc-1");
      expect(sentBody.payload.title).toBeUndefined();
      expect(sentBody.payload.userEmail).toBeUndefined();
      expect(sentBody.payload.encrypted).toMatch(/^v2:[0-9a-f]+:[0-9a-f]+:[0-9a-f]+$/);

      const decryptedPayload = JSON.parse(decrypt(sentBody.payload.encrypted));
      expect(decryptedPayload.title).toBe("Flight Ticket");
      expect(decryptedPayload.amount).toBe(12500);
      expect(decryptedPayload.userEmail).toBe("alice@example.com");
    } finally {
      if (prevEncKey !== undefined) {
        process.env.ENCRYPTION_KEY = prevEncKey;
      } else {
        delete process.env.ENCRYPTION_KEY;
      }
    }
  });
});
