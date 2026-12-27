import React, { useState, useEffect } from "react";
import { FirebaseUser } from "@/types";
import { AUTHOR, isSafeImageUrl, SITE_NAME } from "@/lib/utils";
import { LogoMark } from "@/components/Logo";
import { Sun, Moon, Plus, BarChart3, Settings, Coffee, LogOut, Crown, ChevronRight, User as UserIcon, Users } from "lucide-react";
import { useTheme } from "@/lib/theme/use-theme";
import { clearClientAuthSession } from "@/lib/auth/session-cookie";
import { AnimatePresence, m } from "framer-motion";

interface MobileHeaderProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  user: FirebaseUser | null;
  showInvestmentsTab: boolean;
  isProUser: boolean;
  onClaimPro: () => void;
  triggerConfirm: (
    title: string,
    message: string,
    onConfirm: () => void,
    isDestructive?: boolean,
    confirmText?: string
  ) => void;
  firebaseAuth: any;
  setExpenses: (val: any[]) => void;
  setWatchlist: (val: any[]) => void;
  setExpensesLoaded: (val: boolean) => void;
  disconnectAnilist: () => void;
  disconnectTrakt: () => void;
  onOpenQuickAdd?: () => void;
  demoMode?: boolean;
  onExitDemo?: () => void;
}

