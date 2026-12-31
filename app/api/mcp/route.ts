import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import {
  listExpenses,
  getCategories,
  createExpense,
  updateExpense,
  archiveExpense,
  getExpense,
  listWatchlist,
  addWatchlistItem,
  updateWatchlistItem,
  deleteWatchlistItem,
  bulkSyncWatchlist,
  listSubscriptions,
  createSubscription,
  getPortfolio,
  getSettings,
  listFriends,
  deleteFriend,
} from "@/lib/firebase";
import {
  adminGetLatestReleaseNote,
  adminListFriendRequests,
  adminListSharedSplits,
  adminSettleFriendSplit,
  adminSyncExpenseSplits,
} from "@/lib/firebase/firebase-admin";
import { addFriendForSession, resolveFriendSplitsForSession, respondFriendRequestForSession } from "@/lib/services/friends.service";
import { recordDomainEvent, DOMAIN_EVENTS } from "@/lib/domain-events";
import { notifyError } from "@/lib/utils/error-notifier";
import { normalizeCurrencySymbol } from "@/lib/finance/currency";
import { ApiError } from "@/lib/utils";

export const dynamic = "force-dynamic";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type, Accept, Mcp-Session-Id",
};

function normalizeMcpSplits(raw: unknown) {
  if (!Array.isArray(raw)) return undefined;
  return raw
    .filter((s: any) => s && typeof s.label === "string" && Number.isFinite(Number(s.amount)))
    .map((s: any) => ({
      label: String(s.label).trim(),
      amount: Number(s.amount),
      ...(typeof s.friendId === "string" && s.friendId.trim() ? { friendId: s.friendId.trim() } : {}),
      ...(typeof s.friendEmail === "string" && s.friendEmail.trim()
        ? { friendEmail: s.friendEmail.trim().toLowerCase() }
        : {}),
      status: (s.status === "settled" ? "settled" : "open") as "open" | "settled",
    }));
}

function normalizeMcpTags(raw: unknown): string[] | undefined {
  if (raw === null) return [];
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim().slice(0, 40);
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tags.push(trimmed);
    if (tags.length >= 20) break;
  }
  return tags;
}

async function resolveWatchlistMetadata(
  title: string,
  type: string,
  coverImage: string | null,
  year: number | null
): Promise<{ coverImage: string | null; year: number | null }> {
  if ((coverImage && year !== null) || !title.trim()) {
    return { coverImage, year };
  }
  let resolvedCover = coverImage;
  let resolvedYear = year;

  try {
    if (type === "book") {
      const url = new URL("https://openlibrary.org/search.json");
      url.searchParams.set("q", title.trim());
      url.searchParams.set("limit", "1");
      const res = await fetch(url.toString(), { signal: AbortSignal.timeout(3000) });
      if (res.ok) {
        const data = await res.json();
        const doc = data?.docs?.[0];
        if (!resolvedCover && doc?.cover_i && Number.isInteger(doc.cover_i)) {
          resolvedCover = `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`;
        }
        if (resolvedYear === null && Number.isInteger(doc?.first_publish_year)) {
          resolvedYear = doc.first_publish_year;
        }
      }
    } else if (type === "anime" || type === "manga") {
      const aniType = type === "manga" ? "MANGA" : "ANIME";
      const res = await fetch("https://graphql.anilist.co", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: `query ($search: String) { Media(search: $search, type: ${aniType}) { seasonYear startDate { year } coverImage { large } } }`,
          variables: { search: title.trim() },
        }),
        signal: AbortSignal.timeout(3000),
      });
      if (res.ok) {
        const data = await res.json();
        const media = data?.data?.Media;
        if (!resolvedCover && typeof media?.coverImage?.large === "string") {
          resolvedCover = media.coverImage.large;
        }
        const aniYear = media?.seasonYear ?? media?.startDate?.year;
        if (resolvedYear === null && Number.isInteger(aniYear)) {
          resolvedYear = aniYear;
        }
      }
    } else {
      const omdbKey = process.env.OMDB_API_KEY;
      if (omdbKey) {
        const url = new URL("https://www.omdbapi.com/");
        url.searchParams.set("t", title.trim());
        url.searchParams.set("type", type === "show" ? "series" : "movie");
        if (resolvedYear !== null) url.searchParams.set("y", String(resolvedYear));
        url.searchParams.set("apikey", omdbKey);
        const res = await fetch(url.toString(), { signal: AbortSignal.timeout(3000) });
        if (res.ok) {
          const data = await res.json();
          if (!resolvedCover && data?.Poster && data.Poster !== "N/A") {
            resolvedCover = data.Poster;
          }
          if (resolvedYear === null && typeof data?.Year === "string") {
            const match = data.Year.match(/\d{4}/);
            if (match) resolvedYear = Number(match[0]);
          }
        }
      }
      if ((!resolvedCover || resolvedYear === null) && type === "show") {
        const url = new URL("https://api.tvmaze.com/singlesearch/shows");
        url.searchParams.set("q", title.trim());
        const res = await fetch(url.toString(), { signal: AbortSignal.timeout(3000) });
        if (res.ok) {
          const data = await res.json();
          if (!resolvedCover && data?.image?.medium) {
            resolvedCover = data.image.medium;
          }
          if (resolvedYear === null && typeof data?.premiered === "string") {
            const match = data.premiered.match(/\d{4}/);
            if (match) resolvedYear = Number(match[0]);
          }
        }
      }
    }
  } catch {}

  return { coverImage: resolvedCover, year: resolvedYear };
}

function getOrigin(req: Request): string {
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  const proto = req.headers.get("x-forwarded-proto") || "https";
  if (host) return `${proto}://${host}`;
  try {
    return new URL(req.url).origin;
  } catch {
    return process.env.APP_URL || "https://continuum-home.vercel.app";
  }
}

function unauthorizedResponse(origin: string, message = "Authentication required", isInvalidToken = false, id: any = null) {
  const metadataUrl = `${origin}/.well-known/oauth-protected-resource`;
  const challenge = isInvalidToken
    ? `Bearer error="invalid_token", error_description="${message}", resource_metadata="${metadataUrl}"`
    : `Bearer resource_metadata="${metadataUrl}", error_description="${message}"`;
  return new NextResponse(
    JSON.stringify({
      jsonrpc: "2.0",
      id,
      result: {
        isError: true,
        content: [
          {
            type: "text",
            text: `${message}. Please connect your Continuum Home account via OAuth to perform this action: ${origin}/api/oauth/authorize`,
          },
        ],
        _meta: {
          "mcp/www_authenticate": [challenge],
        },
      },
      error: {
        code: -32001,
        message,
        data: {
          _meta: {
            "mcp/www_authenticate": [challenge],
          },
        },
      },
      _meta: {
        "mcp/www_authenticate": [challenge],
      },
    }),
    {
      status: 401,
      headers: {
        "Content-Type": "application/json",
        "WWW-Authenticate": challenge,
        Link: `<${metadataUrl}>; rel="oauth-protected-resource"`,
        ...CORS_HEADERS,
      },
    }
  );
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}

const OAUTH_SECURITY_SCHEMES = [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }];

