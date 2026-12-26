import React from "react";
import { WatchlistItem, SearchResult } from "@/types";
import { isSafeImageUrl } from "@/lib/utils";
import { Search, Trash2, Sparkles, Check, Loader2, X } from "lucide-react";

interface BooksTabProps {
  watchlist: WatchlistItem[];
  bookQuery: string;
  setBookQuery: (q: string) => void;
  searchBooks: (e: React.FormEvent, source?: "book" | "manga") => void;
  isSearchingBooks: boolean;
  bookResults: SearchResult[];
  addBook: (b: SearchResult) => Promise<boolean> | void;
  bookFilter: "all" | "reading" | "to_read" | "completed";
  setBookFilter: (f: "all" | "reading" | "to_read" | "completed") => void;
  updateWatchItem: (item: WatchlistItem, updates: Partial<WatchlistItem>) => void;
  deleteWatchItem: (id: string) => void;
  isFetchingWatchlist: boolean;
  enrichMissingBookCovers?: () => void;
  isEnrichingBookCovers?: boolean;
  onItemClick: (item: WatchlistItem) => void;
  idToken?: string;
  aiOptOut?: boolean;
  openDataCorrection?: () => void;
  openGoodreadsModal?: () => void;
}

const LABEL_MONO = "font-mono text-[10px] font-semibold tracking-[0.8px] text-text-secondary uppercase";
const BTN_PRIMARY = "rounded-full border border-text-primary bg-text-primary text-[13px] font-semibold text-bg-primary transition-all duration-200 hover:opacity-90 active:scale-[0.98]";
const INPUT_CLASS = "rounded-lg border border-border-subtle bg-bg-card px-3 py-2 text-[13px] text-text-primary outline-none transition-all duration-200 focus:border-border-hover focus:shadow-focus";

const pillClass = (id: string, active: boolean) => {
  const base = "cursor-pointer shrink-0 whitespace-nowrap rounded-md border-none px-3.5 max-md:px-2.5 py-1.5 text-[11px] font-semibold transition-all duration-200 flex items-center gap-1.5";
  if (!active) return `${base} bg-transparent text-text-secondary hover:text-text-primary hover:bg-bg-secondary/40`;

  if (id === "reading") {
    return `${base} bg-[#e0f2fe] text-[#0369a1] dark:bg-sky-950/40 dark:text-sky-300 dark:border dark:border-sky-800/40 shadow-[0_1px_2px_rgba(3,105,161,0.05)]`;
  }
  if (id === "to_read") {
    return `${base} bg-[#ffedd5] text-[#c2410c] dark:bg-amber-950/40 dark:text-amber-300 dark:border dark:border-amber-800/40 shadow-[0_1px_2px_rgba(194,65,12,0.05)]`;
  }
  if (id === "completed") {
    return `${base} bg-[#dcfce7] text-[#15803d] dark:bg-emerald-950/40 dark:text-emerald-300 dark:border dark:border-emerald-800/40 shadow-[0_1px_2px_rgba(21,128,61,0.05)]`;
  }
  return `${base} bg-bg-card text-text-primary border border-border-subtle shadow-xs`;
};

