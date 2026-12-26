import { NextResponse } from "next/server";
import { withCron } from "@/lib/utils/route-handlers";
import {
  adminListWatchlist,
  adminSaveDailyRecommendation,
  adminListRecentRecommendationTitles,
  type AdminUser,
} from "@/lib/firebase/firebase-admin";
import { hasCronBeenSentToday, markCronAsSentToday, reportCronAbort, runUserCron } from "@/lib/cron";
import { reserveAiCall } from "@/lib/integrations";
import {
  RECOMMENDATION_TYPES,
  getActiveIstDate,
  generateDailyRecommendationPayload,
} from "@/lib/services/recommendations.service";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

type ProcessResult = { sent: false; reason: string } | { sent: true; generated: number };

async function processUser(user: AdminUser, dateStr: string, force: boolean = false): Promise<ProcessResult> {
  if (user.aiOptOut) {
    return { sent: false, reason: "user opted out of AI" };
  }

  if (!force) {
    const alreadySent = await hasCronBeenSentToday("recommendations", user.uid, dateStr);
    if (alreadySent) {
      return { sent: false, reason: "recommendations already generated today (deduplicated)" };
    }
  }

  const allItems = await adminListWatchlist(user.uid);
  if (allItems.length === 0) {
    return { sent: false, reason: "empty watchlist" };
  }

  const outcomes: boolean[] = [];
  for (const type of RECOMMENDATION_TYPES) {
    outcomes.push(
      await (async () => {
        try {
          const withinBudget = await reserveAiCall();
          if (!withinBudget) {
            console.warn(`[Cron Recs] Daily AI budget exhausted, skipping "${type}" for uid ${user.uid}`);
            return false;
          }

          const recentRecTitles = await adminListRecentRecommendationTitles(user.uid, type);
          const payload = await generateDailyRecommendationPayload({
            type,
            dateStr,
            allItems,
            recentRecTitles,
          });
          if (!payload) {
            return false;
          }

          await adminSaveDailyRecommendation(user.uid, type, dateStr, payload);
          return true;
        } catch (e) {
          console.error(`[Cron Recs] Failed to generate "${type}" for uid ${user.uid}:`, e);
          return false;
        }
      })()
    );
  }

  const generated = outcomes.filter(Boolean).length;
  if (generated === 0) {
    return { sent: false, reason: "all recommendation types failed" };
  }
  await markCronAsSentToday("recommendations", user.uid, dateStr);
  return { sent: true, generated };
}

export const POST = withCron(
  "recommendations",
  async (req) => {
    if (!process.env.GROQ_API_KEY) {
      reportCronAbort("recommendations", "Missing GROQ_API_KEY");
      return NextResponse.json({ error: "Missing GROQ_API_KEY" }, { status: 500 });
    }

    const dateStr = getActiveIstDate();
    const force = req.nextUrl.searchParams.get("force") === "true";

    const summary = await runUserCron(
      "recommendations",
      (user) => processUser(user, dateStr, force),
      { concurrency: 2 }
    );

    return NextResponse.json({
      success: true,
      date: dateStr,
      usersProcessed: summary.usersProcessed,
      usersGenerated: summary.sentCount,
      durationMs: summary.durationMs,
      results: summary.results,
    });
  },
  { requireResend: false }
);
