import { NextResponse } from "next/server";
import { AUTHOR, SITE_URL } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET(req?: Request) {
  let serverUrl = SITE_URL;
  if (req) {
    try {
      const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
      const proto = req.headers.get("x-forwarded-proto") || "https";
      if (host) {
        serverUrl = `${proto}://${host}`;
      } else {
        const url = new URL(req.url);
        serverUrl = url.origin;
      }
    } catch {
      serverUrl = SITE_URL;
    }
  } else if (process.env.APP_URL) {
    serverUrl = process.env.APP_URL;
  }

  const errorResponse = (description: string) => ({
    description,
    content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
  });

  const writeResult = (description: string) => ({
    "200": {
      description,
      content: { "application/json": { schema: { $ref: "#/components/schemas/WriteResult" } } },
    },
    "400": errorResponse("Invalid input"),
    "401": errorResponse("Missing or invalid authentication token"),
    "403": errorResponse("Forbidden or permission denied"),
    "404": errorResponse("Record not found"),
    "500": errorResponse("Internal server error"),
  });

  const idParam = (what: string) => ({
    name: "id",
    in: "path",
    required: true,
    schema: { type: "string" },
    description: `Unique id of the ${what}, as returned by the list endpoint.`,
  });

  const spec = {
    openapi: "3.1.0",
    info: {
      title: "Continuum Home API",
      description:
        "DEPRECATED: OpenAI is retiring legacy Custom GPTs on December 11, 2026. Migrate to the ChatGPT MCP Connector at /api/mcp (guide: /assistant/plugin). " +
        "API for a personal expense ledger, subscription tracker, investment portfolio, and movie/show/anime/book/manga watchlist, " +
        "backed by Firestore. Every request must carry the user's Firebase ID token or Permanent API Key as a Bearer token; " +
        "all data is scoped to that user.",
      version: "2.4.0",
      contact: { name: AUTHOR.name, url: AUTHOR.url, email: AUTHOR.email },
    },
    servers: [
      {
        url: serverUrl,
        description: serverUrl.includes("uat") ? "UAT environment server" : "Production server",
      },
    ],
    security: [{ BearerAuth: [] }],
    paths: {
      "/api/expenses": {
        get: {
          operationId: "listExpenses",
          summary: "List expenses",
          description:
            "Retrieve the user's expense transactions, newest first. Supports free-text, tag, type, and date/category filtering.",
          "x-openai-isConsequential": false,
          parameters: [
            { name: "q", in: "query", schema: { type: "string" }, description: "Free-text filter on title and notes" },
            { name: "category", in: "query", schema: { type: "string" }, description: "Exact category name (case-insensitive)" },
            { name: "from", in: "query", schema: { type: "string", format: "date" }, description: "Only expenses on or after this date (YYYY-MM-DD)" },
            { name: "to", in: "query", schema: { type: "string", format: "date" }, description: "Only expenses on or before this date (YYYY-MM-DD)" },
            { name: "tag", in: "query", schema: { type: "string" }, description: "Filter by tag (case-insensitive, e.g. subscription)" },
            { name: "type", in: "query", schema: { type: "string", enum: ["expense", "income"] }, description: "Filter by transaction type" },
          ],
          responses: {
            "200": {
              description: "Array of expense records",
              content: { "application/json": { schema: { type: "array", items: { $ref: "#/components/schemas/ExpenseRecord" } } } },
            },
            "401": errorResponse("Missing or invalid authentication token"),
          },
        },
        post: {
          operationId: "createExpense",
          summary: "Log one or more expenses",
          "x-openai-isConsequential": false,
          description:
            "Record a single expense, or several at once by sending { \"items\": [...] }. " +
            "Omitted dates default to today, but AI assistants should always explicitly supply date in YYYY-MM-DD. Amounts are in the user's currency (INR).",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  description: "Create a single expense by providing its properties directly, or pass an array of items to create multiple.",
                  properties: {
                    title: { type: "string", description: "Title of the expense (ignored if items is provided)" },
                    amount: { type: "number", description: "Expense amount (ignored if items is provided)" },
                    category: { type: "string", description: "Category name (ignored if items is provided)" },
                    date: { type: "string", format: "date", description: "YYYY-MM-DD date string. Always supply today's date if unspecified (ignored if items is provided)" },
                    notes: { type: "string", description: "Additional notes (ignored if items is provided)" },
                    type: { type: "string", enum: ["expense", "income"], description: "Transaction type (defaults to expense)" },
                    tags: { type: "array", items: { type: "string" }, description: "Optional tags (e.g. [\"subscription\"])" },
                    splits: { type: "array", items: { $ref: "#/components/schemas/ExpenseSplit" }, description: "Optional category splits" },
                    idempotencyKey: { type: "string", maxLength: 128, description: "Optional idempotency key to prevent duplicate writes" },
                    items: {
                      type: "array",
                      description: "Optional list of multiple expenses to create in batch",
                      items: {
                        $ref: "#/components/schemas/ExpenseEntry",
                      },
                    },
                  },
                },
              },
            },
          },
          responses: writeResult("Expense(s) logged"),
        },
      },
      "/api/expenses/{id}": {
        patch: {
          operationId: "updateExpense",
          summary: "Update an expense",
          description: "Update title, amount, category, date, or notes of an existing expense. Only provided fields change.",
          "x-openai-isConsequential": false,
          parameters: [idParam("expense")],
          requestBody: {
            required: true,
            content: { "application/json": { schema: { $ref: "#/components/schemas/ExpensePatch" } } },
          },
          responses: writeResult("Expense updated"),
        },
        delete: {
          operationId: "deleteExpense",
          summary: "Delete an expense",
          description: "Archive / remove an expense transaction permanently.",
          "x-openai-isConsequential": false,
          parameters: [idParam("expense")],
          responses: writeResult("Expense deleted"),
        },
      },
      "/api/expenses/categories": {
        get: {
          operationId: "listExpenseCategories",
          summary: "List expense categories",
          description: "Retrieve all distinct category names used by the user in expense transactions.",
          "x-openai-isConsequential": false,
          responses: {
            "200": {
              description: "Array of category names",
              content: { "application/json": { schema: { type: "array", items: { type: "string" } } } },
            },
            "401": errorResponse("Missing or invalid authentication token"),
          },
        },
      },
      "/api/watchlist": {
        get: {
          operationId: "listWatchlistItems",
          summary: "List watchlist items",
          description:
            "Retrieve the user's movies, shows, anime, and books, most recently updated first. " +
            "By default (or with all=true or limit=all), retrieves all items at once. " +
            "Supports filtering by type, status, or search query (q), plus optional pagination via limit/offset.",
          "x-openai-isConsequential": false,
          parameters: [
            { name: "q", in: "query", required: false, description: "Free-text search query to filter watchlist items by title (partial matching)", schema: { type: "string" } },
            { name: "type", in: "query", required: false, description: "Filter by media type: 'movie', 'show', 'anime', 'book', or 'manga'", schema: { type: "string", enum: ["movie", "show", "anime", "book", "manga"] } },
            { name: "status", in: "query", required: false, description: "Filter by status: 'watching', 'paused', 'plan_to_watch', 'completed', or 'dropped'", schema: { type: "string", enum: ["watching", "paused", "plan_to_watch", "completed", "dropped"] } },
            { name: "all", in: "query", required: false, description: "Set to 'true' to fetch all items without pagination", schema: { type: "boolean" } },
            { name: "limit", in: "query", required: false, description: "Maximum number of items to return for pagination, or 'all' / '-1' to fetch all items", schema: { oneOf: [{ type: "integer" }, { type: "string" }] } },
            { name: "offset", in: "query", required: false, description: "Offset index for pagination", schema: { type: "integer", default: 0 } },
          ],
          responses: {
            "200": {
              description: "Array of watchlist items (or paginated object if limit/offset requested)",
              content: { "application/json": { schema: { type: "array", items: { $ref: "#/components/schemas/WatchlistItem" } } } },
            },
            "401": errorResponse("Missing or invalid authentication token"),
          },
        },
        post: {
          operationId: "addWatchlistItem",
          summary: "Add a watchlist item",
          description:
            "Add a movie, show, anime, or book to the watchlist. Check listWatchlistItems first to avoid duplicates. " +
            "Use the real official title (not the user's shorthand), and always populate 'year' — infer it from your own knowledge if not stated; it disambiguates remakes and sequels.",
          "x-openai-isConsequential": false,
          requestBody: {
            required: true,
            content: { "application/json": { schema: { $ref: "#/components/schemas/NewWatchlistItem" } } },
          },
          responses: writeResult("Watchlist item created"),
        },
      },
      "/api/watchlist/{id}": {
        patch: {
          operationId: "updateWatchlistItem",
          summary: "Update a watchlist item",
          description: "Update status, episode progress, rating, or other fields of a watchlist item. Only the provided fields change.",
          "x-openai-isConsequential": false,
          parameters: [idParam("watchlist item")],
          requestBody: {
            required: true,
            content: { "application/json": { schema: { $ref: "#/components/schemas/WatchlistItemPatch" } } },
          },
          responses: writeResult("Watchlist item updated"),
        },
        delete: {
          operationId: "deleteWatchlistItem",
          summary: "Delete a watchlist item",
          description: "Remove an item from the watchlist.",
          "x-openai-isConsequential": false,
          parameters: [idParam("watchlist item")],
          responses: writeResult("Watchlist item deleted"),
        },
      },
      "/api/watchlist/sync": {
        post: {
          operationId: "syncWatchlist",
          summary: "Bulk sync watchlist entries",
          description:
            "Sync external entries (AniList, Trakt, Letterboxd CSV, or custom LLM batches) into the watchlist with automatic deduplication. " +
            "Include 'year' on every entry when it's determinable — it's what the dedup logic and the UI use to tell apart same-titled remakes/reboots.",
          "x-openai-isConsequential": false,
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    source: { type: "string", description: "Optional sync source name (e.g. letterboxd, anilist, trakt, gpt)" },
                    items: {
                      type: "array",
                      items: { $ref: "#/components/schemas/NewWatchlistItem" },
                      description: "List of watchlist items (can use 'items' or 'entries')",
                    },
                    entries: {
                      type: "array",
                      items: { $ref: "#/components/schemas/NewWatchlistItem" },
                      description: "List of watchlist items (alias for 'items')",
                    },
                  },
                },
              },
            },
          },
          responses: writeResult("Watchlist entries synced"),
        },
      },
      "/api/watchlist/deduplicate": {
        post: {
          operationId: "deduplicateWatchlist",
          summary: "Merge duplicate watchlist items",
          description: "Merge duplicate watchlist entries into a primary item and remove duplicate IDs.",
          "x-openai-isConsequential": false,
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["primaryId", "duplicateIds", "mergedData"],
                  properties: {
                    primaryId: { type: "string" },
                    duplicateIds: { type: "array", items: { type: "string" } },
                    mergedData: { $ref: "#/components/schemas/WatchlistItemPatch" },
                  },
                },
              },
            },
          },
          responses: writeResult("Watchlist items deduplicated"),
        },
      },
      "/api/watchlist/letterboxd": {
        get: {
          operationId: "getLetterboxdFeed",
          summary: "Fetch Letterboxd user diary feed",
          description: "Fetch and parse the public Letterboxd RSS diary for a user to import movies.",
          "x-openai-isConsequential": false,
          parameters: [
            { name: "username", in: "query", required: true, schema: { type: "string" }, description: "Letterboxd username" },
          ],
          responses: {
            "200": {
              description: "Array of Letterboxd diary movie entries",
              content: { "application/json": { schema: { type: "object", properties: { movies: { type: "array", items: { $ref: "#/components/schemas/NewWatchlistItem" } } } } } },
            },
            "401": errorResponse("Missing or invalid authentication token"),
          },
        },
      },
      "/api/watchlist/goodreads": {
        get: {
          operationId: "getGoodreadsBooks",
          summary: "Fetch Goodreads user shelves",
          description: "Fetch and parse public Goodreads RSS shelves (currently-reading, read, to-read) for a user.",
          "x-openai-isConsequential": false,
          parameters: [
            { name: "userId", in: "query", required: true, schema: { type: "string" }, description: "Goodreads numeric user ID or profile URL" },
          ],
          responses: {
            "200": {
              description: "Books imported from Goodreads shelves",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      userId: { type: "string" },
                      books: { type: "array", items: { $ref: "#/components/schemas/NewWatchlistItem" } },
                    },
                  },
                },
              },
            },
            "400": errorResponse("Invalid Goodreads User ID"),
            "401": errorResponse("Missing or invalid authentication token"),
          },
        },
      },
      "/api/subscriptions": {
        get: {
          operationId: "listSubscriptions",
          summary: "List subscriptions",
          description: "Retrieve the user's recurring subscriptions, newest first.",
          "x-openai-isConsequential": false,
          responses: {
            "200": {
              description: "Array of subscriptions",
              content: { "application/json": { schema: { type: "array", items: { $ref: "#/components/schemas/SubscriptionRecord" } } } },
            },
            "401": errorResponse("Missing or invalid authentication token"),
          },
        },
        post: {
          operationId: "createSubscription",
          summary: "Add a subscription",
          description: "Track a new recurring monthly or yearly subscription cost.",
          "x-openai-isConsequential": false,
          requestBody: {
            required: true,
            content: { "application/json": { schema: { $ref: "#/components/schemas/SubscriptionEntry" } } },
          },
          responses: writeResult("Subscription created"),
        },
      },
      "/api/subscriptions/{id}": {
        patch: {
          operationId: "updateSubscription",
          summary: "Update a subscription",
          description: "Update one or more fields of an existing subscription (e.g. cost, nextBillingDate, billingCycle). Only provided fields change.",
          "x-openai-isConsequential": false,
          parameters: [idParam("subscription")],
          requestBody: {
            required: true,
            content: { "application/json": { schema: { $ref: "#/components/schemas/SubscriptionPatch" } } },
          },
          responses: writeResult("Subscription updated"),
        },
        delete: {
          operationId: "deleteSubscription",
          summary: "Delete a subscription",
          description: "Stop tracking a subscription.",
          "x-openai-isConsequential": false,
          parameters: [idParam("subscription")],
          responses: writeResult("Subscription deleted"),
        },
      },
      "/api/subscriptions/auto-post": {
        post: {
          operationId: "autoPostDueSubscriptions",
          summary: "Auto-post due recurring subscriptions",
          description: "Materialize any due recurring subscriptions with autoPost enabled into the expense ledger.",
          "x-openai-isConsequential": false,
          responses: {
            "200": {
              description: "Auto-post summary",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      success: { type: "boolean" },
                      posted: { type: "integer" },
                      skipped: { type: "integer" },
                      items: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            subscriptionId: { type: "string" },
                            date: { type: "string", format: "date" },
                            expenseId: { type: "string" },
                            created: { type: "boolean" },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
            "401": errorResponse("Missing or invalid authentication token"),
          },
        },
      },
      "/api/portfolio": {
        get: {
          operationId: "getPortfolio",
          summary: "Get the investment portfolio",
          description: "Retrieve every asset (equities, crypto, mutual funds, gold, cash, ...) in the user's investment portfolio.",
          "x-openai-isConsequential": false,
          responses: {
            "200": {
              description: "The portfolio",
              content: { "application/json": { schema: { $ref: "#/components/schemas/PortfolioRecord" } } },
            },
            "401": errorResponse("Missing or invalid authentication token"),
          },
        },
        post: {
          operationId: "replacePortfolioAssets",
          summary: "Replace the portfolio's assets",
          description:
            "Replace the entire assets list with the array provided — this is a full replace, not a per-asset patch.",
          "x-openai-isConsequential": false,
          requestBody: {
            required: true,
            content: { "application/json": { schema: { $ref: "#/components/schemas/PortfolioUpdate" } } },
          },
          responses: writeResult("Portfolio updated"),
        },
        patch: {
          operationId: "patchPortfolio",
          summary: "Partially update portfolio assets",
          description: "Update or patch investment assets in the user's portfolio.",
          "x-openai-isConsequential": false,
          requestBody: {
            required: true,
            content: { "application/json": { schema: { $ref: "#/components/schemas/PortfolioPatch" } } },
          },
          responses: writeResult("Portfolio patched"),
        },
      },
      "/api/portfolio/{id}": {
        patch: {
          operationId: "updatePortfolioAsset",
          summary: "Update a portfolio asset",
          description:
            "Update any subset of an asset's fields — name, category, amounts, quantity, prices, notes, sold status, AMFI scheme code, SIP schedule, or fixed-deposit terms.",
          "x-openai-isConsequential": false,
          parameters: [idParam("portfolio asset")],
          requestBody: {
            required: true,
            content: { "application/json": { schema: { $ref: "#/components/schemas/InvestmentAssetPatch" } } },
          },
          responses: writeResult("Portfolio asset updated"),
        },
        delete: {
          operationId: "deletePortfolioAsset",
          summary: "Delete a portfolio asset",
          description: "Remove an asset from the investment portfolio.",
          "x-openai-isConsequential": false,
          parameters: [idParam("portfolio asset")],
          responses: writeResult("Portfolio asset deleted"),
        },
      },
      "/api/portfolio/prices": {
        post: {
          operationId: "refreshPortfolioPrices",
          summary: "Refresh portfolio market prices",
          description: "Fetch live market prices from Binance (crypto) and Yahoo Finance (stocks/mutual funds) to update asset valuations.",
          "x-openai-isConsequential": false,
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    assets: { type: "array", items: { $ref: "#/components/schemas/InvestmentAsset" } },
                    forceRefresh: { type: "boolean", description: "Bypass 5-minute cache" },
                  },
                },
              },
            },
          },
          responses: {
            "200": {
              description: "Updated assets with live prices and conversion rates",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      assets: { type: "array", items: { $ref: "#/components/schemas/InvestmentAsset" } },
                      usdToInr: { type: "number" },
                      cooldownActive: { type: "boolean" },
                    },
                  },
                },
              },
            },
            "401": errorResponse("Missing or invalid authentication token"),
          },
        },
      },
      "/api/portfolio/search": {
        get: {
          operationId: "searchPortfolioSymbols",
          summary: "Search stock & crypto symbols",
          description: "Autocomplete stock tickers, mutual funds, or crypto pairs via Yahoo Finance.",
          "x-openai-isConsequential": false,
          parameters: [
            { name: "q", in: "query", required: true, schema: { type: "string" }, description: "Search query string (e.g. AAPL, BTC, RELIANCE)" },
          ],
          responses: {
            "200": {
              description: "List of matching symbols",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      quotes: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            symbol: { type: "string" },
                            name: { type: "string" },
                            exchange: { type: "string" },
                            type: { type: "string" },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
            "401": errorResponse("Missing or invalid authentication token"),
          },
        },
      },
      "/api/settings": {
        get: {
          operationId: "getSettings",
          summary: "Get dashboard settings",
          description: "Retrieve the user's dashboard preferences (such as salaryDay, monthlySalary, additionalIncome, and timeFilter).",
          "x-openai-isConsequential": false,
          responses: {
            "200": {
              description: "The user settings",
              content: { "application/json": { schema: { $ref: "#/components/schemas/DashboardSettings" } } },
            },
            "401": errorResponse("Missing or invalid authentication token"),
          },
        },
        patch: {
          operationId: "updateSettings",
          summary: "Update dashboard settings",
          description: "Update dashboard preferences. Only provided fields change.",
          "x-openai-isConsequential": false,
          requestBody: {
            required: true,
            content: { "application/json": { schema: { $ref: "#/components/schemas/DashboardSettingsPatch" } } },
          },
          responses: writeResult("Settings updated"),
        },
      },
      "/api/pro-claim": {
        get: {
          operationId: "getProClaimStatus",
          summary: "Get Pro request status",
          description: "Retrieve the status of the user's current Pro upgrade claim request.",
          "x-openai-isConsequential": false,
          responses: {
            "200": {
              description: "Pro claim details",
              content: { "application/json": { schema: { $ref: "#/components/schemas/ProClaimResponse" } } },
            },
            "401": errorResponse("Missing or invalid authentication token"),
          },
        },
        post: {
          operationId: "submitProClaim",
          summary: "Submit a Pro request",
          description: "Submit a verification request to upgrade to Pro based on sponsor platform (GitHub or Buy Me A Coffee).",
          "x-openai-isConsequential": false,
          requestBody: {
            required: true,
            content: { "application/json": { schema: { $ref: "#/components/schemas/ProClaimRequest" } } },
          },
          responses: {
            "200": {
              description: "Pro claim submitted successfully",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      success: { type: "boolean" },
                      message: { type: "string" },
                    },
                  },
                },
              },
            },
            "400": errorResponse("Invalid fields provided"),
            "401": errorResponse("Missing or invalid authentication token"),
            "409": errorResponse("Pending request or already a Pro user"),
          },
        },
      },
      "/api/release-notes/latest": {
        get: {
          operationId: "getLatestReleaseNote",
          summary: "Get latest in-app release note",
          description: "Retrieve the current active in-app release note displayed to users on app launch.",
          "x-openai-isConsequential": false,
          responses: {
            "200": {
              description: "Latest active release note or null",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      releaseNote: { $ref: "#/components/schemas/ReleaseNote" },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    components: {
      securitySchemes: {
        BearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
          description:
            "Bearer token supporting both Firebase ID tokens and Permanent API Keys. " +
            "In ChatGPT Actions or your custom developer AI Agent platform, choose Authentication → API Key → Bearer and paste your token or Permanent API Key.",
        },
      },
      schemas: {
        ExpenseSplit: {
          type: "object",
          required: ["label", "amount"],
          properties: {
            label: { type: "string", maxLength: 100 },
            amount: { type: "number", minimum: 0 },
            category: { type: ["string", "null"], maxLength: 100 },
          },
        },
        ExpenseEntry: {
          type: "object",
          required: ["title", "amount"],
          properties: {
            title: { type: "string", maxLength: 200, description: "Short description of the transaction", examples: ["Uber Ride"] },
            amount: { type: "number", description: "Amount spent (in the item's currency or INR)", examples: [350.5] },
            currency: { type: ["string", "null"], enum: ["₹", "$", "€", "£", "¥", "AED", "QAR", null], description: "Currency symbol/code (defaults to user's currency)" },
            category: { type: "string", maxLength: 100, description: "Category name, e.g. Transport, Food, Rent", examples: ["Transport"] },
            date: { type: "string", format: "date", description: "Transaction date (YYYY-MM-DD). AI assistants must always provide this field.", examples: ["2026-07-20"] },
            notes: { type: "string", maxLength: 1000, description: "Optional free-form notes", examples: ["Ride back from airport"] },
            type: { type: "string", enum: ["expense", "income"], description: "Transaction type (defaults to expense)" },
            tags: { type: "array", items: { type: "string", maxLength: 40 }, maxItems: 20, description: "Optional tags" },
            splits: { type: "array", items: { $ref: "#/components/schemas/ExpenseSplit" }, maxItems: 20 },
            idempotencyKey: { type: "string", maxLength: 128 },
          },
        },
        ExpensePatch: {
          type: "object",
          description: "Any subset of expense fields to change.",
          properties: {
            title: { type: "string", maxLength: 200 },
            amount: { type: "number" },
            currency: { type: ["string", "null"], enum: ["₹", "$", "€", "£", "¥", "AED", "QAR", null] },
            category: { type: "string", maxLength: 100 },
            date: { type: "string", format: "date" },
            notes: { type: "string", maxLength: 1000 },
            type: { type: "string", enum: ["expense", "income"] },
            tags: { type: "array", items: { type: "string", maxLength: 40 }, maxItems: 20 },
            splits: { type: "array", items: { $ref: "#/components/schemas/ExpenseSplit" }, maxItems: 20 },
          },
        },
        ExpenseRecord: {
          type: "object",
          properties: {
            id: { type: "string", description: "Unique expense id — use for updates/deletes" },
            title: { type: "string" },
            amount: { type: ["number", "null"] },
            currency: { type: ["string", "null"], enum: ["₹", "$", "€", "£", "¥", "AED", "QAR", null] },
            category: { type: ["string", "null"] },
            date: { type: ["string", "null"], format: "date" },
            notes: { type: ["string", "null"] },
            type: { type: "string", enum: ["expense", "income"] },
            tags: { type: "array", items: { type: "string" } },
            splits: { type: "array", items: { $ref: "#/components/schemas/ExpenseSplit" } },
            idempotencyKey: { type: ["string", "null"] },
            createdAt: { type: "integer", description: "Creation time (Unix ms)" },
          },
        },
        WatchlistItem: {
          type: "object",
          properties: {
            id: { type: "string", description: "Unique item id — use for updates/deletes" },
            title: { type: "string" },
            type: { type: "string", enum: ["movie", "show", "anime", "book", "manga"] },
            status: { type: "string", enum: ["plan_to_watch", "watching", "paused", "completed", "dropped"] },
            progress: { type: "integer", description: "Episodes, chapters, or pages completed (0 for movies)" },
            totalEpisodes: { type: ["integer", "null"] },
            rating: { type: ["number", "null"], description: "User rating out of 10" },
            coverImage: { type: ["string", "null"], description: "Cover image URL" },
            year: { type: ["integer", "null"], description: "Release year" },
            completedAt: { type: ["integer", "null"], description: "When this item was completed (Unix ms)" },
            updatedAt: { type: "integer", description: "Last update time (Unix ms)" },
            createdAt: { type: "integer", description: "When this item was added to the watchlist (Unix ms)" },
          },
        },
        NewWatchlistItem: {
          type: "object",
          required: ["title", "type", "status"],
          properties: {
            title: {
              type: "string",
              maxLength: 300,
              description:
                "The actual, official title — not the user's shorthand, nickname, or a paraphrase. Resolve casual references (e.g. \"dune 2\", \"got\") to their real title (\"Dune: Part Two\", \"Game of Thrones\") before sending.",
              examples: ["Frieren: Beyond Journey's End"],
            },
            type: { type: "string", enum: ["movie", "show", "anime", "book", "manga"] },
            status: { type: "string", enum: ["plan_to_watch", "watching", "paused", "completed", "dropped"], description: "Use plan_to_watch unless told otherwise" },
            progress: { type: "integer", minimum: 0, default: 0, description: "Episodes or chapters already completed" },
            totalEpisodes: { type: ["integer", "null"], minimum: 0 },
            rating: { type: ["number", "null"], minimum: 0, maximum: 10 },
            coverImage: { type: ["string", "null"], description: "Cover image URL (http/https)" },
            completedAt: { type: ["integer", "null"], description: "Completion timestamp (Unix ms)" },
            year: {
              type: ["integer", "null"],
              minimum: 1800,
              maximum: 2200,
              description:
                "Release year (publish year for books). Strongly recommended on every create — infer it from your own knowledge of the title if the user didn't say it. Disambiguates remakes/reboots/sequels sharing a title.",
              examples: [2024],
            },
          },
        },
        WatchlistItemPatch: {
          type: "object",
          description: "Any subset of watchlist fields to change.",
          properties: {
            title: { type: "string", maxLength: 300 },
            type: { type: "string", enum: ["movie", "show", "anime", "book", "manga"] },
            status: { type: "string", enum: ["plan_to_watch", "watching", "paused", "completed", "dropped"] },
            progress: { type: "integer", minimum: 0, description: "Episodes or chapters completed" },
            totalEpisodes: { type: ["integer", "null"], minimum: 0 },
            rating: { type: ["number", "null"], minimum: 0, maximum: 10 },
            coverImage: { type: ["string", "null"] },
            completedAt: { type: ["integer", "null"], description: "Completion timestamp (Unix ms)" },
            year: { type: ["integer", "null"], minimum: 1800, maximum: 2200, description: "Release/publish year. Fix this if the stored value is missing or wrong." },
          },
        },
        SubscriptionEntry: {
          type: "object",
          required: ["name", "cost", "billingCycle", "nextBillingDate"],
          properties: {
            name: { type: "string", maxLength: 200, examples: ["Netflix"] },
            cost: { type: "number", minimum: 0, description: "Cost per billing cycle", examples: [649] },
            currency: { type: ["string", "null"], enum: ["₹", "$", "€", "£", "¥", "AED", "QAR", null] },
            billingCycle: { type: "string", enum: ["weekly", "monthly", "quarterly", "yearly", "custom"] },
            customIntervalValue: { type: ["integer", "null"], minimum: 1, maximum: 3650, description: "Required when billingCycle is 'custom' (e.g. 28)" },
            customIntervalUnit: { type: ["string", "null"], enum: ["days", "weeks", "months", "years", null], description: "Unit for custom interval (defaults to 'days')" },
            nextBillingDate: { type: "string", format: "date", description: "Next charge date (YYYY-MM-DD)", examples: ["2026-08-15"] },
            icon: { type: ["string", "null"], maxLength: 10, description: "Optional short emoji/code to represent the service" },
            type: { type: "string", enum: ["expense", "income"] },
            autoPost: { type: "boolean", description: "Automatically log to expenses when due" },
            category: { type: ["string", "null"], maxLength: 100 },
            tags: { type: "array", items: { type: "string" } },
          },
        },
        SubscriptionPatch: {
          type: "object",
          description: "Any subset of subscription fields to change.",
          properties: {
            name: { type: "string", maxLength: 200 },
            cost: { type: "number", minimum: 0 },
            currency: { type: ["string", "null"], enum: ["₹", "$", "€", "£", "¥", "AED", "QAR", null] },
            billingCycle: { type: "string", enum: ["weekly", "monthly", "quarterly", "yearly", "custom"] },
            customIntervalValue: { type: ["integer", "null"], minimum: 1, maximum: 3650 },
            customIntervalUnit: { type: ["string", "null"], enum: ["days", "weeks", "months", "years", null] },
            nextBillingDate: { type: "string", format: "date" },
            icon: { type: ["string", "null"], maxLength: 10 },
            type: { type: "string", enum: ["expense", "income"] },
            autoPost: { type: "boolean" },
            category: { type: ["string", "null"], maxLength: 100 },
            tags: { type: "array", items: { type: "string" } },
          },
        },
        SubscriptionRecord: {
          type: "object",
          properties: {
            id: { type: "string", description: "Unique subscription id — use for updates/deletes" },
            name: { type: "string" },
            cost: { type: "number" },
            currency: { type: ["string", "null"], enum: ["₹", "$", "€", "£", "¥", "AED", "QAR", null] },
            billingCycle: { type: "string", enum: ["weekly", "monthly", "quarterly", "yearly", "custom"] },
            customIntervalValue: { type: ["integer", "null"] },
            customIntervalUnit: { type: ["string", "null"], enum: ["days", "weeks", "months", "years", null] },
            nextBillingDate: { type: "string", format: "date" },
            icon: { type: ["string", "null"] },
            type: { type: "string", enum: ["expense", "income"] },
            autoPost: { type: "boolean" },
            category: { type: ["string", "null"] },
            tags: { type: "array", items: { type: "string" } },
            lastAutoPostedDate: { type: ["string", "null"], format: "date" },
            createdAt: { type: "integer", description: "Creation time (Unix ms)" },
          },
        },
        InvestmentAsset: {
          type: "object",
          required: ["name", "category", "amount", "investedAmount"],
          description:
            "A portfolio holding. Note that replacePortfolioAssets overwrites the whole list, so every field on an existing asset must be sent back unchanged — dropping isSold/soldAt/soldPrice would silently un-sell a closed position.",
          properties: {
            id: { type: "string", description: "Unique asset id. Omit when adding a brand-new asset — the server generates one." },
            name: { type: "string", maxLength: 200, examples: ["Nifty 50 Index Fund"] },
            category: { type: "string", enum: ["equity", "crypto", "mutual_fund", "sip", "gold", "cash", "fixed_deposit", "other"] },
            amount: { type: "number", minimum: 0, description: "Current value of the holding (INR)" },
            investedAmount: { type: "number", minimum: 0, description: "Total amount originally invested (INR)" },
            quantity: {
              type: "number",
              minimum: 0,
              description: "Units/shares/coins held. For category 'sip' this is the recurring installment amount (INR), not a unit count.",
            },
            buyPrice: { type: "number", minimum: 0, description: "Average purchase price per unit" },
            currentPrice: { type: "number", minimum: 0, description: "Latest known price per unit" },
            previousClose: { type: ["number", "null"], minimum: 0, description: "Previous session's close, used for day-change figures" },
            notes: { type: "string", maxLength: 1000 },
            createdAt: { type: "integer", description: "Creation time (Unix ms)" },
            isSold: { type: "boolean", description: "True once the position has been closed. Sold assets are excluded from portfolio totals." },
            soldAt: { type: "number", description: "Time the position was closed (Unix ms)" },
            soldPrice: { type: "number", minimum: 0, description: "Proceeds received when the position was closed (INR)" },
            mfSchemeCode: {
              type: "string",
              pattern: "^\\d{1,10}$",
              description:
                "AMFI scheme code for an Indian mutual fund, used to fetch live NAV. Numeric only. Applies to category 'mutual_fund' and 'sip'.",
              examples: ["118989"],
            },
            sipDay: {
              type: "integer",
              minimum: 1,
              maximum: 31,
              description: "Day of the month the SIP installment is debited. Only meaningful for category 'sip'.",
            },
            interestRate: {
              type: "number",
              minimum: 0,
              maximum: 100,
              description: "Annual interest rate (%). Only meaningful for category 'fixed_deposit'.",
            },
            startDate: {
              type: "string",
              format: "date",
              description: "YYYY-MM-DD. Deposit start date for 'fixed_deposit', or the date the SIP began for 'sip'.",
            },
            maturityDate: {
              type: "string",
              format: "date",
              description: "YYYY-MM-DD maturity date. Must not precede startDate. Only meaningful for category 'fixed_deposit'.",
            },
            compounding: {
              type: "string",
              enum: ["monthly", "quarterly", "half_yearly", "yearly"],
              description: "Interest compounding frequency. Only meaningful for category 'fixed_deposit'.",
            },
          },
        },
        InvestmentAssetPatch: {
          type: "object",
          description: "Any subset of portfolio asset fields to change.",
          properties: {
            name: { type: "string", maxLength: 200 },
            category: { type: "string", enum: ["equity", "crypto", "mutual_fund", "sip", "gold", "cash", "fixed_deposit", "other"] },
            amount: { type: "number", minimum: 0 },
            investedAmount: { type: "number", minimum: 0 },
            quantity: { type: "number", minimum: 0, description: "For category 'sip' this is the recurring installment amount (INR), not a unit count." },
            buyPrice: { type: "number", minimum: 0 },
            currentPrice: { type: "number", minimum: 0 },
            previousClose: { type: ["number", "null"], minimum: 0 },
            notes: { type: "string", maxLength: 1000 },
            isSold: { type: "boolean" },
            soldAt: { type: "number" },
            soldPrice: { type: "number", minimum: 0 },
            mfSchemeCode: { type: "string", pattern: "^\\d{1,10}$", description: "AMFI scheme code (numeric only) for live NAV lookup." },
            sipDay: { type: "integer", minimum: 1, maximum: 31, description: "Day of the month the SIP installment is debited." },
            interestRate: { type: "number", minimum: 0, maximum: 100, description: "Annual interest rate (%) for a fixed deposit." },
            startDate: { type: "string", format: "date", description: "YYYY-MM-DD. FD start date, or the date a SIP began." },
            maturityDate: { type: "string", format: "date", description: "YYYY-MM-DD FD maturity date. Must not precede startDate." },
            compounding: { type: "string", enum: ["monthly", "quarterly", "half_yearly", "yearly"], description: "FD interest compounding frequency." },
          },
        },
        PortfolioRecord: {
          type: "object",
          properties: {
            assets: { type: "array", items: { $ref: "#/components/schemas/InvestmentAsset" } },
            updatedAt: { type: "integer", description: "Last update time (Unix ms)" },
          },
        },
        PortfolioUpdate: {
          type: "object",
          required: ["assets"],
          properties: {
            assets: {
              type: "array",
              maxItems: 500,
              items: { $ref: "#/components/schemas/InvestmentAsset" },
              description: "The complete list of assets — this replaces the whole portfolio, so include every asset that should still exist.",
            },
          },
        },
        PortfolioPatch: {
          type: "object",
          description: "Update a single asset by id or patch portfolio assets list.",
          properties: {
            id: { type: "string", description: "Asset ID to update when patching a single asset" },
            asset: { $ref: "#/components/schemas/InvestmentAssetPatch" },
            assets: {
              type: "array",
              maxItems: 500,
              items: { $ref: "#/components/schemas/InvestmentAsset" },
              description: "List of assets to update or replace",
            },
          },
        },
        ReleaseNote: {
          type: "object",
          properties: {
            id: { type: "string" },
            version: { type: "string" },
            title: { type: "string" },
            content: { type: "string" },
            publishedAt: { type: "integer" },
            active: { type: "boolean" },
          },
        },
        WriteResult: {
          type: "object",
          properties: {
            success: { type: "boolean" },
            id: { type: "string", description: "Id of the affected record" },
            added: { type: "integer", description: "Batch creates only: number of entries written" },
          },
        },
        DashboardSettings: {
          type: "object",
          properties: {
            timeFilter: { type: "string", enum: ["7", "30", "90", "salary", "prev_salary", "all"] },
            salaryDay: { type: "integer", minimum: 1, maximum: 31 },
            monthlySalary: { type: "number", minimum: 0 },
            additionalIncome: { type: "number", minimum: 0 },
            currency: { type: "string", enum: ["₹", "$", "€", "£", "¥", "AED", "QAR"] },
            reconciliations: { type: "object", additionalProperties: { type: "number" } },
            salaryLog: { type: "object", additionalProperties: { type: "object", properties: { date: { type: "string" }, amount: { type: "number" } } } },
            isPro: { type: "boolean" },
            aiOptOut: { type: "boolean" },
            lastSeenRelease: { type: "string" },
            emailSubscriptions: {
              type: "object",
              properties: {
                expenses: { type: "boolean" },
                portfolio: { type: "boolean" },
                subscriptions: { type: "boolean" },
              },
            },
            updatedAt: { type: "integer" },
          },
        },
        DashboardSettingsPatch: {
          type: "object",
          description: "Any subset of dashboard setting fields to change.",
          properties: {
            timeFilter: { type: "string", enum: ["7", "30", "90", "salary", "prev_salary", "all"] },
            salaryDay: { type: "integer", minimum: 1, maximum: 31 },
            monthlySalary: { type: "number", minimum: 0 },
            additionalIncome: { type: "number", minimum: 0 },
            currency: { type: "string", enum: ["₹", "$", "€", "£", "¥", "AED", "QAR"] },
            reconciliations: { type: "object", additionalProperties: { type: "number" } },
            salaryLog: { type: "object", additionalProperties: { type: "object", properties: { date: { type: "string" }, amount: { type: "number" } } } },
            aiOptOut: { type: "boolean" },
            lastSeenRelease: { type: "string" },
            emailSubscriptions: {
              type: "object",
              properties: {
                expenses: { type: "boolean" },
                portfolio: { type: "boolean" },
                subscriptions: { type: "boolean" },
              },
            },
          },
        },
        ProClaimRequest: {
          type: "object",
          required: ["platform", "handle"],
          properties: {
            platform: { type: "string", enum: ["github", "bmac"] },
            handle: { type: "string", maxLength: 200 },
            note: { type: "string", maxLength: 500 },
          },
        },
        ProClaimResponse: {
          type: "object",
          properties: {
            claim: {
              type: ["object", "null"],
              properties: {
                id: { type: "string" },
                platform: { type: "string" },
                handle: { type: "string" },
                status: { type: "string" },
                submittedAt: { type: "integer" },
              },
            },
          },
        },
        Error: {
          type: "object",
          properties: {
            error: { type: "string", examples: ["Unauthorized"] },
            message: { type: "string", examples: ["Invalid or expired authentication token."] },
          },
        },
      },
    },
  };

  return NextResponse.json(spec, {
    headers: {
      "Cache-Control": "public, max-age=300",
      "Deprecation": "true",
      "Sunset": "Fri, 11 Dec 2026 23:59:59 GMT",
      "Link": "</assistant/plugin>; rel=\"successor-version\"",
      "X-Deprecation-Notice": "Legacy Custom GPTs are deprecated (retiring Dec 11, 2026). Migrate to the ChatGPT MCP Plugin at /api/mcp (guide: /assistant/plugin).",
    },
  });
}
