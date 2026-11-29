import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { ApiError, toErrorResponse } from "@/lib/utils";
import { assertDocId, createFriend, listFriends } from "@/lib/firebase";
import { adminDismissFriendRequest, adminGetFriendRequest, adminListFriendRequests } from "@/lib/firebase/firebase-admin";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await requireUser(req);
    const friendRequests = await adminListFriendRequests(session.uid);
    return NextResponse.json({ friendRequests });
  } catch (error) {
    return toErrorResponse(error, "GET /api/friends/requests");
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireUser(req);

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      throw new ApiError(400, "Invalid JSON body");
    }

    const b = (body || {}) as Record<string, unknown>;
    const requestId = typeof b.requestId === "string" ? b.requestId.trim() : "";
    const action = b.action === "accept" ? "accept" : b.action === "dismiss" ? "dismiss" : null;
    if (!requestId || !action) {
      throw new ApiError(400, "Fields 'requestId' and 'action' ('accept' | 'dismiss') are required.");
    }
    assertDocId(requestId, "requestId");

    if (action === "dismiss") {
      await adminDismissFriendRequest(session.uid, requestId);
      return NextResponse.json({ success: true });
    }

    const storedReq = await adminGetFriendRequest(session.uid, requestId);
    if (!storedReq || !storedReq.fromEmail) {
      throw new ApiError(404, "Friend request not found.");
    }

    const email = storedReq.fromEmail.trim().toLowerCase();
    const name = storedReq.fromName?.trim() || email.split("@")[0] || "Friend";

    const existing = await listFriends(session);
    const alreadyAdded = existing.find((f) => f.email?.toLowerCase() === email);
    const friend = alreadyAdded || (await createFriend(session, { name, email, isContinuumUser: true }));

    await adminDismissFriendRequest(session.uid, requestId);
    return NextResponse.json({ success: true, friend });
  } catch (error) {
    return toErrorResponse(error, "POST /api/friends/requests");
  }
}
