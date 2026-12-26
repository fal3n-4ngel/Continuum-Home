"use client";

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { X, Plus, ArrowRight, Loader2 } from "lucide-react";
import { toLocalDateStr } from "@/lib/utils";
import { ThemedSelect } from "@/components/ui/ThemedSelect";
import { ThemedDatePicker } from "@/components/ui/ThemedDatePicker";
import { useModalA11y } from "@/hooks/useModalA11y";

interface QuickAddModalProps {
  isOpen: boolean;
  onClose: () => void;
  currency: string;
  categories: string[];
  getHeaders: () => Record<string, string>;
  onCreated: () => void;
  onNavigateTab: (tab: string) => void;
  showInvestmentsTab: boolean;
}

export const QuickAddModal: React.FC<QuickAddModalProps> = ({
  isOpen,
  onClose,
  currency,
  categories,
  getHeaders,
  onCreated,
  onNavigateTab,
  showInvestmentsTab,
}) => {
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [customCategory, setCustomCategory] = useState("");
  const [isCustomCategory, setIsCustomCategory] = useState(false);
  const [entryType, setEntryType] = useState<"expense" | "income">("expense");
  const [date, setDate] = useState(() => toLocalDateStr(new Date()));
  const [tags, setTags] = useState("");
  const [notes, setNotes] = useState("");
  const [showMore, setShowMore] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const modalRef = useModalA11y(isOpen, onClose);

  if (typeof window === "undefined") return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(amount);
    if (!title.trim() || isNaN(parsed) || parsed <= 0) return;
    setIsSaving(true);
    try {
      const resolvedCategory = isCustomCategory ? customCategory.trim() : category;
      const parsedTags = tags
        .split(",")
        .map((t) => t.trim().replace(/^#/, ""))
        .filter(Boolean);
      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          title: title.trim(),
          amount: parsed,
          category: resolvedCategory || null,
          date: date || toLocalDateStr(new Date()),
          tags: parsedTags,
          notes: notes.trim() || null,
          type: entryType,
        }),
      });
      if (res.ok) {
        setTitle("");
        setAmount("");
        setCategory("");
        setCustomCategory("");
        setIsCustomCategory(false);
        setDate(toLocalDateStr(new Date()));
        setTags("");
        setNotes("");
        setShowMore(false);
        setEntryType("expense");
        onCreated();
        onClose();
      }
    } finally {
      setIsSaving(false);
    }
  };

  const navTargets = [
    { id: "expenses", label: "Expenses & Subs" },
    { id: "financial", label: "Financial Health" },
    ...(showInvestmentsTab ? [{ id: "investments", label: "Investments" }] : []),
    { id: "friends", label: "Friends" },
    { id: "media", label: "Library" },
    { id: "reports", label: "Reports" },
    { id: "settings", label: "Settings" },
  ];

  const isJumpQuery = title.trim().startsWith(">");
  const jumpQuery = isJumpQuery ? title.trim().slice(1).trim().toLowerCase() : "";
  const filteredTargets = jumpQuery
    ? navTargets.filter((t) => t.label.toLowerCase().includes(jumpQuery) || t.id.toLowerCase().includes(jumpQuery))
    : navTargets;

  const handleFormOrJumpSubmit = async (e: React.FormEvent) => {
    if (isJumpQuery && filteredTargets.length > 0) {
      e.preventDefault();
      onNavigateTab(filteredTargets[0].id);
      setTitle("");
      onClose();
      return;
    }
    await handleSubmit(e);
  };

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="quick-add-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: "easeOut" }}
          className="fixed inset-0 z-[99999] flex items-end md:items-start justify-center bg-black/45 md:px-3 md:pt-[12vh] backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            ref={modalRef}
            key="quick-add-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="quick-add-modal-title"
            tabIndex={-1}
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ type: "spring", stiffness: 380, damping: 34 }}
            className="flex max-h-[88vh] w-full md:max-w-[480px] flex-col gap-4 overflow-y-auto rounded-t-2xl md:rounded-card border border-border-subtle bg-bg-card px-4 pt-3 pb-[calc(18px+env(safe-area-inset-bottom))] md:p-5 shadow-subtle focus:outline-none"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto h-1 w-10 rounded-full bg-border-hover/70 md:hidden" />

            <div className="flex items-center justify-between border-b border-border-subtle pb-3">
              <div className="flex items-center gap-2">
                <Plus size={15} className="text-accent-terracotta" aria-hidden="true" />
                <span id="quick-add-modal-title" className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-text-primary">
                  Quick Log &amp; Jump
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-text-muted hover:bg-bg-primary hover:text-text-primary active:scale-[0.95] transition-transform duration-100"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleFormOrJumpSubmit} className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-bg-secondary p-1">
                {(["expense", "income"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setEntryType(t)}
                    className={`cursor-pointer rounded-md py-1.5 md:py-1 text-xs font-semibold capitalize transition-all ${
                      entryType === t
                        ? "bg-bg-card text-text-primary shadow-xs"
                        : "text-text-secondary hover:text-text-primary"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-[1fr_118px] gap-2">
                <input
                  type="text"
                  autoFocus
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Description or > jump"
                  required={!isJumpQuery}
                  className="rounded-lg border border-border-subtle bg-bg-primary px-3 py-2.5 md:py-2 text-base md:text-[13px] text-text-primary outline-none focus:border-border-hover"
                />
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder={`${currency}0`}
                  required={!isJumpQuery}
                  className="rounded-lg border border-border-subtle bg-bg-primary px-3 py-2.5 md:py-2 text-base md:text-[13px] tabular-nums text-text-primary outline-none focus:border-border-hover"
                />
              </div>

              {categories.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {categories.slice(0, 5).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setIsCustomCategory(false);
                        setCategory((prev) => (prev === cat ? "" : cat));
                      }}
                      className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        !isCustomCategory && category === cat
                          ? "border-text-primary bg-text-primary text-bg-primary"
                          : "border-border-subtle bg-bg-primary text-text-secondary hover:border-border-hover"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setIsCustomCategory((prev) => !prev);
                      setCategory("");
                    }}
                    className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      isCustomCategory
                        ? "border-text-primary bg-text-primary text-bg-primary"
                        : "border-dashed border-border-subtle bg-bg-primary text-text-secondary hover:border-border-hover"
                    }`}
                  >
                    + Custom
                  </button>
                </div>
              )}

              {isCustomCategory && (
                <input
                  type="text"
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value)}
                  placeholder="New category name..."
                  autoFocus
                  className="rounded-xl border border-border-subtle bg-bg-primary px-3 py-2 text-base md:text-[13px] text-text-primary outline-none focus:border-border-hover"
                />
              )}

              <div className="flex items-center gap-2">
                <ThemedDatePicker
                  value={date}
                  onChange={setDate}
                  ariaLabel="Transaction date"
                  className="flex-1 h-[40px] md:h-[36px] text-[13px]"
                />
                <button
                  type="button"
                  onClick={() => setShowMore((prev) => !prev)}
                  className="shrink-0 cursor-pointer rounded-xl border border-border-subtle bg-bg-primary px-3 h-[40px] md:h-[36px] font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-text-muted hover:border-border-hover hover:text-text-primary transition-colors"
                >
                  {showMore ? "− Less" : "+ Tags & Notes"}
                </button>
              </div>

              {showMore && (
                <div className="flex flex-col gap-2">
                  <input
                    type="text"
                    value={tags}
                    onChange={(e) => setTags(e.target.value)}
                    placeholder="Tags (comma-separated, optional)"
                    className="rounded-xl border border-border-subtle bg-bg-primary px-3 py-2 text-base md:text-[13px] text-text-primary outline-none focus:border-border-hover"
                  />
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Notes (optional)"
                    className="rounded-xl border border-border-subtle bg-bg-primary px-3 py-2 text-base md:text-[13px] text-text-primary outline-none focus:border-border-hover"
                  />
                </div>
              )}

              <div className="flex gap-2">
                <ThemedSelect
                  value={isCustomCategory ? "__custom__" : category}
                  onChange={(val) => {
                    if (val === "__custom__") {
                      setIsCustomCategory(true);
                      setCategory("");
                    } else {
                      setIsCustomCategory(false);
                      setCategory(val);
                    }
                  }}
                  placeholder="Category (Optional)"
                  ariaLabel="Category"
                  className="flex-1 h-[42px] md:h-[38px] text-[13px]"
                  options={[
                    { value: "", label: "Category (Optional)" },
                    { value: "__custom__", label: "+ Custom category..." },
                    ...categories.map((cat) => ({ value: cat, label: cat })),
                  ]}
                />
                <button
                  type="submit"
                  disabled={isSaving}
                  className="flex min-h-[42px] md:min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl bg-text-primary px-5 md:px-4 py-2 text-xs font-semibold text-bg-primary transition-transform duration-100 ease-out hover:opacity-90 active:scale-[0.97] disabled:opacity-50"
                >
                  {isSaving ? <Loader2 size={14} className="animate-spin" /> : isJumpQuery ? "Go" : "Log"}
                </button>
              </div>
            </form>

            <div className="border-t border-border-subtle pt-3">
              <span className="mb-2 block font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-text-muted">
                Jump to Section
              </span>
              <div className="flex flex-wrap gap-1.5">
                {filteredTargets.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onNavigateTab(item.id);
                      onClose();
                    }}
                    className="flex cursor-pointer items-center gap-1 rounded-md border border-border-subtle bg-bg-secondary/60 px-2.5 py-1.5 md:py-1 text-[11px] font-medium text-text-secondary transition-all duration-100 hover:border-border-hover hover:text-text-primary active:scale-[0.97]"
                  >
                    <span>{item.label}</span>
                    <ArrowRight size={10} />
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
