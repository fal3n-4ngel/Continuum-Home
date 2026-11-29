import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { ApiError, toErrorResponse } from "@/lib/utils";
import { updateExpense, archiveExpense, getExpense } from "@/lib/firebase";
import { validateExpensePatch } from "@/lib/firebase";
import { recordDomainEvent, DOMAIN_EVENTS } from "@/lib/domain-events";
import { getRequestChannel } from "@/lib/utils";
import { adminSyncExpenseSplits } from "@/lib/firebase/firebase-admin";
import { resolveFriendSplitsForSession } from "@/lib/services/friends.service";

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

    const existing = await getExpense(session, id);
    const patch = validateExpensePatch(body);
    if (patch.splits !== undefined) {
      patch.splits = await resolveFriendSplitsForSession(session, patch.splits);
    }
    const result = await updateExpense(session, id, patch);
    const channel = getRequestChannel(req);

    if (patch.splits !== undefined || (existing?.splits && existing.splits.some((s) => s.friendEmail))) {
      adminSyncExpenseSplits({
        ownerUid: session.uid,
        ownerEmail: session.user.email || session.uid,
        ownerName: null,
        expenseId: id,
        title: patch.title ?? existing?.title ?? "Shared Expense",
        totalAmount: patch.amount ?? existing?.amount ?? 0,
        category: patch.category !== undefined ? patch.category : existing?.category ?? null,
        date: patch.date !== undefined ? patch.date : existing?.date ?? null,
        splits: patch.splits !== undefined ? patch.splits : existing?.splits ?? null,
        previousSplits: existing?.splits ?? null,
      }).catch(() => {});
    }

    recordDomainEvent({
      eventType: DOMAIN_EVENTS.EXPENSE_UPDATED,
      userId: session.uid,
      entityId: id,
      userEmail: session.user.email,
      payload: {
        fields: Object.keys(patch),
        title: patch.title ?? existing?.title,
        amount: patch.amount ?? existing?.amount,
        category: patch.category ?? existing?.category,
        date: patch.date ?? existing?.date,
        channel,
        source: channel,
      },
    });

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return toErrorResponse(error, "PATCH /api/expenses/[id]");
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireUser(req);
    const { id } = await params;
    const existing = await getExpense(session, id);
    const result = await archiveExpense(session, id);
    const channel = getRequestChannel(req);

    if (existing?.splits && existing.splits.some((s) => s.friendEmail)) {
      adminSyncExpenseSplits({
        ownerUid: session.uid,
        ownerEmail: session.user.email || session.uid,
        ownerName: null,
        expenseId: id,
        title: existing.title,
        totalAmount: existing.amount ?? 0,
        category: existing.category ?? null,
        date: existing.date ?? null,
        splits: [],
        previousSplits: existing.splits,
      }).catch(() => {});
    }

    recordDomainEvent({
      eventType: DOMAIN_EVENTS.EXPENSE_DELETED,
      userId: session.uid,
      entityId: id,
      userEmail: session.user.email,
      payload: {
        ...(existing
          ? {
              title: existing.title,
              amount: existing.amount,
              category: existing.category,
              date: existing.date,
            }
          : {}),
        deletedAt: Date.now(),
        channel,
        source: channel,
      },
    });

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return toErrorResponse(error, "DELETE /api/expenses/[id]");
  }
}
