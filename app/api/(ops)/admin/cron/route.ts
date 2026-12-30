import { NextRequest, NextResponse } from "next/server";
import { withAdmin } from "@/lib/utils/route-handlers";
import { notifyAdminCronTrigger } from "@/lib/alerts";
import { env } from "@/lib/utils";

export const dynamic = "force-dynamic";

const CRON_TARGETS: Record<string, string> = {
  subscriptions: "/api/cron/subscriptions",
  expenses_weekly: "/api/cron/expenses?period=weekly",
  expenses_monthly: "/api/cron/expenses?period=monthly",
  portfolio: "/api/cron/portfolio",
  recommendations: "/api/cron/recommendations",
};

export const POST = withAdmin("POST /api/admin/cron", async (req, session) => {
  const body = await req.json();
  const triggerType = String(body?.triggerType || body?.task || "");
  const cronPath = CRON_TARGETS[triggerType];

  if (!cronPath) {
    return NextResponse.json({ error: "Invalid trigger type." }, { status: 400 });
  }

  if (!env.CRON_SECRET) {
    return NextResponse.json({ error: "CRON_SECRET is not configured on the server." }, { status: 500 });
  }

  const origin = env.APP_URL.replace(/\/$/, "");
  const cronUrl = `${origin}${cronPath}`;

  const cronRes = await fetch(cronUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.CRON_SECRET}`,
    },
  });

  const data = await cronRes.json();
  if (!cronRes.ok) {
    return NextResponse.json({ error: data.error || "Cron trigger failed" }, { status: cronRes.status });
  }

    notifyAdminCronTrigger({ task: String(triggerType), adminEmail: session.user.email });

  return NextResponse.json({ success: true, response: data });
});
