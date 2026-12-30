import { createHash } from "crypto";
import { getApps, initializeApp, cert, type App } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, FieldValue, type Firestore } from "firebase-admin/firestore";
import { encrypt, decrypt, ApiError, env, cacheGet, cacheSet, cacheInvalidate } from "@/lib/utils";
import { sendResendEmail } from "@/lib/email/resend";
import { notifyError } from "@/lib/utils/error-notifier";
import { buildUnsubscribeUrl, buildGuestUnsubscribeUrl } from "@/lib/auth";
import { buildFriendNotificationEmail, buildSplitCreatedEmail } from "@/emails/templates/friends";
import { sendWebPush, isPushConfigured, type PushNotificationPayload } from "@/lib/push/web-push";
import {
  encryptAsset,
  decryptAsset,
  encryptValuationHistory,
  decryptValuationHistory,
  type ExpenseRecord,
  type SubscriptionRecord,
  type PortfolioRecord,
  type InvestmentAsset,
  type WatchlistItem,
  type DailyRecommendation,
} from "./firebase";
import {
  normalizeBillingCycle,
  normalizeCustomIntervalUnit,
  normalizeCustomIntervalValue,
} from "./repositories/subscriptions.repo";
import type { SharedSubscription } from "./validators/subscription.schema";
import type { ExpenseSplit } from "./validators/expense.schema";
import type { SharedSplit, FriendRequest } from "./validators/friend.schema";

let adminApp: App | null = null;

function getAdminApp(): App {
  if (adminApp) return adminApp;
  if (getApps().length > 0) {
    adminApp = getApps()[0]!;
    return adminApp;
  }

  const raw = env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) {
    throw new ApiError(500, "FIREBASE_SERVICE_ACCOUNT is not configured on this server.");
  }

  let parsed: { project_id?: string; client_email?: string; private_key?: string };
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new ApiError(500, "FIREBASE_SERVICE_ACCOUNT is not valid JSON.");
  }
  if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
    throw new ApiError(500, "FIREBASE_SERVICE_ACCOUNT is missing project_id, client_email, or private_key.");
  }

  adminApp = initializeApp({
    credential: cert({
      projectId: parsed.project_id,
      clientEmail: parsed.client_email,
      privateKey: parsed.private_key.replace(/\\n/g, "\n"),
    }),
  });
  return adminApp;
}

export function getAdminAuth(): Auth {
  return getAuth(getAdminApp());
}

export function getAdminDb(): Firestore {
  return getFirestore(getAdminApp());
}

export interface AdminUser {
  uid: string;
  email: string;
  displayName?: string | null;
  photoURL?: string | null;
  aiOptOut?: boolean;
}

export async function listAllUsers(): Promise<AdminUser[]> {
  const auth = getAdminAuth();
  const db = getAdminDb();
  const rawUsers: AdminUser[] = [];
  let pageToken: string | undefined;
  do {
    const page = await auth.listUsers(1000, pageToken);
    for (const u of page.users) {
      if (u.email) rawUsers.push({ uid: u.uid, email: u.email });
    }
    pageToken = page.pageToken;
  } while (pageToken);

  if (rawUsers.length === 0) return [];

  const activeUsers: AdminUser[] = [];
  const CHUNK_SIZE = 100;
  for (let i = 0; i < rawUsers.length; i += CHUNK_SIZE) {
    const chunk = rawUsers.slice(i, i + CHUNK_SIZE);
    try {
      const prefRefs = chunk.map((u) =>
        db.collection("users").doc(u.uid).collection("settings").doc("preferences")
      );
      const prefSnaps = await db.getAll(...prefRefs);

      const missingIndices: number[] = [];
      for (let j = 0; j < chunk.length; j++) {
        const snap = prefSnaps[j];
        if (snap?.exists) {
          if (snap.data()?.deleted === true) continue;
          activeUsers.push({
            ...chunk[j]!,
            aiOptOut: snap.data()?.aiOptOut === true,
          });
        } else {
          missingIndices.push(j);
        }
      }

      if (missingIndices.length > 0) {
        const legacyRefs = missingIndices.map((j) =>
          db.collection("settings").doc(chunk[j]!.uid)
        );
        const legacySnaps = await db.getAll(...legacyRefs);
        for (let k = 0; k < missingIndices.length; k++) {
          const snap = legacySnaps[k];
          if (snap?.exists && snap.data()?.deleted === true) continue;
          activeUsers.push(chunk[missingIndices[k]!]!);
        }
      }
    } catch (err) {
      console.warn(
        `[listAllUsers] Batch preference check failed for chunk ${i}..${i + chunk.length}:`,
        err instanceof Error ? err.message : String(err)
      );
      activeUsers.push(...chunk);
    }
  }
  return activeUsers;
}

export async function adminListExpenses(uid: string, sinceDate?: string): Promise<ExpenseRecord[]> {
  const db = getAdminDb();
  const baseRef = db.collection("users").doc(uid).collection("expenses");
  let snap = sinceDate ? await baseRef.where("date", ">=", sinceDate).get() : await baseRef.get();
  if (snap.empty) {
    const legacyBase = db.collection("expenses").where("userId", "==", uid);
    snap = sinceDate ? await legacyBase.where("date", ">=", sinceDate).get() : await legacyBase.get();
  }
  return snap.docs.map((doc) => {
    const data = doc.data();
    const title = decrypt(data.title || "");
    const category = decrypt(data.category || "");
    const notes = decrypt(data.notes || "");
    const amountStr = typeof data.amount === "string" ? decrypt(data.amount) : String(data.amount ?? "");
    const amountParsed = amountStr ? Number.parseFloat(amountStr) : null;
    let tags: string[] | undefined;
    if (typeof data.tags === "string" && data.tags) {
      try {
        const parsed = JSON.parse(decrypt(data.tags));
        if (Array.isArray(parsed)) tags = parsed;
      } catch {}
    }
    return {
      id: doc.id,
      title: title || "Untitled",
      amount: amountParsed === null || Number.isNaN(amountParsed) ? null : amountParsed,
      category: category || null,
      date: (data.date as string) || null,
      notes: notes || null,
      type: data.type === "income" ? "income" : "expense",
      ...(tags ? { tags } : {}),
      createdAt: typeof data.createdAt === "number" ? data.createdAt : 0,
    };
  });
}

const EMAIL_LOOKUP_CACHE_TTL = 10 * 60 * 1000;

function emailLookupCacheKey(email: string): string {
  const hash = createHash("sha256").update(email.trim().toLowerCase()).digest("hex").slice(0, 24);
  return `auth:email_lookup:${getFirebaseProjectId() || "default"}:${hash}`;
}

export async function adminFindUsersByEmails(emails: string[]): Promise<Map<string, AdminUser>> {
  const result = new Map<string, AdminUser>();
  const unique = Array.from(new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean)));
  if (unique.length === 0) return result;

  const missing: string[] = [];
  await Promise.all(
    unique.map(async (email) => {
      const cached = await cacheGet<{ found: boolean; user?: AdminUser }>(emailLookupCacheKey(email));
      if (cached) {
        if (cached.found && cached.user) {
          result.set(email, cached.user);
        }
      } else {
        missing.push(email);
      }
    })
  );

  if (missing.length === 0) return result;

  const auth = getAdminAuth();
  for (let i = 0; i < missing.length; i += 100) {
    const chunk = missing.slice(i, i + 100);
    try {
      const res = await auth.getUsers(chunk.map((email) => ({ email })));
      const foundInChunk = new Set<string>();
      for (const u of res.users) {
        if (u.email) {
          const normalized = u.email.toLowerCase();
          const adminUser: AdminUser = {
            uid: u.uid,
            email: u.email,
            displayName: u.displayName || null,
            photoURL: u.photoURL || null,
          };
          result.set(normalized, adminUser);
          foundInChunk.add(normalized);
          cacheSet(emailLookupCacheKey(normalized), { found: true, user: adminUser }, EMAIL_LOOKUP_CACHE_TTL).catch(() => {});
        }
      }
      for (const email of chunk) {
        if (!foundInChunk.has(email)) {
          cacheSet(emailLookupCacheKey(email), { found: false }, EMAIL_LOOKUP_CACHE_TTL).catch(() => {});
        }
      }
    } catch (err) {
      console.error("Failed to batch-lookup users by email:", err);
    }
  }
  return result;
}

