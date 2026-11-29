import { Session } from "@/lib/auth";
import { cacheGet, cacheSet, cacheInvalidate } from "@/lib/utils";
import {
  assertDocId,
  fsFetch,
  FirestoreDocument,
  toFields,
  idFromName,
  userPath,
  listSubcollectionDocs,
} from "../client";
import type { FriendEntry, FriendPatch, FriendRecord } from "../validators/friend.schema";

const FRIENDS_CACHE_TTL = 3_600_000;

export function friendsCacheKey(session: Session): string {
  return `friends:${session.config.projectId}:${session.uid}`;
}

export async function listFriends(session: Session): Promise<FriendRecord[]> {
  const cacheKey = friendsCacheKey(session);
  const cached = await cacheGet<FriendRecord[]>(cacheKey);
  if (cached) return cached;

  const rows = await listSubcollectionDocs(session, "friends");
  const records: FriendRecord[] = rows
    .map(({ id, data }) => ({
      id,
      name: String(data.name || "Friend"),
      email: typeof data.email === "string" && data.email ? data.email : null,
      isContinuumUser: Boolean(data.isContinuumUser),
      ...(data.connectionStatus === "connected" ||
      data.connectionStatus === "pending" ||
      data.connectionStatus === "local"
        ? { connectionStatus: data.connectionStatus as "connected" | "pending" | "local" }
        : {}),
      ...(typeof data.photoURL === "string" && data.photoURL ? { photoURL: data.photoURL } : {}),
      createdAt: typeof data.createdAt === "number" ? data.createdAt : 0,
      ...(typeof data.updatedAt === "number" ? { updatedAt: data.updatedAt } : {}),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  await cacheSet(cacheKey, records, FRIENDS_CACHE_TTL);
  return records;
}

export async function createFriend(
  session: Session,
  entry: FriendEntry & {
    isContinuumUser?: boolean;
    connectionStatus?: "connected" | "pending" | "local";
    photoURL?: string | null;
  }
): Promise<FriendRecord> {
  const now = Date.now();
  const normalizedEmail = entry.email ? entry.email.trim().toLowerCase() : null;
  const payload = {
    name: entry.name.trim(),
    email: normalizedEmail,
    isContinuumUser: Boolean(entry.isContinuumUser),
    connectionStatus: entry.connectionStatus || (entry.isContinuumUser ? "pending" : "local"),
    photoURL: entry.photoURL || null,
    createdAt: now,
    updatedAt: now,
  };

  const created = await fsFetch<FirestoreDocument>(
    session,
    `${userPath(session)}/friends`,
    {
      method: "POST",
      body: JSON.stringify({ fields: toFields(payload) }),
    }
  );

  await cacheInvalidate(friendsCacheKey(session));

  return {
    id: idFromName(created.name),
    ...payload,
  };
}

export async function updateFriend(
  session: Session,
  id: string,
  patch: FriendPatch & {
    isContinuumUser?: boolean;
    connectionStatus?: "connected" | "pending" | "local";
    photoURL?: string | null;
  }
): Promise<{ id: string }> {
  assertDocId(id, "friend");

  const updateFields: Record<string, unknown> = { updatedAt: Date.now() };
  const maskPaths: string[] = ["updatedAt"];

  if (patch.name !== undefined) {
    updateFields.name = patch.name.trim();
    maskPaths.push("name");
  }
  if (patch.email !== undefined) {
    updateFields.email = patch.email ? patch.email.trim().toLowerCase() : null;
    maskPaths.push("email");
  }
  if (patch.isContinuumUser !== undefined) {
    updateFields.isContinuumUser = Boolean(patch.isContinuumUser);
    maskPaths.push("isContinuumUser");
  }
  if (patch.connectionStatus !== undefined) {
    updateFields.connectionStatus = patch.connectionStatus;
    maskPaths.push("connectionStatus");
  }
  if (patch.photoURL !== undefined) {
    updateFields.photoURL = patch.photoURL;
    maskPaths.push("photoURL");
  }

  const params = new URLSearchParams();
  maskPaths.forEach((p) => params.append("updateMask.fieldPaths", p));

  await fsFetch<FirestoreDocument>(
    session,
    `${userPath(session)}/friends/${id}?${params.toString()}`,
    {
      method: "PATCH",
      body: JSON.stringify({ fields: toFields(updateFields) }),
    }
  );

  await cacheInvalidate(friendsCacheKey(session));
  return { id };
}

export async function deleteFriend(session: Session, id: string): Promise<{ id: string }> {
  assertDocId(id, "friend");
  await fsFetch(session, `${userPath(session)}/friends/${id}`, {
    method: "DELETE",
  });
  await cacheInvalidate(friendsCacheKey(session));
  return { id };
}
