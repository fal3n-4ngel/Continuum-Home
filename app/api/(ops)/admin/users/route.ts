import { NextRequest, NextResponse } from "next/server";
import { withAdmin } from "@/lib/utils/route-handlers";
import { ApiError, cacheInvalidate } from "@/lib/utils";
import { getAdminAuth, getAdminDb } from "@/lib/firebase/firebase-admin";
import type { Session } from "@/lib/auth";
import {
  expenseCacheKey,
  subscriptionCacheKey,
  sharedSubscriptionCacheKey,
  watchlistCacheKey,
  portfolioCacheKey,
  settingsCacheKey,
  friendsCacheKey,
  healthAnalyticsCacheKey,
} from "@/lib/firebase";

export const dynamic = "force-dynamic";

export interface AdminDirectoryUser {
  uid: string;
  email: string;
  displayName: string | null;
  photoURL: string | null;
  createdAt: string | null;
  lastSignInTime: string | null;
  emailVerified: boolean;
  providers: string[];
  isPro: boolean;
}

export interface AdminUserDiagnostics extends AdminDirectoryUser {
  proSince: number | null;
  settings: {
    currency: string | null;
    salaryDay: number | null;
    aiOptOut: boolean;
    lastSeenRelease: string | null;
  };
  integrations: {
    anilist: boolean;
    trakt: boolean;
    letterboxd: boolean;
    goodreads: boolean;
  };
  counts: {
    expenses: number;
    subscriptions: number;
    watchlist: number;
    portfolio: number;
    friends: number;
  };
}

async function safeCount(ref: FirebaseFirestore.CollectionReference): Promise<number> {
  try {
    const snap = await ref.count().get();
    return snap.data().count || 0;
  } catch {
    return 0;
  }
}

async function safeCountWatchlists(ref: FirebaseFirestore.CollectionReference): Promise<number> {
  try {
    const snap = await ref.get();
    let total = 0;
    for (const doc of snap.docs) {
      const items = doc.data()?.items;
      if (items && typeof items === "object") {
        total += Object.keys(items).length;
      }
    }
    return total;
  } catch {
    return 0;
  }
}

