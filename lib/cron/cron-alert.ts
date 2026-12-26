
import { waitUntil } from "@vercel/functions";
import { postDiscordEmbed, codeBlock, DISCORD_RED, DISCORD_ORANGE, DISCORD_GREEN } from "@/lib/integrations";

export interface CronUserResult {
  uid: string;
  email: string;
  sent: boolean;
  reason?: string;
  error?: string;
}

function formatFailures(failures: CronUserResult[]): string {
  const lines = failures.slice(0, 10).map((f) => `${f.email || f.uid}: ${f.error}`);
  if (failures.length > lines.length) {
    lines.push(`…and ${failures.length - lines.length} more`);
  }
  return codeBlock(lines.join("\n"));
}

export function reportCronFailures(job: string, results: CronUserResult[]): void {
  const failures = results.filter((r) => r.error);
  if (failures.length === 0) return;

  const isTotalFailure = failures.length === results.length;
  const severity = isTotalFailure ? "SEV-1" : "SEV-2";

  waitUntil(
    postDiscordEmbed(
      {
        title: `${isTotalFailure ? "🚨" : "⚠️"} [${severity}] Cron Failures: ${job}`,
        color: isTotalFailure ? DISCORD_RED : DISCORD_ORANGE,
        fields: [
          { name: "Severity", value: severity, inline: true },
          { name: "Job", value: job, inline: true },
          { name: "Failed", value: `${failures.length} / ${results.length}`, inline: true },
          { name: "Errors", value: formatFailures(failures) },
        ],
        footer: {
          text: isTotalFailure
            ? "Continuum System • All users failed — check shared dependencies"
            : "Continuum System • Partial cron failure",
        },
      },
      "crons",
      { ping: true }
    )
  );
}

export function reportCronAbort(job: string, reason: string): void {
  waitUntil(
    postDiscordEmbed(
      {
        title: `🚨 [SEV-1] Cron Aborted: ${job}`,
        color: DISCORD_RED,
        fields: [
          { name: "Severity", value: "SEV-1", inline: true },
          { name: "Job", value: job, inline: true },
          { name: "Reason", value: reason },
        ],
        footer: { text: "Continuum System • Cron could not run" },
      },
      "crons",
      { ping: true }
    )
  );
}

function formatSkipReasons(skipped: CronUserResult[]): string {
  if (skipped.length === 0) return "None";
  const counts = new Map<string, number>();
  for (const s of skipped) {
    const reason = s.reason || "skipped";
    counts.set(reason, (counts.get(reason) || 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([reason, count]) => `${reason} (${count})`)
    .join(", ");
}

export function reportCronSummary(
  job: string,
  results: CronUserResult[],
  durationMs: number
): void {
  const failures = results.filter((r) => Boolean(r.error));
  const sent = results.filter((r) => r.sent);
  const skipped = results.filter((r) => !r.sent && !r.error);

  const hasFailures = failures.length > 0;
  const isTotalFailure = hasFailures && failures.length === results.length;
  const durationLabel = durationMs >= 1000 ? `${(durationMs / 1000).toFixed(1)}s` : `${durationMs}ms`;

  const severity = isTotalFailure ? "SEV-1" : hasFailures ? "SEV-2" : null;
  const title = isTotalFailure
    ? `🚨 [SEV-1] Cron Failed: ${job}`
    : hasFailures
    ? `⚠️ [SEV-2] Cron Partial: ${job}`
    : `✅ Cron Completed: ${job}`;

  const color = isTotalFailure
    ? DISCORD_RED
    : hasFailures
    ? DISCORD_ORANGE
    : DISCORD_GREEN;

  const fields: { name: string; value: string; inline?: boolean }[] = [
    ...(severity ? [{ name: "Severity", value: severity, inline: true }] : []),
    { name: "Job", value: job, inline: true },
    { name: "Duration", value: durationLabel, inline: true },
    { name: "Processed", value: String(results.length), inline: true },
    { name: "Sent / Updated", value: String(sent.length), inline: true },
    { name: "Skipped", value: String(skipped.length), inline: true },
    { name: "Failed", value: `${failures.length} / ${results.length}`, inline: true },
  ];

  if (skipped.length > 0) {
    fields.push({ name: "Skip Breakdown", value: formatSkipReasons(skipped).slice(0, 1024) });
  }
  if (hasFailures) {
    fields.push({ name: "Errors", value: formatFailures(failures) });
  }

  waitUntil(
    postDiscordEmbed(
      {
        title,
        color,
        fields,
        footer: {
          text: isTotalFailure
            ? "Continuum System • All users failed — check shared dependencies"
            : hasFailures
            ? "Continuum System • Partial cron failure"
            : "Continuum System • Cron run tracked",
        },
      },
      "crons",
      { ping: hasFailures }
    )
  );
}
