import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { toErrorResponse } from "@/lib/utils";
import { adminListSharedSplits } from "@/lib/firebase/firebase-admin";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await requireUser(req);
    const sharedSplits = await adminListSharedSplits(session.uid);
    return NextResponse.json({ sharedSplits });
  } catch (error) {
    return toErrorResponse(error, "GET /api/splits");
  }
}
