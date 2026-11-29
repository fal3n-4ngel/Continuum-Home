import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { ApiError, toErrorResponse } from "@/lib/utils";
import { listFriends, createFriend } from "@/lib/firebase";
import { FriendEntrySchema } from "@/lib/firebase/validators/friend.schema";
import { adminFindUsersByEmails, adminSendFriendRequest } from "@/lib/firebase/firebase-admin";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await requireUser(req);
    const friends = await listFriends(session);
    return NextResponse.json(friends);
  } catch (error) {
    return toErrorResponse(error, "GET /api/friends");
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

    const parsed = FriendEntrySchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, parsed.error.issues[0]?.message || "Invalid friend payload");
    }

    const email = parsed.data.email ? parsed.data.email.trim().toLowerCase() : null;
    if (email && session.user.email && email === session.user.email.trim().toLowerCase()) {
      throw new ApiError(400, "You cannot add yourself as a friend.");
    }

    let isContinuumUser = false;
    if (email) {
      const found = await adminFindUsersByEmails([email]);
      isContinuumUser = found.has(email);
    }

    const created = await createFriend(session, {
      name: parsed.data.name,
      email,
      isContinuumUser,
    });

    if (email && isContinuumUser && session.user.email) {
      adminSendFriendRequest({
        fromUid: session.uid,
        fromEmail: session.user.email,
        toEmail: email,
      }).catch(() => {});
    }

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return toErrorResponse(error, "POST /api/friends");
  }
}
