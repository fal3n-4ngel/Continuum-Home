import { Session } from "@/lib/auth";
import { ApiError } from "@/lib/utils";
import { createFriend, listFriends } from "@/lib/firebase";
import {
  adminDismissFriendRequest,
  adminFindUsersByEmails,
  adminGetFriendRequest,
  adminSendFriendRequest,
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
    (await createFriend(session, { name, email, isContinuumUser: true }));

  await adminDismissFriendRequest(session.uid, input.requestId);
  return { success: true, friend };
}
