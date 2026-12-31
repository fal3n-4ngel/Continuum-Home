/**
 * Copyright 2026 Adithya Krishnan (fal3n-4ngel) — Continuum Home
 * Licensed under the Apache License, Version 2.0 (see LICENSE and NOTICE).
 */
import crypto from "crypto";
import { env } from "@/lib/utils";

function getCalendarSecret(): string {
  if (env.CRON_SECRET) return env.CRON_SECRET;
  if (process.env.NODE_ENV === "production") {
    throw new Error("CRON_SECRET must be configured in production for calendar token signing.");
  }
  return "local-dev-calendar-secret";
}

export function signCalendarToken(uid: string, version: number = 1): string {
  return crypto
    .createHmac("sha256", getCalendarSecret())
    .update(`cal:${uid}:v${version}`)
    .digest("hex");
}

export function verifyCalendarToken(
  uid: string,
  token: string,
  version: number = 1
): boolean {
  if (!uid || !token) return false;
  try {
    const expected = Buffer.from(signCalendarToken(uid, version), "hex");
    const provided = Buffer.from(token.trim(), "hex");
    if (expected.length !== provided.length) return false;
    return crypto.timingSafeEqual(expected, provided);
  } catch {
    return false;
  }
}

export function buildCalendarFeedUrls(
  uid: string,
  version: number = 1,
  origin?: string
): { httpsUrl: string; webcalUrl: string } {
  let baseUrl = origin || env.APP_URL || "https://continuum-home.vercel.app";
  while (baseUrl.endsWith("/")) baseUrl = baseUrl.slice(0, -1);
  const params = new URLSearchParams({
    uid,
    token: signCalendarToken(uid, version),
  });
  const httpsUrl = `${baseUrl}/api/calendar/subscriptions.ics?${params.toString()}`;
  const webcalUrl = httpsUrl.replace(/^https?:\/\//i, "webcal://");
  return { httpsUrl, webcalUrl };
}
