import React from "react";
import { Trash2, Check, Loader2, X, Search } from "lucide-react";
import { WatchlistItem, SearchResult } from "@/types";
import { isSafeImageUrl } from "@/lib/utils";

interface WatchlistTabProps {
  watchlist: WatchlistItem[];
  watchlistFilter: "all" | "anime" | "movie" | "show";
  setWatchlistFilter: (f: "all" | "anime" | "movie" | "show") => void;
  mediaQuery: string;
  setMediaQuery: (q: string) => void;
  mediaType: "movie" | "show" | "anime" | "book" | "manga";
  setMediaType: (t: "movie" | "show" | "anime" | "book" | "manga") => void;
  searchMedia: (e: React.FormEvent) => void;
  isSearchingMedia: boolean;
  searchResults: SearchResult[];
  addToWatchlist: (res: SearchResult) => Promise<boolean> | void;
  updateWatchItem: (item: WatchlistItem, updates: Partial<WatchlistItem>) => void;
  deleteWatchItem: (id: string) => void;
  isFetchingWatchlist: boolean;
  showLetterboxdModal: boolean;
  setShowLetterboxdModal: (show: boolean) => void;
  letterboxdUsername: string;
  setLetterboxdUsername: (s: string) => void;
  handleLetterboxdImport: () => void;
  isImportingLetterboxd: boolean;
  disconnectLetterboxd: () => void;
  anilistUser?: any;
  connectAnilist?: () => void;
  disconnectAnilist?: () => void;
  syncAnilist?: () => void;
  isSyncingAnilist?: boolean;
  traktUser?: any;
  connectTrakt?: () => void;
  disconnectTrakt?: () => void;
  syncTrakt?: () => void;
  isSyncingTrakt?: boolean;
  enrichMissingPosters?: () => void;
  isEnrichingPosters?: boolean;
  onItemClick: (item: WatchlistItem) => void;
  idToken?: string;
  aiOptOut?: boolean;
  openDataCorrection?: () => void;
}

const STAT_CARD = "flex flex-col gap-1 rounded-card border border-border-subtle bg-bg-card p-5 shadow-subtle";
const LABEL_MONO = "font-mono text-[10px] font-semibold tracking-[0.8px] text-text-secondary uppercase";
const STAT_VALUE = "text-[28px] font-bold tracking-[-0.5px] text-text-primary";
const BENTO_CARD = "rounded-card border border-border-subtle bg-bg-card p-6 shadow-subtle";
const BTN_PRIMARY = "rounded-md border border-text-primary bg-text-primary text-[13px] font-semibold text-bg-primary transition-all duration-200 hover:opacity-90 disabled:opacity-60";
const BTN_SECONDARY = "rounded-md border border-border-subtle bg-transparent text-[13px] font-medium text-text-primary transition-all duration-200 hover:bg-bg-primary";
const INPUT_CLASS = "w-full rounded-lg border border-border-subtle bg-bg-card px-3 py-2 text-[13px] text-text-primary outline-none transition-all duration-200 focus:border-border-hover focus:shadow-focus";

const pillClass = (active: boolean) =>
  `cursor-pointer whitespace-nowrap rounded-md px-3.5 max-md:px-2.5 py-[5px] text-xs font-semibold transition-all duration-200 ${
    active ? "bg-bg-card text-text-primary border border-border-subtle shadow-xs" : "border border-transparent bg-transparent text-text-secondary hover:text-text-primary"
  }`;

const statusPillClass = (active: boolean) =>
  `cursor-pointer shrink-0 whitespace-nowrap rounded-md px-3 max-md:px-2.5 py-[5px] text-[11px] font-semibold transition-all duration-200 ${
    active ? "bg-bg-card text-text-primary border border-border-subtle shadow-xs" : "border border-transparent bg-transparent text-text-secondary hover:text-text-primary"
  }`;

