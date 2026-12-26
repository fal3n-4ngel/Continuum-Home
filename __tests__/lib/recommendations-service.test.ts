// @vitest-environment node
import { describe, it, expect } from "vitest";
import {
  buildExcludedTitleSet,
  buildTastePrompt,
  getActiveIstDate,
  pickFirstUnseenCandidate,
} from "@/lib/services/recommendations.service";
import type { WatchlistItem } from "@/lib/firebase";

const makeItem = (overrides: Partial<WatchlistItem>): WatchlistItem => ({
  id: "id-1",
  title: "Sample",
  type: "movie",
  status: "completed",
  progress: 0,
  totalEpisodes: null,
  rating: 8,
  coverImage: null,
  year: 2020,
  createdAt: 1000,
  updatedAt: 1000,
  ...overrides,
});

describe("recommendations.service", () => {
  it("rolls over IST date at 06:00 IST", () => {
    // 00:15 UTC = 05:45 IST -> previous day
    expect(getActiveIstDate(new Date("2026-12-26T00:15:00Z"))).toBe("2026-12-25");
    // 00:45 UTC = 06:15 IST -> current day
    expect(getActiveIstDate(new Date("2026-12-26T00:45:00Z"))).toBe("2026-12-26");
  });

  it("skips candidates that are already in the library or recently recommended", () => {
    const items: WatchlistItem[] = [
      makeItem({ title: "Mad Max: Fury Road", type: "movie", status: "completed" }),
      makeItem({ title: "Dune: Part Two", type: "movie", status: "plan_to_watch" }),
    ];
    const { excludedSet } = buildExcludedTitleSet(items, "movie", ["Blade Runner 2049"]);

    const picked = pickFirstUnseenCandidate(
      {
        candidates: [
          { title: "Mad Max Fury Road", releaseYear: "2015", synopsis: "s", rationale: "r" },
          { title: "Blade Runner 2049", releaseYear: "2017", synopsis: "s", rationale: "r" },
          { title: "Children of Men", releaseYear: "2006", synopsis: "s2", rationale: "r2" },
        ],
      },
      excludedSet
    );

    expect(picked?.title).toBe("Children of Men");
    expect(picked?.releaseYear).toBe("2006");
  });

  it("returns null when all candidates are already seen", () => {
    const items: WatchlistItem[] = [
      makeItem({ title: "Inception", type: "movie", status: "completed" }),
    ];
    const { excludedSet } = buildExcludedTitleSet(items, "movie", []);

    const picked = pickFirstUnseenCandidate(
      { candidates: [{ title: "Inception", releaseYear: "2010", synopsis: "s", rationale: "r" }] },
      excludedSet
    );
    expect(picked).toBeNull();
  });

  it("includes top-rated favorites and dropped titles in taste prompt", () => {
    const items: WatchlistItem[] = [
      makeItem({ title: "Arrival", type: "movie", status: "completed", rating: 10 }),
      makeItem({ title: "Bad Movie", type: "movie", status: "dropped", rating: 2 }),
      makeItem({ title: "One Piece", type: "anime", status: "watching", rating: null }),
    ];
    const prompt = buildTastePrompt(items, "movie", ["Arrival", "Bad Movie"]);
    expect(prompt).toContain("Arrival");
    expect(prompt).toContain("Bad Movie");
    expect(prompt).not.toContain("One Piece");
  });
});
