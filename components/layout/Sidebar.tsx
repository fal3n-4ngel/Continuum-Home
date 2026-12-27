import React from "react";
import { FirebaseUser, AniListUser, TraktUser } from "@/types";
import { isSafeImageUrl } from "@/lib/utils";
import { AUTHOR, SITE_NAME } from "@/lib/utils";
import { LogoMark } from "@/components/Logo";
import { Sun, Moon, Calendar, Users } from "lucide-react";
import { useTheme } from "@/lib/theme/use-theme";
import { clearClientAuthSession } from "@/lib/auth/session-cookie";
import { CalendarSyncModal } from "@/components/modals/CalendarSyncModal";

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  user: FirebaseUser | null;
  anilistUser: AniListUser | null;
  traktUser: TraktUser | null;
  connectAnilist: () => void;
  disconnectAnilist: () => void;
  syncAnilist?: () => void;
  isSyncingAnilist?: boolean;
  connectTrakt: () => void;
  disconnectTrakt: () => void;
  syncTrakt?: () => void;
  isSyncingTrakt?: boolean;
  letterboxdUsername: string | null;
  connectLetterboxd: () => void;
  disconnectLetterboxd: () => void;
  syncLetterboxd?: () => void;
  isSyncingLetterboxd?: boolean;
  showInvestmentsTab: boolean;
  isProUser: boolean;
  onClaimPro: () => void;
  setShowOnboarding: (show: boolean) => void;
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
  onOpenQuickAdd?: () => void;
  onOpenWrapped?: () => void;
  demoMode?: boolean;
  onExitDemo?: () => void;
}

const navLinkClass = (active: boolean) =>
  `mb-1 flex w-full text-left cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13px] font-medium no-underline transition-all duration-150 active:scale-[0.98] ${
    active
      ? "border border-border-subtle bg-bg-card font-semibold text-text-primary shadow-2xs dark:bg-white/[0.08]"
      : "border border-transparent bg-transparent text-text-secondary hover:bg-bg-card/70 hover:text-text-primary dark:hover:bg-white/[0.05]"
  }`;

