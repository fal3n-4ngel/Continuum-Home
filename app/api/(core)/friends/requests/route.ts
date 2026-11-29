import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { ApiError, toErrorResponse } from "@/lib/utils";
import { assertDocId } from "@/lib/firebase";
import { adminListFriendRequests } from "@/lib/firebase/firebase-admin";
import { respondFriendRequestForSession } from "@/lib/services/friends.service";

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

    const result = await respondFriendRequestForSession(session, { requestId, action });
    return NextResponse.json(result);
  } catch (error) {
    return toErrorResponse(error, "POST /api/friends/requests");
  }
}
