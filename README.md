<h1 align="center">Continuum — Unified Personal Finance &amp; Media Dashboard</h1>

<p align="center">
  <a href="https://github.com/fal3n-4ngel/Continuum-Home/issues"><img src="https://img.shields.io/github/issues/fal3n-4ngel/Continuum-Home?color=fab387&labelColor=303446&style=for-the-badge" alt="Issues"></a>
  <a href="https://github.com/fal3n-4ngel/Continuum-Home/stargazers"><img src="https://img.shields.io/github/stars/fal3n-4ngel/Continuum-Home?color=ca9ee6&labelColor=303446&style=for-the-badge" alt="Stars"></a>
  <a href="https://github.com/fal3n-4ngel/Continuum-Home"><img src="https://img.shields.io/github/repo-size/fal3n-4ngel/Continuum-Home?color=ea999c&labelColor=303446&style=for-the-badge" alt="Repo Size"></a>
  <a href="https://github.com/fal3n-4ngel/Continuum-Home/blob/main/LICENSE"><img src="https://img.shields.io/static/v1.svg?style=for-the-badge&label=License&message=Apache-2.0&logoColor=ca9ee6&colorA=313244&colorB=cba6f7" alt="License"></a>
</p>

<img width="1440" height="900" alt="Continuum Dashboard" src="docs/assets/continuum-demo.png" />

<p align="center">
  <a href="https://continuum-home.vercel.app/"><strong>Live App</strong></a> ·
  <a href="https://continuum-home.vercel.app/demo"><strong>Live Demo</strong></a> ·
  <a href="docs/architecture.md"><strong>Architecture</strong></a> ·
  <a href="docs/security.md"><strong>Security</strong></a> ·
  <a href="docs/observability-and-ci.md"><strong>Observability &amp; CI</strong></a>
</p>

---

## Overview

**Continuum** is a self-hostable personal dashboard for tracking daily expenses, financial health, investment portfolios, recurring subscriptions, and media/book watchlists.

Built with **Next.js 16**, **TypeScript (strict mode)**, **Firebase Auth & Firestore**, and **Upstash Redis**, it also exposes a native **Model Context Protocol (MCP) server (`/api/mcp`)** and **OpenAPI 3.1 specification (`/api/openapi.json`)** for seamless integration with Claude, ChatGPT, Cursor, Windsurf, and custom AI agents.

---

## Core Capabilities

- **Expenses & Shared Splits** — Log cash and card spending, filter by current/previous pay cycle, category, tag, or date range, split expenses with friends, export CSVs, and inspect category/trend breakdowns.
- **Financial Health** — Target-driven daily/weekly safe-spend limits, recurring-bill-aware cycle projections, salary history snapshotting, cash-on-hand reconciliation, and liquidity runway metrics.
- **Subscriptions & Recurring Rules** — Track monthly/yearly subscriptions and recurring income, manage family-plan shares, and auto-post due entries to your ledger.
- **Portfolio Tracking** — Multi-asset portfolio tracker for equities, Indian mutual funds (live AMFI NAV), SIPs, gold, fixed deposits, and crypto.
- **Watchlist & Books** — Unified tracking for movies, TV shows, anime, manga, and books with Trakt, TMDB, AniList, Letterboxd, and Goodreads RSS/CSV sync plus AI recommendations.
- **MCP & OAuth 2.0 Integration** — Connect `/api/mcp` via OAuth 2.0 (RFC 8414 + Dynamic Client Registration + PKCE) or Bearer API key (`/assistant/plugin`).
- **Themes & Digest Emails** — 14 curated themes, configurable typography/geometry, and responsive weekly/monthly expense, renewal, and portfolio close digests via Resend.

---

## Engineering & Security Highlights

- **Zero-Privilege Data Plane** — User-facing API routes and repositories (`app/api/(core)/**`, `lib/firebase/repositories/**`) forward the caller's Firebase ID token to the Firestore REST API rather than using elevated Admin credentials.
- **Authenticated Encryption at Rest** — Sensitive financial records, holdings, and telemetry payloads are encrypted with **AES-256-GCM** (`v2:` HKDF-SHA-512) with fail-closed key validation and zero-downtime key rotation (`ENCRYPTION_KEY_PREVIOUS`).
- **Observability & Quality Gates** — Instrumented with Sentry (`@sentry/nextjs`), severity-routed Discord incident/cron alerts, SonarQube Cloud (OIDC + Vitest LCOV coverage), CodeQL, and Playwright E2E verification.

