"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect, useState } from "react";
import { LogoMark } from "@/components/Logo";

class SentryVerificationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SentryVerificationError";
  }
}

export default function SentryStatusPage() {
  const [status, setStatus] = useState<"checking" | "connected" | "unreachable">("checking");
  const [sent, setSent] = useState(false);

  useEffect(() => {
    let active = true;
    Sentry.diagnoseSdkConnectivity()
      .then((result) => {
        if (!active) return;
        setStatus(result === "sentry-unreachable" ? "unreachable" : "connected");
      })
      .catch(() => {
        if (active) setStatus("unreachable");
      });
    return () => {
      active = false;
    };
  }, []);

  const handleTest = async () => {
    setSent(false);
    try {
      await fetch("/api/sentry-example-api");
    } catch {}
    Sentry.captureException(
      new SentryVerificationError("Manual verification error from Continuum Home.")
    );
    setSent(true);
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-bg-primary p-6 text-text-primary">
      <div className="w-full max-w-md rounded-2xl border border-border-subtle bg-bg-card p-8 shadow-subtle">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <LogoMark className="h-5 w-5" />
            <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.12em] text-text-secondary">
              Sentry Monitor
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-bg-secondary px-2.5 py-0.5 font-mono text-[10px] font-medium text-text-secondary">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                status === "connected"
                  ? "bg-emerald-500"
                  : status === "unreachable"
                    ? "bg-rose-500"
                    : "bg-amber-400"
              }`}
            />
            {status === "connected"
              ? "Connected"
              : status === "unreachable"
                ? "Unreachable"
                : "Checking"}
          </span>
        </div>

        <h1 className="mt-5 font-serif text-2xl font-semibold tracking-tight">
          Error tracking verification
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-text-secondary">
          Send a single test event to confirm both client and server errors appear in Sentry.
        </p>

        <div className="mt-6 flex items-center gap-3">
          <button
            type="button"
            onClick={handleTest}
            className="cursor-pointer rounded-full border border-text-primary bg-text-primary px-5 py-2.5 text-xs font-semibold text-bg-primary transition-opacity hover:opacity-90"
          >
            Send test error
          </button>
          <a
            href="https://monolith-rt.sentry.io/issues/?project=4512657938382848"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full border border-border-subtle px-4 py-2.5 text-xs font-medium text-text-primary transition-colors hover:border-border-hover"
          >
            Open Issues ↗
          </a>
        </div>

        {sent && (
          <p className="mt-4 text-xs font-medium text-text-secondary">
            Test error dispatched — check Sentry Issues in a few seconds.
          </p>
        )}
      </div>
    </main>
  );
}
