import { NextRequest, NextResponse } from "next/server";
import { withUser } from "@/lib/utils/route-handlers";
import { buildCalendarFeedUrls } from "@/lib/auth";
import {
  adminGetCalendarTokenVersion,
  adminRegenerateCalendarToken,
} from "@/lib/firebase/firebase-admin";

export const dynamic = "force-dynamic";

export const GET = withUser("GET /api/calendar/token", async (req: NextRequest, session) => {
  const version = await adminGetCalendarTokenVersion(session.uid);
  const origin = req.nextUrl.origin;
  const { httpsUrl, webcalUrl } = buildCalendarFeedUrls(session.uid, version, origin);
  return NextResponse.json({ url: httpsUrl, webcalUrl, version });
});

export const POST = withUser("POST /api/calendar/token", async (req: NextRequest, session) => {
  const version = await adminRegenerateCalendarToken(session.uid);
  const origin = req.nextUrl.origin;
  const { httpsUrl, webcalUrl } = buildCalendarFeedUrls(session.uid, version, origin);
  return NextResponse.json({ url: httpsUrl, webcalUrl, version });
});
