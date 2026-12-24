"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
          backgroundColor: "#F4F4F2",
          color: "#111111",
          fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
        }}
      >
        <div
          style={{
            maxWidth: "420px",
            width: "100%",
            backgroundColor: "#FFFFFF",
            border: "1px solid #E2E2DC",
            borderRadius: "16px",
            padding: "32px",
            textAlign: "center",
          }}
        >
          <p
            style={{
              margin: "0 0 8px 0",
              fontSize: "11px",
              fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              color: "#7C877F",
            }}
          >
            Continuum Home
          </p>
          <h1
            style={{
              margin: "0 0 12px 0",
              fontSize: "24px",
              fontWeight: 600,
              fontFamily: "Georgia, serif",
            }}
          >
            Something went wrong
          </h1>
          <p
            style={{
              margin: "0 0 24px 0",
              fontSize: "13.5px",
              lineHeight: 1.5,
              color: "#595F5B",
            }}
          >
            An unexpected error occurred. We&apos;ve logged it so it can be fixed quickly.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            style={{
              cursor: "pointer",
              borderRadius: "9999px",
              border: "1px solid #111111",
              backgroundColor: "#111111",
              color: "#FFFFFF",
              padding: "10px 20px",
              fontSize: "13px",
              fontWeight: 600,
            }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
