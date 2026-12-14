import { after } from "next/server";
import { env } from "@/lib/utils";
import { encrypt, validateEncryptionKey } from "@/lib/utils/encryption";
import { notifyError } from "@/lib/utils/error-notifier";
import { DomainEvent } from "./types";

const DEFAULT_MONOLITH_API_URL = "https://monolith-postbacks.adithyakrishnan.com";
const MAX_BODY_BYTES = 16_000;
const TIMEOUT_MS = 10_000;
const RETRY_DELAY_MS = process.env.VITEST ? 15 : 750;
const MAX_QUEUED_EVENTS = 50;
const ALERT_THROTTLE_MS = 15 * 60 * 1000;

let mutedUntil = 0;
let lastWarnSentAt = 0;
let lastAlertSentAt = 0;
const recentEvents = new Map<string, number>();
const DUP_WINDOW_MS = 500;

const pendingEvents: DomainEvent[] = [];

function resolveEndpoint(): string | null {
  const rawUrl = process.env.MONOLITH_API_URL || DEFAULT_MONOLITH_API_URL;
  if (!rawUrl) return null;
  return `${rawUrl.replace(/\/$/, "")}/api/v1/events/postback`;
}

function authHeader(): Record<string, string> | null {
  const key = process.env.MONOLITH_API_KEY;
  return key ? { Authorization: `Bearer ${key}` } : null;
}

function queueFailedEvent(event: DomainEvent): void {
  const exists = pendingEvents.some(
    (e) =>
      (e.eventId && e.eventId === event.eventId) ||
      (e.eventType === event.eventType && e.entityId === event.entityId && e.userId === event.userId)
  );
  if (!exists) {
    if (pendingEvents.length >= MAX_QUEUED_EVENTS) {
      pendingEvents.shift();
    }
    pendingEvents.push(event);
  }
}

function triggerColdStartWarn(
  endpoint: string,
  event: DomainEvent,
  reason: string,
  status: number
): void {
  const now = Date.now();
  if (now - lastWarnSentAt < ALERT_THROTTLE_MS) return;
  lastWarnSentAt = now;

  notifyError({
    context: "Monolith Domain Event Postback (Cold Start)",
    error: new Error(`Initial postback attempt failed, retrying: ${reason}`),
    status,
    isCritical: false,
    userId: event.userId,
    userEmail: event.userEmail ?? null,
    extraFields: {
      Endpoint: endpoint,
      "Failed Event": event.eventType,
      Attempt: "1/2 (Retrying)",
    },
  });
}

function triggerPostbackAlert(
  endpoint: string,
  event: DomainEvent,
  reason: string,
  status: number
): void {
  const now = Date.now();
  if (now - lastAlertSentAt < ALERT_THROTTLE_MS) return;
  lastAlertSentAt = now;

  notifyError({
    context: "Monolith Domain Event Postback",
    error: new Error(`Domain event postback failed after retry: ${reason}`),
    status,
    isCritical: true,
    userId: event.userId,
    userEmail: event.userEmail ?? null,
    extraFields: {
      Endpoint: endpoint,
      "Failed Event": event.eventType,
      Attempt: "2/2 (Failed)",
      "Queued Events": String(pendingEvents.length + 1),
    },
  });
}

type AttemptOutcome =
  | { kind: "ok" }
  | { kind: "drop" }
  | { kind: "rate_limited"; retryAfter: number }
  | { kind: "retryable"; reason: string; status: number };

async function sendSingleAttempt(
  endpoint: string,
  auth: Record<string, string>,
  body: string,
  eventType: string,
  verbose: boolean
): Promise<AttemptOutcome> {
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!response) {
      return { kind: "retryable", reason: "Empty response", status: 503 };
    }

    if (response.status === 429) {
      const retryAfter = Number(response.headers?.get("Retry-After")) || 60;
      return { kind: "rate_limited", retryAfter };
    }

    if (response.status === 400) {
      console.warn(`[DomainEvent] Rejected "${eventType}" — not in monolith allowlist`);
      return { kind: "drop" };
    }

    if (!response.ok) {
      return {
        kind: "retryable",
        reason: `HTTP ${response.status} ${response.statusText}`,
        status: response.status,
      };
    }

    if (verbose) console.log(`[DomainEvent] ${response.status} — ${eventType}`);
    return { kind: "ok" };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return { kind: "retryable", reason: msg, status: 503 };
  }
}

