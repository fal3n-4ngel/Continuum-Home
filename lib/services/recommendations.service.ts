import type { DailyRecommendation, WatchlistItem } from "@/lib/firebase";
import { executeGroqJson } from "@/lib/integrations";

export const RECOMMENDATION_TYPES = ["movie", "show", "anime", "book", "manga"] as const;
export type RecommendationType = (typeof RECOMMENDATION_TYPES)[number];

export const VALID_RECOMMENDATION_TYPES: Record<string, RecommendationType> = {
  movie: "movie",
  show: "show",
  anime: "anime",
  book: "book",
  manga: "manga",
};

/**
 * Active IST recommendation date (rolls over at 06:00 IST so late-night
 * sessions and the morning cron share the exact same date key).
 */
export function getActiveIstDate(now = new Date()): string {
  const istOffset = 5.5 * 60 * 60 * 1000;
  const nowIst = new Date(now.getTime() + istOffset);
  if (nowIst.getUTCHours() < 6) {
    nowIst.setUTCDate(nowIst.getUTCDate() - 1);
  }
  const yyyy = nowIst.getUTCFullYear();
  const mm = String(nowIst.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(nowIst.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function normalizeRecTitle(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

export interface CandidatePick {
  title: string;
  author?: string;
  releaseYear?: string;
  synopsis: string;
  rationale: string;
}

export function buildExcludedTitleSet(
  allItems: WatchlistItem[],
  type: RecommendationType,
  recentRecTitles: string[]
): { excludedSet: Set<string>; excludedSample: string[] } {
  const excludedSet = new Set<string>();
  const excludedSample: string[] = [];

  const addTitle = (t: string) => {
    const trimmed = t.trim();
    if (!trimmed) return;
    const norm = normalizeRecTitle(trimmed);
    if (norm && !excludedSet.has(norm)) {
      excludedSet.add(norm);
      excludedSample.push(trimmed);
    }
  };

  for (const item of allItems) {
    if (item.type === type) {
      addTitle(item.title);
    }
  }
  for (const recTitle of recentRecTitles) {
    addTitle(recTitle);
  }

  return { excludedSet, excludedSample };
}

export function buildTastePrompt(
  allItems: WatchlistItem[],
  type: RecommendationType,
  excludedSample: string[]
): string {
  const scoped = allItems.filter((i) => i.type === type);

  const favorites = scoped
    .filter((i) => i.status === "completed" && (i.rating ?? 0) >= 7)
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.completedAt ?? b.updatedAt) - (a.completedAt ?? a.updatedAt))
    .slice(0, 12)
    .map((i) => ({ title: i.title, rating: i.rating, year: i.year }));

  const recentlyCompleted = scoped
    .filter((i) => i.status === "completed")
    .sort((a, b) => (b.completedAt ?? b.updatedAt) - (a.completedAt ?? a.updatedAt))
    .slice(0, 10)
    .map((i) => ({ title: i.title, rating: i.rating }));

  const active = scoped
    .filter((i) => i.status === "watching")
    .slice(0, 8)
    .map((i) => i.title);

  const planned = scoped
    .filter((i) => i.status === "plan_to_watch")
    .slice(0, 12)
    .map((i) => i.title);

  const dropped = scoped
    .filter((i) => i.status === "dropped")
    .slice(0, 10)
    .map((i) => i.title);

  const typeLabel =
    type === "manga" ? "manga or manhwa" : type === "show" ? "TV show" : type;
  const actionVerb = type === "book" || type === "manga" ? "read" : "watch";
  const authorLine =
    type === "book" || type === "manga"
      ? `- "author": Author or mangaka name`
      : "";

  const exclusions = excludedSample.slice(0, 120);

  return `
You are an expert ${typeLabel} curator. Analyze the user's actual taste profile below:
- Top-rated favorites: ${JSON.stringify(favorites)}
- Recently completed: ${JSON.stringify(recentlyCompleted)}
- Currently ${type === "book" || type === "manga" ? "reading" : "watching"}: ${JSON.stringify(active)}
- Planned queue: ${JSON.stringify(planned)}
- Dropped (avoid similar tone/pacing/tropes): ${JSON.stringify(dropped)}

Recommend 3 distinct, high-quality ${typeLabel} candidates they should ${actionVerb} next.
STRICT CONSTRAINT: None of the 3 candidates may be in this already-seen/queued/recently-suggested list: ${JSON.stringify(exclusions)}.
Favor titles that match the themes and quality of their top-rated favorites while offering fresh variety.

Return ONLY a valid JSON object with a "candidates" array of 3 objects, each having:
- "title": Official ${typeLabel} title
${authorLine}
- "releaseYear": Release or publication year (as a string)
- "synopsis": A concise 2-3 sentence engaging synopsis
- "rationale": A 1-2 sentence explanation tying it specifically to their favorites/recent history

Return no markdown fences or extra commentary—just the raw JSON object.
`.trim();
}

export function pickFirstUnseenCandidate(
  groqResult: unknown,
  excludedSet: Set<string>
): CandidatePick | null {
  if (!groqResult || typeof groqResult !== "object") return null;
  const obj = groqResult as Record<string, unknown>;
  const rawList = Array.isArray(obj.candidates)
    ? obj.candidates
    : typeof obj.title === "string"
    ? [obj]
    : [];

  for (const item of rawList) {
    if (!item || typeof item !== "object") continue;
    const c = item as Record<string, unknown>;
    const title = typeof c.title === "string" ? c.title.trim() : "";
    if (!title) continue;
    const norm = normalizeRecTitle(title);
    if (!norm || excludedSet.has(norm)) continue;

    return {
      title,
      author: typeof c.author === "string" ? c.author.trim() : "",
      releaseYear:
        typeof c.releaseYear === "string" || typeof c.releaseYear === "number"
          ? String(c.releaseYear).trim()
          : "",
      synopsis: typeof c.synopsis === "string" ? c.synopsis.trim() : "",
      rationale: typeof c.rationale === "string" ? c.rationale.trim() : "",
    };
  }

  return null;
}

export async function enrichRecommendationMedia(
  type: RecommendationType,
  title: string,
  releaseYear: string
): Promise<{ coverImage: string | null; score: string | null }> {
  let coverImage: string | null = null;
  let score: string | null = null;
  if (!title) return { coverImage, score };

  if (type === "book") {
    try {
      const url = new URL("https://openlibrary.org/search.json");
      url.searchParams.set("q", title);
      url.searchParams.set("limit", "1");
      const res = await fetch(url.toString(), { signal: AbortSignal.timeout(4000) });
      if (res.ok) {
        const data = await res.json();
        const doc = data.docs?.[0];
        if (doc?.cover_i && Number.isInteger(doc.cover_i)) {
          coverImage = `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`;
        }
      }
    } catch (e) {
      console.error("[recommendations] OpenLibrary fetch failed:", e);
    }
    return { coverImage, score };
  }

  if (type === "anime" || type === "manga") {
    try {
      const aniType = type === "manga" ? "MANGA" : "ANIME";
      const res = await fetch("https://graphql.anilist.co", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: `query ($search: String) { Media(search: $search, type: ${aniType}) { coverImage { large } averageScore } }`,
          variables: { search: title },
        }),
        signal: AbortSignal.timeout(4000),
      });
      if (res.ok) {
        const data = await res.json();
        const media = data?.data?.Media;
        if (typeof media?.coverImage?.large === "string") {
          coverImage = media.coverImage.large;
        }
        if (typeof media?.averageScore === "number" && media.averageScore > 0) {
          score = (media.averageScore / 10).toFixed(1);
        }
      }
    } catch (e) {
      console.error("[recommendations] AniList fetch failed:", e);
    }
    return { coverImage, score };
  }

  const omdbKey = process.env.OMDB_API_KEY;
  if (omdbKey) {
    try {
      const url = new URL("https://www.omdbapi.com/");
      url.searchParams.set("t", title);
      url.searchParams.set("type", type === "show" ? "series" : "movie");
      if (releaseYear) url.searchParams.set("y", releaseYear);
      url.searchParams.set("apikey", omdbKey);
      const res = await fetch(url.toString(), { signal: AbortSignal.timeout(4000) });
      if (res.ok) {
        const data = await res.json();
        if (data.Poster && data.Poster !== "N/A") coverImage = data.Poster;
        if (data.imdbRating && data.imdbRating !== "N/A") score = data.imdbRating;
      }
    } catch (e) {
      console.error("[recommendations] OMDb fetch failed:", e);
    }
  }

  if (type === "show" && !coverImage) {
    try {
      const url = new URL("https://api.tvmaze.com/singlesearch/shows");
      url.searchParams.set("q", title);
      const res = await fetch(url.toString(), { signal: AbortSignal.timeout(4000) });
      if (res.ok) {
        const data = await res.json();
        if (data.image?.medium) coverImage = data.image.medium;
        if (!score && data.rating?.average) score = String(data.rating.average);
      }
    } catch (e) {
      console.error("[recommendations] TVMaze fetch failed:", e);
    }
  }

  return { coverImage, score };
}

export async function generateDailyRecommendationPayload(params: {
  type: RecommendationType;
  dateStr: string;
  allItems: WatchlistItem[];
  recentRecTitles: string[];
}): Promise<DailyRecommendation | null> {
  const { type, dateStr, allItems, recentRecTitles } = params;
  const { excludedSet, excludedSample } = buildExcludedTitleSet(allItems, type, recentRecTitles);
  const prompt = buildTastePrompt(allItems, type, excludedSample);

  const groqResult = await executeGroqJson(prompt);
  const picked = pickFirstUnseenCandidate(groqResult, excludedSet);
  if (!picked) {
    return null;
  }

  const { coverImage, score } = await enrichRecommendationMedia(
    type,
    picked.title,
    picked.releaseYear || ""
  );

  return {
    type,
    title: picked.title,
    releaseYear: picked.releaseYear || "",
    author: picked.author || "",
    synopsis: picked.synopsis,
    rationale: picked.rationale,
    coverImage,
    score,
    isLogged: false,
    date: dateStr,
  };
}
