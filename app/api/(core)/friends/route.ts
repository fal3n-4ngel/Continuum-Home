import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { ApiError, toErrorResponse } from "@/lib/utils";
import { FriendEntrySchema } from "@/lib/firebase/validators/friend.schema";
import { addFriendForSession, syncPendingFriendsForSession } from "@/lib/services/friends.service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await requireUser(req);
    const { friends } = await syncPendingFriendsForSession(session);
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

    const created = await addFriendForSession(session, {
      name: parsed.data.name,
      email: parsed.data.email || null,
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return toErrorResponse(error, "POST /api/friends");
  }
}