export const WatchlistTab: React.FC<WatchlistTabProps> = ({
  watchlist,
  watchlistFilter,
  setWatchlistFilter,
  mediaQuery,
  setMediaQuery,
  mediaType,
  setMediaType,
  searchMedia,
  isSearchingMedia,
  searchResults,
  addToWatchlist,
  updateWatchItem,
  deleteWatchItem,
  isFetchingWatchlist,
  showLetterboxdModal,
  setShowLetterboxdModal,
  letterboxdUsername,
  setLetterboxdUsername,
  handleLetterboxdImport,
  isImportingLetterboxd,
  disconnectLetterboxd,
  anilistUser,
  connectAnilist,
  disconnectAnilist,
  syncAnilist,
  isSyncingAnilist,
  traktUser,
  connectTrakt,
  disconnectTrakt,
  syncTrakt,
  isSyncingTrakt,
  enrichMissingPosters,
  isEnrichingPosters = false,
  onItemClick,
  idToken,
  aiOptOut,
  openDataCorrection,
}) => {
  const exportLetterboxdCSV = () => {
    const movies = watchlist.filter((item) => item.type === "movie" && item.status === "completed");
    const headers = ["Title", "Year", "Rating", "WatchedDate", "Rewatch", "Review", "Tags"];
    const rows = movies.map((item) => {
      const titleEscaped = `"${item.title.replace(/"/g, '""')}"`;
      const year = item.year ?? "";
      const rating = item.rating !== null && item.rating !== undefined ? (item.rating / 2).toFixed(1) : "";
      let watchedDate = "";
      const dateSource = item.completedAt ?? item.updatedAt;
      if (dateSource) {
        const date = new Date(dateSource);
        const yyyy = date.getFullYear();
        const mm = String(date.getMonth() + 1).padStart(2, "0");
        const dd = String(date.getDate()).padStart(2, "0");
        watchedDate = `${yyyy}-${mm}-${dd}`;
      }
      const rewatch = "No";
      const review = "";
      const tags = "Continuum-Home";
      return [titleEscaped, year, rating, watchedDate, rewatch, review, tags].join(",");
    });
    const csvContent = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `letterboxd_export_${new Date().toISOString().slice(0, 10)}.csv`);
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const [statusFilter, setStatusFilter] = React.useState<"all" | "watching" | "paused" | "plan_to_watch" | "completed">("all");
  const [activeCategoryTab, setActiveCategoryTab] = React.useState<"movie" | "show" | "anime">("movie");
  const [titleSearch, setTitleSearch] = React.useState("");
  const [sortBy, setSortBy] = React.useState<"completed" | "title" | "rating" | "year">("completed");
  const [visibleCount, setVisibleCount] = React.useState(36);
  const [synopsisExpanded, setSynopsisExpanded] = React.useState(false);
  const loadMoreRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    setVisibleCount(36);
  }, [activeCategoryTab, statusFilter, titleSearch, sortBy]);

  React.useEffect(() => {
    const el = loadMoreRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => prev + 36);
        }
      },
      { rootMargin: "240px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [activeCategoryTab, statusFilter, titleSearch, sortBy, visibleCount]);

  const [addingMap, setAddingMap] = React.useState<Record<string, boolean>>({});
  const [justAddedMap, setJustAddedMap] = React.useState<Record<string, boolean>>({});
  const [hasSearched, setHasSearched] = React.useState(false);
  const [feedbackToast, setFeedbackToast] = React.useState<{ text: string; type: "success" | "error" } | null>(null);

  React.useEffect(() => {
    if (!feedbackToast) return;
    const timer = setTimeout(() => setFeedbackToast(null), 4000);
    return () => clearTimeout(timer);
  }, [feedbackToast]);

  React.useEffect(() => {
    if (activeCategoryTab === "movie" && mediaType !== "movie") {
      setMediaType("movie");
    } else if (activeCategoryTab === "show" && mediaType !== "show") {
      setMediaType("show");
    } else if (activeCategoryTab === "anime" && mediaType !== "anime") {
      setMediaType("anime");
    }
  }, [activeCategoryTab]);

  const handleMediaTypeSelect = (val: "movie" | "show" | "anime" | "book" | "manga") => {
    setMediaType(val);
    if (val === "movie" || val === "show" || val === "anime") {
      setActiveCategoryTab(val);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    setHasSearched(true);
    setFeedbackToast(null);
    searchMedia(e);
  };

  const handleClearSearch = () => {
    setMediaQuery("");
    setHasSearched(false);
    setFeedbackToast(null);
  };

  const checkInLibrary = (res: SearchResult) => {
    const key = `${res.type}-${res.anilistId || res.traktId || res.title.toLowerCase().trim()}`;
    if (justAddedMap[key]) return true;
    return watchlist.some((w) => {
      if (w.type !== res.type) return false;
      if (res.anilistId && w.anilistId === res.anilistId) return true;
      if (res.traktId && w.traktId === res.traktId) return true;
      return w.title.toLowerCase().trim() === res.title.toLowerCase().trim();
    });
  };

  const handleAddClick = async (res: SearchResult) => {
    const key = `${res.type}-${res.anilistId || res.traktId || res.title.toLowerCase().trim()}`;
    if (addingMap[key] || checkInLibrary(res)) return;

    setAddingMap((prev) => ({ ...prev, [key]: true }));
    setFeedbackToast(null);

    try {
      const success = await addToWatchlist(res);
      if (success !== false) {
        setJustAddedMap((prev) => ({ ...prev, [key]: true }));
        setFeedbackToast({
          text: `Added "${res.title}" to your watchlist!`,
          type: "success",
        });
      } else {
        setFeedbackToast({
          text: `Failed to add "${res.title}". Please try again.`,
          type: "error",
        });
      }
    } catch (err: any) {
      setFeedbackToast({
        text: err?.message || `Failed to add "${res.title}".`,
        type: "error",
      });
    } finally {
      setAddingMap((prev) => ({ ...prev, [key]: false }));
    }
  };

  interface AIRecommendation {
    title: string;
    releaseYear?: string;
    rationale: string;
    synopsis: string;
    coverImage?: string | null;
    score?: string | null;
    date: string;
    isLogged?: boolean;
  }

  const [rec, setRec] = React.useState<AIRecommendation | null>(null);
  const [recLoading, setRecLoading] = React.useState(false);
  const [recError, setRecError] = React.useState<string | null>(null);
  const [recOptedOut, setRecOptedOut] = React.useState(Boolean(aiOptOut));
  const [isLogged, setIsLogged] = React.useState(false);
  const [ratingInput, setRatingInput] = React.useState<string>("8");
  const [showRatingSelector, setShowRatingSelector] = React.useState(false);
  const [logActionLoading, setLogActionLoading] = React.useState(false);

  React.useEffect(() => {
    if (aiOptOut) {
      setRecOptedOut(true);
      setRecLoading(false);
      setRec(null);
      return;
    }
    setRecOptedOut(false);
    if (!idToken) return;

    setRec(null);
    setIsLogged(false);
    setRecLoading(true);
    setRecError(null);
    setShowRatingSelector(false);

    fetch(`/api/assistant/recommendations?type=${activeCategoryTab}`, {
      headers: {
        authorization: `Bearer ${idToken}`,
        "X-Client": "web",
      },
    })
      .then((res) => {
        if (!res.ok) throw new Error("Failed to load recommendation.");
        return res.json();
      })
      .then((data) => {
        if (data.aiOptOut) {
          setRecOptedOut(true);
          setRec(null);
          return;
        }
        const recommendation = data.recommendation || null;
        if (recommendation) {
          setRec(recommendation);
          setIsLogged(recommendation.isLogged || false);
        }
      })
      .catch((err) => {
        console.error(err);
        setRecError(err.message || "Failed to fetch suggestion.");
      })
      .finally(() => {
        setRecLoading(false);
      });
  }, [activeCategoryTab, idToken, aiOptOut]);

  const logRecommendation = async (status: "plan_to_watch" | "completed" | "dropped") => {
    if (!rec) return;
    setLogActionLoading(true);
    try {
      const score = status === "completed" ? Number.parseInt(ratingInput, 10) : null;
      const body = {
        title: rec.title,
        type: activeCategoryTab,
        status: status,
        progress: 0,
        totalEpisodes: null,
        rating: score,
        coverImage: rec.coverImage || null,
        year: rec.releaseYear ? Number.parseInt(rec.releaseYear, 10) : null,
        ...(status === "completed" ? { completedAt: Date.now() } : {}),
      };

      const apiRes = await fetch("/api/watchlist", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          authorization: `Bearer ${idToken}`,
          "X-Client": "web",
        },
        body: JSON.stringify(body),
      });

      if (!apiRes.ok) {
        throw new Error("Failed to log recommendation.");
      }

      await fetch("/api/assistant/recommendations", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          authorization: `Bearer ${idToken}`,
          "X-Client": "web",
        },
        body: JSON.stringify({
          type: activeCategoryTab,
          date: rec.date,
          isLogged: true,
        }),
      });

      setIsLogged(true);
      setShowRatingSelector(false);

      window.dispatchEvent(new Event("watchlist-updated"));
    } catch (err: any) {
      console.error(err);
      setRecError(err.message || "Failed to save recommendation.");
    } finally {
      setLogActionLoading(false);
    }
  };

  const filteredWatchlist = watchlist
    .filter((item) => {
      if (item.type !== activeCategoryTab) return false;
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (titleSearch.trim() && !item.title.toLowerCase().includes(titleSearch.trim().toLowerCase())) return false;
      return true;
    })
    .sort((a, b) => {
      if (sortBy === "completed") {
        const aTime = a.completedAt ?? (a.status === "completed" ? a.updatedAt : 0);
        const bTime = b.completedAt ?? (b.status === "completed" ? b.updatedAt : 0);
        if (bTime !== aTime) return bTime - aTime;
        return (b.updatedAt || 0) - (a.updatedAt || 0);
      }
      if (sortBy === "rating") return (b.rating || 0) - (a.rating || 0);
      if (sortBy === "year") return (b.year || 0) - (a.year || 0);
      return a.title.localeCompare(b.title);
    });

  const watchingAnime = watchlist.filter((i) => i.type === "anime" && i.status === "watching").length;
  const watchingShows = watchlist.filter((i) => i.type === "show" && i.status === "watching").length;
  const watchingMovies = watchlist.filter((i) => i.type === "movie" && i.status === "watching").length;
  const watchingTotal = watchingAnime + watchingShows + watchingMovies;

  const planTotal = watchlist.filter((i) => (i.type === "anime" || i.type === "show" || i.type === "movie") && i.status === "plan_to_watch").length;
  const completedTotal = watchlist.filter((i) => (i.type === "anime" || i.type === "show" || i.type === "movie") && i.status === "completed").length;

  const totalAnime = watchlist.filter((i) => i.type === "anime").length;
  const totalShows = watchlist.filter((i) => i.type === "show").length;
  const totalMovies = watchlist.filter((i) => i.type === "movie").length;

  return (
    <div className="flex flex-col gap-5 animate-[fadeIn_0.4s_cubic-bezier(0.16,1,0.3,1)_forwards]">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-card border border-border-subtle bg-bg-card px-4 py-3.5 shadow-subtle flex flex-col justify-between">
          <span className={LABEL_MONO}>Watching Now</span>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold tracking-tight tabular-nums text-text-primary">{watchingTotal}</span>
            <span className="font-mono text-[10px] text-text-muted truncate">
              M {watchingMovies} · TV {watchingShows} · A {watchingAnime}
            </span>
          </div>
        </div>
        <div className="rounded-card border border-border-subtle bg-bg-card px-4 py-3.5 shadow-subtle flex flex-col justify-between">
          <span className={LABEL_MONO}>Plan to Watch</span>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold tracking-tight tabular-nums text-amber-700/90 dark:text-amber-400/90">{planTotal}</span>
            <span className="font-mono text-[10px] text-text-muted">Queued</span>
          </div>
        </div>
        <div className="rounded-card border border-border-subtle bg-bg-card px-4 py-3.5 shadow-subtle flex flex-col justify-between">
          <span className={LABEL_MONO}>Completed</span>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold tracking-tight tabular-nums text-emerald-700/90 dark:text-emerald-400/90">{completedTotal}</span>
            <span className="font-mono text-[10px] text-text-muted">Finished</span>
          </div>
        </div>
        <div className="rounded-card border border-border-subtle bg-bg-card px-4 py-3.5 shadow-subtle flex flex-col justify-between">
          <span className={LABEL_MONO}>Total Library</span>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold tracking-tight tabular-nums text-text-primary">{totalAnime + totalShows + totalMovies}</span>
            <span className="font-mono text-[10px] text-text-muted truncate">
              M {totalMovies} · TV {totalShows} · A {totalAnime}
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] items-start gap-5">
        <div className="flex flex-col gap-5">
          <div className={BENTO_CARD}>
            <span className={`${LABEL_MONO} mb-1 block`}>SEARCH &amp; ADD</span>
            <p className="mb-3.5 text-[11px] text-text-muted">AniList &amp; Trakt search</p>

            <form onSubmit={handleSearchSubmit} className="flex flex-col gap-2.5">
              <div className="relative">
                <span className="absolute inset-y-0 left-3 flex items-center text-text-muted pointer-events-none">
                  <Search className="h-3.5 w-3.5" strokeWidth={2.5} />
                </span>
                <input
                  type="text"
                  placeholder="Search title..."
                  value={mediaQuery}
                  onChange={(e) => setMediaQuery(e.target.value)}
                  required
                  className={`${INPUT_CLASS} pl-8 ${mediaQuery ? "pr-8" : ""}`}
                />
                {mediaQuery && (
                  <button
                    type="button"
                    onClick={handleClearSearch}
                    className="absolute inset-y-0 right-2.5 flex items-center text-text-muted hover:text-text-primary cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <select
                value={mediaType}
                onChange={(e) => handleMediaTypeSelect(e.target.value as any)}
                className={`${INPUT_CLASS} cursor-pointer text-xs`}
              >
                <option value="movie">Movies (Trakt)</option>
                <option value="show">TV Shows (Trakt)</option>
                <option value="anime">Anime (AniList)</option>
              </select>

              <button
                type="submit"
                disabled={isSearchingMedia || !mediaQuery.trim()}
                className={`${BTN_PRIMARY} mt-1 w-full py-2.5 flex items-center justify-center gap-2 cursor-pointer`}
              >
                {isSearchingMedia ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Searching...</span>
                  </>
                ) : (
                  "Search"
                )}
              </button>
            </form>

            {feedbackToast && (
              <div
                className={`mt-3 flex items-center justify-between gap-2 rounded-md px-3 py-2 text-xs font-medium transition-all animate-[fadeIn_0.2s_ease] ${
                  feedbackToast.type === "success"
                    ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                    : "bg-red-50 text-red-800 border border-red-200"
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-bold">{feedbackToast.type === "success" ? "✓" : "⚠️"}</span>
                  <span className="truncate">{feedbackToast.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setFeedbackToast(null)}
                  className="text-xs opacity-60 hover:opacity-100 cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            )}

            {searchResults.length > 0 && (
              <div className="mt-4 flex max-h-[300px] flex-col gap-2.5 overflow-y-auto pr-1">
                {searchResults.map((res, i) => {
                  const key = `${res.type}-${res.anilistId || res.traktId || res.title.toLowerCase().trim()}`;
                  const isAdding = !!addingMap[key];
                  const inLibrary = checkInLibrary(res);

                  return (
                    <div key={i} className="flex items-center gap-2.5 rounded-md bg-bg-secondary p-2 border border-border-subtle/40 hover:border-border-subtle transition-all">
                      {isSafeImageUrl(res.coverImage) ? (
                        <img src={res.coverImage} alt={res.title} className="h-[48px] w-8.5 rounded object-cover shrink-0" decoding="async" loading="lazy" />
                      ) : (
                        <div className="flex h-[48px] w-8.5 shrink-0 items-center justify-center rounded bg-bg-card text-sm border border-border-subtle">
                          {res.type === "movie" ? "🎬" : res.type === "show" ? "📺" : "🌸"}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[11px] font-semibold text-text-primary" title={res.title}>{res.title}</p>
                        <div className="flex items-center gap-1.5 text-[10px] text-text-muted mt-0.5">
                          <span>{res.year || "—"}</span>
                          {res.totalEpisodes ? <span>• {res.totalEpisodes} eps</span> : null}
                        </div>
                      </div>

                      {inLibrary ? (
                        <span className="shrink-0 rounded-md bg-emerald-100/80 border border-emerald-300/60 px-2 py-1 text-[10px] font-bold text-emerald-800 flex items-center gap-1">
                          <Check className="h-3 w-3" strokeWidth={3} /> In Library
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleAddClick(res)}
                          disabled={isAdding}
                          className="shrink-0 cursor-pointer rounded-md border-none bg-text-primary px-2.5 py-1 text-[10px] font-bold text-bg-primary transition-all hover:opacity-90 active:scale-95 disabled:opacity-60 flex items-center gap-1"
                        >
                          {isAdding ? (
                            <>
                              <Loader2 className="h-3 w-3 animate-spin" />
                              Adding...
                            </>
                          ) : (
                            "+ Add"
                          )}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {hasSearched && !isSearchingMedia && searchResults.length === 0 && (
              <div className="mt-4 rounded-md border border-dashed border-border-subtle p-3 text-center text-xs text-text-muted">
                No {mediaType === "movie" ? "movies" : mediaType === "show" ? "TV shows" : "anime"} found for "{mediaQuery}".
              </div>
            )}
          </div>

          <div className={BENTO_CARD}>
          <span className={`${LABEL_MONO} mb-3 block`}>🤖 AI Recommendation of the Day</span>
          <p className="text-[10px] leading-[1.4] text-text-secondary mb-3">
            Get 1 personalized suggestion for today based on your {activeCategoryTab === "movie" ? "movies" : activeCategoryTab === "show" ? "shows" : "anime"} watch history.
          </p>

          {recOptedOut || aiOptOut ? (
            <div className="rounded-lg border border-border-subtle bg-bg-surface-subtle/50 px-3.5 py-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-text-primary">AI Recommendations Opted Out</p>
                <p className="text-[11px] text-text-muted mt-0.5">
                  AI features are disabled in Settings. Re-enable them anytime to get daily picks.
                </p>
              </div>
              <span className="shrink-0 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
                Opted Out
              </span>
            </div>
          ) : recLoading ? (
            <div className="flex flex-col items-center justify-center py-5 gap-1.5">
              <div className="h-4.5 w-4.5 animate-spin rounded-full border-2 border-text-primary border-t-transparent" />
              <span className="text-[10.5px] text-text-secondary font-mono animate-pulse">Consulting AI...</span>
            </div>
          ) : rec ? (
            <div className="flex flex-col gap-3">
              <div className="rounded-lg border border-border-subtle bg-bg-secondary/40 p-3.5 flex flex-col gap-3">
                <div className="flex gap-3">
                  {rec.coverImage ? (
                    <img src={rec.coverImage} alt={rec.title} className="h-[76px] w-[52px] shrink-0 rounded object-cover shadow-sm border border-border-subtle" decoding="async" loading="lazy" />
                  ) : (
                    <div className="flex h-[76px] w-[52px] shrink-0 items-center justify-center rounded bg-bg-secondary text-lg border border-border-subtle">
                      🎬
                    </div>
                  )}
                  <div className="min-w-0 flex-1 flex flex-col justify-between">
                    <div>
                      <span className="text-[12.5px] font-bold text-text-primary leading-tight block">
                        {rec.title}
                      </span>
                      <span className="text-[10px] text-text-muted mt-0.5 block">
                        {rec.releaseYear ? `${rec.releaseYear}` : "—"}
                      </span>
                    </div>
                    {rec.score && (
                      <div className="flex items-center gap-1 mt-1 text-[11px] font-bold text-accent-yellow">
                        <span>⭐</span> {rec.score}
                      </div>
                    )}
                  </div>
                </div>

                {rec.synopsis && (
                  <div className="text-[10.5px] leading-[1.4] text-text-secondary border-t border-border-subtle pt-2">
                    <span className="font-semibold text-text-primary block mb-0.5">Synopsis</span>
                    <p className={synopsisExpanded ? "" : "line-clamp-4"}>{rec.synopsis}</p>
                    {rec.synopsis.length > 140 && (
                      <button
                        type="button"
                        onClick={() => setSynopsisExpanded((prev) => !prev)}
                        className="mt-1 text-[10px] font-semibold text-text-primary hover:underline cursor-pointer"
                      >
                        {synopsisExpanded ? "Show less" : "Read more"}
                      </button>
                    )}
                  </div>
                )}

                {rec.rationale && (
                  <div className="text-[10px] leading-[1.4] text-text-muted italic bg-bg-secondary/35 p-2 rounded border border-border-subtle/50">
                    💡 {rec.rationale}
                  </div>
                )}
              </div>

              {isLogged ? (
                <div className="flex items-center justify-center gap-1.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-[11px] font-semibold py-2">
                  <span>✓</span> Added to your list
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {showRatingSelector ? (
                    <div className="flex flex-col gap-2 rounded-lg border border-border-subtle bg-bg-card p-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-text-secondary whitespace-nowrap">Your Rating:</span>
                        <select
                          value={ratingInput}
                          onChange={(e) => setRatingInput(e.target.value)}
                          className="flex-1 rounded border border-border-subtle bg-bg-card px-1.5 py-1 text-xs text-text-primary outline-none"
                        >
                          {Array.from({ length: 10 }, (_, i) => 10 - i).map((score) => (
                            <option key={score} value={score}>{score}/10</option>
                          ))}
                        </select>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={() => logRecommendation("completed")}
                          disabled={logActionLoading}
                          className="rounded bg-text-primary text-[10px] font-bold text-bg-primary py-1.5 hover:opacity-90 disabled:opacity-50 text-center"
                        >
                          {logActionLoading ? "Saving..." : "Log"}
                        </button>
                        <button
                          onClick={() => setShowRatingSelector(false)}
                          className="rounded border border-border-subtle bg-transparent text-[10px] text-text-secondary py-1.5 hover:bg-bg-secondary text-center animate-[fadeIn_0.2s_ease]"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => logRecommendation("plan_to_watch")}
                        disabled={logActionLoading}
                        className="rounded-md border border-border-subtle bg-bg-card text-[11px] font-semibold text-text-primary py-2 hover:bg-bg-secondary cursor-pointer disabled:opacity-50"
                      >
                        + Plan
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowRatingSelector(true)}
                        disabled={logActionLoading}
                        className="rounded-md border border-text-primary bg-text-primary text-[11px] font-semibold text-bg-primary py-2 hover:opacity-90 cursor-pointer disabled:opacity-50"
                      >
                        Done
                      </button>
                      <button
                        type="button"
                        onClick={() => logRecommendation("dropped")}
                        disabled={logActionLoading}
                        className="rounded-md border border-border-subtle bg-transparent text-[11px] font-semibold text-[#b3666b] dark:text-rose-400 py-2 hover:bg-[#fef2f2] dark:hover:bg-rose-950/30 hover:border-red-200 dark:hover:border-rose-800/40 cursor-pointer disabled:opacity-50"
                      >
                        Drop
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : null}

          {recError && (
            <p className="text-[10px] text-[#b3666b] mt-2 text-center">{recError}</p>
          )}
        </div>
      </div>

      <div className={`${BENTO_CARD} p-5`}>
          <div className="mb-4 flex flex-col gap-3 border-b border-border-subtle pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex max-w-full gap-1 rounded-lg bg-bg-secondary p-[3px] max-md:overflow-x-auto max-md:w-full hide-scrollbar">
                <button onClick={() => setActiveCategoryTab("movie")} className={`${pillClass(activeCategoryTab === "movie")} max-md:flex-1 max-md:justify-center`}>
                  🎬 Movies
                </button>
                <button onClick={() => setActiveCategoryTab("show")} className={`${pillClass(activeCategoryTab === "show")} max-md:flex-1 max-md:justify-center`}>
                  📺 TV Shows
                </button>
                <button onClick={() => setActiveCategoryTab("anime")} className={`${pillClass(activeCategoryTab === "anime")} max-md:flex-1 max-md:justify-center`}>
                  🌸 Anime
                </button>
              </div>

              <div className="flex items-center gap-2 max-md:w-full max-md:justify-end">
                {watchlist.some((w) => !w.coverImage && (w.type === "movie" || w.type === "show")) && enrichMissingPosters && (
                  <button
                    onClick={enrichMissingPosters}
                    disabled={isEnrichingPosters}
                    className="rounded-md border border-border-subtle bg-bg-card hover:bg-bg-secondary text-[11px] font-semibold text-text-primary px-3 py-1.5 flex items-center gap-1 cursor-pointer transition-all duration-150 disabled:opacity-50"
                    title="Scan for items with missing cover art and fetch them from OMDb/TVMaze"
                  >
                    ✨ {isEnrichingPosters ? "Fetching..." : "Fetch Posters"}
                  </button>
                )}
                {openDataCorrection && (
                  <button
                    onClick={openDataCorrection}
                    className="flex items-center justify-center gap-1.5 rounded-md border border-orange-500/30 bg-orange-500/10 px-3 py-1.5 text-[11px] font-semibold text-orange-600 dark:text-orange-400 transition-all hover:bg-orange-500/20 cursor-pointer"
                    title="Clean up duplicate entries"
                  >
                    Clean Duplicates
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex max-w-full gap-1 rounded-lg bg-bg-secondary p-[3px] max-md:overflow-x-auto max-md:w-full hide-scrollbar">
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "watching", label: "Watching" },
                    { id: "paused", label: "Paused" },
                    { id: "plan_to_watch", label: "Plan" },
                    { id: "completed", label: "Done" },
                  ] as const
                ).map((st) => {
                  const count = watchlist.filter(
                    (i) => i.type === activeCategoryTab && (st.id === "all" || i.status === st.id)
                  ).length;
                  return (
                    <button key={st.id} onClick={() => setStatusFilter(st.id)} className={statusPillClass(statusFilter === st.id)}>
                      {st.label}
                      {count > 0 && (
                        <span className="ml-1 font-mono text-[9.5px] opacity-60">{count}</span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="relative flex-1 max-w-[220px] max-md:max-w-none min-w-[150px]">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-text-muted">
                  <Search className="h-3.5 w-3.5" strokeWidth={2.5} />
                </span>
                <input
                  type="text"
                  placeholder="Search by title..."
                  value={titleSearch}
                  onChange={(e) => setTitleSearch(e.target.value)}
                  className={`${INPUT_CLASS} pl-8 pr-7 py-1.5 text-xs`}
                />
                {titleSearch && (
                  <button
                    type="button"
                    onClick={() => setTitleSearch("")}
                    aria-label="Clear search"
                    className="absolute inset-y-0 right-2 flex items-center text-text-muted hover:text-text-primary cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                aria-label="Sort library"
                className="cursor-pointer rounded-md border border-border-subtle bg-bg-card text-text-primary px-3 py-1.5 text-[11px] max-md:flex-1"
              >
                <option value="completed">Sort: Recently Completed</option>
                <option value="year">Sort: Newest Year</option>
                <option value="rating">Sort: Highest Rated</option>
                <option value="title">Sort: Title A–Z</option>
              </select>
              <span className="ml-auto font-mono text-[11px] text-text-muted max-sm:hidden">
                {filteredWatchlist.length} {filteredWatchlist.length === 1 ? "item" : "items"}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] max-md:grid-cols-[repeat(auto-fill,minmax(125px,1fr))] gap-4 max-md:gap-3">
            {isFetchingWatchlist && watchlist.length === 0 ? (
              Array.from({ length: 8 }).map((_, idx) => (
                <div key={idx} className="flex flex-col gap-3 rounded-[14px] border border-border-subtle bg-bg-card p-3 shadow-sm animate-pulse">
                  <div className="aspect-[2/3] w-full rounded-[10px] bg-bg-secondary" />
                  <div className="h-4 w-3/4 rounded bg-bg-secondary" />
                  <div className="h-3 w-1/2 rounded bg-bg-secondary" />
                  <div className="mt-auto h-7 w-full rounded-full bg-bg-secondary" />
                </div>
              ))
            ) : (
              filteredWatchlist.slice(0, visibleCount).map((item) => (
                <div key={item.id} className="group flex flex-col rounded-[14px] border border-border-subtle bg-bg-card shadow-sm transition-all duration-300 hover:shadow-md hover:-translate-y-1">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => onItemClick(item)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onItemClick(item);
                      }
                    }}
                    className="relative aspect-[2/3] w-full overflow-hidden rounded-t-[14px] cursor-pointer"
                  >
                    {isSafeImageUrl(item.coverImage) ? (
                      <>
                        <img
                          src={item.coverImage}
                          alt={item.title}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                        />
                        <div className="absolute inset-y-0 left-0 w-2.5 bg-linear-to-r from-black/25 via-black/10 to-transparent pointer-events-none" />
                        <div className="absolute inset-0 bg-linear-to-tr from-white/0 via-white/5 to-white/10 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />
                      </>
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-bg-secondary text-4xl shadow-[0_4px_12px_rgba(0,0,0,0.1)]">
                        {item.type === "movie" ? "🎬" : item.type === "show" ? "📺" : "🌸"}
                      </div>
                    )}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteWatchItem(item.id);
                      }}
                      className="absolute top-2 right-2 z-10 flex cursor-pointer items-center justify-center rounded-md border border-border-subtle bg-bg-card/95 p-1.5 text-text-muted shadow-sm max-md:opacity-100 opacity-0 group-hover:opacity-100 transition-all duration-200 hover:bg-[#fdf2f2] dark:hover:bg-rose-950/40 hover:text-[#b3666b] dark:hover:text-rose-400 hover:border-[#fde2e2] dark:hover:border-rose-800/40 active:scale-95"
                      title="Remove item"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={2.5} />
                    </button>
                    {(item.type === "show" || item.type === "anime") && (
                      <div role="presentation" className="absolute bottom-2 right-2 z-10 flex items-center gap-1 rounded bg-black/60 px-1.5 py-0.5 text-white backdrop-blur-md max-md:opacity-100 opacity-0 group-hover:opacity-100 transition-all duration-200" onClick={(e) => e.stopPropagation()}>
                        <span className="font-mono text-[9px] font-medium mr-0.5">
                          Ep {item.progress || 0}
                        </span>
                        <button
                          onClick={() => updateWatchItem(item, { progress: Math.max(0, (item.progress || 0) - 1) })}
                          className="cursor-pointer hover:text-accent-blue transition-colors px-1 text-[10px]"
                        >
                          -
                        </button>
                        <button
                          onClick={() => updateWatchItem(item, { progress: (item.progress || 0) + 1 })}
                          className="cursor-pointer hover:text-accent-blue transition-colors px-1 text-[10px]"
                        >
                          +
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col flex-1 justify-between gap-2.5 p-3">
                    <div>
                      <p
                        onClick={() => onItemClick(item)}
                        className="cursor-pointer line-clamp-2 min-h-[34px] font-serif text-[13px] font-bold tracking-tight text-text-primary leading-snug group-hover:text-text-primary/90 transition-colors"
                        title={item.title}
                      >
                        {item.title}
                      </p>
                      <p className="mt-1 flex items-center justify-between gap-1 text-[10px] text-text-muted">
                        <span>
                          {item.type === "movie" ? "Movie" : item.type === "show" ? "Show" : "Anime"}
                          {item.year ? ` · ${item.year}` : ""}
                        </span>
                        {item.status === "completed" && item.completedAt && (
                          <span className="font-mono text-[9.5px] opacity-80" title={`Completed ${new Date(item.completedAt).toLocaleDateString()}`}>
                            {new Date(item.completedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="grid grid-cols-[1fr_auto] gap-1.5 mt-auto">
                      <div className="relative min-w-0">
                        <select
                          value={item.status}
                          onChange={(e) => updateWatchItem(item, { status: e.target.value as any })}
                          aria-label={`Status for ${item.title}`}
                          className="w-full cursor-pointer appearance-none rounded-lg border border-border-subtle bg-bg-secondary/45 py-1 pl-2.5 pr-5 text-[10.5px] font-semibold text-text-secondary transition-all duration-200 hover:border-border-hover hover:bg-bg-secondary hover:text-text-primary outline-none"
                        >
                          <option value="watching">Watching</option>
                          <option value="paused">Paused</option>
                          <option value="plan_to_watch">Plan</option>
                          <option value="completed">Done</option>
                          <option value="dropped">Dropped</option>
                        </select>
                        <span className="absolute inset-y-0 right-1.5 flex items-center pointer-events-none text-text-muted text-[7px] select-none">
                          ▼
                        </span>
                      </div>

                      <div className="relative">
                        <select
                          value={item.rating || 0}
                          onChange={(e) => updateWatchItem(item, { rating: Number(e.target.value) || null })}
                          aria-label={`Rating for ${item.title}`}
                          className="cursor-pointer appearance-none rounded-lg border border-border-subtle bg-bg-secondary/45 py-1 pl-2 pr-4 text-[10.5px] font-semibold text-text-secondary transition-all duration-200 hover:border-border-hover hover:bg-bg-secondary hover:text-text-primary outline-none"
                        >
                          <option value="0">— ★</option>
                          {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => (
                            <option key={n} value={n}>★ {n}</option>
                          ))}
                        </select>
                        <span className="absolute inset-y-0 right-1.5 flex items-center pointer-events-none text-text-muted text-[7px] select-none">
                          ▼
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}

            {!isFetchingWatchlist && filteredWatchlist.length === 0 && (
              <p className="col-span-full p-8 text-center text-[13px] text-text-muted">
                No items found in this view.
              </p>
            )}
          </div>

          {filteredWatchlist.length > visibleCount && (
            <div ref={loadMoreRef} className="mt-5 flex justify-center">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + 36)}
                className="cursor-pointer rounded-full border border-border-subtle bg-bg-secondary/50 px-5 py-2 text-xs font-semibold text-text-primary transition-all hover:border-border-hover hover:bg-bg-secondary"
              >
                Show more ({filteredWatchlist.length - visibleCount} remaining)
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
