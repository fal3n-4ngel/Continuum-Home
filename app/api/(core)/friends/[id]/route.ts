import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { ApiError, toErrorResponse } from "@/lib/utils";
import { updateFriend, deleteFriend } from "@/lib/firebase";
import { FriendPatchSchema } from "@/lib/firebase/validators/friend.schema";
import { adminFindUsersByEmails } from "@/lib/firebase/firebase-admin";
import { DOMAIN_EVENTS, recordDomainEvent } from "@/lib/domain-events";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireUser(req);
    const { id } = await params;

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      throw new ApiError(400, "Invalid JSON body");
    }

    const parsed = FriendPatchSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, parsed.error.issues[0]?.message || "Invalid friend update");
    }

    const patch: { name?: string; email?: string | null; isContinuumUser?: boolean } = {};
    if (parsed.data.name !== undefined) {
      patch.name = parsed.data.name;
    }
    if (parsed.data.email !== undefined) {
      const email = parsed.data.email ? parsed.data.email.trim().toLowerCase() : null;
      if (email && session.user.email && email === session.user.email.trim().toLowerCase()) {
        throw new ApiError(400, "You cannot add yourself as a friend.");
      }
      patch.email = email;
      if (email) {
        const found = await adminFindUsersByEmails([email]);
        patch.isContinuumUser = found.has(email);
      } else {
        patch.isContinuumUser = false;
      }
    }

    const result = await updateFriend(session, id, patch);
    return NextResponse.json({ success: true, ...result, ...(patch.isContinuumUser !== undefined ? { isContinuumUser: patch.isContinuumUser } : {}) });
  } catch (error) {
    return toErrorResponse(error, "PATCH /api/friends/[id]");
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireUser(req);
    const { id } = await params;
    const result = await deleteFriend(session, id);
    recordDomainEvent({
      eventType: DOMAIN_EVENTS.FRIEND_REMOVED,
      userId: session.uid,
      entityId: id,
      userEmail: session.user.email,
    });
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return toErrorResponse(error, "DELETE /api/friends/[id]");
  }
}
