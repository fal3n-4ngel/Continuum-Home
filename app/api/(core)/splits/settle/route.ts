import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { ApiError, toErrorResponse } from "@/lib/utils";
import { assertDocId, getExpense } from "@/lib/firebase";
import { adminSettleFriendSplit } from "@/lib/firebase/firebase-admin";
import { DOMAIN_EVENTS, recordDomainEvent } from "@/lib/domain-events";

export const dynamic = "force-dynamic";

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
    const actor = b.mode === "owner" ? "owner" : b.mode === "friend" ? "friend" : null;
    if (!actor) {
      throw new ApiError(400, "Field 'mode' must be 'owner' or 'friend'.");
    }

    const expenseId = typeof b.expenseId === "string" ? b.expenseId.trim() : "";
    if (!expenseId) {
      throw new ApiError(400, "Field 'expenseId' is required.");
    }
    assertDocId(expenseId, "expense");

    if (actor === "owner") {
      const owned = await getExpense(session, expenseId);
      if (!owned) {
        throw new ApiError(404, "Expense not found.");
      }
      const friendEmail = typeof b.friendEmail === "string" ? b.friendEmail.trim().toLowerCase() : null;
      const friendLabel = typeof b.friendLabel === "string" ? b.friendLabel.trim() : null;
      if (!friendEmail && !friendLabel) {
        throw new ApiError(400, "Field 'friendEmail' or 'friendLabel' is required in owner mode.");
      }

      const result = await adminSettleFriendSplit({
        ownerUid: session.uid,
        ownerEmail: session.user.email || session.uid,
        expenseId,
        actor: "owner",
        friendEmail,
        friendLabel,
      });
      if (!result.alreadySettled) {
        recordDomainEvent({
          eventType: DOMAIN_EVENTS.SPLIT_SETTLED,
          userId: session.uid,
          entityId: expenseId,
          userEmail: session.user.email,
          payload: { actor: "owner", settledShare: result.settledShare, updatedAmount: result.updatedAmount },
        });
      }
      return NextResponse.json({ success: true, ...result });
    }

    const ownerUid = typeof b.ownerUid === "string" ? b.ownerUid.trim() : "";
    if (!ownerUid) {
      throw new ApiError(400, "Field 'ownerUid' is required in friend mode.");
    }
    assertDocId(ownerUid, "ownerUid");

    const friendEmail = session.user.email?.trim().toLowerCase();
    if (!friendEmail) {
      throw new ApiError(400, "Authenticated user email is required.");
    }

    const ownerEmail = typeof b.ownerEmail === "string" && b.ownerEmail.trim() ? b.ownerEmail.trim() : ownerUid;
    const logExpenseForFriend = typeof b.logExpenseForFriend === "boolean" ? b.logExpenseForFriend : true;

    const result = await adminSettleFriendSplit({
      ownerUid,
      ownerEmail,
      expenseId,
      actor: "friend",
      friendEmail,
      friendUid: session.uid,
      logExpenseForFriend,
    });

    if (!result.alreadySettled) {
      recordDomainEvent({
        eventType: DOMAIN_EVENTS.SPLIT_SETTLED,
        userId: session.uid,
        entityId: expenseId,
        userEmail: session.user.email,
        payload: { actor: "friend", ownerUid, settledShare: result.settledShare, loggedExpenseId: result.loggedExpenseId },
      });
    }

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return toErrorResponse(error, "POST /api/splits/settle");
  }
}
