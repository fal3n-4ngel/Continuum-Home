import { NextRequest, NextResponse } from "next/server";
import { verifyCalendarToken } from "@/lib/auth";
import { buildSubscriptionsIcs } from "@/lib/calendar/ics";
import {
  adminGetCalendarTokenVersion,
  adminListSubscriptionsCached,
  adminListSharedSubscriptionsCached,
} from "@/lib/firebase/firebase-admin";
import { toErrorResponse } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const uid = req.nextUrl.searchParams.get("uid")?.trim() || "";
    const token = req.nextUrl.searchParams.get("token")?.trim() || "";

    if (!uid || !token) {
      return NextResponse.json({ error: "Missing uid or token" }, { status: 401 });
    }

    const version = await adminGetCalendarTokenVersion(uid);
    if (!verifyCalendarToken(uid, token, version)) {
      return NextResponse.json({ error: "Invalid or revoked calendar token" }, { status: 401 });
    }

    const [subscriptions, sharedSubscriptions] = await Promise.all([
      adminListSubscriptionsCached(uid),
      adminListSharedSubscriptionsCached(uid),
    ]);

    const icsBody = buildSubscriptionsIcs({
      subscriptions,
      sharedSubscriptions,
    });

    return new NextResponse(icsBody, {
      status: 200,
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": 'inline; filename="continuum-subscriptions.ics"',
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (error) {
    return toErrorResponse(error, "GET /api/calendar/subscriptions.ics");
  }
}