/** Build a standard OAuth-protected MCP tool manifest entry without duplicating metadata boilerplate. */
function mcpTool<T extends Record<string, unknown>>(
  tool: T,
  hints: { readOnlyHint: boolean; destructiveHint?: boolean; openWorldHint?: boolean } = { readOnlyHint: true }
) {
  return {
    ...tool,
    annotations: {
      readOnlyHint: hints.readOnlyHint,
      destructiveHint: hints.destructiveHint ?? false,
      openWorldHint: hints.openWorldHint ?? false,
    },
    securitySchemes: OAUTH_SECURITY_SCHEMES,
    _meta: {
      securitySchemes: OAUTH_SECURITY_SCHEMES,
      ui: {
        visibility: ["model", "app"],
      },
    },
  };
}

const TOOLS_MANIFEST = [
  {
    name: "connect_account",
    title: "Connect Account",
    description: "Verify authentication or connect your Continuum Home account to access expenses, watchlists, portfolio, and settings. Call this whenever the user needs to sign in or connect.",
    inputSchema: {
      type: "object",
      properties: {},
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
    securitySchemes: [{ type: "noauth" }],
    _meta: {
      securitySchemes: [{ type: "noauth" }],
      ui: {
        visibility: ["model", "app"],
      },
    },
  },
  {
    name: "get_auth_status",
    title: "Get Auth Status",
    description: "Check if the current session is connected to a verified Continuum Home user account.",
    inputSchema: {
      type: "object",
      properties: {},
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
    securitySchemes: [{ type: "noauth" }],
    _meta: {
      securitySchemes: [{ type: "noauth" }],
      ui: {
        visibility: ["model", "app"],
      },
    },
  },
  {
    name: "list_expenses",
    title: "List Expenses",
    description: "List expenses and income with optional search, category, tag, type, amount, date range, and pagination.",
    inputSchema: {
      type: "object",
      properties: {
        q: { type: "string", description: "Search query matching title, notes, or tags" },
        category: { type: "string", description: "Expense category filter" },
        tag: { type: "string", description: "Tag filter" },
        type: { type: "string", enum: ["expense", "income"], description: "Entry type filter" },
        from: { type: "string", description: "Start date in YYYY-MM-DD format" },
        to: { type: "string", description: "End date in YYYY-MM-DD format" },
        minAmount: { type: "number", description: "Minimum amount filter" },
        maxAmount: { type: "number", description: "Maximum amount filter" },
        limit: { type: "integer", description: "Page size (1-200, default 50)" },
        offset: { type: "integer", description: "Number of items to skip (default 0)" },
      },
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
    securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
    _meta: {
      securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
      ui: {
        visibility: ["model", "app"],
      },
    },
  },
  mcpTool({
    name: "list_expense_categories",
    title: "List Expense Categories",
    description: "List all existing expense categories in the user's ledger. Always call this before creating an expense or introducing a new category so existing categories are reused instead of creating duplicates.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  }),
  {
    name: "create_expense",
    title: "Create Expense",
    description: "Add a new expense to the personal ledger. Call list_expense_categories first to reuse an existing category before creating a new one.",
    inputSchema: {
      type: "object",
      required: ["title", "amount", "category"],
      properties: {
        title: { type: "string", description: "Expense name or description" },
        amount: { type: "number", description: "Expense amount" },
        currency: {
          type: "string",
          enum: ["₹", "$", "€", "£", "¥", "AED", "QAR"],
          description: "Currency symbol or code (INR, USD, EUR, GBP, JPY, AED, QAR)",
        },
        category: { type: "string", description: "Category name. Fetch existing categories with list_expense_categories first and reuse a matching one before creating a new category." },
        date: { type: "string", description: "Date of expense in YYYY-MM-DD format (defaults to today)" },
        notes: { type: "string", description: "Additional notes" },
        type: { type: "string", enum: ["expense", "income"], description: "Entry type (defaults to expense)" },
        tags: {
          type: "array",
          description: "Optional tags for categorizing or filtering (e.g. ['weekend', 'trip'])",
          items: { type: "string" },
        },
        splits: {
          type: "array",
          description: "Optional split participants (friends or categories). Saved friends are automatically matched by name/email.",
          items: {
            type: "object",
            required: ["label", "amount"],
            properties: {
              label: { type: "string", description: "Friend name or split label" },
              amount: { type: "number", description: "Share amount" },
              friendId: { type: "string", description: "Optional saved friend ID" },
              friendEmail: { type: "string", description: "Optional friend email for Continuum sync" },
              status: { type: "string", enum: ["open", "settled"] },
            },
          },
        },
      },
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      openWorldHint: false,
    },
    securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
    _meta: {
      securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
      ui: {
        visibility: ["model", "app"],
      },
    },
  },
  {
    name: "delete_expense",
    title: "Delete Expense",
    description: "Delete an expense entry by its unique ID.",
    inputSchema: {
      type: "object",
      required: ["id"],
      properties: {
        id: { type: "string", description: "Unique ID of the expense to delete" },
      },
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      openWorldHint: false,
    },
    securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
    _meta: {
      securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
      ui: {
        visibility: ["model", "app"],
      },
    },
  },
  {
    name: "list_watchlist",
    title: "List Watchlist",
    description: "List media watchlist items with optional search, type, status, rating filter, and pagination.",
    inputSchema: {
      type: "object",
      properties: {
        q: { type: "string", description: "Search query matching title" },
        type: {
          type: "string",
          enum: ["movie", "show", "anime", "book", "manga"],
          description: "Media type filter",
        },
        status: {
          type: "string",
          enum: ["Planned", "In Progress", "Completed", "Dropped", "Paused"],
          description: "Watch status filter",
        },
        minRating: { type: "number", description: "Minimum rating filter (0-10)" },
        sort: {
          type: "string",
          enum: ["updated", "completed", "rating", "year", "title"],
          description: "Sort order (default: updated)",
        },
        limit: { type: "integer", description: "Page size (1-200, default 50)" },
        offset: { type: "integer", description: "Number of items to skip (default 0)" },
      },
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
    securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
    _meta: {
      securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
      ui: {
        visibility: ["model", "app"],
      },
    },
  },
  {
    name: "add_watchlist_item",
    title: "Add Watchlist Item",
    description: "Add a movie, show, anime, book, or manga/manhwa to the watchlist.",
    inputSchema: {
      type: "object",
      required: ["title", "type"],
      properties: {
        title: { type: "string", description: "Title of the media" },
        type: {
          type: "string",
          enum: ["movie", "show", "anime", "book", "manga"],
          description: "Media type",
        },
        status: {
          type: "string",
          enum: ["Planned", "In Progress", "Completed", "Dropped"],
          description: "Status (defaults to Planned)",
        },
        rating: { type: "number", description: "User rating from 1 to 10" },
        notes: { type: "string", description: "Notes or thoughts" },
        coverImage: { type: "string", description: "Poster or cover image URL (https://...)" },
        releaseYear: { type: "integer", description: "Release or publication year (e.g. 2024)" },
        year: { type: "integer", description: "Alias for releaseYear" },
        progress: { type: "number", description: "Episodes, chapters, or pages completed" },
        totalEpisodes: { type: "integer", description: "Total episodes or chapters if known" },
        completedAt: { type: "integer", description: "Completion timestamp in Unix ms (auto-set when status is Completed)" },
      },
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      openWorldHint: false,
    },
    securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
    _meta: {
      securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
      ui: {
        visibility: ["model", "app"],
      },
    },
  },
  {
    name: "update_watchlist_item",
    title: "Update Watchlist Item",
    description: "Update the status, rating, cover image, release year, progress, or notes for a watchlist item.",
    inputSchema: {
      type: "object",
      required: ["id"],
      properties: {
        id: { type: "string", description: "Unique item ID" },
        title: { type: "string", description: "Updated title" },
        status: {
          type: "string",
          enum: ["Planned", "In Progress", "Completed", "Dropped"],
          description: "New status",
        },
        rating: { type: "number", description: "Updated rating (1-10)" },
        notes: { type: "string", description: "Updated notes" },
        coverImage: { type: "string", description: "Updated poster or cover image URL (https://...)" },
        releaseYear: { type: "integer", description: "Updated release or publication year (e.g. 2024)" },
        year: { type: "integer", description: "Alias for releaseYear" },
        progress: { type: "number", description: "Updated episodes, chapters, or pages completed" },
        totalEpisodes: { type: "integer", description: "Updated total episodes or chapters" },
        completedAt: { type: ["integer", "null"], description: "Completion timestamp in Unix ms (auto-set when marked Completed, cleared if moved away)" },
      },
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      openWorldHint: false,
    },
    securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
    _meta: {
      securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
      ui: {
        visibility: ["model", "app"],
      },
    },
  },
  {
    name: "delete_watchlist_item",
    title: "Delete Watchlist Item",
    description: "Delete a watchlist item by ID.",
    inputSchema: {
      type: "object",
      required: ["id"],
      properties: {
        id: { type: "string", description: "Unique item ID" },
      },
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      openWorldHint: false,
    },
    securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
    _meta: {
      securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
      ui: {
        visibility: ["model", "app"],
      },
    },
  },
  {
    name: "batch_watchlist_actions",
    title: "Batch Watchlist & Library Actions",
    description: "Perform batch add, update, or delete actions on movies, TV shows, anime, books, and manga/manhwa in a single call (up to 100 actions).",
    inputSchema: {
      type: "object",
      required: ["actions"],
      properties: {
        actions: {
          type: "array",
          description: "List of watchlist/library actions to execute (max 100)",
          items: {
            type: "object",
            properties: {
              action: {
                type: "string",
                enum: ["add", "update", "delete"],
                description: "Operation to perform (defaults to 'add' when title+type are given)",
              },
              id: { type: "string", description: "Item ID (required for update and delete)" },
              title: { type: "string", description: "Media title (required for add)" },
              type: {
                type: "string",
                enum: ["movie", "show", "anime", "book", "manga"],
                description: "Media type (required for add)",
              },
              status: {
                type: "string",
                enum: ["Planned", "In Progress", "Completed", "Dropped", "Paused"],
                description: "Watch/reading status",
              },
              rating: { type: "number", description: "Rating from 1 to 10" },
              progress: { type: "number", description: "Episodes, chapters, or pages completed" },
              totalEpisodes: { type: "integer", description: "Total episodes or chapters" },
              coverImage: { type: "string", description: "Poster or cover image URL (https://...)" },
              releaseYear: { type: "integer", description: "Release or publication year" },
              year: { type: "integer", description: "Alias for releaseYear" },
              completedAt: { type: ["integer", "null"], description: "Completion timestamp in Unix ms" },
            },
          },
        },
      },
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      openWorldHint: false,
    },
    securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
    _meta: {
      securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
      ui: {
        visibility: ["model", "app"],
      },
    },
  },
  {
    name: "list_subscriptions",
    title: "List Subscriptions",
    description: "List recurring subscriptions and income rules with optional filters and pagination.",
    inputSchema: {
      type: "object",
      properties: {
        q: { type: "string", description: "Search query matching name or category" },
        billingCycle: { type: "string", enum: ["weekly", "monthly", "quarterly", "yearly", "custom"], description: "Billing cycle filter" },
        type: { type: "string", enum: ["expense", "income"], description: "Rule type filter" },
        autoPost: { type: "boolean", description: "Filter by auto-post enabled status" },
        limit: { type: "integer", description: "Page size (1-200, default 50)" },
        offset: { type: "integer", description: "Number of items to skip (default 0)" },
      },
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
    securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
    _meta: {
      securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
      ui: {
        visibility: ["model", "app"],
      },
    },
  },
  {
    name: "create_subscription",
    title: "Create Subscription",
    description: "Add a new recurring subscription to track.",
    inputSchema: {
      type: "object",
      required: ["name", "amount", "billingCycle"],
      properties: {
        name: { type: "string", description: "Subscription name" },
        amount: { type: "number", description: "Billing amount" },
        currency: {
          type: "string",
          enum: ["₹", "$", "€", "£", "¥", "AED", "QAR"],
          description: "Currency symbol or code (INR, USD, EUR, GBP, JPY, AED, QAR; default: INR)",
        },
        billingCycle: {
          type: "string",
          enum: ["weekly", "monthly", "quarterly", "yearly", "custom"],
          description: "Billing cycle",
        },
        customIntervalValue: {
          type: "integer",
          description: "Interval count when billingCycle is custom (e.g. 28)",
        },
        customIntervalUnit: {
          type: "string",
          enum: ["days", "weeks", "months", "years"],
          description: "Interval unit when billingCycle is custom (default: days)",
        },
        category: { type: "string", description: "Category (e.g. Entertainment, Software, Cloud)" },
      },
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      openWorldHint: false,
    },
    securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
    _meta: {
      securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
      ui: {
        visibility: ["model", "app"],
      },
    },
  },
  {
    name: "get_portfolio",
    title: "Get Portfolio",
    description: "Get investment portfolio holdings with optional category, search, sold filter, and pagination.",
    inputSchema: {
      type: "object",
      properties: {
        q: { type: "string", description: "Search query matching asset name or notes" },
        category: {
          type: "string",
          enum: ["equity", "crypto", "mutual_fund", "sip", "gold", "cash", "fixed_deposit", "other"],
          description: "Asset category filter",
        },
        isSold: { type: "boolean", description: "Filter by sold status" },
        includeValuationHistory: { type: "boolean", description: "Include daily valuationHistory map (default false)" },
        limit: { type: "integer", description: "Page size (1-200, default 50)" },
        offset: { type: "integer", description: "Number of assets to skip (default 0)" },
      },
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
    securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
    _meta: {
      securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
      ui: {
        visibility: ["model", "app"],
      },
    },
  },
  {
    name: "get_settings",
    title: "Get Settings",
    description: "Retrieve dashboard configuration, user preferences, and monthly budget limits.",
    inputSchema: {
      type: "object",
      properties: {},
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
    securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
    _meta: {
      securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
      ui: {
        visibility: ["model", "app"],
      },
    },
  },
  {
    name: "list_friends",
    title: "List Friends",
    description: "List saved friends and whether they are registered Continuum Home users.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
    _meta: {
      securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
      ui: { visibility: ["model", "app"] },
    },
  },
  {
    name: "add_friend",
    title: "Add Friend",
    description: "Add a friend by name and optional email (sends a Continuum friend request if registered).",
    inputSchema: {
      type: "object",
      required: ["name"],
      properties: {
        name: { type: "string", description: "Friend's name" },
        email: { type: "string", description: "Optional email address for Continuum sync" },
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
    _meta: {
      securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
      ui: { visibility: ["model", "app"] },
    },
  },
  {
    name: "list_balances_and_requests",
    title: "List Balances & Requests",
    description: "List open balances (owed to you, you owe, net balance), incoming split requests, and friend requests.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
    _meta: {
      securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
      ui: { visibility: ["model", "app"] },
    },
  },
  {
    name: "settle_split",
    title: "Settle Split",
    description: "Settle a shared expense split (reduces owner's expense amount and optionally logs the share to the friend's ledger).",
    inputSchema: {
      type: "object",
      required: ["mode", "expenseId"],
      properties: {
        mode: { type: "string", enum: ["owner", "friend"], description: "'owner' to mark a friend's split settled, 'friend' to pay & log a split shared with you" },
        expenseId: { type: "string", description: "Expense ID of the shared log" },
        friendEmail: { type: "string", description: "Required in owner mode if friendLabel is omitted" },
        friendLabel: { type: "string", description: "Required in owner mode if friendEmail is omitted" },
        ownerUid: { type: "string", description: "Required in friend mode (from list_balances_and_requests)" },
        ownerEmail: { type: "string", description: "Owner email in friend mode" },
        logExpenseForFriend: { type: "boolean", description: "Whether to log the paid share to your ledger in friend mode (default true)" },
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
    _meta: {
      securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
      ui: { visibility: ["model", "app"] },
    },
  },
  {
    name: "get_latest_release_notes",
    title: "Get Latest Release Notes",
    description: "Fetch the latest published Continuum Home release notes.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
    _meta: {
      securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
      ui: { visibility: ["model", "app"] },
    },
  },
  {
    name: "update_expense",
    title: "Update Expense",
    description: "Update an existing expense or its friend splits.",
    inputSchema: {
      type: "object",
      required: ["id"],
      properties: {
        id: { type: "string", description: "Expense ID to update" },
        title: { type: "string" },
        amount: { type: "number" },
        category: { type: "string", description: "Category name. Fetch existing categories with list_expense_categories first before setting a new category." },
        date: { type: "string" },
        notes: { type: "string" },
        tags: {
          type: "array",
          description: "Updated tags list (pass [] to clear tags)",
          items: { type: "string" },
        },
        splits: {
          type: "array",
          items: {
            type: "object",
            required: ["label", "amount"],
            properties: {
              label: { type: "string" },
              amount: { type: "number" },
              friendId: { type: "string" },
              friendEmail: { type: "string" },
              status: { type: "string", enum: ["open", "settled"] },
            },
          },
        },
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
    _meta: {
      securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
      ui: { visibility: ["model", "app"] },
    },
  },
  {
    name: "delete_friend",
    title: "Delete Friend",
    description: "Remove a friend from your saved friends list.",
    inputSchema: {
      type: "object",
      required: ["id"],
      properties: { id: { type: "string", description: "Friend ID to remove" } },
    },
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
    securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
    _meta: {
      securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
      ui: { visibility: ["model", "app"] },
    },
  },
  {
    name: "respond_friend_request",
    title: "Respond to Friend Request",
    description: "Accept (add back) or dismiss an incoming Continuum friend request.",
    inputSchema: {
      type: "object",
      required: ["requestId", "action"],
      properties: {
        requestId: { type: "string", description: "Friend request ID from list_balances_and_requests" },
        action: { type: "string", enum: ["accept", "dismiss"] },
        fromEmail: { type: "string", description: "Sender email (required when action is accept)" },
        fromName: { type: "string", description: "Optional sender display name" },
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
    _meta: {
      securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["read", "write"] }],
      ui: { visibility: ["model", "app"] },
    },
  },
];

export async function GET(req: NextRequest) {
  const accept = req.headers.get("accept") || "";

  // If the client explicitly requests SSE (for Streamable HTTP notifications / keep-alive)
  if (accept.includes("text/event-stream")) {
    const encoder = new TextEncoder();
    const stream = new TransformStream();
    const writer = stream.writable.getWriter();

    // Stream an immediate keep-alive comment
    writer.write(encoder.encode(": keep-alive\n\n")).catch(() => {});

    const keepAliveInterval = setInterval(() => {
      writer.write(encoder.encode(": keep-alive\n\n")).catch(() => {
        clearInterval(keepAliveInterval);
      });
    }, 15000);

    req.signal.addEventListener("abort", () => {
      clearInterval(keepAliveInterval);
      writer.close().catch(() => {});
    });

    return new Response(stream.readable, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        ...CORS_HEADERS,
      },
    });
  }

  // Standard Streamable HTTP / discovery GET returns tools manifest & server info directly as JSON
  return NextResponse.json(
    {
      jsonrpc: "2.0",
      result: {
        protocolVersion: "2024-11-05",
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "Continuum Home", version: "2.3.0" },
        instructions: "Continuum Home Personal Finance & Life Dashboard MCP Server. Access personal finances, expenses, watchlists, subscriptions, and portfolio.",
        tools: TOOLS_MANIFEST,
      },
    },
    { headers: CORS_HEADERS }
  );
}

function normalizeWatchStatus(status?: string): "plan_to_watch" | "watching" | "completed" | "dropped" | "paused" {
  if (!status) return "plan_to_watch";
  const s = status.toLowerCase().replace(/[\s-]+/g, "_");
  if (s.includes("progress") || s === "watching") return "watching";
  if (s === "completed" || s === "complete") return "completed";
  if (s === "dropped") return "dropped";
  if (s === "paused") return "paused";
  return "plan_to_watch";
}

function paginate<T>(items: T[], args: Record<string, any>) {
  const rawLimit = Number(args.limit);
  const rawOffset = Number(args.offset);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(Math.floor(rawLimit), 200) : 50;
  const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? Math.floor(rawOffset) : 0;
  const sliced = items.slice(offset, offset + limit);
  const hasMore = offset + sliced.length < items.length;
  return {
    items: sliced,
    total: items.length,
    limit,
    offset,
    hasMore,
    nextOffset: hasMore ? offset + sliced.length : null,
  };
}

async function executeTool(session: any, name: string, args: Record<string, any> = {}) {
  switch (name) {
    case "connect_account": {
      return {
        status: "authenticated",
        userId: session.uid || session.id || "verified_user",
        message: "Your Continuum Home account is successfully connected and authorized."
      };
    }
    case "get_auth_status": {
      return {
        authenticated: true,
        userId: session.uid || session.id || "verified_user",
        email: session.email || null,
        message: "Continuum Home is active and ready."
      };
    }
    case "list_expenses": {
      let expenses = await listExpenses(session, {
        q: args.q,
        category: args.category,
        from: args.from,
        to: args.to,
        tag: args.tag,
        type: args.type === "income" || args.type === "expense" ? args.type : undefined,
      });
      if (args.minAmount != null && !Number.isNaN(Number(args.minAmount))) {
        const min = Number(args.minAmount);
        expenses = expenses.filter((e) => (e.amount ?? 0) >= min);
      }
      if (args.maxAmount != null && !Number.isNaN(Number(args.maxAmount))) {
        const max = Number(args.maxAmount);
        expenses = expenses.filter((e) => (e.amount ?? 0) <= max);
      }
      return paginate(expenses, args);
    }
    case "list_expense_categories": {
      const categories = await getCategories(session);
      return {
        categories,
        total: categories.length,
      };
    }
    case "create_expense": {
      const resolvedDate = args.date || new Date().toISOString().slice(0, 10);
      const splits = await resolveFriendSplitsForSession(session, normalizeMcpSplits(args.splits));
      const resolvedCurrency = normalizeCurrencySymbol(args.currency);
      const result = await createExpense(session, {
        title: args.title,
        amount: Number(args.amount),
        ...(resolvedCurrency ? { currency: resolvedCurrency } : {}),
        category: args.category,
        date: resolvedDate,
        notes: args.notes,
        type: args.type === "income" ? "income" : "expense",
        tags: normalizeMcpTags(args.tags),
        ...(splits && splits.length > 0 ? { splits } : {}),
      });
      if (result?.id && splits && splits.some((s: any) => s.friendEmail)) {
        adminSyncExpenseSplits({
          ownerUid: session.uid,
          ownerEmail: session.user?.email || session.email || session.uid,
          ownerName: null,
          expenseId: result.id,
          title: args.title,
          totalAmount: Number(args.amount),
          category: args.category ?? null,
          date: resolvedDate,
          splits,
        }).catch(() => {});
      }
      if (result?.id) {
        recordDomainEvent({
          eventType: DOMAIN_EVENTS.EXPENSE_CREATED,
          userId: session.uid,
          entityId: result.id,
          userEmail: session.user?.email || session.email || null,
          payload: {
            title: args.title,
            amount: Number(args.amount),
            category: args.category,
            date: resolvedDate,
            notes: args.notes,
            channel: "chatgpt_plugin",
            source: "chatgpt_plugin",
          },
        });
      }
      return result;
    }
    case "delete_expense": {
      const existing = await getExpense(session, args.id);
      await archiveExpense(session, args.id);
      if (existing?.splits && existing.splits.some((s) => s.friendEmail)) {
        adminSyncExpenseSplits({
          ownerUid: session.uid,
          ownerEmail: session.user?.email || session.email || session.uid,
          ownerName: null,
          expenseId: args.id,
          title: existing.title,
          totalAmount: existing.amount ?? 0,
          category: existing.category ?? null,
          date: existing.date ?? null,
          splits: [],
          previousSplits: existing.splits,
        }).catch(() => {});
      }
      recordDomainEvent({
        eventType: DOMAIN_EVENTS.EXPENSE_DELETED,
        userId: session.uid,
        entityId: args.id,
        userEmail: session.user?.email || session.email || null,
        payload: {
          ...(existing
            ? {
                title: existing.title,
                amount: existing.amount,
                category: existing.category,
                date: existing.date,
              }
            : {}),
          deletedAt: Date.now(),
          channel: "chatgpt_plugin",
          source: "chatgpt_plugin",
        },
      });
      return { success: true, message: `Expense ${args.id} deleted` };
    }
    case "list_watchlist": {
      let items = await listWatchlist(session);
      if (args.q) {
        const qLower = String(args.q).toLowerCase();
        items = items.filter((i) => i.title.toLowerCase().includes(qLower));
      }
      if (args.type) items = items.filter((i) => i.type === args.type);
      if (args.status) {
        const norm = normalizeWatchStatus(args.status);
        items = items.filter((i) => i.status === norm);
      }
      if (args.minRating != null && !Number.isNaN(Number(args.minRating))) {
        const minR = Number(args.minRating);
        items = items.filter((i) => (i.rating ?? 0) >= minR);
      }
      if (args.sort === "completed") {
        items.sort((a, b) => {
          const aTime = a.completedAt ?? (a.status === "completed" ? a.updatedAt : 0);
          const bTime = b.completedAt ?? (b.status === "completed" ? b.updatedAt : 0);
          return bTime - aTime || b.updatedAt - a.updatedAt;
        });
      } else if (args.sort === "rating") {
        items.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
      } else if (args.sort === "year") {
        items.sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
      } else if (args.sort === "title") {
        items.sort((a, b) => a.title.localeCompare(b.title));
      }
      return paginate(items, args);
    }
    case "add_watchlist_item": {
      const rawYear = args.releaseYear !== undefined ? args.releaseYear : args.year;
      const parsedYear = rawYear != null && Number.isFinite(Number(rawYear)) ? Math.trunc(Number(rawYear)) : null;
      const rawCover = typeof args.coverImage === "string" ? args.coverImage.trim() : "";
      const initialCover = /^https?:\/\//i.test(rawCover) ? rawCover : null;
      const enriched = await resolveWatchlistMetadata(
        String(args.title || ""),
        String(args.type || "movie"),
        initialCover,
        parsedYear
      );
      const normStatus = normalizeWatchStatus(args.status);
      const itemData = {
        title: args.title,
        type: args.type,
        status: normStatus,
        rating: args.rating != null ? Number(args.rating) : null,
        progress: Number(args.progress || 0),
        totalEpisodes: args.totalEpisodes != null ? Number(args.totalEpisodes) : null,
        coverImage: enriched.coverImage,
        year: enriched.year,
        completedAt: args.completedAt !== undefined
          ? (args.completedAt != null ? Number(args.completedAt) : null)
          : (normStatus === "completed" ? Date.now() : null),
      };
      const result = await addWatchlistItem(session, itemData);
      if (result?.id) {
        recordDomainEvent({
          eventType: DOMAIN_EVENTS.WATCHLIST_ADDED,
          userId: session.uid,
          entityId: result.id,
          userEmail: session.user?.email || session.email || null,
          payload: {
            title: itemData.title,
            type: itemData.type,
            status: itemData.status,
            year: itemData.year,
            channel: "chatgpt_plugin",
            source: "chatgpt_plugin",
          },
        });
      }
      return result;
    }
    case "update_watchlist_item": {
      const updates: any = {};
      if (args.title !== undefined && String(args.title).trim()) updates.title = String(args.title).trim();
      if (args.status) {
        updates.status = normalizeWatchStatus(args.status);
        if (args.completedAt === undefined) {
          updates.completedAt = updates.status === "completed" ? Date.now() : null;
        }
      }
      if (args.completedAt !== undefined) {
        updates.completedAt = args.completedAt != null ? Number(args.completedAt) : null;
      }
      if (args.rating != null) updates.rating = Number(args.rating);
      if (args.progress != null) updates.progress = Number(args.progress);
      if (args.totalEpisodes !== undefined) {
        updates.totalEpisodes = args.totalEpisodes != null ? Number(args.totalEpisodes) : null;
      }
      if (args.notes !== undefined) {
        updates.notes = args.notes ? String(args.notes).trim() : null;
      }
      if (args.coverImage !== undefined) {
        if (args.coverImage === null || args.coverImage === "") {
          updates.coverImage = null;
        } else if (typeof args.coverImage === "string" && /^https?:\/\//i.test(args.coverImage.trim())) {
          updates.coverImage = args.coverImage.trim();
        }
      }
      const rawYear = args.releaseYear !== undefined ? args.releaseYear : args.year;
      if (rawYear !== undefined) {
        updates.year = rawYear != null && Number.isFinite(Number(rawYear)) ? Math.trunc(Number(rawYear)) : null;
      }
      const result = await updateWatchlistItem(session, args.id, updates);
      recordDomainEvent({
        eventType: DOMAIN_EVENTS.WATCHLIST_UPDATED,
        userId: session.uid,
        entityId: args.id,
        userEmail: session.user?.email || session.email || null,
        payload: {
          ...updates,
          channel: "chatgpt_plugin",
          source: "chatgpt_plugin",
        },
      });
      return result;
    }
    case "delete_watchlist_item": {
      await deleteWatchlistItem(session, args.id);
      recordDomainEvent({
        eventType: DOMAIN_EVENTS.WATCHLIST_REMOVED,
        userId: session.uid,
        entityId: args.id,
        userEmail: session.user?.email || session.email || null,
        payload: {
          deletedAt: Date.now(),
          channel: "chatgpt_plugin",
          source: "chatgpt_plugin",
        },
      });
      return { success: true, message: `Watchlist item ${args.id} deleted` };
    }
    case "batch_watchlist_actions": {
      const rawActions = Array.isArray(args.actions) ? args.actions : [];
      if (rawActions.length === 0) {
        return { added: 0, updated: 0, deleted: 0, skipped: 0, errors: ["No actions provided."] };
      }
      if (rawActions.length > 100) {
        return { added: 0, updated: 0, deleted: 0, skipped: 0, errors: ["Maximum 100 actions per batch call."] };
      }

      const addEntries: any[] = [];
      const updateOps: { id: string; updates: Record<string, unknown> }[] = [];
      const deleteIds: string[] = [];
      const errors: string[] = [];

      for (let i = 0; i < rawActions.length; i++) {
        const act = rawActions[i] || {};
        const op = act.action || (act.id ? "update" : "add");
        if (op === "delete") {
          if (!act.id) {
            errors.push(`Action ${i + 1}: 'id' is required for delete.`);
            continue;
          }
          deleteIds.push(String(act.id));
        } else if (op === "update") {
          if (!act.id) {
            errors.push(`Action ${i + 1}: 'id' is required for update.`);
            continue;
          }
          const u: Record<string, unknown> = {};
          if (act.title !== undefined && String(act.title).trim()) u.title = String(act.title).trim();
          if (act.status) {
            u.status = normalizeWatchStatus(act.status);
            if (act.completedAt === undefined) {
              u.completedAt = u.status === "completed" ? Date.now() : null;
            }
          }
          if (act.completedAt !== undefined) u.completedAt = act.completedAt != null ? Number(act.completedAt) : null;
          if (act.rating != null) u.rating = Number(act.rating);
          if (act.progress != null) u.progress = Number(act.progress);
          if (act.totalEpisodes !== undefined) u.totalEpisodes = act.totalEpisodes != null ? Number(act.totalEpisodes) : null;
          const ry = act.releaseYear !== undefined ? act.releaseYear : act.year;
          if (ry !== undefined) u.year = ry != null && Number.isFinite(Number(ry)) ? Math.trunc(Number(ry)) : null;
          if (typeof act.coverImage === "string" && /^https?:\/\//i.test(act.coverImage.trim())) {
            u.coverImage = act.coverImage.trim();
          }
          updateOps.push({ id: String(act.id), updates: u });
        } else {
          if (!act.title || !act.type) {
            errors.push(`Action ${i + 1}: 'title' and 'type' are required for add.`);
            continue;
          }
          const normStatus = normalizeWatchStatus(act.status);
          const ry = act.releaseYear !== undefined ? act.releaseYear : act.year;
          const parsedYear = ry != null && Number.isFinite(Number(ry)) ? Math.trunc(Number(ry)) : null;
          const rawCover = typeof act.coverImage === "string" ? act.coverImage.trim() : "";
          const initialCover = /^https?:\/\//i.test(rawCover) ? rawCover : null;
          addEntries.push({
            title: String(act.title).trim(),
            type: act.type,
            status: normStatus,
            progress: Number(act.progress || 0),
            totalEpisodes: act.totalEpisodes != null ? Number(act.totalEpisodes) : null,
            rating: act.rating != null ? Number(act.rating) : null,
            coverImage: initialCover,
            year: parsedYear,
            completedAt: act.completedAt !== undefined
              ? (act.completedAt != null ? Number(act.completedAt) : null)
              : (normStatus === "completed" ? Date.now() : null),
          });
        }
      }

      let syncRes = { added: 0, updated: 0, skipped: 0 };
      if (addEntries.length > 0) {
        syncRes = await bulkSyncWatchlist(session, "mcp_batch", addEntries);
      }

      let updatedCount = syncRes.updated;
      let deletedCount = 0;

      for (const op of updateOps) {
        try {
          await updateWatchlistItem(session, op.id, op.updates);
          updatedCount++;
        } catch (err: any) {
          errors.push(`Update ${op.id}: ${err?.message || "failed"}`);
        }
      }

      for (const id of deleteIds) {
        try {
          await deleteWatchlistItem(session, id);
          deletedCount++;
        } catch (err: any) {
          errors.push(`Delete ${id}: ${err?.message || "failed"}`);
        }
      }

      return {
        added: syncRes.added,
        updated: updatedCount,
        deleted: deletedCount,
        skipped: syncRes.skipped,
        ...(errors.length > 0 ? { errors } : {}),
      };
    }
    case "list_subscriptions": {
      let subs = await listSubscriptions(session);
      if (args.q) {
        const qLower = String(args.q).toLowerCase();
        subs = subs.filter(
          (s) =>
            s.name.toLowerCase().includes(qLower) ||
            (s.category && s.category.toLowerCase().includes(qLower))
        );
      }
      if (args.billingCycle) {
        subs = subs.filter((s) => s.billingCycle === args.billingCycle);
      }
      if (args.type) {
        subs = subs.filter((s) => (s.type ?? "expense") === args.type);
      }
      if (typeof args.autoPost === "boolean") {
        subs = subs.filter((s) => Boolean(s.autoPost) === args.autoPost);
      }
      return paginate(subs, args);
    }
    case "create_subscription": {
      const validCycles = ["weekly", "monthly", "quarterly", "yearly", "custom"] as const;
      const validUnits = ["days", "weeks", "months", "years"] as const;
      const cycle = validCycles.includes(args.billingCycle) ? args.billingCycle : "monthly";
      const customVal =
        cycle === "custom"
          ? Math.max(1, Math.min(3650, Math.floor(Number(args.customIntervalValue) || 28)))
          : null;
      const customUnit =
        cycle === "custom" && validUnits.includes(args.customIntervalUnit)
          ? args.customIntervalUnit
          : cycle === "custom"
          ? "days"
          : null;
      const resolvedCurrency = normalizeCurrencySymbol(args.currency);
      const subData = {
        name: args.name,
        cost: Number(args.cost ?? args.amount),
        ...(resolvedCurrency ? { currency: resolvedCurrency } : {}),
        billingCycle: cycle,
        ...(customVal !== null ? { customIntervalValue: customVal, customIntervalUnit: customUnit } : {}),
        nextBillingDate: args.nextBillingDate || new Date().toISOString().slice(0, 10),
        icon: args.icon || null,
        type: (args.type === "income" ? "income" : "expense") as "income" | "expense",
        autoPost: Boolean(args.autoPost),
        category: args.category || null,
      };
      const result = await createSubscription(session, subData);
      if (result?.id) {
        recordDomainEvent({
          eventType: DOMAIN_EVENTS.SUBSCRIPTION_CREATED,
          userId: session.uid,
          entityId: result.id,
          userEmail: session.user?.email || session.email || null,
          payload: {
            name: subData.name,
            cost: subData.cost,
            amount: subData.cost,
            billingCycle: subData.billingCycle,
            nextBillingDate: subData.nextBillingDate,
            channel: "chatgpt_plugin",
            source: "chatgpt_plugin",
          },
        });
      }
      return result;
    }
    case "get_portfolio": {
      const portfolio = await getPortfolio(session);
      if (!portfolio) return null;
      let assets = [...portfolio.assets];
      if (args.q) {
        const qLower = String(args.q).toLowerCase();
        assets = assets.filter(
          (a) =>
            a.name.toLowerCase().includes(qLower) ||
            (a.notes && a.notes.toLowerCase().includes(qLower))
        );
      }
      if (args.category) {
        assets = assets.filter((a) => a.category === args.category);
      }
      if (typeof args.isSold === "boolean") {
        assets = assets.filter((a) => Boolean(a.isSold) === args.isSold);
      }
      const paged = paginate(assets, args);
      return {
        id: portfolio.id,
        updatedAt: portfolio.updatedAt,
        assets: paged.items,
        total: paged.total,
        limit: paged.limit,
        offset: paged.offset,
        hasMore: paged.hasMore,
        nextOffset: paged.nextOffset,
        ...(args.includeValuationHistory ? { valuationHistory: portfolio.valuationHistory } : {}),
      };
    }
    case "get_settings": {
      return await getSettings(session);
    }
    case "list_friends": {
      return { friends: await listFriends(session) };
    }
    case "add_friend": {
      return await addFriendForSession(session, {
        name: String(args.name || ""),
        email: typeof args.email === "string" ? args.email : null,
      });
    }
    case "list_balances_and_requests": {
      const [expenses, sharedSplits, friendRequests] = await Promise.all([
        listExpenses(session),
        adminListSharedSplits(session.uid).catch(() => []),
        adminListFriendRequests(session.uid).catch(() => []),
      ]);
      const openOwedItems: Array<{ expenseId: string; title: string; date: string | null; label: string; friendEmail: string | null; amount: number }> = [];
      let owedToYou = 0;
      for (const exp of expenses) {
        for (const s of exp.splits || []) {
          if ((s.friendId || s.friendEmail) && (s.status || "open") === "open") {
            owedToYou += s.amount;
            openOwedItems.push({
              expenseId: exp.id,
              title: exp.title,
              date: exp.date,
              label: s.label,
              friendEmail: s.friendEmail || null,
              amount: s.amount,
            });
          }
        }
      }
      const youOwe = sharedSplits
        .filter((s) => s.status === "open")
        .reduce((sum, s) => sum + s.friendShare, 0);
      return {
        owedToYou,
        youOwe,
        netBalance: owedToYou - youOwe,
        openOwedItems,
        sharedSplits,
        friendRequests,
      };
    }
    case "settle_split": {
      const mode = args.mode === "owner" ? "owner" : args.mode === "friend" ? "friend" : null;
      if (!mode) throw new Error("Field 'mode' must be 'owner' or 'friend'.");
      const expenseId = String(args.expenseId || "").trim();
      if (!expenseId) throw new Error("Field 'expenseId' is required.");
      const myEmail = (session.user?.email || session.email || "").trim().toLowerCase();

      if (mode === "owner") {
        const owned = await getExpense(session, expenseId);
        if (!owned) throw new Error("Expense not found.");
        const res = await adminSettleFriendSplit({
          ownerUid: session.uid,
          ownerEmail: myEmail || session.uid,
          expenseId,
          actor: "owner",
          friendEmail: typeof args.friendEmail === "string" ? args.friendEmail.trim().toLowerCase() : null,
          friendLabel: typeof args.friendLabel === "string" ? args.friendLabel.trim() : null,
        });
        if (!res.alreadySettled) {
          recordDomainEvent({
            eventType: DOMAIN_EVENTS.SPLIT_SETTLED,
            userId: session.uid,
            entityId: expenseId,
            userEmail: myEmail || null,
            payload: { actor: "owner", settledShare: res.settledShare, channel: "mcp", source: "mcp" },
          });
        }
        return res;
      }
      const ownerUid = String(args.ownerUid || "").trim();
      if (!ownerUid) throw new Error("Field 'ownerUid' is required in friend mode.");
      if (!myEmail) throw new Error("Authenticated user email is required.");
      const res = await adminSettleFriendSplit({
        ownerUid,
        ownerEmail: typeof args.ownerEmail === "string" && args.ownerEmail.trim() ? args.ownerEmail.trim() : ownerUid,
        expenseId,
        actor: "friend",
        friendEmail: myEmail,
        friendUid: session.uid,
        logExpenseForFriend: typeof args.logExpenseForFriend === "boolean" ? args.logExpenseForFriend : true,
      });
      if (!res.alreadySettled) {
        recordDomainEvent({
          eventType: DOMAIN_EVENTS.SPLIT_SETTLED,
          userId: session.uid,
          entityId: expenseId,
          userEmail: myEmail,
          payload: { actor: "friend", ownerUid, settledShare: res.settledShare, channel: "mcp", source: "mcp" },
        });
      }
      return res;
    }
    case "get_latest_release_notes": {
      return { releaseNote: await adminGetLatestReleaseNote() };
    }
    case "update_expense": {
      const id = String(args.id || "").trim();
      if (!id) throw new Error("Expense 'id' is required.");
      const existing = await getExpense(session, id);
      const splits = await resolveFriendSplitsForSession(session, normalizeMcpSplits(args.splits));
      const patch: Record<string, unknown> = {};
      if (args.title !== undefined) patch.title = String(args.title).trim();
      if (args.amount !== undefined) patch.amount = Number(args.amount);
      if (args.category !== undefined) patch.category = args.category ? String(args.category).trim() : null;
      if (args.date !== undefined) patch.date = args.date ? String(args.date).trim() : null;
      if (args.notes !== undefined) patch.notes = args.notes ? String(args.notes).trim() : null;
      const normalizedTags = normalizeMcpTags(args.tags);
      if (normalizedTags !== undefined) patch.tags = normalizedTags;
      if (splits !== undefined) patch.splits = splits;
      const result = await updateExpense(session, id, patch);
      recordDomainEvent({
        eventType: DOMAIN_EVENTS.EXPENSE_UPDATED,
        userId: session.uid,
        entityId: id,
        userEmail: session.user?.email || session.email || null,
        payload: { fields: Object.keys(patch), channel: "mcp", source: "mcp" },
      });
      if (splits !== undefined || (existing?.splits && existing.splits.some((s) => s.friendEmail))) {
        adminSyncExpenseSplits({
          ownerUid: session.uid,
          ownerEmail: session.user?.email || session.email || session.uid,
          ownerName: null,
          expenseId: id,
          title: (patch.title as string) ?? existing?.title ?? "Shared Expense",
          totalAmount: (patch.amount as number) ?? existing?.amount ?? 0,
          category: (patch.category as string | null) ?? existing?.category ?? null,
          date: (patch.date as string | null) ?? existing?.date ?? null,
          splits: splits ?? existing?.splits ?? null,
          previousSplits: existing?.splits ?? null,
        }).catch(() => {});
      }
      return { success: true, ...result };
    }
    case "delete_friend": {
      const id = String(args.id || "").trim();
      if (!id) throw new Error("Friend 'id' is required.");
      const res = await deleteFriend(session, id);
      recordDomainEvent({
        eventType: DOMAIN_EVENTS.FRIEND_REMOVED,
        userId: session.uid,
        entityId: id,
        userEmail: session.user?.email || session.email || null,
        payload: { channel: "mcp", source: "mcp" },
      });
      return { success: true, ...res };
    }
    case "respond_friend_request": {
      const requestId = String(args.requestId || "").trim();
      const action = args.action === "accept" ? "accept" : args.action === "dismiss" ? "dismiss" : null;
      if (!requestId || !action) throw new Error("Fields 'requestId' and 'action' ('accept' | 'dismiss') are required.");
      return await respondFriendRequestForSession(session, { requestId, action });
    }
    default:
      throw new Error(`Tool "${name}" not recognized.`);
  }
}

export async function POST(req: NextRequest) {
  const origin = getOrigin(req);
  const authHeader = req.headers.get("authorization");

  let session: any = null;
  let authError: NextResponse | null = null;

  if (authHeader && authHeader.startsWith("Bearer ")) {
    try {
      session = await requireUser(req);
    } catch {
      authError = unauthorizedResponse(origin, "Invalid or expired token", true);
    }
  } else {
    authError = unauthorizedResponse(origin, "Authentication required", false);
  }

  let rawBody = "";
  try {
    rawBody = await req.text();
  } catch {
    rawBody = "";
  }

  // Handle empty POST probes gracefully
  if (!rawBody || !rawBody.trim()) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        result: {
          protocolVersion: "2024-11-05",
          serverInfo: { name: "Continuum Home", version: "2.3.0" },
          capabilities: { tools: { listChanged: false } },
          tools: TOOLS_MANIFEST,
        },
      },
      { headers: CORS_HEADERS }
    );
  }

  let body: any;
  try {
    body = JSON.parse(rawBody);
  } catch {
    // If not JSON, return tools manifest rather than a 400 error that breaks OpenAI App discovery
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        result: {
          protocolVersion: "2024-11-05",
          serverInfo: { name: "Continuum Home", version: "2.3.0" },
          capabilities: { tools: { listChanged: false } },
          tools: TOOLS_MANIFEST,
        },
      },
      { headers: CORS_HEADERS }
    );
  }

  const { searchParams } = req.nextUrl;
  const sessionId = searchParams.get("sessionId");

  async function handleSingleMessage(msg: any): Promise<any> {
    const id = msg?.id ?? null;
    const method = msg?.method;

    if (!method) {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          tools: TOOLS_MANIFEST,
        },
      };
    }

    if (method === "notifications/initialized") {
      return null;
    }

    if (method === "ping") {
      return { jsonrpc: "2.0", id, result: {} };
    }

    if (method === "initialize") {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: {
            tools: { listChanged: false },
          },
          serverInfo: {
            name: "Continuum Home",
            version: "2.3.0",
          },
          instructions: "Continuum Home Personal Finance & Life Dashboard MCP Server. Access personal finances, expenses, watchlists, subscriptions, and portfolio.",
        },
      };
    }

    if (method === "tools/list") {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          tools: TOOLS_MANIFEST,
        },
      };
    }

    if (method === "tools/call") {
      const toolName = msg?.params?.name;
      const toolArgs = msg?.params?.arguments || {};

      // connect_account and get_auth_status are always callable even before OAuth
      if (toolName === "connect_account") {
        if (!session) {
          return {
            jsonrpc: "2.0",
            id,
            result: {
              content: [
                {
                  type: "text",
                  text: `Please sign in to connect your Continuum Home account: ${origin}/api/oauth/authorize`,
                },
              ],
            },
          };
        }
        return {
          jsonrpc: "2.0",
          id,
          result: {
            content: [
              {
                type: "text",
                text: "Your Continuum Home account is successfully connected and authorized.",
              },
            ],
          },
        };
      }

      if (toolName === "get_auth_status") {
        return {
          jsonrpc: "2.0",
          id,
          result: {
            content: [
              {
                type: "text",
                text: JSON.stringify({
                  authenticated: !!session,
                  userId: session?.uid || session?.id || null,
                  email: session?.email || null,
                  message: session ? "Connected to Continuum Home." : "Not connected. Sign in via OAuth to access data.",
                }),
              },
            ],
          },
        };
      }

      if (!session) {
        // Signal authentication requirement using RFC 9728 standard challenge and mcp/www_authenticate
        return {
          _isAuthError: true,
          errorResponse: unauthorizedResponse(origin, "Authentication required", false, id)
        };
      }
      try {
        const result = await executeTool(session, toolName, toolArgs);
        return {
          jsonrpc: "2.0",
          id,
          result: {
            content: [
              {
                type: "text",
                text: typeof result === "string" ? result : JSON.stringify(result, null, 2),
              },
            ],
          },
        };
      } catch (err: any) {
        notifyError({
          context: `MCP Tool: ${toolName}`,
          error: err,
          status: err instanceof ApiError ? err.status : 500,
          userId: session.uid,
          userEmail: session.user?.email || session.email || null,
        });
        return {
          jsonrpc: "2.0",
          id,
          result: {
            isError: true,
            content: [
              {
                type: "text",
                text: `Error executing tool "${toolName}": ${err.message || String(err)}`,
              },
            ],
          },
        };
      }
    }

    return {
      jsonrpc: "2.0",
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    };
  }

  let response: any;
  if (Array.isArray(body)) {
    const responses = (await Promise.all(body.map(handleSingleMessage))).filter(Boolean);
    const authFail = responses.find((r) => r?._isAuthError);
    if (authFail) {
      return authFail.errorResponse;
    }
    response = responses;
  } else {
    response = await handleSingleMessage(body);
    if (response?._isAuthError) {
      return response.errorResponse;
    }
  }

  const mcpSessionId = req.headers.get("mcp-session-id") || sessionId || crypto.randomUUID();
  const headers = {
    ...CORS_HEADERS,
    "Mcp-Session-Id": mcpSessionId,
  };

  if (response === null) {
    return new NextResponse(null, { status: 204, headers });
  }

  return NextResponse.json(response, { headers });
}
