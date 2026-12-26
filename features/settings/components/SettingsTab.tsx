"use client";

import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Mail, Wallet, TrendingUp, RefreshCw, Coins, CalendarClock, Banknote, Trash2, Palette, Check, Shield, ExternalLink, Sliders, Type, Sparkles, Loader2, Bell, User } from "lucide-react";
import { useTheme, CardRadiusOption, CardShadowOption, HeadingFontOption } from "@/lib/theme/use-theme";
import { ThemeDefinition } from "@/lib/theme/themes";
import { AUTHOR } from "@/lib/utils";
import { ThemedSelect } from "@/components/ui/ThemedSelect";

export interface EmailSubscriptions {
  expenses: boolean;
  portfolio: boolean;
  subscriptions: boolean;
}

interface SettingsTabProps {
  emailSubscriptions: EmailSubscriptions;
  setEmailSubscriptions: (next: EmailSubscriptions) => void;
  currency: string;
  setCurrency: (c: string) => void;
  salaryDay: number;
  setSalaryDay: (d: number) => void;
  monthlySalary: number;
  setMonthlySalary: (v: number) => void;
  additionalIncome: number;
  setAdditionalIncome: (v: number) => void;
  aiOptOut?: boolean;
  setAiOptOut?: (v: boolean) => void;
  onDeleteAccount?: () => void;
  isAdmin?: boolean;
  onOpenAdmin?: () => void;
}

type SettingsSubTab = "general" |  "appearance" | "notifications" | "account";

const BENTO_CARD = "rounded-card border border-border-subtle bg-bg-card shadow-subtle overflow-hidden";
const CARD_HEADER = "flex items-center justify-between border-b border-border-subtle bg-bg-primary/30 px-5 py-3.5";
const CARD_BODY = "flex flex-col gap-4 p-5 max-sm:p-4";
const FIELD_LABEL = "mb-1.5 block text-[11px] font-semibold text-text-secondary uppercase font-mono tracking-[0.5px]";
const SELECT_CLASS = "w-full rounded-xl border border-border-subtle bg-bg-card px-3.5 py-2 text-xs font-mono text-text-primary outline-none transition-all duration-200 focus:border-border-hover focus:shadow-focus shadow-2xs cursor-pointer";

const CURRENCIES = [
  { symbol: "₹", label: "INR (₹)" },
  { symbol: "$", label: "USD ($)" },
  { symbol: "€", label: "EUR (€)" },
  { symbol: "£", label: "GBP (£)" },
  { symbol: "¥", label: "JPY (¥)" },
];

const Toggle: React.FC<{ checked: boolean; onChange: () => void; label: string }> = ({ checked, onChange, label }) => (
  <label className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center">
    <input type="checkbox" checked={checked} onChange={onChange} aria-label={label} className="peer sr-only" />
    <span className="pointer-events-none absolute inset-0 rounded-full bg-border-subtle transition-colors duration-200 peer-checked:bg-text-primary" />
    <span className="pointer-events-none absolute left-1 h-4 w-4 rounded-full bg-bg-card shadow-xs transition-transform duration-200 peer-checked:translate-x-5" />
  </label>
);

const EMAIL_ROWS: { key: keyof EmailSubscriptions; icon: React.ReactNode; badgeClass: string; title: string; description: string }[] = [
  {
    key: "expenses",
    icon: <Wallet size={14} />,
    badgeClass: "bg-accent-blue/15 text-accent-blue",
    title: "Expense Summaries",
    description: "Weekly and monthly spend breakdowns by category, sent to your inbox.",
  },
  {
    key: "portfolio",
    icon: <TrendingUp size={14} />,
    badgeClass: "bg-accent-yellow/15 text-accent-yellow",
    title: "Portfolio Updates",
    description: "A daily close-of-day valuation and P&L snapshot for your investments.",
  },
  {
    key: "subscriptions",
    icon: <RefreshCw size={14} />,
    badgeClass: "bg-accent-flame/15 text-accent-flame",
    title: "Subscription Renewal Alerts",
    description: "A heads-up 2–3 days before a tracked subscription renews.",
  },
];

const RADIUS_OPTIONS: { id: CardRadiusOption; label: string; px: string; desc: string }[] = [
  { id: "sharp", label: "Sharp", px: "0px", desc: "Clean architectural 90° edges" },
  { id: "subtle", label: "Subtle", px: "4px", desc: "Balanced classic curve (Default)" },
  { id: "rounded", label: "Rounded", px: "8px", desc: "Contemporary smooth look" },
  { id: "soft", label: "Soft", px: "14px", desc: "Pillowy organic cards" },
];

const SHADOW_OPTIONS: { id: CardShadowOption; label: string; desc: string }[] = [
  { id: "flat", label: "Flat", desc: "Clean borders with zero shadow" },
  { id: "subtle", label: "Subtle", desc: "Soft tactile depth (Default)" },
  { id: "elevated", label: "Elevated", desc: "Expressive ambient floating cards" },
];

