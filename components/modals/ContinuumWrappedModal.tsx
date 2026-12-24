"use client";

import React, { useEffect, useMemo } from "react";
import { motion } from "framer-motion";
import { X, Film, BookOpen, Star, Sparkles } from "lucide-react";
import { Expense, InvestmentAsset, Subscription, WatchlistItem } from "@/types";
import { computeWrapped2026, WrappedCustomContent } from "@/features/wrapped/wrapped-stats";
import { useTheme } from "@/lib/theme/use-theme";
import { getTheme } from "@/lib/theme/themes";
import { LogoMark } from "@/components/Logo";
import { isSafeImageUrl } from "@/lib/utils";

interface ContinuumWrappedModalProps {
  isOpen: boolean;
  onClose: () => void;
  userName?: string | null;
  currency: string;
  expenses: Expense[];
  subscriptions: Subscription[];
  investments: InvestmentAsset[];
  watchlist: WatchlistItem[];
  customContent?: WrappedCustomContent | null;
}

export const ContinuumWrappedModal: React.FC<ContinuumWrappedModalProps> = ({
  isOpen,
  onClose,
  userName,
  currency,
  expenses,
  subscriptions,
  investments,
  watchlist,
  customContent,
}) => {
  const { themeId } = useTheme();
  const activeTheme = getTheme(themeId);
  const accentA = activeTheme.chartPalette[0] || "#B6C4B6";
  const accentB = activeTheme.chartPalette[1] || "#9FB3C8";

  const stats = useMemo(
    () => computeWrapped2026({ expenses, subscriptions, investments, watchlist }),
    [expenses, subscriptions, investments, watchlist]
  );

  const firstName = useMemo(() => {
    const raw = (userName || "").trim();
    if (!raw) return "Your";
    return `${raw.split(/\s+/)[0]}’s`;
  }, [userName]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const topCat = stats.topCategories[0];
  const topScreen = stats.media.topScreen[0];
  const topBook = stats.media.topBooks[0];
  const hasMedia = Boolean(topScreen || topBook);

  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Continuum Wrapped 2026"
      onClick={onClose}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close Wrapped"
        className="mb-3 ml-auto flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-black/50 text-white/90 transition-colors hover:bg-black/70 sm:fixed sm:right-6 sm:top-6 sm:mb-0"
      >
        <X size={16} />
      </button>

      {/* Single 9:16 Instagram Story card */}
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="relative flex aspect-[9/16] max-h-[82dvh] w-full max-w-[360px] flex-col justify-between overflow-hidden rounded-[28px] border border-border-subtle bg-bg-card p-6 shadow-2xl"
      >
        {/* Subtle Swiss ambient washes */}
        <div
          className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full opacity-25 blur-3xl"
          style={{ backgroundColor: accentA }}
        />
        <div
          className="pointer-events-none absolute -bottom-20 -left-16 h-52 w-52 rounded-full opacity-20 blur-3xl"
          style={{ backgroundColor: accentB }}
        />

        {/* Story Top Header */}
        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <LogoMark className="h-5 w-5" />
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-text-secondary">
              Continuum Wrapped
            </span>
          </div>
          <span className="rounded-full border border-border-subtle bg-bg-secondary/80 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-text-primary">
            2026
          </span>
        </div>

        {/* Title & Persona */}
        <div className="relative z-10 mt-3">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-bg-secondary/75 px-2.5 py-1 font-mono text-[9.5px] font-semibold uppercase tracking-wider text-text-secondary">
            <Sparkles size={10} style={{ color: accentA }} />
            {customContent?.personaTitle || stats.persona.title}
          </div>
          <h2 className="mt-2 font-serif text-[26px] font-semibold leading-[1.1] tracking-tight text-text-primary">
            {firstName} year in calm numbers.
          </h2>
        </div>

        {/* Hero Spend */}
        <div className="relative z-10 my-2 rounded-2xl border border-border-subtle bg-bg-secondary/55 p-4">
          <div className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.12em] text-text-muted">
            Total Spent · 2026
          </div>
          <div className="mt-1 text-[34px] font-bold leading-none tracking-tight tabular-nums text-text-primary">
            {currency}
            {Math.round(stats.totalSpent).toLocaleString()}
          </div>
          {topCat && (
            <div className="mt-2.5 flex items-center justify-between border-t border-border-subtle/70 pt-2">
              <span className="font-mono text-[9.5px] uppercase tracking-wider text-text-muted">
                Top Category
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-primary">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: accentA }}
                />
                {topCat.name}
                <span className="font-mono text-[10px] font-normal text-text-muted">
                  {Math.round(topCat.pct)}%
                </span>
              </span>
            </div>
          )}
        </div>

        {/* Compact 2x2 Stats Grid */}
        <div className="relative z-10 grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-border-subtle bg-bg-secondary/45 px-3 py-2.5">
            <div className="font-mono text-[9px] uppercase tracking-wider text-text-muted">
              Peak Month
            </div>
            <div className="mt-0.5 text-sm font-bold text-text-primary">
              {stats.peakMonth && stats.peakMonth.total > 0 ? stats.peakMonth.month : "—"}
            </div>
          </div>
          <div className="rounded-xl border border-border-subtle bg-bg-secondary/45 px-3 py-2.5">
            <div className="font-mono text-[9px] uppercase tracking-wider text-text-muted">
              Annual Subs
            </div>
            <div className="mt-0.5 text-sm font-bold tabular-nums text-text-primary">
              {currency}
              {Math.round(stats.annualSubCost).toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl border border-border-subtle bg-bg-secondary/45 px-3 py-2.5">
            <div className="font-mono text-[9px] uppercase tracking-wider text-text-muted">
              Top Day
            </div>
            <div className="mt-0.5 truncate text-sm font-bold tabular-nums text-text-primary">
              {stats.biggestExpense?.date || "—"}
            </div>
          </div>
          <div className="rounded-xl border border-border-subtle bg-bg-secondary/45 px-3 py-2.5">
            <div className="font-mono text-[9px] uppercase tracking-wider text-text-muted">
              Entries
            </div>
            <div className="mt-0.5 text-sm font-bold tabular-nums text-text-primary">
              {stats.txnCount.toLocaleString()}
            </div>
          </div>
        </div>

        {/* Optional Movie / Book Highlights (only if data exists) */}
        {hasMedia && (
          <div className="relative z-10 mt-2 space-y-1.5">
            {topScreen && (
              <div className="flex items-center gap-2.5 rounded-xl border border-border-subtle bg-bg-secondary/45 p-2">
                {topScreen.coverImage && isSafeImageUrl(topScreen.coverImage) ? (
                  <img
                    src={topScreen.coverImage}
                    alt={topScreen.title}
                    className="h-9 w-7 shrink-0 rounded object-cover"
                  />
                ) : (
                  <div className="flex h-9 w-7 shrink-0 items-center justify-center rounded border border-border-subtle bg-bg-card text-text-muted">
                    <Film size={12} />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="font-mono text-[8.5px] uppercase tracking-wider text-text-muted">
                    Top Watch
                  </div>
                  <div className="truncate text-[11.5px] font-semibold text-text-primary">
                    {topScreen.title}
                  </div>
                </div>
                {topScreen.rating !== null && (
                  <span className="inline-flex shrink-0 items-center gap-0.5 font-mono text-[10px] font-semibold text-text-primary">
                    <Star size={9} style={{ color: accentB }} />
                    {topScreen.rating}
                  </span>
                )}
              </div>
            )}
            {topBook && (
              <div className="flex items-center gap-2.5 rounded-xl border border-border-subtle bg-bg-secondary/45 p-2">
                {topBook.coverImage && isSafeImageUrl(topBook.coverImage) ? (
                  <img
                    src={topBook.coverImage}
                    alt={topBook.title}
                    className="h-9 w-7 shrink-0 rounded object-cover"
                  />
                ) : (
                  <div className="flex h-9 w-7 shrink-0 items-center justify-center rounded border border-border-subtle bg-bg-card text-text-muted">
                    <BookOpen size={12} />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="font-mono text-[8.5px] uppercase tracking-wider text-text-muted">
                    Top Read
                  </div>
                  <div className="truncate text-[11.5px] font-semibold text-text-primary">
                    {topBook.title}
                  </div>
                </div>
                {topBook.rating !== null && (
                  <span className="inline-flex shrink-0 items-center gap-0.5 font-mono text-[10px] font-semibold text-text-primary">
                    <Star size={9} style={{ color: accentA }} />
                    {topBook.rating}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* Story Footer Quote + Signature */}
        <div className="relative z-10 mt-3 border-t border-border-subtle/70 pt-3">
          <p className="line-clamp-2 text-[11.5px] italic leading-relaxed text-text-secondary">
            “{customContent?.personaQuote || stats.persona.quote}”
          </p>
          <div className="mt-2.5 flex items-center justify-between font-mono text-[9.5px] uppercase tracking-[0.1em] text-text-muted">
            <span>continuumhome.app</span>
            <span>Dec 24 – Dec 31</span>
          </div>
        </div>
      </motion.div>

      <div className="mt-3 text-[11px] font-medium text-white/65">
        Screenshot to share on Instagram Stories
      </div>
    </div>
  );
};
