import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { toErrorResponse } from "@/lib/utils";
import {
  listExpenses,
  listWatchlist,
  listSubscriptions,
  getPortfolio,
  getSettings,
  listFriends,
} from "@/lib/firebase";
import { ensureUserSettings } from "@/lib/services/settings.service";
import { adminListSharedSplits, adminListFriendRequests } from "@/lib/firebase/firebase-admin";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await requireUser(req);

    const [expenses, watchlist, subscriptions, portfolio, existingSettings, friends, sharedSplits, friendRequests] = await Promise.all([
      listExpenses(session),
      listWatchlist(session),
      listSubscriptions(session),
      getPortfolio(session),
      getSettings(session),
      listFriends(session).catch(() => []),
      adminListSharedSplits(session.uid).catch(() => []),
      adminListFriendRequests(session.uid).catch(() => []),
    ]);

    const settings = await ensureUserSettings(session, existingSettings);

    return NextResponse.json({
      expenses,
      watchlist,
      subscriptions,
      portfolio: portfolio || { assets: [] },
      settings: settings || { timeFilter: "all", salaryDay: 1 },
      friends,
      sharedSplits,
      friendRequests,
    });
  } catch (error) {
    return toErrorResponse(error, "GET /api/bootstrap");
  }
}
