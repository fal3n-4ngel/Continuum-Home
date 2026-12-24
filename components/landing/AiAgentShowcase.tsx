"use client";

import React from "react";
import {
  Check,
  Menu,
  SquarePen,
  Plus,
  Mic,
  Headphones,
  Sparkles,
  Wifi,
  Battery,
  Signal,
  ChevronDown,
  Receipt,
} from "lucide-react";
import { LogoMark } from "@/components/Logo";

export function AiAgentShowcase() {

  return (
    <section
      id="ai-agent"
      className="relative z-10 border-t border-[#E2E5E1] dark:border-[#1F2622] bg-[#FFFFFF]/80 dark:bg-[#070908]/80 py-20 md:py-28"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-8">
        {/* Section Top Header Strip */}
        <div className="flex items-center justify-between border-b border-[#E2E5E1] dark:border-[#1F2622] pb-4 mb-14 md:mb-20">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs text-[#5B7A67] dark:text-[#B6C4B6]">
              ⌜ 02 // MODEL CONTEXT PROTOCOL &amp; AI AGENTS ⌟
            </span>
            <span className="text-[#E2E5E1] dark:text-[#1F2622]">&bull;</span>
            <span className="font-mono text-xs text-[#9C9288]">
              NATIVE MCP // OPENAPI 3.1
            </span>
          </div>
          <div className="flex items-center gap-2 font-mono text-xs text-[#8EA690]">
            <span>MCP: /api/mcp</span>
          </div>
        </div>

        {/* 2-Column Showcase Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
          {/* Left Column: Headline, Description & Features */}
          <div className="lg:col-span-6 flex flex-col items-start">
            {/* Tag Badge */}
            <div className="inline-flex items-center gap-2 border border-[#E2E5E1] dark:border-[#1F2622] bg-[#FFFFFF] dark:bg-[#0B0D0C] px-3 py-1 font-mono text-xs tracking-wider text-[#5B7A67] dark:text-[#B6C4B6] uppercase mb-6 rounded-sm shadow-2xs">
              <span>⚡</span>
              <span>MODEL CONTEXT PROTOCOL &amp; AI AGENTS</span>
            </div>

            {/* Headline with lighter, editorial font weight */}
            <h2 className="text-3xl sm:text-5xl md:text-6xl font-normal tracking-tight text-[#111111] dark:text-[#F4F5F7] leading-[1.15] mb-6">
              Your data, your{" "}
              <span className="font-serif italic font-normal text-[#5B7A67] dark:text-[#B6C4B6]">
                AI agent.
              </span>
            </h2>

            {/* Explanatory Paragraph */}
            <p className="text-sm sm:text-base leading-relaxed text-[#5B615D] dark:text-[#9BA1B0] mb-8 max-w-xl">
              Continuum exposes a native Model Context Protocol (MCP) server alongside our OpenAPI 3.1 specification. Connect your personal financial, watchlist, and subscription data directly to ChatGPT Plugins, Claude Desktop, Cursor, and custom AI agents via secure OAuth 2.0.
            </p>

            {/* Key Bullet Points */}
            <ul className="flex flex-col gap-3.5 text-xs sm:text-sm text-[#111111] dark:text-[#F4F5F7] mb-9 font-medium">
              <li className="flex items-start gap-3">
                <div className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
                  <Check size={12} strokeWidth={3} />
                </div>
                <span>
                  Native Model Context Protocol (MCP) server streaming tools via SSE &amp; JSON-RPC
                </span>
              </li>
              <li className="flex items-start gap-3">
                <div className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
                  <Check size={12} strokeWidth={3} />
                </div>
                <span>
                  Log expenses, manage watchlists, or audit portfolios in plain English with zero manual input
                </span>
              </li>
              <li className="flex items-start gap-3">
                <div className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
                  <Check size={12} strokeWidth={3} />
                </div>
                <span>
                  Supports ChatGPT Plugins, Claude Desktop, Cursor, Zed, and agent frameworks
                </span>
              </li>
            </ul>

            {/* CTA Button */}
            <div className="flex flex-wrap items-center gap-4">
              <a
                href="/assistant"
                className="inline-flex items-center gap-2 rounded-sm bg-[#111111] dark:bg-[#F4F5F7] px-5 py-3 font-mono text-xs font-semibold text-[#FFFFFF] dark:text-[#000000] uppercase tracking-wider transition-all duration-150 hover:opacity-90 shadow-xs cursor-pointer no-underline"
              >
                <span>View Assistant &amp; MCP Guide</span>
                <span>&rarr;</span>
              </a>

              <a
                href="/assistant/plugin"
                className="inline-flex items-center gap-1.5 rounded-sm border border-[#E2E5E1] dark:border-[#1F2622] bg-[#FFFFFF] dark:bg-[#0B0D0C] px-4 py-3 font-mono text-xs font-semibold text-[#5B615D] dark:text-[#9BA1B0] hover:text-[#5B7A67] hover:border-[#5B7A67] transition-colors no-underline uppercase tracking-wider"
              >
                <span>Install ChatGPT Plugin</span>
                <span className="text-[10px] text-[#8EA690]">⚡</span>
              </a>

              <a
                href="/api/openapi.json"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-sm border border-[#E2E5E1] dark:border-[#1F2622] bg-[#FFFFFF] dark:bg-[#0B0D0C] px-4 py-3 font-mono text-xs font-semibold text-[#5B615D] dark:text-[#9BA1B0] hover:text-[#5B7A67] hover:border-[#5B7A67] transition-colors no-underline uppercase tracking-wider"
              >
                <span>OpenAPI JSON</span>
                <span className="text-[10px] text-[#8EA690]">↗</span>
              </a>
            </div>
          </div>

          {/* Right Column: Realistic Mobile ChatGPT Vector directly shown (no outer box) */}
          <div className="lg:col-span-6 flex items-center justify-center relative py-4">
            {/* Subtle ambient glow behind phone for depth */}
            <div className="absolute w-72 h-[600px] bg-gradient-to-tr from-[#5B7A67]/15 via-[#8EA690]/10 to-transparent blur-3xl -z-10 pointer-events-none rounded-full" />

            {/* Realistic Mobile ChatGPT Vector Frame (19.5:9 authentic smartphone proportion) */}
            <div className="w-full max-w-[310px] sm:max-w-[325px] relative">
              {/* Physical Side Buttons on Outer Edge */}
              <div className="absolute -left-[5px] top-28 w-[3px] h-8 bg-[#B8AFA6] dark:bg-[#3E414B] rounded-l-xs" />
              <div className="absolute -left-[5px] top-40 w-[3px] h-12 bg-[#B8AFA6] dark:bg-[#3E414B] rounded-l-xs" />
              <div className="absolute -left-[5px] top-56 w-[3px] h-12 bg-[#B8AFA6] dark:bg-[#3E414B] rounded-l-xs" />
              <div className="absolute -right-[5px] top-40 w-[3px] h-16 bg-[#B8AFA6] dark:bg-[#3E414B] rounded-r-xs" />

              {/* Phone Chassis */}
              <div className="rounded-[46px] p-[10px] bg-gradient-to-b from-[#2E2A27] via-[#1E1C1A] to-[#121110] dark:from-[#2B2C33] dark:via-[#191A1E] dark:to-[#0D0E10] shadow-[0_25px_60px_-15px_rgba(0,0,0,0.35)] ring-1 ring-black/20 dark:ring-white/10">
                {/* Smartphone Screen Inner Bezel */}
                <div className="rounded-[36px] overflow-hidden bg-[#FFFFFF] dark:bg-[#111215] border border-[#E7E2DA] dark:border-[#22242B] flex flex-col justify-between shadow-inner text-[#111111] dark:text-[#F4F5F7] h-[640px] sm:h-[660px]">
                  {/* Top Notch / Dynamic Island & Status Bar */}
                  <div className="pt-2 px-5 bg-inherit z-10">
                    {/* Dynamic Island */}
                    <div className="relative w-26 h-5.5 bg-black rounded-full mx-auto flex items-center justify-between px-2.5 shadow-xs">
                      <div className="w-2.5 h-2.5 rounded-full bg-[#1A1A1A] border border-[#222] flex items-center justify-center">
                        <div className="w-1 h-1 rounded-full bg-[#0a2540]" />
                      </div>
                      <div className="w-1.5 h-1.5 rounded-full bg-[#0F2D1A]" />
                    </div>

                    {/* iOS Status Bar */}
                    <div className="flex items-center justify-between mt-1 text-[10px] font-semibold tracking-tight text-[#5B615D] dark:text-[#8E95A5]">
                      <span>9:41</span>
                      <div className="flex items-center gap-1.5">
                        <Signal size={10} strokeWidth={2.5} />
                        <Wifi size={10} strokeWidth={2.5} />
                        <div className="flex items-center gap-0.5">
                          <span className="text-[9px]">84%</span>
                          <Battery size={11} strokeWidth={2.2} />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* ChatGPT App Header */}
                  <div className="flex items-center justify-between px-4 py-2 border-b border-[#EFECE6] dark:border-[#1E2026] mt-1">
                    <div className="p-1 text-[#5B615D] dark:text-[#9BA1B0]">
                      <Menu size={15} />
                    </div>

                    {/* Model & Agent Pill */}
                    <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#F4F4F2] dark:bg-[#121614] border border-[#E2E5E1] dark:border-[#232B27]">
                      <div className="w-4 h-4 rounded-full bg-[#5B7A67] dark:bg-[#B6C4B6] flex items-center justify-center text-white">
                        <LogoMark size={10} color="#FFFFFF" />
                      </div>
                      <span className="text-[11px] font-semibold text-[#111111] dark:text-[#F4F5F7]">
                        Continuum
                      </span>
                      <ChevronDown size={11} className="text-[#9C9288]" />
                    </div>

                    <div className="p-1 text-[#5B615D] dark:text-[#9BA1B0]">
                      <SquarePen size={14} />
                    </div>
                  </div>

                  {/* Chat Messages Timeline: Clean Expense Logging */}
                  <div className="flex-1 p-3.5 flex flex-col gap-3.5 justify-start overflow-hidden">
                    {/* Today timestamp */}
                    <div className="text-center my-0.5">
                      <span className="text-[9px] font-mono uppercase text-[#787F7A] dark:text-[#6C7280]">
                        Today · 9:41 AM
                      </span>
                    </div>

                    {/* User Message Bubble */}
                    <div className="flex justify-end">
                      <div className="rounded-2xl rounded-br-xs bg-[#111111] dark:bg-[#2A2B32] text-[#FFFFFF] dark:text-[#F4F5F7] px-3.5 py-2.5 text-[12px] font-medium max-w-[85%] shadow-xs leading-snug">
                        spent ₹450 on lunch at Blue Tokai
                      </div>
                    </div>

                    {/* Assistant Response Message */}
                    <div className="flex flex-col gap-2.5 items-start mt-0.5">
                      {/* Action / MCP Tool Call Pill */}
                      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F4F4F2] dark:bg-[#111513] border border-[#DCE1DC] dark:border-[#252833] text-[10px] text-[#5B615D] dark:text-[#9BA1B0] font-mono">
                        <Sparkles size={11} className="text-[#8EA690]" />
                        <span className="font-semibold text-[#111111] dark:text-[#E2E4E9]">
                          MCP Tool Call
                        </span>
                        <span className="text-[#787F7A] dark:text-[#6C7280]">•</span>
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          create_expense
                        </span>
                      </div>

                      {/* Expense Confirmation Card */}
                      <div className="w-full rounded-xl border border-[#E2E5E1] dark:border-[#252E29] bg-[#FFFFFF] dark:bg-[#181920] p-3 shadow-xs">
                        {/* Status line */}
                        <div className="flex items-center justify-between mb-2">
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-100/70 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full">
                            <Check size={10} strokeWidth={3} />
                            <span>Encrypted &amp; Logged</span>
                          </span>
                          <span className="font-mono text-[9px] text-[#787F7A] dark:text-[#6C7280]">
                            200 OK
                          </span>
                        </div>

                        {/* Expense Card Body */}
                        <div className="flex items-start gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-[#EAECE9] dark:bg-[#22242D] border border-[#E2E5E1] dark:border-[#2E313D] flex items-center justify-center shrink-0 text-[#5B7A67] dark:text-[#B6C4B6]">
                            <Receipt size={15} />
                          </div>
                          <div className="flex flex-col min-w-0">
                            <span className="text-[13px] font-bold text-[#111111] dark:text-[#F4F5F7] truncate leading-tight">
                              ₹450.00
                            </span>
                            <span className="text-[11px] text-[#5B615D] dark:text-[#9BA1B0] leading-tight mt-0.5">
                              Food &amp; Dining · Blue Tokai
                            </span>
                          </div>
                        </div>

                        {/* Footer metadata */}
                        <div className="mt-2.5 pt-2 border-t border-[#EFECE6] dark:border-[#23252E] flex items-center justify-between text-[9px] font-mono text-[#787F7A] dark:text-[#6C7280]">
                          <span>AES-256-GCM client encrypted · 38ms</span>
                          <span className="text-[#8EA690]">MCP &amp; REST API</span>
                        </div>
                      </div>

                      {/* Natural ChatGPT conversational response */}
                      <div className="text-[12px] leading-relaxed text-[#111111] dark:text-[#E2E4E9] px-1 mt-0.5">
                        Logged <span className="font-semibold text-[#5B7A67] dark:text-[#B6C4B6]">₹450.00</span> under <span className="font-semibold">Food &amp; Dining</span>. Your monthly runway and category totals have been updated.
                      </div>
                    </div>
                  </div>

                  {/* ChatGPT Bottom Mobile Input Bar */}
                  <div className="p-3 bg-inherit border-t border-[#EFECE6] dark:border-[#1E2026]">
                    <div className="flex items-center gap-2">
                      {/* Plus button */}
                      <div className="w-7.5 h-7.5 rounded-full bg-[#F0ECE4] dark:bg-[#1E2026] text-[#5B615D] dark:text-[#9BA1B0] flex items-center justify-center shrink-0">
                        <Plus size={14} />
                      </div>
                      {/* Input pill */}
                      <div className="flex-1 flex items-center justify-between px-3.5 py-2 rounded-full bg-[#F4F4F2] dark:bg-[#121614] border border-[#E2E5E1] dark:border-[#232B27] text-[11px] text-[#787F7A] dark:text-[#6C7280]">
                        <span>Message Continuum...</span>
                        <Mic size={13} className="text-[#5B615D] dark:text-[#9BA1B0]" />
                      </div>
                      {/* Voice mode circle */}
                      <div className="w-7.5 h-7.5 rounded-full bg-[#111111] dark:bg-[#F4F5F7] text-[#FFFFFF] dark:text-[#000000] flex items-center justify-center shrink-0 shadow-xs">
                        <Headphones size={13} />
                      </div>
                    </div>

                    {/* iOS Home Indicator Bar */}
                    <div className="w-28 h-1 bg-[#111111]/20 dark:bg-[#F4F5F7]/25 rounded-full mx-auto mt-2.5" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

