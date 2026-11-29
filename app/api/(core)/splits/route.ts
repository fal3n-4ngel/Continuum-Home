import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { toErrorResponse } from "@/lib/utils";
import { adminListSharedSplits, adminListFriendRequests } from "@/lib/firebase/firebase-admin";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await requireUser(req);
    const [sharedSplits, friendRequests] = await Promise.all([
      adminListSharedSplits(session.uid),
      adminListFriendRequests(session.uid).catch(() => []),
    ]);
    return NextResponse.json({ sharedSplits, friendRequests });
  } catch (error) {
    return toErrorResponse(error, "GET /api/splits");
  }
}
