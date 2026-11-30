import { Session } from "@/lib/auth";
import { ApiError, cacheGet, cacheSet } from "@/lib/utils";
import { DOMAIN_EVENTS, recordDomainEvent } from "@/lib/domain-events";
import { createFriend, listExpenses, listFriends, updateFriend } from "@/lib/firebase";
import type { ExpenseSplit } from "@/lib/firebase/validators/expense.schema";
import {
  adminDismissFriendRequest,
  adminFindUsersByEmails,
  adminGetFriendRequest,
  adminMarkFriendConnected,
  adminSendFriendRequest,
  adminSyncExpenseSplits,
} from "@/lib/firebase/firebase-admin";
import type { FriendRecord } from "@/lib/firebase/validators/friend.schema";

export async function addFriendForSession(
  session: Session,
  input: { name: string; email?: string | null }
): Promise<FriendRecord> {
  const name = input.name.trim();
  if (!name) {
    throw new ApiError(400, "Friend name is required.");
  }

  const email = input.email ? input.email.trim().toLowerCase() : null;
  const myEmail = (session.user?.email || "").trim().toLowerCase();
  if (email && myEmail && email === myEmail) {
    throw new ApiError(400, "You cannot add yourself as a friend.");
  }

  let isContinuumUser = false;
  let photoURL: string | null = null;
  if (email) {
    const found = await adminFindUsersByEmails([email]);
    const matched = found.get(email);
    isContinuumUser = Boolean(matched);
    photoURL = matched?.photoURL || null;
  }

  const created = await createFriend(session, {
    name,
    email,
    isContinuumUser,
    connectionStatus: isContinuumUser ? "pending" : "local",
    photoURL,
  });

  if (email && isContinuumUser && myEmail) {
    adminSendFriendRequest({
      fromUid: session.uid,
      fromEmail: myEmail,
      toEmail: email,
    }).catch(() => {});
  }

  recordDomainEvent({
    eventType: DOMAIN_EVENTS.FRIEND_ADDED,
    userId: session.uid,
    entityId: created.id,
    userEmail: session.user?.email || null,
    payload: {
      friendName: created.name,
      isContinuumUser: created.isContinuumUser,
    },
  });

  return created;
}

export async function respondFriendRequestForSession(
  session: Session,
  input: { requestId: string; action: "accept" | "dismiss" }
): Promise<{ success: true; friend?: FriendRecord }> {
  if (input.action === "dismiss") {
    await adminDismissFriendRequest(session.uid, input.requestId);
    return { success: true };
  }

  const storedReq = await adminGetFriendRequest(session.uid, input.requestId);
  if (!storedReq || !storedReq.fromEmail) {
    throw new ApiError(404, "Friend request not found.");
  }

  const email = storedReq.fromEmail.trim().toLowerCase();
  const name = storedReq.fromName?.trim() || email.split("@")[0] || "Friend";

  const existing = await listFriends(session);
  const alreadyAdded = existing.find((f) => f.email?.toLowerCase() === email);
  const friend =
    alreadyAdded ||
    (await createFriend(session, {
      name,
      email,
      isContinuumUser: true,
      connectionStatus: "connected",
      photoURL: storedReq.fromPhotoURL || null,
    }));

  const myEmail = (session.user?.email || "").trim().toLowerCase();
  if (storedReq.fromUid && myEmail) {
    adminMarkFriendConnected(storedReq.fromUid, myEmail).catch(() => {});
  }

  await adminDismissFriendRequest(session.uid, input.requestId);

  recordDomainEvent({
    eventType: DOMAIN_EVENTS.FRIEND_REQUEST_ACCEPTED,
    userId: session.uid,
    entityId: friend.id,
    userEmail: session.user?.email || null,
    payload: {
      fromUid: storedReq.fromUid,
      friendEmail: email,
    },
  });

  return { success: true, friend };
}

const FRIEND_SYNC_COOLDOWN_MS = 5 * 60 * 1000;

