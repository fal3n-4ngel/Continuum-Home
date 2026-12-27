"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AUTHOR } from "@/lib/utils";
import { LogoMark } from "@/components/Logo";
import { ArchitectureFlowDiagram } from "@/components/landing/ArchitectureFlowDiagram";
import { FeaturesShowcase } from "@/components/landing/FeaturesShowcase";
import { AiAgentShowcase } from "@/components/landing/AiAgentShowcase";
import { Sun, Moon, ExternalLink, ChevronDown, ArrowRight } from "lucide-react";

interface LandingPageProps {
  onLogin: () => void;
  authError?: string;
  firebaseAuthReady: boolean;
}





const FAQ_ITEMS: { question: string; answer: string; ref: string }[] = [
  {
    ref: "SPEC-01",
    question: "Is Continuum completely free and self-hostable?",
    answer:
      "Yes. Continuum is 100% open-source under the MIT license. You can deploy it to your own Vercel account linked to a Google Firebase free-tier project with zero fees and no usage paywalls.",
  },
  {
    ref: "SPEC-02",
    question: "How is personal financial data encrypted?",
    answer:
      "Financial entries (amounts, categories, titles, asset allocations) are encrypted at rest with server-side AES-256-GCM using a 12-byte random IV. In-memory and Redis caches store ciphertext blobs only; decryption happens strictly per authorized request.",
  },
  {
    ref: "SPEC-03",
    question: "How does the AI Assistant & MCP integration work?",
    answer:
      "Continuum provides a native Model Context Protocol (MCP) server at /api/mcp with OAuth 2.0 + PKCE + Dynamic Client Registration, alongside an OpenAPI 3.1 specification at /api/openapi.json. Connect ChatGPT Apps/Plugins, Claude, or Cursor to log expenses, check portfolios, and manage watchlists in plain English.",
  },
  {
    ref: "SPEC-04",
    question: "Can I import and export my existing records?",
    answer:
      "Yes. Continuum supports complete CSV and JSON import/export for expenses and subscriptions, alongside two-way watch status synchronization with AniList, Trakt.tv, and Letterboxd archives.",
  },
  {
    ref: "SPEC-05",
    question: "What platforms and browsers are supported?",
    answer:
      "Continuum is designed as a modern Progressive Web App (PWA) that installs seamlessly on macOS, iOS Safari, Android Chrome, Windows, and Linux desktops with offline fallback.",
  },
];

