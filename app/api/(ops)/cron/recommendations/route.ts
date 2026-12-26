import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/utils";
import {
  listAllUsers,
  adminListWatchlist,
  adminSaveDailyRecommendation,
  adminListRecentRecommendationTitles,
  type AdminUser,
} from "@/lib/firebase/firebase-admin";
import { hasCronBeenSentToday, markCronAsSentToday } from "@/lib/cron";
import { reportCronFailures, reportCronAbort, type CronUserResult } from "@/lib/cron";
import { reserveAiCall } from "@/lib/integrations";
import { env } from "@/lib/utils";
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

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization");
    if (!env.CRON_SECRET || authHeader !== `Bearer ${env.CRON_SECRET}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const groqApiKey = process.env.GROQ_API_KEY;
    if (!groqApiKey) {
      reportCronAbort("recommendations", "Missing GROQ_API_KEY");
      return NextResponse.json({ error: "Missing GROQ_API_KEY" }, { status: 500 });
    }

    const dateStr = getActiveIstDate();
    const force = req.nextUrl.searchParams.get("force") === "true";

    const users = await listAllUsers();

    const results: CronUserResult[] = [];
    for (const user of users) {
      try {
        const outcome = await processUser(user, dateStr, force);
        results.push({ uid: user.uid, email: user.email, sent: outcome.sent, reason: outcome.sent ? undefined : outcome.reason });
      } catch (err: any) {
        console.error(`Error in cron/recommendations for uid ${user.uid}:`, err);
        results.push({ uid: user.uid, email: user.email, sent: false, error: err.message || "Unknown error" });
      }
    }

    reportCronFailures("recommendations", results);

    const processedCount = results.filter((r) => r.sent).length;
    return NextResponse.json({ success: true, date: dateStr, usersProcessed: users.length, usersGenerated: processedCount, results });
  } catch (error: any) {
    return toErrorResponse(error, "Error in cron/recommendations");
  }
}