const FONT_OPTIONS: { id: HeadingFontOption; label: string; fontName: string; desc: string; sampleClass: string; previewFont: string }[] = [
  { id: "serif", label: "Editorial Serif", fontName: "Playfair Display", desc: "Literary, warm & distinguished (Default)", sampleClass: "italic", previewFont: "var(--font-playfair), 'Playfair Display', serif" },
  { id: "instrument", label: "Display Serif", fontName: "Instrument Serif", desc: "Tall, crisp & modern editorial", sampleClass: "italic", previewFont: "var(--font-instrument), 'Instrument Serif', serif" },
  { id: "sans", label: "Modern Sans", fontName: "Plus Jakarta Sans", desc: "Crisp, clean & contemporary", sampleClass: "font-bold", previewFont: "var(--font-jakarta), 'Plus Jakarta Sans', sans-serif" },
  { id: "space", label: "Geometric Grotesk", fontName: "Space Grotesk", desc: "Architectural, bold & tech-forward", sampleClass: "font-bold", previewFont: "var(--font-space), 'Space Grotesk', sans-serif" },
  { id: "mono", label: "Technical Mono", fontName: "Monospace", desc: "Precision, data-dense & analytical", sampleClass: "font-semibold", previewFont: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" },
];

export const SettingsTab: React.FC<SettingsTabProps> = ({
  emailSubscriptions,
  setEmailSubscriptions,
  currency,
  setCurrency,
  salaryDay,
  setSalaryDay,
  monthlySalary,
  setMonthlySalary,
  additionalIncome,
  setAdditionalIncome,
  aiOptOut,
  setAiOptOut,
  onDeleteAccount,
  isAdmin,
  onOpenAdmin,
}) => {
  const {
    themeId,
    setTheme,
    themes,
    cardRadius,
    setCardRadius,
    cardShadow,
    setCardShadow,
    headingFont,
    setHeadingFont,
    amoledDark,
    setAmoledDark,
  } = useTheme();
  const [activeSubTab, setActiveSubTab] = useState<SettingsSubTab>("general");
  const [themeFilter, setThemeFilter] = useState<"all" | "light" | "dark" | "colored">("all");

  const [salaryDraft, setSalaryDraft] = useState<string>(monthlySalary ? String(monthlySalary) : "");
  const [additionalIncomeDraft, setAdditionalIncomeDraft] = useState<string>(additionalIncome ? String(additionalIncome) : "");

  useEffect(() => {
    setSalaryDraft(monthlySalary ? String(monthlySalary) : "");
  }, [monthlySalary]);

  useEffect(() => {
    setAdditionalIncomeDraft(additionalIncome ? String(additionalIncome) : "");
  }, [additionalIncome]);

  const [mounted, setMounted] = useState(false);
  const [applyingThemeId, setApplyingThemeId] = useState<string | null>(null);
  const [themeOverlay, setThemeOverlay] = useState<{
    theme: ThemeDefinition;
    stage: "entering" | "switching" | "leaving";
  } | null>(null);
  const overlayTimerRef = useRef<NodeJS.Timeout[]>([]);

  const clearOverlayTimers = () => {
    overlayTimerRef.current.forEach((t) => clearTimeout(t));
    overlayTimerRef.current = [];
  };

  useEffect(() => {
    setMounted(true);
    return () => {
      clearOverlayTimers();
    };
  }, []);

  const handleSelectTheme = (targetId: string) => {
    if (targetId === themeId || themeOverlay) return;
    const targetTheme = themes.find((t) => t.id === targetId);
    if (!targetTheme) return;

    clearOverlayTimers();
    setApplyingThemeId(targetId);

    // Stage 1: Full-screen overlay fades in (covers screen)
    setThemeOverlay({
      theme: targetTheme,
      stage: "entering",
    });

    // Stage 2: Screen is fully covered at 220ms -> swap theme cleanly in the background
    const t1 = setTimeout(() => {
      setTheme(targetId, undefined, true);
      setThemeOverlay((prev) => (prev ? { ...prev, stage: "switching" } : null));
    }, 220);

    // Stage 3: After theme renders behind the veil (450ms), start smooth fade-out
    const t2 = setTimeout(() => {
      setThemeOverlay((prev) => (prev ? { ...prev, stage: "leaving" } : null));
    }, 450);

    // Stage 4: Fade out completes at 750ms -> unmount overlay
    const t3 = setTimeout(() => {
      setThemeOverlay(null);
      setApplyingThemeId(null);
    }, 750);

    overlayTimerRef.current = [t1, t2, t3];
  };

  const toggleEmail = (key: keyof EmailSubscriptions) => {
    setEmailSubscriptions({ ...emailSubscriptions, [key]: !emailSubscriptions[key] });
  };

  const displayedThemes = themeFilter === "all" ? themes : themes.filter((t) => t.type === themeFilter);

  return (
    <div className="flex flex-col gap-5 w-full max-w-7xl animate-[fadeIn_0.4s_cubic-bezier(0.16,1,0.3,1)_forwards]">
      <div className="hidden md:block">
        <h1 className="font-serif text-2xl font-bold tracking-tight text-text-primary mb-0.5">Settings</h1>
        <p className="text-[13px] text-text-muted">Manage your preferences, appearance, and notifications.</p>
      </div>

      <div className="flex w-fit max-w-full overflow-x-auto gap-0.5 rounded-full border border-border-subtle bg-bg-secondary/75 p-1 max-sm:w-full max-sm:justify-between hide-scrollbar">
        {(
          [
            { id: "general", label: "General", Icon: Sliders },
            { id: "appearance", label: "Appearance", Icon: Palette },
            { id: "notifications", label: "Notifications", Icon: Bell },
            { id: "account", label: "Account", Icon: User },
          ] as const
        ).map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveSubTab(id)}
            aria-label={label}
            title={label}
            className={`cursor-pointer whitespace-nowrap rounded-full px-3.5 max-sm:px-2.5 max-sm:flex-1 py-1.5 md:py-1 text-[11.5px] font-semibold transition-all duration-150 inline-flex items-center justify-center gap-1.5 ${
              activeSubTab === id
                ? "bg-bg-card text-text-primary shadow-xs border border-border-subtle/70 dark:bg-white/10"
                : "border border-transparent text-text-secondary hover:text-text-primary"
            }`}
          >
            <Icon size={15} className="md:hidden" />
            <span className="hidden md:inline">{label}</span>
          </button>
        ))}
      </div>

      {activeSubTab === "appearance" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start animate-[fadeIn_0.3s_ease_forwards]">
          {/* Column 1 (Left): Color Themes */}
          <div className="flex flex-col gap-6">
            <div className={`${BENTO_CARD} border-t-2 border-t-accent-yellow`}>
              <div className={CARD_HEADER}>
                <h2 className="flex items-center gap-2.5 text-[13px] font-bold tracking-tight text-text-primary">
                  <div className="flex h-7 w-7 items-center justify-center rounded-sm bg-accent-yellow/20 text-text-primary border border-border-subtle shadow-2xs">
                    <Palette size={14} />
                  </div>
                  Appearance &amp; Color Theme
                </h2>
                <div className="flex items-center gap-1.5 max-sm:flex-wrap">
                  <button
                    type="button"
                    onClick={() => setThemeFilter("all")}
                    className={`px-2 py-0.5 text-[9.5px] font-mono font-bold uppercase tracking-wider rounded-xs border transition-all cursor-pointer ${
                      themeFilter === "all"
                        ? "border-text-primary bg-text-primary text-bg-card"
                        : "border-border-subtle bg-bg-primary/40 text-text-muted hover:text-text-primary"
                    }`}
                  >
                    All ({themes.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setThemeFilter("light")}
                    className={`px-2 py-0.5 text-[9.5px] font-mono font-bold uppercase tracking-wider rounded-xs border transition-all cursor-pointer ${
                      themeFilter === "light"
                        ? "border-text-primary bg-text-primary text-bg-card"
                        : "border-border-subtle bg-bg-primary/40 text-text-muted hover:text-text-primary"
                    }`}
                  >
                    Light ({themes.filter((t) => t.type === "light").length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setThemeFilter("dark")}
                    className={`px-2 py-0.5 text-[9.5px] font-mono font-bold uppercase tracking-wider rounded-xs border transition-all cursor-pointer ${
                      themeFilter === "dark"
                        ? "border-text-primary bg-text-primary text-bg-card"
                        : "border-border-subtle bg-bg-primary/40 text-text-muted hover:text-text-primary"
                    }`}
                  >
                    Dark ({themes.filter((t) => t.type === "dark").length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setThemeFilter("colored")}
                    className={`px-2 py-0.5 text-[9.5px] font-mono font-bold uppercase tracking-wider rounded-xs border transition-all cursor-pointer ${
                      themeFilter === "colored"
                        ? "border-text-primary bg-text-primary text-bg-card"
                        : "border-border-subtle bg-bg-primary/40 text-text-muted hover:text-text-primary"
                    }`}
                  >
                    Colored ({themes.filter((t) => t.type === "colored").length})
                  </button>
                </div>
              </div>
              <div className={CARD_BODY}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[12px] leading-relaxed text-text-secondary">
                    Select your preferred color palette. Changes take effect across your entire dashboard immediately.
                  </p>
                  {applyingThemeId && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-mono text-[10px] font-semibold text-text-primary bg-bg-primary border border-border-subtle shrink-0 shadow-2xs">
                      <Loader2 size={11} className="animate-spin text-text-primary" />
                      Applying palette...
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {displayedThemes.map((t) => {
                    const isActive = t.id === themeId;
                    const isApplying = applyingThemeId === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        disabled={isApplying}
                        onClick={() => handleSelectTheme(t.id)}
                        title={t.description}
                        className={`relative flex flex-col items-start gap-2 p-3 rounded-md border text-left transition-all duration-200 cursor-pointer overflow-hidden active:scale-[0.98] ${
                          isActive
                            ? "border-text-primary ring-1 ring-text-primary bg-bg-primary/50 shadow-xs"
                            : isApplying
                            ? "border-text-primary/70 bg-bg-primary/30"
                            : "border-border-subtle bg-bg-card hover:border-border-hover hover:bg-bg-primary/20"
                        }`}
                      >
                        {isApplying && (
                          <div className="absolute top-0 inset-x-0 h-0.5 bg-text-primary/20 overflow-hidden">
                            <div className="h-full w-full bg-text-primary animate-pulse" />
                          </div>
                        )}
                        <div className="flex items-center justify-between w-full gap-2">
                          <span className="text-xs font-semibold text-text-primary truncate">{t.name}</span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="font-mono text-[8.5px] font-semibold uppercase tracking-wider text-text-muted">
                              {t.type}
                            </span>
                            {isApplying && (
                              <Loader2 size={11} className="animate-spin text-text-primary" />
                            )}
                            {isActive && !isApplying && (
                              <div className="flex h-4 w-4 items-center justify-center rounded-full bg-text-primary text-bg-card animate-[fadeIn_0.2s_ease]">
                                <Check size={9} strokeWidth={3} />
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 w-full">
                          {t.swatches.map((color, idx) => (
                            <div
                              key={idx}
                              className="h-3 flex-1 rounded-sm border border-black/10"
                              style={{ backgroundColor: color }}
                              title={color}
                            />
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-2 flex items-center justify-between gap-3 rounded-xl border border-border-subtle bg-bg-primary/40 px-3.5 py-2.5">
                  <div>
                    <span className="block text-xs font-semibold text-text-primary">Pure Black (AMOLED)</span>
                    <span className="block text-[11px] text-text-muted">Use true #000000 black background across all dark themes</span>
                  </div>
                  <Toggle
                    checked={amoledDark}
                    onChange={() => setAmoledDark(!amoledDark)}
                    label="Pure Black (AMOLED)"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Column 2 (Right): Interface Controls & Live Preview */}
          <div className="flex flex-col gap-6">
            {/* Card 2: Interface Geometry & Depth */}
            <div className={`${BENTO_CARD} border-t-2 border-t-accent-blue`}>
              <div className={CARD_HEADER}>
                <h2 className="flex items-center gap-2.5 text-[13px] font-bold tracking-tight text-text-primary">
                  <div className="flex h-7 w-7 items-center justify-center rounded-sm bg-accent-blue/20 text-text-primary border border-border-subtle shadow-2xs">
                    <Sliders size={14} />
                  </div>
                  Interface Geometry &amp; Depth
                </h2>
              </div>
              <div className={CARD_BODY}>
                {/* Corner Radius */}
                <div>
                  <span className={`block ${FIELD_LABEL}`}>Card Corner Geometry</span>
                  <div className="mt-2 grid grid-cols-4 gap-2 max-sm:grid-cols-2">
                    {RADIUS_OPTIONS.map((opt) => {
                      const isCurrent = cardRadius === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setCardRadius(opt.id)}
                          title={opt.desc}
                          className={`flex flex-col items-center gap-1.5 p-2.5 rounded-md border text-center transition-all cursor-pointer active:scale-[0.97] ${
                            isCurrent
                              ? "border-text-primary ring-1 ring-text-primary bg-bg-primary/50 shadow-xs"
                              : "border-border-subtle bg-bg-card hover:border-border-hover hover:bg-bg-primary/20"
                          }`}
                        >
                          <div className="flex h-7 w-10 items-center justify-center border border-dashed border-text-muted/60 bg-bg-primary/30" style={{ borderRadius: opt.px }}>
                            <span className="text-[9.5px] font-mono font-bold text-text-secondary">{opt.px}</span>
                          </div>
                          <div className="flex items-center justify-center gap-1">
                            <span className="text-[11.5px] font-semibold text-text-primary">{opt.label}</span>
                            {isCurrent && <Check size={10} strokeWidth={3} className="text-text-primary" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-3 border-t border-border-subtle">
                  <span className={`block ${FIELD_LABEL}`}>Card Elevation &amp; Shadows</span>
                  <div className="mt-2 grid grid-cols-3 gap-2 max-sm:grid-cols-1">
                    {SHADOW_OPTIONS.map((opt) => {
                      const isCurrent = cardShadow === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setCardShadow(opt.id)}
                          title={opt.desc}
                          className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-md border text-left transition-all cursor-pointer active:scale-[0.97] ${
                            isCurrent
                              ? "border-text-primary ring-1 ring-text-primary bg-bg-primary/50 shadow-xs"
                              : "border-border-subtle bg-bg-card hover:border-border-hover hover:bg-bg-primary/20"
                          }`}
                        >
                          <span className="text-[11.5px] font-semibold text-text-primary">{opt.label}</span>
                          {isCurrent && (
                            <div className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-text-primary text-bg-card">
                              <Check size={9} strokeWidth={3} />
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Card 3: Heading Typography */}
            <div className={`${BENTO_CARD} border-t-2 border-t-accent-flame`}>
              <div className={CARD_HEADER}>
                <h2 className="flex items-center gap-2.5 text-[13px] font-bold tracking-tight text-text-primary">
                  <div className="flex h-7 w-7 items-center justify-center rounded-sm bg-accent-flame/20 text-text-primary border border-border-subtle shadow-2xs">
                    <Type size={14} />
                  </div>
                  Heading Typography
                </h2>
              </div>
              <div className={CARD_BODY}>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-sm:grid-cols-1">
                  {FONT_OPTIONS.map((opt) => {
                    const isCurrent = headingFont === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setHeadingFont(opt.id)}
                        title={opt.desc}
                        className={`flex flex-col items-start gap-1 p-3 rounded-md border text-left transition-all cursor-pointer active:scale-[0.97] ${
                          isCurrent
                            ? "border-text-primary ring-1 ring-text-primary bg-bg-primary/50 shadow-xs"
                            : "border-border-subtle bg-bg-card hover:border-border-hover hover:bg-bg-primary/20"
                        }`}
                      >
                        <div className="flex items-center justify-between w-full">
                          <span className="text-xs font-semibold text-text-primary">{opt.label}</span>
                          {isCurrent && (
                            <div className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-text-primary text-bg-card">
                              <Check size={9} strokeWidth={3} />
                            </div>
                          )}
                        </div>
                        <span
                          className={`text-lg text-text-primary block pt-1 ${opt.sampleClass}`}
                          style={{ fontFamily: opt.previewFont }}
                        >
                          Aa Bb 12
                        </span>
                        <span className="text-[9.5px] font-mono text-text-muted">{opt.fontName}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Card 4: Live Preview & Test Bench */}
            <div className={`${BENTO_CARD} border-t-2 border-t-accent-green`}>
              <div className={CARD_HEADER}>
                <h2 className="flex items-center gap-2.5 text-[13px] font-bold tracking-tight text-text-primary">
                  <div className="flex h-7 w-7 items-center justify-center rounded-sm bg-accent-green/20 text-text-primary border border-border-subtle shadow-2xs">
                    <Sparkles size={14} />
                  </div>
                  Live Interface &amp; Style Preview
                </h2>
                <span className="text-[9.5px] font-mono uppercase tracking-wider text-text-muted">Real-time render</span>
              </div>
              <div className={CARD_BODY}>
                <div
                  className="p-4 border border-border-subtle bg-bg-card transition-all"
                  style={{
                    borderRadius: "var(--radius-card, 4px)",
                    boxShadow: "var(--shadow-subtle)",
                  }}
                >
                  <div className="flex items-center justify-between pb-2.5 border-b border-border-subtle mb-3">
                    <div>
                      <span className="text-[9.5px] font-mono font-semibold text-text-muted uppercase tracking-wider">Continuum Preview</span>
                      <h3 className="font-serif text-base font-bold text-text-primary mt-0.5">Financial Snapshot</h3>
                    </div>
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[9.5px] font-mono font-semibold bg-accent-green/15 text-accent-green border border-accent-green/30">
                      <span className="h-1.5 w-1.5 rounded-full bg-accent-green animate-pulse" />
                      Active
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 mb-3 max-sm:grid-cols-1">
                    <div className="p-2.5 border border-border-subtle bg-bg-primary/40" style={{ borderRadius: "var(--radius-button, 2px)" }}>
                      <span className="text-[9.5px] font-mono text-text-muted block">Net Worth</span>
                      <span className="text-sm font-mono font-bold text-text-primary">$124,580</span>
                    </div>
                    <div className="p-2.5 border border-border-subtle bg-bg-primary/40" style={{ borderRadius: "var(--radius-button, 2px)" }}>
                      <span className="text-[9.5px] font-mono text-text-muted block">Monthly Savings</span>
                      <span className="text-sm font-mono font-bold text-accent-green">+34.2%</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 max-sm:flex-col max-sm:items-start">
                    <div className="flex items-center gap-1.5">
                      <div className="h-2.5 w-2.5 rounded-full border border-border-subtle" style={{ backgroundColor: "var(--accent-primary, #A84832)" }} />
                      <span className="text-[10px] font-mono text-text-secondary">
                        <strong className="text-text-primary">{cardRadius}</strong> · <strong className="text-text-primary">{cardShadow}</strong> · <strong className="text-text-primary">{headingFont}</strong>
                      </span>
                    </div>
                    <button
                      type="button"
                      className="px-2.5 py-1 text-[10.5px] font-semibold text-white bg-text-primary hover:opacity-90 transition-all cursor-pointer shadow-xs"
                      style={{ borderRadius: "var(--radius-button, 2px)" }}
                    >
                      Sample Action
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeSubTab === "general" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 animate-[fadeIn_0.3s_ease_forwards] items-start">
          <div className="flex flex-col gap-6">
            <div className={BENTO_CARD}>
              <div className={CARD_HEADER}>
                <h2 className="flex items-center gap-2.5 text-[13px] font-bold tracking-tight text-text-primary">
                  <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-accent-blue/20 text-text-primary border border-border-subtle">
                    <Coins size={14} />
                  </div>
                  Display Currency
                </h2>
              </div>
              <div className={CARD_BODY}>
                <div className="max-w-xs">
                  <span className={`block ${FIELD_LABEL}`}>Currency Symbol</span>
                  <ThemedSelect
                    value={currency}
                    onChange={setCurrency}
                    ariaLabel="Currency Symbol"
                    className="w-full h-9 text-xs font-mono bg-bg-card"
                    options={CURRENCIES.map((c) => ({ value: c.symbol, label: c.label }))}
                  />
                </div>
                <p className="text-[11px] leading-relaxed text-text-muted">
                  Changes the symbol shown next to amounts across the dashboard. Amounts themselves are not converted.
                </p>
              </div>
            </div>

            <div className={BENTO_CARD}>
              <div className={CARD_HEADER}>
                <h2 className="flex items-center gap-2.5 text-[13px] font-bold tracking-tight text-text-primary">
                  <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-accent-yellow/20 text-text-primary border border-border-subtle">
                    <CalendarClock size={14} />
                  </div>
                  Income &amp; Pay Cycle
                </h2>
              </div>
              <div className={CARD_BODY}>
                <div className="max-w-xs">
                  <span className={`block ${FIELD_LABEL}`}>Payday</span>
                  <ThemedSelect
                    value={String(salaryDay)}
                    onChange={(val) => setSalaryDay(Number.parseInt(val, 10))}
                    ariaLabel="Payday"
                    className="w-full h-9 text-xs font-mono bg-bg-card"
                    options={Array.from({ length: 28 }, (_, i) => i + 1).map((day) => ({
                      value: String(day),
                      label: `${day}${day === 1 ? "st" : day === 2 ? "nd" : day === 3 ? "rd" : "th"} of month`,
                    }))}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
                  <div>
                    <label htmlFor="settings-usual-salary" className={FIELD_LABEL}>Usual Salary</label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-3.5 flex items-center text-xs font-bold text-text-muted">{currency}</span>
                      <input
                        id="settings-usual-salary"
                        type="number"
                        min="0"
                        placeholder="0"
                        value={salaryDraft}
                        onChange={(e) => setSalaryDraft(e.target.value)}
                        onBlur={(e) => {
                          const val = Math.max(0, Number.parseFloat(e.target.value) || 0);
                          setSalaryDraft(String(val) || "");
                          setMonthlySalary(val);
                        }}
                        className={`${SELECT_CLASS} pl-7`}
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="settings-additional-income" className={FIELD_LABEL}>Additional Income</label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-3.5 flex items-center text-xs font-bold text-text-muted">{currency}</span>
                      <input
                        id="settings-additional-income"
                        type="number"
                        min="0"
                        placeholder="0"
                        value={additionalIncomeDraft}
                        onChange={(e) => setAdditionalIncomeDraft(e.target.value)}
                        onBlur={(e) => {
                          const val = Math.max(0, Number.parseFloat(e.target.value) || 0);
                          setAdditionalIncomeDraft(String(val) || "");
                          setAdditionalIncome(val);
                        }}
                        className={`${SELECT_CLASS} pl-7`}
                      />
                    </div>
                  </div>
                </div>
                <p className="text-[11px] leading-relaxed text-text-muted">
                  <Banknote size={11} className="mr-1 inline-block align-[-1px]" />
                  Used to build your salary-cycle view in Expenses and your baseline income in Financial Health.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-6">
            <div className={`${BENTO_CARD} border-t-2 border-t-emerald-600 dark:border-t-emerald-400`}>
              <div className={CARD_HEADER}>
                <h2 className="flex items-center gap-2.5 text-[13px] font-bold tracking-tight text-text-primary">
                  <div className="flex h-7 w-7 items-center justify-center rounded-sm bg-emerald-500/20 text-text-primary border border-border-subtle shadow-2xs">
                    <Shield size={14} />
                  </div>
                  AI Privacy &amp; Cloud Intelligence
                </h2>
                {setAiOptOut && (
                  <Toggle
                    checked={!aiOptOut}
                    onChange={() => setAiOptOut(!aiOptOut)}
                    label="Enable AI Features"
                  />
                )}
              </div>
              <div className={CARD_BODY}>
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-text-primary">
                      {aiOptOut ? "AI Features Disabled (Privacy First)" : "AI Features Enabled"}
                    </span>
                    <span className={`font-mono text-[9.5px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-xs border ${
                      aiOptOut
                        ? "border-border-subtle bg-bg-secondary text-text-muted"
                        : "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                    }`}>
                      {aiOptOut ? "Opted Out" : "Active"}
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-text-muted mt-1">
                    {aiOptOut
                      ? "Disables all external AI features across Continuum Home (Kiroku chat assistant, health analytics advisory, and historical spend intelligence). No transaction or library data will be sent to external LLM services. All financial analysis runs strictly locally using deterministic private math."
                      : "External AI assistant features are active (Kiroku chat assistant, health trajectory advisory, and daily media recommendations) powered privately by Groq with zero data retention."}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeSubTab === "notifications" && (
        <div className="flex flex-col gap-4 animate-[fadeIn_0.3s_ease_forwards]">
          <div className={`${BENTO_CARD} border-t-2 border-t-accent-flame`}>
            <div className={CARD_HEADER}>
              <h2 className="flex items-center gap-2.5 text-[13px] font-bold tracking-tight text-text-primary">
                <div className="flex h-7 w-7 items-center justify-center rounded-sm bg-accent-flame/20 text-text-primary border border-border-subtle shadow-2xs">
                  <Mail size={14} />
                </div>
                Email Notifications
              </h2>
            </div>
            <div className="flex flex-col divide-y divide-border-subtle">
              {EMAIL_ROWS.map((row) => (
                <div key={row.key} className="flex items-center justify-between gap-4 px-5 py-4 max-sm:px-4 max-sm:py-3.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className={`flex h-8 w-8 items-center justify-center rounded-sm shrink-0 shadow-2xs ${row.badgeClass}`}>
                      {row.icon}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-text-primary">{row.title}</p>
                      <p className="mt-0.5 text-[11.5px] leading-relaxed text-text-muted">{row.description}</p>
                    </div>
                  </div>
                  <Toggle checked={emailSubscriptions[row.key]} onChange={() => toggleEmail(row.key)} label={row.title} />
                </div>
              ))}
            </div>
          </div>

          <p className="px-1 text-[11px] leading-relaxed text-text-muted">
            Every automated email also includes a one-click unsubscribe link in its footer, which flips the matching toggle above.
            Changes on this page save automatically.
          </p>
        </div>
      )}

      {activeSubTab === "account" && (
        <div className="flex flex-col gap-6 animate-[fadeIn_0.3s_ease_forwards]">
          {isAdmin && onOpenAdmin && (
            <div className={`${BENTO_CARD} border-t-2 border-t-accent-blue`}>
              <div className={CARD_HEADER}>
                <h2 className="flex items-center gap-2.5 text-[13px] font-bold tracking-tight text-text-primary">
                  <div className="flex h-7 w-7 items-center justify-center rounded-sm bg-accent-blue/15 text-accent-blue border border-border-subtle shadow-2xs">
                    <Shield size={14} />
                  </div>
                  Admin Control Panel
                </h2>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5">
                <div className="space-y-1">
                  <p className="text-[13px] font-semibold text-text-primary">System &amp; Data Operations</p>
                  <p className="text-[11.5px] leading-relaxed text-text-muted max-w-md">
                    Access cron jobs, server metrics, cache flush operations, user Pro requests, and discord alert webhooks.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="shrink-0 rounded-sm border border-border-subtle bg-bg-primary px-4 py-2 text-xs font-mono uppercase tracking-wider font-semibold text-text-primary shadow-xs transition-all duration-200 hover:border-border-hover active:scale-95 cursor-pointer"
                >
                  Open Admin
                </button>
              </div>
            </div>
          )}

          <div className={BENTO_CARD}>
            <div className={CARD_HEADER}>
              <h2 className="flex items-center gap-2.5 text-[13px] font-bold tracking-tight text-text-primary">
                <div className="flex h-7 w-7 items-center justify-center rounded-sm bg-text-primary/10 text-text-primary border border-border-subtle shadow-2xs">
                  <ExternalLink size={14} />
                </div>
                Resources &amp; Support
              </h2>
            </div>
            <div className="flex flex-col divide-y divide-border-subtle">
              <a
                href={AUTHOR.coffeeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between p-5 hover:bg-bg-primary/50 transition-colors"
              >
                <div>
                  <p className="text-[13px] font-semibold text-text-primary">Support Continuum</p>
                  <p className="text-[11.5px] leading-relaxed text-text-muted">Tip or buy a coffee to support continuous development.</p>
                </div>
                <ExternalLink size={14} className="text-text-muted shrink-0 ml-4" />
              </a>
              <a
                href="/assistant"
                className="flex items-center justify-between p-5 hover:bg-bg-primary/50 transition-colors"
              >
                <div>
                  <p className="text-[13px] font-semibold text-text-primary">AI Assistant Integration</p>
                  <p className="text-[11.5px] leading-relaxed text-text-muted">Configure your API keys and model parameters for Kiroku.</p>
                </div>
                <ExternalLink size={14} className="text-text-muted shrink-0 ml-4" />
              </a>
            </div>
          </div>

          <div className={`${BENTO_CARD} border-t-2 border-t-[#b3666b]`}>
            <div className={CARD_HEADER}>
              <h2 className="flex items-center gap-2.5 text-[13px] font-bold tracking-tight text-[#b3666b]">
                <div className="flex h-7 w-7 items-center justify-center rounded-sm bg-[#b3666b]/15 text-[#b3666b] border border-[#b3666b]/30 shadow-2xs">
                  <Trash2 size={14} />
                </div>
                Danger Zone
              </h2>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5">
              <div className="space-y-1">
                <p className="text-[13px] font-semibold text-text-primary">Delete Account &amp; Data</p>
                <p className="text-[11.5px] leading-relaxed text-text-muted max-w-md">
                  Permanently delete your account and purge all associated data across expenses, portfolio, subscriptions, and watchlists. This action cannot be undone.
                </p>
              </div>
              {onDeleteAccount && (
                <button
                  type="button"
                  onClick={onDeleteAccount}
                  className="shrink-0 rounded-sm border border-[#b3666b] bg-[#b3666b] px-4 py-2 text-xs font-mono uppercase tracking-wider font-semibold text-white shadow-xs transition-all duration-200 hover:bg-[#991b1b] active:scale-95 cursor-pointer"
                >
                  Delete Account
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Theme Transition Scrim / Veil */}
      {mounted && themeOverlay && typeof document !== "undefined" && createPortal(
        <div
          role="status"
          aria-live="polite"
          aria-label={`Applying ${themeOverlay.theme.name} theme`}
          className={`fixed inset-0 z-[99999] flex flex-col items-center justify-center p-4 transition-all duration-300 ease-out select-none ${
            themeOverlay.stage === "leaving"
              ? "opacity-0 pointer-events-none"
              : "opacity-100 pointer-events-auto"
          }`}
          style={{
            backgroundColor: "rgba(9, 10, 14, 0.78)",
            backdropFilter: "blur(20px)",
            WebkitBackdropFilter: "blur(20px)",
          }}
        >
          <div
            className={`flex flex-col items-center gap-4 p-6 sm:p-8 rounded-card border border-white/15 bg-black/65 shadow-2xl backdrop-blur-2xl text-white max-w-[340px] w-full text-center transition-all duration-300 ease-out ${
              themeOverlay.stage === "leaving" ? "scale-95 opacity-0" : "scale-100 opacity-100"
            }`}
          >
            {/* Animated Ring Loader */}
            <div className="relative flex h-14 w-14 items-center justify-center rounded-full bg-white/10 border border-white/20 shadow-inner">
              <Loader2 className="h-7 w-7 animate-spin text-white" />
              <span className="absolute inset-0 rounded-full border border-white/35 animate-ping opacity-25" />
            </div>

            {/* Typography */}
            <div className="flex flex-col items-center gap-1">
              <span className="font-mono text-[9.5px] uppercase font-bold tracking-[1.5px] text-white/60">
                Applying Palette
              </span>
              <h3 className="font-serif text-2xl font-bold tracking-wide text-white">
                {themeOverlay.theme.name}
              </h3>
              <p className="text-[11.5px] text-white/70 line-clamp-2 mt-0.5 leading-relaxed">
                {themeOverlay.theme.description}
              </p>
            </div>

            {/* Swatches preview */}
            <div className="flex items-center gap-1.5 w-full pt-1">
              {themeOverlay.theme.swatches.map((color, i) => (
                <div
                  key={i}
                  className="h-3 flex-1 rounded-xs border border-white/25 shadow-xs"
                  style={{ backgroundColor: color }}
                  title={color}
                />
              ))}
            </div>

            {/* Status indicator */}
            <div className="flex items-center gap-2 pt-1 font-mono text-[10px] text-white/60 font-medium">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>Synchronizing workspace palette...</span>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