export async function syncPendingFriendsForSession(
  session: Session,
  opts?: { force?: boolean }
): Promise<{
  friends: FriendRecord[];
  newlyLinkedCount: number;
  syncedSplitsCount: number;
}> {
  const friends = await listFriends(session);
  const needsSync = friends.filter((f) => f.email && (!f.isContinuumUser || !f.photoURL));
  if (needsSync.length === 0) {
    return { friends, newlyLinkedCount: 0, syncedSplitsCount: 0 };
  }

  const cooldownKey = `friends:sync-check:${session.config.projectId}:${session.uid}`;
  if (!opts?.force) {
    const recentlyChecked = await cacheGet<number>(cooldownKey);
    if (recentlyChecked) {
      return { friends, newlyLinkedCount: 0, syncedSplitsCount: 0 };
    }
  }
  await cacheSet(cooldownKey, Date.now(), FRIEND_SYNC_COOLDOWN_MS).catch(() => {});

  const found = await adminFindUsersByEmails(needsSync.map((f) => f.email!));
  const newlyLinked = needsSync.filter((f) => !f.isContinuumUser && f.email && found.has(f.email.toLowerCase()));
  const photoBackfills = needsSync.filter(
    (f) => f.isContinuumUser && !f.photoURL && f.email && found.get(f.email.toLowerCase())?.photoURL
  );

  if (newlyLinked.length === 0 && photoBackfills.length === 0) {
    return { friends, newlyLinkedCount: 0, syncedSplitsCount: 0 };
  }

  const myEmail = (session.user?.email || "").trim().toLowerCase();
  const newlyLinkedEmails = new Set<string>();

  await Promise.all([
    ...newlyLinked.map(async (friend) => {
      const email = friend.email!.toLowerCase();
      const matched = found.get(email);
      newlyLinkedEmails.add(email);
      await updateFriend(session, friend.id, {
        isContinuumUser: true,
        connectionStatus: "pending",
        photoURL: matched?.photoURL || null,
      });
      if (myEmail) {
        adminSendFriendRequest({
          fromUid: session.uid,
          fromEmail: myEmail,
          toEmail: email,
        }).catch(() => {});
      }
    }),
    ...photoBackfills.map(async (friend) => {
      const email = friend.email!.toLowerCase();
      const matched = found.get(email);
      if (matched?.photoURL) {
        await updateFriend(session, friend.id, { photoURL: matched.photoURL });
      }
    }),
  ]);

  let syncedSplitsCount = 0;
  if (newlyLinkedEmails.size > 0) {
    const expenses = await listExpenses(session);
    for (const exp of expenses) {
      let hasNewlyLinkedOpenSplit = false;
      const enrichedSplits = (exp.splits || []).map((s) => {
        if ((s.status || "open") !== "open") return s;
        if (s.friendEmail && newlyLinkedEmails.has(s.friendEmail.trim().toLowerCase())) {
          hasNewlyLinkedOpenSplit = true;
          return s;
        }
        const matched = matchFriendByLabelOrId(newlyLinked, s);
        if (matched && matched.email) {
          hasNewlyLinkedOpenSplit = true;
          return {
            ...s,
            label: matched.name,
            friendId: matched.id,
            friendEmail: matched.email,
          };
        }
        return s;
      });
      if (!hasNewlyLinkedOpenSplit) continue;

      await adminSyncExpenseSplits({
        ownerUid: session.uid,
        ownerEmail: myEmail || session.uid,
        ownerName: null,
        expenseId: exp.id,
        title: exp.title,
        totalAmount: exp.amount ?? 0,
        category: exp.category ?? null,
        date: exp.date ?? null,
        splits: enrichedSplits,
      }).catch(() => {});
      syncedSplitsCount++;
    }
  }

  const updatedFriends = friends.map((f) => {
    const email = f.email?.toLowerCase();
    const matched = email ? found.get(email) : undefined;
    if (newlyLinked.some((nl) => nl.id === f.id)) {
      return { ...f, isContinuumUser: true, connectionStatus: "pending" as const, photoURL: matched?.photoURL || null };
    }
    if (photoBackfills.some((pb) => pb.id === f.id) && matched?.photoURL) {
      return { ...f, photoURL: matched.photoURL };
    }
    return f;
  });

  return {
    friends: updatedFriends,
    newlyLinkedCount: newlyLinked.length,
    syncedSplitsCount,
  };
}

export function matchFriendByLabelOrId(
  friends: FriendRecord[],
  split: Pick<ExpenseSplit, "label" | "friendId" | "friendEmail">
): FriendRecord | undefined {
  if (split.friendId) {
    const byId = friends.find((f) => f.id === split.friendId);
    if (byId) return byId;
  }
  if (split.friendEmail) {
    const emailLower = split.friendEmail.trim().toLowerCase();
    const byEmail = friends.find((f) => f.email?.toLowerCase() === emailLower);
    if (byEmail) return byEmail;
  }
  const labelLower = split.label.trim().toLowerCase();
  if (!labelLower) return undefined;

  const exact = friends.find((f) => f.name.trim().toLowerCase() === labelLower);
  if (exact) return exact;

  const prefixMatches = friends.filter((f) => {
    const nameLower = f.name.trim().toLowerCase();
    return nameLower.startsWith(`${labelLower} `) || labelLower.startsWith(`${nameLower} `);
  });
  return prefixMatches.length === 1 ? prefixMatches[0] : undefined;
}

export async function resolveFriendSplitsForSession(
  session: Session,
  splits: ExpenseSplit[] | null | undefined
): Promise<ExpenseSplit[] | undefined> {
  if (!splits || splits.length === 0) return splits ?? undefined;

  const needsLookup = splits.some((s) => !s.friendId || !s.friendEmail);
  if (!needsLookup) return splits;

  const friends = await listFriends(session).catch(() => []);
  if (friends.length === 0) return splits;

  return splits.map((s) => {
    const matched = matchFriendByLabelOrId(friends, s);
    if (!matched) return s;
    return {
      ...s,
      label: matched.name,
      friendId: matched.id,
      ...(matched.email ? { friendEmail: matched.email } : {}),
      status: s.status || "open",
    };
  });
}
