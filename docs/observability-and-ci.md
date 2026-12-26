# Observability, Code Quality & CI/CD

This document covers Continuum Home's runtime error tracking, severity-routed incident alerting, static analysis, test coverage pipeline, and CI/CD workflows.

---

## 1. Error Tracking & Telemetry (Sentry)

Continuum Home integrates `@sentry/nextjs` across client, server, and edge runtimes:

- **Initialization & Runtimes**:
  - `instrumentation.ts` — Registers server/edge Sentry instrumentation on Next.js startup.
  - `instrumentation-client.ts` — Captures browser exceptions, router transitions, and client-side traces.
  - `sentry.server.config.ts` & `sentry.edge.config.ts` — Configure server and edge sampling and scrub sensitive headers (`authorization`, `cookie`, `x-firebase-config`) before events leave the runtime.
  - `app/global-error.tsx` — React root error boundary reporting unhandled rendering errors to Sentry.

---

## 2. Severity-Based Incident Alerting & Cron Tracking (Discord)

Operational alerts and scheduled job summaries are routed through `lib/alerts/` and `lib/cron/cron-alert.ts`:

- **Severity Routing (`lib/alerts/system.ts`)**:
  - **`SEV-1` (Critical)**: Infrastructure outages (`5xx` upstream/Firebase failures, rate-limit/abuse spikes, unhandled cron crashes). Mentions the configured incident-response role via `DISCORD_ALERT_PING` on `DISCORD_ALERTS_WEBHOOK_URL`.
  - **`SEV-2` (High)**: Degraded third-party integrations, retry exhaustion, or security/validation anomalies.
  - **`SEV-3` (Warning/Info)**: Recoverable warnings and operational notices.
- **Dedicated Cron Tracking (`DISCORD_CRONS_WEBHOOK_URL`)**:
  - `lib/cron/run-user-cron.ts` executes scheduled jobs with bounded concurrency and per-user isolation, dispatching structured execution summaries (users processed, sent, skipped, failed, duration) to `DISCORD_CRONS_WEBHOOK_URL`.
- **Throttling**: Duplicate alerts within a cooldown window are throttled to prevent webhook flooding during transient outages.

---

## 3. Static Analysis & Code Coverage (SonarQube Cloud)

Continuous code quality, security, and test coverage analysis run via **SonarQube Cloud** (`fal3n-4ngel_Continuum-Home`):

- **Secretless OIDC Authentication**:
  - `.github/workflows/sonarqube.yml` authenticates via GitHub Actions OIDC (`id-token: write` with `SonarSource/sonarqube-auth-action` and `SonarSource/sonarqube-scan-action`, both pinned by full commit SHA) — no long-lived `SONAR_TOKEN` secret is required.
- **Test Coverage Integration (Vitest + V8 LCOV)**:
  - `vitest.config.mts` uses `@vitest/coverage-v8` to emit `coverage/lcov.info` during CI (`./node_modules/.bin/vitest run --coverage`).
  - `sonar-project.properties` wires `sonar.javascript.lcov.reportPaths=coverage/lcov.info` and configures `sonar.coverage.exclusions` (UI components, pages, hooks, Next.js metadata/OG generators, instrumentation, and types) and `sonar.cpd.exclusions` (static theme/icon/OpenAPI data) so metrics focus on application logic, services, validators, and API routes.

---

## 4. CI/CD & Security Verification Pipelines

| Workflow | Trigger | Purpose |
| :--- | :--- | :--- |
| **CI & Pre-Merge Verification** (`.github/workflows/ci.yml`) | Push (`main`, `develop`, `feature/**`, `bugfix/**`) & PRs | Runs `npm ci --ignore-scripts`, ESLint, TypeScript (`tsc --noEmit`), Vitest unit/security/API suites, Next.js production build, and Playwright E2E tests. |
| **SonarQube Cloud** (`.github/workflows/sonarqube.yml`) | Push (`main`) & PRs | Runs Vitest LCOV coverage and uploads analysis to SonarCloud via OIDC. |
| **Security Audit** (`.github/workflows/security.yml`) | Push, PRs & schedule | Runs `npm audit --omit=dev --audit-level=high`, PR dependency review, and failure alerts. |
| **CodeQL** (GitHub Default Setup) | Push (`main`) & PRs | Dynamic semantic security scanning for JavaScript/TypeScript and GitHub Actions workflows. |
| **UAT Promotion** (`.github/workflows/promote-to-uat.yml`) | `uat` PR label | Job-scoped permission workflow that syncs labeled PRs to `staging/uat` and resets on close/merge. |
| **Release Tagging** (`.github/workflows/release.yml`) | `release/*` branch creation | Extracts version and creates GitHub Releases using SHA-pinned actions. |
