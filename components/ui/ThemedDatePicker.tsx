"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, m } from "framer-motion";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from "lucide-react";
import { toLocalDateStr } from "@/lib/utils";

interface ThemedDatePickerProps {
  value: string; // YYYY-MM-DD
  onChange: (dateStr: string) => void;
  className?: string;
  ariaLabel?: string;
  disabled?: boolean;
}

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function parseYmd(ymd: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd || "");
  if (!m) return new Date();
  return new Date(Number.parseInt(m[1], 10), Number.parseInt(m[2], 10) - 1, Number.parseInt(m[3], 10));
}

export const ThemedDatePicker: React.FC<ThemedDatePickerProps> = ({
  value,
  onChange,
  className = "",
  ariaLabel = "Choose date",
  disabled = false,
}) => {
  const todayStr = useMemo(() => toLocalDateStr(new Date()), []);
  const activeValue = value || todayStr;

  const [open, setOpen] = useState(false);
  const [viewDate, setViewDate] = useState(() => parseYmd(activeValue));
  const [coords, setCoords] = useState<{ top: number; left: number; openUp: boolean }>({
    top: 0,
    left: 0,
    openUp: false,
  });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setViewDate(parseYmd(activeValue));
    }
  }, [open, activeValue]);

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popoverHeight = 310;
    const popoverWidth = 280;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < popoverHeight && rect.top > spaceBelow;
    const maxLeft = Math.max(8, window.innerWidth - popoverWidth - 8);
    setCoords({
      top: openUp ? rect.top - 6 : rect.bottom + 6,
      left: Math.min(Math.max(8, rect.left), maxLeft),
      openUp,
    });
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const handleScrollOrResize = () => updatePosition();

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("touchstart", handleOutside, { passive: true });
    window.addEventListener("keydown", handleKey);
    window.addEventListener("resize", handleScrollOrResize);
    window.addEventListener("scroll", handleScrollOrResize, true);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("touchstart", handleOutside);
      window.removeEventListener("keydown", handleKey);
      window.removeEventListener("resize", handleScrollOrResize);
      window.removeEventListener("scroll", handleScrollOrResize, true);
    };
  }, [open]);

  const displayLabel = useMemo(() => {
    if (activeValue === todayStr) {
      const d = parseYmd(activeValue);
      return `Today · ${d.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`;
    }
    const d = parseYmd(activeValue);
    return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  }, [activeValue, todayStr]);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();

  const calendarCells = useMemo(() => {
    const firstDayOfWeek = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (number | null)[] = [];
    for (let i = 0; i < firstDayOfWeek; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    return cells;
  }, [year, month]);

  const formatCellYmd = (day: number) =>
    `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => {
          if (disabled) return;
          if (!open) updatePosition();
          setOpen((prev) => !prev);
        }}
        className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-border-subtle bg-bg-primary px-3 py-2 text-left text-text-primary transition-colors hover:border-border-hover focus:border-border-hover focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
      >
        <span className="flex items-center gap-2 min-w-0">
          <CalendarIcon size={14} className="shrink-0 text-text-secondary" />
          <span className="truncate tabular-nums">{displayLabel}</span>
        </span>
      </button>

      {typeof window !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && (
              <m.div
                ref={menuRef}
                role="dialog"
                aria-label="Calendar"
                initial={{ opacity: 0, y: coords.openUp ? 4 : -4, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: coords.openUp ? 4 : -4, scale: 0.98 }}
                transition={{ duration: 0.14, ease: "easeOut" }}
                style={{
                  position: "fixed",
                  top: coords.top,
                  left: coords.left,
                  width: 280,
                  transform: coords.openUp ? "translateY(-100%)" : undefined,
                }}
                className="z-[100000] rounded-2xl border border-border-subtle bg-bg-card p-3 shadow-[0_12px_32px_rgba(0,0,0,0.22)] backdrop-blur-md"
              >
                <div className="mb-2.5 flex items-center justify-between">
                  <button
                    type="button"
                    aria-label="Previous month"
                    onClick={() => setViewDate(new Date(year, month - 1, 1))}
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-text-secondary hover:bg-bg-secondary hover:text-text-primary transition-colors"
                  >
                    <ChevronLeft size={15} />
                  </button>
                  <span className="text-xs font-semibold text-text-primary">
                    {MONTHS[month]} {year}
                  </span>
                  <button
                    type="button"
                    aria-label="Next month"
                    onClick={() => setViewDate(new Date(year, month + 1, 1))}
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-text-secondary hover:bg-bg-secondary hover:text-text-primary transition-colors"
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>

                <div className="mb-1 grid grid-cols-7 text-center">
                  {WEEKDAYS.map((wd) => (
                    <span key={wd} className="font-mono text-[10px] font-semibold text-text-muted py-1">
                      {wd}
                    </span>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-0.5">
                  {calendarCells.map((day, i) => {
                    if (day === null) return <span key={`empty-${i}`} className="h-8" />;
                    const cellYmd = formatCellYmd(day);
                    const isSelected = cellYmd === activeValue;
                    const isToday = cellYmd === todayStr;

                    return (
                      <button
                        key={cellYmd}
                        type="button"
                        onClick={() => {
                          onChange(cellYmd);
                          setOpen(false);
                        }}
                        className={`flex h-8 w-full cursor-pointer items-center justify-center rounded-lg text-xs tabular-nums transition-colors ${
                          isSelected
                            ? "bg-text-primary font-semibold text-bg-primary shadow-2xs"
                            : isToday
                            ? "border border-accent-terracotta/70 font-semibold text-text-primary hover:bg-bg-secondary"
                            : "text-text-primary hover:bg-bg-secondary/80"
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-2.5 flex items-center justify-between border-t border-border-subtle pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      onChange(todayStr);
                      setOpen(false);
                    }}
                    className="cursor-pointer rounded-lg px-2 py-1 font-mono text-[10.5px] font-semibold text-text-secondary hover:bg-bg-secondary hover:text-text-primary transition-colors"
                  >
                    Today
                  </button>
                  <span className="font-mono text-[10px] tabular-nums text-text-muted">
                    {activeValue}
                  </span>
                </div>
              </m.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
};
