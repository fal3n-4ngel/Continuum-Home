import { NextRequest, NextResponse } from "next/server";
import { withAdmin } from "@/lib/utils/route-handlers";
import { postDiscordEmbed, resolveWebhookUrl, ALERT_COLORS, type AlertChannel } from "@/lib/alerts";

export const POST = withAdmin("POST /api/admin/discord", async (req: NextRequest) => {
  const { message, channel } = await req.json().catch(() => ({}));
  if (!message || typeof message !== "string") {
    return NextResponse.json({ error: "Invalid message payload" }, { status: 400 });
  }

  const targetChannel: AlertChannel = channel === "alerts" ? "alerts" : "admin";
  const webhookUrl = resolveWebhookUrl(targetChannel);
  if (!webhookUrl) {
    return NextResponse.json(
      { error: `Discord webhook URL for channel '${targetChannel}' is not configured.` },
      { status: 500 }
    );
  }

  await postDiscordEmbed(
    {
      title: "System Notification",
      description: message,
      color: ALERT_COLORS.BLUE,
      footer: {
        text: "Continuum Dashboard • Manual Trigger",
      },
    },
    targetChannel
  );

  return NextResponse.json({ success: true, message: `Discord alert dispatched to '${targetChannel}' channel.` });
});
