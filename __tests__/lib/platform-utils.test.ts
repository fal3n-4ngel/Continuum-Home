import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import webpush from "web-push";
import { sendResendEmail } from "@/lib/email/resend";
import { isPushConfigured, getVapidPublicKey, sendWebPush } from "@/lib/push/web-push";
import {
  setClientAuthSession,
  clearClientAuthSession,
  isClientAuthSessionPresent,
} from "@/lib/auth/session-cookie";
import {
  signUnsubscribeToken,
  verifyUnsubscribeToken,
  buildUnsubscribeUrl,
  signGuestUnsubscribeToken,
  verifyGuestUnsubscribeToken,
  buildGuestUnsubscribeUrl,
} from "@/lib/auth/unsubscribe";
import { friendlyAuthErrorMessage, POPUP_FALLBACK_CODES } from "@/lib/auth/auth-errors";
import { getSubLogoUrl } from "@/lib/finance/subscription-logos";

describe("sendResendEmail", () => {
  afterEach(() => vi.restoreAllMocks());

  it("returns error when apiKey or recipient is missing", async () => {
    const res = await sendResendEmail({ to: "", subject: "Hi", html: "<p>Hi</p>", apiKey: "k" });
    expect(res.ok).toBe(false);
  });

  it("sends email via Resend API and handles HTTP errors", async () => {
    vi.spyOn(global, "fetch").mockResolvedValueOnce(new Response("{}", { status: 200 }));
    const ok = await sendResendEmail({
      to: "user@example.com",
      subject: "Test",
      html: "<p>Body</p>",
      text: "Body",
      headers: { "List-Unsubscribe": "<https://x/unsub>" },
      apiKey: "re_test_123",
    });
    expect(ok).toEqual({ ok: true });

    vi.spyOn(global, "fetch").mockResolvedValueOnce(new Response("Rate limit", { status: 429 }));
    const fail = await sendResendEmail({
      to: "user@example.com",
      subject: "Test",
      html: "<p>Body</p>",
      apiKey: "re_test_123",
    });
    expect(fail).toEqual({ ok: false, error: "Rate limit" });
  });
});

describe("web-push", () => {
  const origPub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const origPriv = process.env.VAPID_PRIVATE_KEY;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = "pub-key";
    process.env.VAPID_PRIVATE_KEY = "priv-key";
  });

  afterEach(() => {
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = origPub;
    process.env.VAPID_PRIVATE_KEY = origPriv;
    vi.restoreAllMocks();
  });

  it("reports configuration and sends/handles web push errors", async () => {
    expect(isPushConfigured()).toBe(true);
    expect(getVapidPublicKey()).toBe("pub-key");

    const sub = { endpoint: "https://push.example/1", keys: { p256dh: "a", auth: "b" } };
    vi.spyOn(webpush, "sendNotification").mockResolvedValueOnce({} as any);
    expect(await sendWebPush(sub, { title: "Hi", body: "Msg" })).toBe(true);

    vi.spyOn(webpush, "sendNotification").mockRejectedValueOnce({ statusCode: 410 });
    expect(await sendWebPush(sub, { title: "Hi", body: "Msg" })).toBe(false);

    vi.spyOn(webpush, "sendNotification").mockRejectedValueOnce(new Error("boom"));
    expect(await sendWebPush(sub, { title: "Hi", body: "Msg" })).toBe(false);

    delete process.env.VAPID_PRIVATE_KEY;
    expect(isPushConfigured()).toBe(false);
    expect(await sendWebPush(sub, { title: "Hi", body: "Msg" })).toBe(false);
  });
});

describe("session-cookie", () => {
  afterEach(() => clearClientAuthSession());

  it("sets, reads, and clears client auth session", () => {
    clearClientAuthSession();
    expect(isClientAuthSessionPresent()).toBe(false);
    setClientAuthSession();
    expect(isClientAuthSessionPresent()).toBe(true);
    clearClientAuthSession();
    expect(isClientAuthSessionPresent()).toBe(false);
  });
});

describe("unsubscribe tokens & URLs", () => {
  it("signs, verifies, and builds user and guest unsubscribe URLs", () => {
    const token = signUnsubscribeToken("uid-1");
    expect(verifyUnsubscribeToken("uid-1", token)).toBe(true);
    expect(verifyUnsubscribeToken("uid-2", token)).toBe(false);
    expect(verifyUnsubscribeToken("", token)).toBe(false);
    expect(verifyUnsubscribeToken("uid-1", "deadbeef")).toBe(false);
    expect(buildUnsubscribeUrl("uid-1", "expenses")).toContain("/api/unsubscribe?");

    const gToken = signGuestUnsubscribeToken(" Guest@Example.COM ");
    expect(verifyGuestUnsubscribeToken("guest@example.com", gToken)).toBe(true);
    expect(verifyGuestUnsubscribeToken("", gToken)).toBe(false);
    expect(buildGuestUnsubscribeUrl("Guest@Example.com")).toContain("category=subscriptions");
  });
});

describe("auth-errors & subscription-logos", () => {
  it("maps Firebase auth error codes to friendly messages", () => {
    expect(friendlyAuthErrorMessage({ code: "auth/popup-blocked" })).toContain("popup");
    expect(friendlyAuthErrorMessage({ code: "auth/network-request-failed" })).toContain("blocked");
    expect(friendlyAuthErrorMessage({ code: "auth/popup-closed-by-user" })).toContain("closed");
    expect(friendlyAuthErrorMessage({ code: "auth/unauthorized-domain" })).toContain("domain");
    expect(friendlyAuthErrorMessage({ message: "Custom error" })).toBe("Custom error");
    expect(friendlyAuthErrorMessage({})).toBe("Sign-in failed. Please try again.");
    expect(POPUP_FALLBACK_CODES.has("auth/popup-blocked")).toBe(true);
  });

  it("matches known subscription logos and returns null for unknown", () => {
    expect(getSubLogoUrl("Netflix Premium")).toBe("https://logo.clearbit.com/netflix.com");
    expect(getSubLogoUrl("Random Local Gym")).toBeNull();
  });
});
