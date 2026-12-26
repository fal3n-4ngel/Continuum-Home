import React from "react";
import { useModalA11y } from "@/hooks/useModalA11y";

export interface SyncPreviewItem {
  title: string;
  type: string;
  changes: string[];
}

export interface SyncPreviewState {
  isOpen: boolean;
  title: string;
  newItems: SyncPreviewItem[];
  updatedItems: SyncPreviewItem[];
  onConfirm: () => void;
  isApplying?: boolean;
}

interface SyncPreviewModalProps {
  preview: SyncPreviewState;
  onClose: () => void;
}

const TYPE_LABEL: Record<string, string> = {
  movie: "🎬",
  show: "📺",
  anime: "🌸",
  book: "📚",
  manga: "📖",
};

export const SyncPreviewModal: React.FC<SyncPreviewModalProps> = ({ preview, onClose }) => {
  const modalRef = useModalA11y(preview.isOpen, onClose);
  if (!preview.isOpen) return null;

  const total = preview.newItems.length + preview.updatedItems.length;

  return (
    <div role="presentation" className="fixed inset-0 z-[9999] flex items-end md:items-center justify-center bg-black/45 backdrop-blur-sm apple-backdrop-fade" onClick={onClose}>
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="sync-preview-modal-title"
        tabIndex={-1}
        className="md:m-4 flex max-h-[85vh] w-full md:max-w-[480px] flex-col gap-4 rounded-t-2xl md:rounded-2xl border border-border-subtle bg-bg-card px-5 pt-3 pb-[calc(20px+env(safe-area-inset-bottom))] md:p-6 shadow-subtle apple-modal-spring overflow-y-auto focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto h-1 w-10 rounded-full bg-border-hover/70 md:hidden shrink-0" />

        <div>
          <p id="sync-preview-modal-title" className="text-[15px] font-bold">{preview.title}</p>
          <p className="mt-1 text-xs text-text-muted">
            {preview.newItems.length} new · {preview.updatedItems.length} update{preview.updatedItems.length === 1 ? "" : "s"} · {total} total
          </p>
        </div>

        <div className="flex flex-col gap-3 overflow-y-auto pr-1">
          {preview.newItems.length > 0 && (
            <div>
              <span className="mb-1.5 block text-[10px] font-semibold tracking-[0.5px] text-[#16a34a] uppercase">New ({preview.newItems.length})</span>
              <div className="flex flex-col gap-1">
                {preview.newItems.map((item, i) => (
                  <div key={i} className="flex items-center gap-2 rounded-xs border border-transparent dark:border-emerald-800/40 bg-[#f0fdf4] dark:bg-emerald-950/30 px-2.5 py-1.5 text-[12px]">
                    <span>{TYPE_LABEL[item.type] || "•"}</span>
                    <span className="min-w-0 flex-1 truncate font-medium text-text-primary" title={item.title}>{item.title}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {preview.updatedItems.length > 0 && (
            <div>
              <span className="mb-1.5 block text-[10px] font-semibold tracking-[0.5px] text-[#b45309] dark:text-amber-400 uppercase">Updated ({preview.updatedItems.length})</span>
              <div className="flex flex-col gap-1">
                {preview.updatedItems.map((item, i) => (
                  <div key={i} className="rounded-xs border border-transparent dark:border-amber-800/40 bg-[#fffbeb] dark:bg-amber-950/30 px-2.5 py-1.5">
                    <div className="flex items-center gap-2 text-[12px]">
                      <span>{TYPE_LABEL[item.type] || "•"}</span>
                      <span className="min-w-0 flex-1 truncate font-medium text-text-primary" title={item.title}>{item.title}</span>
                    </div>
                    <ul className="mt-0.5 ml-6 list-disc text-[10.5px] text-text-secondary">
                      {item.changes.map((c, ci) => (
                        <li key={ci}>{c}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          )}

          {total === 0 && (
            <p className="p-4 text-center text-[13px] text-text-muted">Nothing to sync.</p>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-border-subtle pt-3.5">
          <button
            className="cursor-pointer rounded-xs border border-border-subtle bg-transparent px-4 py-2 text-xs font-mono uppercase tracking-wider font-medium text-text-primary transition-all duration-200 hover:bg-bg-secondary"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            className="cursor-pointer rounded-xs border border-text-primary bg-text-primary px-4 py-2 text-xs font-mono uppercase tracking-wider font-semibold text-bg-primary transition-all duration-200 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 shadow-xs"
            onClick={preview.onConfirm}
            disabled={preview.isApplying || total === 0}
          >
            {preview.isApplying ? "Applying..." : `Apply ${total} change${total === 1 ? "" : "s"}`}
          </button>
        </div>
      </div>
    </div>
  );
};
