import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";

export interface ConfirmState {
  isOpen: boolean;
  title: string;
  message: string;
  onConfirm: () => void;
  confirmText?: string;
  cancelText?: string;
  isDestructive?: boolean;
  variant?: "confirm" | "alert";
  tone?: "danger" | "success" | "info";
}

interface ConfirmModalProps {
  confirmDlg: ConfirmState;
  setConfirmDlg: React.Dispatch<React.SetStateAction<ConfirmState>>;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({ confirmDlg, setConfirmDlg }) => {
  useEffect(() => {
    if (!confirmDlg.isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setConfirmDlg((prev) => ({ ...prev, isOpen: false }));
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [confirmDlg.isOpen, setConfirmDlg]);

  if (typeof window === "undefined") return null;

  const isAlert = confirmDlg.variant === "alert";
  const tone = confirmDlg.tone || (confirmDlg.isDestructive !== false ? "danger" : "info");

  const iconBg = tone === "danger" ? "rgba(179,102,107,0.12)" : tone === "success" ? "rgba(34,197,94,0.12)" : "rgba(59,130,246,0.12)";
  const strokeColor = tone === "danger" ? "#b3666b" : tone === "success" ? "#16a34a" : "#2563eb";
  const confirmBtnBg = tone === "danger" ? "#b3666b" : tone === "success" ? "#16a34a" : "var(--text-primary)";

  return createPortal(
    <AnimatePresence>
      {confirmDlg.isOpen && (
        <motion.div
          key="confirm-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
          className="fixed inset-0 z-[99999] flex items-end md:items-center justify-center bg-black/45 backdrop-blur-sm"
          onClick={() => setConfirmDlg((prev) => ({ ...prev, isOpen: false }))}
        >
          <motion.div
            key="confirm-card"
            role={confirmDlg.isDestructive ? "alertdialog" : "dialog"}
            aria-modal="true"
            aria-labelledby="confirm-modal-title"
            aria-describedby="confirm-modal-description"
            initial={{ opacity: 0, scale: 0.96, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 12 }}
            transition={{ type: "spring", bounce: 0, duration: 0.25 }}
            className="m-0 md:m-4 flex w-full md:max-w-[400px] flex-col gap-4 rounded-t-2xl md:rounded-card border border-border-subtle bg-bg-card px-5 pt-3 pb-[calc(20px+env(safe-area-inset-bottom))] md:p-7 shadow-subtle"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto h-1 w-10 rounded-full bg-border-hover/70 md:hidden" />
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xs" style={{ backgroundColor: iconBg }}>
                {tone === "danger" && (
                  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={strokeColor} strokeWidth="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                )}
                {tone === "success" && (
                  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={strokeColor} strokeWidth="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                )}
                {tone === "info" && (
                  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={strokeColor} strokeWidth="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
                )}
              </div>
              <div>
                <p id="confirm-modal-title" className="mb-1.5 text-[15px] font-bold text-text-primary">{confirmDlg.title}</p>
                <p id="confirm-modal-description" className="text-[13px] leading-normal text-text-secondary">{confirmDlg.message}</p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              {!isAlert && (
                <button
                  type="button"
                  className="rounded-xs border border-border-subtle bg-transparent px-4 py-2 text-xs font-mono uppercase tracking-wider font-medium text-text-primary transition-transform duration-100 ease-out hover:bg-bg-primary active:scale-[0.97] cursor-pointer"
                  onClick={() => setConfirmDlg((prev) => ({ ...prev, isOpen: false }))}
                >
                  {confirmDlg.cancelText || "Cancel"}
                </button>
              )}
              <button
                type="button"
                className="rounded-xs px-4 py-2 text-xs font-mono uppercase tracking-wider font-semibold transition-transform duration-100 ease-out active:scale-[0.97] cursor-pointer hover:opacity-90 shadow-2xs"
                style={{
                  backgroundColor: confirmBtnBg,
                  color: tone === "danger" || tone === "success" ? "#ffffff" : "var(--bg-card)",
                }}
                onClick={confirmDlg.onConfirm}
              >
                {confirmDlg.confirmText || (isAlert ? "OK" : "Confirm")}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