export const BooksTab: React.FC<BooksTabProps> = ({
  watchlist,
  bookQuery,
  setBookQuery,
  searchBooks,
  isSearchingBooks,
  bookResults,
  addBook,
  bookFilter,
  setBookFilter,
  updateWatchItem,
  deleteWatchItem,
  isFetchingWatchlist,
  enrichMissingBookCovers,
  isEnrichingBookCovers = false,
  onItemClick,
  idToken,
  aiOptOut,
  openDataCorrection,
  openGoodreadsModal,
}) => {
  const [titleSearch, setTitleSearch] = React.useState("");
  const [sortBy, setSortBy] = React.useState<"completed" | "title" | "year_new" | "year_old">("completed");
  const [searchSource, setSearchSource] = React.useState<"book" | "manga">("book");
  const [typeFilter, setTypeFilter] = React.useState<"all" | "book" | "manga">("all");
  const [visibleCount, setVisibleCount] = React.useState(36);
  const loadMoreRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    setVisibleCount(36);
  }, [bookFilter, typeFilter, titleSearch, sortBy]);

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
  }, [bookFilter, titleSearch, sortBy, visibleCount]);

  const [addingMap, setAddingMap] = React.useState<Record<string, boolean>>({});
  const [justAddedMap, setJustAddedMap] = React.useState<Record<string, boolean>>({});
  const [hasSearched, setHasSearched] = React.useState(false);
  const [feedbackToast, setFeedbackToast] = React.useState<{ text: string; type: "success" | "error" } | null>(null);

  React.useEffect(() => {
    if (!feedbackToast) return;
    const timer = setTimeout(() => setFeedbackToast(null), 4000);
    return () => clearTimeout(timer);
  }, [feedbackToast]);

  const handleBookSearchSubmit = (e: React.FormEvent) => {
    setHasSearched(true);
    setFeedbackToast(null);
    searchBooks(e, searchSource);
  };

  const handleClearBookSearch = () => {
    setBookQuery("");
    setHasSearched(false);
    setFeedbackToast(null);
  };

  const checkBookInLibrary = (res: SearchResult) => {
    const key = `${res.type}-${res.anilistId || res.title.toLowerCase().trim()}`;
    if (justAddedMap[key]) return true;
    return watchlist.some((w) => {
      if (w.type !== res.type) return false;
      if (res.anilistId && w.anilistId === res.anilistId) return true;
      return w.title.toLowerCase().trim() === res.title.toLowerCase().trim();
    });
  };

  const handleAddBookClick = async (res: SearchResult) => {
    const key = `${res.type}-${res.anilistId || res.title.toLowerCase().trim()}`;
    if (addingMap[key] || checkBookInLibrary(res)) return;

    setAddingMap((prev) => ({ ...prev, [key]: true }));
    setFeedbackToast(null);

    try {
      const success = await addBook(res);
      if (success !== false) {
        setJustAddedMap((prev) => ({ ...prev, [key]: true }));
        setFeedbackToast({
          text: `Added "${res.title}" to your book library!`,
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

  interface AIBookRecommendation {
    title: string;
    author: string;
    releaseYear?: string;
    rationale: string;
    synopsis: string;
    coverImage?: string | null;
    score?: string | null;
    date: string;
    isLogged?: boolean;
  }

  const [rec, setRec] = React.useState<AIBookRecommendation | null>(null);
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

    fetch("/api/assistant/recommendations?type=book", {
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
  }, [idToken, aiOptOut]);

  const logRecommendation = async (status: "plan_to_watch" | "completed" | "dropped") => {
    if (!rec) return;
    setLogActionLoading(true);
    try {
      const score = status === "completed" ? Number.parseInt(ratingInput, 10) : null;
      const body = {
        title: rec.title,
        type: "book",
        status: status,
        progress: 0,
        totalEpisodes: null,
        rating: score,
        coverImage: rec.coverImage || null,
        year: rec.releaseYear ? Number.parseInt(rec.releaseYear, 10) : null,
        notes: `Author: ${rec.author}`,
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
          type: "book",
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

  const books = watchlist.filter((item) => item.type === "book" || item.type === "manga");

  const filteredBooks = books
    .filter((item) => {
      if (typeFilter === "all") return true;
      return item.type === typeFilter;
    })
    .filter((item) => {
      if (bookFilter === "all") return true;
      if (bookFilter === "reading") return item.status === "watching";
      if (bookFilter === "to_read") return item.status === "plan_to_watch";
      if (bookFilter === "completed") return item.status === "completed";
      return true;
    })
    .filter((item) => {
      if (!titleSearch.trim()) return true;
      return item.title.toLowerCase().includes(titleSearch.trim().toLowerCase());
    })
    .sort((a, b) => {
      if (sortBy === "completed") {
        const aTime = a.completedAt ?? (a.status === "completed" ? a.updatedAt : 0);
        const bTime = b.completedAt ?? (b.status === "completed" ? b.updatedAt : 0);
        if (bTime !== aTime) return bTime - aTime;
        return (b.updatedAt || 0) - (a.updatedAt || 0);
      }
      if (sortBy === "year_new") return (b.year || 0) - (a.year || 0);
      if (sortBy === "year_old") return (a.year || 0) - (b.year || 0);
      return a.title.localeCompare(b.title);
    });

  const readingCount = books.filter((i) => i.status === "watching").length;
  const toReadCount = books.filter((i) => i.status === "plan_to_watch").length;
  const finishedCount = books.filter((i) => i.status === "completed").length;

  return (
    <div className="flex flex-col gap-5 animate-[fadeIn_0.4s_cubic-bezier(0.16,1,0.3,1)_forwards]">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-card border border-border-subtle bg-bg-card px-4 py-3.5 shadow-subtle flex flex-col justify-between">
          <span className={LABEL_MONO}>Reading Now</span>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold tracking-tight tabular-nums text-text-primary">{readingCount}</span>
            <span className="font-mono text-[10px] text-text-muted">In progress</span>
          </div>
        </div>
        <div className="rounded-card border border-border-subtle bg-bg-card px-4 py-3.5 shadow-subtle flex flex-col justify-between">
          <span className={LABEL_MONO}>To Read</span>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold tracking-tight tabular-nums text-amber-700/90 dark:text-amber-400/90">{toReadCount}</span>
            <span className="font-mono text-[10px] text-text-muted">Queued</span>
          </div>
        </div>
        <div className="rounded-card border border-border-subtle bg-bg-card px-4 py-3.5 shadow-subtle flex flex-col justify-between">
          <span className={LABEL_MONO}>Finished</span>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold tracking-tight tabular-nums text-emerald-700/90 dark:text-emerald-400/90">{finishedCount}</span>
            <span className="font-mono text-[10px] text-text-muted">Completed</span>
          </div>
        </div>
        <div className="rounded-card border border-border-subtle bg-bg-card px-4 py-3.5 shadow-subtle flex flex-col justify-between">
          <span className={LABEL_MONO}>Total Library</span>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold tracking-tight tabular-nums text-text-primary">{books.length}</span>
            <span className="font-mono text-[10px] text-text-muted">Books &amp; Manga</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] items-start gap-5">
        <div className="flex flex-col gap-5">
          <div className="rounded-card border border-border-subtle bg-bg-card p-4.5 shadow-subtle flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className={LABEL_MONO}>
                {searchSource === "manga" ? "Search AniList" : "Search Books"}
              </span>
              <div className="flex rounded-md border border-border-subtle bg-bg-secondary p-0.5 text-[10px] font-semibold">
                <button
                  type="button"
                  onClick={() => setSearchSource("book")}
                  className={`cursor-pointer rounded-xs px-2 py-0.5 transition-all ${
                    searchSource === "book"
                      ? "bg-bg-card text-text-primary shadow-2xs"
                      : "text-text-muted hover:text-text-primary"
                  }`}
                >
                  Books
                </button>
                <button
                  type="button"
                  onClick={() => setSearchSource("manga")}
                  className={`cursor-pointer rounded-xs px-2 py-0.5 transition-all ${
                    searchSource === "manga"
                      ? "bg-bg-card text-text-primary shadow-2xs"
                      : "text-text-muted hover:text-text-primary"
                  }`}
                >
                  Manga
                </button>
              </div>
            </div>
            <p className="mb-1 text-[11px] text-text-muted">
              {searchSource === "manga"
                ? "AniList Manga & Manhwa search"
                : "OpenLibrary Books search"}
            </p>
            <form onSubmit={handleBookSearchSubmit} className="flex flex-col gap-2.5">
              <div className="relative">
                <span className="absolute inset-y-0 left-3 flex items-center text-text-muted pointer-events-none">
                  <Search className="h-4 w-4" strokeWidth={2.5} />
                </span>
                <input
                  type="text"
                  placeholder={searchSource === "manga" ? "Search manga or manhwa..." : "Search books..."}
                  value={bookQuery}
                  onChange={(e) => setBookQuery(e.target.value)}
                  className={`w-full pl-9 py-2 rounded-lg border border-border-subtle bg-bg-card text-[13px] text-text-primary outline-none transition-all duration-200 focus:border-border-hover focus:shadow-focus ${
                    bookQuery ? "pr-8" : "pr-3"
                  }`}
                  required
                />
                {bookQuery && (
                  <button
                    type="button"
                    onClick={handleClearBookSearch}
                    className="absolute inset-y-0 right-2.5 flex items-center text-text-muted hover:text-text-primary cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={isSearchingBooks || !bookQuery.trim()}
                className={`${BTN_PRIMARY} w-full py-2.5 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60`}
              >
                {isSearchingBooks ? (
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
                className={`mt-2 flex items-center justify-between gap-2 rounded-md px-3 py-2 text-xs font-medium transition-all animate-[fadeIn_0.2s_ease] ${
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

            {bookResults.length > 0 && (
              <div className="mt-4 flex max-h-[300px] flex-col gap-2.5 overflow-y-auto pr-1">
                {bookResults.map((res, i) => {
                  const key = `${res.type}-${res.anilistId || res.title.toLowerCase().trim()}`;
                  const isAdding = !!addingMap[key];
                  const inLibrary = checkBookInLibrary(res);

                  return (
                    <div key={i} className="flex items-center gap-2.5 rounded-md bg-bg-secondary p-2 border border-border-subtle/40 hover:border-border-subtle transition-all">
                      {isSafeImageUrl(res.coverImage) ? (
                        <img src={res.coverImage} alt={res.title} className="h-12 w-8.5 rounded object-cover shadow-sm shrink-0" decoding="async" loading="lazy" />
                      ) : (
                        <div className="flex h-12 w-8.5 shrink-0 items-center justify-center rounded bg-bg-card text-lg border border-border-subtle">📚</div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[11px] font-semibold text-text-primary" title={res.title}>{res.title}</p>
                        <p className="text-[10px] text-text-muted">{res.year || "—"}</p>
                      </div>

                      {inLibrary ? (
                        <span className="shrink-0 rounded-md bg-emerald-100/80 border border-emerald-300/60 px-2 py-1 text-[9.5px] font-bold text-emerald-800 flex items-center gap-1">
                          <Check className="h-3 w-3" strokeWidth={3} /> In Library
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleAddBookClick(res)}
                          disabled={isAdding}
                          className="shrink-0 cursor-pointer rounded-md border-none bg-text-primary px-2.5 py-1 text-[9.5px] font-bold text-bg-primary hover:opacity-90 active:scale-95 disabled:opacity-60 flex items-center gap-1"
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

            {hasSearched && !isSearchingBooks && bookResults.length === 0 && (
              <div className="mt-4 rounded-md border border-dashed border-border-subtle p-3 text-center text-xs text-text-muted">
                No books found for "{bookQuery}".
              </div>
            )}
          </div>

          <div className="rounded-card border border-border-subtle bg-bg-card p-4.5 shadow-subtle flex flex-col gap-3">
            <span className={`${LABEL_MONO} mb-1 block`}>🤖 AI Recommendation of the Day</span>
            <p className="text-[10px] leading-[1.4] text-text-secondary mb-1">
              Get 1 personalized suggestion for today based on your book reading history.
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
                        📚
                      </div>
                    )}
                    <div className="min-w-0 flex-1 flex flex-col justify-between">
                      <div>
                        <span className="text-[12.5px] font-bold text-text-primary leading-tight block">
                          {rec.title}
                        </span>
                        <span className="text-[10px] text-text-muted mt-0.5 block">
                          By {rec.author} {rec.releaseYear ? `(${rec.releaseYear})` : ""}
                        </span>
                      </div>
                    </div>
                  </div>

                  {rec.synopsis && (
                    <div className="text-[10.5px] leading-[1.4] text-text-secondary border-t border-border-subtle pt-2">
                      <span className="font-semibold text-text-primary block mb-0.5">Synopsis</span>
                      {rec.synopsis}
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
                    <span>✓</span> Added to your library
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
                            type="button"
                            onClick={() => logRecommendation("completed")}
                            disabled={logActionLoading}
                            className="rounded bg-text-primary text-[10px] font-bold text-bg-primary py-1.5 hover:opacity-90 disabled:opacity-50 text-center"
                          >
                            {logActionLoading ? "Saving..." : "Log"}
                          </button>
                          <button
                            type="button"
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
                          className="rounded-md border border-text-primary bg-text-primary text-[11px] font-semibold text-bg-primary py-2 hover:opacity-90 cursor-pointer disabled:opacity-50 animate-[fadeIn_0.2s_ease]"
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

        <div className="rounded-card border border-border-subtle bg-bg-card p-5 shadow-subtle min-w-[280px]">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-serif text-lg font-bold tracking-tight text-text-primary">Your Library</h2>

          <div className="flex min-w-0 flex-wrap items-center gap-2.5 max-md:w-full">
            {enrichMissingBookCovers && (
              <button
                onClick={enrichMissingBookCovers}
                disabled={isEnrichingBookCovers}
                className="flex cursor-pointer items-center gap-1 rounded-md border border-border-subtle bg-bg-card px-3 py-1.5 text-[11px] font-semibold text-text-primary transition-all duration-150 hover:bg-bg-secondary disabled:cursor-not-allowed disabled:opacity-50"
                title="Scan for books with missing cover art and fetch them from OpenLibrary"
              >
                <Sparkles className="h-3 w-3" strokeWidth={2.5} />
                {isEnrichingBookCovers ? "Fetching..." : "Fetch Posters"}
              </button>
            )}

            {openDataCorrection && (
              <button
                onClick={openDataCorrection}
                className="flex h-[28px] items-center justify-center gap-2 rounded-md border border-orange-500/30 bg-orange-500/10 px-3 text-[11px] font-semibold text-orange-600 transition-all hover:bg-orange-500/20"
                title="Clean up duplicate entries"
              >
                Clean Duplicates
              </button>
            )}

            {openGoodreadsModal && (
              <button
                onClick={openGoodreadsModal}
                className="flex h-[28px] cursor-pointer items-center gap-1.5 rounded-md border border-[#785433]/30 bg-[#785433]/10 dark:bg-[#785433]/20 px-3 text-[11px] font-semibold text-[#785433] dark:text-[#d4ba9f] transition-all hover:bg-[#785433]/20 shadow-2xs"
                title="Sync from Goodreads RSS or import Goodreads CSV"
              >
                <span className="font-serif font-bold text-xs leading-none">g</span>
                <span>Goodreads</span>
              </button>
            )}

            <div className="flex max-w-full gap-1 rounded-lg bg-bg-secondary p-[3px] max-md:overflow-x-auto max-md:w-full hide-scrollbar">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "reading", label: "📖 Reading" },
                  { id: "to_read", label: "⏳ To Read" },
                  { id: "completed", label: "✅ Done" },
                ] as const
              ).map((f) => {
                const count = watchlist.filter((i) => {
                  if (i.type !== "book" && i.type !== "manga") return false;
                  if (typeFilter !== "all" && i.type !== typeFilter) return false;
                  if (f.id === "all") return true;
                  if (f.id === "reading") return i.status === "watching";
                  if (f.id === "to_read") return i.status === "plan_to_watch";
                  return i.status === "completed";
                }).length;
                return (
                  <button
                    key={f.id}
                    onClick={() => setBookFilter(bookFilter === f.id ? "all" : f.id)}
                    className={pillClass(f.id, bookFilter === f.id)}
                  >
                    <span>{f.label}</span>
                    {count > 0 && <span className="font-mono text-[9.5px] opacity-60">{count}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="mb-5 flex flex-wrap items-center gap-2.5">
          <div className="relative max-w-[260px] flex-1 max-md:max-w-none min-w-[160px]">
            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-text-muted">
              <Search className="h-3.5 w-3.5" strokeWidth={2.5} />
            </span>
            <input
              type="text"
              placeholder="Search your library by title..."
              value={titleSearch}
              onChange={(e) => setTitleSearch(e.target.value)}
              className={`${INPUT_CLASS} w-full pl-8 pr-7`}
            />
            {titleSearch && (
              <button
                type="button"
                onClick={() => setTitleSearch("")}
                aria-label="Clear book search"
                className="absolute inset-y-0 right-2 flex items-center text-text-muted hover:text-text-primary cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as any)}
            aria-label="Filter reading type"
            className="cursor-pointer rounded-md border border-border-subtle bg-bg-card text-text-primary px-3 py-1.5 text-[11px] max-md:flex-1"
          >
            <option value="all">Type: All</option>
            <option value="book">Books</option>
            <option value="manga">Manga &amp; Manhwa</option>
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            aria-label="Sort library"
            className="cursor-pointer rounded-md border border-border-subtle bg-bg-card text-text-primary px-3 py-1.5 text-[11px] max-md:flex-1"
          >
            <option value="completed">Sort: Recently Completed</option>
            <option value="title">Sort: Title A–Z</option>
            <option value="year_new">Sort: Newest Year</option>
            <option value="year_old">Sort: Oldest Year</option>
          </select>
          <span className="ml-auto font-mono text-[11px] text-text-muted max-sm:hidden">
            {filteredBooks.length} {filteredBooks.length === 1 ? "book" : "books"}
          </span>
        </div>

        <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] max-md:grid-cols-[repeat(auto-fill,minmax(125px,1fr))] gap-4 max-md:gap-3">
          {filteredBooks.slice(0, visibleCount).map((item) => (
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
                    {item.type === "manga" ? "📖" : "📚"}
                  </div>
                )}
                {item.type === "manga" && (
                  <span className="absolute top-2 left-2 z-10 rounded bg-black/70 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-white backdrop-blur-xs">
                    Manga
                  </span>
                )}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteWatchItem(item.id);
                  }}
                  className="absolute top-2 right-2 z-10 flex cursor-pointer items-center justify-center rounded-md border border-border-subtle bg-bg-card/95 p-1.5 text-text-muted shadow-sm max-md:opacity-100 opacity-0 group-hover:opacity-100 transition-all duration-200 hover:bg-[#fdf2f2] dark:hover:bg-rose-950/40 hover:text-[#b3666b] dark:hover:text-rose-400 hover:border-[#fde2e2] dark:hover:border-rose-800/40 active:scale-95"
                  title="Remove book"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={2.5} />
                </button>
              </div>
              <div className="flex flex-col flex-1 justify-between gap-3 p-3.5">
                <p
                  onClick={() => onItemClick(item)}
                  className="cursor-pointer line-clamp-2 min-h-[34px] font-serif text-[13px] font-bold tracking-tight text-text-primary leading-snug group-hover:text-text-primary/90 transition-colors"
                  title={item.title}
                >
                  {item.title}
                </p>
                {item.status === "completed" && item.completedAt && (
                  <p className="font-mono text-[9.5px] text-text-muted">
                    Completed {new Date(item.completedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                  </p>
                )}
                {item.type === "manga" && (
                  <div className="flex items-center justify-between gap-1 text-[10px] font-mono text-text-muted">
                    <span>
                      Ch {item.progress || 0}
                      {item.totalEpisodes ? ` / ${item.totalEpisodes}` : ""}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        const next = (item.progress || 0) + 1;
                        const completed = item.totalEpisodes ? next >= item.totalEpisodes : false;
                        updateWatchItem(item, {
                          progress: next,
                          ...(completed ? { status: "completed" } : {}),
                        });
                      }}
                      className="cursor-pointer rounded border border-border-subtle bg-bg-secondary/60 px-1.5 py-0.5 text-[9.5px] font-semibold text-text-primary hover:bg-bg-secondary"
                      title="Increment chapter"
                    >
                      +1 Ch
                    </button>
                  </div>
                )}
                <div className="relative w-full mt-auto">
                  <select
                    value={item.status}
                    onChange={(e) => updateWatchItem(item, { status: e.target.value as any })}
                    className="w-full cursor-pointer appearance-none rounded-full border border-border-subtle bg-bg-secondary/40 py-1.5 pl-3 pr-8 text-[11px] font-bold text-text-secondary transition-all duration-200 hover:border-border-hover hover:bg-bg-secondary hover:text-text-primary outline-none"
                  >
                    <option value="watching">📖 Reading</option>
                    <option value="plan_to_watch">⏳ To Read</option>
                    <option value="completed">✅ Done</option>
                  </select>
                  <span className="absolute inset-y-0 right-2 flex items-center pointer-events-none text-text-muted text-[8px] select-none">
                    ▼
                  </span>
                </div>
              </div>
            </div>
          ))}
          {filteredBooks.length === 0 && (
            <p className="col-span-full p-8 text-center text-[13px] text-text-muted">
              {isFetchingWatchlist ? "Loading library..." : "No books found in this view."}
            </p>
          )}
        </div>

        {filteredBooks.length > visibleCount && (
          <div ref={loadMoreRef} className="mt-5 flex justify-center">
            <button
              type="button"
              onClick={() => setVisibleCount((prev) => prev + 36)}
              className="cursor-pointer rounded-full border border-border-subtle bg-bg-secondary/50 px-5 py-2 text-xs font-semibold text-text-primary transition-all hover:border-border-hover hover:bg-bg-secondary"
            >
              Show more ({filteredBooks.length - visibleCount} remaining)
            </button>
          </div>
        )}
      </div>
    </div>
  </div>
);
};