export async function adminGetCalendarTokenVersion(uid: string): Promise<number> {
  const projectId = getFirebaseProjectId();
  if (projectId) {
    const cachedSettings = await cacheGet<{ calendarTokenVersion?: number }>(`settings:${projectId}:${uid}`);
    if (cachedSettings && typeof cachedSettings.calendarTokenVersion === "number") {
      return cachedSettings.calendarTokenVersion;
    }
  }
  const db = getAdminDb();
  let doc = await db.collection("users").doc(uid).collection("settings").doc("preferences").get();
  if (!doc.exists) {
    doc = await db.collection("settings").doc(uid).get();
  }
  const version = doc.exists ? Number(doc.data()?.calendarTokenVersion) : 1;
  return Number.isFinite(version) && version >= 1 ? version : 1;
}

export async function adminRegenerateCalendarToken(uid: string): Promise<number> {
  const current = await adminGetCalendarTokenVersion(uid);
  const next = current + 1;
  const db = getAdminDb();
  await db
    .collection("users")
    .doc(uid)
    .collection("settings")
    .doc("preferences")
    .set({ calendarTokenVersion: next, updatedAt: Date.now() }, { merge: true });
  const projectId = getFirebaseProjectId();
  if (projectId) {
    await cacheInvalidate(`settings:${projectId}:${uid}`).catch(() => {});
  }
  return next;
}

export async function adminListSubscriptionsCached(uid: string): Promise<SubscriptionRecord[]> {
  const projectId = getFirebaseProjectId();
  const cacheKey = projectId ? `subscriptions:${projectId}:${uid}` : null;
  if (cacheKey) {
    const cached = await cacheGet<SubscriptionRecord[]>(cacheKey);
    if (cached) return cached;
  }
  const records = await adminListSubscriptions(uid);
  if (cacheKey) {
    await cacheSet(cacheKey, records, ADMIN_SUBCOLLECTION_CACHE_TTL).catch(() => {});
  }
  return records;
}

export async function adminListSharedSubscriptionsCached(uid: string): Promise<SharedSubscription[]> {
  const projectId = getFirebaseProjectId();
  const cacheKey = projectId ? `shared_subscriptions:${projectId}:${uid}` : null;
  if (cacheKey) {
    const cached = await cacheGet<SharedSubscription[]>(cacheKey);
    if (cached) return cached;
  }
  const records = await adminListSharedSubscriptions(uid);
  if (cacheKey) {
    await cacheSet(cacheKey, records, ADMIN_SUBCOLLECTION_CACHE_TTL).catch(() => {});
  }
  return records;
}

export async function adminListSharedSubscriptions(uid: string): Promise<SharedSubscription[]> {
  const db = getAdminDb();
  const snap = await db.collection("users").doc(uid).collection("shared_subscriptions").get();
  if (snap.empty) return [];

  const valid: SharedSubscription[] = [];
  const staleRefs: FirebaseFirestore.DocumentReference[] = [];

  await Promise.all(
    snap.docs.map(async (doc) => {
      const data = doc.data();
      const ownerUid = String(data.ownerUid || "");
      const subscriptionId = String(data.subscriptionId || "");

      if (ownerUid && subscriptionId) {
        try {
          const ownerSubDoc = await db
            .collection("users")
            .doc(ownerUid)
            .collection("subscriptions")
            .doc(subscriptionId)
            .get();
          const ownerData = ownerSubDoc.data();
          if (!ownerSubDoc.exists || !ownerData?.isFamilyPlan) {
            staleRefs.push(doc.ref);
            return;
          }
        } catch {
          // keep on transient read failure
        }
      }

      const billingCycle = normalizeBillingCycle(data.billingCycle);
      const customIntervalValue = billingCycle === "custom" ? normalizeCustomIntervalValue(data.customIntervalValue) : null;
      const customIntervalUnit = billingCycle === "custom" ? (normalizeCustomIntervalUnit(data.customIntervalUnit) ?? "days") : null;

      valid.push({
        id: doc.id,
        sourceKey: String(data.sourceKey || doc.id),
        subscriptionId,
        ownerUid,
        ownerEmail: String(data.ownerEmail || ""),
        name: String(data.name || "Untitled"),
        icon: typeof data.icon === "string" ? data.icon : null,
        totalCost: typeof data.totalCost === "number" ? data.totalCost : 0,
        memberShare: typeof data.memberShare === "number" ? data.memberShare : 0,
        totalMembers: typeof data.totalMembers === "number" ? data.totalMembers : 2,
        billingCycle,
        ...(customIntervalValue !== null ? { customIntervalValue, customIntervalUnit } : {}),
        nextBillingDate: String(data.nextBillingDate || ""),
        paidForCycle: typeof data.paidForCycle === "string" ? data.paidForCycle : null,
        category: typeof data.category === "string" ? data.category : null,
        updatedAt: typeof data.updatedAt === "number" ? data.updatedAt : 0,
      });
    })
  );

  if (staleRefs.length > 0) {
    const batch = db.batch();
    staleRefs.forEach((ref) => batch.delete(ref));
    await batch.commit().catch(() => {});
  }

  return valid.sort((a, b) => a.nextBillingDate.localeCompare(b.nextBillingDate));
}

export async function adminDismissSharedSubscription(uid: string, id: string): Promise<void> {
  const db = getAdminDb();
  await db.collection("users").doc(uid).collection("shared_subscriptions").doc(id).delete();
  const projectId = getFirebaseProjectId();
  if (projectId) {
    await cacheInvalidate(`shared_subscriptions:${projectId}:${uid}`).catch(() => {});
  }
}

export async function adminSendPushToUser(
  uid: string,
  payload: PushNotificationPayload
): Promise<number> {
  if (!isPushConfigured()) return 0;
  try {
    const db = getAdminDb();
    const snap = await db.collection("users").doc(uid).collection("push_subscriptions").get();
    if (snap.empty) return 0;
    const results = await Promise.allSettled(
      snap.docs.map((doc) => {
        const d = doc.data();
        return sendWebPush(
          {
            endpoint: String(d.endpoint || ""),
            keys: {
              p256dh: String(d.keys?.p256dh || ""),
              auth: String(d.keys?.auth || ""),
            },
          },
          payload
        );
      })
    );
    return results.filter((r) => r.status === "fulfilled" && r.value).length;
  } catch (err) {
    console.error("Failed to send cross-user push to uid:", uid, err);
    return 0;
  }
}

export async function adminSyncSharedSubscription(
  ownerUid: string,
  ownerEmail: string,
  sub: SubscriptionRecord | null,
  subscriptionId: string
): Promise<{ syncedCount: number; removedCount: number }> {
  const db = getAdminDb();
  const sourceKey = `${ownerUid}_${subscriptionId}`;
  const syncIndexRef = db.collection("users").doc(ownerUid).collection("shared_sync_index").doc(subscriptionId);
  const syncIndexSnap = await syncIndexRef.get();
  const previousUids = Array.isArray(syncIndexSnap.data()?.memberUids)
    ? (syncIndexSnap.data()?.memberUids as string[])
    : [];

  const shouldShare = Boolean(
    sub &&
      sub.type !== "income" &&
      sub.isFamilyPlan &&
      sub.familyMembers &&
      sub.familyMembers.length > 0
  );

  const targetByUid = new Map<string, SharedSubscription>();
  if (shouldShare && sub) {
    const members = sub.familyMembers || [];
    const totalMembers = members.length + 1;
    const defaultShare = sub.cost / totalMembers;
    const continuumUsers = await adminFindUsersByEmails(members.map((m) => m.email));

    for (const member of members) {
      const memberUser = continuumUsers.get(member.email.trim().toLowerCase());
      if (!memberUser || memberUser.uid === ownerUid) continue;
      const memberShare = typeof member.share === "number" ? member.share : defaultShare;
      targetByUid.set(memberUser.uid, {
        id: sourceKey,
        sourceKey,
        subscriptionId,
        ownerUid,
        ownerEmail,
        name: sub.name,
        icon: sub.icon,
        totalCost: sub.cost,
        memberShare,
        totalMembers,
        billingCycle: sub.billingCycle,
        ...(sub.billingCycle === "custom" && sub.customIntervalValue
          ? { customIntervalValue: sub.customIntervalValue, customIntervalUnit: sub.customIntervalUnit ?? "days" }
          : {}),
        nextBillingDate: sub.nextBillingDate,
        paidForCycle: member.paidForCycle ?? null,
        category: sub.category ?? null,
        updatedAt: Date.now(),
      });
    }
  }

  let removedCount = 0;
  const batch = db.batch();
  for (const prevUid of previousUids) {
    if (!targetByUid.has(prevUid)) {
      batch.delete(db.collection("users").doc(prevUid).collection("shared_subscriptions").doc(sourceKey));
      removedCount++;
    }
  }

  const newlyAddedEntries: Array<[string, SharedSubscription]> = [];
  for (const [memberUid, payload] of targetByUid.entries()) {
    const ref = db
      .collection("users")
      .doc(memberUid)
      .collection("shared_subscriptions")
      .doc(sourceKey);
    batch.set(ref, payload);
    if (!previousUids.includes(memberUid)) {
      newlyAddedEntries.push([memberUid, payload]);
    }
  }

  if (targetByUid.size > 0) {
    batch.set(syncIndexRef, { memberUids: Array.from(targetByUid.keys()), updatedAt: Date.now() });
  } else if (syncIndexSnap.exists) {
    batch.delete(syncIndexRef);
  }

  if (removedCount > 0 || targetByUid.size > 0 || syncIndexSnap.exists) {
    await batch.commit();
    const projectId = getFirebaseProjectId();
    if (projectId) {
      const affectedUids = Array.from(new Set([...previousUids, ...Array.from(targetByUid.keys())]));
      await Promise.all(
        affectedUids.map((u) => cacheInvalidate(`shared_subscriptions:${projectId}:${u}`).catch(() => {}))
      );
    }
  }

  for (const [memberUid, payload] of newlyAddedEntries) {
    adminSendPushToUser(memberUid, {
      title: `Shared Plan: ${payload.name}`,
      body: `${ownerEmail} added you (your share: ₹${payload.memberShare.toFixed(2)}/${payload.billingCycle})`,
      url: "/dashboard?tab=expenses",
      tag: `shared-sub-${sourceKey}`,
    }).catch(() => {});
  }

  return { syncedCount: targetByUid.size, removedCount };
}

