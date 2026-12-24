import { NextResponse } from "next/server";
import { redis } from "@/lib/utils";
import { withAdmin } from "@/lib/utils/route-handlers";
import { notifyAdminCacheFlush } from "@/lib/alerts";

export const dynamic = "force-dynamic";

const CACHE_KEY_PATTERNS = [
  "expenses:*",
  "watchlist:*",
  "subscriptions:*",
  "shared_subscriptions:*",
  "portfolio:*",
  "settings:*",
  "friends:*",
  "health:*",
  "admin:pro-users:*",
  "auth:*",
];

async function deleteByPattern(pattern: string): Promise<number> {
  if (!redis) return 0;
  let cursor = "0";
  let deleted = 0;
  do {
    const [nextCursor, keys] = await redis.scan(cursor, { match: pattern, count: 100 });
    cursor = String(nextCursor);
    if (keys.length > 0) {
      await redis.del(...keys);
      deleted += keys.length;
    }
  } while (cursor !== "0");
  return deleted;
}

export const POST = withAdmin("POST /api/admin/cache-flush", async (_req, session) => {
  if (!redis) {
    return NextResponse.json(
      { error: "Redis cache is not active or configured on this server." },
      { status: 500 }
    );
  }

  let deletedKeys = 0;
  for (const pattern of CACHE_KEY_PATTERNS) {
    deletedKeys += await deleteByPattern(pattern);
  }

  notifyAdminCacheFlush(session.user.email || "");

  return NextResponse.json({
    success: true,
    message: `Cleared ${deletedKeys} cached Redis key${deletedKeys === 1 ? "" : "s"} (OAuth codes, rate limits, and metrics preserved).`,
    deletedKeys,
  });
});