export default function LandingPage({
  onLogin,
  authError,
  firebaseAuthReady,
}: LandingPageProps) {
  const [userCount, setUserCount] = useState<number | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [isDark, setIsDark] = useState(false);

  const faqItems = FAQ_ITEMS;

  useEffect(() => {
    let shouldBeDark = false;
    try {
      const savedLanding = typeof window !== "undefined" ? sessionStorage.getItem("landing_theme") : null;
      // Landing page defaults to light mode ("continuum") unless explicitly toggled in this session
      if (savedLanding) {
        shouldBeDark = savedLanding === "continuum-dark";
      }
    } catch {}

    setIsDark(shouldBeDark);
    const themeName = shouldBeDark ? "continuum-dark" : "continuum";
    if (shouldBeDark) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
    document.documentElement.setAttribute("data-theme", themeName);
  }, []);

  const toggleLandingTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    const themeName = nextDark ? "continuum-dark" : "continuum";
    if (nextDark) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
    document.documentElement.setAttribute("data-theme", themeName);
    try {
      sessionStorage.setItem("landing_theme", themeName);
    } catch {}
  };

  useEffect(() => {
    fetch("/api/stats")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (typeof data?.userCount === "number" && data.userCount > 0) {
          setUserCount(data.userCount);
        }
      })
      .catch(() => {});
  }, []);

  return (
    <div className="relative min-h-screen bg-[#F4F4F2] dark:bg-[#000000] text-[#111111] dark:text-[#F4F5F7] selection:bg-[#8EA690]/20 selection:text-[#5B7A67] font-sans antialiased">
      
      <div className="pointer-events-none fixed inset-0 z-0 architectural-grid opacity-15" />

      <header className="sticky top-0 z-50 border-b border-[#E2E5E1]/60 dark:border-[#1F2622]/70 bg-[#F4F4F2]/85 dark:bg-[#000000]/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-8">
          
          {/* Logo & Product Name */}
          <Link href="/" className="group flex items-center gap-2.5 no-underline">
            <LogoMark size={26} className="text-[#111111] dark:text-[#F4F5F7] transition-transform duration-200 group-hover:scale-105" />
            <span className="font-semibold text-lg tracking-tight text-[#111111] dark:text-[#F4F5F7]">
              Continuum
            </span>
          </Link>

          {/* Desktop Nav */}
          <nav className="hidden md:flex items-center gap-7 text-xs font-medium uppercase tracking-wider text-[#5B615D] dark:text-[#9BA1B0]">
            <a href="#architecture" className="transition-colors hover:text-[#5B7A67] no-underline">
              Architecture
            </a>
            <a href="#ai-agent" className="transition-colors hover:text-[#5B7A67] no-underline">
              AI Agent
            </a>
            <button onClick={onLogin} className="transition-colors hover:text-[#5B7A67] bg-transparent border-none p-0 uppercase tracking-wider text-xs font-medium text-[#5B615D] dark:text-[#9BA1B0] cursor-pointer">
              Dashboard
            </button>
            <a href="#self-host" className="transition-colors hover:text-[#5B7A67] no-underline">
              Self-Host
            </a>
            <a href="#pricing" className="transition-colors hover:text-[#5B7A67] no-underline">
              Pricing
            </a>
            <a
              href="https://github.com/fal3n-4ngel/Continuum-Home"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 transition-colors hover:text-[#5B7A67] no-underline text-[#8EA690]"
            >
              <span>★ Star on GitHub</span>
            </a>
          </nav>

          {/* Actions */}
          <div className="flex items-center gap-3">
            <button
              onClick={toggleLandingTheme}
              aria-label="Toggle theme"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-sm border border-[#E2E5E1] dark:border-[#1F2622] bg-[#FFFFFF] dark:bg-[#0B0D0C] text-[#5B615D] dark:text-[#9BA1B0] transition-colors hover:border-[#5B7A67] hover:text-[#5B7A67]"
            >
              {isDark ? <Sun size={14} /> : <Moon size={14} />}
            </button>

            <button
              onClick={onLogin}
              disabled={!firebaseAuthReady}
              className="flex cursor-pointer items-center gap-2 rounded-sm bg-[#111111] dark:bg-[#F4F5F7] px-4 py-2 text-xs font-semibold text-[#FFFFFF] dark:text-[#000000] transition-transform duration-100 ease-out hover:opacity-90 active:scale-[0.97] disabled:opacity-50 shadow-xs uppercase tracking-wider font-mono"
            >
              <span>Try Continuum</span>
              <ArrowRight size={13} />
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="focus:outline-none">
      <section className="relative z-10 mx-auto max-w-4xl px-4 sm:px-8 flex flex-col items-center justify-center py-24 sm:py-32 text-center min-h-[calc(100vh-4rem)]">
        <p className="mb-5 font-mono text-[11px] tracking-[0.18em] text-[#70675E] dark:text-[#9BA1B0] uppercase">
          Continuum Home · Open Source · Personal Life OS
        </p>

        <h1 className="text-4xl sm:text-6xl md:text-[64px] font-bold tracking-tight text-[#111111] dark:text-[#F4F5F7] leading-[1.12] mb-5">
          <span className="sr-only">Continuum Home — </span>
          <span className="font-serif italic font-normal text-[#5B7A67] dark:text-[#B6C4B6]">
            A dashboard for you. An API for your AI.
          </span>
        </h1>

        <p className="mt-1 text-base sm:text-lg text-[#5B615D] dark:text-[#9BA1B0] max-w-xl mx-auto leading-relaxed">
          A calm, self-hostable home for your daily expenses, investments, watchlists, and books &mdash; built for both humans and AI agents.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
          <button
            onClick={onLogin}
            disabled={!firebaseAuthReady}
            className="flex cursor-pointer items-center gap-2 rounded-sm border border-[#5B7A67] bg-[#5B7A67] px-7 py-3 font-mono text-xs font-semibold tracking-wider text-[#FFFFFF] uppercase transition-transform duration-100 ease-out hover:bg-[#476152] active:scale-[0.97] shadow-xs disabled:opacity-50"
          >
            <span>Try Continuum &rarr;</span>
          </button>

          <Link
            href="/demo"
            className="flex items-center gap-2 rounded-sm border border-[#5B7A67]/50 bg-[#FFFFFF] dark:bg-[#0B0D0C] px-6 py-3 font-mono text-xs font-semibold tracking-wider text-[#5B7A67] dark:text-[#B6C4B6] uppercase no-underline transition-transform duration-100 ease-out hover:border-[#5B7A67] active:scale-[0.97] shadow-2xs"
          >
            <span>Live Demo</span>
          </Link>

          <Link
            href="/assistant/plugin"
            className="flex items-center gap-2 rounded-sm border border-[#E2E5E1] dark:border-[#1F2622] bg-[#FFFFFF] dark:bg-[#0B0D0C] px-6 py-3 font-mono text-xs font-semibold tracking-wider text-[#5B7A67] dark:text-[#B6C4B6] uppercase no-underline transition-transform duration-100 ease-out hover:border-[#5B7A67] active:scale-[0.97] shadow-2xs"
          >
            <span>ChatGPT MCP Plugin</span>
          </Link>

          <a
            href="https://github.com/fal3n-4ngel/Continuum-Home"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 rounded-sm border border-[#E2E5E1] dark:border-[#1F2622] bg-[#FFFFFF] dark:bg-[#0B0D0C] px-6 py-3 font-mono text-xs font-semibold tracking-wider text-[#111111] dark:text-[#F4F5F7] uppercase no-underline transition-transform duration-100 ease-out hover:border-[#5B7A67] active:scale-[0.97] shadow-2xs"
          >
            <span className="text-[#8EA690]">★</span>
            <span>Star on GitHub</span>
          </a>
        </div>

        {/* Live Active Nodes Counter */}
        {userCount !== null && (
          <div className="mt-5 flex items-center justify-center gap-2 font-mono text-[11px] text-[#9C9288]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#8EA690]" />
            <span><strong className="font-semibold text-[#111111] dark:text-[#F4F5F7]">{userCount}</strong> active deployments running worldwide</span>
          </div>
        )}

        {authError && (
          <div className="mt-4 inline-block rounded-sm border border-red-400 bg-red-50 dark:bg-red-950/40 p-2 font-mono text-xs text-red-600">
            {authError}
          </div>
        )}

        <div id="architecture" className="mt-14 w-full">
          <ArchitectureFlowDiagram />
        </div>

      </section>

      {/* Features / Capabilities Showcase (Ecolinear Style with Meaningful Vector Schematics) */}
      <FeaturesShowcase />

      {/* OpenAPI 3.1 & Autonomous AI Agent Showcase (Your data, your AI agent) */}
      <AiAgentShowcase />

      {/* PRICING & PAYMENT SECTION */}
      <section
        id="pricing"
        className="relative z-10 border-t border-b border-[#E2E5E1] dark:border-[#1F2622] bg-[#FFFFFF]/80 dark:bg-[#070908]/80 px-6 py-20 text-center"
      >
        <div className="mx-auto max-w-6xl">
          <div className="mb-4 inline-block border border-[#E2E5E1] dark:border-[#1F2622] px-3 py-0.5 font-mono text-[10px] tracking-widest text-[#5B7A67] uppercase bg-[#FFFFFF] dark:bg-[#0B0D0C]">
            ⌜ 03 // PRICING &amp; PAYMENT ⌟
          </div>
          
          <h2 className="mb-3 text-3xl sm:text-5xl font-bold tracking-tight text-[#5B7A67] dark:text-[#B6C4B6]">
            Pick Your Setup.<br />
            <span className="text-[#111111] dark:text-[#F4F5F7]">
              Transparent Positioning.
            </span>
          </h2>
          
          <p className="mx-auto mb-12 max-w-xl text-sm sm:text-base leading-relaxed text-[#5B615D] dark:text-[#9BA1B0]">
            Zero feature gates on self-hosting. Use the hosted instance for free, self-deploy for full privacy, or support ongoing open-source development.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-left max-w-5xl mx-auto items-stretch">
            
            {/* TIER 1: Free Cloud */}
            <div className="relative flex flex-col justify-between rounded-sm border border-[#E2E5E1] dark:border-[#1F2622] bg-[#FFFFFF] dark:bg-[#0B0D0C] p-7 transition-all duration-200 hover:-translate-y-1 hover:shadow-md">
              <span className="absolute top-2 left-2 font-mono text-[9px] text-[#8EA690]">⌜</span>
              <span className="absolute top-2 right-2 font-mono text-[9px] text-[#8EA690]">⌝</span>
              <span className="absolute bottom-2 left-2 font-mono text-[9px] text-[#8EA690]">⌞</span>
              <span className="absolute bottom-2 right-2 font-mono text-[9px] text-[#8EA690]">⌟</span>

              <div>
                <div className="font-mono text-4xl sm:text-5xl font-light text-[#5B7A67]/30 select-none mb-1">
                  01
                </div>
                <p className="text-xl font-bold tracking-tight text-[#5B7A67] dark:text-[#B6C4B6]">
                  Free Cloud
                </p>
                <p className="mt-1 text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111111] dark:text-[#F4F5F7]">
                  $0{" "}
                  <span className="font-mono text-xs font-normal tracking-normal text-[#9C9288]">
                    / forever
                  </span>
                </p>
                <p className="mt-3 text-xs leading-relaxed text-[#5B615D] dark:text-[#9BA1B0]">
                  Sign in instantly to use the shared hosted instance. Access core tracking modules with zero server setup.
                </p>
                
                <div className="my-5 h-px bg-[#E2E5E1] dark:bg-[#1F2622]" />
                
                <ul className="flex flex-col gap-2 font-mono text-xs text-[#111111] dark:text-[#F4F5F7]">
                  <li className="flex items-center gap-2">
                    <span className="text-[#8EA690]">&bull;</span>
                    <span>Instant access, zero server setup</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-[#8EA690]">&bull;</span>
                    <span>Expense ledger &amp; subscriptions</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-[#8EA690]">&bull;</span>
                    <span>Watchlists &amp; Book library</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-[#8EA690]">&bull;</span>
                    <span>AES-256 DB Encryption at rest</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-[#8EA690]">&bull;</span>
                    <span>Native MCP &amp; AI Agent API</span>
                  </li>
                </ul>

                <div className="mt-4 font-mono text-[10px] text-[#9C9288] uppercase">
                  REF SPEC: HOSTED-CLOUD-V1
                </div>
              </div>

              <div className="mt-8">
                {authError && (
                  <div className="mb-3 rounded-sm border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 font-mono text-xs text-rose-600">
                    {authError}
                  </div>
                )}
                <button
                  className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-sm border border-[#E2E5E1] dark:border-[#1F2622] bg-[#F4F4F2] dark:bg-[#000000] px-5 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-[#111111] dark:text-[#F4F5F7] transition-all hover:border-[#5B7A67] disabled:cursor-not-allowed disabled:opacity-50"
                  onClick={onLogin}
                  disabled={!firebaseAuthReady}
                >
                  Sign in with Google &rarr;
                </button>
              </div>
            </div>

            {/* TIER 2: Self-Hostable (Featured Developer) */}
            <div className="relative flex flex-col justify-between rounded-sm border-2 border-[#5B7A67] dark:border-[#B6C4B6] bg-[#FFFFFF] dark:bg-[#0B0D0C] p-7 shadow-md transition-all duration-200 hover:-translate-y-1">
              <span className="absolute top-2 left-2 font-mono text-[9px] text-[#8EA690]">⌜</span>
              <span className="absolute top-2 right-2 font-mono text-[9px] text-[#8EA690]">⌝</span>
              <span className="absolute bottom-2 left-2 font-mono text-[9px] text-[#8EA690]">⌞</span>
              <span className="absolute bottom-2 right-2 font-mono text-[9px] text-[#8EA690]">⌟</span>

              <div>
                <div className="font-mono text-4xl sm:text-5xl font-light text-[#5B7A67]/30 select-none mb-1">
                  02
                </div>
                <div className="flex items-center justify-between">
                  <p className="text-xl font-bold tracking-tight text-[#5B7A67] dark:text-[#B6C4B6]">
                    Self-Hostable
                  </p>
                  <span className="font-mono text-[9px] font-bold text-[#8EA690] uppercase">
                    RECOMMENDED
                  </span>
                </div>
                <p className="mt-1 text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111111] dark:text-[#F4F5F7]">
                  $0{" "}
                  <span className="font-mono text-xs font-normal tracking-normal text-[#9C9288]">
                    / agpl-3.0
                  </span>
                </p>
                <p className="mt-3 text-xs leading-relaxed text-[#5B615D] dark:text-[#9BA1B0]">
                  Deploy to Vercel + Firebase in ~5 minutes. 100% free with all features fully unlocked in your private database.
                </p>
                
                <div className="my-5 h-px bg-[#E2E5E1] dark:bg-[#1F2622]" />
                
                <ul className="flex flex-col gap-2 font-mono text-xs text-[#111111] dark:text-[#F4F5F7]">
                  <li className="flex items-center gap-2">
                    <span className="text-[#8EA690]">&bull;</span>
                    <span>100% features fully unlocked</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-[#8EA690]">&bull;</span>
                    <span>Private Firebase &amp; data sovereignty</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-[#8EA690]">&bull;</span>
                    <span>Financial Health Pay-Cycles &amp; AI Chat</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-[#8EA690]">&bull;</span>
                    <span>MIT / AGPL open-source stack</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-[#8EA690]">&bull;</span>
                    <span>Zero rate limits or resource sharing</span>
                  </li>
                </ul>

                <div className="mt-4 font-mono text-[10px] text-[#9C9288] uppercase">
                  REF SPEC: AGPL-SOVEREIGN-V1
                </div>
              </div>

              <div className="mt-8">
                <a
                  href="https://github.com/fal3n-4ngel/Continuum-Home#readme"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-sm bg-[#5B7A67] hover:bg-[#476152] px-5 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] no-underline transition-all shadow-sm"
                >
                  View Self-Host Guide &rarr;
                </a>
              </div>
            </div>

            {/* TIER 3: Supporter Tier */}
            <div className="relative flex flex-col justify-between rounded-sm border border-[#E2E5E1] dark:border-[#1F2622] bg-[#FFFFFF] dark:bg-[#0B0D0C] p-7 transition-all duration-200 hover:-translate-y-1 hover:shadow-md">
              <span className="absolute top-2 left-2 font-mono text-[9px] text-[#8EA690]">⌜</span>
              <span className="absolute top-2 right-2 font-mono text-[9px] text-[#8EA690]">⌝</span>
              <span className="absolute bottom-2 left-2 font-mono text-[9px] text-[#8EA690]">⌞</span>
              <span className="absolute bottom-2 right-2 font-mono text-[9px] text-[#8EA690]">⌟</span>

              <div>
                <div className="font-mono text-4xl sm:text-5xl font-light text-[#5B7A67]/30 select-none mb-1">
                  03
                </div>
                <p className="text-xl font-bold tracking-tight text-[#5B7A67] dark:text-[#B6C4B6]">
                  Supporter Tier
                </p>
                <p className="mt-1 text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111111] dark:text-[#F4F5F7]">
                  $1{" "}
                  <span className="font-mono text-xs font-normal tracking-normal text-[#9C9288]">
                    / month
                  </span>
                </p>
                <p className="font-mono text-[10.5px] text-[#5B7A67] mt-0.5">
                  or $25 lifetime support payment
                </p>
                <p className="mt-2.5 text-xs leading-relaxed text-[#5B615D] dark:text-[#9BA1B0]">
                  Support development of Continuum while unlocking hosted Financial Health tools and early feature previews.
                </p>
                
                <div className="my-5 h-px bg-[#E2E5E1] dark:bg-[#1F2622]" />
                
                <ul className="flex flex-col gap-2 font-mono text-xs text-[#111111] dark:text-[#F4F5F7]">
                  <li className="flex items-center gap-2">
                    <span className="text-[#8EA690]">&bull;</span>
                    <span>Everything in Free Cloud</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-[#8EA690]">&bull;</span>
                    <span>Financial Health Tab (Pay-cycles)</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-[#8EA690]">&bull;</span>
                    <span>Kiroku AI Assistant integration</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-[#8EA690]">&bull;</span>
                    <span>Supporter profile badge &amp; highlight</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-[#8EA690]">&bull;</span>
                    <span>Direct feedback &amp; feature priority</span>
                  </li>
                </ul>

                <div className="mt-4 font-mono text-[10px] text-[#9C9288] uppercase">
                  REF SPEC: DEV-SUPPORTER-V1
                </div>
              </div>

              <div className="mt-8">
                <a
                  href={AUTHOR.coffeeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-sm border border-[#E2E5E1] dark:border-[#1F2622] bg-[#F4F4F2] dark:bg-[#000000] px-5 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-[#111111] dark:text-[#F4F5F7] no-underline transition-all hover:border-[#5B7A67]"
                >
                  Become a Supporter &rarr;
                </a>
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* Deployment Section */}
      <section id="self-host" className="relative z-10 border-t border-[#E2E5E1] dark:border-[#1F2622] bg-[#F4F4F2] dark:bg-[#000000] py-20 md:py-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-8">
          
          <div className="text-center max-w-2xl mx-auto mb-16">
            <div className="inline-block border border-[#E2E5E1] dark:border-[#1F2622] px-3 py-0.5 font-mono text-[10px] tracking-widest text-[#5B7A67] uppercase mb-4 bg-[#FFFFFF] dark:bg-[#0B0D0C]">
              ⌜ 04 // DEPLOYMENT GUIDE ⌟
            </div>
            <h2 className="text-3xl sm:text-4xl font-light tracking-tight text-[#111111] dark:text-[#F4F5F7]">
              Zero Coding Required. 5-Minute Deploy.
            </h2>
            <p className="mt-2 text-sm text-[#5B615D] dark:text-[#9BA1B0]">
              Run your personal instance forever on Vercel and Firebase free tiers with zero monthly infrastructure bills.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            
            {/* Step 1 */}
            <div className="border border-[#E2E5E1] dark:border-[#1F2622] bg-[#FFFFFF] dark:bg-[#0B0D0C] p-6 flex flex-col justify-between">
              <div>
                <div className="font-mono text-3xl font-light text-[#5B7A67] mb-2">01</div>
                <div className="font-mono text-sm font-semibold uppercase text-[#111111] dark:text-[#F4F5F7]">Fork Repository</div>
                <p className="mt-2 text-xs text-[#5B615D] dark:text-[#9BA1B0] leading-relaxed">
                  Fork the open-source repository on GitHub to your account to retain full code sovereignty and automated release updates.
                </p>
              </div>
              <div className="mt-6 border-t border-dashed border-[#E2E5E1] dark:border-[#1F2622] pt-3 font-mono text-[10px] text-[#9C9288]">
                GITHUB.COM/FAL3N-4NGEL/CONTINUUM
              </div>
            </div>

            {/* Step 2 */}
            <div className="border border-[#E2E5E1] dark:border-[#1F2622] bg-[#FFFFFF] dark:bg-[#0B0D0C] p-6 flex flex-col justify-between">
              <div>
                <div className="font-mono text-3xl font-light text-[#8EA690] mb-2">02</div>
                <div className="font-mono text-sm font-semibold uppercase text-[#111111] dark:text-[#F4F5F7]">Create Firebase Project</div>
                <p className="mt-2 text-xs text-[#5B615D] dark:text-[#9BA1B0] leading-relaxed">
                  Create a free Google Cloud / Firebase project with Google Auth and Cloud Firestore enabled. Your data never touches shared servers.
                </p>
              </div>
              <div className="mt-6 border-t border-dashed border-[#E2E5E1] dark:border-[#1F2622] pt-3 font-mono text-[10px] text-[#9C9288]">
                FREE SPARK TIER (100% SUFFICIENT)
              </div>
            </div>

            {/* Step 3 */}
            <div className="border border-[#E2E5E1] dark:border-[#1F2622] bg-[#FFFFFF] dark:bg-[#0B0D0C] p-6 flex flex-col justify-between">
              <div>
                <div className="font-mono text-3xl font-light text-[#5B7A67] mb-2">03</div>
                <div className="font-mono text-sm font-semibold uppercase text-[#111111] dark:text-[#F4F5F7]">Deploy to Vercel</div>
                <p className="mt-2 text-xs text-[#5B615D] dark:text-[#9BA1B0] leading-relaxed">
                  Import your repository on Vercel, paste your Firebase environment variables, generate an AES key, and go live on your custom domain.
                </p>
              </div>
              <div className="mt-6 border-t border-dashed border-[#E2E5E1] dark:border-[#1F2622] pt-3 font-mono text-[10px] text-[#9C9288]">
                VERCEL HOBBY TIER (ZERO COST)
              </div>
            </div>

          </div>

          <div className="mt-10 text-center">
            <a
              href="https://github.com/fal3n-4ngel/Continuum-Home#getting-started"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 border border-[#5B7A67] bg-[#5B7A67] px-6 py-3 font-mono text-xs font-semibold tracking-wider text-[#FFFFFF] uppercase no-underline transition-all hover:bg-[#476152]"
            >
              <span>VIEW FULL DEPLOYMENT MANUAL</span>
              <ExternalLink size={12} />
            </a>
          </div>

        </div>
      </section>

      {/* Technical FAQ Section */}
      <section id="faq" className="relative z-10 border-t border-[#E2E5E1] dark:border-[#1F2622] bg-[#FFFFFF]/60 dark:bg-[#070908]/60 py-20 md:py-28">
        <div className="mx-auto max-w-4xl px-4 sm:px-8">
          
          <div className="text-center mb-16">
            <div className="inline-block border border-[#E2E5E1] dark:border-[#1F2622] px-3 py-0.5 font-mono text-[10px] tracking-widest text-[#5B7A67] uppercase mb-4 bg-[#FFFFFF] dark:bg-[#0B0D0C]">
              ⌜ 05 // FREQUENTLY ASKED QUESTIONS ⌟
            </div>
            <h2 className="text-3xl sm:text-4xl font-light tracking-tight text-[#111111] dark:text-[#F4F5F7]">
              Frequently Clarified Inquiries
            </h2>
          </div>

          <div className="divide-y divide-[#E2E5E1] dark:divide-[#1F2622] border-y border-[#E2E5E1] dark:border-[#1F2622]">
            {faqItems.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={idx} className="py-4">
                  <button
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between text-left font-mono text-sm font-semibold tracking-tight text-[#111111] dark:text-[#F4F5F7] hover:text-[#5B7A67] transition-colors"
                  >
                    <span className="flex items-center gap-3">
                      <span className="text-[10px] text-[#5B7A67]">{item.ref}</span>
                      <span>{item.question}</span>
                    </span>
                    <ChevronDown
                      size={14}
                      className={`text-[#9C9288] transition-transform duration-200 ${isOpen ? "rotate-180 text-[#5B7A67]" : ""}`}
                    />
                  </button>
                  {isOpen && (
                    <div className="mt-3 pl-8 text-xs leading-relaxed text-[#5B615D] dark:text-[#9BA1B0] animate-[fadeIn_0.2s_ease-out]">
                      {item.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

        </div>
      </section>

      {/* Modern Product Footer */}
      </main>

      <footer className="relative z-10 border-t border-[#E2E5E1] dark:border-[#1F2622] bg-[#FFFFFF] dark:bg-[#070908] py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-8">
          
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-8 pb-10 border-b border-[#E2E5E1] dark:border-[#1F2622]">
            
            <div className="flex items-center gap-3">
              <LogoMark size={24} className="text-[#111111] dark:text-[#F4F5F7]" />
              <div className="flex flex-col">
                <span className="font-semibold text-base tracking-tight text-[#111111] dark:text-[#F4F5F7]">
                  Continuum
                </span>
                <span className="font-mono text-[10px] tracking-wider text-[#9C9288] uppercase">
                  Personal Life Operating System · Open Source MIT
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6 text-xs font-medium uppercase text-[#5B615D] dark:text-[#9BA1B0]">
              <a href="#architecture" className="hover:text-[#111111] dark:hover:text-[#F4F5F7] no-underline">Architecture</a>
              <a href="#capabilities" className="hover:text-[#111111] dark:hover:text-[#F4F5F7] no-underline">Features</a>
              <a href="#pricing" className="hover:text-[#111111] dark:hover:text-[#F4F5F7] no-underline">Pricing</a>
              <a href="#self-host" className="hover:text-[#111111] dark:hover:text-[#F4F5F7] no-underline">Deploy</a>
              <a href="https://github.com/fal3n-4ngel/Continuum-Home" target="_blank" rel="noopener noreferrer" className="hover:text-[#111111] dark:hover:text-[#F4F5F7] no-underline">GitHub</a>
              <Link href="/assistant/plugin" className="hover:text-[#111111] dark:hover:text-[#F4F5F7] no-underline">MCP Plugin</Link>
              <Link href="/privacy" className="hover:text-[#111111] dark:hover:text-[#F4F5F7] no-underline">Privacy</Link>
              <Link href="/terms" className="hover:text-[#111111] dark:hover:text-[#F4F5F7] no-underline">Terms</Link>
            </div>

          </div>

          <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-4 font-mono text-[10.5px] text-[#9C9288] ">
            <div>
              Engineered by <a href={AUTHOR.url} target="_blank" rel="noopener noreferrer" className="text-[#111111] dark:text-[#F4F5F7] font-semibold hover:underline">@{AUTHOR.githubHandle}</a> 
            </div>
            <div>
              Continuum Home &bull; MIT Licensed
            </div>
          </div>

        </div>
      </footer>

    </div>
  );
}