export const MobileHeader: React.FC<MobileHeaderProps> = ({
  activeTab,
  setActiveTab,
  user,
  showInvestmentsTab,
  isProUser,
  onClaimPro,
  triggerConfirm,
  firebaseAuth,
  setExpenses,
  setWatchlist,
  setExpensesLoaded,
  disconnectAnilist,
  disconnectTrakt,
  onOpenQuickAdd,
  demoMode = false,
  onExitDemo,
}) => {
  const { theme, toggleTheme } = useTheme();
  const [showAccountSheet, setShowAccountSheet] = useState(false);

  useEffect(() => {
    if (!showAccountSheet) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowAccountSheet(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showAccountSheet]);

  const navigateAndClose = (tab: string) => {
    setActiveTab(tab);
    setShowAccountSheet(false);
  };

  return (
    <>
      <header className="sticky top-0 z-[100] hidden min-h-[54px] w-full max-w-full items-center justify-between gap-2 overflow-hidden border-b border-border-subtle/70 bg-bg-card/85 backdrop-blur-xl px-3.5 max-md:flex">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <LogoMark size={20} className="shrink-0 text-text-primary" />
          <span className="truncate text-[15px] font-medium tracking-tight text-text-primary">{SITE_NAME}</span>
        </div>

        <button
          type="button"
          onClick={() => setShowAccountSheet(true)}
          aria-label="Account and Preferences"
          className="flex h-11 w-11 -mr-1.5 shrink-0 cursor-pointer items-center justify-center rounded-full transition-transform active:scale-95"
        >
          {user && isSafeImageUrl(user.photoURL) ? (
            <img
              src={user.photoURL}
              alt="Account"
              className="h-8 w-8 rounded-full border border-border-subtle bg-text-primary object-cover"
              referrerPolicy="no-referrer" decoding="async" loading="lazy" />
          ) : (
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-border-subtle bg-bg-primary text-text-secondary">
              <UserIcon className="h-4 w-4" />
            </span>
          )}
        </button>
      </header>

      <AnimatePresence>
        {showAccountSheet && (
          <m.div
            key="account-sheet-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setShowAccountSheet(false)}
            className="fixed inset-0 z-[1100] hidden max-md:flex items-end bg-black/45 backdrop-blur-xs"
          >
            <m.div
              key="account-sheet-panel"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 36 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full rounded-t-2xl border-t border-border-subtle bg-bg-card px-4 pt-2.5 pb-[calc(20px+env(safe-area-inset-bottom))] shadow-[0_-12px_40px_rgba(0,0,0,0.18)]"
            >
              <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-border-hover/70" />

              {user && (
                <div className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-border-subtle bg-bg-primary/60 p-3">
                  <div className="flex min-w-0 items-center gap-3">
                    {isSafeImageUrl(user.photoURL) ? (
                      <img
                        src={user.photoURL}
                        alt=""
                        className="h-10 w-10 shrink-0 rounded-full border border-border-subtle object-cover"
                        referrerPolicy="no-referrer" decoding="async" loading="lazy" />
                    ) : (
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border-subtle bg-bg-secondary text-text-primary">
                        <UserIcon className="h-5 w-5" />
                      </span>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-sm font-semibold text-text-primary">
                          {user.displayName || "Account"}
                        </p>
                        {isProUser && (
                          <span className="inline-flex shrink-0 items-center rounded-sm border border-accent-yellow/35 bg-accent-yellow/10 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-accent-yellow">
                            PRO
                          </span>
                        )}
                      </div>
                      <p className="truncate text-xs text-text-muted">{user.email}</p>
                    </div>
                  </div>
                  {!isProUser && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowAccountSheet(false);
                        onClaimPro();
                      }}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-accent-yellow/40 bg-accent-yellow/10 px-2.5 py-1 text-[11px] font-semibold text-accent-yellow"
                    >
                      <Crown className="h-3 w-3" />
                      Pro
                    </button>
                  )}
                </div>
              )}

              <div className="flex flex-col divide-y divide-border-subtle/70 rounded-xl border border-border-subtle bg-bg-primary/40 overflow-hidden">
                <button
                  type="button"
                  onClick={() => navigateAndClose("friends")}
                  className="flex min-h-[48px] w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-left text-sm font-medium text-text-primary active:bg-bg-secondary"
                >
                  <span className="flex items-center gap-3">
                    <Users className="h-4 w-4 text-text-secondary" />
                    Friends
                  </span>
                  <ChevronRight className="h-4 w-4 text-text-muted" />
                </button>

                <button
                  type="button"
                  onClick={() => navigateAndClose("reports")}
                  className="flex min-h-[48px] w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-left text-sm font-medium text-text-primary active:bg-bg-secondary"
                >
                  <span className="flex items-center gap-3">
                    <BarChart3 className="h-4 w-4 text-text-secondary" />
                    Reports &amp; Exports
                  </span>
                  <ChevronRight className="h-4 w-4 text-text-muted" />
                </button>

                <button
                  type="button"
                  onClick={() => navigateAndClose("settings")}
                  className="flex min-h-[48px] w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-left text-sm font-medium text-text-primary active:bg-bg-secondary"
                >
                  <span className="flex items-center gap-3">
                    <Settings className="h-4 w-4 text-text-secondary" />
                    Settings &amp; Integrations
                  </span>
                  <ChevronRight className="h-4 w-4 text-text-muted" />
                </button>

                <button
                  type="button"
                  onClick={toggleTheme}
                  className="flex min-h-[48px] w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-left text-sm font-medium text-text-primary active:bg-bg-secondary"
                >
                  <span className="flex items-center gap-3">
                    {theme.type === "dark" ? (
                      <Sun className="h-4 w-4 text-amber-400" />
                    ) : (
                      <Moon className="h-4 w-4 text-text-secondary" />
                    )}
                    Appearance
                  </span>
                  <span className="font-mono text-xs text-text-muted capitalize">
                    {theme.type}
                  </span>
                </button>

                <a
                  href={AUTHOR.coffeeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[48px] w-full items-center justify-between px-3.5 py-2.5 text-sm font-medium text-text-primary no-underline active:bg-bg-secondary"
                >
                  <span className="flex items-center gap-3">
                    <Coffee className="h-4 w-4 text-text-secondary" />
                    Support this project
                  </span>
                  <ChevronRight className="h-4 w-4 text-text-muted" />
                </a>

                {user && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowAccountSheet(false);
                      if (demoMode && onExitDemo) {
                        onExitDemo();
                        return;
                      }
                      triggerConfirm("Sign Out", "Are you sure you want to sign out?", async () => {
                        clearClientAuthSession();
                        if (firebaseAuth) {
                          await firebaseAuth.signOut(firebaseAuth.auth);
                          setExpenses([]);
                          setWatchlist([]);
                          setExpensesLoaded(false);
                          disconnectAnilist();
                          disconnectTrakt();
                        }
                      }, false, "Sign Out");
                    }}
                    className="flex min-h-[48px] w-full cursor-pointer items-center gap-3 px-3.5 py-2.5 text-left text-sm font-medium text-rose-500 active:bg-rose-500/10"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign Out
                  </button>
                )}
              </div>
            </m.div>
          </m.div>
        )}
      </AnimatePresence>

      <nav
        aria-label="Mobile Navigation"
        className="fixed bottom-4 left-0 right-0 z-[1000] hidden max-md:flex items-center justify-center gap-3 px-3 pointer-events-none pb-[env(safe-area-inset-bottom)]"
      >
        <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-border-subtle bg-bg-card/90 py-1.5 px-1.5 shadow-[0_14px_40px_rgba(0,0,0,0.12),0_2px_10px_rgba(0,0,0,0.05)] backdrop-blur-2xl">
          <button
            type="button"
            onClick={() => setActiveTab("expenses")}
            aria-label="Ledger"
            className={
              activeTab === "expenses"
                ? "relative flex h-9 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold text-text-primary shrink-0 cursor-pointer select-none"
                : "relative flex h-9 w-9 items-center justify-center rounded-full text-text-secondary transition-colors duration-150 hover:text-text-primary hover:bg-black/5 active:scale-95 shrink-0 cursor-pointer select-none dark:hover:bg-white/5"
            }
          >
            {activeTab === "expenses" && (
              <m.div
                layoutId="mobileNavActivePill"
                className="absolute inset-0 rounded-full bg-text-primary shadow-xs"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
              />
            )}
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={activeTab === "expenses" ? "2.1" : "1.85"} strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${activeTab === "expenses" ? "relative -top-[0.5px] z-10 text-bg-primary" : ""}`}>
              <rect x="2" y="5" width="20" height="14" rx="3" />
              <line x1="2" y1="10" x2="22" y2="10" />
            </svg>
            {activeTab === "expenses" && <span className="relative z-10 text-xs font-semibold text-bg-primary whitespace-nowrap leading-none tracking-tight">Ledger</span>}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("financial")}
            aria-label="Health"
            className={
              activeTab === "financial"
                ? "relative flex h-9 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold text-text-primary shrink-0 cursor-pointer select-none"
                : "relative flex h-9 w-9 items-center justify-center rounded-full text-text-secondary transition-colors duration-150 hover:text-text-primary hover:bg-black/5 active:scale-95 shrink-0 cursor-pointer select-none dark:hover:bg-white/5"
            }
          >
            {activeTab === "financial" && (
              <m.div
                layoutId="mobileNavActivePill"
                className="absolute inset-0 rounded-full bg-text-primary shadow-xs"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
              />
            )}
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={activeTab === "financial" ? "2.1" : "1.85"} strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${activeTab === "financial" ? "relative -top-[0.5px] z-10 text-bg-primary" : ""}`}>
              <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
            </svg>
            {activeTab === "financial" && <span className="relative z-10 text-xs font-semibold text-bg-primary whitespace-nowrap leading-none tracking-tight">Health</span>}
          </button>

          {showInvestmentsTab && (
            <button
              type="button"
              onClick={() => setActiveTab("investments")}
              aria-label="Invest"
              className={
                activeTab === "investments"
                  ? "relative flex h-9 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold text-text-primary shrink-0 cursor-pointer select-none"
                  : "relative flex h-9 w-9 items-center justify-center rounded-full text-text-secondary transition-colors duration-150 hover:text-text-primary hover:bg-black/5 active:scale-95 shrink-0 cursor-pointer select-none dark:hover:bg-white/5"
              }
            >
              {activeTab === "investments" && (
                <m.div
                  layoutId="mobileNavActivePill"
                  className="absolute inset-0 rounded-full bg-text-primary shadow-xs"
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                />
              )}
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={activeTab === "investments" ? "2.1" : "1.85"} strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${activeTab === "investments" ? "relative -top-[0.5px] z-10 text-bg-primary" : ""}`}>
                <line x1="12" y1="2" x2="12" y2="22" />
                <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
              </svg>
              {activeTab === "investments" && <span className="relative z-10 text-xs font-semibold text-bg-primary whitespace-nowrap leading-none tracking-tight">Invest</span>}
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab("friends")}
            aria-label="Friends"
            className={
              activeTab === "friends"
                ? "relative flex h-9 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold text-text-primary shrink-0 cursor-pointer select-none"
                : "relative flex h-9 w-9 items-center justify-center rounded-full text-text-secondary transition-colors duration-150 hover:text-text-primary hover:bg-black/5 active:scale-95 shrink-0 cursor-pointer select-none dark:hover:bg-white/5"
            }
          >
            {activeTab === "friends" && (
              <m.div
                layoutId="mobileNavActivePill"
                className="absolute inset-0 rounded-full bg-text-primary shadow-xs"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
              />
            )}
            <Users size={18} strokeWidth={activeTab === "friends" ? 2.1 : 1.85} className={`shrink-0 ${activeTab === "friends" ? "relative -top-[0.5px] z-10 text-bg-primary" : ""}`} />
            {activeTab === "friends" && <span className="relative z-10 text-xs font-semibold text-bg-primary whitespace-nowrap leading-none tracking-tight">Friends</span>}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("media")}
            aria-label="Library"
            className={
              activeTab === "media"
                ? "relative flex h-9 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold text-text-primary shrink-0 cursor-pointer select-none"
                : "relative flex h-9 w-9 items-center justify-center rounded-full text-text-secondary transition-colors duration-150 hover:text-text-primary hover:bg-black/5 active:scale-95 shrink-0 cursor-pointer select-none dark:hover:bg-white/5"
            }
          >
            {activeTab === "media" && (
              <m.div
                layoutId="mobileNavActivePill"
                className="absolute inset-0 rounded-full bg-text-primary shadow-xs"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
              />
            )}
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={activeTab === "media" ? "2.1" : "1.85"} strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${activeTab === "media" ? "relative -top-[0.5px] z-10 text-bg-primary" : ""}`}>
              <polygon points="23 7 16 12 23 17 23 7" />
              <rect x="1" y="5" width="15" height="14" rx="3" />
            </svg>
            {activeTab === "media" && <span className="relative z-10 text-xs font-semibold text-bg-primary whitespace-nowrap leading-none tracking-tight">Library</span>}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("settings")}
            aria-label="Settings"
            className={
              activeTab === "settings"
                ? "relative flex h-9 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold text-text-primary shrink-0 cursor-pointer select-none"
                : "relative flex h-9 w-9 items-center justify-center rounded-full text-text-secondary transition-colors duration-150 hover:text-text-primary hover:bg-black/5 active:scale-95 shrink-0 cursor-pointer select-none dark:hover:bg-white/5"
            }
          >
            {activeTab === "settings" && (
              <m.div
                layoutId="mobileNavActivePill"
                className="absolute inset-0 rounded-full bg-text-primary shadow-xs"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
              />
            )}
            <Settings
              className={`h-[19px] w-[19px] shrink-0 ${activeTab === "settings" ? "relative -top-[0.5px] z-10 text-bg-primary stroke-[2.1]" : "stroke-[1.85]"}`}
            />
            {activeTab === "settings" && <span className="relative z-10 text-xs font-semibold text-bg-primary whitespace-nowrap leading-none tracking-tight">Settings</span>}
          </button>
        </div>

        {onOpenQuickAdd && (
          <m.button
            whileTap={{ scale: 0.92 }}
            type="button"
            onClick={onOpenQuickAdd}
            title="Quick Log"
            aria-label="Quick Log"
            className="pointer-events-auto flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border-subtle bg-text-primary text-bg-primary shadow-[0_10px_28px_rgba(0,0,0,0.22)] transition-opacity hover:opacity-95"
          >
            <Plus className="h-5 w-5 stroke-[2.3]" />
          </m.button>
        )}
      </nav>
    </>
  );
};