export async function adminSetFamilyMemberPaidStatus(opts: {
  ownerUid: string;
  ownerEmail: string;
  subscriptionId: string;
  memberEmail: string;
  paid: boolean;
  actor: "owner" | "member";
}): Promise<{ paidForCycle: string | null }> {
  const db = getAdminDb();
  const subRef = db.collection("users").doc(opts.ownerUid).collection("subscriptions").doc(opts.subscriptionId);
  const subSnap = await subRef.get();
  if (!subSnap.exists) {
    throw new ApiError(404, "Subscription not found.");
  }

  const data = subSnap.data() || {};
  const nextBillingDate = String(data.nextBillingDate || "");
  const subName = String(data.name || "Subscription");
  const billingCycle = normalizeBillingCycle(data.billingCycle);
  const cost = typeof data.cost === "number" ? data.cost : 0;
  const rawMembers = Array.isArray(data.familyMembers) ? (data.familyMembers as Array<Record<string, unknown>>) : [];
  const targetEmail = opts.memberEmail.trim().toLowerCase();

  const memberIdx = rawMembers.findIndex(
    (m) => typeof m.email === "string" && m.email.trim().toLowerCase() === targetEmail
  );
  if (memberIdx === -1) {
    throw new ApiError(403, "Member is not part of this family plan.");
  }

  const paidForCycle = opts.paid ? nextBillingDate : null;
  const updatedMembers = rawMembers.map((m, idx) =>
    idx === memberIdx ? { ...m, paidForCycle } : m
  );

  await subRef.set({ familyMembers: updatedMembers }, { merge: true });

  const projectId = env.FIREBASE_CONFIG ? (JSON.parse(env.FIREBASE_CONFIG) as { projectId?: string }).projectId : undefined;
  if (projectId) {
    await cacheInvalidate(`subscriptions:${projectId}:${opts.ownerUid}`).catch(() => {});
  }

  const memberCount = rawMembers.length + 1;
  const targetMember = rawMembers[memberIdx]!;
  const memberShare = typeof targetMember.share === "number" ? targetMember.share : cost / memberCount;
  const continuumUsers = await adminFindUsersByEmails([targetEmail]);
  const memberUser = continuumUsers.get(targetEmail);

  if (memberUser) {
    const sourceKey = `${opts.ownerUid}_${opts.subscriptionId}`;
    await db
      .collection("users")
      .doc(memberUser.uid)
      .collection("shared_subscriptions")
      .doc(sourceKey)
      .set({ paidForCycle, updatedAt: Date.now() }, { merge: true })
      .catch(() => {});
    const projectId = getFirebaseProjectId();
    if (projectId) {
      await cacheInvalidate(`shared_subscriptions:${projectId}:${memberUser.uid}`).catch(() => {});
    }
  }

  if (opts.paid) {
    if (opts.actor === "member") {
      adminSendPushToUser(opts.ownerUid, {
        title: `${subName} — Share Paid`,
        body: `${targetEmail} marked their ${billingCycle} share (₹${memberShare.toFixed(2)}) as paid.`,
        url: "/dashboard?tab=expenses",
        tag: `sub-paid-${opts.subscriptionId}`,
      }).catch(() => {});
    } else if (memberUser) {
      adminSendPushToUser(memberUser.uid, {
        title: `${subName} — Marked Paid`,
        body: `${opts.ownerEmail} marked your share for ${nextBillingDate} as paid.`,
        url: "/dashboard?tab=expenses",
        tag: `sub-paid-${opts.subscriptionId}`,
      }).catch(() => {});
    }
  }

  return { paidForCycle };
}

const ADMIN_SUBCOLLECTION_CACHE_TTL = 3_600_000;

function getFirebaseProjectId(): string | undefined {
  if (!env.FIREBASE_CONFIG) return undefined;
  try {
    return (JSON.parse(env.FIREBASE_CONFIG) as { projectId?: string }).projectId;
  } catch {
    return undefined;
  }
}

function sharedSplitsCacheKey(uid: string): string {
  return `shared_splits:${getFirebaseProjectId() || "default"}:${uid}`;
}

function friendRequestsCacheKey(uid: string): string {
  return `friend_requests:${getFirebaseProjectId() || "default"}:${uid}`;
}

export async function adminListSharedSplits(uid: string): Promise<SharedSplit[]> {
  const cacheKey = sharedSplitsCacheKey(uid);
  const cached = await cacheGet<SharedSplit[]>(cacheKey);
  if (cached) return cached;

  const db = getAdminDb();
  const snap = await db.collection("users").doc(uid).collection("shared_splits").get();
  const records = snap.docs
    .map((doc) => {
      const d = doc.data();
      return {
        id: doc.id,
        ownerUid: String(d.ownerUid || ""),
        ownerEmail: String(d.ownerEmail || ""),
        ownerName: typeof d.ownerName === "string" ? d.ownerName : null,
        expenseId: String(d.expenseId || ""),
        title: String(d.title || "Shared Expense"),
        totalAmount: typeof d.totalAmount === "number" ? d.totalAmount : 0,
        friendShare: typeof d.friendShare === "number" ? d.friendShare : 0,
        category: typeof d.category === "string" ? d.category : null,
        date: typeof d.date === "string" ? d.date : null,
        status: (d.status === "settled" ? "settled" : "open") as "open" | "settled",
        settledAt: typeof d.settledAt === "number" ? d.settledAt : null,
        settledBy: d.settledBy === "owner" || d.settledBy === "friend" ? d.settledBy : null,
        createdAt: typeof d.createdAt === "number" ? d.createdAt : 0,
        updatedAt: typeof d.updatedAt === "number" ? d.updatedAt : 0,
      };
    })
    .sort((a, b) => (b.date || "").localeCompare(a.date || "") || b.updatedAt - a.updatedAt);

  await cacheSet(cacheKey, records, ADMIN_SUBCOLLECTION_CACHE_TTL).catch(() => {});
  return records;
}