See the [Documentation](#documentation) section below for full specifications.

---

## Quick Start

### 1. Clone & Install

```bash
git clone https://github.com/fal3n-4ngel/Continuum-Home.git
cd Continuum-Home
npm ci
```

### 2. Configure Environment

```bash
cp .env.example .env.local
openssl rand -base64 32
```

Populate `.env.local` with your Firebase config and generated 256-bit `ENCRYPTION_KEY`:

```env
FIREBASE_CONFIG={"apiKey":"...","authDomain":"...","projectId":"..."}
ENCRYPTION_KEY="<output-from-openssl-rand-base64-32>"
# Optional during key rotation (decrypts v1:/v2: records encrypted with the prior key):
# ENCRYPTION_KEY_PREVIOUS="<previous-key>"
```

Validate configuration and deploy Firestore security rules & indexes:

```bash
npm run verify:config
firebase login
firebase use <your-project-id>
firebase deploy --only firestore:rules,firestore:indexes
```

### 3. Run & Verify

```bash
npm run dev          # Development server
npm run lint         # ESLint
npm test             # Vitest unit, security & API suites
npm run test:e2e     # Playwright end-to-end tests
npm run build        # Production build
npm run start        # Production server
```

---

## Documentation

- **[System Architecture](docs/architecture.md)** — Topology, multi-tenant isolation, caching, and data flow.
- **[Security & Encryption](docs/security.md)** — Cryptographic specification (`v2:` AES-256-GCM), authentication boundaries, and key rotation.
- **[Threat Model](docs/threat-model.md)** — Attack vectors, trust boundaries, and mitigations.
- **[Observability, Quality & CI/CD](docs/observability-and-ci.md)** — Sentry error tracking, Discord severity alerting, SonarQube Cloud (OIDC + LCOV), and CI/CD pipelines.
- **[Database Schema](docs/firebase-schema.md)** — Firestore subcollections, data models, and migration utilities.
- **[AI Agent & MCP Setup](docs/custom-agent-instructions.md)** — MCP Plugin (`/assistant/plugin`), OAuth 2.0, and agent instructions.

---

## Contributors

<table>
<tr>
    <td align="center">
        <a href="https://github.com/fal3n-4ngel">
            <img src="https://avatars.githubusercontent.com/u/79042374?v=4" width="100" alt="fal3n-4ngel"/>
            <br />
            <sub><b>Adithya Krishnan</b></sub>
        </a>
    </td>
</tr>
</table>

## Star History

<a href="https://www.star-history.com/?repos=fal3n-4ngel%2Fcontinuum-home&type=date&legend=top-left">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=fal3n-4ngel/continuum-home&type=date&theme=dark&legend=top-left" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=fal3n-4ngel/continuum-home&type=date&legend=top-left" />
   <img alt="Star History Chart" src="https://api.star-history.com/chart?repos=fal3n-4ngel/continuum-home&type=date&legend=top-left" />
 </picture>
</a>

## License

Open-source under the [Apache License 2.0](LICENSE) — see [NOTICE](NOTICE) for attribution requirements. Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).

---

## 📝 Author's Note

> Well, it's been a while since I worked on any public projects—mostly coz I rarely get time after work, and even when I do, it's usually personal APIs or portfolio updates.
>
> I already had a system to track my expenses and movies via my personal API, which I enhanced when ChatGPT released Custom GPTs so I could add stuff directly via chat (use AI without paying for an API). Instead of putting AI inside my API, I put my API inside AI (sounded cool in my head).
>
> Anyway, a friend saw it and wanted it too, so rather than handing over my personal API collection, I decided to build a proper dashboard instead. Most of new UI themes and stuff are built with Antigravity on top of my legacy dashboard, but I did put a lot of effort and time into the core logic and flows.. so no worries , if something breaks or screws up it's totally on me.
>
> Hosting a custom GPT is kinda costly, so please do sponsor me via the button below  :)

<a href="https://www.buymeacoffee.com/fal3n-4ngel" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-orange.png" alt="Buy Me A Coffee" style="height: 41px !important;width: 174px !important;box-shadow: 0px 3px 2px 0px rgba(190, 190, 190, 0.5) !important;-webkit-box-shadow: 0px 3px 2px 0px rgba(190, 190, 190, 0.5) !important;" ></a>
