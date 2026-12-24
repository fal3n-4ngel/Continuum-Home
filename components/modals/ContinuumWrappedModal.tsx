"use client";

import React, { useEffect, useMemo, useState, useCallback } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  X,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  TrendingUp,
  Film,
  BookOpen,
  Repeat,
  Award,
  Star,
  Share2,
  Check,
} from "lucide-react";
import { Expense, InvestmentAsset, Subscription, WatchlistItem } from "@/types";
import { computeWrapped2026, WrappedCustomContent } from "@/features/wrapped/wrapped-stats";
import { exportWrappedStoryPng } from "@/features/wrapped/export-story-image";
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

type WrappedSlideId = "intro" | "spend" | "category" | "peaks" | "screen" | "books" | "summary";
const SLIDE_DURATION_MS = 6500;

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
  const palette = activeTheme.chartPalette;

  const [slideIdx, setSlideIdx] = useState(0);
  const [direction, setDirection] = useState(1);
  const [isPaused, setIsPaused] = useState(false);
  const [storyStatus, setStoryStatus] = useState<"idle" | "saving" | "done">("idle");

  const stats = useMemo(
    () => computeWrapped2026({ expenses, subscriptions, investments, watchlist }),
    [expenses, subscriptions, investments, watchlist]
  );

  const slides = useMemo<WrappedSlideId[]>(() => {
    const list: WrappedSlideId[] = ["intro", "spend", "category", "peaks"];
    if (stats.media.topScreen.length > 0) list.push("screen");
    if (stats.media.topBooks.length > 0) list.push("books");
    list.push("summary");
    return list;
  }, [stats.media.topScreen.length, stats.media.topBooks.length]);

  const slideCount = slides.length;
  const currentSlideId = slides[slideIdx] || "intro";

  const firstName = useMemo(() => {
    const raw = (userName || "").trim();
    if (!raw) return "there";
    return raw.split(/\s+/)[0];
  }, [userName]);

  const goToSlide = useCallback((nextIdx: number) => {
    setSlideIdx((prev) => {
      const clamped = Math.max(0, Math.min(slideCount - 1, nextIdx));
      setDirection(clamped >= prev ? 1 : -1);
      return clamped;
    });
  }, [slideCount]);

  const handleNext = useCallback(() => {
    if (slideIdx >= slideCount - 1) {
      onClose();
      return;
    }
    setDirection(1);
    setSlideIdx((prev) => Math.min(slideCount - 1, prev + 1));
  }, [slideIdx, slideCount, onClose]);

  const handlePrev = useCallback(() => {
    if (slideIdx <= 0) return;
    setDirection(-1);
    setSlideIdx((prev) => Math.max(0, prev - 1));
  }, [slideIdx]);

  const handleReplay = useCallback(() => {
    setDirection(-1);
    setSlideIdx(0);
    setIsPaused(false);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setSlideIdx(0);
      setDirection(1);
      setIsPaused(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || isPaused) return;
    if (slideIdx >= slideCount - 1) return;
    const timer = window.setTimeout(() => {
      setDirection(1);
      setSlideIdx((prev) => Math.min(slideCount - 1, prev + 1));
    }, SLIDE_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [isOpen, isPaused, slideIdx, slideCount]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") handleNext();
      else if (e.key === "ArrowLeft") handlePrev();
      else if (e.key === " ") {
        e.preventDefault();
        setIsPaused((p) => !p);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose, handleNext, handlePrev]);

  if (!isOpen) return null;

  const accentA = palette[0] || "#9E5D48";
  const accentB = palette[1] || "#D99419";
  const accentC = palette[2] || "#7C98A6";
  const accentD = palette[3] || "#556B2F";

  const slideAccents = [accentA, accentB, accentC, accentD, accentC, accentB, accentA];
  const currentAccent = slideAccents[slideIdx % slideAccents.length];

  const maxMonthVal = Math.max(...stats.monthlyTotals.map((m) => m.total), 1);

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/75 p-3 backdrop-blur-md animate-[fadeIn_0.2s_ease]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Continuum Wrapped 2026"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0, transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] } }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        className="relative flex h-[min(700px,90dvh)] w-full max-w-[430px] flex-col overflow-hidden rounded-[24px] border border-border-subtle bg-bg-card text-text-primary shadow-2xl"
      >
        {/* Ambient seasonal glow */}
        <div
          className="pointer-events-none absolute -top-28 -right-24 h-72 w-72 rounded-full opacity-20 blur-3xl transition-colors duration-700"
          style={{ background: currentAccent }}
        />
        <div
          className="pointer-events-none absolute -bottom-28 -left-24 h-72 w-72 rounded-full opacity-15 blur-3xl transition-colors duration-700"
          style={{ background: accentB }}
        />

        {/* Top story progress bars + controls */}
        <div className="relative z-20 flex flex-col gap-3 px-5 pt-4 pb-2">
          <div className="flex gap-1.5">
            {slides.map((sId, i) => {
              const isPast = i < slideIdx;
              const isCurrent = i === slideIdx;
              return (
                <button
                  key={sId}
                  type="button"
                  onClick={() => goToSlide(i)}
                  aria-label={`Go to slide ${i + 1}`}
                  className="h-1 flex-1 cursor-pointer overflow-hidden rounded-full border-none bg-border-subtle/70 p-0"
                >
                  {isPast && <div className="h-full w-full rounded-full bg-text-primary" />}
                  {isCurrent && (
                    <motion.div
                      key={`prog-${slideIdx}-${isPaused ? "paused" : "play"}`}
                      initial={{ width: "0%" }}
                      animate={{ width: "100%" }}
                      transition={{
                        duration: isPaused || slideIdx === slideCount - 1 ? 0 : SLIDE_DURATION_MS / 1000,
                        ease: "linear",
                      }}
                      className="h-full rounded-full bg-text-primary"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <LogoMark size={18} />
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-text-secondary">
                Continuum Wrapped · 2026
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsPaused((p) => !p)}
                aria-label={isPaused ? "Resume slideshow" : "Pause slideshow"}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-border-subtle bg-bg-secondary/70 text-text-secondary transition-colors hover:text-text-primary"
              >
                {isPaused ? <Play size={13} /> : <Pause size={13} />}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Continuum Wrapped"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-border-subtle bg-bg-secondary/70 text-text-secondary transition-colors hover:text-text-primary"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        </div>

        {/* Interactive left/right tap zones for mobile story feel */}
        <div className="relative z-10 flex-1 overflow-hidden px-6 py-4">
          <button
            type="button"
            aria-label="Previous slide"
            onClick={handlePrev}
            className="absolute inset-y-0 left-0 z-10 w-1/4 cursor-pointer border-none bg-transparent"
          />
          <button
            type="button"
            aria-label="Next slide"
            onClick={handleNext}
            className="absolute inset-y-0 right-0 z-10 w-1/4 cursor-pointer border-none bg-transparent"
          />

          <AnimatePresence mode="wait" custom={direction}>
            <motion.div
              key={slideIdx}
              custom={direction}
              initial={{ opacity: 0, x: direction * 28 }}
              animate={{ opacity: 1, x: 0, transition: { duration: 0.28, ease: [0.22, 1, 0.36, 1] } }}
              exit={{ opacity: 0, x: direction * -28, transition: { duration: 0.16 } }}
              className="relative z-0 flex h-full flex-col justify-between"
            >
              {/* SLIDE: INTRO */}
              {currentSlideId === "intro" && (
                <div className="flex h-full flex-col justify-between py-4">
                  <div className="inline-flex w-fit items-center gap-1.5 rounded-full border border-border-subtle bg-bg-secondary/80 px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-widest text-text-secondary">
                    <Sparkles size={11} style={{ color: accentB }} />
                    Year in Review
                  </div>

                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-text-muted">
                      Hey {firstName},
                    </p>
                    <h2 className="mt-2 font-serif text-4xl font-semibold leading-[1.1] tracking-tight text-text-primary">
                      Your 2026,<br />distilled.
                    </h2>
                    <p className="mt-4 text-[14px] leading-relaxed text-text-secondary">
                      {customContent?.introQuote ||
                        `You logged ${stats.totalTrackedMoments.toLocaleString()} moments across your finances, subscriptions, and library this year.`}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-border-subtle bg-bg-secondary/50 p-4">
                    <div className="flex items-center justify-between text-xs text-text-secondary">
                      <span>Transactions logged</span>
                      <span className="font-mono font-semibold tabular-nums text-text-primary">{stats.txnCount}</span>
                    </div>
                    {stats.media.totalLibrary > 0 && (
                      <div className="mt-2 flex items-center justify-between text-xs text-text-secondary">
                        <span>Movies, shows &amp; books</span>
                        <span className="font-mono font-semibold tabular-nums text-text-primary">{stats.media.totalLibrary}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* SLIDE: SPENDING PULSE */}
              {currentSlideId === "spend" && (
                <div className="flex h-full flex-col justify-between py-2">
                  <div>
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-text-muted">
                      01 · Financial Pulse
                    </span>
                    <h2 className="mt-2 font-serif text-3xl font-semibold leading-tight text-text-primary">
                      Total 2026 Spend
                    </h2>
                    <div className="mt-3 text-4xl font-bold tracking-tight tabular-nums text-text-primary">
                      {currency}{stats.totalSpent.toLocaleString()}
                    </div>
                    <p className="mt-1.5 text-xs text-text-secondary">
                      Across {stats.txnCount} transactions · Avg {currency}{stats.avgMonthlySpend.toLocaleString()}/mo
                    </p>
                  </div>

                  <div className="rounded-2xl border border-border-subtle bg-bg-secondary/45 p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-text-muted">
                        Monthly Rhythm
                      </span>
                      {stats.peakMonth && stats.peakMonth.total > 0 && (
                        <span className="font-mono text-[10px] font-semibold text-text-primary">
                          Peak: {stats.peakMonth.month} ({currency}{stats.peakMonth.total.toLocaleString()})
                        </span>
                      )}
                    </div>
                    <div className="flex h-32 items-end gap-1.5">
                      {stats.monthlyTotals.map((m) => {
                        const hPct = m.total > 0 ? Math.max(10, Math.round((m.total / maxMonthVal) * 100)) : 4;
                        const isPeak = stats.peakMonth?.month === m.month && m.total > 0;
                        return (
                          <div key={m.month} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                            <div
                              className="w-full rounded-t-[4px] transition-all duration-500"
                              style={{
                                height: `${hPct}%`,
                                backgroundColor: isPeak ? accentA : "var(--border-hover)",
                                opacity: m.total > 0 ? (isPeak ? 1 : 0.65) : 0.25,
                              }}
                            />
                            <span className="font-mono text-[8.5px] text-text-muted">{m.month[0]}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <p className="text-[13px] italic leading-relaxed text-text-secondary">
                    “{customContent?.spendQuote ||
                      (stats.peakMonth && stats.peakMonth.total > 0
                        ? `${stats.peakMonth.month} was your loudest month on the ledger.`
                        : "Every entry added clarity to where your year went.")}”
                  </p>
                </div>
              )}

              {/* SLIDE: TOP CATEGORY */}
              {currentSlideId === "category" && (
                <div className="flex h-full flex-col justify-between py-2">
                  <div>
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-text-muted">
                      02 · Where It Went
                    </span>
                    <h2 className="mt-2 font-serif text-3xl font-semibold leading-tight text-text-primary">
                      {stats.topCategories[0]?.name || "Balanced"} took the lead.
                    </h2>
                    {stats.topCategories[0] && (
                      <div className="mt-2 flex items-baseline gap-2.5">
                        <span className="text-3xl font-bold tabular-nums" style={{ color: accentA }}>
                          {stats.topCategories[0].pct}%
                        </span>
                        <span className="text-xs text-text-secondary">
                          of your 2026 spending ({currency}{stats.topCategories[0].total.toLocaleString()})
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col gap-3 rounded-2xl border border-border-subtle bg-bg-secondary/45 p-4">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-text-muted">
                      Top Categories
                    </span>
                    {stats.topCategories.length === 0 ? (
                      <p className="text-xs text-text-muted">No categorized expenses recorded yet.</p>
                    ) : (
                      stats.topCategories.map((cat, idx) => (
                        <div key={cat.name} className="flex flex-col gap-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-text-primary">
                              #{idx + 1} {cat.name}
                            </span>
                            <span className="font-mono tabular-nums text-text-secondary">
                              {currency}{cat.total.toLocaleString()} · {cat.pct}%
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-bg-card">
                            <div
                              className="h-full rounded-full transition-all duration-500"
                              style={{
                                width: `${Math.max(6, cat.pct)}%`,
                                backgroundColor: palette[idx % palette.length] || accentA,
                              }}
                            />
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <p className="text-[13px] italic leading-relaxed text-text-secondary">
                    “{customContent?.categoryQuote ||
                      "Money follows priorities — and your top three categories tell the story clearly."}”
                  </p>
                </div>
              )}

              {/* SLIDE: PEAK MOMENT & RECURRING */}
              {currentSlideId === "peaks" && (
                <div className="flex h-full flex-col justify-between py-2">
                  <div>
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-text-muted">
                      03 · Peaks &amp; Rhythm
                    </span>
                    <h2 className="mt-2 font-serif text-3xl font-semibold leading-tight text-text-primary">
                      Your biggest moment &amp; steady habits.
                    </h2>
                  </div>

                  <div className="flex flex-col gap-3">
                    <div className="rounded-2xl border border-border-subtle bg-bg-secondary/50 p-4">
                      <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-text-muted">
                        <TrendingUp size={12} style={{ color: accentA }} />
                        Largest Single Expense
                      </div>
                      {stats.biggestExpense ? (
                        <>
                          <div className="mt-2 text-2xl font-bold tabular-nums text-text-primary">
                            {currency}{stats.biggestExpense.amount.toLocaleString()}
                          </div>
                          <div className="mt-1 text-xs font-medium text-text-secondary">
                            {stats.biggestExpense.title}
                            {stats.biggestExpense.date ? ` · ${stats.biggestExpense.date}` : ""}
                          </div>
                        </>
                      ) : (
                        <div className="mt-2 text-xs text-text-muted">No single expense logged yet.</div>
                      )}
                    </div>

                    <div className="rounded-2xl border border-border-subtle bg-bg-secondary/50 p-4">
                      <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-text-muted">
                        <Repeat size={12} style={{ color: accentB }} />
                        Recurring Run-Rate
                      </div>
                      <div className="mt-2 text-2xl font-bold tabular-nums text-text-primary">
                        {currency}{stats.annualSubCost.toLocaleString()}
                        <span className="text-xs font-normal text-text-muted"> / yr</span>
                      </div>
                      <div className="mt-1 text-xs text-text-secondary">
                        Across {stats.activeSubCount} active subscription{stats.activeSubCount === 1 ? "" : "s"}
                        {stats.investmentsCount > 0 && ` · ${stats.investmentsCount} portfolio holdings`}
                      </div>
                    </div>
                  </div>

                  <p className="text-[13px] italic leading-relaxed text-text-secondary">
                    “{customContent?.peakQuote ||
                      "Big moments make the year memorable; small recurring ones shape the baseline."}”
                  </p>
                </div>
              )}

              {/* SLIDE: MOVIES, SHOWS & ANIME */}
              {currentSlideId === "screen" && (
                <div className="flex h-full flex-col justify-between py-2">
                  <div>
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-text-muted">
                      04 · On Screen
                    </span>
                    <h2 className="mt-2 font-serif text-3xl font-semibold leading-tight text-text-primary">
                      {stats.media.movies + stats.media.shows + stats.media.anime} titles finished.
                    </h2>
                    <p className="mt-1.5 text-xs text-text-secondary">
                      {stats.media.movies} movies · {stats.media.shows} shows · {stats.media.anime} anime
                      {stats.media.totalEpisodesWatched > 0 && ` · ${stats.media.totalEpisodesWatched.toLocaleString()} eps`}
                    </p>
                  </div>

                  <div className="flex flex-col gap-2.5">
                    {stats.media.topScreen.length === 0 ? (
                      <div className="rounded-2xl border border-border-subtle bg-bg-secondary/45 p-5 text-center text-xs text-text-muted">
                        <Film size={20} className="mx-auto mb-2 opacity-60" />
                        No movies, shows, or anime logged yet.
                      </div>
                    ) : (
                      stats.media.topScreen.map((item) => (
                        <div
                          key={`${item.type}-${item.title}`}
                          className="flex items-center gap-3 rounded-2xl border border-border-subtle bg-bg-secondary/50 p-2.5"
                        >
                          {isSafeImageUrl(item.coverImage) ? (
                            <img
                              src={item.coverImage!}
                              alt={item.title}
                              className="h-14 w-10 shrink-0 rounded-lg object-cover border border-border-subtle"
                            />
                          ) : (
                            <div className="flex h-14 w-10 shrink-0 items-center justify-center rounded-lg border border-border-subtle bg-bg-card text-text-muted">
                              <Film size={15} />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-semibold text-text-primary">{item.title}</div>
                            <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] uppercase text-text-muted">
                              <span>{item.type}</span>
                              {item.year && <span>· {item.year}</span>}
                            </div>
                          </div>
                          {item.rating !== null && (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border-subtle bg-bg-card px-2 py-0.5 font-mono text-[10px] font-semibold text-text-primary">
                              <Star size={10} style={{ color: accentB }} />
                              {item.rating}
                            </span>
                          )}
                        </div>
                      ))
                    )}
                  </div>

                  <p className="text-[13px] italic leading-relaxed text-text-secondary">
                    “{customContent?.screenQuote ||
                      customContent?.mediaQuote ||
                      "Every evening had a soundtrack, a finale, or a late-night rewatch."}”
                  </p>
                </div>
              )}

              {/* SLIDE: BOOKS & READING */}
              {currentSlideId === "books" && (
                <div className="flex h-full flex-col justify-between py-2">
                  <div>
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-text-muted">
                      05 · Pages &amp; Books
                    </span>
                    <h2 className="mt-2 font-serif text-3xl font-semibold leading-tight text-text-primary">
                      {stats.media.books} book{stats.media.books === 1 ? "" : "s"} completed.
                    </h2>
                    <p className="mt-1.5 text-xs text-text-secondary">
                      {stats.media.booksInProgress > 0
                        ? `${stats.media.booksInProgress} currently reading`
                        : "Quiet chapters between busy days"}
                      {stats.media.totalBookProgress > 0 && ` · ${stats.media.totalBookProgress.toLocaleString()} logged progress`}
                    </p>
                  </div>

                  <div className="flex flex-col gap-2.5">
                    {stats.media.topBooks.length === 0 ? (
                      <div className="rounded-2xl border border-border-subtle bg-bg-secondary/45 p-5 text-center text-xs text-text-muted">
                        <BookOpen size={20} className="mx-auto mb-2 opacity-60" />
                        No books logged in your library yet.
                      </div>
                    ) : (
                      stats.media.topBooks.map((book) => (
                        <div
                          key={`book-${book.title}`}
                          className="flex items-center gap-3 rounded-2xl border border-border-subtle bg-bg-secondary/50 p-2.5"
                        >
                          {isSafeImageUrl(book.coverImage) ? (
                            <img
                              src={book.coverImage!}
                              alt={book.title}
                              className="h-14 w-10 shrink-0 rounded-lg object-cover border border-border-subtle"
                            />
                          ) : (
                            <div className="flex h-14 w-10 shrink-0 items-center justify-center rounded-lg border border-border-subtle bg-bg-card text-text-muted">
                              <BookOpen size={15} />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-semibold text-text-primary">{book.title}</div>
                            <div className="mt-0.5 font-mono text-[10px] uppercase text-text-muted">
                              Book{book.year ? ` · ${book.year}` : ""}
                            </div>
                          </div>
                          {book.rating !== null && (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border-subtle bg-bg-card px-2 py-0.5 font-mono text-[10px] font-semibold text-text-primary">
                              <Star size={10} style={{ color: accentB }} />
                              {book.rating}
                            </span>
                          )}
                        </div>
                      ))
                    )}
                  </div>

                  <p className="text-[13px] italic leading-relaxed text-text-secondary">
                    “{customContent?.bookQuote ||
                      "A good book is the quietest investment you can make."}”
                  </p>
                </div>
              )}

              {/* SLIDE: SUMMARY / PERSONA */}
              {currentSlideId === "summary" && (
                <div className="flex h-full flex-col justify-between py-2">
                  <div>
                    <div className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-bg-secondary/80 px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-widest text-text-secondary">
                      <Award size={11} style={{ color: accentB }} />
                      2026 Persona
                    </div>
                    <h2 className="mt-3 font-serif text-3xl font-semibold leading-tight text-text-primary">
                      {customContent?.personaTitle || stats.persona.title}
                    </h2>
                    <p className="mt-2 text-[13px] leading-relaxed text-text-secondary">
                      {customContent?.personaQuote || stats.persona.quote}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-border-subtle bg-bg-secondary/50 p-4">
                    <div>
                      <span className="font-mono text-[9.5px] uppercase tracking-wider text-text-muted">Total Spent</span>
                      <div className="mt-0.5 text-lg font-bold tabular-nums text-text-primary">
                        {currency}{stats.totalSpent.toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <span className="font-mono text-[9.5px] uppercase tracking-wider text-text-muted">Top Category</span>
                      <div className="mt-0.5 truncate text-lg font-bold text-text-primary">
                        {stats.topCategories[0]?.name || "—"}
                      </div>
                    </div>
                    {stats.media.topScreen.length > 0 ? (
                      <div>
                        <span className="font-mono text-[9.5px] uppercase tracking-wider text-text-muted">Movies &amp; Shows</span>
                        <div className="mt-0.5 text-lg font-bold tabular-nums text-text-primary">
                          {stats.media.movies + stats.media.shows + stats.media.anime} finished
                        </div>
                      </div>
                    ) : (
                      <div>
                        <span className="font-mono text-[9.5px] uppercase tracking-wider text-text-muted">Annual Subs</span>
                        <div className="mt-0.5 text-lg font-bold tabular-nums text-text-primary">
                          {currency}{stats.annualSubCost.toLocaleString()}
                        </div>
                      </div>
                    )}
                    {stats.media.topBooks.length > 0 ? (
                      <div>
                        <span className="font-mono text-[9.5px] uppercase tracking-wider text-text-muted">Books Read</span>
                        <div className="mt-0.5 text-lg font-bold tabular-nums text-text-primary">
                          {stats.media.books} finished
                        </div>
                      </div>
                    ) : (
                      <div>
                        <span className="font-mono text-[9.5px] uppercase tracking-wider text-text-muted">Peak Month</span>
                        <div className="mt-0.5 text-lg font-bold tabular-nums text-text-primary">
                          {stats.peakMonth && stats.peakMonth.total > 0 ? stats.peakMonth.month : "—"}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      disabled={storyStatus === "saving"}
                      onClick={async () => {
                        try {
                          setStoryStatus("saving");
                          await exportWrappedStoryPng({
                            firstName,
                            currency,
                            stats,
                            accentA,
                            accentB,
                            customContent,
                          });
                          setStoryStatus("done");
                          setTimeout(() => setStoryStatus("idle"), 2200);
                        } catch {
                          setStoryStatus("idle");
                        }
                      }}
                      className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-text-primary bg-text-primary px-4 py-2.5 text-xs font-semibold text-bg-primary transition-opacity hover:opacity-90 disabled:opacity-60"
                    >
                      {storyStatus === "done" ? <Check size={14} /> : <Share2 size={14} />}
                      {storyStatus === "saving"
                        ? "Creating Story…"
                        : storyStatus === "done"
                          ? "Story Saved!"
                          : "Save / Share Instagram Story"}
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleReplay}
                        className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-border-subtle bg-bg-secondary px-4 py-2 text-xs font-semibold text-text-primary transition-colors hover:border-border-hover"
                      >
                        <RotateCcw size={13} />
                        Replay
                      </button>
                      <button
                        type="button"
                        onClick={onClose}
                        className="flex-1 cursor-pointer rounded-full border border-border-subtle bg-bg-card px-4 py-2 text-xs font-semibold text-text-primary transition-colors hover:border-border-hover"
                      >
                        Into 2027 →
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Bottom navigation bar */}
        <div className="relative z-20 flex items-center justify-between border-t border-border-subtle/70 px-5 py-3">
          <button
            type="button"
            onClick={handlePrev}
            disabled={slideIdx === 0}
            className="flex cursor-pointer items-center gap-1 rounded-full border border-border-subtle bg-bg-secondary/70 px-3 py-1.5 text-xs font-medium text-text-primary transition-opacity disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ChevronLeft size={14} />
            Prev
          </button>

          <span className="font-mono text-[10px] tabular-nums text-text-muted">
            {slideIdx + 1} / {slideCount}
          </span>

          <button
            type="button"
            onClick={handleNext}
            className="flex cursor-pointer items-center gap-1 rounded-full border border-text-primary bg-text-primary px-3.5 py-1.5 text-xs font-semibold text-bg-primary transition-opacity hover:opacity-90"
          >
            {slideIdx === slideCount - 1 ? "Done" : "Next"}
            {slideIdx < slideCount - 1 && <ChevronRight size={14} />}
          </button>
        </div>
      </motion.div>
    </div>
  );
};