const sidebarActionBtnClass =
  "flex h-6 w-6 cursor-pointer items-center justify-center rounded border-none bg-transparent text-text-muted transition-all duration-200 hover:bg-bg-primary hover:text-text-primary";

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  user,
  anilistUser,
  traktUser,
  connectAnilist,
  disconnectAnilist,
  syncAnilist,
  isSyncingAnilist,
  connectTrakt,
  disconnectTrakt,
  syncTrakt,
  isSyncingTrakt,
  letterboxdUsername,
  connectLetterboxd,
  disconnectLetterboxd,
  syncLetterboxd,
  isSyncingLetterboxd,
  showInvestmentsTab,
  isProUser,
  onClaimPro,
  setShowOnboarding,
  triggerConfirm,
  firebaseAuth,
  setExpenses,
  setWatchlist,
  setExpensesLoaded,
  onOpenQuickAdd,
  onOpenWrapped,
  demoMode = false,
  onExitDemo,
}) => {
  const { theme, toggleTheme } = useTheme();
  const [showCalendarModal, setShowCalendarModal] = React.useState(false);
  const [shortcutLabel, setShortcutLabel] = React.useState("⌘K");
  const connectedCount = [anilistUser, traktUser, letterboxdUsername].filter(Boolean).length;
  const [showIntegrations, setShowIntegrations] = React.useState(connectedCount > 0);

  React.useEffect(() => {
    if (typeof navigator !== "undefined" && !/mac/i.test(navigator.platform)) {
      setShortcutLabel("Ctrl+K");
    }
  }, []);

  return (
    <aside className="fixed top-0 bottom-0 left-0 z-[100] flex w-[250px] flex-col justify-between border-r border-border-subtle bg-bg-sidebar px-4 py-6 max-md:hidden md:max-[1100px]:w-[210px]">
      <div className="mb-4 flex items-center gap-2.5 px-2">
        <LogoMark size={22} className="text-text-primary shrink-0" />
        <span className="text-xl font-medium tracking-tight text-text-primary">{SITE_NAME}</span>
      </div>

      {onOpenQuickAdd && (
        <button
          type="button"
          onClick={onOpenQuickAdd}
          className="mb-4 flex w-full cursor-pointer items-center justify-between rounded-sm border border-border-subtle bg-bg-primary px-3 py-1.5 text-xs text-text-secondary transition-all duration-100 hover:border-border-hover hover:text-text-primary active:scale-[0.98]"
        >
          <span>Quick Log</span>
          <kbd className="rounded border border-border-subtle bg-bg-card px-1.5 py-0.5 font-mono text-[10px] text-text-muted">{shortcutLabel}</kbd>
        </button>
      )}

      {onOpenWrapped && (
        <button
          type="button"
          onClick={onOpenWrapped}
          className="mb-4 -mt-2 flex w-full cursor-pointer items-center justify-between rounded-lg border border-border-subtle bg-bg-card px-3 py-2 text-xs font-semibold text-text-primary shadow-2xs transition-all duration-150 hover:border-border-hover hover:bg-bg-secondary active:scale-[0.98]"
        >
          <span className="flex items-center gap-2">
            <span className="inline-block h-2 w-2 rounded-full bg-accent-yellow" />
            2026 Wrapped
          </span>
          <span className="font-mono text-[9.5px] uppercase tracking-wider text-text-muted">View →</span>
        </button>
      )}

      <div className="flex flex-1 min-h-0 flex-col gap-1 overflow-y-auto no-scrollbar">
        <nav aria-label="Main Navigation" className="flex flex-col gap-1">
          <button
            type="button"
            onClick={() => setActiveTab("expenses")}
            aria-current={activeTab === "expenses" ? "page" : undefined}
            className={navLinkClass(activeTab === "expenses")}
          >
            <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>
            <span>Expenses &amp; Subs</span>
          </button>
        <button
          type="button"
          onClick={() => setActiveTab("financial")}
          aria-current={activeTab === "financial" ? "page" : undefined}
          className={navLinkClass(activeTab === "financial")}
        >
          <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>
          <span>Financial Health</span>
          {!isProUser && (
            <span className="ml-auto inline-flex shrink-0 items-center rounded-sm border border-border-subtle bg-bg-secondary px-1.5 py-[0.5px] font-mono text-[8.5px] font-semibold text-accent-yellow tracking-wider uppercase">
              PRO
            </span>
          )}
        </button>
        {showInvestmentsTab && (
          <button
            type="button"
            onClick={() => setActiveTab("investments")}
            aria-current={activeTab === "investments" ? "page" : undefined}
            className={navLinkClass(activeTab === "investments")}
          >
            <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
            <span>Investments</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setActiveTab("friends")}
          aria-current={activeTab === "friends" ? "page" : undefined}
          className={navLinkClass(activeTab === "friends")}
        >
          <Users size={15} aria-hidden="true" />
          <span>Friends</span>
        </button>

        <div className="my-2 border-t border-border-subtle" />

        <button
          type="button"
          onClick={() => setActiveTab("media")}
          aria-current={activeTab === "media" ? "page" : undefined}
          className={navLinkClass(activeTab === "media")}
        >
          <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>
          <span>Library</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("reports")}
          aria-current={activeTab === "reports" ? "page" : undefined}
          className={navLinkClass(activeTab === "reports")}
        >
          <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 3v18h18"/><rect x="7" y="10" width="3" height="7" rx="0.5"/><rect x="12" y="6" width="3" height="11" rx="0.5"/><rect x="17" y="13" width="3" height="4" rx="0.5"/></svg>
          <span>Reports</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("settings")}
          aria-current={activeTab === "settings" ? "page" : undefined}
          className={navLinkClass(activeTab === "settings")}
        >
          <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l-.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06-.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
          <span>Settings</span>
        </button>
        {user && user.email === (process.env.NEXT_PUBLIC_ADMIN_EMAIL || "adiad.dev@gmail.com") && (
          <button
            type="button"
            onClick={() => setActiveTab("admin")}
            aria-current={activeTab === "admin" ? "page" : undefined}
            className={navLinkClass(activeTab === "admin")}
          >
            <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
            <span>Admin Control</span>
          </button>
        )}
      </nav>

        <div className="mt-5 flex flex-col gap-1.5 border-t border-border-subtle pt-3.5">
          <button
            type="button"
            onClick={() => setShowIntegrations((prev) => !prev)}
            aria-expanded={showIntegrations}
            className="flex w-full cursor-pointer items-center justify-between px-2 pb-1 text-left font-mono text-[10px] font-semibold uppercase tracking-[0.8px] text-text-secondary hover:text-text-primary transition-colors"
          >
            <span>Integrations{connectedCount > 0 ? ` (${connectedCount})` : ""}</span>
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={`transition-transform duration-150 ${showIntegrations ? "rotate-180" : ""}`}
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>

          {showIntegrations && (
            <>

          {anilistUser ? (
            <div className="mb-1 flex cursor-default items-center justify-between gap-3 rounded-lg px-3.5 py-1.5 text-[13px] font-medium text-text-secondary transition-all duration-200 hover:bg-bg-primary hover:text-text-primary">
              <div className="flex min-w-0 items-center gap-2">
                {isSafeImageUrl(anilistUser.avatar) ? <img src={anilistUser.avatar} alt="" className="h-[18px] w-[18px] rounded-full" decoding="async" loading="lazy" /> : <span>🌸</span>}
                <div className="overflow-hidden">
                  <p className="text-[11px] font-semibold">AniList</p>
                  <p className="overflow-hidden text-ellipsis text-[9px] text-text-muted">{anilistUser.name}</p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {syncAnilist && (
                  <button onClick={syncAnilist} disabled={isSyncingAnilist} title="Sync AniList Library" className={`${sidebarActionBtnClass} p-1`}>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={isSyncingAnilist ? "animate-spin" : ""}>
                      <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
                    </svg>
                  </button>
                )}
                <button onClick={disconnectAnilist} title="Disconnect AniList" className={`${sidebarActionBtnClass} p-1`}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={connectAnilist} className={navLinkClass(false)}>
              <svg width="13" height="13" viewBox="0 0 512 512" fill="none">
                <path d="M321.92 323.27V136.6c0-10.698-5.887-16.602-16.558-16.602h-36.433c-10.672 0-16.561 5.904-16.561 16.602v88.651c0 2.497 23.996 14.089 24.623 16.541 18.282 71.61 3.972 128.92-13.359 131.6 28.337 1.405 31.455 15.064 10.348 5.731 3.229-38.209 15.828-38.134 52.049-1.406.31.317 7.427 15.282 7.87 15.282h85.545c10.672 0 16.558-5.9 16.558-16.6v-36.524c0-10.698-5.886-16.602-16.558-16.602z" fill="#02a9ff"/>
                <path d="M170.68 120 74.999 393h74.338l16.192-47.222h80.96L262.315 393h73.968l-95.314-273zm11.776 165.28 23.183-75.629 25.393 75.629z" fill="currentColor"/>
              </svg>
              Connect AniList
            </button>
          )}

          {traktUser ? (
            <div className="mb-1 flex cursor-default items-center justify-between gap-3 rounded-lg px-3.5 py-1.5 text-[13px] font-medium text-text-secondary transition-all duration-200 hover:bg-bg-primary hover:text-text-primary">
              <div className="flex min-w-0 items-center gap-2">
                {isSafeImageUrl(traktUser.avatar) ? <img src={traktUser.avatar} alt="" className="h-[18px] w-[18px] rounded-full" decoding="async" loading="lazy" /> : <span>🔴</span>}
                <div className="overflow-hidden">
                  <p className="text-[11px] font-semibold">Trakt</p>
                  <p className="overflow-hidden text-ellipsis text-[9px] text-text-muted">{traktUser.name || traktUser.username}</p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {syncTrakt && (
                  <button onClick={syncTrakt} disabled={isSyncingTrakt} title="Sync Trakt Library" className={`${sidebarActionBtnClass} p-1`}>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={isSyncingTrakt ? "animate-spin" : ""}>
                      <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
                    </svg>
                  </button>
                )}
                <button onClick={disconnectTrakt} title="Disconnect Trakt" className={`${sidebarActionBtnClass} p-1`}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={connectTrakt} className={navLinkClass(false)}>
              <svg width="13" height="13" viewBox="0 0 48 48" fill="none">
                <defs>
                  <radialGradient id="trakt-sidebar-grad" cx="48.46" cy="-.95" r="64.84" fx="48.46" fy="-.95" gradientUnits="userSpaceOnUse">
                    <stop offset="0" stopColor="#9f42c6"/>
                    <stop offset=".27" stopColor="#a041c3"/>
                    <stop offset=".42" stopColor="#a43ebb"/>
                    <stop offset=".53" stopColor="#aa39ad"/>
                    <stop offset=".64" stopColor="#b4339a"/>
                    <stop offset=".73" stopColor="#c02b81"/>
                    <stop offset=".82" stopColor="#cf2061"/>
                    <stop offset=".9" stopColor="#e1143c"/>
                    <stop offset=".97" stopColor="#f50613"/>
                    <stop offset="1" stopColor="red"/>
                  </radialGradient>
                </defs>
                <path d="M48 11.26v25.47C48 42.95 42.95 48 36.73 48H11.26C5.04 48 0 42.95 0 36.73V11.26C0 5.04 5.04 0 11.26 0h25.47a11.24 11.24 0 0 1 9.62 5.4c.18.29.34.59.5.89.33.68.6 1.39.79 2.14.1.37.18.76.23 1.15.09.54.13 1.11.13 1.68Z" fill="url(#trakt-sidebar-grad)"/>
                <path d="m13.62 17.97 7.92 7.92 1.47-1.47-7.92-7.92-1.47 1.47Zm14.39 14.4 1.47-1.46-2.16-2.16L47.64 8.43c-.19-.75-.46-1.46-.79-2.14L24.39 28.75l3.62 3.62Zm-15.09-13.7-1.46 1.46 14.4 14.4 1.46-1.47L23 28.75 46.35 5.4c-.36-.6-.78-1.16-1.25-1.68L21.54 27.28l-8.62-8.61Zm34.95-9.09L28.7 28.75l1.47 1.46L48 12.38v-1.12c0-.57-.04-1.14-.13-1.68ZM25.16 22.27l-7.92-7.92-1.47 1.47 7.92 7.92 1.47-1.47Zm16.16 12.85c0 3.42-2.78 6.2-6.2 6.2H12.88c-3.42 0-6.2-2.78-6.2-6.2V12.88c0-3.42 2.78-6.21 6.2-6.21h20.78V4.6H12.88c-4.56 0-8.28 3.71-8.28 8.28v22.24c0 4.56 3.71 8.28 8.28 8.28h22.24c4.56 0 8.28-3.71 8.28-8.28v-3.51h-2.07v3.51Z" fill="#fff"/>
              </svg>
              Connect Trakt
            </button>
          )}

          {letterboxdUsername ? (
            <div className="mb-1 flex cursor-default items-center justify-between gap-3 rounded-lg px-3.5 py-1.5 text-[13px] font-medium text-text-secondary transition-all duration-200 hover:bg-bg-primary hover:text-text-primary">
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-[#1c1b18] text-white">
                  <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none">
                    <circle cx="7" cy="12" r="3.5" fill="#ff7a00" />
                    <circle cx="12" cy="12" r="3.5" fill="#00e054" />
                    <circle cx="17" cy="12" r="3.5" fill="#00b0ea" />
                  </svg>
                </span>
                <div className="overflow-hidden">
                  <p className="text-[11px] font-semibold">Letterboxd</p>
                  <p className="overflow-hidden text-ellipsis text-[9px] text-text-muted">{letterboxdUsername}</p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {syncLetterboxd && (
                  <button onClick={syncLetterboxd} disabled={isSyncingLetterboxd} title="Sync Letterboxd Feed" className={`${sidebarActionBtnClass} p-1`}>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={isSyncingLetterboxd ? "animate-spin" : ""}>
                      <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
                    </svg>
                  </button>
                )}
                <button onClick={disconnectLetterboxd} title="Disconnect Letterboxd" className={`${sidebarActionBtnClass} p-1`}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={connectLetterboxd} className={navLinkClass(false)}>
              <span className="mr-2.5 inline-flex h-[13px] w-[13px] items-center justify-center rounded-full bg-[#1c1b18]">
                <svg className="h-[9px] w-[9px]" viewBox="0 0 24 24" fill="none">
                  <circle cx="7" cy="12" r="3.5" fill="#ff7a00" />
                  <circle cx="12" cy="12" r="3.5" fill="#00e054" />
                  <circle cx="17" cy="12" r="3.5" fill="#00b0ea" />
                </svg>
              </span>
              Connect Letterboxd
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowCalendarModal(true)}
            className="mb-1 flex w-full cursor-pointer items-center gap-2 rounded-lg px-3.5 py-1.5 text-left text-[13px] font-medium text-text-secondary transition-all duration-150 hover:bg-bg-primary hover:text-text-primary active:scale-[0.98]"
          >
            <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center">
              <Calendar className="h-[14px] w-[14px] text-accent-terracotta" />
            </span>
            <span>Connect Calendar</span>
          </button>
            </>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-1">
        <div className="border-t border-border-subtle my-2 mx-1" />
        <a href={AUTHOR.coffeeUrl} target="_blank" rel="noopener noreferrer" className="mb-2 flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-xs font-medium text-text-secondary no-underline transition-all duration-200 hover:bg-bg-primary hover:text-text-primary">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 8h1a4 4 0 0 1 0 8h-1"/><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4Z"/><line x1="6" y1="1" x2="6" y2="4"/><line x1="10" y1="1" x2="10" y2="4"/><line x1="14" y1="1" x2="14" y2="4"/></svg>
          Support this project
        </a>

        {!isProUser && (
          <button
            onClick={onClaimPro}
            className="mb-2 flex w-full cursor-pointer items-center gap-3 rounded-lg px-3.5 py-2.5 text-left text-xs font-medium text-text-secondary transition-all duration-200 hover:bg-bg-primary hover:text-text-primary"
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
            </svg>
            <span className="inline-flex shrink-0 items-center rounded-full border border-border-subtle bg-bg-secondary px-1.5 py-[1px] font-mono text-[9px] font-semibold text-text-muted tracking-wider uppercase">
              PRO
            </span>
            <span>Upgrade to Pro</span>
          </button>
        )}

        {user && (
          <div className="mt-2 flex items-center gap-2.5 border-t border-border-subtle px-3.5 py-3">
            {isSafeImageUrl(user.photoURL) ? (
              <img src={user.photoURL} alt="profile" className="h-8 w-8 rounded-full object-cover" referrerPolicy="no-referrer" decoding="async" loading="lazy" />
            ) : (
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-bg-secondary text-[13px] font-semibold text-white">
                {(user.displayName || user.email || "U")[0].toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className="overflow-hidden text-ellipsis whitespace-nowrap text-xs font-semibold text-text-primary">{user.displayName || "User"}</p>
                {isProUser && (
                  <span className="inline-flex shrink-0 items-center rounded-full border border-accent-yellow/30 bg-accent-yellow/10 px-1.5 py-[1px] font-mono text-[8px] font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                    PRO
                  </span>
                )}
              </div>
              <p className="overflow-hidden text-ellipsis whitespace-nowrap text-[10px] text-text-muted">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              title={theme.type === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              aria-label={theme.type === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className={`${sidebarActionBtnClass} p-1.5`}
            >
              {theme.type === "dark" ? (
                <Sun size={14} className="text-amber-400 dark:text-amber-300 stroke-[2.2]" />
              ) : (
                <Moon size={14} className="text-text-secondary stroke-[2.2]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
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
              title={demoMode ? "Exit Demo" : "Sign out"}
              aria-label={demoMode ? "Exit Demo" : "Sign out"}
              className={`${sidebarActionBtnClass} p-1.5`}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
            </button>
          </div>
        )}
      </div>
      <CalendarSyncModal isOpen={showCalendarModal} onClose={() => setShowCalendarModal(false)} />
    </aside>
  );
};