export const GET = withAdmin("GET /api/admin/users", async (req: NextRequest) => {
  const uid = req.nextUrl.searchParams.get("uid")?.trim();
  const query = (req.nextUrl.searchParams.get("q") || "").trim().toLowerCase();

  const auth = getAdminAuth();
  const db = getAdminDb();

  if (uid) {
    let authUser;
    try {
      authUser = await auth.getUser(uid);
    } catch {
      throw new ApiError(404, "User not found.");
    }

    const userDocRef = db.collection("users").doc(uid);
    const [
      settingsSnap,
      anilistSnap,
      traktSnap,
      expensesCount,
      subscriptionsCount,
      watchlistCount,
      portfolioCount,
      friendsCount,
    ] = await Promise.all([
      userDocRef.collection("settings").doc("preferences").get(),
      userDocRef.collection("integrations").doc("anilist").get().catch(() => null),
      userDocRef.collection("integrations").doc("trakt").get().catch(() => null),
      safeCount(userDocRef.collection("expenses")),
      safeCount(userDocRef.collection("subscriptions")),
      safeCountWatchlists(userDocRef.collection("watchlists")),
      safeCount(userDocRef.collection("portfolio")),
      safeCount(userDocRef.collection("friends")),
    ]);

    const data = settingsSnap.exists ? settingsSnap.data() || {} : {};
    const integrationsData = (data.integrations && typeof data.integrations === "object" ? data.integrations : {}) as Record<string, any>;
    const diagnostics: AdminUserDiagnostics = {
      uid: authUser.uid,
      email: authUser.email || "",
      displayName: authUser.displayName || null,
      photoURL: authUser.photoURL || null,
      createdAt: authUser.metadata?.creationTime || null,
      lastSignInTime: authUser.metadata?.lastSignInTime || null,
      emailVerified: Boolean(authUser.emailVerified),
      providers: (authUser.providerData || []).map((p) => p.providerId),
      isPro: data.isPro === true,
      proSince: typeof data.proSince === "number" ? data.proSince : null,
      settings: {
        currency: typeof data.currency === "string" ? data.currency : null,
        salaryDay: typeof data.salaryDay === "number" ? data.salaryDay : null,
        aiOptOut: Boolean(data.aiOptOut),
        lastSeenRelease: typeof data.lastSeenRelease === "string" ? data.lastSeenRelease : null,
      },
      integrations: {
        anilist: Boolean(anilistSnap?.exists || integrationsData.anilist?.token),
        trakt: Boolean(traktSnap?.exists || integrationsData.trakt?.accessToken),
        letterboxd: Boolean(data.letterboxdUsername || integrationsData.letterboxd?.username),
        goodreads: Boolean(data.goodreadsUserId || integrationsData.goodreads?.userId),
      },
      counts: {
        expenses: expensesCount,
        subscriptions: subscriptionsCount,
        watchlist: watchlistCount,
        portfolio: portfolioCount,
        friends: friendsCount,
      },
    };

    return NextResponse.json({ user: diagnostics });
  }

  // List directory (up to 1000 Auth users), filter by query, cross-reference isPro
  const authUsers: Array<{
    uid: string;
    email: string;
    displayName: string | null;
    photoURL: string | null;
    createdAt: string | null;
    lastSignInTime: string | null;
    emailVerified: boolean;
    providers: string[];
  }> = [];

  let pageToken: string | undefined;
  do {
    const page = await auth.listUsers(1000, pageToken);
    for (const u of page.users) {
      authUsers.push({
        uid: u.uid,
        email: u.email || "",
        displayName: u.displayName || null,
        photoURL: u.photoURL || null,
        createdAt: u.metadata?.creationTime || null,
        lastSignInTime: u.metadata?.lastSignInTime || null,
        emailVerified: Boolean(u.emailVerified),
        providers: (u.providerData || []).map((p) => p.providerId),
      });
    }
    pageToken = page.pageToken;
  } while (pageToken);

  const filtered = query
    ? authUsers.filter(
        (u) =>
          u.email.toLowerCase().includes(query) ||
          (u.displayName && u.displayName.toLowerCase().includes(query)) ||
          u.uid.toLowerCase().includes(query)
      )
    : authUsers;

  filtered.sort((a, b) => {
    const tA = a.lastSignInTime ? Date.parse(a.lastSignInTime) : 0;
    const tB = b.lastSignInTime ? Date.parse(b.lastSignInTime) : 0;
    return tB - tA;
  });

  const sliced = filtered.slice(0, 30);

  // Batch fetch Pro status from users/{uid}/settings/preferences for the visible slice
  const proMap = new Map<string, boolean>();
  if (sliced.length > 0) {
    const docRefs = sliced.map((u) => db.collection("users").doc(u.uid).collection("settings").doc("preferences"));
    const snaps = await db.getAll(...docRefs);
    for (const snap of snaps) {
      if (snap.exists) {
        const ownerUid = snap.ref.parent.parent?.id;
        if (ownerUid) {
          proMap.set(ownerUid, snap.data()?.isPro === true);
        }
      }
    }
  }

  const users: AdminDirectoryUser[] = sliced.map((u) => ({
    ...u,
    isPro: proMap.get(u.uid) === true,
  }));

  return NextResponse.json({
    users,
    totalAuthUsers: authUsers.length,
    matchedCount: filtered.length,
  });
});

export const POST = withAdmin("POST /api/admin/users", async (req: NextRequest, adminSession: Session) => {
  const body = await req.json().catch(() => null);
  const action = body?.action;
  const uid = typeof body?.uid === "string" ? body.uid.trim() : "";

  if (action !== "clear-cache" || !uid) {
    throw new ApiError(400, "Valid action ('clear-cache') and uid are required.");
  }

  const targetSession: Session = {
    ...adminSession,
    uid,
    user: {
      ...adminSession.user,
      uid,
    },
  };

  await Promise.all([
    cacheInvalidate(expenseCacheKey(targetSession)).catch(() => {}),
    cacheInvalidate(subscriptionCacheKey(targetSession)).catch(() => {}),
    cacheInvalidate(sharedSubscriptionCacheKey(targetSession)).catch(() => {}),
    cacheInvalidate(watchlistCacheKey(targetSession)).catch(() => {}),
    cacheInvalidate(portfolioCacheKey(targetSession)).catch(() => {}),
    cacheInvalidate(settingsCacheKey(targetSession)).catch(() => {}),
    cacheInvalidate(friendsCacheKey(targetSession)).catch(() => {}),
    cacheInvalidate(healthAnalyticsCacheKey(targetSession)).catch(() => {}),
  ]);

  return NextResponse.json({
    success: true,
    message: `Cleared cached records for user ${uid.slice(0, 8)}…`,
  });
});