export async function adminSyncExpenseSplits(opts: {
  ownerUid: string;
  ownerEmail: string;
  ownerName?: string | null;
  expenseId: string;
  title: string;
  totalAmount: number;
  category?: string | null;
  date?: string | null;
  splits?: ExpenseSplit[] | null;
  previousSplits?: ExpenseSplit[] | null;
}): Promise<void> {
  const currentFriendSplits = (opts.splits || []).filter(
    (s) => typeof s.friendEmail === "string" && s.friendEmail.trim().length > 0
  );
  const prevEmails = new Set(
    (opts.previousSplits || [])
      .map((s) => (typeof s.friendEmail === "string" ? s.friendEmail.trim().toLowerCase() : ""))
      .filter(Boolean)
  );
  const currentEmails = new Set(
    currentFriendSplits.map((s) => s.friendEmail!.trim().toLowerCase())
  );

  const allEmails = Array.from(new Set([...prevEmails, ...currentEmails])).filter(
    (email) => email !== opts.ownerEmail.trim().toLowerCase()
  );
  if (allEmails.length === 0) return;

  const continuumUsers = await adminFindUsersByEmails(allEmails);
  const db = getAdminDb();
  const docId = `${opts.ownerUid}_${opts.expenseId}`;
  const now = Date.now();

  if (continuumUsers.size > 0) {
    const removedEmails = Array.from(prevEmails).filter((e) => !currentEmails.has(e));
    for (const email of removedEmails) {
      const user = continuumUsers.get(email);
      if (!user) continue;
      await db.collection("users").doc(user.uid).collection("shared_splits").doc(docId).delete().catch(() => {});
      await cacheInvalidate(sharedSplitsCacheKey(user.uid)).catch(() => {});
    }
  }

  let resolvedOwnerName = opts.ownerName || null;
  const hasAnyNewSplit = currentFriendSplits.some((split) => {
    const email = split.friendEmail!.trim().toLowerCase();
    return email !== opts.ownerEmail.trim().toLowerCase() && !prevEmails.has(email) && (split.status || "open") === "open";
  });

  if (hasAnyNewSplit && !resolvedOwnerName) {
    try {
      const ownerRecord = await getAdminAuth().getUser(opts.ownerUid);
      if (ownerRecord.displayName) resolvedOwnerName = ownerRecord.displayName;
    } catch {}
  }

  for (const split of currentFriendSplits) {
    const email = split.friendEmail!.trim().toLowerCase();
    if (!email || email === opts.ownerEmail.trim().toLowerCase()) continue;
    const user = continuumUsers.get(email);

    const isNewSplit = !prevEmails.has(email) && (split.status || "open") === "open";

    if (user) {
      await db
        .collection("users")
        .doc(user.uid)
        .collection("shared_splits")
        .doc(docId)
        .set(
          {
            ownerUid: opts.ownerUid,
            ownerEmail: opts.ownerEmail,
            ownerName: resolvedOwnerName,
            expenseId: opts.expenseId,
            title: opts.title,
            totalAmount: opts.totalAmount,
            friendShare: split.amount,
            category: opts.category || null,
            date: opts.date || null,
            status: split.status === "settled" ? "settled" : "open",
            settledAt: split.settledAt ?? null,
            settledBy: split.settledBy ?? null,
            createdAt: now,
            updatedAt: now,
          },
          { merge: true }
        )
        .catch(() => {});
      await cacheInvalidate(sharedSplitsCacheKey(user.uid)).catch(() => {});

      if (isNewSplit) {
        adminSendPushToUser(user.uid, {
          title: `${resolvedOwnerName || opts.ownerEmail} split an expense`,
          body: `${opts.title} — Your share: ₹${split.amount.toFixed(2)}`,
          url: "/dashboard?tab=expenses",
          tag: `split-${opts.expenseId}`,
        }).catch(() => {});
      }
    }

    if (isNewSplit && env.RESEND_API_KEY) {
      sendSplitCreatedNotificationEmail({
        toEmail: email,
        friendName: split.label,
        continuumUid: user?.uid || null,
        expenseTitle: opts.title,
        totalAmount: opts.totalAmount,
        friendShare: split.amount,
        category: opts.category || null,
        date: opts.date || null,
        ownerName: resolvedOwnerName,
        ownerEmail: opts.ownerEmail,
      }).catch(() => {});
    }
  }
}

export async function adminSettleFriendSplit(opts: {
  ownerUid: string;
  ownerEmail: string;
  expenseId: string;
  actor: "owner" | "friend";
  friendEmail?: string | null;
  friendLabel?: string | null;
  friendUid?: string;
  logExpenseForFriend?: boolean;
}): Promise<{
  alreadySettled: boolean;
  updatedAmount: number;
  settledShare: number;
  splits: ExpenseSplit[];
  loggedExpenseId?: string;
}> {
  const db = getAdminDb();
  const expRef = db.collection("users").doc(opts.ownerUid).collection("expenses").doc(opts.expenseId);
  const targetEmail = opts.friendEmail?.trim().toLowerCase() || "";
  const targetLabel = opts.friendLabel?.trim().toLowerCase() || "";

  const txResult = await db.runTransaction(async (tx) => {
    const expSnap = await tx.get(expRef);
    if (!expSnap.exists) {
      throw new ApiError(404, "Shared expense not found.");
    }

    const data = expSnap.data() || {};
    const title = decrypt(String(data.title || "")) || "Shared Expense";
    const category = decrypt(String(data.category || "")) || "Other";
    const date = typeof data.date === "string" && data.date ? data.date : new Date().toISOString().slice(0, 10);
    const amountStr = typeof data.amount === "string" ? decrypt(data.amount) : String(data.amount ?? "0");
    const currentAmount = Number.parseFloat(amountStr) || 0;

    let splits: ExpenseSplit[] = [];
    if (typeof data.splits === "string" && data.splits) {
      try {
        const parsed = JSON.parse(decrypt(data.splits));
        if (Array.isArray(parsed)) splits = parsed;
      } catch {
        splits = [];
      }
    }

    const splitIdx = splits.findIndex((s) => {
      if (targetEmail && typeof s.friendEmail === "string" && s.friendEmail.trim().toLowerCase() === targetEmail) {
        return true;
      }
      if (opts.actor === "owner" && targetLabel && s.label.trim().toLowerCase() === targetLabel) {
        return true;
      }
      return false;
    });

    if (splitIdx === -1) {
      throw new ApiError(403, "You are not listed in this expense's splits.");
    }

    const targetSplit = splits[splitIdx]!;
    if (targetSplit.status === "settled") {
      return {
        alreadySettled: true as const,
        updatedAmount: currentAmount,
        settledShare: targetSplit.amount,
        splits,
        title,
        category,
        date,
        targetSplit,
        now: Date.now(),
      };
    }

    const now = Date.now();
    const updatedSplits: ExpenseSplit[] = splits.map((s, idx) =>
      idx === splitIdx
        ? {
            ...s,
            status: "settled",
            settledAt: now,
            settledBy: opts.actor,
          }
        : s
    );

    // Reduce the owner's logged expense amount by the settled share (Option B)
    const updatedAmount = Math.max(0, Number((currentAmount - targetSplit.amount).toFixed(2)));

    tx.set(
      expRef,
      {
        amount: encrypt(String(updatedAmount)),
        splits: encrypt(JSON.stringify(updatedSplits)),
      },
      { merge: true }
    );

    return {
      alreadySettled: false as const,
      updatedAmount,
      settledShare: targetSplit.amount,
      splits: updatedSplits,
      title,
      category,
      date,
      targetSplit,
      now,
    };
  });

  if (txResult.alreadySettled) {
    return {
      alreadySettled: true,
      updatedAmount: txResult.updatedAmount,
      settledShare: txResult.settledShare,
      splits: txResult.splits,
    };
  }

  const { updatedAmount, splits: updatedSplits, title, category, date, targetSplit, now } = txResult;

  const projectId = getFirebaseProjectId();
  if (projectId) {
    await cacheInvalidate(`expenses:v2:${projectId}:${opts.ownerUid}`).catch(() => {});
  }

  let loggedExpenseId: string | undefined;
  if (opts.actor === "friend" && opts.logExpenseForFriend !== false && opts.friendUid) {
    let ownerDisplay = opts.ownerEmail;
    try {
      const ownerRecord = await getAdminAuth().getUser(opts.ownerUid);
      if (ownerRecord.displayName) {
        ownerDisplay = ownerRecord.displayName;
      }
    } catch {}
    const idempotencyKey = `split_settle_${opts.ownerUid}_${opts.expenseId}`;
    const created = await adminCreateIdempotentExpense(opts.friendUid, idempotencyKey, {
      title,
      amount: targetSplit.amount,
      category,
      date,
      notes: `Split with ${ownerDisplay}`,
      type: "expense",
      tags: ["split-settled"],
    });
    loggedExpenseId = created.id;
    if (projectId) {
      await cacheInvalidate(`expenses:v2:${projectId}:${opts.friendUid}`).catch(() => {});
    }
  }

  const resolvedEmail = targetSplit.friendEmail?.trim().toLowerCase() || targetEmail;
  if (resolvedEmail) {
    const continuumUsers = await adminFindUsersByEmails([resolvedEmail]);
    const friendUser = continuumUsers.get(resolvedEmail);
    if (friendUser) {
      const docId = `${opts.ownerUid}_${opts.expenseId}`;
      await db
        .collection("users")
        .doc(friendUser.uid)
        .collection("shared_splits")
        .doc(docId)
        .set(
          {
            status: "settled",
            settledAt: now,
            settledBy: opts.actor,
            updatedAt: now,
          },
          { merge: true }
        )
        .catch(() => {});
      await cacheInvalidate(sharedSplitsCacheKey(friendUser.uid)).catch(() => {});

      if (opts.actor === "owner") {
        adminSendPushToUser(friendUser.uid, {
          title: `${title} — Split Settled`,
          body: `${opts.ownerEmail} marked your share (₹${targetSplit.amount.toFixed(2)}) as settled.`,
          url: "/dashboard?tab=expenses",
          tag: `split-settled-${opts.expenseId}`,
        }).catch(() => {});
      }
    }
  }

  if (opts.actor === "friend") {
    adminSendPushToUser(opts.ownerUid, {
      title: `${title} — Share Settled`,
      body: `${resolvedEmail || "Your friend"} paid ₹${targetSplit.amount.toFixed(2)}. Your expense was updated to ₹${updatedAmount.toFixed(2)}.`,
      url: "/dashboard?tab=expenses",
      tag: `split-settled-${opts.expenseId}`,
    }).catch(() => {});
  }

  return {
    alreadySettled: false,
    updatedAmount,
    settledShare: targetSplit.amount,
    splits: updatedSplits,
    ...(loggedExpenseId ? { loggedExpenseId } : {}),
  };
}

