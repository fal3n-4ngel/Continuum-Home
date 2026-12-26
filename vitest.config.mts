import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "happy-dom",
    globals: true,
    setupFiles: ["./vitest.setup.ts"],
    exclude: ["**/node_modules/**", "**/dist/**", "**/e2e/**", "**/.next/**"],
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      reportsDirectory: "./coverage",
      exclude: [
        "components/**",
        "features/**/components/**",
        "hooks/**",
        "features/**/hooks/**",
        "lib/theme/use-theme.ts",
        "app/**/page.tsx",
        "app/**/layout.tsx",
        "app/**/loading.tsx",
        "app/**/error.tsx",
        "app/**/not-found.tsx",
        "app/icon.tsx",
        "app/apple-icon.tsx",
        "app/global-error.tsx",
        "app/manifest.ts",
        "app/robots.ts",
        "app/sitemap.ts",
        "app/opengraph-image.tsx",
        "app/twitter-image.tsx",
        "app/(pwa-icons)/**",
        "lib/utils/og-image.tsx",
        "emails/**",
        "instrumentation*.ts",
        "sentry.*.config.ts",
        "proxy.ts",
        "features/wrapped/export-story-image.ts",
        "types/**",
        "**/index.ts",
        "lib/firebase/firebase.ts",
        "**/*.config.*",
        "vitest.setup.ts",
      ],
    },
    alias: {
      "@": path.resolve(import.meta.dirname || "./"),
    },
  },
});
