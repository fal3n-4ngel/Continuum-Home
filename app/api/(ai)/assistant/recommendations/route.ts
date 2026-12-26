import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import {
  listWatchlist,
  getDailyRecommendation,
  saveDailyRecommendation,
  listRecentRecommendationTitles,
  getSettings,
} from "@/lib/firebase";
import { ApiError, toErrorResponse } from "@/lib/utils";
import {
  reserveAiCall,
  acquireGenerationLock,
  postDiscordEmbed,
  codeBlock,
  DISCORD_ORANGE,
} from "@/lib/integrations";
import {
  VALID_RECOMMENDATION_TYPES,
  getActiveIstDate,
  generateDailyRecommendationPayload,
} from "@/lib/services/recommendations.service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await requireUser(req);
    const rawType = (req.nextUrl.searchParams.get("type") || "movie").toLowerCase().trim();
    const type = VALID_RECOMMENDATION_TYPES[rawType];
    if (!type) {
      throw new ApiError(400, "Invalid type. Must be one of: movie, show, anime, book, manga.");
    }

    const dateStr = getActiveIstDate();

    const settings = await getSettings(session).catch(() => null);
    if (settings?.aiOptOut) {
      return NextResponse.json({ recommendation: null, aiOptOut: true });
    }

    const currentRec = await getDailyRecommendation(session, type, dateStr);
    if (currentRec) {
      return NextResponse.json({ recommendation: currentRec });
    }

    const gotLock = await acquireGenerationLock(session.uid, type, dateStr);
    if (!gotLock) {
      await new Promise((r) => setTimeout(r, 1200));
      const retried = await getDailyRecommendation(session, type, dateStr);
      return NextResponse.json({ recommendation: retried || null });
    }

    const groqApiKey = process.env.GROQ_API_KEY;
    if (!groqApiKey) {
      return NextResponse.json({ recommendation: null });
    }

    const withinBudget = await reserveAiCall();
    if (!withinBudget) {
      return NextResponse.json({ recommendation: null });
    }

    const [allItems, recentRecTitles] = await Promise.all([
      listWatchlist(session),
      listRecentRecommendationTitles(session, type),
    ]);

    let payload = null;
    try {
      payload = await generateDailyRecommendationPayload({
        type,
        dateStr,
        allItems,
        recentRecTitles,
      });
    } catch (groqErr: any) {
      const groqErrMsg = groqErr?.message || String(groqErr);
      console.warn("[recommendations] Groq call failed:", groqErrMsg);
      postDiscordEmbed({
        title: "⚠️ Daily Recommendations: Groq Failed",
        color: DISCORD_ORANGE,
        fields: [
          { name: "Groq Error Reason", value: codeBlock(groqErrMsg) },
          { name: "User", value: session.user.email || session.uid, inline: true },
          { name: "Media Type", value: type, inline: true },
        ],
        footer: { text: "Continuum Assistant • Recommendations Failed" },
      }).catch(() => {});
    }

    if (!payload) {
      return NextResponse.json({ recommendation: null });
    }

    await saveDailyRecommendation(session, type, dateStr, payload);

    return NextResponse.json({ recommendation: payload });
  } catch (error) {
    return toErrorResponse(error, "GET /api/assistant/recommendations");
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireUser(req);
    const body = await req.json();
    const { type: rawType, date, isLogged } = body;

    if (!rawType || !date) {
      throw new ApiError(400, "Missing type or date parameters.");
    }

    const type = typeof rawType === "string" ? VALID_RECOMMENDATION_TYPES[rawType.toLowerCase().trim()] : undefined;
    if (!type) {
      throw new ApiError(400, "Invalid type. Must be one of: movie, show, anime, book, manga.");
    }

    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new ApiError(400, "Invalid date format. Must be YYYY-MM-DD.");
    }

    const currentRec = await getDailyRecommendation(session, type, date);

    if (!currentRec) {
      throw new ApiError(404, "Recommendation not found.");
    }

    currentRec.isLogged = !!isLogged;
    await saveDailyRecommendation(session, type, date, currentRec);

    return NextResponse.json({ success: true });
  } catch (error) {
    return toErrorResponse(error, "POST /api/assistant/recommendations");
  }
}
