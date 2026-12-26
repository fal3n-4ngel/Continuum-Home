import * as Sentry from "@sentry/nextjs";
import { AlertSeverity, DiscordEmbedField, ErrorNoticeOptions, ALERT_COLORS } from "./types";
import { codeBlock, postDiscordEmbed, dispatchBackground } from "./dispatcher";
import { env } from "@/lib/utils/env";

const STATUS_LABELS: Record<number, string> = {
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  408: "Request Timeout",
  422: "Unprocessable Entity",
  429: "Too Many Requests",
  500: "Internal Server Error",
  502: "Bad Gateway",
  503: "Service Unavailable",
  504: "Gateway Timeout",
};

function classifySeverity(status: number, isCritical: boolean, errorName: string): AlertSeverity {
  if (isCritical || status >= 502 || errorName === "DecryptionError") return "SEV-1";
  if (status >= 500) return "SEV-2";
  if (status === 429 || status === 403 || status === 408) return "SEV-3";
  return "SEV-4";
}

function formatStackTrace(stack: string): string {
  const lines = stack.split("\n").map((l) => l.trimEnd());
  const header = lines[0] || "";
  const appFrames = lines.slice(1).filter((l) => !l.includes("node_modules") && !l.includes("node:internal"));
  const selected = appFrames.length > 0 ? [header, ...appFrames.slice(0, 8)] : lines.slice(0, 8);
  return codeBlock(selected.join("\n"));
}

const ALERT_DEDUP_WINDOW_MS = 60_000;
const recentAlertTimestamps = new Map<string, number>();

export function notifyError(options: ErrorNoticeOptions): void;
export function notifyError(context: string, error: unknown, status?: number): void;
export function notifyError(
  contextOrOpts: string | ErrorNoticeOptions,
  rawError?: unknown,
  rawStatus?: number
): void {
  if (typeof window !== "undefined" && !process.env.VITEST) return;

  let context = "";
  let error: unknown;
  let status = 500;
  let userId: string | null | undefined;
  let userEmail: string | null | undefined;
  let extraFields: Record<string, string> | undefined;
  let isCritical = false;
  let explicitSeverity: AlertSeverity | undefined;

  if (typeof contextOrOpts === "object" && contextOrOpts !== null) {
    context = contextOrOpts.context;
    error = contextOrOpts.error;
    status = contextOrOpts.status ?? 500;
    explicitSeverity = contextOrOpts.severity;
    userId = contextOrOpts.userId;
    userEmail = contextOrOpts.userEmail;
    extraFields = contextOrOpts.extraFields;
    isCritical = contextOrOpts.isCritical ?? (status >= 500);
  } else {
    context = contextOrOpts;
    error = rawError;
    status = rawStatus ?? 500;
    isCritical = status >= 500;
  }

  if (status === 401 || status === 404) return;

  const errorName = error instanceof Error ? error.name : "Error";
  const severity = explicitSeverity ?? classifySeverity(status, isCritical, errorName);
  const shouldPage = severity === "SEV-1" || severity === "SEV-2";

  if (!process.env.VITEST && (status >= 500 || isCritical)) {
    const sentryErr = error instanceof Error ? error : new Error(String(error));
    Sentry.captureException(sentryErr, {
      tags: { context: context || "global", status: String(status) },
      extra: { ...(extraFields || {}) },
    });
  }

  const errorMessage = error instanceof Error ? error.message : String(error);
  const stack = error instanceof Error ? error.stack : "";

  if (!process.env.VITEST) {
    const dedupKey = `${context}:${status}:${isCritical ? "crit" : "warn"}:${userId || ""}:${errorMessage.slice(0, 80)}`;
    const now = Date.now();
    const lastSent = recentAlertTimestamps.get(dedupKey) || 0;
    if (now - lastSent < ALERT_DEDUP_WINDOW_MS) return;
    recentAlertTimestamps.set(dedupKey, now);
    if (recentAlertTimestamps.size > 200) {
      const oldest = recentAlertTimestamps.keys().next().value;
      if (oldest) recentAlertTimestamps.delete(oldest);
    }
  }

  const fields: DiscordEmbedField[] = [
    { name: "Severity", value: severity, inline: true },
    { name: "Context", value: context || "Global Catch", inline: true },
    { name: "Status", value: `${status} (${STATUS_LABELS[status] || "Error"})`, inline: true },
    { name: "Error Type", value: errorName, inline: true },
    { name: "Environment", value: env.ENVIRONMENT, inline: true },
  ];

  if (userId) {
    fields.push({ name: "User ID", value: userId, inline: true });
  }
  if (userEmail) {
    fields.push({ name: "User Email", value: userEmail, inline: true });
  }

  fields.push({ name: "Message", value: codeBlock(errorMessage) });

  if (extraFields) {
    for (const [k, v] of Object.entries(extraFields)) {
      fields.push({ name: k, value: v, inline: true });
    }
  }

  if (stack && shouldPage) {
    fields.push({ name: "Stack Trace", value: formatStackTrace(stack) });
  }

  const titlePrefix =
    severity === "SEV-1" || severity === "SEV-2"
      ? `🚨 [${severity}] System Alert`
      : severity === "SEV-3"
      ? `⚠️ [${severity}] System Warning`
      : `ℹ️ [${severity}] System Notice`;

  const embedColor =
    severity === "SEV-1" || severity === "SEV-2"
      ? ALERT_COLORS.RED
      : severity === "SEV-3"
      ? ALERT_COLORS.ORANGE
      : ALERT_COLORS.GRAY;

  dispatchBackground(async () => {
    await postDiscordEmbed(
      {
        title: `${titlePrefix}: ${context}`,
        color: embedColor,
        fields,
        footer: { text: `Continuum System • ${severity} Incident` },
      },
      "alerts",
      { ping: shouldPage }
    );
  });
}

export function withErrorCatch<T extends (...args: any[]) => Promise<any>>(
  context: string,
  fn: T
): T {
  return (async (...args: Parameters<T>): Promise<ReturnType<T>> => {
    try {
      return await fn(...args);
    } catch (err) {
      notifyError({ context, error: err });
      throw err;
    }
  }) as T;
}