async function sendSplitCreatedNotificationEmail(opts: {
  toEmail: string;
  friendName?: string | null;
  continuumUid?: string | null;
  expenseTitle: string;
  totalAmount: number;
  friendShare: number;
  category?: string | null;
  date?: string | null;
  ownerName?: string | null;
  ownerEmail: string;
}): Promise<void> {
  if (!env.RESEND_API_KEY || !opts.toEmail) return;
  try {
    const isContinuumUser = Boolean(opts.continuumUid);
    if (opts.continuumUid) {
      const prefs = await adminGetEmailSubscriptions(opts.continuumUid);
      if (!prefs.expenses) return;
    } else {
      const guestOptedOut = await adminIsGuestEmailUnsubscribed(opts.toEmail);
      if (guestOptedOut) return;
    }

    const unsubscribeUrl = opts.continuumUid
      ? buildUnsubscribeUrl(opts.continuumUid, "expenses")
      : buildGuestUnsubscribeUrl(opts.toEmail);
    let appUrl = env.APP_URL || "https://continuum-home.vercel.app";
    while (appUrl.endsWith("/")) appUrl = appUrl.slice(0, -1);

    const { subject, html } = buildSplitCreatedEmail({
      expenseTitle: opts.expenseTitle,
      totalAmount: opts.totalAmount,
      friendShare: opts.friendShare,
      category: opts.category,
      date: opts.date,
      ownerName: opts.ownerName,
      ownerEmail: opts.ownerEmail,
      friendName: opts.friendName,
      isContinuumUser,
      appUrl,
      unsubscribeUrl,
    });

    const headers: Record<string, string> = {};
    if (unsubscribeUrl) {
      headers["List-Unsubscribe"] = `<${unsubscribeUrl}>`;
      headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click";
    }

    const res = await sendResendEmail({
      to: opts.toEmail,
      subject,
      html,
      headers,
    });
    if (!res.ok && res.error) {
      console.warn("Split notification email failed:", res.error);
      notifyError({
        context: "Split Notification Email",
        error: new Error(res.error),
        status: 502,
        isCritical: false,
        userId: opts.continuumUid || null,
        extraFields: { Recipient: opts.toEmail },
      });
    }
  } catch (err) {
    console.warn("Split notification email failed:", err);
    notifyError({
      context: "Split Notification Email",
      error: err,
      status: 502,
      isCritical: false,
      userId: opts.continuumUid || null,
      extraFields: { Recipient: opts.toEmail },
    });
  }
}

async function sendFriendNotificationEmail(opts: {
  toEmail: string;
  toUid?: string | null;
  subject: string;
  badgeLabel: string;
  accentColor?: string;
  heading: string;
  subtitle: string;
  cardLabel: string;
  cardTitle: string;
  cardSubtitle?: string | null;
  ctaLabel: string;
  ctaPath?: string;
  note: string;
}): Promise<void> {
  if (!env.RESEND_API_KEY || !opts.toEmail) return;
  try {
    if (opts.toUid) {
      const prefs = await adminGetEmailSubscriptions(opts.toUid);
      if (!prefs.expenses) return;
    }
    let appUrl = env.APP_URL || "https://continuum-home.vercel.app";
    while (appUrl.endsWith("/")) appUrl = appUrl.slice(0, -1);
    const unsubscribeUrl = opts.toUid ? buildUnsubscribeUrl(opts.toUid, "expenses") : undefined;

    const { subject, html } = buildFriendNotificationEmail({
      subject: opts.subject,
      badgeLabel: opts.badgeLabel,
      accentColor: opts.accentColor,
      heading: opts.heading,
      subtitle: opts.subtitle,
      cardLabel: opts.cardLabel,
      cardTitle: opts.cardTitle,
      cardSubtitle: opts.cardSubtitle,
      ctaLabel: opts.ctaLabel,
      ctaPath: opts.ctaPath,
      note: opts.note,
      appUrl,
      unsubscribeUrl,
    });

    const headers: Record<string, string> = {};
    if (unsubscribeUrl) {
      headers["List-Unsubscribe"] = `<${unsubscribeUrl}>`;
      headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click";
    }

    const res = await sendResendEmail({
      to: opts.toEmail,
      subject,
      html,
      headers,
    });
    if (!res.ok && res.error) {
      console.warn("Friend notification email failed:", res.error);
      notifyError({
        context: "Friend Notification Email",
        error: new Error(res.error),
        status: 502,
        isCritical: false,
        userId: opts.toUid || null,
        extraFields: { Recipient: opts.toEmail },
      });
    }
  } catch (err) {
    console.warn("Friend notification email failed:", err);
    notifyError({
      context: "Friend Notification Email",
      error: err,
      status: 502,
      isCritical: false,
      userId: opts.toUid || null,
      extraFields: { Recipient: opts.toEmail },
    });
  }
}

export async function adminSendFriendRequest(opts: {
  fromUid: string;
  fromEmail: string;
  fromName?: string | null;
  fromPhotoURL?: string | null;
  toEmail: string;
}): Promise<void> {
  const targetEmail = opts.toEmail.trim().toLowerCase();
  if (!targetEmail || targetEmail === opts.fromEmail.trim().toLowerCase()) return;
  const found = await adminFindUsersByEmails([targetEmail]);
  const targetUser = found.get(targetEmail);
  if (!targetUser) return;

  let senderName = opts.fromName || null;
  let senderPhotoURL = opts.fromPhotoURL || null;
  if (!senderName || !senderPhotoURL) {
    try {
      const senderRecord = await getAdminAuth().getUser(opts.fromUid);
      if (!senderName && senderRecord.displayName) senderName = senderRecord.displayName;
      if (!senderPhotoURL && senderRecord.photoURL) senderPhotoURL = senderRecord.photoURL;
    } catch {}
  }

  const db = getAdminDb();
  await db
    .collection("users")
    .doc(targetUser.uid)
    .collection("friend_requests")
    .doc(opts.fromUid)
    .set(
      {
        fromUid: opts.fromUid,
        fromEmail: opts.fromEmail.trim().toLowerCase(),
        fromName: senderName,
        fromPhotoURL: senderPhotoURL,
        createdAt: Date.now(),
      },
      { merge: true }
    )
    .catch(() => {});
  await cacheInvalidate(friendRequestsCacheKey(targetUser.uid)).catch(() => {});

  const displaySender = senderName || opts.fromEmail;
  adminSendPushToUser(targetUser.uid, {
    title: "New Friend Request",
    body: `${displaySender} added you on Continuum Home.`,
    url: "/dashboard?tab=expenses",
    tag: `friend-req-${opts.fromUid}`,
  }).catch(() => {});

  sendFriendNotificationEmail({
    toEmail: targetUser.email,
    toUid: targetUser.uid,
    subject: `${displaySender} sent you a friend request`,
    badgeLabel: "Friend Request",
    heading: "New Friend Request",
    subtitle: `${displaySender} wants to connect with you on Continuum Home so you can split expenses and share family plans together.`,
    cardLabel: "From",
    cardTitle: displaySender,
    cardSubtitle: opts.fromEmail,
    ctaLabel: "View Friend Request",
    note: `Friend request sent by ${opts.fromEmail} via Continuum Home.`,
  }).catch(() => {});
}

