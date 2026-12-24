import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";

function getFirebaseProjectId(): string {
  const raw =
    (process.env.USE_UAT_CONFIG === "true" && process.env.UAT_FIREBASE_CONFIG) ||
    process.env.FIREBASE_CONFIG;
  try {
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.projectId) return parsed.projectId;
    }
  } catch {}
  if (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID) {
    return process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  }
  if (process.env.CI || process.env.NODE_ENV === "test") {
    return "demo-project";
  }
  throw new Error(
    "Missing Firebase Project ID: Please set FIREBASE_CONFIG or NEXT_PUBLIC_FIREBASE_PROJECT_ID in your environment."
  );
}

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'self' http://localhost:3000 http://localhost:3001 https://*.vercel.app https://monolith.adithyakrishnan.com;" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  env: {
    NEXT_PUBLIC_IS_UAT:
      process.env.USE_UAT_CONFIG === "true" ||
      process.env.APP_ENV === "uat" ||
      process.env.VERCEL_ENV === "preview"
        ? "true"
        : "false",
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "img.logo.dev" },
    ],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
  async rewrites() {
    const projectId = getFirebaseProjectId();
    return [
      {
        source: "/__/auth/:path*",
        destination: `https://${projectId}.firebaseapp.com/__/auth/:path*`,
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/security.txt",
        destination: "/.well-known/security.txt",
        permanent: true,
      },
    ];
  },
};

export default withSentryConfig(nextConfig, {
  // For all available options, see:
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/sourcemaps/uploading/bundler-plugin-options/

  org: "monolith-rt",

  project: "continuum-home-sentry-prd",

  // Only print logs for uploading source maps in CI
  silent: !process.env.CI,

  // For all available options, see:
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/manual-setup/

  // Upload a larger set of source maps for prettier stack traces (increases build time)
  widenClientFileUpload: true,

  // Route browser requests to Sentry through a Next.js rewrite to circumvent ad-blockers.
  // This can increase your server load as well as your hosting bill.
  // Note: Check that the configured route will not match with your Next.js middleware, otherwise reporting of client-
  // side errors will fail.
  tunnelRoute: "/monitoring",

  webpack: {
    // Enables automatic instrumentation of Vercel Cron Monitors. (Does not yet work with App Router route handlers.)
    // See the following for more information:
    // https://docs.sentry.io/product/crons/
    // https://vercel.com/docs/cron-jobs
    automaticVercelMonitors: true,

    // Tree-shaking options for reducing bundle size
    treeshake: {
      // Automatically tree-shake Sentry logger statements to reduce bundle size
      removeDebugLogging: true,
    },
  },
});
