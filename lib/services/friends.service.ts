import { Session } from "@/lib/auth";
import { ApiError, cacheGet, cacheSet } from "@/lib/utils";
import { createFriend, listExpenses, listFriends, updateFriend } from "@/lib/firebase";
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
  if (email) {
    const found = await adminFindUsersByEmails([email]);
    isContinuumUser = found.has(email);
  }

  const created = await createFriend(session, {
    name,
    email,
    isContinuumUser,
    connectionStatus: isContinuumUser ? "pending" : "local",
  });

  if (email && isContinuumUser && myEmail) {
    adminSendFriendRequest({
      fromUid: session.uid,
      fromEmail: myEmail,
      toEmail: email,
    }).catch(() => {});
  }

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
    (await createFriend(session, { name, email, isContinuumUser: true, connectionStatus: "connected" }));

  const myEmail = (session.user?.email || "").trim().toLowerCase();
  if (storedReq.fromUid && myEmail) {
    adminMarkFriendConnected(storedReq.fromUid, myEmail).catch(() => {});
  }

  await adminDismissFriendRequest(session.uid, input.requestId);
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
  const pending = friends.filter((f) => f.email && !f.isContinuumUser);
  if (pending.length === 0) {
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

  const found = await adminFindUsersByEmails(pending.map((f) => f.email!));
  const newlyLinked = pending.filter((f) => f.email && found.has(f.email.toLowerCase()));
  if (newlyLinked.length === 0) {
    return { friends, newlyLinkedCount: 0, syncedSplitsCount: 0 };
  }

  const myEmail = (session.user?.email || "").trim().toLowerCase();
  const newlyLinkedEmails = new Set<string>();

  await Promise.all(
    newlyLinked.map(async (friend) => {
      const email = friend.email!.toLowerCase();
      newlyLinkedEmails.add(email);
      await updateFriend(session, friend.id, { isContinuumUser: true, connectionStatus: "pending" });
      if (myEmail) {
        adminSendFriendRequest({
          fromUid: session.uid,
          fromEmail: myEmail,
          toEmail: email,
        }).catch(() => {});
      }
    })
  );

  let syncedSplitsCount = 0;
  const expenses = await listExpenses(session);
  for (const exp of expenses) {
    const hasNewlyLinkedOpenSplit = (exp.splits || []).some(
      (s) =>
        s.friendEmail &&
        newlyLinkedEmails.has(s.friendEmail.trim().toLowerCase()) &&
        (s.status || "open") === "open"
    );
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
      splits: exp.splits,
    }).catch(() => {});
    syncedSplitsCount++;
  }

  const updatedFriends = friends.map((f) =>
    newlyLinked.some((nl) => nl.id === f.id)
      ? { ...f, isContinuumUser: true, connectionStatus: "pending" as const }
      : f
  );

  return {
    friends: updatedFriends,
    newlyLinkedCount: newlyLinked.length,
    syncedSplitsCount,
  };
}