export async function adminListFriendRequests(uid: string): Promise<FriendRequest[]> {
  const cacheKey = friendRequestsCacheKey(uid);
  const cached = await cacheGet<FriendRequest[]>(cacheKey);
  if (cached) return cached;

  const db = getAdminDb();
  const snap = await db.collection("users").doc(uid).collection("friend_requests").get();
  const records = snap.docs
    .map((doc) => {
      const d = doc.data();
      return {
        id: doc.id,
        fromUid: String(d.fromUid || doc.id),
        fromEmail: String(d.fromEmail || ""),
        fromName: typeof d.fromName === "string" ? d.fromName : null,
        fromPhotoURL: typeof d.fromPhotoURL === "string" ? d.fromPhotoURL : null,
        createdAt: typeof d.createdAt === "number" ? d.createdAt : 0,
      };
    })
    .sort((a, b) => b.createdAt - a.createdAt);

  await cacheSet(cacheKey, records, ADMIN_SUBCOLLECTION_CACHE_TTL).catch(() => {});
  return records;
}

export async function adminGetFriendRequest(uid: string, requestId: string): Promise<FriendRequest | null> {
  const db = getAdminDb();
  const snap = await db.collection("users").doc(uid).collection("friend_requests").doc(requestId).get();
  if (!snap.exists) return null;
  const d = snap.data() || {};
  return {
    id: snap.id,
    fromUid: String(d.fromUid || snap.id),
    fromEmail: String(d.fromEmail || ""),
    fromName: typeof d.fromName === "string" ? d.fromName : null,
    fromPhotoURL: typeof d.fromPhotoURL === "string" ? d.fromPhotoURL : null,
    createdAt: typeof d.createdAt === "number" ? d.createdAt : 0,
  };
}

export async function adminDismissFriendRequest(uid: string, requestId: string): Promise<void> {
  const db = getAdminDb();
  await db.collection("users").doc(uid).collection("friend_requests").doc(requestId).delete().catch(() => {});
  await cacheInvalidate(friendRequestsCacheKey(uid)).catch(() => {});
}

export async function adminMarkFriendConnected(
  ownerUid: string,
  friendEmail: string
): Promise<void> {
  const db = getAdminDb();
  const normalized = friendEmail.trim().toLowerCase();
  if (!normalized) return;

  const found = await adminFindUsersByEmails([normalized]);
  const accepter = found.get(normalized);

  const snap = await db
    .collection("users")
    .doc(ownerUid)
    .collection("friends")
    .where("email", "==", normalized)
    .get();
  if (!snap.empty) {
    await Promise.all(
      snap.docs.map((doc) =>
        doc.ref.set(
          {
            connectionStatus: "connected",
            isContinuumUser: true,
            ...(accepter?.photoURL ? { photoURL: accepter.photoURL } : {}),
            updatedAt: Date.now(),
          },
          { merge: true }
        )
      )
    );
    const projectId = getFirebaseProjectId();
    if (projectId) {
      await cacheInvalidate(`friends:${projectId}:${ownerUid}`).catch(() => {});
    }
  }

  const accepterDisplay = accepter?.displayName || normalized;
  adminSendPushToUser(ownerUid, {
    title: "Friend Request Accepted",
    body: `${accepterDisplay} accepted your friend request on Continuum Home.`,
    url: "/dashboard?tab=expenses",
    tag: `friend-accept-${normalized}`,
  }).catch(() => {});

  try {
    const ownerRecord = await getAdminAuth().getUser(ownerUid);
    if (ownerRecord.email) {
      sendFriendNotificationEmail({
        toEmail: ownerRecord.email,
        toUid: ownerUid,
        subject: `${accepterDisplay} accepted your friend request`,
        badgeLabel: "Connected",
        accentColor: "#16a34a",
        heading: "Friend Request Accepted",
        subtitle: `${accepterDisplay} accepted your friend request on Continuum Home. You are now connected for split logs and shared plans.`,
        cardLabel: "Now Connected",
        cardTitle: accepterDisplay,
        cardSubtitle: normalized,
        ctaLabel: "Open Friends",
        note: `Connection confirmed on Continuum Home.`,
      }).catch(() => {});
    }
  } catch {}
}