async function dispatchPostback(event: DomainEvent): Promise<boolean> {
  const environment = env.ENVIRONMENT;
  const verbose = environment !== "production";

  if (Date.now() < mutedUntil) return false;

  const endpoint = resolveEndpoint();
  const auth = authHeader();
  if (!endpoint || !auth) {
    if (verbose && !auth) {
      console.warn("[DomainEvent] MONOLITH_API_KEY unset; skipping", event.eventType);
    }
    return false;
  }

  const rawPayload: Record<string, unknown> = {
    ...(event.payload ?? {}),
    ...(event.userEmail ? { userEmail: event.userEmail } : {}),
    environment,
  };

  const payload = validateEncryptionKey(env.ENCRYPTION_KEY).valid
    ? {
        encrypted: encrypt(JSON.stringify(rawPayload)),
        environment,
      }
    : rawPayload;

  const body = JSON.stringify({
    sourceApp: "continuum-home",
    eventId: event.eventId || crypto.randomUUID(),
    eventType: event.eventType,
    userId: event.userId,
    entityId: event.entityId || event.userId,
    itemCount: event.itemCount ?? 1,
    timestamp: Date.now(),
    payload,
  });

  if (body.length > MAX_BODY_BYTES) {
    if (verbose) console.warn(`[DomainEvent] Dropped oversized "${event.eventType}" event`);
    return false;
  }

  const first = await sendSingleAttempt(endpoint, auth, body, event.eventType, verbose);
  if (first.kind === "ok") return true;
  if (first.kind === "drop") return false;
  if (first.kind === "rate_limited") {
    mutedUntil = Date.now() + first.retryAfter * 1000;
    if (verbose) console.warn(`[DomainEvent] Rate limited; muted for ${first.retryAfter}s`);
    return false;
  }

  // First attempt failed with transient/cold-start error: emit non-critical warning and retry once
  if (verbose) console.warn("[DomainEvent] Cold-start / transient attempt failed, retrying:", first.reason);
  triggerColdStartWarn(endpoint, event, first.reason, first.status);

  await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));

  const second = await sendSingleAttempt(endpoint, auth, body, event.eventType, verbose);
  if (second.kind === "ok") return true;
  if (second.kind === "drop") return false;
  if (second.kind === "rate_limited") {
    mutedUntil = Date.now() + second.retryAfter * 1000;
    if (verbose) console.warn(`[DomainEvent] Rate limited; muted for ${second.retryAfter}s`);
    return false;
  }

  if (verbose) console.warn("[DomainEvent] Delivery failed after retry:", second.reason);
  triggerPostbackAlert(endpoint, event, second.reason, second.status);
  queueFailedEvent(event);
  return false;
}

export async function flushPendingDomainEvents(): Promise<{ flushed: number; remaining: number }> {
  if (pendingEvents.length === 0) return { flushed: 0, remaining: 0 };
  let flushed = 0;
  const toProcess = [...pendingEvents];
  for (const ev of toProcess) {
    const success = await dispatchPostback(ev);
    if (success) {
      flushed++;
      const idx = pendingEvents.indexOf(ev);
      if (idx !== -1) pendingEvents.splice(idx, 1);
    } else {
      break;
    }
  }
  return { flushed, remaining: pendingEvents.length };
}

export function getPendingDomainEventsCount(): number {
  return pendingEvents.length;
}

export function resetDomainEventStateForTesting(): void {
  pendingEvents.length = 0;
  lastWarnSentAt = 0;
  lastAlertSentAt = 0;
  mutedUntil = 0;
  recentEvents.clear();
}

export function recordDomainEvent(event: DomainEvent): void {
  if (typeof window !== "undefined") return;

  const dedupKey = `${event.eventType}:${event.entityId || ""}`;
  const now = Date.now();
  const lastEmitted = recentEvents.get(dedupKey) || 0;
  if (now - lastEmitted < DUP_WINDOW_MS) {
    return;
  }
  recentEvents.set(dedupKey, now);
  if (recentEvents.size > 100) {
    const oldestKey = recentEvents.keys().next().value;
    if (oldestKey) recentEvents.delete(oldestKey);
  }

  after(async () => {
    const success = await dispatchPostback(event);
    if (success && pendingEvents.length > 0) {
      await flushPendingDomainEvents();
    }
  });
}
