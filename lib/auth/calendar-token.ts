import crypto from "crypto";
import { env } from "@/lib/utils";

const CALENDAR_SECRET = env.CRON_SECRET || "local-dev-calendar-secret";

export function signCalendarToken(uid: string, version: number = 1): string {
  return crypto
    .createHmac("sha256", CALENDAR_SECRET)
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