export async function adminListSubscriptions(uid: string): Promise<SubscriptionRecord[]> {
  const db = getAdminDb();
  let snap = await db.collection("users").doc(uid).collection("subscriptions").get();
  if (snap.empty) {
    snap = await db.collection("subscriptions").where("userId", "==", uid).get();
  }
  return snap.docs
    .map((doc) => {
      const data = doc.data();
      const rawMembers = Array.isArray(data.familyMembers) ? data.familyMembers : [];
      const familyMembers = rawMembers
        .filter((m): m is Record<string, unknown> => typeof m === "object" && m !== null && typeof (m as Record<string, unknown>).name === "string" && typeof (m as Record<string, unknown>).email === "string")
        .map((m) => ({
          name: m.name as string,
          email: (m.email as string).toLowerCase(),
          ...(typeof m.share === "number" ? { share: m.share } : {}),
          ...(typeof m.paidForCycle === "string" ? { paidForCycle: m.paidForCycle } : {}),
        }));
      const billingCycle = normalizeBillingCycle(data.billingCycle);
      const customIntervalValue = billingCycle === "custom" ? normalizeCustomIntervalValue(data.customIntervalValue) : null;
      const customIntervalUnit = billingCycle === "custom" ? (normalizeCustomIntervalUnit(data.customIntervalUnit) ?? "days") : null;
      return {
        id: doc.id,
        name: (data.name as string) || "Untitled",
        cost: typeof data.cost === "number" ? data.cost : 0,
        billingCycle,
        ...(customIntervalValue !== null ? { customIntervalValue, customIntervalUnit } : {}),
        nextBillingDate: (data.nextBillingDate as string) || "",
        icon: (data.icon as string) || null,
        type: (data.type === "income" ? "income" : "expense") as SubscriptionRecord["type"],
        autoPost: Boolean(data.autoPost),
        category: typeof data.category === "string" ? data.category : null,
        tags: Array.isArray(data.tags) ? data.tags.filter((t): t is string => typeof t === "string") : undefined,
        ...(data.isFamilyPlan ? { isFamilyPlan: true } : {}),
        ...(typeof data.sendMemberEmails === "boolean" ? { sendMemberEmails: data.sendMemberEmails } : {}),
        ...(familyMembers.length > 0 ? { familyMembers } : {}),
        lastAutoPostedDate: typeof data.lastAutoPostedDate === "string" ? data.lastAutoPostedDate : null,
        createdAt: typeof data.createdAt === "number" ? data.createdAt : 0,
      };
    })
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function adminCreateIdempotentExpense(
  uid: string,
  idempotencyKey: string,
  entry: {
    title: string;
    amount: number;
    category?: string | null;
    date: string;
    notes?: string | null;
    type?: "expense" | "income";
    tags?: string[] | null;
  }
): Promise<{ id: string; created: boolean }> {
  const db = getAdminDb();
  const docRef = db.collection("users").doc(uid).collection("expenses").doc(idempotencyKey);
  try {
    await docRef.create({
      userId: uid,
      title: encrypt(entry.title),
      amount: encrypt(String(entry.amount)),
      category: entry.category ? encrypt(entry.category) : null,
      date: entry.date,
      notes: entry.notes ? encrypt(entry.notes) : null,
      type: entry.type === "income" ? "income" : "expense",
      tags: entry.tags && entry.tags.length > 0 ? encrypt(JSON.stringify(entry.tags)) : null,
      splits: null,
      idempotencyKey,
      createdAt: Date.now(),
    });
    return { id: idempotencyKey, created: true };
  } catch (err: unknown) {
    const code = (err as { code?: number | string })?.code;
    if (code === 6 || code === "already-exists") {
      return { id: idempotencyKey, created: false };
    }
    throw err;
  }
}

export async function adminUpdateSubscription(
  uid: string,
  id: string,
  updates: Record<string, unknown>
): Promise<void> {
  const db = getAdminDb();
  await db.collection("users").doc(uid).collection("subscriptions").doc(id).set(updates, { merge: true });
}

export async function adminGetPortfolio(uid: string): Promise<PortfolioRecord | null> {
  const db = getAdminDb();
  let doc = await db.collection("users").doc(uid).collection("portfolio").doc("summary").get();
  if (!doc.exists) {
    doc = await db.collection("portfolios").doc(uid).get();
  }
  if (!doc.exists) return null;
  const data = doc.data() || {};
  const assetsRaw = Array.isArray(data.assets) ? (data.assets as Record<string, unknown>[]) : [];
  const assets: InvestmentAsset[] = assetsRaw.map(decryptAsset);
  const valHistoryRaw =
    data.valuationHistory && typeof data.valuationHistory === "object" ? (data.valuationHistory as Record<string, unknown>) : {};
  return {
    id: uid,
    assets,
    updatedAt: typeof data.updatedAt === "number" ? data.updatedAt : 0,
    valuationHistory: decryptValuationHistory(valHistoryRaw),
  };
}

export async function adminUpdatePortfolioValuationHistory(uid: string, valuationHistory: Record<string, number>): Promise<void> {
  const db = getAdminDb();
  await db.collection("portfolios").doc(uid).set({ valuationHistory: encryptValuationHistory(valuationHistory), updatedAt: Date.now() }, { merge: true });
}

export async function adminUpdatePortfolioAssets(uid: string, assets: InvestmentAsset[]): Promise<void> {
  const db = getAdminDb();
  await db.collection("portfolios").doc(uid).set({ assets: assets.map(encryptAsset), updatedAt: Date.now() }, { merge: true });
}

export async function adminReEncryptExpense(
  uid: string,
  id: string,
  entry: { title: string; amount: number | null; category: string | null; notes: string | null }
): Promise<void> {
  const db = getAdminDb();
  await db.collection("users").doc(uid).collection("expenses").doc(id).set(
    {
      userId: uid,
      title: encrypt(entry.title),
      amount: entry.amount !== null ? encrypt(String(entry.amount)) : null,
      category: entry.category ? encrypt(entry.category) : null,
      notes: entry.notes ? encrypt(entry.notes) : null,
    },
    { merge: true }
  );
}

export async function adminListWatchlist(uid: string): Promise<WatchlistItem[]> {
  const db = getAdminDb();
  let doc = await db.collection("users").doc(uid).collection("watchlists").doc("default").get();
  if (!doc.exists) {
    doc = await db.collection("watchlists").doc(uid).get();
  }
  if (!doc.exists) return [];
  const data = doc.data() || {};
  const itemsMap = data.items && typeof data.items === "object" ? (data.items as Record<string, WatchlistItem>) : {};
  return Object.entries(itemsMap)
    .map(([id, item]) => ({ ...item, id }))
    .filter((item) => typeof item.title === "string" && item.title.length > 0);
}

export interface EmailSubscriptions {
  expenses: boolean;
  portfolio: boolean;
  subscriptions: boolean;
}

export async function adminGetEmailSubscriptions(uid: string): Promise<EmailSubscriptions> {
  const db = getAdminDb();
  let doc = await db.collection("users").doc(uid).collection("settings").doc("preferences").get();
  if (!doc.exists) {
    doc = await db.collection("settings").doc(uid).get();
  }
  if (doc.exists && doc.data()?.deleted === true) {
    return { expenses: false, portfolio: false, subscriptions: false };
  }
  const raw = (doc.exists ? doc.data()?.emailSubscriptions : undefined) || {};
  return {
    expenses: raw.expenses !== false,
    portfolio: raw.portfolio === true,
    subscriptions: raw.subscriptions !== false,
  };
}

export async function adminSetEmailSubscriptions(uid: string, updates: Partial<EmailSubscriptions>): Promise<void> {
  const db = getAdminDb();
  await db.collection("users").doc(uid).collection("settings").doc("preferences").set({ emailSubscriptions: updates, updatedAt: Date.now() }, { merge: true });
}

function guestEmailHash(email: string): string {
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
}

export async function adminUnsubscribeGuestEmail(email: string): Promise<void> {
  const db = getAdminDb();
  await db.collection("guest_unsubscribes").doc(guestEmailHash(email)).set({
    unsubscribed: true,
    updatedAt: Date.now(),
  });
}

export async function adminIsGuestEmailUnsubscribed(email: string): Promise<boolean> {
  const db = getAdminDb();
  const doc = await db.collection("guest_unsubscribes").doc(guestEmailHash(email)).get();
  return doc.exists && doc.data()?.unsubscribed === true;
}

export async function adminSaveDailyRecommendation(
  uid: string,
  type: string,
  date: string,
  recommendation: DailyRecommendation
): Promise<void> {
  const db = getAdminDb();
  const expireAt = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
  await db
    .collection("users")
    .doc(uid)
    .collection("recommendations")
    .doc(`${type}_${date}`)
    .set({ ...recommendation, expireAt });
}

export async function adminListRecentRecommendationTitles(
  uid: string,
  type: string
): Promise<string[]> {
  try {
    const db = getAdminDb();
    const snap = await db
      .collection("users")
      .doc(uid)
      .collection("recommendations")
      .limit(40)
      .get();
    const titles: string[] = [];
    for (const doc of snap.docs) {
      const data = doc.data();
      if (data?.type === type && typeof data?.title === "string" && data.title.trim()) {
        titles.push(data.title.trim());
      }
    }
    return titles;
  } catch {
    return [];
  }
}

export async function adminPurgeUserData(uid: string): Promise<void> {
  const db = getAdminDb();
  const auth = getAdminAuth();

  let userEmail: string | null = null;
  try {
    const userRecord = await auth.getUser(uid);
    if (userRecord.email) userEmail = userRecord.email.trim().toLowerCase();
  } catch {}

  const expensesSnap = await db.collection("expenses").where("userId", "==", uid).get();
  const expensesBatch = db.batch();
  expensesSnap.docs.forEach((doc) => expensesBatch.delete(doc.ref));
  if (!expensesSnap.empty) await expensesBatch.commit();

  const subsSnap = await db.collection("subscriptions").where("userId", "==", uid).get();
  const subsBatch = db.batch();
  subsSnap.docs.forEach((doc) => subsBatch.delete(doc.ref));
  if (!subsSnap.empty) await subsBatch.commit();

  await db.collection("portfolios").doc(uid).delete().catch(() => {});

  await db.collection("watchlists").doc(uid).delete().catch(() => {});

  const userRecsSnap = await db.collection("users").doc(uid).collection("recommendations").get();
  const userRecsBatch = db.batch();
  userRecsSnap.docs.forEach((doc) => userRecsBatch.delete(doc.ref));
  if (!userRecsSnap.empty) await userRecsBatch.commit();

  const recsEntries = await db.collection("recommendations").doc(uid).collection("entries").get();
  const recsBatch = db.batch();
  recsEntries.docs.forEach((doc) => recsBatch.delete(doc.ref));
  if (!recsEntries.empty) await recsBatch.commit();
  await db.collection("recommendations").doc(uid).delete().catch(() => {});

  await db.collection("users").doc(uid).collection("settings").doc("preferences").delete().catch(() => {});
  await db.collection("settings").doc(uid).delete().catch(() => {});

  await db.collection("notes").doc(uid).delete().catch(() => {});
  await db.collection("notepad").doc(uid).delete().catch(() => {});
  const legacyNotepadSnap = await db.collection("notepad").where("userId", "==", uid).get();
  if (!legacyNotepadSnap.empty) {
    const wb = db.batch();
    legacyNotepadSnap.docs.forEach((doc) => wb.delete(doc.ref));
    await wb.commit();
  }
  await db.collection("health_analytics").doc(uid).delete().catch(() => {});
  const legacyWatchlistSnap = await db.collection("watchlist").where("userId", "==", uid).get();
  if (!legacyWatchlistSnap.empty) {
    const wb = db.batch();
    legacyWatchlistSnap.docs.forEach((doc) => wb.delete(doc.ref));
    await wb.commit();
  }

  await db.recursiveDelete(db.collection("users").doc(uid)).catch(() => {});
  await auth.deleteUser(uid).catch(() => {});

  const projectId = getFirebaseProjectId();
  await Promise.all([
    ...(userEmail ? [cacheInvalidate(emailLookupCacheKey(userEmail)).catch(() => {})] : []),
    cacheInvalidate(sharedSplitsCacheKey(uid)).catch(() => {}),
    cacheInvalidate(friendRequestsCacheKey(uid)).catch(() => {}),
    ...(projectId
      ? [
          cacheInvalidate(`settings:${projectId}:${uid}`).catch(() => {}),
          cacheInvalidate(`expenses:v2:${projectId}:${uid}`).catch(() => {}),
          cacheInvalidate(`subscriptions:${projectId}:${uid}`).catch(() => {}),
          cacheInvalidate(`shared_subscriptions:${projectId}:${uid}`).catch(() => {}),
          cacheInvalidate(`friends:${projectId}:${uid}`).catch(() => {}),
          cacheInvalidate(`portfolio:${projectId}:${uid}`).catch(() => {}),
          cacheInvalidate(`watchlist:${projectId}:${uid}`).catch(() => {}),
        ]
      : []),
  ]);
}

export async function adminGetUserCount(): Promise<number> {
  const db = getAdminDb();
  const doc = await db.collection("stats").doc("users").get();
  if (!doc.exists) {
    return 0;
  }
  const data = doc.data();
  return typeof data?.count === "number" ? data.count : 0;
}

export async function incrementUserCount(): Promise<void> {
  const db = getAdminDb();
  await db.collection("stats").doc("users").set(
    { count: FieldValue.increment(1), lastUpdated: FieldValue.serverTimestamp() },
    { merge: true }
  );
}

export async function decrementUserCount(): Promise<void> {
  const db = getAdminDb();
  await db.collection("stats").doc("users").set(
    { count: FieldValue.increment(-1), lastUpdated: FieldValue.serverTimestamp() },
    { merge: true }
  );
}

export interface ReleaseNoteRecord {
  id: string;
  version: string;
  title: string;
  content: string;
  publishedAt: number;
  active: boolean;
  publishedBy?: string;
}

export async function adminGetLatestReleaseNote(): Promise<ReleaseNoteRecord | null> {
  const db = getAdminDb();
  if (!db) return null;
  const doc = await db.collection("system").doc("release_notes").get();
  if (!doc.exists) return null;
  const data = doc.data() as ReleaseNoteRecord | undefined;
  if (!data || !data.active) return null;
  return data;
}

export async function adminSaveReleaseNote(note: ReleaseNoteRecord): Promise<void> {
  const db = getAdminDb();
  if (!db) return;
  await db.collection("system").doc("release_notes").set(note, { merge: true });
}

export async function adminDeactivateReleaseNote(): Promise<void> {
  const db = getAdminDb();
  if (!db) return;
  await db.collection("system").doc("release_notes").set({ active: false, updatedAt: Date.now() }, { merge: true });
}

export async function adminCleanupLegacyCollections(): Promise<{ deletedCount: number; collections: string[] }> {
  const db = getAdminDb();
  if (!db) return { deletedCount: 0, collections: [] };

  const targets = ["notes", "notepad", "watchlist", "health_analytics"];
  let totalDeleted = 0;
  const processed: string[] = [];

  for (const col of targets) {
    try {
      let colDeleted = 0;
      while (true) {
        const snap = await db.collection(col).limit(500).get();
        if (snap.empty) break;
        const batch = db.batch();
        snap.docs.forEach((doc) => batch.delete(doc.ref));
        await batch.commit();
        colDeleted += snap.size;
        totalDeleted += snap.size;
      }
      if (colDeleted > 0) {
        processed.push(col);
      }
    } catch {}
  }

  return { deletedCount: totalDeleted, collections: processed };
}

export interface MigrationSummary {
  dryRun: boolean;
  usersProcessed: number;
  expensesMigrated: number;
  subscriptionsMigrated: number;
  portfoliosMigrated: number;
  settingsMigrated: number;
  watchlistsMigrated: number;
  details: string[];
}

export async function adminMigrateFirestoreArchitecture(dryRun: boolean = true): Promise<MigrationSummary> {
  const db = getAdminDb();
  if (!db) {
    return {
      dryRun,
      usersProcessed: 0,
      expensesMigrated: 0,
      subscriptionsMigrated: 0,
      portfoliosMigrated: 0,
      settingsMigrated: 0,
      watchlistsMigrated: 0,
      details: ["Database connection unavailable"],
    };
  }

  const userIds = new Set<string>();
  const users = await listAllUsers().catch(() => []);
  users.forEach((u) => userIds.add(u.uid));

  const expensesSnap = await db.collection("expenses").get();
  expensesSnap.docs.forEach((d) => {
    const uid = d.data().userId;
    if (uid) userIds.add(uid);
  });

  const subsSnap = await db.collection("subscriptions").get();
  subsSnap.docs.forEach((d) => {
    const uid = d.data().userId;
    if (uid) userIds.add(uid);
  });

  const settingsSnap = await db.collection("settings").get();
  settingsSnap.docs.forEach((d) => userIds.add(d.id));

  const portfoliosSnap = await db.collection("portfolios").get();
  portfoliosSnap.docs.forEach((d) => userIds.add(d.id));

  const watchlistsSnap = await db.collection("watchlists").get();
  watchlistsSnap.docs.forEach((d) => userIds.add(d.id));

  let expensesMigrated = 0;
  let subscriptionsMigrated = 0;
  let portfoliosMigrated = 0;
  let settingsMigrated = 0;
  let watchlistsMigrated = 0;
  const details: string[] = [];

  for (const uid of userIds) {
    if (!dryRun) {
      await db.collection("users").doc(uid).set({ updatedAt: Date.now() }, { merge: true });
    }
    const userExpenses = expensesSnap.docs.filter((d) => d.data().userId === uid);
    if (userExpenses.length > 0) {
      if (!dryRun) {
        for (let i = 0; i < userExpenses.length; i += 400) {
          const chunk = userExpenses.slice(i, i + 400);
          const batch = db.batch();
          chunk.forEach((d) => {
            const targetRef = db.collection("users").doc(uid).collection("expenses").doc(d.id);
            batch.set(targetRef, d.data(), { merge: true });
          });
          await batch.commit();
        }
      }
      expensesMigrated += userExpenses.length;
    }

    const userSubs = subsSnap.docs.filter((d) => d.data().userId === uid);
    if (userSubs.length > 0) {
      if (!dryRun) {
        for (let i = 0; i < userSubs.length; i += 400) {
          const chunk = userSubs.slice(i, i + 400);
          const batch = db.batch();
          chunk.forEach((d) => {
            const targetRef = db.collection("users").doc(uid).collection("subscriptions").doc(d.id);
            batch.set(targetRef, d.data(), { merge: true });
          });
          await batch.commit();
        }
      }
      subscriptionsMigrated += userSubs.length;
    }

    const portDoc = portfoliosSnap.docs.find((d) => d.id === uid);
    if (portDoc) {
      if (!dryRun) {
        await db.collection("users").doc(uid).collection("portfolio").doc("summary").set(portDoc.data(), { merge: true });
      }
      portfoliosMigrated += 1;
    }

    const setDoc = settingsSnap.docs.find((d) => d.id === uid);
    if (setDoc) {
      if (!dryRun) {
        await db.collection("users").doc(uid).collection("settings").doc("preferences").set(setDoc.data(), { merge: true });
      }
      settingsMigrated += 1;
    }

    const watchDoc = watchlistsSnap.docs.find((d) => d.id === uid);
    if (watchDoc) {
      if (!dryRun) {
        await db.collection("users").doc(uid).collection("watchlists").doc("default").set(watchDoc.data(), { merge: true });
      }
      watchlistsMigrated += 1;
    }

    details.push(`User ${uid}: expenses=${userExpenses.length}, subs=${userSubs.length}, portfolio=${portDoc ? 1 : 0}, settings=${setDoc ? 1 : 0}, watchlist=${watchDoc ? 1 : 0}`);
  }

  return {
    dryRun,
    usersProcessed: userIds.size,
    expensesMigrated,
    subscriptionsMigrated,
    portfoliosMigrated,
    settingsMigrated,
    watchlistsMigrated,
    details,
  };
}

export async function adminPruneMigratedLegacyRecords(): Promise<{ prunedCount: number; collections: string[] }> {
  const db = getAdminDb();
  if (!db) return { prunedCount: 0, collections: [] };

  let prunedCount = 0;
  const processed: string[] = [];

  const legacyCollections = ["expenses", "subscriptions", "portfolios", "settings", "watchlists"];

  for (const col of legacyCollections) {
    try {
      let colDeleted = 0;
      while (true) {
        const snap = await db.collection(col).limit(500).get();
        if (snap.empty) break;
        const batch = db.batch();
        snap.docs.forEach((doc) => batch.delete(doc.ref));
        await batch.commit();
        colDeleted += snap.size;
        prunedCount += snap.size;
      }
      if (colDeleted > 0) processed.push(col);
    } catch {}
  }

  return { prunedCount, collections: processed };
}
