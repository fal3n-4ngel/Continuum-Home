import { listAllUsers, type AdminUser } from "@/lib/firebase/firebase-admin";
import { reportCronSummary, type CronUserResult } from "./cron-alert";

export type UserCronOutcome =
  | { sent: true }
  | { sent: false; reason: string };

export interface UserCronRunSummary {
  usersProcessed: number;
  sentCount: number;
  skippedCount: number;
  failedCount: number;
  durationMs: number;
  results: CronUserResult[];
}

export async function runUserCron(
  jobName: string,
  processUser: (user: AdminUser) => Promise<UserCronOutcome>,
  options: { concurrency?: number } = {}
): Promise<UserCronRunSummary> {
  const startedAt = Date.now();
  const users = await listAllUsers();
  const results: CronUserResult[] = new Array(users.length);
  const concurrency = Math.max(1, options.concurrency ?? 4);
  let cursor = 0;

  const worker = async () => {
    while (cursor < users.length) {
      const idx = cursor++;
      const user = users[idx]!;
      try {
        const outcome = await processUser(user);
        results[idx] = {
          uid: user.uid,
          email: user.email,
          sent: outcome.sent,
          reason: outcome.sent ? undefined : outcome.reason,
        };
      } catch (err) {
        console.error(`Error in cron/${jobName} for uid ${user.uid}:`, err);
        results[idx] = {
          uid: user.uid,
          email: user.email,
          sent: false,
          error: err instanceof Error ? err.message : "Unknown error",
        };
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(1, users.length)) }, worker));

  const durationMs = Date.now() - startedAt;
  reportCronSummary(jobName, results, durationMs);

  const sentCount = results.filter((r) => r.sent).length;
  const failedCount = results.filter((r) => Boolean(r.error)).length;
  const skippedCount = results.length - sentCount - failedCount;

  return {
    usersProcessed: users.length,
    sentCount,
    skippedCount,
    failedCount,
    durationMs,
    results,
  };
}
